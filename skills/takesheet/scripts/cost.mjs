#!/usr/bin/env node
// Three subcommands around money: `estimate` builds the text shown to the user before any paid
// call, `log` appends one receipt to the spend log, `total` adds the log up and compares it with
// the approvals in the take sheet. No price is built in and nothing here calls a provider.

import { closeSync, constants, lstatSync, openSync, readFileSync, writeSync } from 'node:fs';
import { EXIT, UsageError, countErrors, decodeUtf8, emitJson, formatFindings, isMainModule, parseArgs, readJsonFile, resolveOutputPath, runCli } from './lib/cli.mjs';
import { DEFAULT_MAX_RETRIES, LOG_MARKER, LOG_STATUSES, LogEntryError, MAX_RATE_AGE_DAYS, buildEstimate, compareWithApprovals, entryErrors, estimateErrors, gateText, parseLog, roundUp, totalLog } from './lib/cost.mjs';

const NAME = 'cost.mjs';
const HELP = `Usage:
  node cost.mjs estimate <request.json> [--json] [--out <estimate.json>]
  node cost.mjs log --log <spend-log.jsonl> --approval <id> --shot <id> --provider <name>
                    --model <id> --status ${LOG_STATUSES.join('|')}
                    --cost <number> --currency <code> [--job-id <id>] [--take <n>] [--note <text>]
                    [--settles <time of the unknown line>]
  node cost.mjs total --log <spend-log.jsonl> [--sheet <takesheet.json>] [--json]

estimate  <request.json>: { "currency", "rates_checked_at", "rates_source",
          "items": [ { "label", "provider", "model", "unit", "unit_price",
                       "quantity_per_job", "jobs", "max_retries", "minimum_per_job",
                       "currency", "free", "free_reason" } ] }
          Prints the approval text: model, count, duration, expected and worst-case cost,
          one total per currency, rounded up to the cent.
          "unit_price" must be above zero. null or 0 is refused unless the item has
          "free": true and a "free_reason" (work that runs on this machine).
          "max_retries" defaults to ${DEFAULT_MAX_RETRIES}, the retry the skill's rules allow.
          Refuses prices with no date, or read more than ${MAX_RATE_AGE_DAYS} days before today.
log       Appends one receipt, in a single write. Lines are never edited: --cost is what this
          line adds to the bill, written as a plain decimal (3.40, not 3.4e0), and every line
          is summed. Refuses a new job for a shot whose earlier job ended in an unknown state
          until a line settles that job: its real status with its job id, or checked-missing.
          The settling line needs --note saying how it was checked and --settles with the
          time ("at") of the unknown line, which the refusal prints.
total     Sums every line per currency, counts each job once, and with --sheet compares each
          approval with what was approved. An approval needs a currency, its own or the
          sheet's. A line that is not in the shape log writes stops log and total.

Exit codes: 0 ok, 1 the input or a line of the log has errors, or spend is over what was
approved, 2 wrong usage.`;

// A cost is typed as a plain decimal. Number() would also take "0x10", "1e3" and " 5".
const PLAIN_DECIMAL = /^\d{1,12}(\.\d{1,6})?$/;

const moneyList = (sums) => Object.entries(sums).map(([currency, amount]) => `${currency} ${roundUp(amount).toFixed(2)}`).join('; ') || 'nothing';
const sumLine = (totals) => `${totals.jobs} job(s) in ${totals.entries} line(s), total ${moneyList(totals.totals)}.`;

function printFindings(findings) {
  for (const line of formatFindings(findings)) console.error(line);
}

function estimate(argv) {
  const { flags, positionals } = parseArgs(argv, { booleans: ['json'], values: ['out'] });
  if (positionals.length !== 1) throw new UsageError('estimate needs exactly one request file');
  const today = new Date().toISOString().slice(0, 10);
  const request = readJsonFile(positionals[0]);
  const errors = estimateErrors(request, today);
  if (errors.length) { printFindings(errors); return EXIT.findings; }
  const result = buildEstimate(request);
  if (flags.out) emitJson(result, NAME, flags.out);
  if (flags.json) emitJson(result, NAME);
  else console.log(gateText(result));
  return EXIT.ok;
}

/** Read an existing spend log without following a link. Returns '' when there is none yet. */
function readLog(path) {
  if (!path) throw new UsageError('--log <spend-log.jsonl> is required');
  if (!path.toLowerCase().endsWith('.jsonl')) throw new UsageError(`the spend log must end in .jsonl: ${path}`);
  let entry;
  try { entry = lstatSync(path); } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw new UsageError(`cannot inspect ${path}: ${error.code ?? error.message}`);
  }
  if (entry.isSymbolicLink()) throw new UsageError(`${path} is a symbolic link and this script does not write through links: choose another name`);
  if (!entry.isFile()) throw new UsageError(`${path} is not a file`);
  return decodeUtf8(readFileSync(path), path);
}

/** A file that is not a spend log is wrong usage (2); a spend log with a bad line is an error (1). */
function parseLogOrFail(text, path) {
  try { return parseLog(text, path); } catch (error) {
    if (error instanceof LogEntryError) throw error;
    throw new UsageError(error.message);
  }
}

/**
 * Add one line to the log in a single append, so receipts written at the same moment all land.
 * The folder is checked first (resolveOutputPath) and a link at the path is never followed.
 */
function appendLine(path, line) {
  const target = resolveOutputPath(path);
  const flags = constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT | (constants.O_NOFOLLOW ?? 0);
  let handle;
  try {
    handle = openSync(target, flags, 0o644);
    writeSync(handle, line);
  } catch (error) {
    throw new UsageError(`cannot write ${path}: ${error.code ?? error.message}`);
  } finally {
    if (handle !== undefined) closeSync(handle);
  }
}

function entryFromFlags(flags) {
  const take = flags.take === undefined ? null : Number(flags.take);
  if (take !== null && (!Number.isInteger(take) || take < 1)) throw new UsageError('--take must be a whole number, one or more');
  return {
    [LOG_MARKER]: 1, at: new Date().toISOString(), approval: flags.approval, shot: flags.shot, take,
    provider: flags.provider, model: flags.model, job_id: flags['job-id'] ?? null, status: flags.status,
    cost: PLAIN_DECIMAL.test(flags.cost ?? '') ? Number(flags.cost) : NaN, currency: flags.currency,
    note: flags.note ?? null, settles: flags.settles ?? null,
  };
}

function log(argv) {
  const { flags, positionals } = parseArgs(argv, { values: ['log', 'approval', 'shot', 'take', 'provider', 'model', 'job-id', 'status', 'cost', 'currency', 'note', 'settles'] });
  if (positionals.length) throw new UsageError(`unexpected argument ${positionals[0]}`);
  const existing = readLog(flags.log);
  const earlier = parseLogOrFail(existing, flags.log);
  const entry = entryFromFlags(flags);
  const errors = entryErrors(entry, earlier);
  if (errors.length) { printFindings(errors); return EXIT.findings; }
  // The summary is worked out before the line is written: nothing is appended that cannot be added up.
  const summary = sumLine(totalLog([...earlier, entry]));
  appendLine(flags.log, `${existing && !existing.endsWith('\n') ? '\n' : ''}${JSON.stringify(entry)}\n`);
  console.log(`${flags.log}: logged ${entry.status} ${entry.currency} ${roundUp(entry.cost).toFixed(2)} for shot ${entry.shot} under approval ${entry.approval}. ${summary}`);
  return EXIT.ok;
}

function total(argv) {
  const { flags, positionals } = parseArgs(argv, { booleans: ['json'], values: ['log', 'sheet'] });
  if (positionals.length) throw new UsageError(`unexpected argument ${positionals[0]}`);
  const entries = parseLogOrFail(readLog(flags.log), flags.log);
  const totals = totalLog(entries);
  const spend = flags.sheet ? readJsonFile(flags.sheet)?.spend : null;
  const findings = flags.sheet ? compareWithApprovals(totals, spend?.approvals, typeof spend?.currency === 'string' ? spend.currency : null) : [];
  if (flags.json) emitJson({ ...totals, findings }, NAME);
  else {
    console.log(sumLine(totals));
    for (const [id, used] of Object.entries(totals.by_approval)) console.log(`  approval ${id}: ${used.jobs} job(s), ${moneyList(used.cost)}${used.unknown ? `, ${used.unknown} in an unknown state` : ''}`);
    printFindings(findings);
  }
  return countErrors(findings) ? EXIT.findings : EXIT.ok;
}

const COMMANDS = { estimate, log, total };

export function main(argv) {
  const [command, ...rest] = argv;
  if (!command || command === '--help' || rest.includes('--help')) { console.log(HELP); return EXIT.ok; }
  if (!Object.hasOwn(COMMANDS, command)) throw new UsageError(`unknown command "${command}": use estimate, log or total`);
  return COMMANDS[command](rest);
}

if (isMainModule(import.meta.url)) runCli(main, NAME);
