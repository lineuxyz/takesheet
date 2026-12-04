// The consent check that touches the disk: it reads the record, finds the evidence file the record
// names and compares its SHA-256 with the one written in the record. check-consent.mjs and
// check-sheet.mjs both go through here, so a take sheet cannot point at a record nobody checked.

import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { UsageError, finding, isObject, isText, readJsonFile } from './cli.mjs';
import { SHA256, checkConsent, evidencePathError, isPlainRelativePath, needsConsent } from './consent.mjs';

const MAX_EVIDENCE_BYTES = 200_000_000;
const FIX_EVIDENCE = 'Keep the evidence file next to the record, under the name the record gives, and do not edit it after hashing.';
const FIX_SHEET = 'Keep the consent record in the folder of the take sheet and run check-consent.mjs on it. No valid record, no clone, dub or lip-sync.';
const FILE_PROBLEMS = Object.freeze({
  missing: 'was not found',
  link: 'is a symbolic link, and the check does not follow links',
  'not-file': 'is not a regular file',
  outside: 'leads outside the folder through a link',
  'too-large': `is larger than ${MAX_EVIDENCE_BYTES} bytes`,
  empty: 'is empty',
});

/** Absolute path of `reference` when it stays inside `folder`; null when it points elsewhere. */
export function resolveInside(folder, reference) {
  if (!isPlainRelativePath(reference)) return null;
  const target = resolve(folder, reference);
  const fromFolder = relative(folder, target);
  // Compared step by step: "..signed.pdf" is a file name, ".." is the folder above.
  const leaves = fromFolder.split(sep).includes('..');
  return !fromFolder || leaves || isAbsolute(fromFolder) ? null : target;
}

/** 'ok' for a regular file really inside `folder`, else the key of a FILE_PROBLEMS entry. */
export function fileState(folder, path) {
  let entry;
  try { entry = lstatSync(path); } catch { return 'missing'; }
  if (entry.isSymbolicLink()) return 'link';
  if (!entry.isFile()) return 'not-file';
  if (entry.size > MAX_EVIDENCE_BYTES) return 'too-large';
  if (entry.size === 0) return 'empty';
  return realpathSync(path).startsWith(realpathSync(folder) + sep) ? 'ok' : 'outside';
}

const sha256Of = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

/**
 * Findings about the evidence file a record names. A reference that is text and names no file
 * inside the folder (".", "./", a path that climbs out) is an error here: the check is never
 * skipped quietly. A missing reference or hash is left to checkConsent.
 */
export function evidenceFileFindings(record, folder) {
  const evidence = isObject(record) && isObject(record.evidence) ? record.evidence : {};
  if (!isText(evidence.reference)) return [];
  const path = resolveInside(folder, evidence.reference);
  if (!path) return [evidencePathError()];
  if (typeof evidence.sha256 !== 'string' || !SHA256.test(evidence.sha256)) return [];
  const state = fileState(folder, path);
  if (state !== 'ok') return [finding('error', 'evidence', `the evidence file ${evidence.reference} ${FILE_PROBLEMS[state]}`, FIX_EVIDENCE)];
  if (sha256Of(path) === evidence.sha256) return [];
  return [finding('error', 'evidence', `the evidence file ${evidence.reference} does not match "evidence.sha256" in the record`, 'Use the file the record was written for, or write a new record.')];
}

/** Every finding for the record at `recordPath`: its fields, then its evidence file. */
export function checkConsentFile(recordPath, options = {}) {
  const record = readJsonFile(recordPath);
  const fields = checkConsent(record, options);
  const seen = new Set(fields.map((f) => f.message));
  return [...fields, ...evidenceFileFindings(record, dirname(resolve(recordPath))).filter((f) => !seen.has(f.message))];
}

function recordFindings(path, options) {
  try { return checkConsentFile(path, options); } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    return [finding('error', 'voice-consent', `the consent record cannot be used: ${error.message}`, FIX_SHEET)];
  }
}

/**
 * Findings for the consent record a take sheet names, when its voice block needs one. The record
 * is checked for today's date, for the piece's language and commercial use, and for lip-sync.
 */
export function sheetConsentFindings(sheet, sheetPath, on) {
  const voice = isObject(sheet) && isObject(sheet.voice) ? sheet.voice : null;
  if (!voice || !needsConsent(voice) || !isText(voice.consent)) return [];
  const folder = dirname(resolve(sheetPath));
  const brief = isObject(sheet.brief) ? sheet.brief : {};
  const tag = (found) => found.map((f) => ({ ...f, where: 'voice.consent' }));
  const path = resolveInside(folder, voice.consent);
  if (!path) return tag([finding('error', 'voice-consent', `"voice.consent" must be a file inside the folder of the take sheet, and it is "${voice.consent.slice(0, 80)}"`, FIX_SHEET)]);
  const state = fileState(folder, path);
  if (state !== 'ok') return tag([finding('error', 'voice-consent', `the consent record ${voice.consent} ${FILE_PROBLEMS[state]}`, FIX_SHEET)]);
  return tag(recordFindings(path, { on, commercial: brief.commercial === true, language: brief.language ?? null, lipSync: voice.lip_sync === true }));
}
