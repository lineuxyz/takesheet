// Cost estimate and spend log. No rate is built in: every price comes from the caller, with the
// date it was read and where. Prices of generation models change and models are retired, so a
// rate without a recent date is refused.

import { finding, isIsoDate, isNumber, isObject, isText } from './cli.mjs';

export const MAX_RATE_AGE_DAYS = 14;
// SKILL.md allows one retry per job unless the user approved another number. The worst case shown
// to the user has to cover that, so an item that does not say gets one retry.
export const DEFAULT_MAX_RETRIES = 1;
export const LOG_MARKER = 'takesheet_spend';
export const LOG_STATUSES = ['submitted', 'done', 'failed', 'unknown', 'checked-missing'];
const UNITS = ['second', 'image', 'character', 'minute', 'job'];
const DAY_MS = 86_400_000;
const CENTS = 2;
const LINE_DECIMALS = 6;
// Binary noise such as 0.1 + 0.2 must not push a sum one unit up. The allowance is a fixed
// fraction of the smallest unit kept, so it never grows with the amount.
const ROUND_TOLERANCE_UNITS = 1e-6;

/** Round up to `decimals` places. An amount above zero never becomes zero. */
export function roundUp(amount, decimals = CENTS) {
  if (!(amount > 0)) return 0;
  const scale = 10 ** decimals;
  const units = Math.ceil(amount * scale - ROUND_TOLERANCE_UNITS);
  return Math.max(units, 1) / scale;
}

/** A plain object with no prototype, so a key such as "__proto__" is only a key. */
function plainRecord(map) {
  const out = Object.create(null);
  for (const [key, value] of map) out[key] = value;
  return out;
}

const money = (amount, currency) => `${currency} ${roundUp(amount).toFixed(CENTS)}`;
const sameId = (a, b) => isText(a) && isText(b) && a.trim().toLowerCase() === b.trim().toLowerCase();
const isFree = (item) => item.free === true;
const retriesOf = (item) => item.max_retries ?? DEFAULT_MAX_RETRIES;

/** Unrounded amounts of one valid item. */
function amounts(item, requestCurrency) {
  const perJob = isFree(item) ? 0 : Math.max(item.unit_price * item.quantity_per_job, item.minimum_per_job ?? 0);
  const expected = perJob * item.jobs;
  return { currency: item.currency ?? requestCurrency, perJob, expected, worstCase: expected * (1 + retriesOf(item)) };
}

/** Sum the lines per currency. Amounts in different currencies are never added together. */
function totalsByCurrency(rows) {
  const sums = new Map();
  for (const row of rows) {
    const sum = sums.get(row.currency) ?? { expected: 0, worstCase: 0 };
    sums.set(row.currency, { expected: sum.expected + row.expected, worstCase: sum.worstCase + row.worstCase });
  }
  return [...sums].map(([currency, sum]) => ({ currency, ...sum }));
}

function priceErrors(item, bad, where) {
  const priced = isNumber(item.unit_price) && item.unit_price > 0;
  if (isFree(item)) {
    if (!isText(item.free_reason)) bad('price', '"free": true needs "free_reason": why this item costs nothing', 'Say why, for example "runs on this machine". A hosted free tier or credit is not free: give its price.', where);
    if (priced) bad('price', 'an item marked "free" carries a "unit_price"', 'Remove "free", or set "unit_price" to null.', where);
    return;
  }
  if (!priced) bad('price', '"unit_price" must be a number above zero; null and 0 are the empty form, not a price', 'Copy the price from the provider\'s page. Only work that runs on this machine may be marked "free": true with a "free_reason".', where);
}

function itemErrors(item, index, bad) {
  const where = isObject(item) && isText(item.label) ? item.label : `item ${index + 1}`;
  if (!isObject(item)) { bad('schema', 'an item must be an object', 'See references/spend.md.', where); return; }
  for (const key of ['label', 'provider', 'model']) if (!isText(item[key])) bad('schema', `"${key}" is required`, 'Name the exact provider and model you will call.', where);
  if (!UNITS.includes(item.unit)) bad('schema', `"unit" must be one of ${UNITS.join(', ')}`, 'Use the unit the provider bills in.', where);
  priceErrors(item, bad, where);
  if (item.currency !== undefined && !isText(item.currency)) bad('schema', '"currency" of an item must be a code such as "USD"', 'Fix it or leave it out to use the request\'s currency.', where);
  if (!isNumber(item.quantity_per_job) || item.quantity_per_job <= 0) bad('schema', '"quantity_per_job" must be greater than zero (seconds, images or characters in one job)', 'Fill it in.', where);
  if (!Number.isInteger(item.jobs) || item.jobs < 1) bad('schema', '"jobs" must be a whole number, one or more', 'Fill it in.', where);
  if (item.max_retries !== undefined && (!Number.isInteger(item.max_retries) || item.max_retries < 0)) bad('schema', '"max_retries" must be a whole number, zero or more', 'Fill it in.', where);
  if (item.minimum_per_job !== undefined && (!isNumber(item.minimum_per_job) || item.minimum_per_job < 0)) bad('schema', '"minimum_per_job" must be a number, zero or more', 'Fill it in.', where);
}

function rateErrors(request, today, bad) {
  if (!isText(request.rates_source)) bad('rates', '"rates_source" is required: the page or the person the prices came from', 'Read the provider\'s price page or ask the user, then record where the figures came from.');
  if (!isIsoDate(request.rates_checked_at)) { bad('rates', '"rates_checked_at" is required: the date the prices were read', 'Read the prices again and record today\'s date.'); return; }
  // Days are compared, not instants: a price read today at 23:59 was not read in the future.
  const age = Math.round((Date.parse(today) - Date.parse(request.rates_checked_at.slice(0, 10))) / DAY_MS);
  if (age > MAX_RATE_AGE_DAYS) bad('rates', `the prices were read ${age} days ago; anything older than ${MAX_RATE_AGE_DAYS} days is treated as stale`, 'Read the prices again on the provider\'s page.');
  if (age < 0) bad('rates', '"rates_checked_at" is in the future', 'Record the date the prices were actually read.');
}

function amountErrors(request, bad) {
  const rows = request.items.map((item) => amounts(item, request.currency));
  const finite = [...rows, ...totalsByCurrency(rows)].every((row) => Number.isFinite(row.expected) && Number.isFinite(row.worstCase));
  if (!finite) bad('amount', 'the amounts are too large to add up', 'Check the price, the quantity and the number of jobs: one of them is not a real figure.');
}

/** Shape, price and freshness problems in an estimate request. `today` is YYYY-MM-DD. */
export function estimateErrors(request, today) {
  const errors = [];
  const bad = (rule, message, fix, where) => errors.push(finding('error', rule, message, fix, where ? { where } : {}));
  if (!isObject(request)) { bad('schema', 'the estimate request must be a JSON object', 'See references/spend.md.'); return errors; }
  if (!isText(request.currency)) bad('schema', '"currency" is required, for example "USD"', 'Add it.');
  rateErrors(request, today, bad);
  if (!Array.isArray(request.items) || !request.items.length) { bad('schema', '"items" must list at least one paid item', 'Add one item per model call you plan.'); return errors; }
  request.items.forEach((item, i) => itemErrors(item, i, bad));
  if (!errors.length) amountErrors(request, bad);
  return errors;
}

function estimateLine(item, requestCurrency) {
  const row = amounts(item, requestCurrency);
  return {
    label: item.label, provider: item.provider, model: item.model, unit: item.unit, currency: row.currency,
    unit_price: isFree(item) ? null : item.unit_price, free_reason: isFree(item) ? item.free_reason : null,
    quantity_per_job: item.quantity_per_job, jobs: item.jobs, max_retries: retriesOf(item),
    per_job: roundUp(row.perJob, LINE_DECIMALS), expected: roundUp(row.expected, LINE_DECIMALS), worst_case: roundUp(row.worstCase, LINE_DECIMALS),
  };
}

/** The estimate: expected cost and the worst case with every allowed retry used, per currency. */
export function buildEstimate(request) {
  const rows = request.items.map((item) => amounts(item, request.currency));
  return {
    currency: request.currency,
    rates_checked_at: request.rates_checked_at,
    rates_source: request.rates_source,
    lines: request.items.map((item) => estimateLine(item, request.currency)),
    totals: totalsByCurrency(rows).map((t) => ({ currency: t.currency, expected: roundUp(t.expected), worst_case: roundUp(t.worstCase) })),
  };
}

function gateLine(line) {
  const count = `${line.jobs} job(s) x ${line.quantity_per_job} ${line.unit}(s)`;
  if (line.free_reason) return `   ${count}, free: ${line.free_reason}`;
  const worst = line.max_retries ? ` (worst case with ${line.max_retries} retry each: ${money(line.worst_case, line.currency)})` : '';
  return `   ${count} at ${line.unit_price} per ${line.unit} = ${money(line.expected, line.currency)}${worst}`;
}

/** The text to show the user before anything is submitted. */
export function gateText(estimate) {
  const out = ['Spend approval needed. Nothing has been submitted.', ''];
  estimate.lines.forEach((line, i) => out.push(`${i + 1}. ${line.label}: ${line.provider} / ${line.model}`, gateLine(line)));
  out.push('');
  for (const t of estimate.totals) out.push(`Total: ${money(t.expected, t.currency)} expected, ${money(t.worst_case, t.currency)} worst case.`);
  if (estimate.totals.length > 1) out.push('Amounts in different currencies are not added together.');
  out.push('Amounts are rounded up to the cent.');
  out.push(`Prices read on ${estimate.rates_checked_at} from ${estimate.rates_source}. They change: the provider's invoice is the real figure.`);
  out.push('Reply yes to approve exactly this list. A key in the environment is not an approval.');
  return out.join('\n');
}

/** A line of the spend log that carries the marker and still does not have the shape `log` writes. */
export class LogEntryError extends Error {}

const isTextOrNull = (v) => v === null || v === undefined || typeof v === 'string';

function fieldErrors(entry, bad) {
  for (const key of ['approval', 'provider', 'model', 'shot', 'currency']) if (!isText(entry[key])) bad('schema', `--${key} is required`, 'Add it.');
  if (!LOG_STATUSES.includes(entry.status)) bad('schema', `--status must be one of ${LOG_STATUSES.join(', ')}`, 'Add it.');
  if (!isNumber(entry.cost) || entry.cost < 0) bad('schema', '--cost must be a plain decimal number, zero or more, with at most six decimals: what this line adds to the bill (0 when nothing new was billed)', 'Write it as 3.40 or 0. No exponent, no hex, no sign.');
  if (entry.status !== 'checked-missing' && entry.status !== 'unknown' && !isText(entry.job_id)) bad('schema', '--job-id is required once the provider has answered', 'Record the id the provider returned.');
  if (isText(entry.settles) && !isText(entry.note)) bad('schema', '--settles needs --note saying how the unknown job was checked', 'Say where you looked and when, for example "found in the provider\'s job list at 10:05".');
  if (entry.status !== 'checked-missing') return;
  if (!isText(entry.note)) bad('schema', '--status checked-missing needs --note saying how it was checked', 'Say where you looked and when, for example "not in the provider\'s job list at 10:05".');
  if (entry.cost > 0) bad('schema', 'a job confirmed missing was not billed: --cost must be 0', 'If the provider billed it, the job exists: log it with its id and real status.');
}

/** What is wrong with a stored line, in the words of the fields: the same rules `log` applies. */
function storedEntryProblems(entry) {
  const problems = [];
  fieldErrors(entry, (rule, message) => problems.push(message.split(':')[0].replace(/--([a-z-]+)/g, (_, flag) => `"${flag.replace(/-/g, '_')}"`)));
  if (typeof entry.at !== 'string' || !isIsoDate(entry.at)) problems.push('"at" must be the time the line was written');
  if (entry.take !== null && entry.take !== undefined && !(Number.isInteger(entry.take) && entry.take >= 1)) problems.push('"take" must be a whole number, one or more');
  for (const key of ['job_id', 'note', 'settles']) if (!isTextOrNull(entry[key])) problems.push(`"${key}" must be text`);
  return problems;
}

/**
 * Parse the lines of a spend log. Every line must be an entry this script wrote, with every field
 * in the shape `log` writes: one edited line would otherwise lower or poison the total.
 */
export function parseLog(text, path) {
  const entries = [];
  text.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    let entry;
    try { entry = JSON.parse(line); } catch { entry = null; }
    if (!isObject(entry) || entry[LOG_MARKER] !== 1) throw new Error(`${path} line ${i + 1} is not a takesheet spend entry: this file is not a spend log, choose another name`);
    const problems = storedEntryProblems(entry);
    if (problems.length) throw new LogEntryError(`${path} line ${i + 1} is not a valid spend entry (${problems.join('; ')}). The log is not added up while it holds a line like this: restore the line as it was logged`);
    entries.push(entry);
  });
  return entries;
}

/**
 * True when `entry` settles the unknown job `pending`. A line settles it by pointing at it: with
 * the same job id, or with "settles" set to the time of the unknown line. A note and a new job id
 * alone settle nothing, or a fresh job would pass for the check of the old one.
 */
function settles(entry, pending) {
  if (entry.status === 'unknown') return false;
  if (entry.status !== 'checked-missing' && isText(pending.job_id) && entry.job_id === pending.job_id) return true;
  return isText(entry.settles) && entry.settles === pending.at;
}

/** The latest job of `shot` that ended in an unknown state and was never settled, or null. */
function unresolvedUnknown(entries, shot) {
  let pending = null;
  for (const e of entries) {
    if (!sameId(e.shot, shot)) continue;
    if (pending && settles(e, pending)) pending = null;
    else if (e.status === 'unknown') pending = e;
  }
  return pending;
}

/** The one thing wrong with how `entry` relates to the unknown job `pending` of its shot, or null. */
function settleProblem(entry, pending) {
  const unknown = (message, fix) => finding('error', 'unknown-status', message, fix);
  if (entry.status === 'unknown' && isText(entry.settles)) return unknown('a line with --status unknown settles nothing', 'Ask the provider first. Log the real status with --settles, or checked-missing.');
  if (!pending) {
    if (entry.status === 'checked-missing') return unknown(`shot ${entry.shot} has no job in an unknown state to confirm as missing`, 'Use checked-missing only after a line with --status unknown for the same shot.');
    if (isText(entry.settles)) return unknown(`--settles ${entry.settles.slice(0, 40)}: shot ${entry.shot} has no job in an unknown state`, 'Leave --settles out, or check the shot id.');
    return null;
  }
  if (settles(entry, pending)) return null;
  return unknown(
    `shot ${entry.shot} has an earlier job that ended in an unknown state (logged at ${pending.at}) and was never checked`,
    `Ask the provider whether that job exists. If it does, log it with its job id, its real status, a --note saying where you found it and --settles ${pending.at}. If it never arrived, log --status checked-missing with a --note and --settles ${pending.at}. Then submit again.`,
  );
}

/** Problems with a new log entry, including the rule against blind resubmission. */
export function entryErrors(entry, earlier) {
  const errors = [];
  fieldErrors(entry, (rule, message, fix) => errors.push(finding('error', rule, message, fix)));
  if (errors.length) return errors;
  const problem = settleProblem(entry, unresolvedUnknown(earlier, entry.shot));
  return problem ? [problem] : [];
}

const tidy = (amount) => Math.round(amount * 10 ** LINE_DECIMALS) / 10 ** LINE_DECIMALS;
const addCost = (sums, currency, cost) => new Map(sums).set(currency, tidy((sums.get(currency) ?? 0) + cost));

/**
 * The jobs a log describes, each counted once. A job with an id is one job however many lines it
 * has. An unknown job with no id is a job until a later line for the same shot settles it: found
 * under an id (it becomes that job) or confirmed missing (it was never a job).
 */
function jobsOf(entries) {
  const jobs = new Map();
  const open = new Map();
  entries.forEach((e, i) => {
    const shot = isText(e.shot) ? e.shot.trim().toLowerCase() : `row-${i}`;
    const pending = open.get(shot);
    if (pending !== undefined && settles(e, entries[pending])) { jobs.delete(`row-${pending}`); open.delete(shot); }
    if (e.status === 'checked-missing') return;
    const key = isText(e.job_id) ? `${e.provider}:${e.job_id}` : `row-${i}`;
    jobs.set(key, e);
    if (e.status === 'unknown' && !isText(e.job_id)) open.set(shot, i);
  });
  return [...jobs.values()];
}

/**
 * Totals of a spend log. Every line's cost is added; each job is counted once. Approval ids and
 * currency codes come from the command line, so they are kept in maps and handed back as records
 * with no prototype.
 */
export function totalLog(entries) {
  let totals = new Map();
  const byApproval = new Map();
  const usageOf = (id) => byApproval.get(id) ?? { jobs: 0, unknown: 0, cost: new Map() };
  for (const e of entries) {
    const current = usageOf(e.approval);
    byApproval.set(e.approval, { ...current, cost: addCost(current.cost, e.currency, e.cost) });
    totals = addCost(totals, e.currency, e.cost);
  }
  const jobs = jobsOf(entries);
  for (const job of jobs) {
    const current = usageOf(job.approval);
    byApproval.set(job.approval, { ...current, jobs: current.jobs + 1, unknown: current.unknown + (job.status === 'unknown' ? 1 : 0) });
  }
  const perApproval = [...byApproval].map(([id, used]) => [id, { ...used, cost: plainRecord(used.cost) }]);
  return { entries: entries.length, jobs: jobs.length, totals: plainRecord(totals), by_approval: plainRecord(perApproval) };
}

function moneyFindings(id, used, approval, currency) {
  if (!currency) return [finding('error', 'currency', `approval "${id}" has no currency, and the take sheet's "spend" block names none: the log cannot be compared with it`, 'Add "currency" to the approval or to "spend". Amounts in different currencies are never added together.')];
  const out = [];
  for (const [code, cost] of Object.entries(used.cost)) {
    if (code !== currency && cost > 0) out.push(finding('error', 'currency', `approval "${id}" is in ${currency} and the log has ${code} ${cost.toFixed(CENTS)} under it`, 'An approval covers one currency. Ask the user again for the spend in the other currency.'));
  }
  const spent = used.cost[currency] ?? 0;
  if (isNumber(approval.estimate) && spent > approval.estimate + 1e-9) out.push(finding('error', 'over-approval', `approval "${id}": logged ${spent.toFixed(CENTS)}, approved ${approval.estimate.toFixed(CENTS)}`, 'Stop. Tell the user the real figure and ask again before any further job.'));
  return out;
}

function approvalFindings(id, used, approval, defaultCurrency) {
  const out = moneyFindings(id, used, approval, isText(approval.currency) ? approval.currency : defaultCurrency);
  const jobsAllowed = Number.isInteger(approval.max_jobs) ? approval.max_jobs * (1 + (approval.max_retries ?? 0)) : Infinity;
  if (used.jobs > jobsAllowed) out.push(finding('error', 'over-approval', `approval "${id}": ${used.jobs} jobs logged, ${jobsAllowed} allowed with retries`, 'Stop. Ask again before any further job.'));
  if (used.unknown) out.push(finding('warn', 'unknown-status', `approval "${id}": ${used.unknown} job(s) still in an unknown state`, 'Check their status with the provider before anything else is submitted.'));
  return out;
}

/** Compare logged spend with the approvals of a take sheet. `defaultCurrency` is spend.currency. */
export function compareWithApprovals(totals, approvals, defaultCurrency = null) {
  const known = new Map((Array.isArray(approvals) ? approvals : []).filter((a) => isObject(a) && isText(a.id)).map((a) => [a.id, a]));
  return Object.entries(totals.by_approval).flatMap(([id, used]) => {
    const approval = known.get(id);
    if (!approval) return [finding('error', 'spend-approval', `the log has spend under approval "${id}", which is not in the take sheet`, 'Stop spending. Record the approval the user gave, or tell them this spend had none.')];
    return approvalFindings(id, used, approval, defaultCurrency);
  });
}
