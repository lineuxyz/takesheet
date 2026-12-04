#!/usr/bin/env node
// Writes SRT, WebVTT or JSON captions from a narration script with timings, and reports pace and
// timing problems. The script is the source: no speech recognition is involved.

import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { EXIT, UsageError, countErrors, emitJson, formatFindings, isMainModule, jsonOutputRule, parseArgs, readJsonFile, runCli, writeOutput } from './lib/cli.mjs';
import { DEFAULTS, buildCues, isOwnVtt, lintScript, scriptShapeErrors, toSrt, toVtt } from './lib/captions.mjs';

const NAME = 'captions.mjs';
const FORMATS = ['srt', 'vtt', 'json'];
const HELP = `Usage: node captions.mjs <narration.json> [--format srt|vtt|json] [--out <file>]
                         [--max-words <n>] [--max-chars <n>] [--wps <n>] [--check]

<narration.json>: { "language": "en", "segments": [ { "id": "n1", "start_s": 0.6, "end_s": 3.1, "text": "..." } ] }

  --format      srt (default), vtt or json; taken from the --out extension when omitted
  --out <file>  write to a .srt, .vtt or .json file; without it the captions go to standard output
  --max-words   split each segment into groups of at most n words (short groups for fast reels)
  --max-chars   characters per caption line (default ${DEFAULTS.maxChars})
  --wps         narration budget in spoken words per second (default ${DEFAULTS.wordsPerSecond});
                numbers and acronyms count double
  --check       report pace and timing findings only, write nothing
  --help        this text

The output must land in the folder the script is run from, or below it; links on the way are
resolved first. An existing .srt is never replaced, because SRT has no place for a marker that
would prove the file is this script's own: remove it yourself or pick another name. A .vtt this
script wrote is replaced while its note still matches its cues (an edited file is left alone); a
.json report this script wrote is replaced.

A segment is split at the end of a clause when one is near, and never inside a number or a price.
A word longer than the line is cut to the line length.

Exit codes: 0 written (warnings may be listed on standard error), 1 the script has errors,
2 wrong usage.`;

function positiveNumber(value, name, { integer = false } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || (integer && !Number.isInteger(n))) throw new UsageError(`${name} must be a positive ${integer ? 'whole ' : ''}number`);
  return n;
}

const OUTPUT_RULES = {
  srt: { extensions: ['.srt'], kind: 'replaceable (an .srt is never overwritten)', isOwnOutput: () => false },
  vtt: { extensions: ['.vtt'], kind: 'a WebVTT file written by captions.mjs', isOwnOutput: (bytes) => isOwnVtt(bytes.toString('utf8')) },
  json: jsonOutputRule(NAME),
};

function sameContent(path, text) {
  try { return readFileSync(path, 'utf8') === text; } catch { return false; }
}

export function main(argv) {
  const { flags, positionals } = parseArgs(argv, { booleans: ['check', 'help'], values: ['format', 'out', 'max-words', 'max-chars', 'wps'] });
  if (flags.help) { console.log(HELP); return EXIT.ok; }
  if (positionals.length !== 1) throw new UsageError('give exactly one narration script');
  const fromExtension = flags.out ? extname(flags.out).slice(1).toLowerCase() : null;
  const format = flags.format ?? (FORMATS.includes(fromExtension) ? fromExtension : 'srt');
  if (!FORMATS.includes(format)) throw new UsageError(`--format must be one of ${FORMATS.join(', ')}`);
  const maxWords = flags['max-words'] === undefined ? 0 : positiveNumber(flags['max-words'], '--max-words', { integer: true });
  const maxChars = flags['max-chars'] === undefined ? DEFAULTS.maxChars : positiveNumber(flags['max-chars'], '--max-chars', { integer: true });
  const wordsPerSecond = flags.wps === undefined ? DEFAULTS.wordsPerSecond : positiveNumber(flags.wps, '--wps');

  const script = readJsonFile(positionals[0]);
  const shape = scriptShapeErrors(script);
  if (shape.length) { for (const line of formatFindings(shape)) console.error(line); return EXIT.findings; }
  const { cues, findings: cueFindings } = buildCues(script, { maxWords, maxChars });
  const findings = [...lintScript(script, { wordsPerSecond }), ...cueFindings];
  for (const line of formatFindings(findings)) console.error(line);
  if (countErrors(findings)) return EXIT.findings;
  if (flags.check) { console.log(`${cues.length} cue(s), ${findings.length} warning(s). Nothing written (--check).`); return EXIT.ok; }

  if (format === 'json') { emitJson({ language: script.language ?? null, max_words: maxWords || null, cues }, NAME, flags.out); return EXIT.ok; }
  const text = format === 'srt' ? toSrt(cues) : toVtt(cues, script.language);
  if (!flags.out) { process.stdout.write(text); return EXIT.ok; }
  if (format === 'srt' && sameContent(flags.out, text)) { console.log(`${flags.out} is already up to date.`); return EXIT.ok; }
  writeOutput(flags.out, text, OUTPUT_RULES[format]);
  console.log(`${flags.out}: ${cues.length} cue(s).`);
  return EXIT.ok;
}

if (isMainModule(import.meta.url)) runCli(main, NAME);
