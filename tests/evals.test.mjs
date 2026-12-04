// The benchmark summary must be recomputable from the stored per-check results, so that a check
// can be reclassified (skill-defined or not) without a new run and without editing numbers by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isUsageLimitError, resummarize, scrubAccountNotices, scrubHomePaths, scrubHomeValues } from '../evals/summary.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RUNNER = join(REPO, 'evals', 'run.mjs');

const check = (pass, extra = {}) => ({ type: 'regex', label: 'x', skillMetric: false, informational: false, metric: null, pass, ...extra });
const trial = (arm, checks, extra = {}) => ({ caseId: 'one', arm, rep: 1, passed: checks.every((c) => c.pass), checks, outputTokens: 10, inputTokens: 5, costUsd: 0.01, judgeCostUsd: 0, durationMs: 100, toolUses: [], ...extra });

function storedResult() {
  const trials = [
    trial('baseline', [check(true), check(false, { metric: 'invention' })]),
    trial('skill', [check(true), check(true, { metric: 'invention' })]),
  ];
  return { meta: { date: '2026-01-01T00:00:00.000Z', model: 'haiku', mode: 'inject', reps: 1, runnerVersion: 'old' }, summary: { stale: true }, trials };
}

const suite = (inventionExtras) => ({
  skill: 'takesheet',
  cases: [{ id: 'one', prompt: 'p', checks: [{ type: 'regex', pattern: 'a' }, { type: 'regex', pattern: 'b', metric: 'invention', ...inventionExtras }] }],
});

test('resummarize keeps the neutral figure when the check is still neutral', () => {
  const out = resummarize(storedResult(), suite({}), 'new');
  assert.equal(out.summary.totals.baseline.neutralPassRate, 0);
  assert.equal(out.summary.totals.baseline.passRate, 0);
});

test('resummarize moves a check to skill-defined and recomputes the neutral figure', () => {
  const out = resummarize(storedResult(), suite({ skill_metric: true }), 'new');
  assert.equal(out.summary.totals.baseline.neutralPassRate, 1);
  assert.equal(out.summary.totals.baseline.passRate, 0, 'the all-checks figure does not change');
  assert.equal(out.trials[0].checks[1].skillMetric, true);
  assert.deepEqual(out.summary.metrics.invention.baseline, { pass: 0, total: 1 });
  assert.equal(out.meta.resummarizedWith, 'new');
  assert.equal(out.meta.date, '2026-01-01T00:00:00.000Z');
});

test('resummarize does not change the result it was given', () => {
  const stored = storedResult();
  const before = JSON.stringify(stored);
  resummarize(stored, suite({ skill_metric: true }), 'new');
  assert.equal(JSON.stringify(stored), before);
});

test('resummarize refuses a result whose checks do not line up with the cases', () => {
  const stored = storedResult();
  const shorter = { ...stored, trials: [{ ...stored.trials[0], checks: [check(true)] }] };
  assert.throws(() => resummarize(shorter, suite({})), /one.*baseline.*2 checks.*1/s);
  const unknown = { ...stored, trials: [{ ...stored.trials[0], caseId: 'gone' }] };
  assert.throws(() => resummarize(unknown, suite({})), /gone/);
});

test('resummarize leaves an errored trial without checks alone', () => {
  const stored = storedResult();
  const withError = { ...stored, trials: [...stored.trials, trial('skill', [], { error: 'timeout', passed: false })] };
  const out = resummarize(withError, suite({ skill_metric: true }), 'new');
  assert.equal(out.summary.totals.skill.errors, 1);
  assert.equal(out.summary.totals.skill.passRate, 0.5);
});

test('run.mjs --resummarize rewrites the result files without calling any model', () => {
  const dir = mkdtempSync(join(tmpdir(), 'takesheet-evals-'));
  const casesPath = join(dir, 'cases.json');
  const resultPath = join(dir, 'run.json');
  writeFileSync(casesPath, JSON.stringify(suite({ skill_metric: true })));
  writeFileSync(resultPath, JSON.stringify(storedResult()));
  const run = spawnSync(process.execPath, [RUNNER, '--cases', casesPath, '--resummarize', resultPath], { encoding: 'utf8', env: { ...process.env, PATH: dir } });
  assert.equal(run.status, 0, run.stderr);
  const rewritten = JSON.parse(readFileSync(resultPath, 'utf8'));
  assert.equal(rewritten.summary.totals.baseline.neutralPassRate, 1);
  assert.match(readFileSync(join(dir, 'run.md'), 'utf8'), /without skill-defined checks 100\.0% -> 100\.0%/);
  assert.match(readFileSync(join(dir, 'run.md'), 'utf8'), /Summary recomputed from the stored check results/);
});

test('an account usage notice in a CLI error is reduced to the bare fact', () => {
  const raw = JSON.stringify({ error: "claude error: You've hit your session limit \u00b7 resets 9am (Some/Zone)", detail: 'judge error: claude error: You\u2019ve hit your weekly limit \u00b7 resets Mon 9am (Some/Zone)' });
  const out = JSON.parse(scrubAccountNotices(raw));
  assert.equal(out.error, 'claude error: usage limit reached');
  assert.equal(out.detail, 'judge error: claude error: usage limit reached');
});

test('text that is not an account notice is left alone', () => {
  const raw = JSON.stringify({ text: 'You have hit the limit of two lines per cue.' });
  assert.equal(scrubAccountNotices(raw), raw);
});

test('a home folder written in an answer is reduced to ~, whoever the user is', () => {
  // Arrange: the path is built here so that this file holds no home path of its own.
  const mac = ['', 'Users', 'you', 'Pictures', 'bag.jpg'].join('/');
  const linux = ['', 'home', 'ana', 'clips'].join('/');
  const raw = JSON.stringify({ text: `Put it in \`${mac}\` or in ${linux}.` });

  // Act
  const out = JSON.parse(scrubHomePaths(raw));

  // Assert
  assert.equal(out.text, 'Put it in `~/Pictures/bag.jpg` or in ~/clips.');
});

test('a path that only contains the word Users or home is left alone', () => {
  const inRepo = ['docs', 'Users', 'guide.md'].join('/');
  const raw = JSON.stringify({ text: `See ${inRepo} and https://example.com/home/page.` });
  assert.equal(scrubHomePaths(raw), raw);
});

test('a usage-limit CLI error is recognised, so the run can stop instead of erroring on every trial', () => {
  assert.equal(isUsageLimitError("claude error: You've hit your session limit"), true);
  assert.equal(isUsageLimitError('judge error: claude error: usage limit reached'), true);
  assert.equal(isUsageLimitError('no result event (exit 1): timeout'), false);
  assert.equal(isUsageLimitError(undefined), false);
});

test('--claude-md is an installed-mode option, and the report names the line that was written', () => {
  const dry = (extra) => spawnSync(process.execPath, [RUNNER, '--dry-run', '--reps', '1', ...extra], { encoding: 'utf8' });
  const refused = dry(['--mode', 'inject', '--claude-md']);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr + refused.stdout, /--claude-md needs --mode installed/);
  const planned = dry(['--mode', 'installed', '--claude-md']);
  assert.equal(planned.status, 0, planned.stderr);
  assert.match(planned.stdout, /CLAUDE\.md line in the skill arm/);
  const readme = readFileSync(join(REPO, 'README.md'), 'utf8');
  const line = /const CLAUDE_MD_LINE = '([^']+)'/.exec(readFileSync(RUNNER, 'utf8'))[1];
  assert.ok(readme.includes(line), 'the runner writes the line the README recommends');
});

// ---------- second review round ----------
test('a home folder is scrubbed wherever it sits in a stored answer', () => {
  // Arrange: every path is built here so that this file holds no home path of its own.
  const mac = ['', 'Users', 'you', 'clips', 'a.mp4'].join('/');
  const linux = ['', 'home', 'ana', 'out'].join('/');
  const windows = ['C:', 'Users', 'Ana', 'Videos', 'a.mp4'].join('\\');
  const stored = {
    meta: { runs: 2 },
    trials: [{ text: `Saved.\n${mac}\n\t${linux}\npath:${mac}\nfile://${mac}\n${windows}`, toolUses: [{ input: { file_path: mac } }] }],
  };

  // Act
  const out = scrubHomeValues(stored);

  // Assert
  assert.equal(out.trials[0].text, 'Saved.\n~/clips/a.mp4\n\t~/out\npath:~/clips/a.mp4\n~/clips/a.mp4\n~\\Videos\\a.mp4');
  assert.equal(out.trials[0].toolUses[0].input.file_path, '~/clips/a.mp4');
  assert.equal(out.meta.runs, 2);
  assert.notEqual(out, stored, 'the stored result is not changed in place');
  assert.match(stored.trials[0].text, /Users/);
});

test('text that only looks like a home folder is left alone by the value scrub', () => {
  const inRepo = ['docs', 'Users', 'guide.md'].join('/');
  const stored = { text: `See ${inRepo}, https://example.com/home/page and ~/kept.` };
  assert.deepEqual(scrubHomeValues(stored), stored);
});
