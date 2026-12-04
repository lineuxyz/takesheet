// Shared helpers for the script tests: run a script as a child process, in a throwaway folder,
// directly or through a symlinked copy of the scripts folder.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SCRIPTS = join(REPO, 'skills', 'takesheet', 'scripts');
export const SCRIPT_NAMES = ['presets', 'check-export', 'captions', 'check-sheet', 'cost', 'check-consent', 'shot-prompt', 'qc-media'];

export const tempDir = (label = 'takesheet-test-') => mkdtempSync(join(tmpdir(), label));

/** The folder of the file a run writes (--out or --log), when the arguments name one. */
function outputFolder(args) {
  const at = args.findIndex((arg) => arg === '--out' || arg === '--log');
  return at >= 0 && typeof args[at + 1] === 'string' && isAbsolute(args[at + 1]) ? dirname(args[at + 1]) : undefined;
}

/**
 * Run one script. Returns { code, stdout, stderr }. A script writes only inside its working
 * folder, so a run that writes starts in the folder of its output unless `cwd` says otherwise.
 */
export function run(script, args = [], { cwd = outputFolder(args), env, scriptsDir = SCRIPTS } = {}) {
  const result = spawnSync(process.execPath, [join(scriptsDir, `${script}.mjs`), ...args], { cwd, env: { ...process.env, ...env }, encoding: 'utf8' });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

/** A folder that reaches the scripts through a symbolic link, as `install.sh --link` does. */
export function linkedScripts() {
  const dir = tempDir('takesheet-link-');
  const link = join(dir, 'scripts');
  symlinkSync(SCRIPTS, link, 'dir');
  return link;
}

export function writeJson(dir, name, value) {
  const path = join(dir, name);
  writeFileSync(path, JSON.stringify(value, null, 2));
  return path;
}

/** A complete, valid take sheet used as the starting point of many tests. */
export function validSheet() {
  return {
    takesheet: 1,
    project: 'demo',
    brief: {
      goal: 'A 9 second reel for the launch of a ring.',
      language: 'en',
      commercial: true,
      modes: ['generate', 'voice', 'export'],
      targets: ['instagram-reels'],
      duration_s: 9,
      product: { name: 'Demo ring', reference_images: ['ref/ring-front.jpg'], must_not_change: ['oval stone', 'plain band'] },
      claims: [],
    },
    shots: [
      { id: 's01', kind: 'motion', duration_s: 3, purpose: 'title card', on_screen_text: [{ text: 'Demo ring', layer: 'edit' }] },
      {
        id: 's02', kind: 'generated', duration_s: 6, shows_product: true, realistic: true, purpose: 'hero macro',
        still: { path: 'stills/s02.png', origin: 'generated-from-reference', product_reference: 'ref/ring-front.jpg', approved: true, approved_by: 'user' },
        prompt: {
          product: 'A plain yellow-gold band holding one oval champagne stone in four claws',
          scene: 'The ring stands on a slab of dark slate',
          light: 'One narrow strip light from the upper left, a black card on the right',
          camera: 'Macro, 100 mm lens, the stone sharp and the far side of the band soft',
          motion: 'The ring turns a quarter turn to the right, slowly',
          locks: ['the oval shape of the stone', 'four claws', 'the plain band'],
        },
        takes: [
          { n: 1, approval: 'a1', provider: 'example-host', model: 'example-video-1', model_checked_at: '2026-12-04', job_id: 'job-1', status: 'done', cost: 3.4, product_check: 'changed', verdict: 'rejected', reject_reason: 'the stone came out round' },
          { n: 2, approval: 'a1', provider: 'example-host', model: 'example-video-1', model_checked_at: '2026-12-04', job_id: 'job-2', status: 'done', cost: 3.4, product_check: 'match', verdict: 'approved' },
        ],
        selected_take: 2,
      },
    ],
    voice: { mode: 'tts', engine: 'example-tts', license_commercial: true, hosted: false, script: 'voice/narration.json' },
    exports: [{ preset: 'instagram-reels', file: 'out/reel.mp4', width: 1080, height: 1920, fps: 30, duration_s: 9, container: 'mp4', ai_generated: true, ai_realistic: true, ai_label_planned: true }],
    spend: {
      currency: 'USD',
      approvals: [{ id: 'a1', approved_by: 'user', approved_at: '2026-12-04T10:00:00Z', provider: 'example-host', model: 'example-video-1', max_jobs: 1, max_retries: 1, estimate: 6.8, rates_checked_at: '2026-12-04', rates_source: 'provider price page' }],
      log: 'spend-log.jsonl',
    },
  };
}

export const clone = (value) => JSON.parse(JSON.stringify(value));
