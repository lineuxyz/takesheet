#!/usr/bin/env node
// Checks planned exports against a platform preset before anything is rendered or uploaded:
// shape, resolution, frame rate, duration, container, codecs, safe zone, captions, AI label.

import { EXIT, UsageError, countErrors, emitJson, formatFindings, isMainModule, parseArgs, readJsonFile, runCli } from './lib/cli.mjs';
import { checkExport, plansFrom } from './lib/export-check.mjs';

const NAME = 'check-export.mjs';
const HELP = `Usage: node check-export.mjs <plan.json> [--json] [--out <report.json>]

<plan.json> is one export plan, a list of plans, or a take sheet with an "exports" list.
A plan needs "preset", "width" and "height"; everything else is checked when present:
fps, duration_s, container, video_codec, audio_codec, audio_kbps, video_kbps, file_mb,
captions {burned_in, sidecar}, first_frame_empty, ai_generated, ai_realistic, ai_label_planned,
elements [{id, kind, x, y, w, h}] with kind text, caption, logo, price, cta, legal, product,
face or background. Coordinates are pixels from the top-left corner.

  --json          print the full report as JSON instead of text
  --out <file>    also write the JSON report to a .json file
  --help          this text

Exit codes: 0 no errors (warnings may be listed), 1 at least one error, 2 wrong usage.`;

export function main(argv) {
  const { flags, positionals } = parseArgs(argv, { booleans: ['json', 'help'], values: ['out'] });
  if (flags.help) { console.log(HELP); return EXIT.ok; }
  if (positionals.length !== 1) throw new UsageError('give exactly one plan file');
  const plans = plansFrom(readJsonFile(positionals[0]));
  if (!plans.length) throw new UsageError('the file has no export plan');
  const results = plans.map((plan, i) => checkExport(plan, plan?.file ?? `export ${i + 1}`));
  const findings = results.flatMap((r) => r.findings);
  const errors = countErrors(findings);
  const report = { exports: results, errors, warnings: findings.filter((f) => f.severity === 'warn').length };
  if (flags.out) emitJson(report, NAME, flags.out);
  if (flags.json) emitJson(report, NAME);
  else {
    for (const r of results) {
      const area = r.safe_area ? ` safe area x ${r.safe_area.area.x_min}-${r.safe_area.area.x_max}, y ${r.safe_area.area.y_min}-${r.safe_area.area.y_max}` : '';
      console.log(`${r.preset ?? 'unknown preset'}${r.canvas ? ` ${r.canvas.width}x${r.canvas.height}` : ''}:${area}${r.findings.length ? '' : ', ok'}`);
      for (const line of formatFindings(r.findings)) console.log(`  ${line.replace(/\n/g, '\n  ')}`);
    }
    console.log(`${errors} error(s), ${report.warnings} warning(s) in ${results.length} export(s).`);
  }
  return errors ? EXIT.findings : EXIT.ok;
}

if (isMainModule(import.meta.url)) runCli(main, NAME);
