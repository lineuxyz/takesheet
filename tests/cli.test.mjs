// Behaviour every script shares: help, usage errors, running through a symlinked folder, input
// decoding and the rules for --out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SCRIPT_NAMES, linkedScripts, run, tempDir, validSheet, writeJson } from './support/helpers.mjs';

const PLAN = { preset: 'instagram-reels', width: 1080, height: 1920, fps: 30 };
const NARRATION = { language: 'en', segments: [{ id: 'n1', start_s: 0.5, end_s: 2.5, text: 'One ring, one stone.' }] };

test('every script prints help and exits 0', () => {
  for (const name of SCRIPT_NAMES) {
    const out = run(name, ['--help']);
    assert.equal(out.code, 0, `${name} --help`);
    assert.match(out.stdout, /Usage:/, `${name} --help prints usage`);
    assert.match(out.stdout, /Exit codes:/, `${name} --help lists exit codes`);
  }
});

test('every script rejects an unknown option with exit code 2', () => {
  for (const name of SCRIPT_NAMES) {
    const args = name === 'cost' ? ['estimate', '--nope'] : ['--nope'];
    const out = run(name, args);
    assert.equal(out.code, 2, `${name} --nope`);
    assert.match(out.stderr, /unknown option --nope/);
  }
});

test('every script does its work when reached through a symlinked folder', () => {
  const scriptsDir = linkedScripts();
  const dir = tempDir();
  const plan = writeJson(dir, 'plan.json', PLAN);
  const narration = writeJson(dir, 'narration.json', NARRATION);
  const sheet = writeJson(dir, 'takesheet.json', validSheet());
  const request = writeJson(dir, 'request.json', { currency: 'USD', rates_checked_at: new Date().toISOString().slice(0, 10), rates_source: 'test', items: [{ label: 'x', provider: 'p', model: 'm', unit: 'second', unit_price: 1, quantity_per_job: 5, jobs: 1 }] });
  const consent = writeJson(dir, 'consent.json', {});
  const cases = [
    ['presets', ['--list'], /instagram-reels/],
    ['check-export', [plan], /safe area x 65-1015, y 269-1248/],
    ['captions', [narration], /00:00:00,500 --> 00:00:02,500/],
    ['check-sheet', [sheet], /0 error\(s\)/],
    ['cost', ['estimate', request], /Spend approval needed/],
    ['check-consent', [consent], /Do not clone, dub or lip-sync/],
    ['shot-prompt', [sheet], /still: {2}A plain yellow-gold band/],
    ['qc-media', [plan, '--ffprobe', join(dir, 'missing-ffprobe')], null],
  ];
  for (const [name, args, expected] of cases) {
    const out = run(name, args, { scriptsDir });
    if (expected) assert.match(out.stdout, expected, `${name} through a symlink printed its result`);
    else assert.match(out.stderr, /could not be run as ffprobe/, `${name} through a symlink reached its own code`);
  }
});

test('a JSON input with a byte order mark is read', () => {
  const dir = tempDir();
  const path = join(dir, 'plan.json');
  writeFileSync(path, String.fromCharCode(0xFEFF) + JSON.stringify(PLAN));
  const out = run('check-export', [path]);
  assert.equal(out.code, 0, out.stderr);
});

test('an input that is not UTF-8 is refused with a clear message', () => {
  const dir = tempDir();
  const path = join(dir, 'plan.json');
  writeFileSync(path, Buffer.from([0x7b, 0x22, 0xff, 0xfe, 0x22, 0x7d]));
  const out = run('check-export', [path]);
  assert.equal(out.code, 2);
  assert.match(out.stderr, /not valid UTF-8/);
});

test('a missing input file and invalid JSON are usage errors', () => {
  const dir = tempDir();
  assert.equal(run('check-sheet', [join(dir, 'nope.json')]).code, 2);
  const bad = join(dir, 'bad.json');
  writeFileSync(bad, '{ not json');
  const out = run('check-sheet', [bad]);
  assert.equal(out.code, 2);
  assert.match(out.stderr, /not valid JSON/);
});

test('--out must carry the right extension', () => {
  const dir = tempDir();
  const plan = writeJson(dir, 'plan.json', PLAN);
  const out = run('check-export', [plan, '--out', join(dir, 'report.txt')]);
  assert.equal(out.code, 2);
  assert.match(out.stderr, /must end in \.json/);
  assert.equal(existsSync(join(dir, 'report.txt')), false);
});

test('--out never replaces a file the script did not write', () => {
  const dir = tempDir();
  const plan = writeJson(dir, 'plan.json', PLAN);
  const foreign = join(dir, 'package.json');
  writeFileSync(foreign, '{"name":"someone-elses-project"}');
  const out = run('check-export', [plan, '--out', foreign]);
  assert.equal(out.code, 2);
  assert.match(out.stderr, /already exists and is not a report written by check-export\.mjs/);
  assert.equal(readFileSync(foreign, 'utf8'), '{"name":"someone-elses-project"}');
});

test('--out refuses a symbolic link, dangling or not', () => {
  const dir = tempDir();
  const plan = writeJson(dir, 'plan.json', PLAN);
  const target = join(dir, 'precious.json');
  writeFileSync(target, '{"keep":"me"}');
  const link = join(dir, 'report.json');
  symlinkSync(target, link);
  const out = run('check-export', [plan, '--out', link]);
  assert.equal(out.code, 2);
  assert.match(out.stderr, /symbolic link/);
  assert.equal(readFileSync(target, 'utf8'), '{"keep":"me"}');
  const dangling = join(dir, 'dangling.json');
  symlinkSync(join(dir, 'does-not-exist.json'), dangling);
  assert.equal(run('check-export', [plan, '--out', dangling]).code, 2);
  assert.equal(existsSync(join(dir, 'does-not-exist.json')), false);
});

test('--out replaces its own earlier report', () => {
  const dir = tempDir();
  const plan = writeJson(dir, 'plan.json', PLAN);
  const report = join(dir, 'report.json');
  assert.equal(run('check-export', [plan, '--out', report]).code, 0);
  const again = run('check-export', [plan, '--out', report]);
  assert.equal(again.code, 0, again.stderr);
  assert.equal(JSON.parse(readFileSync(report, 'utf8')).generated_by, 'takesheet/check-export.mjs');
  // A report of another takesheet script is still foreign to this one.
  const other = run('check-sheet', [writeJson(dir, 'takesheet.json', validSheet()), '--out', report]);
  assert.equal(other.code, 2);
});

test('--out does not write into a folder that is missing', () => {
  const dir = tempDir();
  const plan = writeJson(dir, 'plan.json', PLAN);
  const out = run('check-export', [plan, '--out', join(dir, 'no-such-folder', 'report.json')], { cwd: dir });
  assert.equal(out.code, 2);
  mkdirSync(join(dir, 'folder.json'));
  assert.equal(run('check-export', [plan, '--out', join(dir, 'folder.json')]).code, 2);
});
