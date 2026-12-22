#!/usr/bin/env node
// Measures a rendered video: resolution, duration, frame rate, codecs, black stretches, frozen
// stretches and loudness. It uses ffprobe and ffmpeg only if they are already on this machine,
// installs nothing, and says plainly what it could not measure. It only reads the media file.

import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { EXIT, UsageError, countErrors, emitJson, finding, formatFindings, isMainModule, parseArgs, runCli } from './lib/cli.mjs';
import { checkExport } from './lib/export-check.mjs';
import { findPreset, presetIds } from './lib/presets.mjs';
import { THRESHOLDS, filterMissing, judgeAnalysis, judgeMeasurements, mentions, parseBlack, parseFreeze, parseLoudness, parseLoudnorm, planFromFacts, readProbe } from './lib/qc.mjs';

const NAME = 'qc-media.mjs';
const TOOL_TIMEOUT_MS = 180_000;
const MAX_TOOL_OUTPUT = 20_000_000;
// A media file can point at other inputs (a playlist, a concat list). Only local files are opened:
// no http, no tcp, no pipe.
const LOCAL_FILES_ONLY = ['-protocol_whitelist', 'file'];
const HELP = `Usage: node qc-media.mjs <video-file> [--preset <id>] [--expect-duration <seconds>]
                         [--expect-audio] [--lufs <target>] [--ffprobe <path>] [--ffmpeg <path>]
                         [--json] [--out <report.json>]

Measures the file and reports what looks wrong. Needs ffprobe (facts) and ffmpeg (black, freeze,
loudness). They are looked up in this order: --ffprobe / --ffmpeg, then TAKESHEET_FFPROBE /
TAKESHEET_FFMPEG, then the PATH. Nothing is downloaded or installed. With neither tool the script
measures nothing, says so and exits with code 3. With only one, it reports which checks ran
and judges what that tool measured.

  --preset <id>       also check the measured facts against a platform preset
  --expect-duration   fail when the length differs by more than ${THRESHOLDS.durationToleranceSeconds} s
  --expect-audio      fail when the file has no audio stream
  --lufs <target>     loudness target (default ${THRESHOLDS.targetLufs} LUFS, a takesheet default)
  --json              print the report as JSON
  --out <file>        also write the JSON report to a .json file
  --help              this text

Reported with a takesheet default threshold: black for ${THRESHOLDS.blackMinSeconds} s or more, no motion for
${THRESHOLDS.freezeMinSeconds} s or more, loudness more than ${THRESHOLDS.lufsTolerance} LU from the target, true peak above ${THRESHOLDS.maxTruePeakDb} dB.

Both tools are started with "-protocol_whitelist file": they open local files only, so a
playlist or a concat list inside the media cannot make them fetch a URL.

Exit codes: 0 measured, no errors (warnings may be listed), 1 at least one error, or ffmpeg was
found and none of its checks ran, 2 wrong usage, 3 no ffprobe and no ffmpeg found: nothing was
measured.`;

// A colour code before the log tag would hide it from the parsers.
const TOOL_ENV = { ...process.env, AV_LOG_FORCE_NOCOLOR: '1' };

/** Run a tool with an argument list (no shell). Returns null when the program cannot be started. */
function run(program, args) {
  const result = spawnSync(program, args, { env: TOOL_ENV, encoding: 'utf8', timeout: TOOL_TIMEOUT_MS, maxBuffer: MAX_TOOL_OUTPUT, stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.error) return null;
  return { code: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

function locate(flagValue, envName, program) {
  const candidates = [[flagValue, 'option'], [process.env[envName], envName], [program, 'PATH']].filter(([value]) => value);
  for (const [candidate, from] of candidates) {
    const probe = run(candidate, ['-version']);
    if (probe && probe.code === 0) return { path: candidate, from };
    if (from === 'option') throw new UsageError(`${candidate} could not be run as ${program}`);
  }
  return null;
}

function probeFacts(ffprobe, file) {
  const result = run(ffprobe.path, ['-v', 'error', ...LOCAL_FILES_ONLY, '-print_format', 'json', '-show_format', '-show_streams', '-i', file]);
  if (!result || result.code !== 0) throw new UsageError(`ffprobe could not read ${file}: ${(result?.stderr ?? '').trim().split('\n')[0] || 'no output'}`);
  try { return readProbe(JSON.parse(result.stdout), extname(file).slice(1)); } catch { throw new UsageError(`ffprobe returned output that is not JSON for ${file}`); }
}

/** Run one ffmpeg analysis filter. Returns { ran, stderr, reason }. */
function analyse(ffmpeg, file, filterFlag, filter, streamOff) {
  const result = run(ffmpeg.path, ['-hide_banner', '-nostats', ...LOCAL_FILES_ONLY, '-i', file, filterFlag, filter, streamOff, '-f', 'null', '-']);
  const name = filter.split('=')[0];
  if (!result) return { ran: false, reason: 'ffmpeg could not be started' };
  if (filterMissing(result.stderr, name)) return { ran: false, reason: `this ffmpeg build has no ${name} filter` };
  if (result.code !== 0) return { ran: false, reason: `ffmpeg stopped with an error: ${result.stderr.trim().split('\n').pop()?.slice(0, 160) ?? 'unknown'}` };
  return { ran: true, stderr: result.stderr };
}

/** Black or frozen stretches: { stretches }, or { reason } when they could not be measured. */
function findStretches(ffmpeg, file, filter, key, parse) {
  const result = analyse(ffmpeg, file, '-vf', filter, '-an');
  if (!result.ran) return { reason: result.reason };
  const stretches = parse(result.stderr);
  if (!stretches.length && mentions(result.stderr, key)) return { reason: `ffmpeg printed ${key} in a form this script does not read` };
  return { stretches };
}

function measure(ffmpeg, file, facts) {
  const measured = {};
  const skipped = [];
  if (!ffmpeg) { skipped.push({ check: 'black, freeze, loudness', reason: 'ffmpeg was not found' }); return { measured, skipped }; }
  const black = findStretches(ffmpeg, file, `blackdetect=d=${THRESHOLDS.blackMinSeconds}:pix_th=0.10`, 'black_start', parseBlack);
  if (black.stretches) measured.black = black.stretches; else skipped.push({ check: 'black', reason: black.reason });
  const freeze = findStretches(ffmpeg, file, `freezedetect=n=0.003:d=${THRESHOLDS.freezeMinSeconds}`, 'freeze_start', (log) => parseFreeze(log, facts?.duration_s ?? null));
  if (freeze.stretches) measured.freeze = freeze.stretches; else skipped.push({ check: 'freeze', reason: freeze.reason });
  if (facts && !facts.audio) skipped.push({ check: 'loudness', reason: 'the file has no audio stream' });
  else {
    // ebur128 first; smaller builds only carry loudnorm, which reports the same two figures.
    let loud = analyse(ffmpeg, file, '-af', 'ebur128=peak=true', '-vn');
    let parse = parseLoudness;
    if (!loud.ran && /no ebur128 filter/.test(loud.reason)) { loud = analyse(ffmpeg, file, '-af', 'loudnorm=print_format=json', '-vn'); parse = parseLoudnorm; }
    const loudness = loud.ran ? parse(loud.stderr) : null;
    if (loudness) measured.loudness = loudness;
    else skipped.push({ check: 'loudness', reason: loud.ran ? 'ffmpeg printed no loudness summary' : loud.reason });
  }
  return { measured, skipped };
}

function printText(report) {
  if (!report.measured_anything) { console.log(report.message); return; }
  const f = report.facts;
  if (f?.video) console.log(`${report.file}: ${f.video.width}x${f.video.height}, ${f.video.fps ?? '?'} fps, ${f.duration_s ?? '?'} s, ${f.container ?? '?'} / ${f.video.codec ?? '?'} / ${f.audio?.codec ?? 'no audio'}, ${f.file_mb ?? '?'} MB`);
  console.log(`Tools: ffprobe ${report.tools.ffprobe ?? 'not found'}, ffmpeg ${report.tools.ffmpeg ?? 'not found'}.`);
  const m = report.measurements;
  if (m.black) console.log(`Black stretches of ${THRESHOLDS.blackMinSeconds} s or more: ${m.black.length}`);
  if (m.freeze) console.log(`Frozen stretches of ${THRESHOLDS.freezeMinSeconds} s or more: ${m.freeze.length}`);
  if (m.loudness) console.log(`Loudness: ${m.loudness.silent ? 'silent' : `${m.loudness.integrated_lufs} LUFS integrated, true peak ${m.loudness.true_peak_db ?? '?'} dB`}`);
  for (const s of report.not_measured) console.log(`Not measured: ${s.check} (${s.reason}).`);
  for (const line of formatFindings(report.findings)) console.log(line);
  console.log(`${report.errors} error(s), ${report.warnings} warning(s).`);
}

export function main(argv) {
  const { flags, positionals } = parseArgs(argv, { booleans: ['expect-audio', 'json', 'help'], values: ['preset', 'expect-duration', 'lufs', 'ffprobe', 'ffmpeg', 'out'] });
  if (flags.help) { console.log(HELP); return EXIT.ok; }
  if (positionals.length !== 1) throw new UsageError('give exactly one video file');
  if (flags.preset && !findPreset(flags.preset)) throw new UsageError(`unknown preset "${flags.preset}". Known presets: ${presetIds().join(', ')}`);
  const expect = { audio: flags['expect-audio'] === true };
  for (const [flag, key] of [['expect-duration', 'duration_s'], ['lufs', 'lufs']]) {
    if (flags[flag] === undefined) continue;
    const n = Number(flags[flag]);
    if (flags[flag].trim() === '' || !Number.isFinite(n)) throw new UsageError(`--${flag} must be a number`);
    expect[key] = n;
  }
  const file = resolve(positionals[0]);
  let stat;
  try { stat = statSync(file); } catch (error) { throw new UsageError(`cannot read ${positionals[0]}: ${error.code ?? error.message}`); }
  if (!stat.isFile()) throw new UsageError(`${positionals[0]} is not a file`);

  const ffprobe = locate(flags.ffprobe, 'TAKESHEET_FFPROBE', 'ffprobe');
  const ffmpeg = locate(flags.ffmpeg, 'TAKESHEET_FFMPEG', 'ffmpeg');
  const tools = { ffprobe: ffprobe ? `found (${ffprobe.from})` : null, ffmpeg: ffmpeg ? `found (${ffmpeg.from})` : null };
  if (!ffprobe && !ffmpeg) {
    const report = { file: positionals[0], measured_anything: false, tools, message: 'Nothing was measured: no ffprobe and no ffmpeg on this machine. Install ffmpeg yourself if you want this check, or point --ffprobe and --ffmpeg at existing binaries. The video was not inspected.' };
    if (flags.out) emitJson(report, NAME, flags.out);
    if (flags.json) emitJson(report, NAME); else printText(report);
    return EXIT.toolMissing;
  }
  const facts = ffprobe ? probeFacts(ffprobe, file) : null;
  const { measured, skipped } = measure(ffmpeg, file, facts);
  if (!ffprobe) skipped.unshift({ check: 'resolution, duration, frame rate, codecs', reason: 'ffprobe was not found' });
  // Without ffprobe there are no facts, and what ffmpeg measured is still judged and counted.
  const findings = facts ? judgeMeasurements(facts, measured, expect) : judgeAnalysis(measured, null, expect);
  if (ffmpeg && !Object.keys(measured).length) findings.push(finding('error', 'not-measured', 'ffmpeg was found and none of its checks ran: black, freeze and loudness were not measured', 'Read the "Not measured" lines. Fix the cause, or check the video by eye and by ear.'));
  if (facts?.video && flags.preset) findings.push(...checkExport(planFromFacts(facts, flags.preset, positionals[0])).findings);
  const errors = countErrors(findings);
  const report = { file: positionals[0], measured_anything: true, tools, facts, measurements: measured, not_measured: skipped, errors, warnings: findings.filter((f) => f.severity === 'warn').length, findings };
  if (flags.out) emitJson(report, NAME, flags.out);
  if (flags.json) emitJson(report, NAME); else printText(report);
  return errors ? EXIT.findings : EXIT.ok;
}

if (isMainModule(import.meta.url)) runCli(main, NAME);
