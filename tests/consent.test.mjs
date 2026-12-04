// The voice-consent record check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkConsent } from '../skills/takesheet/scripts/lib/consent.mjs';
import { clone, run, tempDir, validSheet, writeJson } from './support/helpers.mjs';

const ON = '2026-12-04';
const EVIDENCE_TEXT = 'signed consent';
const EVIDENCE_SHA = createHash('sha256').update(EVIDENCE_TEXT).digest('hex');
const record = () => ({
  takesheet_consent: 1,
  speaker: { name: 'Example Speaker', is_adult: true, is_public_figure: false },
  relationship: 'voice-actor',
  granted_by_speaker: true,
  scope: { uses: ['Narration for the brand launch reel'], commercial: true, languages: ['en', 'pt-BR'], synthetic_speech: true },
  valid_from: '2026-11-01',
  valid_until: '2027-11-01',
  revocable: true,
  revoked: false,
  evidence: { type: 'signed-document', reference: 'example-speaker-signed.pdf', sha256: EVIDENCE_SHA },
  recorded_at: '2026-11-01',
  recorded_by: 'the producer',
});
const errorRules = (rec, options = { on: ON }) => checkConsent(rec, options).filter((f) => f.severity === 'error').map((f) => f.rule);
const change = (edit) => { const rec = clone(record()); edit(rec); return rec; };

test('a complete record is acceptable', () => {
  assert.deepEqual(checkConsent(record(), { on: ON, commercial: true, language: 'pt-BR' }), []);
});

test('a minor is refused even with every other field in place', () => {
  assert.deepEqual(errorRules(change((r) => { r.speaker.is_adult = false; })), ['minor']);
  assert.deepEqual(errorRules(change((r) => { delete r.speaker.is_adult; })), ['minor']);
});

test('a public figure is refused, and so is a record that does not say', () => {
  assert.deepEqual(errorRules(change((r) => { r.speaker.is_public_figure = true; })), ['public-figure']);
  assert.deepEqual(errorRules(change((r) => { delete r.speaker.is_public_figure; })), ['public-figure']);
});

test('consent must come from the speaker and must cover synthetic speech', () => {
  assert.deepEqual(errorRules(change((r) => { r.granted_by_speaker = false; })), ['not-from-speaker']);
  assert.deepEqual(errorRules(change((r) => { r.scope.synthetic_speech = false; })), ['scope']);
});

test('commercial use and language must be inside the scope', () => {
  const personal = change((r) => { r.scope.commercial = false; });
  assert.deepEqual(errorRules(personal, { on: ON, commercial: true }), ['scope']);
  assert.deepEqual(errorRules(personal, { on: ON, commercial: false }), []);
  assert.deepEqual(errorRules(record(), { on: ON, language: 'es' }), ['scope']);
});

test('dates: not yet valid, expired and revoked are refused; no end date is a warning', () => {
  assert.deepEqual(errorRules(record(), { on: '2026-10-01' }), ['dates']);
  assert.deepEqual(errorRules(record(), { on: '2027-12-01' }), ['dates']);
  assert.deepEqual(errorRules(change((r) => { r.revoked = true; })), ['revoked']);
  const open = checkConsent(change((r) => { r.valid_until = null; }), { on: ON });
  assert.deepEqual(open.map((f) => `${f.severity}:${f.rule}`), ['warn:dates']);
});

test('evidence must be named', () => {
  assert.deepEqual(errorRules(change((r) => { delete r.evidence; })), ['evidence']);
  assert.deepEqual(errorRules(change((r) => { r.evidence.sha256 = 'abc'; })), ['evidence']);
});

test('types are checked before use', () => {
  assert.equal(checkConsent(null, { on: ON })[0].rule, 'schema');
  const bad = change((r) => { r.speaker = 'Ana'; r.scope = ['ads']; r.relationship = 7; r.valid_from = 20261101; r.recorded_by = ['me']; });
  assert.ok(errorRules(bad).filter((rule) => rule === 'schema').length >= 5);
  const strings = change((r) => { r.speaker.is_adult = 'true'; r.speaker.is_public_figure = 'false'; r.granted_by_speaker = 'yes'; });
  assert.deepEqual(errorRules(strings), ['minor', 'public-figure', 'not-from-speaker'], 'text that looks like a boolean is not accepted');
});

test('check-consent.mjs: exit codes, --commercial and the evidence hash', () => {
  const dir = tempDir();
  const evidence = join(dir, 'example-speaker-signed.pdf');
  writeFileSync(evidence, EVIDENCE_TEXT);
  const good = writeJson(dir, 'consent.json', record());
  const ok = run('check-consent', [good, '--on', ON, '--commercial']);
  assert.equal(ok.code, 0, ok.stdout);
  assert.match(ok.stdout, /cannot verify whose voice/);
  writeFileSync(evidence, 'something else');
  const mismatch = run('check-consent', [good, '--on', ON]);
  assert.equal(mismatch.code, 1);
  assert.match(mismatch.stdout, /does not match/);
  const celebrity = writeJson(dir, 'celebrity.json', change((r) => { r.speaker.is_public_figure = true; }));
  const refused = run('check-consent', [celebrity, '--on', ON]);
  assert.equal(refused.code, 1);
  assert.match(refused.stdout, /Do not clone, dub or lip-sync/);
  assert.equal(run('check-consent', [good, '--on', 'soon']).code, 2);
  assert.equal(JSON.parse(run('check-consent', [celebrity, '--on', ON, '--json']).stdout).acceptable, false);
});

// ---------- review round ----------
/** A folder with a valid record and its evidence file. Returns the folder. */
function consentFolder(edit = () => {}) {
  const dir = tempDir();
  writeFileSync(join(dir, 'example-speaker-signed.pdf'), EVIDENCE_TEXT);
  writeJson(dir, 'consent.json', change(edit));
  return dir;
}

test('placeholders are not a speaker, an author or a piece of evidence', () => {
  assert.deepEqual(errorRules(change((r) => { r.speaker.name = 'x'; })), ['schema']);
  assert.deepEqual(errorRules(change((r) => { r.evidence.reference = 'n/a'; })), ['evidence']);
  assert.deepEqual(errorRules(change((r) => { delete r.evidence.sha256; })), ['evidence']);
  for (const author of ['claude', 'Claude Code', 'the assistant', 'AI agent', 'ChatGPT']) {
    assert.deepEqual(errorRules(change((r) => { r.recorded_by = author; })), ['recorded-by'], author);
  }
});

test('the scope names its languages, and pt covers pt-BR', () => {
  assert.deepEqual(errorRules(change((r) => { r.scope.languages = []; })), ['schema']);
  assert.deepEqual(errorRules(change((r) => { delete r.scope.languages; })), ['schema']);
  const pt = change((r) => { r.scope.languages = ['pt']; });
  assert.deepEqual(errorRules(pt, { on: ON, language: 'pt-BR' }), []);
  assert.deepEqual(errorRules(record(), { on: ON, language: 'pt' }), []);
  assert.deepEqual(errorRules(pt, { on: ON, language: 'es' }), ['scope']);
});

test('a date that does not exist is not a date', () => {
  assert.deepEqual(errorRules(change((r) => { r.valid_until = '2027-02-31'; })), ['schema']);
  assert.deepEqual(errorRules(change((r) => { r.valid_from = '2026-13-01'; })), ['schema']);
});

test('lip-sync or dubbing needs a record that says so', () => {
  assert.deepEqual(errorRules(record(), { on: ON, lipSync: true }), ['scope']);
  assert.deepEqual(errorRules(change((r) => { r.scope.lip_sync = true; }), { on: ON, lipSync: true }), []);
});

test('check-consent.mjs reads the evidence file named in the record and refuses when it is missing or linked', () => {
  const dir = consentFolder();
  assert.equal(run('check-consent', [join(dir, 'consent.json'), '--on', ON]).code, 0);
  const missing = tempDir();
  writeJson(missing, 'consent.json', record());
  const out = run('check-consent', [join(missing, 'consent.json'), '--on', ON]);
  assert.equal(out.code, 1);
  assert.match(out.stdout, /evidence file .* was not found/);
  const outside = consentFolder((r) => { r.evidence.reference = '../example-speaker-signed.pdf'; });
  assert.match(run('check-consent', [join(outside, 'consent.json'), '--on', ON]).stdout, /inside the folder of the record/);
  const linked = tempDir();
  writeFileSync(join(linked, 'real.pdf'), EVIDENCE_TEXT);
  symlinkSync(join(linked, 'real.pdf'), join(linked, 'example-speaker-signed.pdf'));
  writeJson(linked, 'consent.json', record());
  assert.equal(run('check-consent', [join(linked, 'consent.json'), '--on', ON]).code, 1);
});

test('check-sheet.mjs runs the consent check on the record a cloned voice names', () => {
  const sheetWith = (voice, dir = consentFolder()) => {
    const sheet = validSheet();
    return writeJson(dir, 'takesheet.json', { ...sheet, voice: { engine: 'example-tts', license_commercial: true, hosted: false, ...voice } });
  };
  const good = run('check-sheet', [sheetWith({ mode: 'clone', consent: 'consent.json' })]);
  assert.equal(good.code, 0, good.stdout);
  const gone = run('check-sheet', [sheetWith({ mode: 'clone', consent: 'nowhere.json' })]);
  assert.equal(gone.code, 1);
  assert.match(gone.stdout, /voice-consent/);
  for (const path of ['/etc/passwd', '../consent.json']) {
    const out = run('check-sheet', [sheetWith({ mode: 'clone', consent: path })]);
    assert.equal(out.code, 1, path);
    assert.match(out.stdout, /inside the folder of the take sheet/);
  }
  const bad = consentFolder((r) => { r.speaker.is_public_figure = true; });
  const refused = run('check-sheet', [sheetWith({ mode: 'clone', consent: 'consent.json' }, bad)]);
  assert.equal(refused.code, 1);
  assert.match(refused.stdout, /public figure/);
  const noLipSync = run('check-sheet', [sheetWith({ mode: 'recorded', lip_sync: true, consent: 'consent.json' })]);
  assert.equal(noLipSync.code, 1, 'the record must cover lip-sync');
  assert.match(noLipSync.stdout, /lip_sync/);
  const nested = consentFolder();
  mkdirSync(join(nested, 'voice'));
  assert.equal(run('check-sheet', [sheetWith({ mode: 'recorded', lip_sync: true }, nested)]).code, 1, 'lip-sync with no record');
});

// ---------- second review round ----------
test('revoked must be exactly false, or absent with a warning: text or a number is not "no"', () => {
  for (const value of ['true', 'false', 1, 0, null, 'yes', []]) {
    assert.deepEqual(errorRules(change((r) => { r.revoked = value; })), ['revoked'], JSON.stringify(value));
  }
  assert.deepEqual(checkConsent(change((r) => { r.revoked = false; }), { on: ON }), []);
  const absent = checkConsent(change((r) => { delete r.revoked; }), { on: ON, commercial: true });
  assert.deepEqual(absent.map((f) => `${f.severity}:${f.rule}`), ['warn:revoked'], 'a record that does not say gets a warning');
});

test('an evidence reference that names no file inside the folder is an error, never a skipped check', () => {
  for (const reference of ['.', './', '..ghost', 'sub/..', './.']) {
    const dir = consentFolder((r) => { r.evidence.reference = reference; });
    const out = run('check-consent', [join(dir, 'consent.json'), '--on', ON]);
    assert.equal(out.code, 1, `"${reference}": ${out.stdout}`);
    assert.match(out.stdout, /ERROR evidence/, reference);
  }
});

test('a real evidence file whose name starts with two dots is read, not refused', () => {
  const dir = consentFolder((r) => { r.evidence.reference = '..signed.pdf'; });
  writeFileSync(join(dir, '..signed.pdf'), EVIDENCE_TEXT);
  const out = run('check-consent', [join(dir, 'consent.json'), '--on', ON]);
  assert.equal(out.code, 0, out.stdout);
  writeFileSync(join(dir, '..signed.pdf'), 'another file');
  const changed = run('check-consent', [join(dir, 'consent.json'), '--on', ON]);
  assert.equal(changed.code, 1, 'the file is hashed, so a different file is caught');
  assert.match(changed.stdout, /does not match/);
});

test('an empty evidence file is refused', () => {
  const emptySha = createHash('sha256').update('').digest('hex');
  const dir = consentFolder((r) => { r.evidence.sha256 = emptySha; });
  writeFileSync(join(dir, 'example-speaker-signed.pdf'), '');
  const out = run('check-consent', [join(dir, 'consent.json'), '--on', ON]);
  assert.equal(out.code, 1, out.stdout);
  assert.match(out.stdout, /is empty/);
});

test('recorded_by: an assistant is caught however it is spelt, and a person named Claude is not', () => {
  const agents = ['claude_code', 'ClaudeCode', 'Opus 4', 'Assistant for Maria', 'CLAUDE', 'cl\u200baude', '\uff23\uff4c\uff41\uff55\uff44\uff45 code', 'Claude Sonnet', 'claude-3.5', 'GPT-4o', 'Sonnet 5'];
  for (const author of agents) {
    assert.deepEqual(errorRules(change((r) => { r.recorded_by = author; })), ['recorded-by'], author);
  }
  for (const author of ['Claude Dupont', 'Jean-Claude Martin', 'Maria Opus', 'Ana Sonnet Lima', 'the producer']) {
    assert.deepEqual(errorRules(change((r) => { r.recorded_by = author; })), [], author);
  }
});
