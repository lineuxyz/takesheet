// Cost estimate, spend log and totals.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildEstimate, compareWithApprovals, entryErrors, estimateErrors, gateText, parseLog, roundUp, totalLog } from '../skills/takesheet/scripts/lib/cost.mjs';
import { spawn } from 'node:child_process';
import { SCRIPTS, run, tempDir, validSheet, writeJson } from './support/helpers.mjs';

const DAY_MS = 86_400_000;
const daysAgo = (n) => new Date(Date.now() - n * DAY_MS).toISOString().slice(0, 10);
const TODAY = daysAgo(0);
const request = (extra = {}) => ({
  currency: 'USD', rates_checked_at: TODAY, rates_source: 'provider price page',
  items: [
    { label: 's02 hero', provider: 'example-host', model: 'example-video-1', unit: 'second', unit_price: 0.68, quantity_per_job: 5, jobs: 2, max_retries: 1, minimum_per_job: 0.8 },
    { label: 's02 still', provider: 'example-host', model: 'example-image-1', unit: 'image', unit_price: 0.04, quantity_per_job: 1, jobs: 4 },
  ],
  ...extra,
});
const logArgs = (file, extra = {}) => {
  const values = { log: file, approval: 'a1', shot: 's02', provider: 'example-host', model: 'example-video-1', status: 'done', cost: '3.4', currency: 'USD', 'job-id': 'job-1', ...extra };
  return ['log', ...Object.entries(values).filter(([, v]) => v !== null).flatMap(([k, v]) => [`--${k}`, v])];
};

test('estimate: expected cost, worst case with retries, and the per-job minimum', () => {
  const estimate = buildEstimate(request());
  assert.equal(estimate.lines[0].expected, 6.8);
  assert.equal(estimate.lines[0].worst_case, 13.6);
  assert.equal(estimate.lines[1].expected, 0.16);
  assert.equal(estimate.lines[1].worst_case, 0.32, 'an item with no max_retries gets the one retry the rules allow');
  assert.deepEqual(estimate.totals, [{ currency: 'USD', expected: 6.96, worst_case: 13.92 }]);
  const cheap = buildEstimate(request({ items: [{ label: 'x', provider: 'p', model: 'm', unit: 'second', unit_price: 0.1, quantity_per_job: 2, jobs: 3, minimum_per_job: 0.8 }] }));
  assert.equal(cheap.totals[0].expected, 2.4, 'the minimum applies to each job');
});

test('the approval text names model, count, duration, cost, the date of the prices and what a key is not', () => {
  const text = gateText(buildEstimate(request()));
  assert.match(text, /Nothing has been submitted/);
  assert.match(text, /example-host \/ example-video-1/);
  assert.match(text, /2 job\(s\) x 5 second\(s\) at 0\.68 per second = USD 6\.80 \(worst case with 1 retry each: USD 13\.60\)/);
  assert.match(text, /Total: USD 6\.96 expected, USD 13\.92 worst case/);
  assert.match(text, new RegExp(`Prices read on ${TODAY} from provider price page`));
  assert.match(text, /A key in the environment is not an approval/);
});

test('prices without a date, with an old date or with no source are refused', () => {
  const rules = (req) => estimateErrors(req, TODAY).map((f) => f.rule);
  assert.deepEqual(rules(request()), []);
  assert.ok(rules(request({ rates_checked_at: undefined })).includes('rates'));
  assert.ok(rules(request({ rates_checked_at: daysAgo(30) })).includes('rates'));
  assert.ok(rules(request({ rates_checked_at: daysAgo(-30) })).includes('rates'));
  assert.ok(rules(request({ rates_source: '' })).includes('rates'));
});

test('estimate: types are checked before use', () => {
  const bad = request({ currency: ['USD'], items: [{ label: 'x', provider: 'p', model: 'm', unit: 'parsec', unit_price: '0.5', quantity_per_job: 0, jobs: 1.5, max_retries: -1 }] });
  assert.ok(estimateErrors(bad, TODAY).length >= 6);
  assert.equal(estimateErrors('nope', TODAY).length, 1);
  assert.ok(estimateErrors(request({ items: [] }), TODAY).length >= 1);
});

test('cost.mjs estimate prints the approval text and exits 1 on stale prices', () => {
  const dir = tempDir();
  const good = writeJson(dir, 'request.json', request());
  const out = run('cost', ['estimate', good]);
  assert.equal(out.code, 0, out.stderr);
  assert.match(out.stdout, /Reply yes to approve exactly this list/);
  const stale = run('cost', ['estimate', writeJson(dir, 'stale.json', request({ rates_checked_at: daysAgo(30) }))]);
  assert.equal(stale.code, 1);
  assert.match(stale.stderr, /stale/);
  assert.equal(run('cost', ['refund']).code, 2);
});

test('log appends receipts and total adds them up, one row per job', () => {
  const dir = tempDir();
  const file = join(dir, 'spend-log.jsonl');
  assert.equal(run('cost', logArgs(file, { status: 'submitted', cost: '0' })).code, 0);
  assert.equal(run('cost', logArgs(file)).code, 0);
  assert.equal(run('cost', logArgs(file, { 'job-id': 'job-2' })).code, 0);
  const lines = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.length, 3);
  assert.ok(lines.every((l) => l.takesheet_spend === 1 && l.at));
  const totals = JSON.parse(run('cost', ['total', '--log', file, '--json']).stdout);
  assert.equal(totals.jobs, 2);
  assert.deepEqual(totals.totals, { USD: 6.8 });
  assert.deepEqual(totals.by_approval.a1, { jobs: 2, unknown: 0, cost: { USD: 6.8 } });
});

test('total compares the log with the approvals in the take sheet', () => {
  const dir = tempDir();
  const file = join(dir, 'spend-log.jsonl');
  const sheet = writeJson(dir, 'takesheet.json', validSheet());
  run('cost', logArgs(file));
  run('cost', logArgs(file, { 'job-id': 'job-2' }));
  assert.equal(run('cost', ['total', '--log', file, '--sheet', sheet]).code, 0);
  run('cost', logArgs(file, { 'job-id': 'job-3' }));
  const over = run('cost', ['total', '--log', file, '--sheet', sheet]);
  assert.equal(over.code, 1);
  assert.match(over.stderr, /over-approval/);
  run('cost', logArgs(join(dir, 'other.jsonl'), { approval: 'zz' }));
  const unapproved = run('cost', ['total', '--log', join(dir, 'other.jsonl'), '--sheet', sheet]);
  assert.equal(unapproved.code, 1);
  assert.match(unapproved.stderr, /not in the take sheet/);
});

test('after an unknown result the log refuses a new job until the old one is checked', () => {
  const dir = tempDir();
  const file = join(dir, 'spend-log.jsonl');
  assert.equal(run('cost', logArgs(file, { status: 'unknown', cost: '0', 'job-id': null })).code, 0);
  const blind = run('cost', logArgs(file, { status: 'submitted', cost: '0', 'job-id': 'job-9' }));
  assert.equal(blind.code, 1);
  assert.match(blind.stderr, /unknown-status/);
  assert.match(blind.stderr, /Ask the provider whether that job exists/);
  assert.equal(readFileSync(file, 'utf8').trim().split('\n').length, 1, 'nothing was appended');
  const otherShot = run('cost', logArgs(file, { shot: 's03', 'job-id': 'job-10' }));
  assert.equal(otherShot.code, 0, 'another shot is not blocked');
  const at = JSON.parse(readFileSync(file, 'utf8').split('\n')[0]).at;
  assert.equal(run('cost', logArgs(file, { status: 'checked-missing', cost: '0', 'job-id': null, settles: at })).code, 1, 'checked-missing needs a note saying how it was checked');
  assert.equal(run('cost', logArgs(file, { status: 'checked-missing', cost: '0', 'job-id': null, note: 'the provider job list for today has no such job', settles: at })).code, 0);
  assert.equal(run('cost', logArgs(file, { status: 'submitted', cost: '0', 'job-id': 'job-9' })).code, 0);
});

test('an unknown job that is found again under its id resolves the block', () => {
  const dir = tempDir();
  const file = join(dir, 'spend-log.jsonl');
  run('cost', logArgs(file, { status: 'unknown', cost: '0', 'job-id': 'job-5' }));
  assert.equal(run('cost', logArgs(file, { status: 'done', 'job-id': 'job-5' })).code, 0);
  assert.equal(run('cost', logArgs(file, { status: 'submitted', cost: '0', 'job-id': 'job-6' })).code, 0);
});

test('log validates its fields', () => {
  const dir = tempDir();
  const file = join(dir, 'spend-log.jsonl');
  assert.equal(run('cost', logArgs(file, { cost: 'free' })).code, 1);
  assert.equal(run('cost', logArgs(file, { cost: '' })).code, 1);
  assert.equal(run('cost', logArgs(file, { status: 'maybe' })).code, 1);
  assert.equal(run('cost', logArgs(file, { approval: null })).code, 1);
  assert.equal(run('cost', logArgs(file, { 'job-id': null })).code, 1, 'a finished job needs its id');
  assert.equal(run('cost', logArgs(file, { take: '0' })).code, 2);
  assert.equal(existsSync(file), false);
});

test('the log path must end in .jsonl, must not be a link, and must already be a spend log', () => {
  const dir = tempDir();
  assert.equal(run('cost', logArgs(join(dir, 'notes.txt'))).code, 2);
  const foreign = join(dir, 'data.jsonl');
  writeFileSync(foreign, '{"some":"other data"}\n');
  const out = run('cost', logArgs(foreign));
  assert.equal(out.code, 2);
  assert.match(out.stderr, /not a takesheet spend entry/);
  assert.equal(readFileSync(foreign, 'utf8'), '{"some":"other data"}\n');
  const target = join(dir, 'target.jsonl');
  const link = join(dir, 'link.jsonl');
  symlinkSync(target, link);
  assert.equal(run('cost', logArgs(link)).code, 2);
  assert.equal(existsSync(target), false);
  assert.equal(run('cost', ['total']).code, 2);
});

// ---------- review round: the money gate ----------
const item = (extra = {}) => ({ label: 'x', provider: 'p', model: 'm', unit: 'character', unit_price: 0.5, quantity_per_job: 1, jobs: 1, ...extra });
const rulesOf = (req) => estimateErrors(req, TODAY).map((f) => f.rule);
const entry = (extra = {}) => ({ takesheet_spend: 1, at: '2026-12-04T10:00:00.000Z', approval: 'a1', shot: 's02', take: null, provider: 'example-host', model: 'm', job_id: 'job-1', status: 'done', cost: 1, currency: 'USD', note: null, ...extra });

test('a zero, null or missing price is refused unless the item is declared free with a reason', () => {
  assert.ok(rulesOf(request({ items: [item({ unit_price: 0 })] })).includes('price'));
  assert.ok(rulesOf(request({ items: [item({ unit_price: null })] })).includes('price'));
  assert.ok(rulesOf(request({ items: [item({ unit_price: undefined })] })).includes('price'));
  assert.ok(rulesOf(request({ items: [item({ unit_price: 0, free: true })] })).includes('price'), 'free needs a reason');
  assert.ok(rulesOf(request({ items: [item({ unit_price: 0.5, free: true, free_reason: 'local model' })] })).includes('price'), 'a free item carries no price');
  assert.deepEqual(rulesOf(request({ items: [item({ unit_price: null, free: true, free_reason: 'runs on this machine' })] })), []);
  const text = gateText(buildEstimate(request({ items: [item({ unit_price: null, free: true, free_reason: 'runs on this machine' })] })));
  assert.match(text, /free: runs on this machine/);
});

test('amounts that are not finite are refused instead of printed', () => {
  assert.ok(rulesOf(request({ items: [item({ unit_price: 1e308, quantity_per_job: 1e10 })] })).includes('amount'));
  assert.ok(rulesOf(request({ items: [item({ unit_price: 1e308, jobs: 2 }), item({ unit_price: 1e308, jobs: 2 })] })).includes('amount'));
});

test('the sum is rounded up once, and a spend above zero never prints as zero', () => {
  const tiny = buildEstimate(request({ items: [item({ unit_price: 0.00001, quantity_per_job: 300, max_retries: 0 })] }));
  assert.deepEqual(tiny.totals, [{ currency: 'USD', expected: 0.01, worst_case: 0.01 }]);
  assert.match(gateText(tiny), /Total: USD 0\.01 expected/);
  const lines = Array.from({ length: 200 }, (_, i) => item({ label: `line ${i}`, unit_price: 0.00395, max_retries: 0 }));
  const many = buildEstimate(request({ items: lines }));
  assert.equal(many.totals[0].expected, 0.79, 'the true total, not 200 rounded lines');
  assert.doesNotMatch(gateText(many), /USD 0\.00/);
});

test('currencies are never added together, in the estimate or in the log', () => {
  const mixed = buildEstimate(request({ items: [item({ unit_price: 2 }), item({ unit_price: 10, currency: 'BRL' })] }));
  assert.deepEqual(mixed.totals, [{ currency: 'USD', expected: 2, worst_case: 4 }, { currency: 'BRL', expected: 10, worst_case: 20 }]);
  assert.match(gateText(mixed), /Total: USD 2\.00 expected[^\n]*\nTotal: BRL 10\.00 expected/);
  const totals = totalLog([entry(), entry({ job_id: 'job-2', cost: 5, currency: 'BRL' })]);
  assert.deepEqual({ ...totals.totals }, { USD: 1, BRL: 5 });
  assert.deepEqual({ ...totals.by_approval.a1.cost }, { USD: 1, BRL: 5 });
  const findings = compareWithApprovals(totals, [{ id: 'a1', estimate: 10, currency: 'USD', max_jobs: 5 }], 'USD');
  assert.ok(findings.some((f) => f.rule === 'currency'), 'spend in a currency the approval does not name is an error');
});

test('the log is append-only: logging a job again never lowers the total', () => {
  const totals = totalLog([entry({ cost: 2 }), entry({ cost: 0 })]);
  assert.deepEqual({ ...totals.totals }, { USD: 2 });
  assert.equal(totals.jobs, 1);
  const twice = totalLog([entry({ status: 'submitted', cost: 0 }), entry({ cost: 1.5 }), entry({ cost: 0.5, note: 'upscale billed later' })]);
  assert.deepEqual({ ...twice.totals }, { USD: 2 });
});

test('shot ids are compared without case or surrounding spaces when a job is in an unknown state', () => {
  const earlier = [entry({ shot: 'sq', status: 'unknown', job_id: null, cost: 0 })];
  for (const shot of ['SQ', ' sq', 'Sq ']) {
    const errors = entryErrors(entry({ shot, status: 'submitted', job_id: 'job-9', cost: 0 }), earlier);
    assert.ok(errors.some((f) => f.rule === 'unknown-status'), `"${shot}" is the same shot`);
  }
});

test('an unknown job confirmed missing leaves no job behind and needs a note', () => {
  const unknown = entry({ status: 'unknown', job_id: null, cost: 0 });
  assert.ok(entryErrors(entry({ status: 'checked-missing', job_id: null, cost: 0, settles: unknown.at }), [unknown]).some((f) => f.rule === 'schema'));
  assert.ok(entryErrors(entry({ status: 'checked-missing', job_id: null, cost: 3, note: 'looked', settles: unknown.at }), [unknown]).some((f) => f.rule === 'schema'), 'a job that never arrived was not billed');
  const missing = entry({ status: 'checked-missing', job_id: null, cost: 0, note: 'not in the provider job list at 10:05', settles: unknown.at });
  assert.deepEqual(entryErrors(missing, [unknown]), []);
  const totals = totalLog([unknown, missing, entry({ job_id: 'job-2' })]);
  assert.equal(totals.jobs, 1, 'only the job that exists is counted');
  assert.equal(totals.by_approval.a1.unknown, 0);
  assert.deepEqual(compareWithApprovals(totals, [{ id: 'a1', estimate: 5, max_jobs: 1, max_retries: 0 }], 'USD'), []);
});

test('an unknown job with no id can be recorded as found, with a note, and is counted once', () => {
  const unknown = entry({ status: 'unknown', job_id: null, cost: 0 });
  const found = entry({ status: 'done', job_id: 'job-7', cost: 2, note: 'found in the provider job list', settles: unknown.at });
  assert.deepEqual(entryErrors(found, [unknown]), []);
  assert.ok(entryErrors(entry({ status: 'submitted', job_id: 'job-8', cost: 0 }), [unknown]).length > 0, 'no note, no resolution');
  assert.equal(totalLog([unknown, found]).jobs, 1);
});

test('cost.mjs estimate has no way to move the date the prices are checked against', () => {
  const dir = tempDir();
  const good = writeJson(dir, 'request.json', request());
  const out = run('cost', ['estimate', good, '--today', TODAY]);
  assert.equal(out.code, 2);
  assert.match(out.stderr, /unknown option --today/);
});

// ---------- second review round ----------
const lineOf = (extra = {}) => JSON.stringify(entry(extra));
const linesIn = (file) => readFileSync(file, 'utf8').trim().split('\n');

test('an approval, a currency or a shot named like an object key is plain text to the log', () => {
  const dir = tempDir();
  const file = join(dir, 'spend-log.jsonl');
  for (const name of ['__proto__', 'constructor', 'toString']) {
    const out = run('cost', logArgs(file, { approval: name, shot: name, currency: name, 'job-id': `job-${name}` }));
    assert.equal(out.code, 0, `${name}: ${out.stderr}`);
  }
  assert.equal(linesIn(file).length, 3);
  const totals = JSON.parse(run('cost', ['total', '--log', file, '--json']).stdout);
  assert.equal(totals.jobs, 3);
  assert.equal(totals.by_approval.__proto__.cost.__proto__, 3.4);
  assert.equal(totalLog([entry({ approval: '__proto__' })]).by_approval.__proto__.jobs, 1);
});

test('a log line that was edited by hand stops total and log, with its line number', () => {
  const bad = [{ cost: -5 }, { cost: '3' }, { cost: null }, { currency: '' }, { approval: undefined }, { status: 'paid' }, { job_id: null }, { at: 'yesterday' }, { shot: 7 }, { take: 1.5 }];
  for (const edit of bad) {
    const dir = tempDir();
    const file = join(dir, 'spend-log.jsonl');
    writeFileSync(file, `${lineOf()}\n${lineOf(edit)}\n`);
    const total = run('cost', ['total', '--log', file]);
    assert.equal(total.code, 1, JSON.stringify(edit));
    assert.match(total.stderr, /line 2/, JSON.stringify(edit));
    assert.equal(run('cost', logArgs(file, { 'job-id': 'job-2' })).code, 1, JSON.stringify(edit));
    assert.equal(linesIn(file).length, 2, 'nothing is appended to a log that does not add up');
  }
  const huge = join(tempDir(), 'spend-log.jsonl');
  writeFileSync(huge, `${lineOf().replace('"cost":1', '"cost":1e999')}\n`);
  assert.equal(run('cost', ['total', '--log', huge]).code, 1, 'a cost that is not a finite number');
  assert.throws(() => parseLog(`${lineOf({ cost: -1 })}\n`, 'x.jsonl'), /line 1/);
});

test('six receipts logged at the same moment are all kept', async () => {
  const dir = tempDir();
  const file = join(dir, 'spend-log.jsonl');
  const one = (n) => new Promise((done) => {
    const child = spawn(process.execPath, [join(SCRIPTS, 'cost.mjs'), ...logArgs(file, { shot: `s${n}`, 'job-id': `job-${n}` })], { cwd: dir, stdio: 'ignore' });
    child.on('close', done);
  });
  const codes = await Promise.all([1, 2, 3, 4, 5, 6].map(one));
  assert.deepEqual(codes, [0, 0, 0, 0, 0, 0]);
  assert.equal(linesIn(file).length, 6);
  assert.equal(JSON.parse(run('cost', ['total', '--log', file, '--json']).stdout).jobs, 6);
});

test('an unknown job is settled only by a line that points at it', () => {
  const unknown = entry({ status: 'unknown', job_id: null, cost: 0 });
  const rulesFor = (extra) => entryErrors(entry(extra), [unknown]).map((f) => f.rule);
  assert.deepEqual(rulesFor({ status: 'done', job_id: 'job-7', cost: 2, note: 'a new job, nothing was checked' }), ['unknown-status'], 'a note and an id are not a check');
  assert.deepEqual(rulesFor({ status: 'checked-missing', job_id: null, cost: 0, note: 'looked' }), ['unknown-status'], 'checked-missing must say which line it settles');
  assert.deepEqual(rulesFor({ status: 'done', job_id: 'job-7', cost: 2, note: 'found', settles: 'some other time' }), ['unknown-status']);
  assert.deepEqual(rulesFor({ status: 'done', job_id: 'job-7', cost: 2, settles: unknown.at }), ['schema'], 'the settling line says how the job was checked');
  assert.deepEqual(rulesFor({ status: 'done', job_id: 'job-7', cost: 2, note: 'found in the job list', settles: unknown.at }), []);
  assert.deepEqual(rulesFor({ status: 'checked-missing', job_id: null, cost: 0, note: 'not in the job list', settles: unknown.at }), []);
  assert.deepEqual(rulesFor({ status: 'unknown', job_id: null, cost: 0, note: 'still nothing', settles: unknown.at }), ['unknown-status'], 'an unknown line settles nothing');
  assert.ok(entryErrors(entry({ note: 'found', settles: unknown.at }), []).some((f) => f.rule === 'unknown-status'), '--settles with nothing to settle');
  const found = entry({ status: 'done', job_id: 'job-7', cost: 2, note: 'found', settles: unknown.at });
  assert.equal(totalLog([unknown, found]).jobs, 1);
  assert.equal(totalLog([unknown, entry({ shot: 's02', job_id: 'job-8', note: 'x' })]).jobs, 2, 'an unsettled unknown job is still counted');
});

test('cost.mjs log --settles: the refusal names the timestamp to pass', () => {
  const dir = tempDir();
  const file = join(dir, 'spend-log.jsonl');
  assert.equal(run('cost', logArgs(file, { status: 'unknown', cost: '0', 'job-id': null })).code, 0);
  const at = JSON.parse(linesIn(file)[0]).at;
  const blind = run('cost', logArgs(file, { 'job-id': 'job-9', note: 'trying again' }));
  assert.equal(blind.code, 1);
  assert.ok(blind.stderr.includes(`--settles ${at}`), blind.stderr);
  assert.equal(run('cost', logArgs(file, { 'job-id': 'job-9', note: 'found in the provider job list', settles: at })).code, 0);
  assert.equal(run('cost', logArgs(file, { 'job-id': 'job-10', cost: '0', status: 'submitted' })).code, 0);
});

test('rounding up stays exact for large amounts', () => {
  assert.equal(roundUp(1234567.001), 1234567.01);
  assert.equal(roundUp(100000000.0005), 100000000.01);
  assert.equal(roundUp(0.1 + 0.2), 0.3);
  assert.equal(roundUp(6.8), 6.8);
  const big = buildEstimate(request({ items: [item({ unit_price: 1234567.001, max_retries: 0 })] }));
  assert.match(gateText(big), /Total: USD 1234567\.01 expected/);
});

test('an approval with no currency, in a sheet with none, is an error and sums nothing across currencies', () => {
  const totals = totalLog([entry({ cost: 4 }), entry({ job_id: 'job-2', cost: 4, currency: 'BRL' })]);
  const findings = compareWithApprovals(totals, [{ id: 'a1', estimate: 5, max_jobs: 5 }], null);
  assert.deepEqual(findings.map((f) => `${f.severity}:${f.rule}`), ['error:currency']);
  assert.match(findings[0].message, /no currency/);
});

test('prices read today are not "in the future" when the record carries a time', () => {
  const stamp = `${TODAY}T23:59:59Z`;
  assert.deepEqual(rulesOf(request({ rates_checked_at: stamp })), []);
  const tomorrow = new Date(Date.now() + DAY_MS).toISOString().slice(0, 10);
  assert.ok(rulesOf(request({ rates_checked_at: tomorrow })).includes('rates'));
});

test('--cost takes a plain decimal: no hex, no exponent, at most six decimals', () => {
  const dir = tempDir();
  const file = join(dir, 'spend-log.jsonl');
  for (const cost of ['0x10', '1e-9', '1e3', '.5', '5.', '+5', '0.0000001', ' 5', 'Infinity']) {
    assert.equal(run('cost', logArgs(file, { cost })).code, 1, cost);
  }
  assert.equal(existsSync(file), false);
  const small = run('cost', logArgs(file, { cost: '0.004' }));
  assert.equal(small.code, 0);
  assert.match(small.stdout, /USD 0\.01 /, 'a cost above zero never prints as zero');
});
