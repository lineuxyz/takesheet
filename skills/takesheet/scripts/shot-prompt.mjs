#!/usr/bin/env node
// Assembles the still prompt and the motion prompt of every generated shot in a take sheet from
// the named parts stored there, and lints them. It writes text; it never calls a model.

import { EXIT, UsageError, countErrors, emitJson, formatFindings, isMainModule, parseArgs, readJsonFile, runCli } from './lib/cli.mjs';
import { buildSheetPrompts } from './lib/prompt.mjs';

const NAME = 'shot-prompt.mjs';
const HELP = `Usage: node shot-prompt.mjs <takesheet.json> [--shot <id>[,<id>...]] [--json] [--out <prompts.json>]

For each shot with "kind": "generated", joins the parts of its "prompt" object in a fixed order:
  still prompt   product, role, scene, light, camera, composition, style, then the locks
  motion prompt  motion, camera_move, audio, then the locks (when the shot animates a still)

and reports, with a "Fix:" line each:
  empty-praise   words like "premium" or "stunning" that no camera can record
  negation       "no ..." phrasing where the model has no negative prompt, read in the language
                 of the part (English, Portuguese or Spanish)
  memory         "same as before": every shot is generated alone
  text-in-edit   words in double, single or curly quotes or after "says"/"reads", a sign "reading
                 SALE", prices with a symbol, a currency code or a currency word, percentages,
                 offers ("buy 1 get 1", "2x1"), and label, logo, caption or price terms. A lock
                 may name a label or a logo, never its words. The product's name in a part is a
                 warning.
                 Not caught: a brand name the brief does not give, written without quotes, and
                 numbers written out in words
  one-light      more than two light sources in one shot
  motion-only    a motion part that describes more than motion
  missing-part   a product shot without "product" or "locks", an animated still without "motion"
  claim          a claim the brief does not list

  --shot <ids>    only these shots
  --json          print JSON instead of text
  --out <file>    also write the JSON to a .json file
  --help          this text

A part holds at most 1500 characters, a shot at most 40 locks and "brief.product.name" at most
120 characters.

Exit codes: 0 no errors (warnings may be listed), 1 at least one error, 2 wrong usage.`;

export function main(argv) {
  const { flags, positionals } = parseArgs(argv, { booleans: ['json', 'help'], values: ['shot', 'out'] });
  if (flags.help) { console.log(HELP); return EXIT.ok; }
  if (positionals.length !== 1) throw new UsageError('give exactly one take sheet');
  const only = flags.shot ? flags.shot.split(',').map((s) => s.trim()).filter(Boolean) : null;
  const shots = buildSheetPrompts(readJsonFile(positionals[0]), only);
  if (!shots.length) throw new UsageError(only ? `no generated shot matches ${only.join(', ')}` : 'the take sheet has no shot with "kind": "generated"');
  const findings = shots.flatMap((s) => s.findings);
  const errors = countErrors(findings);
  const report = { errors, warnings: findings.length - errors, shots };
  if (flags.out) emitJson(report, NAME, flags.out);
  if (flags.json) emitJson(report, NAME);
  else {
    for (const shot of shots) {
      console.log(`## ${shot.id}`);
      if (shot.still_prompt) console.log(`still:  ${shot.still_prompt}`);
      if (shot.motion_prompt) console.log(`motion: ${shot.motion_prompt}`);
      for (const line of formatFindings(shot.findings)) console.log(line);
      console.log('');
    }
    console.log(`${shots.length} shot(s), ${errors} error(s), ${report.warnings} warning(s).`);
  }
  return errors ? EXIT.findings : EXIT.ok;
}

if (isMainModule(import.meta.url)) runCli(main, NAME);
