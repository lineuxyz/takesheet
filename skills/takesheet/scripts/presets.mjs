#!/usr/bin/env node
// Prints the platform presets takesheet knows: shapes, limits, safe zone, caption and AI-label
// notes, each with the page it was read on and the date. No network.

import { EXIT, UsageError, emitJson, isMainModule, parseArgs, runCli } from './lib/cli.mjs';
import { CHECKED, PRESETS, describePreset, findPreset, presetIds } from './lib/presets.mjs';

const NAME = 'presets.mjs';
const HELP = `Usage: node presets.mjs [--list] [--preset <id>] [--width <px> --height <px>] [--out <file.json>]

Prints platform presets as JSON. Figures were read on ${CHECKED} and they age: check the
"sources" block before relying on one.

  --list            one line per preset (default when no option is given)
  --preset <id>     full preset: limits, safe zone in pixels, caption and AI-label notes, sources
  --width, --height canvas for the safe zone (default: the preset's first recommended size)
  --out <file>      write the JSON to a .json file instead of printing it
  --help            this text

Exit codes: 0 ok, 2 wrong usage.`;

function canvasFrom(flags) {
  if (flags.width === undefined && flags.height === undefined) return null;
  const width = Number(flags.width);
  const height = Number(flags.height);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) throw new UsageError('--width and --height must both be positive whole numbers');
  return { width, height };
}

export function main(argv) {
  const { flags, positionals } = parseArgs(argv, { booleans: ['list', 'help'], values: ['preset', 'width', 'height', 'out'] });
  if (flags.help) { console.log(HELP); return EXIT.ok; }
  if (positionals.length) throw new UsageError(`unexpected argument ${positionals[0]}`);
  if (!flags.preset) {
    const list = PRESETS.map((p) => ({ id: p.id, network: p.network, placement: p.placement, recommended: p.recommended.map((r) => `${r.width}x${r.height}@${r.fps}`) }));
    emitJson({ checked: CHECKED, note: 'Figures age. Read the sources of a preset before relying on it.', presets: list }, NAME, flags.out);
    return EXIT.ok;
  }
  const preset = findPreset(flags.preset);
  if (!preset) throw new UsageError(`unknown preset "${flags.preset}". Known presets: ${presetIds().join(', ')}`);
  emitJson({ checked: CHECKED, preset: describePreset(preset, canvasFrom(flags)) }, NAME, flags.out);
  return EXIT.ok;
}

if (isMainModule(import.meta.url)) runCli(main, NAME);
