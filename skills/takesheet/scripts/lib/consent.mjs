// Consent record for cloning a voice, or for lip-syncing or dubbing footage of a person. The check
// confirms the record is complete, in date and covers the planned use. It cannot confirm whose
// voice or face is in the media: that stays with the person who signs the record.

import { finding, isIsoDate, isObject, isText } from './cli.mjs';

export const CONSENT_VERSION = 1;
export const RELATIONSHIPS = ['self', 'employee', 'contractor', 'voice-actor', 'client', 'other'];
export const EVIDENCE_TYPES = ['signed-document', 'recorded-statement', 'written-message'];
export const SHA256 = /^[a-f0-9]{64}$/;
const FIX = 'See references/voice.md for the consent record.';
const MIN_NAME_LETTERS = 2;
const PLACEHOLDERS = new Set(['x', 'xx', 'xxx', 'n/a', 'na', 'none', 'null', 'unknown', 'tbd', 'todo', 'test', 'name', 'placeholder', 'anonymous', '-', '?', '...']);
// "recorded_by" is a declaration: the script cannot know who typed it. It only refuses the names
// an assistant would sign with. The text is normalised first, so spelling tricks do not get past.
const ZERO_WIDTH = /[\u00AD\u200B-\u200F\u2060-\u2064\uFEFF]/g;
const PRODUCTS = /(?<![a-z])(chatgpt|openai|anthropic|gpt ?\d[\w.]{0,8}|gpt|gemini|copilot|codex|llm|takesheet)(?![a-z])/;
// "Claude" is also a person's first name. It is an assistant when it stands alone or is followed
// by a word an assistant carries: a product, a model family, a version.
const CLAUDE_ALONE = /^claude$/;
const CLAUDE_AS_AGENT = /(?<![a-z])claude ?(code|ai|opus|sonnet|haiku|fable|model|assistant|agent|bot|by anthropic|v?\d)/;
const MODEL_FAMILY = /(?<![a-z])(opus|sonnet|haiku|fable) ?v?\d/;
const AI_ROLE = /(?<![a-z])ai (agent|assistant|model|bot)(?![a-z])/;
const ROLE_FIRST = /^(ai|assistant|agent|model|bot|chatbot|script|system)(?![a-z])/;
const AGENT_PATTERNS = [PRODUCTS, CLAUDE_ALONE, CLAUDE_AS_AGENT, MODEL_FAMILY, AI_ROLE, ROLE_FIRST];

const error = (rule, message, fix = FIX) => finding('error', rule, message, fix);
const warn = (rule, message, fix = FIX) => finding('warn', rule, message, fix);
const normal = (text) => text.trim().toLowerCase().replace(/^(the|an|a)\s+/, '');
/** Compatibility forms folded, invisible characters dropped, "ClaudeCode" and "claude_code" spaced. */
const plainName = (text) => normal(text.normalize('NFKC').replace(ZERO_WIDTH, '').replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' '));
const isPlaceholder = (text) => PLACEHOLDERS.has(normal(text));
const lettersIn = (text) => (text.match(/\p{L}/gu) ?? []).length;
const primaryTag = (code) => code.trim().toLowerCase().split(/[-_]/)[0];

/** True when a voice block of the take sheet needs a consent record. */
export const needsConsent = (voice) => voice.mode === 'clone' || voice.lip_sync === true;

/** True when the record's languages cover `language`: "pt" and "pt-BR" count as the same language. */
export const coversLanguage = (languages, language) => languages.some((code) => primaryTag(code) === primaryTag(language));

/** True for a relative path with no ".." step, no drive, no scheme and no home shortcut. */
export function isPlainRelativePath(text) {
  if (!isText(text) || /^([/\\~]|[a-z]:|[a-z][a-z0-9+.-]{1,20}:\/\/)/i.test(text.trim())) return false;
  return !text.split(/[/\\]/).includes('..');
}

/** True when `text` names the agent itself, or a role, instead of a person. */
export function namesAnAgent(text) {
  const name = plainName(text);
  return AGENT_PATTERNS.some((pattern) => pattern.test(name));
}

function speakerFindings(speaker) {
  if (!isObject(speaker)) return [error('schema', '"speaker" is required: who the voice belongs to')];
  const out = [];
  if (!isText(speaker.name) || isPlaceholder(speaker.name) || lettersIn(speaker.name) < MIN_NAME_LETTERS) out.push(error('schema', '"speaker.name" must be the name of the person, not a placeholder'));
  if (speaker.is_adult !== true) out.push(error('minor', '"speaker.is_adult" is not true. A minor\'s voice or face is never cloned, dubbed or lip-synced, with or without a guardian\'s signature', 'Use a licensed stock voice or an adult speaker.'));
  if (speaker.is_public_figure !== false) out.push(error('public-figure', '"speaker.is_public_figure" is not false. A public figure\'s voice or face is never cloned, dubbed or lip-synced here: politicians, candidates, celebrities, presenters', 'Use a licensed stock voice, or a voice designed from a description.'));
  return out;
}

function languageFindings(scope, language) {
  const valid = Array.isArray(scope.languages) && scope.languages.length > 0 && scope.languages.every(isText);
  if (!valid) return [error('schema', '"scope.languages" must list at least one language code the speaker agreed to')];
  if (!isText(language) || coversLanguage(scope.languages, language)) return [];
  return [error('scope', `the record covers ${scope.languages.join(', ')} and the piece is in ${language}`, 'Ask the speaker to extend the record, or keep to the languages they agreed to.')];
}

function scopeFindings(scope, { commercial, language, lipSync }) {
  if (!isObject(scope)) return [error('schema', '"scope" is required: what the voice may be used for')];
  const out = [];
  if (!Array.isArray(scope.uses) || !scope.uses.length || !scope.uses.every(isText)) out.push(error('schema', '"scope.uses" must list the uses the speaker agreed to, in words'));
  if (typeof scope.commercial !== 'boolean') out.push(error('schema', '"scope.commercial" must be true or false'));
  else if (commercial && scope.commercial !== true) out.push(error('scope', 'the planned use is commercial and the record does not cover commercial use', 'Ask the speaker for commercial use, or do not use the clone in this piece.'));
  out.push(...languageFindings(scope, language));
  if (scope.synthetic_speech !== true) out.push(error('scope', '"scope.synthetic_speech" is not true: the speaker must know the recording will be used to synthesise new speech they never said', 'Explain it to the speaker in those words and record their answer.'));
  if (lipSync && scope.lip_sync !== true) out.push(error('scope', '"scope.lip_sync" is not true: the person must agree to footage of them being dubbed or lip-synced to new audio', 'Ask the person in those words and record their answer. Without it the footage keeps its own audio.'));
  return out;
}

function dateFindings(record, on) {
  const out = [];
  const open = record.valid_until === undefined || record.valid_until === null;
  if (!isIsoDate(record.valid_from)) out.push(error('schema', '"valid_from" must be a date that exists (YYYY-MM-DD)'));
  if (!open && !isIsoDate(record.valid_until)) out.push(error('schema', '"valid_until" must be a date that exists (YYYY-MM-DD) or null'));
  if (isIsoDate(on)) {
    const day = Date.parse(on);
    if (isIsoDate(record.valid_from) && day < Date.parse(record.valid_from)) out.push(error('dates', `the record starts on ${record.valid_from}, after ${on}`, 'Wait for the start date or ask for a new record.'));
    if (isIsoDate(record.valid_until) && day > Date.parse(record.valid_until)) out.push(error('dates', `the record ended on ${record.valid_until}`, 'Ask the speaker for a new record. Until then the cloned voice is not used.'));
  }
  if (open) out.push(warn('dates', 'the record has no end date', 'Agree an end date with the speaker; open-ended consent is hard to defend later.'));
  return out;
}

/** The one finding for a reference that names no file inside the record's folder. */
export const evidencePathError = () => error('evidence', '"evidence.reference" must name a file inside the folder of the record', 'Keep the evidence file next to the record and name it with a relative path.');

function evidenceFindings(evidence) {
  if (!isObject(evidence)) return [error('evidence', '"evidence" is required: what shows the speaker agreed')];
  const out = [];
  if (!EVIDENCE_TYPES.includes(evidence.type)) out.push(error('evidence', `"evidence.type" must be one of ${EVIDENCE_TYPES.join(', ')}`));
  if (!isText(evidence.reference) || isPlaceholder(evidence.reference)) out.push(error('evidence', '"evidence.reference" must name the evidence file: the signed document, the recorded statement or the saved message'));
  else if (!isPlainRelativePath(evidence.reference)) out.push(evidencePathError());
  if (typeof evidence.sha256 !== 'string' || !SHA256.test(evidence.sha256)) out.push(error('evidence', '"evidence.sha256" is required: the SHA-256 of the evidence file, 64 lowercase hex characters', 'Hash the file (shasum -a 256 <file>) and put the result in the record.'));
  return out;
}

/** "revoked" must say false. Text, a number or null is not an answer, and true ends the use. */
function revokedFindings(revoked) {
  if (revoked === false) return [];
  if (revoked === undefined) return [warn('revoked', '"revoked" is missing: the record does not say whether the speaker withdrew', 'Add "revoked": false, and change it to true the day the speaker withdraws.')];
  if (revoked === true) return [error('revoked', 'the speaker withdrew consent', 'Stop using the cloned voice and delete the voice model.')];
  return [error('revoked', '"revoked" must be true or false, written as a JSON boolean', 'Write "revoked": false if the speaker has not withdrawn. Anything else is read as withdrawn.')];
}

function authorFindings(record) {
  const out = [];
  if (!isIsoDate(record.recorded_at)) out.push(error('schema', '"recorded_at" must be the date the record was written'));
  if (!isText(record.recorded_by)) out.push(error('schema', '"recorded_by" is required: who wrote this record'));
  else if (namesAnAgent(record.recorded_by)) out.push(error('recorded-by', `"recorded_by" is "${record.recorded_by.trim().slice(0, 40)}". A person writes and answers for this record, never the assistant`, 'The user, or whoever collected the consent, fills in the record and puts their own name here.'));
  return out;
}

/**
 * Findings for one consent record. `on` is the date of use, `commercial` and `language` describe
 * the planned piece, `lipSync` asks for the lip-sync and dubbing scope too.
 */
export function checkConsent(record, { on, commercial = false, language = null, lipSync = false } = {}) {
  if (!isObject(record)) return [error('schema', 'the consent record must be a JSON object')];
  return [
    ...(record.takesheet_consent === CONSENT_VERSION ? [] : [error('schema', `"takesheet_consent" must be ${CONSENT_VERSION} (the format version)`)]),
    ...speakerFindings(record.speaker),
    ...(RELATIONSHIPS.includes(record.relationship) ? [] : [error('schema', `"relationship" must be one of ${RELATIONSHIPS.join(', ')}`)]),
    ...(record.granted_by_speaker === true ? [] : [error('not-from-speaker', '"granted_by_speaker" is not true. Consent comes from the speaker in person, not from an employer, an agency or a relative', 'Ask the speaker directly and keep their answer as evidence.')]),
    ...scopeFindings(record.scope, { commercial, language, lipSync }),
    ...dateFindings(record, on),
    ...revokedFindings(record.revoked),
    ...(record.revocable === true ? [] : [warn('revocable', '"revocable" is not true: the speaker should be able to withdraw', 'Record how the speaker can withdraw and what gets deleted.')]),
    ...evidenceFindings(record.evidence),
    ...authorFindings(record),
  ];
}
