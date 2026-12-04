#!/usr/bin/env node
// Writes the export plans for the three canvases from the same layout the composition renders.
// check-export.mjs then reads the result, so the boxes it checks are the boxes on screen.
//
//   node scripts/export-plans.mjs                 print the plans as JSON
//   node scripts/export-plans.mjs <file.json>     write them to a file

import { writeFileSync } from 'node:fs';
import { CANVASES, DURATION_S, FPS } from '../src/layout.mjs';

const ELEMENT_KINDS = { wordmark: 'logo', ring: 'product', title: 'text', captions: 'caption' };

// The picture is drawn by code from an invented product: no model made it. The narration is a
// synthetic voice that could pass for a person, and references/export.md asks for that to be
// declared when posting. So every plan is flagged, and the label is on the posting checklist.
const FACTS = {
  fps: FPS,
  duration_s: DURATION_S,
  container: 'mp4',
  video_codec: 'h264',
  audio_codec: 'aac',
  audio_kbps: 192,
  captions: { burned_in: true, sidecar: 'captions/vesper.en.srt' },
  first_frame_empty: false,
  ai_generated: true,
  ai_realistic: true,
  ai_label_planned: true,
};

const elementsOf = (layout) => Object.entries(ELEMENT_KINDS).map(([id, kind]) => ({ id, kind, ...layout[id] }));

// One plan per canvas. The vertical one also stands for its Portuguese and Spanish files, which
// differ only in language.
const plans = Object.values(CANVASES).map((layout) => ({
  id: layout.id,
  file: `media/vesper-${layout.id.replace('Reel-', '')}.en.mp4`,
  preset: layout.preset,
  width: layout.width,
  height: layout.height,
  ...FACTS,
  elements: elementsOf(layout),
}));

const text = `${JSON.stringify(plans, null, 2)}\n`;
const target = process.argv[2];
if (target) writeFileSync(target, text, { flag: 'w' });
else process.stdout.write(text);
