#!/usr/bin/env node
// Validates a take sheet (takesheet.json): shape, plus the rules about spend approvals, the still
// that comes before the video, product photos, on-screen text, voice consent and AI labels.

import { EXIT, UsageError, countErrors, emitJson, formatFindings, isMainModule, parseArgs, readJsonFile, runCli, todayIso } from './lib/cli.mjs';
import { sheetConsentFindings } from './lib/consent-file.mjs';
import { validateSheet } from './lib/sheet.mjs';

const NAME = 'check-sheet.mjs';
const HELP = `Usage: node check-sheet.mjs <takesheet.json> [--json] [--out <report.json>]

Checks the take sheet and lists every problem with a "Fix:" line. Rules, by id:
  schema               fields and types
  spend-approval       a submitted take or hosted speech with no recorded approval
  over-approval        more takes or more cost than was approved
  model-checked        a model id with no date it was read from the provider's list
  noncommercial-model  a non-commercial model in a commercial piece
  still-first          a video take before an approved still
  product-reference    a product shot whose still names no real product photo
  text-in-edit         on-screen text left to a generation model
  product-changed      an approved take that changed the product, or was never compared
  unknown-status       a new take after one that ended in an unknown state, unchecked
  selected-take        the cut points to a take that is missing or not approved
  voice-consent        a cloned voice, a dub or a lip-sync with no consent record in the sheet's
                       folder; the record itself is checked as check-consent.mjs checks it
  ai-label             generated shots in an export that is not marked as AI-generated
  duration             shot durations do not add up to the brief

  --json          print the full report as JSON instead of text
  --out <file>    also write the JSON report to a .json file
  --help          this text

Exit codes: 0 no errors (warnings may be listed), 1 at least one error, 2 wrong usage.`;

export function main(argv) {
  const { flags, positionals } = parseArgs(argv, { booleans: ['json', 'help'], values: ['out'] });
  if (flags.help) { console.log(HELP); return EXIT.ok; }
  if (positionals.length !== 1) throw new UsageError('give exactly one take sheet');
  const sheet = readJsonFile(positionals[0]);
  const { findings: sheetFindings, totals } = validateSheet(sheet);
  const findings = [...sheetFindings, ...sheetConsentFindings(sheet, positionals[0], todayIso())];
  const errors = countErrors(findings);
  const report = { errors, warnings: findings.length - errors, totals, findings };
  if (flags.out) emitJson(report, NAME, flags.out);
  if (flags.json) emitJson(report, NAME);
  else {
    for (const line of formatFindings(findings)) console.log(line);
    const summary = totals ? `${totals.shots} shot(s), ${totals.seconds} s, ${totals.approvals} approval(s), recorded cost ${totals.recorded_cost}. ` : '';
    console.log(`${summary}${errors} error(s), ${report.warnings} warning(s).`);
  }
  return errors ? EXIT.findings : EXIT.ok;
}

if (isMainModule(import.meta.url)) runCli(main, NAME);
