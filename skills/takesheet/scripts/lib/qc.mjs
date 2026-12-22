// Media QC: turns the output of ffprobe and ffmpeg into measurements and findings. The parsing
// lives here so it can be tested with recorded output; running the tools lives in qc-media.mjs.

import { finding } from './cli.mjs';

export const THRESHOLDS = Object.freeze({
  blackMinSeconds: 0.5,     // a black stretch this long is reported
  freezeMinSeconds: 3,      // a frozen stretch this long is reported
  targetLufs: -14,          // integrated loudness for a finished social cut
  lufsTolerance: 2,
  maxTruePeakDb: -1,
  durationToleranceSeconds: 0.1,
  edgeSeconds: 0.05,        // "starts at 0" and "ends at the end", allowing for rounding
});
// These thresholds are takesheet defaults, not platform rules.
const BASIS = 'takesheet default';

const number = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };

function parseRate(rate) {
  if (typeof rate !== 'string') return null;
  const [a, b] = rate.split('/').map(Number);
  if (!Number.isFinite(a) || a <= 0) return null;
  const fps = b ? a / b : a;
  return Number.isFinite(fps) ? Math.round(fps * 1000) / 1000 : null;
}

/** Container guess: the file extension, corrected when the file says it is QuickTime. */
function containerOf(format, extension) {
  const brand = String(format?.tags?.major_brand ?? '').trim().toLowerCase();
  if (brand === 'qt') return 'mov';
  return extension || null;
}

/** Facts from `ffprobe -print_format json -show_format -show_streams`. */
export function readProbe(probe, extension = '') {
  const streams = Array.isArray(probe?.streams) ? probe.streams : [];
  const video = streams.find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1) ?? null;
  const audio = streams.find((s) => s.codec_type === 'audio') ?? null;
  const format = probe?.format ?? {};
  const duration = number(format.duration) ?? number(video?.duration);
  const sizeBytes = number(format.size);
  return {
    container: containerOf(format, extension.toLowerCase()),
    duration_s: duration === null ? null : Math.round(duration * 1000) / 1000,
    file_mb: sizeBytes === null ? null : Math.round((sizeBytes / 1_000_000) * 100) / 100,
    video: video && {
      codec: video.codec_name ?? null, width: number(video.width), height: number(video.height),
      fps: parseRate(video.avg_frame_rate) ?? parseRate(video.r_frame_rate),
      pixel_format: video.pix_fmt ?? null,
      kbps: number(video.bit_rate) === null ? (number(format.bit_rate) === null ? null : Math.round(number(format.bit_rate) / 1000)) : Math.round(number(video.bit_rate) / 1000),
    },
    audio: audio && {
      codec: audio.codec_name ?? null, channels: number(audio.channels), sample_rate: number(audio.sample_rate),
      kbps: number(audio.bit_rate) === null ? null : Math.round(number(audio.bit_rate) / 1000),
    },
  };
}

// Every parser reads only lines that open with the filter's own log tag. A title or a comment in the
// file's metadata is printed indented, after its key, so it cannot pass for a measurement or for a
// missing-filter message. LINE_START is a real line feed: `^` would also match after U+2028 and
// U+2029, which ffmpeg prints as they are.
//
// The tag is the filter's name, "[blackdetect @ 0x...]", or its name in the filter graph,
// "[Parsed_blackdetect_0 @ 0x...]". Which one is printed depends on the filter and on the ffmpeg
// version (blackdetect and freezedetect: the first in 4.4, the second in 9.0), so both are read.
const LINE_START = String.raw`(?<![^\n])`;
const SECONDS = String.raw`([\d.]+(?:e[-+]?\d+)?)`; // 4.4 prints a start just above zero as 6.51042e-05
const tagOf = (filter) => String.raw`${LINE_START}\[(?:Parsed_)?${filter}[^\]\n]{0,40}\]`;
const BLACK_LINE = new RegExp(String.raw`${tagOf('blackdetect')}\s*black_start:\s*${SECONDS}\s+black_end:\s*${SECONDS}\s+black_duration:\s*${SECONDS}`, 'g');
const FREEZE_LINE = new RegExp(String.raw`${tagOf('freezedetect')}\s*lavfi\.freezedetect\.freeze_(start|duration|end):\s*${SECONDS}`, 'g');
const EBUR_SUMMARY = new RegExp(String.raw`${tagOf('ebur128')}\s*Summary:`, 'g');
const LOUDNORM_TAG = new RegExp(tagOf('loudnorm'), 'g');

/**
 * True when ffmpeg printed `key` on a line of its own, whatever opens that line. With no stretch
 * read, it means a log format this script does not know, and not a clean video. Metadata (indented)
 * and the "Input #0, ... from '<file>'" line do not count.
 */
export function mentions(stderr, key) {
  return new RegExp(String.raw`${LINE_START}(?!Input #)\S[^\n]*\b${key}:`).test(stderr);
}

/** Black stretches from the blackdetect filter's log lines. */
export function parseBlack(stderr) {
  const out = [];
  for (const m of stderr.matchAll(BLACK_LINE)) {
    out.push({ start_s: Number(m[1]), end_s: Number(m[2]), duration_s: Number(m[3]) });
  }
  return out;
}

/** Frozen stretches from the freezedetect filter's log lines. A freeze that runs to the end has no end line. */
export function parseFreeze(stderr, totalSeconds = null) {
  const out = [];
  let open = null;
  for (const m of stderr.matchAll(FREEZE_LINE)) {
    const value = Number(m[2]);
    if (m[1] === 'start') { if (open) out.push(open); open = { start_s: value, end_s: null, duration_s: null }; }
    else if (open && m[1] === 'duration') open.duration_s = value;
    else if (open && m[1] === 'end') { open.end_s = value; out.push(open); open = null; }
  }
  if (open) {
    if (totalSeconds !== null) { open.end_s = totalSeconds; open.duration_s = Math.round((totalSeconds - open.start_s) * 1000) / 1000; }
    out.push(open);
  }
  return out;
}

/** Integrated loudness and true peak from the summary the ebur128 filter prints. */
export function parseLoudness(stderr) {
  const tagged = [...stderr.matchAll(EBUR_SUMMARY)].at(-1);
  if (!tagged) return null;
  const summary = stderr.slice(tagged.index);
  const integrated = summary.match(/\bI:\s*(-?[\d.]+|-?inf)\s*LUFS/i);
  const peak = summary.match(/\bPeak:\s*(-?[\d.]+|-?inf)\s*dBFS/i);
  if (!integrated) return null;
  const value = (m) => (m && !/inf/i.test(m[1]) ? Number(m[1]) : null);
  return { integrated_lufs: value(integrated), true_peak_db: value(peak), silent: /inf/i.test(integrated[1]) };
}

/** The same two figures from the JSON block the loudnorm filter prints (used when ebur128 is missing). */
export function parseLoudnorm(stderr) {
  const tagged = [...stderr.matchAll(LOUDNORM_TAG)].at(-1);
  if (!tagged) return null;
  const tail = stderr.slice(tagged.index);
  const start = tail.indexOf('{');
  const end = tail.lastIndexOf('}');
  if (start < 0 || end < start) return null;
  let block;
  try { block = JSON.parse(tail.slice(start, end + 1)); } catch { return null; }
  if (typeof block.input_i !== 'string') return null;
  const value = (text) => (typeof text === 'string' && !/inf/i.test(text) && Number.isFinite(Number(text)) ? Number(text) : null);
  return { integrated_lufs: value(block.input_i), true_peak_db: value(block.input_tp), silent: /inf/i.test(block.input_i) };
}

/**
 * True when ffmpeg's own error line says the build lacks the filter `name`. Only a line that
 * starts with the message (after an optional "[tag]") counts, and it must name the filter.
 */
export function filterMissing(stderr, name) {
  const filter = name.replace(/[^\w]/g, '');
  return new RegExp(String.raw`${LINE_START}(\[[^\]\n]{0,60}\]\s*)?(No such filter|Unknown filter|Filter not found):?\s*'?${filter}'?\s*(?![^\n])`, 'i').test(stderr);
}

const judged = (out) => (severity, rule, message, fix) => out.push(finding(severity, rule, message, fix, { basis: BASIS }));

function blackFindings(stretches, duration, add) {
  for (const b of stretches) {
    const atStart = b.start_s <= THRESHOLDS.edgeSeconds;
    const whole = duration !== null && b.duration_s >= duration - THRESHOLDS.durationToleranceSeconds;
    if (whole) add('error', 'black', 'the whole video is black', 'The render produced no picture. Check the composition id and the assets.');
    else if (atStart) add('warn', 'empty-first-frame', `the video opens with ${b.duration_s} s of black; networks use frame 0 as the cover`, 'Start on a composed frame, or export a cover image.');
    else add('warn', 'black', `black from ${b.start_s} s to ${b.end_s} s`, 'Check that stretch: a missing asset or a gap between clips looks like this.');
  }
}

function freezeFindings(stretches, duration, add) {
  for (const f of stretches) {
    const atEnd = duration !== null && f.end_s !== null && f.end_s >= duration - THRESHOLDS.edgeSeconds - THRESHOLDS.durationToleranceSeconds;
    add('warn', atEnd ? 'frozen-tail' : 'freeze', atEnd
      ? `nothing moves for the last ${f.duration_s} s; a generated clip that holds its last frame looks like this`
      : `nothing moves from ${f.start_s} s to ${f.end_s ?? 'the end'} s`, 'If the hold is on purpose (an end card), ignore this. If not, trim the clip or add motion.');
  }
}

function loudnessFindings(loud, expect, add) {
  if (!loud) return;
  if (loud.silent) { add('warn', 'silent', 'the audio track is silent', 'Check the audio track; an empty track is often a muted layer.'); return; }
  if (loud.integrated_lufs === null) return;
  const target = expect.lufs ?? THRESHOLDS.targetLufs;
  if (Math.abs(loud.integrated_lufs - target) > THRESHOLDS.lufsTolerance) add('warn', 'loudness', `integrated loudness is ${loud.integrated_lufs} LUFS; the target is ${target} LUFS, give or take ${THRESHOLDS.lufsTolerance}`, 'Normalise the mix to the target.');
  if (loud.true_peak_db !== null && loud.true_peak_db > THRESHOLDS.maxTruePeakDb) add('warn', 'true-peak', `true peak is ${loud.true_peak_db} dB; keep it at ${THRESHOLDS.maxTruePeakDb} dB or lower`, 'Lower the level or add a limiter.');
}

/**
 * Findings from what ffmpeg measured: black, freeze, loudness. `duration` is the length ffprobe
 * gave, or null when there is no ffprobe: the stretches are still judged, only "the whole video"
 * and "the last seconds" cannot be told apart from the rest.
 */
export function judgeAnalysis(measured, duration, expect = {}) {
  const out = [];
  const add = judged(out);
  blackFindings(measured.black ?? [], duration, add);
  freezeFindings(measured.freeze ?? [], duration, add);
  loudnessFindings(measured.loudness, expect, add);
  return out;
}

/** Findings from the facts ffprobe gave and from what ffmpeg measured. `expect` carries the caller's expectations. */
export function judgeMeasurements(facts, measured, expect = {}) {
  const out = [];
  const add = judged(out);
  if (!facts.video) { add('error', 'no-video', 'the file has no video stream', 'Render again; check the export settings.'); return out; }
  const duration = facts.duration_s;
  if (expect.duration_s !== undefined && duration !== null && Math.abs(duration - expect.duration_s) > THRESHOLDS.durationToleranceSeconds) {
    add('error', 'duration', `the file is ${duration} s long and ${expect.duration_s} s was expected`, 'Check the timeline length and the frame count of the render.');
  }
  if (facts.video.pixel_format && facts.video.pixel_format !== 'yuv420p') add('warn', 'pixel-format', `pixel format is ${facts.video.pixel_format}; some players and networks only handle yuv420p`, 'Encode with yuv420p.');
  if (expect.audio === true && !facts.audio) add('error', 'no-audio', 'the file has no audio stream and one was expected', 'Check the audio track in the timeline and the export settings.');
  return [...out, ...judgeAnalysis(measured, duration, expect)];
}

/** An export plan built from measured facts, for check-export's rules. */
export function planFromFacts(facts, preset, file) {
  const plan = { preset, file, width: facts.video.width, height: facts.video.height };
  const put = (key, value) => { if (value !== null && value !== undefined) plan[key] = value; };
  put('fps', facts.video.fps);
  put('duration_s', facts.duration_s);
  put('container', facts.container);
  put('video_codec', facts.video.codec);
  put('video_kbps', facts.video.kbps);
  put('file_mb', facts.file_mb);
  if (facts.audio) { put('audio_codec', facts.audio.codec); put('audio_kbps', facts.audio.kbps); }
  return plan;
}
