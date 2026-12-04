// Checks one planned export against a platform preset. Pure functions: no file or network access.

import { finding, isNumber, isObject, isText } from './cli.mjs';
import { SOURCES, aspectLabelOf, findPreset, nominalFps, presetIds, safeAreaFor } from './presets.mjs';

const ASPECT_TOLERANCE = 0.01;
// Text a viewer must read. An interface button on top of it is a defect.
const MUST_STAY_CLEAR = new Set(['text', 'caption', 'logo', 'price', 'cta', 'legal']);
// Things that should stay clear but may bleed by design.
const SHOULD_STAY_CLEAR = new Set(['product', 'face']);
const ELEMENT_KINDS = [...MUST_STAY_CLEAR, ...SHOULD_STAY_CLEAR, 'background'];

const NUMBER_FIELDS = ['width', 'height', 'fps', 'duration_s', 'file_mb', 'video_kbps', 'audio_kbps'];
const TEXT_FIELDS = ['preset', 'file', 'container', 'video_codec', 'audio_codec'];
const BOOLEAN_FIELDS = ['ai_generated', 'ai_realistic', 'ai_label_planned', 'first_frame_empty'];

const sourceNote = (id) => {
  const s = SOURCES[id];
  if (!s) return {};
  return { source: s.url ?? s.title, checked: s.checked };
};

/** Shape problems in a plan. An invalid plan is never checked against a preset. */
export function planShapeErrors(plan, where) {
  const errors = [];
  const bad = (message) => errors.push(finding('error', 'plan-shape', message, 'Fix the export plan; see references/export.md for the fields.', { where }));
  if (!isObject(plan)) { bad('an export plan must be a JSON object'); return errors; }
  if (!isText(plan.preset)) bad('"preset" is required and must be text');
  else if (!findPreset(plan.preset)) bad(`unknown preset "${plan.preset}". Known presets: ${presetIds().join(', ')}`);
  for (const key of ['width', 'height']) {
    if (!Number.isInteger(plan[key]) || plan[key] <= 0) bad(`"${key}" is required and must be a positive whole number of pixels`);
  }
  for (const key of NUMBER_FIELDS) {
    if (plan[key] !== undefined && (!isNumber(plan[key]) || plan[key] < 0)) bad(`"${key}" must be a number that is not negative`);
  }
  for (const key of TEXT_FIELDS) {
    if (plan[key] !== undefined && !isText(plan[key])) bad(`"${key}" must be text`);
  }
  for (const key of BOOLEAN_FIELDS) {
    if (plan[key] !== undefined && typeof plan[key] !== 'boolean') bad(`"${key}" must be true or false`);
  }
  if (plan.captions !== undefined && !isObject(plan.captions)) bad('"captions" must be an object');
  if (plan.elements !== undefined && !Array.isArray(plan.elements)) bad('"elements" must be a list');
  for (const [i, el] of (Array.isArray(plan.elements) ? plan.elements : []).entries()) {
    const name = isObject(el) && isText(el.id) ? el.id : `#${i + 1}`;
    if (!isObject(el)) { bad(`element ${name} must be an object`); continue; }
    if (!ELEMENT_KINDS.includes(el.kind)) bad(`element ${name}: "kind" must be one of ${ELEMENT_KINDS.join(', ')}`);
    for (const key of ['x', 'y', 'w', 'h']) {
      if (!isNumber(el[key])) bad(`element ${name}: "${key}" must be a number of pixels`);
    }
    if (isNumber(el.w) && el.w <= 0) bad(`element ${name}: "w" must be greater than zero`);
    if (isNumber(el.h) && el.h <= 0) bad(`element ${name}: "h" must be greater than zero`);
  }
  return errors;
}

function checkShape(plan, preset, out, where) {
  const { width, height } = plan;
  const ratio = width / height;
  if (preset.aspect && (ratio < preset.aspect.min - ASPECT_TOLERANCE || ratio > preset.aspect.max + ASPECT_TOLERANCE)) {
    out.push(finding('error', 'aspect', `${width}x${height} is outside the accepted shapes for ${preset.id} (width/height from ${preset.aspect.min.toFixed(3)} to ${preset.aspect.max.toFixed(3)})`, `Render at ${preset.recommended[0].width}x${preset.recommended[0].height}.`, { where, ...sourceNote(preset.aspect.source) }));
  }
  if (preset.aspects) {
    const label = aspectLabelOf(width, height, preset.aspects.allowed);
    if (!label) {
      out.push(finding('error', 'aspect', `${width}x${height} is not one of the shapes ${preset.id} accepts (${preset.aspects.allowed.join(', ')})`, `Render at ${preset.recommended[0].width}x${preset.recommended[0].height}.`, { where, ...sourceNote(preset.aspects.source) }));
    } else {
      const max = preset.aspects.max?.[label];
      const min = preset.aspects.min?.[label];
      if (max && (width > max[0] || height > max[1])) out.push(finding('error', 'resolution', `${width}x${height} is larger than the ${max[0]}x${max[1]} limit for ${label}`, `Scale down to ${max[0]}x${max[1]} or smaller.`, { where, ...sourceNote(preset.aspects.source) }));
      if (min && (width < min[0] || height < min[1])) out.push(finding('error', 'resolution', `${width}x${height} is smaller than the ${min[0]}x${min[1]} minimum for ${label}`, `Render at ${min[0]}x${min[1]} or larger.`, { where, ...sourceNote(preset.aspects.source) }));
    }
  }
  const shortSide = Math.min(width, height);
  if (preset.min_short_side && shortSide < preset.min_short_side.value) out.push(finding('error', 'resolution', `the short side is ${shortSide} px; ${preset.id} asks for at least ${preset.min_short_side.value}`, `Render with a short side of ${preset.min_short_side.value} px or more.`, { where, ...sourceNote(preset.min_short_side.source) }));
  if (preset.max_short_side && shortSide > preset.max_short_side.value) out.push(finding('warn', 'resolution', `the short side is ${shortSide} px; ${preset.id} tops out at ${preset.max_short_side.value}`, `Export with a short side of ${preset.max_short_side.value} px.`, { where, ...sourceNote(preset.max_short_side.source) }));
  if (preset.orientation?.value === 'vertical' && width >= height) out.push(finding('error', 'aspect', `${preset.id} is a vertical format and ${width}x${height} is not vertical`, 'Render a vertical canvas, for example 1080x1920.', { where, ...sourceNote(preset.orientation.source) }));
  const r = preset.resolution;
  if (r && (width < r.min_width || height < r.min_height || width > r.max_width || height > r.max_height)) {
    out.push(finding('error', 'resolution', `${width}x${height} is outside ${r.min_width}x${r.min_height} to ${r.max_width}x${r.max_height}`, 'Render inside that range.', { where, ...sourceNote(r.source) }));
  }
}

function checkTiming(plan, preset, out, where) {
  const { fps, duration_s: duration } = plan;
  const f = preset.fps;
  if (f && fps !== undefined) {
    if (f.min !== undefined && nominalFps(fps) < f.min) out.push(finding('error', 'fps', `${fps} fps is below the ${f.min} fps minimum of ${preset.id}`, `Render at ${f.min} fps or more.`, { where, ...sourceNote(f.source) }));
    if (f.max !== undefined && (fps > f.max || (f.max_exclusive && fps === f.max))) {
      const exact = f.max_exclusive && fps === f.max;
      out.push(finding(exact ? 'warn' : 'error', 'fps', exact ? `${preset.id} asks for less than ${f.max} fps and this export is exactly ${f.max}. Whether exactly ${f.max} passes is not confirmed` : `${fps} fps is above the limit of ${preset.id}`, exact ? 'Render this export at 25 fps, or test one upload at 30 before the campaign.' : `Render below ${f.max} fps.`, { where, ...sourceNote(f.source) }));
    }
  }
  const d = preset.duration_s;
  if (d && duration !== undefined) {
    if (d.min !== undefined && duration < d.min) out.push(finding('error', 'duration', `${duration} s is shorter than the ${d.min} s minimum of ${preset.id}`, `Make the cut at least ${d.min} s long.`, { where, ...sourceNote(d.source) }));
    if (d.max !== undefined && duration > d.max) out.push(finding('error', 'duration', `${duration} s is longer than the ${d.max} s maximum of ${preset.id}`, `Cut to ${d.max} s or less.`, { where, ...sourceNote(d.source) }));
  }
}

function checkFile(plan, preset, out, where) {
  const container = plan.container?.toLowerCase();
  const c = preset.containers;
  if (c && container) {
    if (c.rejected?.includes(container)) out.push(finding('error', 'container', `${preset.network} no longer accepts .${container} for this placement`, `Export ${c.allowed[0].toUpperCase()} (H.264 video, AAC audio).`, { where, ...sourceNote(c.source) }));
    else if (!c.allowed.includes(container)) out.push(finding(c.source === 'pack-default' ? 'warn' : 'error', 'container', `.${container} is not on the list for ${preset.id} (${c.allowed.join(', ')})`, `Export ${c.allowed[0].toUpperCase()}.`, { where, ...sourceNote(c.source) }));
  }
  const vc = preset.video_codecs;
  if (vc && plan.video_codec && !vc.allowed.includes(plan.video_codec.toLowerCase())) out.push(finding('error', 'video-codec', `video codec ${plan.video_codec} is not accepted by ${preset.id} (${vc.allowed.join(', ')})`, `Encode with ${vc.allowed[0]}.`, { where, ...sourceNote(vc.source) }));
  const a = preset.audio;
  if (a && plan.audio_codec && !a.codecs.includes(plan.audio_codec.toLowerCase())) out.push(finding('error', 'audio-codec', `audio codec ${plan.audio_codec} is not accepted by ${preset.id} (${a.codecs.join(', ')})`, `Encode the audio as ${a.codecs[0].toUpperCase()}.`, { where, ...sourceNote(a.source) }));
  if (a && plan.audio_kbps !== undefined && plan.audio_kbps < a.min_kbps) out.push(finding('error', 'audio-bitrate', `audio at ${plan.audio_kbps} kbps is below the ${a.min_kbps} kbps minimum`, `Encode the audio at ${a.min_kbps} kbps or more.`, { where, ...sourceNote(a.source) }));
  const b = preset.bitrate_kbps;
  if (b && plan.video_kbps !== undefined) {
    if (b.min !== undefined && plan.video_kbps < b.min) out.push(finding('error', 'bitrate', `${plan.video_kbps} kbps is below the ${b.min} kbps minimum of ${preset.id}`, `Raise the bitrate to ${b.min} kbps or more.`, { where, ...sourceNote(b.source) }));
    if (b.max !== undefined && plan.video_kbps > b.max) out.push(finding('error', 'bitrate', `${plan.video_kbps} kbps is above the ${b.max} kbps maximum of ${preset.id}`, `Lower the bitrate to ${b.max} kbps or less.`, { where, ...sourceNote(b.source) }));
  }
  const m = preset.max_file_mb;
  if (m && plan.file_mb !== undefined && plan.file_mb > m.value) out.push(finding('error', 'file-size', `${plan.file_mb} MB is above the ${m.value} MB limit of ${preset.id}`, 'Lower the bitrate or shorten the cut.', { where, ...sourceNote(m.source) }));
}

function checkSafeZone(plan, preset, out, where) {
  const safe = safeAreaFor(preset, plan.width, plan.height);
  const { x_min: xMin, x_max: xMax, y_min: yMin, y_max: yMax } = safe.area;
  for (const el of plan.elements ?? []) {
    if (el.kind === 'background') continue;
    const sides = [];
    if (el.y < yMin) sides.push(`top by ${Math.ceil(yMin - el.y)} px`);
    if (el.y + el.h > yMax) sides.push(`bottom by ${Math.ceil(el.y + el.h - yMax)} px`);
    if (el.x < xMin) sides.push(`left by ${Math.ceil(xMin - el.x)} px`);
    if (el.x + el.w > xMax) sides.push(`right by ${Math.ceil(el.x + el.w - xMax)} px`);
    if (!sides.length) continue;
    const severity = MUST_STAY_CLEAR.has(el.kind) ? 'error' : 'warn';
    out.push(finding(severity, 'outside-safe-zone', `${el.kind} "${el.id ?? '?'}" leaves the safe area (${sides.join(', ')})`, `Keep it inside x ${xMin} to ${xMax} and y ${yMin} to ${yMax} on a ${plan.width}x${plan.height} canvas.`, { where, ...sourceNote(safe.source), basis: safe.basis }));
  }
  return safe;
}

function checkDelivery(plan, preset, out, where) {
  if (plan.first_frame_empty === true) out.push(finding('warn', 'empty-first-frame', 'the first frame is empty; networks use frame 0 as the cover until you pick another', 'Start with a composed frame, or export a cover image.', { where, ...sourceNote('pack-default') }));
  const captions = plan.captions;
  if (captions && preset.captions.sidecar === null && captions.burned_in === false) out.push(finding('warn', 'captions', `${preset.id}: uploading a caption file is not confirmed for this placement`, 'Burn the captions into the video and keep the SRT next to it.', { where, ...sourceNote('pack-default') }));
  if (captions && preset.captions.sidecar && !isText(captions.sidecar)) out.push(finding('warn', 'captions', `${preset.id} takes a caption file and the plan names none`, 'Generate one with captions.mjs and deliver it with the video.', { where, ...sourceNote('pack-default') }));
  if (plan.ai_generated === true) {
    const realistic = plan.ai_realistic !== false;
    const missing = realistic && plan.ai_label_planned !== true;
    out.push(finding(missing ? 'warn' : 'info', 'ai-label', `${preset.network}: ${preset.ai_label.reminder}`, missing ? 'Set "ai_label_planned": true once the label is part of the posting checklist.' : null, { where, ...sourceNote(preset.ai_label.source) }));
  }
}

/** Check one plan. Returns { preset, safe_area, findings }. */
export function checkExport(plan, where = plan?.file ?? plan?.preset ?? 'export') {
  const shape = planShapeErrors(plan, where);
  if (shape.length) return { preset: isObject(plan) ? plan.preset ?? null : null, safe_area: null, findings: shape };
  const preset = findPreset(plan.preset);
  const findings = [];
  checkShape(plan, preset, findings, where);
  checkTiming(plan, preset, findings, where);
  checkFile(plan, preset, findings, where);
  const safe = checkSafeZone(plan, preset, findings, where);
  checkDelivery(plan, preset, findings, where);
  return { preset: preset.id, canvas: { width: plan.width, height: plan.height }, safe_area: safe, findings };
}

/** Accepts one plan, a list of plans, or a take sheet with an "exports" list. */
export function plansFrom(document) {
  if (Array.isArray(document)) return document;
  if (isObject(document) && Array.isArray(document.exports)) return document.exports;
  return [document];
}
