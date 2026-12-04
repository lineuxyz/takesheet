#!/usr/bin/env node
// Checks a consent record before a voice is cloned, or before footage of a person is dubbed or
// lip-synced. It reads the record and the evidence file the record names, and compares that file
// with the hash in the record. It never sends anything anywhere.

import { EXIT, UsageError, countErrors, emitJson, formatFindings, isIsoDate, isMainModule, parseArgs, runCli, todayIso } from './lib/cli.mjs';
import { checkConsentFile } from './lib/consent-file.mjs';

const NAME = 'check-consent.mjs';
const HELP = `Usage: node check-consent.mjs <consent.json> [--on YYYY-MM-DD] [--commercial]
                              [--language <code>] [--lip-sync] [--json]

Checks a consent record for cloning a voice, or for dubbing or lip-syncing footage of a person:
  the speaker is named, an adult and not a public figure, consent came from the speaker in person,
  the scope covers synthetic speech, the planned use (--commercial) and the language,
  the dates exist and cover --on (default: today), the record was not revoked,
  the record was written by a person and not by the assistant,
  the evidence file named in the record sits in the record's folder and matches "evidence.sha256".

  --language <code>  the language of the piece; "pt" and "pt-BR" count as the same language
  --lip-sync         also require "scope.lip_sync": true (dubbing or lip-sync of footage)
  --json             print the report as JSON
  --help             this text

The script confirms the record is complete and the evidence file is the one that was hashed. It
cannot tell whose voice or face is in a recording, and it cannot read the evidence.

Exit codes: 0 the record is acceptable (warnings may be listed), 1 it is not: do not clone, dub
or lip-sync, 2 wrong usage.`;

export function main(argv) {
  const { flags, positionals } = parseArgs(argv, { booleans: ['commercial', 'lip-sync', 'json', 'help'], values: ['on', 'language'] });
  if (flags.help) { console.log(HELP); return EXIT.ok; }
  if (positionals.length !== 1) throw new UsageError('give exactly one consent record');
  const on = flags.on ?? todayIso();
  if (!isIsoDate(on)) throw new UsageError('--on must be a date that exists, like 2026-12-04');
  const options = { on, commercial: flags.commercial === true, language: flags.language ?? null, lipSync: flags['lip-sync'] === true };
  const findings = checkConsentFile(positionals[0], options);
  const errors = countErrors(findings);
  const report = { acceptable: errors === 0, checked_on: on, commercial: options.commercial, lip_sync: options.lipSync, errors, warnings: findings.length - errors, findings };
  if (flags.json) emitJson(report, NAME);
  else {
    for (const line of formatFindings(findings)) console.log(line);
    console.log(errors
      ? `Not acceptable: ${errors} error(s). Do not clone, dub or lip-sync with this record.`
      : `Record is complete for use on ${on}${options.commercial ? ', commercial' : ''}${options.lipSync ? ', lip-sync' : ''}. The script cannot verify whose voice or face is in the media.`);
  }
  return errors ? EXIT.findings : EXIT.ok;
}

if (isMainModule(import.meta.url)) runCli(main, NAME);
