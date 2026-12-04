// The take sheet validator: shape, and the rules about money, product truth, text and consent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSheet } from '../skills/takesheet/scripts/lib/sheet.mjs';
import { clone, run, tempDir, validSheet, writeJson } from './support/helpers.mjs';

const errorsOf = (sheet) => validateSheet(sheet).findings.filter((f) => f.severity === 'error').map((f) => f.rule);
const change = (edit) => { const sheet = clone(validSheet()); edit(sheet); return sheet; };
const hero = (sheet) => sheet.shots[1];

test('the reference sheet is valid and reports its totals', () => {
  const { findings, totals } = validateSheet(validSheet());
  assert.deepEqual(findings, []);
  assert.deepEqual(totals, { shots: 2, seconds: 9, approvals: 1, recorded_cost: 6.8 });
});

test('a submitted take with no approval is an error that says a key is not an approval', () => {
  const sheet = change((s) => { delete hero(s).takes[1].approval; });
  const hit = validateSheet(sheet).findings.find((f) => f.rule === 'spend-approval');
  assert.equal(hit.severity, 'error');
  assert.match(hit.fix, /A key is not an approval/);
  assert.equal(hit.where, 'shot s02 take 2');
});

test('an approval that is missing who, when or how much does not count', () => {
  for (const key of ['approved_by', 'approved_at', 'max_jobs', 'estimate', 'rates_checked_at', 'model']) {
    const sheet = change((s) => { delete s.spend.approvals[0][key]; });
    assert.ok(errorsOf(sheet).includes('spend-approval'), `missing ${key}`);
  }
});

test('an approval for one model does not cover another', () => {
  const sheet = change((s) => { hero(s).takes[1].model = 'example-video-2'; });
  assert.ok(errorsOf(sheet).includes('spend-approval'));
});

test('more takes or more cost than approved is an error', () => {
  const moreTakes = change((s) => { hero(s).takes.push({ n: 3, approval: 'a1', provider: 'example-host', model: 'example-video-1', model_checked_at: '2026-12-04', job_id: 'job-3', status: 'done', cost: 0 }); });
  assert.ok(errorsOf(moreTakes).includes('over-approval'));
  const moreCost = change((s) => { hero(s).takes[1].cost = 9; });
  assert.ok(errorsOf(moreCost).includes('over-approval'));
});

test('a planned take needs no approval', () => {
  const sheet = change((s) => { hero(s).takes = [{ n: 1, status: 'planned' }]; delete hero(s).selected_take; });
  assert.deepEqual(errorsOf(sheet), []);
});

test('a video take before an approved still is an error', () => {
  assert.ok(errorsOf(change((s) => { hero(s).still.approved = false; })).includes('still-first'));
  assert.ok(errorsOf(change((s) => { delete hero(s).still; })).includes('still-first'));
});

test('a product shot must start from a real photo listed in the brief', () => {
  assert.ok(errorsOf(change((s) => { delete hero(s).still.product_reference; })).includes('product-reference'));
  assert.ok(errorsOf(change((s) => { hero(s).still.product_reference = 'ref/other.jpg'; })).includes('product-reference'));
  assert.ok(errorsOf(change((s) => { hero(s).still.origin = 'generated'; })).includes('product-reference'));
});

test('on-screen text left to a model is an error', () => {
  const sheet = change((s) => { hero(s).on_screen_text = [{ text: 'R$ 1.290', kind: 'price', layer: 'generated' }]; });
  const hit = validateSheet(sheet).findings.find((f) => f.rule === 'text-in-edit');
  assert.equal(hit.severity, 'error');
  assert.match(hit.message, /composed in the edit, never generated/);
});

test('an approved take that changed the product, or was never compared, is an error', () => {
  assert.ok(errorsOf(change((s) => { hero(s).takes[1].product_check = 'changed'; })).includes('product-changed'));
  assert.ok(errorsOf(change((s) => { delete hero(s).takes[1].product_check; })).includes('product-changed'));
});

test('the cut cannot point at a rejected or missing take', () => {
  assert.ok(errorsOf(change((s) => { hero(s).selected_take = 1; })).includes('selected-take'));
  assert.ok(errorsOf(change((s) => { hero(s).selected_take = 7; })).includes('selected-take'));
});

test('a new take after an unknown result needs a status check first', () => {
  const blind = change((s) => { hero(s).takes[0] = { n: 1, approval: 'a1', provider: 'example-host', model: 'example-video-1', model_checked_at: '2026-12-04', status: 'unknown' }; });
  const hit = validateSheet(blind).findings.find((f) => f.rule === 'unknown-status');
  assert.match(hit.fix, /Ask the provider for the job status first/);
  const checked = change((s) => { hero(s).takes[0] = { n: 1, approval: 'a1', provider: 'example-host', model: 'example-video-1', model_checked_at: '2026-12-04', status: 'unknown', status_checked_at: '2026-12-04T11:00:00Z' }; });
  assert.equal(errorsOf(checked).includes('unknown-status'), false);
});

test('a model id with no check date is an error once submitted and a warning while planned', () => {
  assert.ok(errorsOf(change((s) => { delete hero(s).takes[1].model_checked_at; })).includes('model-checked'));
  const planned = change((s) => { hero(s).takes = [{ n: 1, status: 'planned', model: 'example-video-1' }]; delete hero(s).selected_take; });
  const hit = validateSheet(planned).findings.find((f) => f.rule === 'model-checked');
  assert.equal(hit.severity, 'warn');
});

test('a non-commercial model in a commercial piece is an error, for video and for voice', () => {
  assert.ok(errorsOf(change((s) => { hero(s).takes[1].license_commercial = false; })).includes('noncommercial-model'));
  assert.ok(errorsOf(change((s) => { s.voice.license_commercial = false; })).includes('noncommercial-model'));
  const personal = change((s) => { s.brief.commercial = false; s.voice.license_commercial = false; });
  assert.equal(errorsOf(personal).includes('noncommercial-model'), false);
});

test('a cloned voice needs a consent record; hosted speech needs an approval', () => {
  assert.ok(errorsOf(change((s) => { s.voice = { mode: 'clone', engine: 'x' }; })).includes('voice-consent'));
  assert.equal(errorsOf(change((s) => { s.voice = { mode: 'clone', engine: 'x', consent: 'consent/ana.json' }; })).includes('voice-consent'), false);
  assert.ok(errorsOf(change((s) => { s.voice = { mode: 'tts', hosted: true, generated: true }; })).includes('spend-approval'));
  assert.ok(errorsOf(change((s) => { s.voice = { mode: 'tts', hosted: true }; })).includes('spend-approval'), 'hosted speech with "generated" left out is treated as generated');
  assert.ok(errorsOf(change((s) => { s.voice = { mode: 'tts', engine: 'paid-tts' }; })).includes('schema'), '"hosted" must be stated for synthetic speech');
  const planned = validateSheet(change((s) => { s.voice = { mode: 'tts', hosted: true, generated: false }; })).findings.filter((f) => f.where === 'voice');
  assert.deepEqual(planned.map((f) => `${f.severity}:${f.rule}`), ['warn:spend-approval'], 'planned hosted speech is a warning until it has an approval');
  assert.ok(errorsOf(change((s) => { s.voice = { mode: 'recorded', lip_sync: true }; })).includes('voice-consent'), 'lip-sync needs a consent record too');
});

test('generated shots force the AI flags on every export', () => {
  assert.ok(errorsOf(change((s) => { s.exports[0].ai_generated = false; })).includes('ai-label'));
  assert.ok(errorsOf(change((s) => { s.exports[0].ai_realistic = false; })).includes('ai-label'));
});

test('durations that do not add up are a warning', () => {
  const sheet = change((s) => { s.brief.duration_s = 15; });
  const hit = validateSheet(sheet).findings.find((f) => f.rule === 'duration');
  assert.equal(hit.severity, 'warn');
});

test('types are checked before use', () => {
  assert.equal(validateSheet([]).findings[0].rule, 'schema');
  const bad = change((s) => { s.project = ['x']; s.brief.modes = 'motion'; s.shots[0].duration_s = '3'; s.shots[1].takes = 'none'; s.spend.approvals = {}; s.voice = 'tts'; s.exports = 'reel'; });
  const rulesHit = validateSheet(bad).findings.filter((f) => f.rule === 'schema');
  assert.ok(rulesHit.length >= 7, `got ${rulesHit.length}`);
  assert.ok(errorsOf(change((s) => { s.shots.push(clone(s.shots[0])); })).includes('schema'), 'duplicate shot id');
});

test('check-sheet.mjs: exit codes and the JSON report', () => {
  const dir = tempDir();
  const good = writeJson(dir, 'good.json', validSheet());
  assert.equal(run('check-sheet', [good]).code, 0);
  const bad = writeJson(dir, 'bad.json', change((s) => { delete hero(s).takes[1].approval; }));
  const out = run('check-sheet', [bad]);
  assert.equal(out.code, 1);
  assert.match(out.stdout, /ERROR spend-approval \[shot s02 take 2\]/);
  const json = JSON.parse(run('check-sheet', [bad, '--json']).stdout);
  assert.equal(json.generated_by, 'takesheet/check-sheet.mjs');
  assert.ok(json.errors >= 1);
});

// ---------- narration made on the user's machine ----------
test('a local voice records its model, licence and why it was free; "free" is refused for hosted speech', () => {
  const local = { mode: 'tts', engine: 'a local engine', model: 'a-model-id', license: 'Apache-2.0', voice: 'a_voice', hosted: false, generated: true, license_commercial: true, free: true, free_reason: 'the model runs on this machine', cost: 0 };
  assert.deepEqual(validateSheet(change((s) => { s.voice = local; })).findings, []);
  assert.ok(errorsOf(change((s) => { s.voice = { ...local, hosted: true, approval: 'a1' }; })).includes('free'), 'a hosted service is never free');
  assert.ok(errorsOf(change((s) => { s.voice = { ...local, free_reason: undefined }; })).includes('free'), 'free needs its reason');
  assert.ok(errorsOf(change((s) => { s.voice = { ...local, cost: 2 }; })).includes('free'), 'free and a cost above zero contradict each other');
  assert.ok(errorsOf(change((s) => { s.voice = { ...local, model: 7, license: [], free: 'yes', cost: '0' }; })).includes('schema'));
});
