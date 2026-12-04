// Builds the text prompts for a generated shot from the named parts stored in the take sheet,
// and lints them. The plan lives in JSON; the prompt text is derived from it, so a retake can
// change one part and leave the rest untouched.

import { finding, isObject, isText } from './cli.mjs';

// Order for the still (or text-to-video) prompt: what the thing is, then where, how it is lit,
// how it is seen, and last what must stay exactly as it is.
export const STILL_PARTS = ['product', 'role', 'scene', 'light', 'camera', 'composition', 'style'];
// An image-to-video prompt describes motion only: the still already fixed everything else.
export const MOTION_PARTS = ['motion', 'camera_move', 'audio'];
const TEXT_PARTS = [...STILL_PARTS, ...MOTION_PARTS];
const ALL_PARTS = [...TEXT_PARTS, 'locks'];
const MAX_MOTION_WORDS = 70;
export const MAX_PART_CHARS = 1500;
export const MAX_LOCKS = 40;
const MIN_NAME_CHARS = 3;
// The product name is searched for in every part, so it has a length a name can have.
export const MAX_NAME_CHARS = 120;

// Words that describe a feeling about the picture instead of something a camera can record.
const EMPTY_PRAISE = /\b(premium|luxur(y|ious)|high[- ]end|stunning|beautiful|gorgeous|elegant|exquisite|breathtaking|amazing|perfect|masterpiece|award[- ]winning|best quality|ultra[- ]?(detailed|realistic|hd)|hyper[- ]?realistic|photo[- ]?realistic|8k|4k|luxuos[oa]|sofisticad[oa]|deslumbrante|lujos[oa]|impresionante)\b/i;
// Prompts for most current models have no negative field: say what fills the space instead.
// "no" is a negation in English and Spanish and a plain preposition in Portuguese.
const NEGATION = Object.freeze({
  en: /\b(no|without|don't|do not|never|avoid)\b/i,
  pt: /(?<![\p{L}])(sem|não|nunca|evite|evitar|nenhum|nenhuma)(?![\p{L}])/iu,
  es: /(?<![\p{L}])(sin|no|nunca|evita|evitar|ningún|ninguna)(?![\p{L}])/iu,
});
const STOPWORDS = Object.freeze({
  en: new Set(['the', 'of', 'and', 'with', 'on', 'in', 'is', 'from', 'at', 'to', 'its', 'that']),
  pt: new Set(['com', 'uma', 'um', 'em', 'na', 'do', 'da', 'não', 'ao', 'os', 'as', 'para', 'sem', 'fica', 'e', 'o']),
  es: new Set(['con', 'una', 'un', 'el', 'la', 'los', 'las', 'del', 'y', 'en', 'para', 'sin', 'está', 'hay']),
});
const ALLOWED_AUDIO_NEGATION = /\b(no|without|sem|sin) (subtitles|captions|background music|music|legendas|música|subtítulos)\b/gi;
// A shot is prompted alone. The model has no memory of the previous one.
const MEMORY = /\b(same as (before|above|the previous)|as (before|above)|previous shot|as in shot|from the last shot|the same (one|product) as|igual (ao|à) anterior|mesm[oa] de antes|igual que antes|como en la toma anterior)\b/i;
// Content a model would have to draw as text: words in quotes, words after "says" or "reads",
// prices with a symbol, a code or a currency word, percentages, offers. Refused in every part,
// locks included. A single quote opens only where a word does not continue, so "the ring's band"
// is left alone.
const QUOTED = /["“”«»][^"“”«»]{1,80}["“”«»]|(?<![\p{L}\p{N}])'[^'\n]{1,80}'(?![\p{L}])|‘[^‘’\n]{1,80}’/u;
const SAYS = /\b(text (that )?(says|reads|saying|reading)|(that |which )?(says|reads|spells)|written|lettering|escrito|escrita|dizendo|que diz|que dice|que pone)\b/i;
const SIGNS = 'banner|sign|signboard|card|poster|placard|board|tag|sticker|cartel|letrero|pancarta|tarjeta|placa|faixa|cartaz|aviso|cart[ãa]o|etiqueta';
const SIGN_SAYS = new RegExp(`(?<![\\p{L}])(${SIGNS})\\s+(reading|saying|dice|diz|pone|anuncia)(?![\\p{L}])`, 'iu');
// "reading SALE", "dice OFERTA": the verb followed by a word in capitals. Case matters here.
const SAYS_CAPITALS = /(?<![\p{L}])([Rr]eading|[Ss]aying|[Dd]ice|[Dd]iz|[Pp]one)\s+\p{Lu}{2,}/u;
const CURRENCY_CODE = 'usd|eur|gbp|brl|mxn|ars|clp|cop|jpy|cad|aud';
const CURRENCY_WORD = `dollars?|bucks|euros?|reais|pesos?|cents?|centavos|d[oó]lares|libras|${CURRENCY_CODE}`;
const MAGNITUDE = 'k|thousand|million|mil|milh[ãa]o|milh[õo]es|mill[óo]n|millones';
const AMOUNT = '\\d{1,9}(?:[.,]\\d{1,3}){0,3}';
const PRICE = new RegExp([
  '(?:[$€£¥]|\\bR\\$|\\bUS\\$)\\s?\\d',
  `\\b(?:${CURRENCY_CODE})\\s?\\d`,
  `(?<!\\d)${AMOUNT}\\s?(?:(?:${MAGNITUDE})\\s)?(?:de\\s)?(?:(?:us|u\\.s\\.)\\s)?(?:[$€£¥]|(?:${CURRENCY_WORD})\\b)`,
].join('|'), 'i');
// A figure with a comma and two decimals is a price in Portuguese and Spanish ("89,00"). A unit
// after it makes it a measure ("0,25 m").
const DECIMAL_PRICE = /(?<![\d.,:/])\d{1,6},\d{2}(?![\d.,:]|\s?(mm|cm|m|km|s|seg|kg|g|x|fps|°)(?![\p{L}]))/iu;
const PERCENT = /(?<!\d)\d{1,4}([.,]\d{1,2})?\s?(%|percent\b|per cent\b|por cento\b|por ciento\b)/i;
// "buy 1 get 1 free", "leve 2 pague 1", "2x1", "2 por 1".
const OFFER = /\b(buy|compre|compra|leve|lleva)\s+\d{1,3}\b[^.]{0,20}?\b(get|leve|pague|paga|lleva)\s+\d{1,3}\b|(?<![\d.,x])[2-9]x[12](?![\d.,x]|\s?(cm|mm|m|in|px)\b)|\b[2-9]\s+(for|por)\s+[12]\b(?!\s?(cm|mm|m|s|seg)\b)/i;
const DRAWN = Object.freeze([QUOTED, SAYS, SIGN_SAYS, SAYS_CAPITALS, PRICE, DECIMAL_PRICE, PERCENT, OFFER]);
// Things that carry text or a mark. A lock may name them ("the label stays where it is"); any
// other part that names them is asking the model to draw one.
const TEXT_CARRIER = /(?<![\p{L}])(captions?|subtitles?|headline|slogan|tagline|price tag|price|cta|call to action|watermark|labels?|logos?|logotype|wordmark|brand name|trademark|signage|typography|legendas?|pre[çc]os?|r[óo]tulos?|etiquetas?|logotipos?|logomarca|marca registrada|letreiros?|texto na tela|texto en pantalla|precios?|subt[íi]tulos?|eslogan)(?![\p{L}])/iu;
const LIGHT_SOURCES = /\b(softbox|strip light|window|sun(light)?|neon|candle|ring light|spotlight|practical|lamp|led panel|flash|firelight|moonlight)\b/gi;
const UNSUPPORTED_CLAIM = /\b(best|#1|number one|clinically proven|guaranteed|award[- ]winning|world'?s (first|best)|o melhor|a melhor|comprovad[oa]|garantid[oa]|el mejor|la mejor|garantizad[oa])\b/i;

const FIX_TEXT = 'Take it out. Text, prices, logos and legal copy are added in the edit, where they are exact and editable.';
const sentence = (text) => { const t = text.trim().replace(/\s+/g, ' '); return /[.!?]$/.test(t) ? t : `${t}.`; };
const wordCount = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const primaryTag = (code) => (isText(code) ? code.trim().toLowerCase().split(/[-_]/)[0] : null);
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Language a prompt part is written in: en, pt or es, by its commonest small words. */
export function guessLanguage(text, fallback = null) {
  const words = text.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
  const score = (lang) => words.filter((w) => STOPWORDS[lang].has(w)).length;
  const ranked = ['en', 'pt', 'es'].map((lang) => ({ lang, hits: score(lang) })).sort((a, b) => b.hits - a.hits);
  if (ranked[0].hits > ranked[1].hits) return ranked[0].lang;
  return NEGATION[fallback] ? fallback : 'en';
}

/** The first thing in `text` that a model would have to draw as words or figures, or null. */
function drawnText(text) {
  for (const pattern of DRAWN) {
    const hit = pattern.exec(text);
    if (hit) return hit[0].trim();
  }
  return null;
}

function textFindings(name, text, add) {
  const drawn = drawnText(text);
  if (drawn) return [add('error', 'text-in-edit', `this part carries words, a price or a figure the model would have to draw ("${drawn.slice(0, 40)}")`, FIX_TEXT)];
  const carrier = name === 'locks' ? null : TEXT_CARRIER.exec(text);
  if (!carrier) return [];
  return [add('error', 'text-in-edit', `this part asks the model to draw a "${carrier[0]}"`, `${FIX_TEXT} A label or a logo that is on the real product is named only in "locks", as something to keep as in the reference.`)];
}

function negationFindings(name, text, language, add) {
  if (name === 'locks') return [];
  const checked = name === 'audio' ? text.replace(ALLOWED_AUDIO_NEGATION, '') : text;
  if (!NEGATION[guessLanguage(checked, language)].test(checked)) return [];
  return [add('warn', 'negation', 'this part says what should be absent; most current models have no negative prompt and may draw the thing you named', 'Describe what is there instead ("an empty table" rather than "no clutter").')];
}

function nameFindings(name, text, productName, add) {
  if (name === 'locks' || !isText(productName) || productName.trim().length < MIN_NAME_CHARS) return [];
  const pattern = new RegExp(`(?<![\\p{L}])${escapeRegex(productName.trim())}(?![\\p{L}])`, 'iu');
  if (!pattern.test(text)) return [];
  return [add('warn', 'text-in-edit', `this part uses the product's name ("${productName.trim()}"); a model may try to write it on the object`, 'Describe the object in physical terms. The name goes in the edit.')];
}

/** The message for a product name too long to search for. The sheet check prints the same one. */
export const productNameTooLong = (name) => `"brief.product.name" is ${name.length} characters long; a name holds at most ${MAX_NAME_CHARS}`;
export const FIX_LONG_NAME = 'Write the name as it is sold, in a few words.';

/** Findings for one prompt part (or one lock). */
function lintPart(name, text, where, context) {
  const add = (severity, rule, message, fix) => finding(severity, rule, message, fix, { where: `${where} ${name}` });
  const praise = text.match(EMPTY_PRAISE);
  return [
    ...(praise ? [add('warn', 'empty-praise', `"${praise[0]}" tells the model nothing a camera can record`, 'Replace it with a fact: the material, the lens, where the light comes from, what the surface looks like.')] : []),
    ...(MEMORY.test(text) ? [add('error', 'memory', 'this part refers to another shot; each shot is generated alone', 'Repeat the full description here.')] : []),
    ...textFindings(name, text, add),
    ...nameFindings(name, text, context.productName, add),
    ...negationFindings(name, text, context.language, add),
  ];
}

/** Shape problems of the "prompt" object: unknown parts, wrong types, parts too long to lint. */
function shapeFindings(prompt, add) {
  const out = [];
  for (const key of Object.keys(prompt)) if (!ALL_PARTS.includes(key)) out.push(add('warn', 'schema', `unknown prompt part "${key}"`, `Use: ${ALL_PARTS.join(', ')}.`));
  for (const key of TEXT_PARTS) {
    if (prompt[key] === undefined) continue;
    if (!isText(prompt[key])) out.push(add('error', 'schema', `prompt part "${key}" must be text`, 'Write it as one or two plain sentences.'));
    else if (prompt[key].length > MAX_PART_CHARS) out.push(add('error', 'schema', `prompt part "${key}" is ${prompt[key].length} characters long; a part holds at most ${MAX_PART_CHARS}`, 'Write it as one or two plain sentences.'));
  }
  const locks = prompt.locks;
  if (locks === undefined) return out;
  if (!(Array.isArray(locks) && locks.every(isText))) out.push(add('error', 'schema', '"locks" must be a list of text', 'List each thing that must not change.'));
  else if (locks.length > MAX_LOCKS || locks.some((l) => l.length > MAX_PART_CHARS)) out.push(add('error', 'schema', `"locks" holds at most ${MAX_LOCKS} entries of at most ${MAX_PART_CHARS} characters`, 'Keep the few things that must not change.'));
  return out;
}

function missingFindings(shot, prompt, hasStill, add) {
  const out = [];
  const showsProduct = shot.shows_product === true;
  const locks = prompt.locks ?? [];
  if (showsProduct && !isText(prompt.product)) out.push(add('error', 'missing-part', 'a product shot needs the "product" part: what the object is, in physical terms', 'Describe material, colour, shape and finish as they are in the photo.'));
  if (!isText(prompt.light)) out.push(add('warn', 'missing-part', 'no "light" part', 'Name one source, its direction and its quality.'));
  if (!isText(prompt.camera)) out.push(add('warn', 'missing-part', 'no "camera" part', 'Name the framing and the lens.'));
  if (showsProduct && !locks.length) out.push(add('error', 'missing-part', 'a product shot needs "locks": the things that must not change', 'List them: shape, colour, engraving, label, proportions.'));
  if (hasStill && !isText(prompt.motion)) out.push(add('error', 'missing-part', 'this shot animates a still and has no "motion" part', 'Say what moves, in which direction and how fast. Nothing else.'));
  return out;
}

function craftFindings(prompt, brief, add) {
  const out = [];
  const sources = new Set((prompt.light ?? '').toLowerCase().match(LIGHT_SOURCES) ?? []);
  if (sources.size > 2) out.push(add('warn', 'one-light', `the light part names ${sources.size} sources (${[...sources].join(', ')})`, 'Keep one lighting logic per shot: a key, and at most one fill or rim.'));
  if (isText(prompt.motion) && wordCount(prompt.motion) > MAX_MOTION_WORDS) out.push(add('warn', 'motion-only', `the motion part is ${wordCount(prompt.motion)} words long`, 'Describe only what moves. The still already fixed subject, light and framing.'));
  const claims = Array.isArray(brief.claims) ? brief.claims.filter(isText).join(' ').toLowerCase() : '';
  for (const key of STILL_PARTS) {
    const hit = isText(prompt[key]) ? prompt[key].match(UNSUPPORTED_CLAIM) : null;
    if (hit && !claims.includes(hit[0].toLowerCase())) out.push(add('warn', 'claim', `"${hit[0]}" is a claim the brief does not list`, 'Remove it, or add the claim to brief.claims once the user has supplied it.'));
  }
  return out;
}

function assemble(prompt, hasStill) {
  const locks = prompt.locks ?? [];
  const lockLine = locks.length ? `Keep exactly as in the reference image: ${locks.map((l) => l.trim().replace(/[.;]$/, '')).join('; ')}.` : null;
  const join = (parts, withLocks) => [...parts.filter((k) => isText(prompt[k])).map((k) => sentence(prompt[k])), ...(withLocks && lockLine ? [lockLine] : [])].join(' ');
  return { still_prompt: join(STILL_PARTS, true) || null, motion_prompt: join(MOTION_PARTS, hasStill) || null };
}

/** Lint and assemble the prompts of one generated shot. */
export function buildShotPrompt(shot, brief = {}) {
  const where = `shot ${isText(shot?.id) ? shot.id : '?'}`;
  const add = (severity, rule, message, fix) => finding(severity, rule, message, fix, { where });
  const empty = { id: shot?.id ?? null, still_prompt: null, motion_prompt: null };
  const prompt = shot?.prompt;
  if (!isObject(prompt)) return { ...empty, findings: [add('error', 'schema', 'the shot has no "prompt" object', 'Add the named parts: product, scene, light, camera, motion, locks.')] };
  const shape = shapeFindings(prompt, add);
  if (shape.some((f) => f.severity === 'error')) return { ...empty, findings: shape };

  const safeBrief = isObject(brief) ? brief : {};
  const productName = isObject(safeBrief.product) ? safeBrief.product.name : null;
  if (isText(productName) && productName.length > MAX_NAME_CHARS) return { ...empty, findings: [...shape, add('error', 'schema', productNameTooLong(productName), FIX_LONG_NAME)] };
  const context = { language: primaryTag(safeBrief.language), productName };
  const hasStill = isObject(shot.still) && isText(shot.still.path);
  const findings = [
    ...shape,
    ...missingFindings(shot, prompt, hasStill, add),
    ...TEXT_PARTS.filter((k) => isText(prompt[k])).flatMap((k) => lintPart(k, prompt[k], where, context)),
    ...(prompt.locks ?? []).flatMap((lock) => lintPart('locks', lock, where, context)),
    ...craftFindings(prompt, safeBrief, add),
  ];
  return { id: shot.id ?? null, ...assemble(prompt, hasStill), findings };
}

/** Prompts for every generated shot of a take sheet (or for the shots named in `only`). */
export function buildSheetPrompts(sheet, only = null) {
  const shots = Array.isArray(sheet?.shots) ? sheet.shots : [];
  const wanted = shots.filter((s) => isObject(s) && s.kind === 'generated' && (!only || only.includes(s.id)));
  return wanted.map((shot) => buildShotPrompt(shot, isObject(sheet.brief) ? sheet.brief : {}));
}
