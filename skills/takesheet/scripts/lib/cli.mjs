// Shared helpers for the takesheet command-line scripts: arguments, safe reads, safe writes.
// No dependencies, no network.

import { lstatSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXIT = Object.freeze({ ok: 0, findings: 1, usage: 2, toolMissing: 3 });
export const GENERATOR_KEY = 'generated_by';
const MAX_INPUT_BYTES = 2_000_000;
const MAX_OUTPUT_CHECK_BYTES = 20_000_000;

export class UsageError extends Error {}

/**
 * Parse argv into { flags, positionals }.
 * @param {string[]} argv arguments after the script name
 * @param {{booleans?: string[], values?: string[]}} spec flag names without the leading dashes
 */
export function parseArgs(argv, { booleans = [], values = [] } = {}) {
  const flags = {};
  const positionals = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) { positionals.push(arg); continue; }
    const name = arg.slice(2);
    if (booleans.includes(name)) { flags[name] = true; continue; }
    if (!values.includes(name)) throw new UsageError(`unknown option ${arg}`);
    const value = argv[++i];
    if (value === undefined) throw new UsageError(`${arg} needs a value`);
    flags[name] = value;
  }
  return { flags, positionals };
}

/**
 * True when the module at `metaUrl` is the script Node was started with. Both sides are resolved
 * to real paths, so a script reached through a symlinked folder (install.sh --link) still runs.
 */
export function isMainModule(metaUrl, entry = process.argv[1]) {
  if (!entry) return false;
  try { return realpathSync(entry) === realpathSync(fileURLToPath(metaUrl)); } catch { return false; }
}

/** Decode bytes as UTF-8: a byte order mark is dropped, bytes that are not UTF-8 are refused. */
export function decodeUtf8(bytes, path) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch {
    throw new UsageError(`${path} is not valid UTF-8: save the file as UTF-8 and try again`);
  }
}

/** Read a text file with a size cap and errors a person can act on. */
export function readTextFile(path) {
  let bytes;
  try { bytes = readFileSync(path); } catch (error) { throw new UsageError(`cannot read ${path}: ${error.code ?? error.message}`); }
  if (bytes.length > MAX_INPUT_BYTES) throw new UsageError(`${path} is larger than ${MAX_INPUT_BYTES} bytes`);
  return decodeUtf8(bytes, path);
}

/** Read and parse a JSON file. */
export function readJsonFile(path) {
  const text = readTextFile(path);
  try { return JSON.parse(text); } catch (error) { throw new UsageError(`${path} is not valid JSON: ${error.message}`); }
}

/** What sits at `path` right now, without following a symbolic link; null when nothing is there. */
function entryAt(path) {
  try { return lstatSync(path); } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new UsageError(`cannot inspect ${path}: ${error.code ?? error.message}`);
  }
}

/**
 * Where an output really lands. The folder is resolved through every link on the way and must be
 * the working folder (the one the script was started in) or a folder below it, so "--out ../x" and
 * "--out linked-folder/x" cannot reach outside. The folder must exist; the file name is kept.
 */
export function resolveOutputPath(path) {
  const target = resolve(path);
  let folder;
  try { folder = realpathSync(dirname(target)); } catch { throw new UsageError(`the folder of ${path} does not exist: create it first`); }
  const work = realpathSync(process.cwd());
  if (folder !== work && !folder.startsWith(work + sep)) throw new UsageError(`${path} is outside the working folder: a script writes only in the folder it is run from, or below it`);
  return join(folder, basename(target));
}

/**
 * Guard for every file a script writes. The name must carry one of `extensions`, and the file must
 * land inside the working folder (see resolveOutputPath). A symbolic link at that path is refused,
 * dangling or not. A file already there is replaced only when `isOwnOutput(bytes)` recognises it
 * as an earlier output of the same script. Returns the real path to write.
 * @param {string} path
 * @param {{extensions: string[], isOwnOutput: (bytes: Buffer) => boolean, kind: string}} rule
 */
export function assertWritable(path, { extensions, isOwnOutput, kind }) {
  if (!extensions.includes(extname(path).toLowerCase())) throw new UsageError(`the output file must end in ${extensions.join(' or ')}: ${path}`);
  const real = resolveOutputPath(path);
  const entry = entryAt(real);
  if (!entry) return real;
  if (entry.isSymbolicLink()) throw new UsageError(`${path} is a symbolic link and this script does not write through links: choose another name`);
  const replaceable = entry.isFile() && entry.size <= MAX_OUTPUT_CHECK_BYTES && isOwnOutput(readFileSync(real));
  if (!replaceable) throw new UsageError(`${path} already exists and is not ${kind}: choose another name or remove the file yourself`);
  return real;
}

/** Create a file that must not exist yet. The exclusive flag fails on any entry, a link included. */
function writeNew(path, data) {
  try { writeFileSync(path, data, { flag: 'wx' }); } catch (error) {
    const reason = error.code === 'EEXIST' ? 'something appeared at that path while the script ran' : (error.code ?? error.message);
    throw new UsageError(`cannot write ${path}: ${reason}`);
  }
  return path;
}

/**
 * Write one output file under its rule (see assertWritable). A new file is created exclusively.
 * An earlier output is replaced by renaming a temporary file over it, so the write never goes
 * through a link put there after the check.
 */
export function writeOutput(path, data, rule) {
  const real = assertWritable(path, rule);
  if (!entryAt(real)) return writeNew(real, data);
  const temp = `${real}.tmp-${process.pid}`;
  writeNew(temp, data);
  try { renameSync(temp, real); } catch (error) {
    rmSync(temp, { force: true });
    throw new UsageError(`cannot replace ${path}: ${error.code ?? error.message}`);
  }
  return real;
}

/** Rule for a JSON report written by `script`: replaced only when it carries the same marker. */
export function jsonOutputRule(script) {
  return {
    extensions: ['.json'],
    kind: `a report written by ${script}`,
    isOwnOutput: (bytes) => {
      try { return JSON.parse(bytes.toString('utf8'))?.[GENERATOR_KEY] === `takesheet/${script}`; } catch { return false; }
    },
  };
}

/** Print a JSON report, or write it to --out under the marker rule. Returns the text written. */
export function emitJson(report, script, outPath) {
  const text = `${JSON.stringify({ [GENERATOR_KEY]: `takesheet/${script}`, ...report }, null, 2)}\n`;
  if (outPath) writeOutput(outPath, text, jsonOutputRule(script));
  else process.stdout.write(text);
  return text;
}

// ---------- type checks used by every validator ----------
export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const isText = (v) => typeof v === 'string' && v.trim().length > 0;
export const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(T[\d:.]{1,20}(Z|[+-]\d{2}:\d{2})?)?$/;

/** A date that exists on the calendar: 2027-02-31 is refused, where Date.parse lets it roll over. */
export function isIsoDate(v) {
  if (typeof v !== 'string') return false;
  const match = ISO_DATE.exec(v);
  if (!match || Number.isNaN(Date.parse(v))) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const utc = new Date(Date.UTC(year, month - 1, day));
  return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
}

/** Today as YYYY-MM-DD, in UTC. */
export const todayIso = () => new Date().toISOString().slice(0, 10);

/** A finding every check script reports in the same shape. */
export function finding(severity, rule, message, fix, extra = {}) {
  return { severity, rule, message, fix, ...extra };
}

export const countErrors = (findings) => findings.filter((f) => f.severity === 'error').length;

/** Plain-text lines for a list of findings. */
export function formatFindings(findings) {
  return findings.map((f) => {
    const where = f.where ? ` [${f.where}]` : '';
    return `${f.severity.toUpperCase()} ${f.rule}${where}: ${f.message}${f.fix ? `\n  Fix: ${f.fix}` : ''}`;
  });
}

/** Run a CLI main function and turn thrown errors into a one-line message and an exit code. */
export function runCli(main, name) {
  try {
    const code = main(process.argv.slice(2));
    if (typeof code === 'number') process.exitCode = code;
  } catch (error) {
    const usage = error instanceof UsageError;
    console.error(`${name}: ${error.message}${usage ? ' (see --help)' : ''}`);
    process.exitCode = usage ? EXIT.usage : (error.exitCode ?? EXIT.findings);
  }
}
