// The take sheet: one JSON file that holds the brief, every shot, every take and every approval.
// This module validates it. Several rules are not about shape but about honesty: nothing paid
// without a recorded approval, no generated clip of a product without the real photo behind it,
// no on-screen text left to a model, no cloned voice without a consent record.

import { finding, isIsoDate, isNumber, isObject, isText } from './cli.mjs';
import { needsConsent } from './consent.mjs';
import { FIX_LONG_NAME, MAX_NAME_CHARS, productNameTooLong } from './prompt.mjs';

export const SHEET_VERSION = 1;
export const MODES = ['motion', 'generate', 'voice', 'export'];
export const SHOT_KINDS = ['motion', 'generated', 'footage', 'still'];
export const TAKE_STATUSES = ['planned', 'submitted', 'done', 'failed', 'unknown'];
export const VERDICTS = ['pending', 'approved', 'rejected'];
export const PRODUCT_CHECKS = ['not-checked', 'match', 'changed'];
export const VOICE_MODES = ['none', 'recorded', 'tts', 'clone'];
const SYNTHETIC_VOICE_MODES = new Set(['tts', 'clone']);
export const STILL_ORIGINS = ['product-photo', 'generated-from-reference', 'generated', 'render'];
const DURATION_TOLERANCE_S = 0.5;
const SPENT_STATUSES = new Set(['submitted', 'done', 'failed', 'unknown']);

const FIX_SCHEMA = 'See references/take-sheet.md for the fields.';

function collector() {
  const findings = [];
  return {
    findings,
    error: (rule, message, fix, where) => findings.push(finding('error', rule, message, fix, where ? { where } : {})),
    warn: (rule, message, fix, where) => findings.push(finding('warn', rule, message, fix, where ? { where } : {})),
  };
}

const optionalText = (c, obj, key, where) => { if (obj[key] !== undefined && !isText(obj[key])) c.error('schema', `"${key}" must be text`, FIX_SCHEMA, where); };
const optionalBool = (c, obj, key, where) => { if (obj[key] !== undefined && typeof obj[key] !== 'boolean') c.error('schema', `"${key}" must be true or false`, FIX_SCHEMA, where); };
const optionalNumber = (c, obj, key, where) => { if (obj[key] !== undefined && (!isNumber(obj[key]) || obj[key] < 0)) c.error('schema', `"${key}" must be a number, zero or more`, FIX_SCHEMA, where); };
const textList = (v) => Array.isArray(v) && v.every(isText);

function checkBrief(c, brief) {
  if (!isObject(brief)) { c.error('schema', '"brief" is required and must be an object', FIX_SCHEMA); return; }
  if (!isText(brief.goal)) c.error('schema', '"brief.goal" is required: one sentence saying what the piece is for', FIX_SCHEMA, 'brief');
  if (!Array.isArray(brief.modes) || !brief.modes.length || !brief.modes.every((m) => MODES.includes(m))) c.error('schema', `"brief.modes" must list one or more of ${MODES.join(', ')}`, FIX_SCHEMA, 'brief');
  if (brief.targets !== undefined && !textList(brief.targets)) c.error('schema', '"brief.targets" must be a list of preset ids', FIX_SCHEMA, 'brief');
  if (brief.claims !== undefined && !textList(brief.claims)) c.error('schema', '"brief.claims" must be a list of text', FIX_SCHEMA, 'brief');
  if (brief.defaults_used !== undefined && !textList(brief.defaults_used)) c.error('schema', '"brief.defaults_used" must be a list of text', FIX_SCHEMA, 'brief');
  optionalText(c, brief, 'language', 'brief');
  optionalBool(c, brief, 'commercial', 'brief');
  optionalNumber(c, brief, 'duration_s', 'brief');
  if (brief.product === undefined) return;
  if (!isObject(brief.product)) { c.error('schema', '"brief.product" must be an object', FIX_SCHEMA, 'brief'); return; }
  if (!isText(brief.product.name)) c.error('schema', '"brief.product.name" is required when a product is described', FIX_SCHEMA, 'brief');
  else if (brief.product.name.length > MAX_NAME_CHARS) c.error('schema', productNameTooLong(brief.product.name), FIX_LONG_NAME, 'brief');
  if (brief.product.reference_images !== undefined && !textList(brief.product.reference_images)) c.error('schema', '"brief.product.reference_images" must be a list of file paths', FIX_SCHEMA, 'brief');
  if (brief.product.must_not_change !== undefined && !textList(brief.product.must_not_change)) c.error('schema', '"brief.product.must_not_change" must be a list of text', FIX_SCHEMA, 'brief');
}

function checkApprovals(c, spend) {
  const byId = new Map();
  if (spend === undefined) return byId;
  if (!isObject(spend)) { c.error('schema', '"spend" must be an object', FIX_SCHEMA); return byId; }
  optionalText(c, spend, 'currency', 'spend');
  optionalText(c, spend, 'log', 'spend');
  if (spend.approvals === undefined) return byId;
  if (!Array.isArray(spend.approvals)) { c.error('schema', '"spend.approvals" must be a list', FIX_SCHEMA, 'spend'); return byId; }
  spend.approvals.forEach((a, i) => {
    const where = isObject(a) && isText(a.id) ? `approval ${a.id}` : `approval #${i + 1}`;
    if (!isObject(a)) { c.error('schema', 'an approval must be an object', FIX_SCHEMA, where); return; }
    if (!isText(a.id)) { c.error('schema', '"id" is required', FIX_SCHEMA, where); return; }
    if (byId.has(a.id)) c.error('schema', 'duplicate approval id', 'Give every approval its own id.', where);
    const complete = isText(a.approved_by) && isIsoDate(a.approved_at) && isText(a.provider) && isText(a.model)
      && Number.isInteger(a.max_jobs) && a.max_jobs > 0 && isNumber(a.estimate) && a.estimate >= 0 && isIsoDate(a.rates_checked_at);
    if (!complete) c.error('spend-approval', 'an approval records who said yes and to what: approved_by, approved_at, provider, model, max_jobs, estimate and rates_checked_at are all required', 'Show the estimate again (cost.mjs estimate), get a yes, then record every field.', where);
    if (a.max_retries !== undefined && (!Number.isInteger(a.max_retries) || a.max_retries < 0)) c.error('schema', '"max_retries" must be a whole number, zero or more', FIX_SCHEMA, where);
    byId.set(a.id, { ...a, usedJobs: 0, usedCost: 0, complete });
  });
  return byId;
}

function checkOnScreenText(c, shot, where) {
  if (shot.on_screen_text === undefined) return;
  if (!Array.isArray(shot.on_screen_text)) { c.error('schema', '"on_screen_text" must be a list', FIX_SCHEMA, where); return; }
  for (const t of shot.on_screen_text) {
    if (!isObject(t) || !isText(t.text)) { c.error('schema', 'each on_screen_text entry needs "text"', FIX_SCHEMA, where); continue; }
    if (t.layer !== 'edit') c.error('text-in-edit', `"${t.text}" is set to be drawn by ${isText(t.layer) ? `"${t.layer}"` : 'something other than the edit'}; text, prices, logos and legal copy are composed in the edit, never generated`, 'Set "layer": "edit" and keep the words out of the generation prompt.', where);
  }
}

function checkStill(c, shot, where, references) {
  const spentTakes = (Array.isArray(shot.takes) ? shot.takes : []).filter((t) => isObject(t) && SPENT_STATUSES.has(t.status));
  const still = shot.still;
  if (still !== undefined && !isObject(still)) { c.error('schema', '"still" must be an object', FIX_SCHEMA, where); return; }
  if (still?.origin !== undefined && !STILL_ORIGINS.includes(still.origin)) c.error('schema', `"still.origin" must be one of ${STILL_ORIGINS.join(', ')}`, FIX_SCHEMA, where);
  if (shot.kind !== 'generated') return;
  if (spentTakes.length && !(still && still.approved === true && isText(still.path))) {
    c.error('still-first', 'a video take was submitted before a still was approved for this shot', 'Make the still first, get it approved, record "still": {"path", "approved": true}, then generate motion from it.', where);
  }
  if (shot.shows_product !== true) return;
  if (!still || !isText(still.product_reference)) {
    c.error('product-reference', 'this shot shows the product and its still names no real product photo', 'Start from a photo listed in brief.product.reference_images and record it as "still.product_reference".', where);
  } else if (!references.includes(still.product_reference)) {
    c.error('product-reference', `"${still.product_reference}" is not one of brief.product.reference_images`, 'Use one of the real product photos listed in the brief, or add the photo to the brief.', where);
  }
  if (still?.origin === 'generated') c.error('product-reference', 'the still for a product shot was generated from text alone', 'Generate from the real photo ("generated-from-reference") or use the photo itself ("product-photo").', where);
}

function checkTake(c, take, shot, where, approvals, commercial) {
  if (!isObject(take)) { c.error('schema', 'a take must be an object', FIX_SCHEMA, where); return; }
  if (!Number.isInteger(take.n) || take.n < 1) c.error('schema', '"n" must be the take number, starting at 1', FIX_SCHEMA, where);
  if (!TAKE_STATUSES.includes(take.status)) { c.error('schema', `"status" must be one of ${TAKE_STATUSES.join(', ')}`, FIX_SCHEMA, where); return; }
  if (take.verdict !== undefined && !VERDICTS.includes(take.verdict)) c.error('schema', `"verdict" must be one of ${VERDICTS.join(', ')}`, FIX_SCHEMA, where);
  if (take.product_check !== undefined && !PRODUCT_CHECKS.includes(take.product_check)) c.error('schema', `"product_check" must be one of ${PRODUCT_CHECKS.join(', ')}`, FIX_SCHEMA, where);
  for (const key of ['provider', 'model', 'job_id', 'output', 'reject_reason', 'approval']) optionalText(c, take, key, where);
  optionalNumber(c, take, 'cost', where);
  optionalBool(c, take, 'license_commercial', where);
  if (take.model_checked_at !== undefined && !isIsoDate(take.model_checked_at)) c.error('schema', '"model_checked_at" must be a date (YYYY-MM-DD)', FIX_SCHEMA, where);
  if (take.status_checked_at !== undefined && !isIsoDate(take.status_checked_at)) c.error('schema', '"status_checked_at" must be a date or a timestamp', FIX_SCHEMA, where);

  if (commercial && take.license_commercial === false) c.error('noncommercial-model', `model "${take.model ?? '?'}" is marked as not licensed for commercial use and this piece is commercial`, 'Pick a model whose licence allows commercial use.', where);
  if (isText(take.model) && !isIsoDate(take.model_checked_at)) {
    const spent = SPENT_STATUSES.has(take.status);
    (spent ? c.error : c.warn)('model-checked', `model "${take.model}" has no "model_checked_at" date`, 'Read the model id, its parameters and its price from the provider\'s current list, then record the date. Do not take a model id from memory.', where);
  }
  if (SPENT_STATUSES.has(take.status)) {
    if (!isText(take.provider) || !isText(take.model)) c.error('schema', 'a submitted take records "provider" and "model"', FIX_SCHEMA, where);
    const approval = isText(take.approval) ? approvals.get(take.approval) : null;
    if (!approval) c.error('spend-approval', isText(take.approval) ? `approval "${take.approval}" is not in spend.approvals` : 'this take was submitted with no approval recorded', 'A key is not an approval. Show model, count, duration and estimated cost, wait for a yes, record it in spend.approvals and reference its id here.', where);
    else {
      approval.usedJobs += 1;
      approval.usedCost += isNumber(take.cost) ? take.cost : 0;
      if (approval.complete && (approval.provider !== take.provider || approval.model !== take.model)) c.error('spend-approval', `approval "${approval.id}" covers ${approval.provider} / ${approval.model}, not ${take.provider} / ${take.model}`, 'Ask again for the model you are about to use.', where);
    }
  }
  if (take.verdict === 'approved') {
    if (take.status !== 'done') c.error('schema', 'only a finished take can be approved', 'Set the verdict after the output exists.', where);
    if (take.product_check === 'changed') c.error('product-changed', 'this take is approved although the product check says the product changed', 'Reject it. A clip that changes the product is not shipped.', where);
    else if (shot.shows_product === true && shot.kind === 'generated' && take.product_check !== 'match') c.error('product-changed', 'this take shows the product and was approved without a product check', 'Compare frames with the product photo and record "product_check": "match" or "changed".', where);
  }
  if (take.verdict === 'rejected' && !isText(take.reject_reason)) c.warn('schema', 'a rejected take has no "reject_reason"', 'Write what was wrong; the next take changes only that.', where);
}

function checkShot(c, shot, index, ctx) {
  const where = isObject(shot) && isText(shot.id) ? `shot ${shot.id}` : `shot #${index + 1}`;
  if (!isObject(shot)) { c.error('schema', 'a shot must be an object', FIX_SCHEMA, where); return 0; }
  if (!isText(shot.id)) c.error('schema', '"id" is required', FIX_SCHEMA, where);
  else if (ctx.ids.has(shot.id)) c.error('schema', 'duplicate shot id', 'Give every shot its own id.', where);
  else ctx.ids.add(shot.id);
  if (!SHOT_KINDS.includes(shot.kind)) c.error('schema', `"kind" must be one of ${SHOT_KINDS.join(', ')}`, FIX_SCHEMA, where);
  if (!isNumber(shot.duration_s) || shot.duration_s <= 0) c.error('schema', '"duration_s" is required and must be greater than zero', FIX_SCHEMA, where);
  optionalBool(c, shot, 'shows_product', where);
  optionalBool(c, shot, 'realistic', where);
  optionalText(c, shot, 'purpose', where);
  if (shot.prompt !== undefined && !isObject(shot.prompt)) c.error('schema', '"prompt" must be an object of named parts', FIX_SCHEMA, where);
  checkOnScreenText(c, shot, where);
  checkStill(c, shot, where, ctx.references);

  if (shot.takes !== undefined && !Array.isArray(shot.takes)) { c.error('schema', '"takes" must be a list', FIX_SCHEMA, where); return isNumber(shot.duration_s) ? shot.duration_s : 0; }
  const takes = shot.takes ?? [];
  takes.forEach((take, i) => checkTake(c, take, shot, `${where} take ${isObject(take) && Number.isInteger(take.n) ? take.n : i + 1}`, ctx.approvals, ctx.commercial));
  takes.forEach((take, i) => {
    if (isObject(take) && take.status === 'unknown' && !isIsoDate(take.status_checked_at) && i < takes.length - 1) {
      c.error('unknown-status', `take ${take.n ?? i + 1} ended in an unknown state and a later take was submitted without checking it`, 'Ask the provider for the job status first. Resubmit only after the job is confirmed missing or failed, and record "status_checked_at".', where);
    }
  });
  if (shot.selected_take !== undefined) {
    const chosen = takes.find((t) => isObject(t) && t.n === shot.selected_take);
    if (!chosen) c.error('selected-take', `selected_take ${shot.selected_take} is not one of this shot's takes`, 'Point to an existing take.', where);
    else if (chosen.verdict !== 'approved') c.error('selected-take', `selected_take ${shot.selected_take} is not approved`, 'Only an approved take goes into the cut.', where);
  }
  return isNumber(shot.duration_s) ? shot.duration_s : 0;
}

/** Hosted speech is paid by the character: it needs "hosted" stated and an approval on record. */
function checkHostedSpeech(c, voice, approvals) {
  if (!SYNTHETIC_VOICE_MODES.has(voice.mode)) return;
  if (typeof voice.hosted !== 'boolean') { c.error('schema', '"voice.hosted" is required for synthetic speech: true when a hosted service makes the audio, false when the engine runs on this machine', FIX_SCHEMA, 'voice'); return; }
  if (!voice.hosted || (isText(voice.approval) && approvals.has(voice.approval))) return;
  const fix = 'Hosted text-to-speech is paid by the character. Show the estimate, wait for a yes and record the approval id in "voice.approval".';
  if (voice.generated === false) c.warn('spend-approval', 'hosted speech is planned and has no approval yet', fix, 'voice');
  else c.error('spend-approval', 'hosted speech with no approval recorded', `${fix} Set "generated": false while the audio is only planned.`, 'voice');
}

/** Speech is free only when the engine runs on this machine, and the sheet says why. */
function checkFreeSpeech(c, voice) {
  if (voice.free !== true) return;
  const fix = 'Only an engine that runs on this machine is free: set "hosted": false and say why in "free_reason". A hosted free tier or trial credits go through the spend gate.';
  if (voice.hosted !== false) c.error('free', '"voice.free" is true and the speech is not marked as made on this machine', fix, 'voice');
  if (!isText(voice.free_reason)) c.error('free', '"voice.free" is true and no "free_reason" says why it cost nothing', fix, 'voice');
  if (isNumber(voice.cost) && voice.cost > 0) c.error('free', `"voice.free" is true and "voice.cost" is ${voice.cost}`, 'Record the real cost, or remove "free".', 'voice');
}

function checkVoice(c, voice, approvals, commercial) {
  if (voice === undefined) return;
  if (!isObject(voice)) { c.error('schema', '"voice" must be an object', FIX_SCHEMA); return; }
  if (!VOICE_MODES.includes(voice.mode)) { c.error('schema', `"voice.mode" must be one of ${VOICE_MODES.join(', ')}`, FIX_SCHEMA, 'voice'); return; }
  for (const key of ['engine', 'model', 'license', 'voice', 'consent', 'script', 'approval', 'free_reason']) optionalText(c, voice, key, 'voice');
  for (const key of ['license_commercial', 'hosted', 'generated', 'lip_sync', 'free']) optionalBool(c, voice, key, 'voice');
  optionalNumber(c, voice, 'cost', 'voice');
  checkFreeSpeech(c, voice);
  if (commercial && voice.license_commercial === false) c.error('noncommercial-model', `voice engine "${voice.engine ?? '?'}" is marked as not licensed for commercial use and this piece is commercial`, 'Pick an engine whose licence allows commercial use.', 'voice');
  if (needsConsent(voice) && !isText(voice.consent)) c.error('voice-consent', 'a cloned voice, a dub or a lip-sync needs a consent record for the person', 'Write the record (references/voice.md), run check-consent.mjs on it and set "voice.consent" to its path. No record, no clone, dub or lip-sync.', 'voice');
  checkHostedSpeech(c, voice, approvals);
}

function checkExports(c, sheet, shots) {
  if (sheet.exports === undefined) return;
  if (!Array.isArray(sheet.exports)) { c.error('schema', '"exports" must be a list of export plans', FIX_SCHEMA); return; }
  const generated = shots.filter((s) => isObject(s) && s.kind === 'generated');
  const realistic = generated.some((s) => s.realistic !== false);
  sheet.exports.forEach((plan, i) => {
    const where = isObject(plan) && isText(plan.file) ? plan.file : `export #${i + 1}`;
    if (!isObject(plan)) { c.error('schema', 'an export plan must be an object', FIX_SCHEMA, where); return; }
    if (generated.length && plan.ai_generated !== true) c.error('ai-label', 'the cut contains generated shots and this export is not marked "ai_generated": true', 'Mark it, so the export check prints the labelling reminder for the network.', where);
    if (realistic && plan.ai_generated === true && plan.ai_realistic === false) c.error('ai-label', 'a generated shot is marked realistic and this export says "ai_realistic": false', 'Set "ai_realistic": true, or mark the shots as not realistic if they are stylised.', where);
  });
  for (const shot of generated) {
    if (sheet.exports.length && shot.selected_take === undefined) c.warn('selected-take', 'exports are planned and this generated shot has no selected take', 'Approve a take and set "selected_take", or replace the shot.', `shot ${shot.id ?? '?'}`);
  }
}

/** Validate a take sheet. Returns { findings, totals }. */
export function validateSheet(sheet) {
  const c = collector();
  if (!isObject(sheet)) { c.error('schema', 'the take sheet must be a JSON object', FIX_SCHEMA); return { findings: c.findings, totals: null }; }
  if (sheet.takesheet !== SHEET_VERSION) c.error('schema', `"takesheet" must be ${SHEET_VERSION} (the format version)`, FIX_SCHEMA);
  if (!isText(sheet.project)) c.error('schema', '"project" is required', FIX_SCHEMA);
  checkBrief(c, sheet.brief);
  const approvals = checkApprovals(c, sheet.spend);
  const brief = isObject(sheet.brief) ? sheet.brief : {};
  const references = isObject(brief.product) && textList(brief.product.reference_images) ? brief.product.reference_images : [];
  const shots = Array.isArray(sheet.shots) ? sheet.shots : [];
  if (sheet.shots !== undefined && !Array.isArray(sheet.shots)) c.error('schema', '"shots" must be a list', FIX_SCHEMA);
  const ctx = { ids: new Set(), approvals, references, commercial: brief.commercial === true };
  const seconds = shots.reduce((sum, shot, i) => sum + checkShot(c, shot, i, ctx), 0);
  checkVoice(c, sheet.voice, approvals, ctx.commercial);
  checkExports(c, sheet, shots);

  for (const a of approvals.values()) {
    if (!a.complete) continue;
    const jobsAllowed = a.max_jobs * (1 + (a.max_retries ?? 0));
    if (a.usedJobs > jobsAllowed) c.error('over-approval', `${a.usedJobs} takes were submitted under an approval for ${a.max_jobs} job(s) with ${a.max_retries ?? 0} retry each`, 'Stop. Ask again before any further take.', `approval ${a.id}`);
    if (a.usedCost > a.estimate + 1e-9) c.error('over-approval', `recorded cost ${a.usedCost.toFixed(2)} is above the approved estimate ${a.estimate.toFixed(2)}`, 'Stop. Tell the user the real figure and ask again before any further take.', `approval ${a.id}`);
  }
  if (isNumber(brief.duration_s) && shots.length && Math.abs(seconds - brief.duration_s) > DURATION_TOLERANCE_S) {
    c.warn('duration', `the shots add up to ${Math.round(seconds * 100) / 100} s and the brief asks for ${brief.duration_s} s`, 'Adjust the shot durations or the brief.');
  }
  const spent = [...approvals.values()].reduce((sum, a) => sum + a.usedCost, 0);
  return { findings: c.findings, totals: { shots: shots.length, seconds: Math.round(seconds * 100) / 100, approvals: approvals.size, recorded_cost: Math.round(spent * 100) / 100 } };
}
