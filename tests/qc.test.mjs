// Media QC. The parsers are tested with recorded tool output. The run against real binaries is
// skipped when the machine has no ffmpeg that can synthesise a test clip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { filterMissing, judgeAnalysis, judgeMeasurements, mentions, parseBlack, parseFreeze, parseLoudness, parseLoudnorm, planFromFacts, readProbe } from '../skills/takesheet/scripts/lib/qc.mjs';
import { run, tempDir } from './support/helpers.mjs';

const PROBE = {
  streams: [
    { codec_type: 'video', codec_name: 'h264', width: 1080, height: 1920, avg_frame_rate: '30/1', pix_fmt: 'yuv420p', bit_rate: '2400000' },
    { codec_type: 'audio', codec_name: 'aac', channels: 2, sample_rate: '48000', bit_rate: '192000' },
  ],
  format: { duration: '12.000000', size: '3700000', bit_rate: '2600000', tags: { major_brand: 'isom' } },
};
const BLACK_LOG = '[blackdetect @ 0x600000] black_start:0 black_end:1.2 black_duration:1.2\n[blackdetect @ 0x600000] black_start:6.5 black_end:7.1 black_duration:0.6\n';
const FREEZE_LOG = '[freezedetect @ 0x1] lavfi.freezedetect.freeze_start: 2.5\n[freezedetect @ 0x1] lavfi.freezedetect.freeze_duration: 3.5\n[freezedetect @ 0x1] lavfi.freezedetect.freeze_end: 6\n[freezedetect @ 0x1] lavfi.freezedetect.freeze_start: 8.9\n';
// Recorded from ffmpeg 9.0, which tags these two filters with their place in the graph.
const BLACK_LOG_9 = '[Parsed_blackdetect_0 @ 0x147704dc0] black_start:0 black_end:1 black_duration:1\n[Parsed_blackdetect_0 @ 0x147704dc0] black_start:3 black_end:4.033333 black_duration:1.033333\n';
const FREEZE_LOG_9 = '[Parsed_freezedetect_0 @ 0x14f804750] lavfi.freezedetect.freeze_start: 1.966667\n[Parsed_freezedetect_0 @ 0x14f804750] lavfi.freezedetect.freeze_duration: 4\n[Parsed_freezedetect_0 @ 0x14f804750] lavfi.freezedetect.freeze_end: 5.966667\n[Parsed_freezedetect_0 @ 0x14f804750] lavfi.freezedetect.freeze_start: 8.9\n';
const EBUR_LOG = '[Parsed_ebur128_0 @ 0x1] t: 11.9  M: -15.0 S: -15.2  I: -15.1 LUFS\n[Parsed_ebur128_0 @ 0x1] Summary:\n\n  Integrated loudness:\n    I:         -19.3 LUFS\n    Threshold: -29.6 LUFS\n\n  Loudness range:\n    LRA:         4.1 LU\n\n  True peak:\n    Peak:        0.4 dBFS\n';
const LOUDNORM_LOG = '[Parsed_loudnorm_0 @ 0x1]\n{\n\t"input_i" : "-13.60",\n\t"input_tp" : "-1.90",\n\t"input_lra" : "2.00",\n\t"output_i" : "-23.9"\n}\n';

const rulesOf = (findings) => findings.map((f) => `${f.severity}:${f.rule}`);

test('readProbe extracts the facts and tolerates missing fields', () => {
  const facts = readProbe(PROBE, 'mp4');
  assert.deepEqual(facts, {
    container: 'mp4', duration_s: 12, file_mb: 3.7,
    video: { codec: 'h264', width: 1080, height: 1920, fps: 30, pixel_format: 'yuv420p', kbps: 2400 },
    audio: { codec: 'aac', channels: 2, sample_rate: 48000, kbps: 192 },
  });
  assert.equal(readProbe({ streams: [{ codec_type: 'video', avg_frame_rate: '30000/1001' }], format: {} }, 'mp4').video.fps, 29.97);
  assert.equal(readProbe({}, 'mp4').video, null);
  assert.equal(readProbe({ ...PROBE, format: { tags: { major_brand: 'qt  ' } } }, 'mp4').container, 'mov');
});

test('parsers read the documented log lines', () => {
  assert.deepEqual(parseBlack(BLACK_LOG), [{ start_s: 0, end_s: 1.2, duration_s: 1.2 }, { start_s: 6.5, end_s: 7.1, duration_s: 0.6 }]);
  assert.deepEqual(parseFreeze(FREEZE_LOG, 12), [{ start_s: 2.5, end_s: 6, duration_s: 3.5 }, { start_s: 8.9, end_s: 12, duration_s: 3.1 }]);
  assert.deepEqual(parseLoudness(EBUR_LOG), { integrated_lufs: -19.3, true_peak_db: 0.4, silent: false });
  assert.deepEqual(parseLoudnorm(LOUDNORM_LOG), { integrated_lufs: -13.6, true_peak_db: -1.9, silent: false });
  assert.equal(parseLoudness('nothing here'), null);
  assert.equal(parseLoudnorm('nothing here'), null);
  assert.equal(parseLoudnorm('[Parsed_loudnorm_0 @ 0x1]\n{"input_i" : "-inf", "input_tp" : "-inf"}').silent, true);
  assert.equal(filterMissing("[AVFilterGraph @ 0x1] No such filter: 'blackdetect'", 'blackdetect'), true);
  assert.equal(filterMissing('frame=  360 fps=0.0', 'blackdetect'), false);
});

test('parsers read the tag with and without the graph prefix, whatever the filter', () => {
  assert.deepEqual(parseBlack(BLACK_LOG_9), [{ start_s: 0, end_s: 1, duration_s: 1 }, { start_s: 3, end_s: 4.033333, duration_s: 1.033333 }]);
  assert.deepEqual(parseFreeze(FREEZE_LOG_9, 12), [{ start_s: 1.966667, end_s: 5.966667, duration_s: 4 }, { start_s: 8.9, end_s: 12, duration_s: 3.1 }]);
  assert.deepEqual(parseLoudness(EBUR_LOG.replaceAll('Parsed_ebur128_0', 'ebur128')), parseLoudness(EBUR_LOG));
  assert.deepEqual(parseLoudnorm(LOUDNORM_LOG.replace('Parsed_loudnorm_0', 'loudnorm')), parseLoudnorm(LOUDNORM_LOG));
});

test('parsers read a time in exponent form, which ffmpeg 4.4 prints for a start just above zero', () => {
  assert.deepEqual(parseBlack('[blackdetect @ 0x1] black_start:6.51042e-05 black_end:1.00007 black_duration:1\n'), [{ start_s: 0.0000651042, end_s: 1.00007, duration_s: 1 }]);
  assert.deepEqual(parseFreeze('[freezedetect @ 0x1] lavfi.freezedetect.freeze_start: 6.51042e-05\n[freezedetect @ 0x1] lavfi.freezedetect.freeze_duration: 4\n[freezedetect @ 0x1] lavfi.freezedetect.freeze_end: 4.00007\n', 8), [{ start_s: 0.0000651042, end_s: 4.00007, duration_s: 4 }]);
});

test('findings: opening black, mid black, freeze, frozen tail, loudness and peak', () => {
  const facts = readProbe(PROBE, 'mp4');
  const measured = { black: parseBlack(BLACK_LOG), freeze: parseFreeze(FREEZE_LOG, 12), loudness: parseLoudness(EBUR_LOG) };
  assert.deepEqual(rulesOf(judgeMeasurements(facts, measured)), ['warn:empty-first-frame', 'warn:black', 'warn:freeze', 'warn:frozen-tail', 'warn:loudness', 'warn:true-peak']);
});

test('findings: a clean file has none; a fully black or wrong-length file is an error', () => {
  const facts = readProbe(PROBE, 'mp4');
  assert.deepEqual(judgeMeasurements(facts, { black: [], freeze: [], loudness: { integrated_lufs: -14.2, true_peak_db: -1.5, silent: false } }, { duration_s: 12, audio: true }), []);
  assert.deepEqual(rulesOf(judgeMeasurements(facts, { black: [{ start_s: 0, end_s: 12, duration_s: 12 }] })), ['error:black']);
  assert.deepEqual(rulesOf(judgeMeasurements(facts, {}, { duration_s: 15 })), ['error:duration']);
  assert.deepEqual(rulesOf(judgeMeasurements({ ...facts, audio: null }, {}, { audio: true })), ['error:no-audio']);
  assert.deepEqual(rulesOf(judgeMeasurements({ ...facts, video: null }, {})), ['error:no-video']);
  assert.deepEqual(rulesOf(judgeMeasurements({ ...facts, video: { ...facts.video, pixel_format: 'yuv444p' } }, {})), ['warn:pixel-format']);
  assert.deepEqual(rulesOf(judgeMeasurements(facts, { loudness: { integrated_lufs: null, true_peak_db: null, silent: true } })), ['warn:silent']);
});

test('measured facts become an export plan for the preset rules', () => {
  const plan = planFromFacts(readProbe(PROBE, 'mp4'), 'instagram-reels', 'reel.mp4');
  assert.deepEqual(plan, { preset: 'instagram-reels', file: 'reel.mp4', width: 1080, height: 1920, fps: 30, duration_s: 12, container: 'mp4', video_codec: 'h264', video_kbps: 2400, file_mb: 3.7, audio_codec: 'aac', audio_kbps: 192 });
});

test('with no ffprobe and no ffmpeg the script measures nothing, says so and exits 3', () => {
  const dir = tempDir();
  const file = join(dir, 'clip.mp4');
  writeFileSync(file, 'not really a video');
  const out = run('qc-media', [file], { env: { PATH: dir, TAKESHEET_FFMPEG: '', TAKESHEET_FFPROBE: '' } });
  assert.equal(out.code, 3);
  assert.match(out.stdout, /Nothing was measured: no ffprobe and no ffmpeg on this machine/);
  assert.match(out.stdout, /The video was not inspected/);
  const json = JSON.parse(run('qc-media', [file, '--json'], { env: { PATH: dir, TAKESHEET_FFMPEG: '', TAKESHEET_FFPROBE: '' } }).stdout);
  assert.equal(json.measured_anything, false);
});

test('usage errors: missing file, a folder, an unknown preset, a tool path that does not run', () => {
  const dir = tempDir();
  assert.equal(run('qc-media', [join(dir, 'nope.mp4')]).code, 2);
  assert.equal(run('qc-media', [dir]).code, 2);
  const file = join(dir, 'clip.mp4');
  writeFileSync(file, 'x');
  assert.equal(run('qc-media', [file, '--preset', 'nope']).code, 2);
  assert.equal(run('qc-media', [file, '--ffprobe', join(dir, 'no-such-binary')]).code, 2);
  assert.equal(run('qc-media', [file, '--expect-duration', 'long']).code, 2);
});

// Stand-in tools: tiny scripts that print recorded output, so the whole command path is exercised
// (lookup through options, argument lists, parsing, exit codes) without a real video.
// Only shell builtins are used, so the stand-ins also run with an empty PATH.
const shPrint = (text, redirect = '') => `printf '%s\\n' ${text.trimEnd().split('\n').map((line) => `'${line}'`).join(' ')}${redirect}`;

function fakeTools(dir, { blackFilter = true, blackLog = BLACK_LOG, freezeLog = '', banner = '', broken = false } = {}) {
  if (process.platform === 'win32') return null;
  const ffprobe = join(dir, 'fake-ffprobe');
  const ffmpeg = join(dir, 'fake-ffmpeg');
  const localOnly = 'case "$*" in *"-protocol_whitelist file "*) ;; *) echo "the input is not limited to local files" >&2; exit 1 ;; esac';
  const noColour = '[ -n "$AV_LOG_FORCE_NOCOLOR" ] || { echo "a colour code can hide the log tag" >&2; exit 1; }';
  writeFileSync(ffprobe, ['#!/bin/sh', 'if [ "$1" = "-version" ]; then echo "ffprobe version test"; exit 0; fi', localOnly, shPrint(JSON.stringify(PROBE)), ''].join('\n'));
  writeFileSync(ffmpeg, [
    '#!/bin/sh',
    'if [ "$1" = "-version" ]; then echo "ffmpeg version test"; exit 0; fi',
    localOnly,
    noColour,
    ...(banner ? [shPrint(banner, ' >&2')] : []),
    ...(broken ? ['echo "Conversion failed!" >&2; exit 1'] : []),
    'case "$*" in',
    blackFilter ? `  *blackdetect*) ${shPrint(blackLog, ' >&2')} ;;` : '  *blackdetect*) echo "No such filter: blackdetect" >&2; exit 1 ;;',
    `  *freezedetect*) ${freezeLog ? shPrint(freezeLog, ' >&2') : ':'} ;;`,
    '  *ebur128*) echo "No such filter: ebur128" >&2; exit 1 ;;',
    `  *loudnorm*) ${shPrint(LOUDNORM_LOG, ' >&2')} ;;`,
    'esac',
    'exit 0',
    '',
  ].join('\n'));
  chmodSync(ffprobe, 0o755);
  chmodSync(ffmpeg, 0o755);
  return { ffprobe, ffmpeg };
}

test('end to end with stand-in tools: facts, findings, preset rules and the loudnorm fallback', (t) => {
  const dir = tempDir();
  const tools = fakeTools(dir);
  if (!tools) return t.skip('stand-in tools are shell scripts');
  const file = join(dir, 'reel.mp4');
  writeFileSync(file, 'x');
  const out = run('qc-media', [file, '--ffprobe', tools.ffprobe, '--ffmpeg', tools.ffmpeg, '--preset', 'instagram-reels', '--expect-duration', '12', '--json']);
  assert.equal(out.code, 0, out.stderr);
  const report = JSON.parse(out.stdout);
  assert.equal(report.facts.video.width, 1080);
  assert.equal(report.measurements.black.length, 2);
  assert.deepEqual(report.measurements.loudness, { integrated_lufs: -13.6, true_peak_db: -1.9, silent: false });
  assert.deepEqual(rulesOf(report.findings), ['warn:empty-first-frame', 'warn:black']);
  const wrongPreset = run('qc-media', [file, '--ffprobe', tools.ffprobe, '--ffmpeg', tools.ffmpeg, '--preset', 'linkedin-video-ad']);
  assert.equal(wrongPreset.code, 0);
  assert.match(wrongPreset.stdout, /WARN fps/);
  assert.equal(run('qc-media', [file, '--ffprobe', tools.ffprobe, '--ffmpeg', tools.ffmpeg, '--expect-duration', '15']).code, 1);
});

test('end to end with the log tags of ffmpeg 9: black and frozen stretches reach the report', (t) => {
  const dir = tempDir();
  const tools = fakeTools(dir, { blackLog: BLACK_LOG_9, freezeLog: FREEZE_LOG_9 });
  if (!tools) return t.skip('stand-in tools are shell scripts');
  const file = join(dir, 'reel.mp4');
  writeFileSync(file, 'x');
  const report = JSON.parse(run('qc-media', [file, '--ffprobe', tools.ffprobe, '--ffmpeg', tools.ffmpeg, '--json']).stdout);
  assert.deepEqual(rulesOf(report.findings), ['warn:empty-first-frame', 'warn:black', 'warn:freeze', 'warn:frozen-tail']);
  assert.equal(report.not_measured.length, 0);
});

test('the tools are found through PATH, and are started with it', (t) => {
  const dir = tempDir();
  const tools = fakeTools(dir);
  if (!tools) return t.skip('stand-in tools are shell scripts');
  symlinkSync(tools.ffprobe, join(dir, 'ffprobe'));
  symlinkSync(tools.ffmpeg, join(dir, 'ffmpeg'));
  const file = join(dir, 'reel.mp4');
  writeFileSync(file, 'x');
  const report = JSON.parse(run('qc-media', [file, '--json'], { env: { PATH: dir, TAKESHEET_FFMPEG: '', TAKESHEET_FFPROBE: '' } }).stdout);
  assert.equal(report.facts.video.width, 1080);
  assert.equal(report.measurements.black.length, 2);
});

test('a build without a filter is reported as not measured, not as a clean result', (t) => {
  const dir = tempDir();
  const tools = fakeTools(dir, { blackFilter: false });
  if (!tools) return t.skip('stand-in tools are shell scripts');
  const file = join(dir, 'reel.mp4');
  writeFileSync(file, 'x');
  const out = run('qc-media', [file, '--ffprobe', tools.ffprobe, '--ffmpeg', tools.ffmpeg]);
  assert.match(out.stdout, /Not measured: black \(this ffmpeg build has no blackdetect filter\)/);
  const report = JSON.parse(run('qc-media', [file, '--ffprobe', tools.ffprobe, '--ffmpeg', tools.ffmpeg, '--json']).stdout);
  assert.equal(report.measurements.black, undefined);
  const only = run('qc-media', [file, '--ffprobe', tools.ffprobe], { env: { PATH: dir, TAKESHEET_FFMPEG: '' } });
  assert.match(only.stdout, /Not measured: black, freeze, loudness \(ffmpeg was not found\)/);
});

test('stretches printed in a form the script does not read are reported as not measured, not as zero', (t) => {
  const dir = tempDir();
  const tools = fakeTools(dir, { blackLog: '[a new tag] black_start:0 black_end:1 black_duration:1', freezeLog: '[a new tag] lavfi.freezedetect.freeze_start: 1.5' });
  if (!tools) return t.skip('stand-in tools are shell scripts');
  const file = join(dir, 'reel.mp4');
  writeFileSync(file, 'x');
  const report = JSON.parse(run('qc-media', [file, '--ffprobe', tools.ffprobe, '--ffmpeg', tools.ffmpeg, '--json']).stdout);
  assert.equal(report.measurements.black, undefined);
  assert.equal(report.measurements.freeze, undefined);
  assert.deepEqual(report.not_measured.map((s) => s.check), ['black', 'freeze']);
  const quoted = fakeTools(tempDir(), { blackLog: 'Input #0, mov, from "black_start: 1.mp4":\n    title           : black_start:0', freezeLog: '    title           : freeze_start: 1' });
  const clean = JSON.parse(run('qc-media', [file, '--ffprobe', quoted.ffprobe, '--ffmpeg', quoted.ffmpeg, '--json']).stdout);
  assert.deepEqual([clean.measurements.black, clean.measurements.freeze, clean.not_measured], [[], [], []], 'a file name or metadata that names the key changes nothing');
});

// ---------- review round ----------
test('metadata in the file cannot pass for a missing filter or for a measurement', (t) => {
  const title = "    title           : Unknown filter 'blackdetect' black_start:0 black_end:99 black_duration:99";
  assert.equal(filterMissing(title, 'blackdetect'), false);
  assert.equal(filterMissing("No such filter: 'ebur128'", 'blackdetect'), false);
  assert.deepEqual(parseBlack(`${title}\n${BLACK_LOG}`), parseBlack(BLACK_LOG));
  assert.deepEqual(parseFreeze(`    comment         : freeze_start: 1\n${FREEZE_LOG}`, 12), parseFreeze(FREEZE_LOG, 12));
  assert.deepEqual(parseBlack('    title           : [Parsed_blackdetect_0 @ 0x1] black_start:0 black_end:99 black_duration:99'), []);
  assert.deepEqual(parseFreeze('    comment         : [Parsed_freezedetect_0 @ 0x1] lavfi.freezedetect.freeze_start: 1', 12), []);
  for (const separator of ['\u2028', '\u2029']) { // line ends for a JavaScript regex, printed as they are by ffmpeg
    assert.deepEqual(parseBlack(`    title           : x${separator}[Parsed_blackdetect_0 @ 0x1] black_start:0 black_end:99 black_duration:99`), []);
    assert.deepEqual(parseFreeze(`    title           : x${separator}[freezedetect @ 0x1] lavfi.freezedetect.freeze_start: 1`, 12), []);
    assert.equal(filterMissing(`    title           : x${separator}No such filter: 'blackdetect'`, 'blackdetect'), false);
    assert.equal(mentions(`    title           : x${separator}black_start:0`, 'black_start'), false);
    assert.equal(parseLoudness(`    title           : x${separator}${EBUR_LOG.slice(EBUR_LOG.indexOf('[Parsed_ebur128_0 @ 0x1] Summary:'))}`), null);
    assert.equal(parseLoudnorm(`    title           : x${separator}${LOUDNORM_LOG}`), null);
  }
  assert.equal(parseLoudness('    title           : Summary: I: -14.0 LUFS Peak: -2.0 dBFS'), null);
  assert.equal(parseLoudnorm('    title           : {"input_i" : "-14.0", "input_tp" : "-2.0"}'), null);
  const dir = tempDir();
  const tools = fakeTools(dir, { banner: "  Metadata:\n    title           : Unknown filter\n    comment         : No such filter: blackdetect" });
  if (!tools) return t.skip('stand-in tools are shell scripts');
  const file = join(dir, 'reel.mp4');
  writeFileSync(file, 'x');
  const report = JSON.parse(run('qc-media', [file, '--ffprobe', tools.ffprobe, '--ffmpeg', tools.ffmpeg, '--json']).stdout);
  assert.equal(report.measurements.black.length, 2, 'the analysis ran and was read');
  assert.equal(report.not_measured.length, 0);
});

test('when ffmpeg is there and none of its checks ran, the exit code is 1', (t) => {
  const dir = tempDir();
  const tools = fakeTools(dir, { broken: true });
  if (!tools) return t.skip('stand-in tools are shell scripts');
  const file = join(dir, 'reel.mp4');
  writeFileSync(file, 'x');
  const out = run('qc-media', [file, '--ffprobe', tools.ffprobe, '--ffmpeg', tools.ffmpeg]);
  assert.equal(out.code, 1);
  assert.match(out.stdout, /ERROR not-measured/);
  assert.match(out.stdout, /Not measured: black \(ffmpeg stopped with an error/);
});

// Real binaries, when the machine has them and they can synthesise a clip. CI has no ffmpeg
// and skips this: run it by hand with TAKESHEET_FFMPEG and TAKESHEET_FFPROBE after a new release.
function realTools() {
  const ffmpeg = process.env.TAKESHEET_FFMPEG || 'ffmpeg';
  const ffprobe = process.env.TAKESHEET_FFPROBE || 'ffprobe';
  const ok = (bin) => { const r = spawnSync(bin, ['-version'], { encoding: 'utf8' }); return !r.error && r.status === 0; };
  return ok(ffmpeg) && ok(ffprobe) ? { ffmpeg, ffprobe } : null;
}

test('real ffmpeg: four seconds of black with a tone are measured as black and as frozen', (t) => {
  const tools = realTools();
  if (!tools) return t.skip('no ffmpeg and ffprobe on this machine');
  const dir = tempDir();
  const file = join(dir, 'black.mp4');
  const made = spawnSync(tools.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=1080x1920:r=30:d=4', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', file], { encoding: 'utf8' });
  if (made.status !== 0) return t.skip('this ffmpeg build cannot synthesise the test clip');
  const out = run('qc-media', [file, '--ffprobe', tools.ffprobe, '--ffmpeg', tools.ffmpeg, '--preset', 'instagram-reels', '--json'], { env: { AV_LOG_FORCE_COLOR: '1' } });
  const report = JSON.parse(out.stdout);
  assert.deepEqual(report.not_measured.filter((s) => !/ has no \w+ filter$/.test(s.reason)), [], 'only a filter the build lacks may go unmeasured');
  assert.equal(report.facts.video.width, 1080);
  assert.equal(report.facts.video.height, 1920);
  assert.equal(report.facts.video.fps, 30);
  assert.ok(Math.abs(report.facts.duration_s - 4) < 0.2);
  if (report.measurements.black) assert.ok(rulesOf(report.findings).includes('error:black'));
  if (report.measurements.freeze) assert.ok(rulesOf(report.findings).includes('warn:frozen-tail'));
  if (report.measurements.loudness) assert.equal(typeof report.measurements.loudness.integrated_lufs, 'number');
});

// ---------- second review round ----------
test('with ffmpeg and no ffprobe, what ffmpeg measured is still judged and counted', (t) => {
  const dir = tempDir();
  const tools = fakeTools(dir);
  if (!tools) return t.skip('stand-in tools are shell scripts');
  const file = join(dir, 'reel.mp4');
  writeFileSync(file, 'x');
  const env = { PATH: dir, TAKESHEET_FFPROBE: '' };
  const report = JSON.parse(run('qc-media', [file, '--ffmpeg', tools.ffmpeg, '--lufs', '-20', '--json'], { env }).stdout);
  assert.equal(report.facts, null);
  assert.deepEqual(rulesOf(report.findings), ['warn:empty-first-frame', 'warn:black', 'warn:loudness']);
  assert.equal(report.warnings, 3);
  const text = run('qc-media', [file, '--ffmpeg', tools.ffmpeg, '--lufs', '-20'], { env });
  assert.match(text.stdout, /0 error\(s\), 3 warning\(s\)\./);
  assert.match(text.stdout, /Not measured: resolution, duration, frame rate, codecs \(ffprobe was not found\)/);
});

test('black, freeze and loudness are judged without the facts of the file', () => {
  const measured = { black: parseBlack(BLACK_LOG), freeze: parseFreeze(FREEZE_LOG, null), loudness: parseLoudness(EBUR_LOG) };
  assert.deepEqual(rulesOf(judgeAnalysis(measured, null)), ['warn:empty-first-frame', 'warn:black', 'warn:freeze', 'warn:freeze', 'warn:loudness', 'warn:true-peak']);
  assert.deepEqual(rulesOf(judgeAnalysis({ black: [{ start_s: 0, end_s: 12, duration_s: 12 }] }, 12)), ['error:black']);
});
