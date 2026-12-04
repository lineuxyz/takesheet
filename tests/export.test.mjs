// Platform presets and the export check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, SOURCES, findPreset, nominalFps, safeAreaFor } from '../skills/takesheet/scripts/lib/presets.mjs';
import { checkExport, plansFrom } from '../skills/takesheet/scripts/lib/export-check.mjs';
import { run, tempDir, writeJson } from './support/helpers.mjs';

const rules = (result, severity) => result.findings.filter((f) => !severity || f.severity === severity).map((f) => f.rule);
const reel = (extra = {}) => ({ preset: 'instagram-reels', width: 1080, height: 1920, fps: 30, duration_s: 12, container: 'mp4', ...extra });

test('every figure in a preset names a known source with a URL or the pack default', () => {
  for (const preset of PRESETS) {
    const ids = JSON.stringify(preset).match(/"source":"([^"]+)"/g) ?? [];
    assert.ok(ids.length > 0, `${preset.id} has sources`);
    for (const raw of ids) {
      const id = raw.slice(10, -1);
      assert.ok(SOURCES[id], `${preset.id}: unknown source ${id}`);
      assert.match(SOURCES[id].checked, /^\d{4}-\d{2}-\d{2}$/);
      if (id !== 'pack-default') assert.match(SOURCES[id].url, /^https:\/\//);
    }
    assert.ok(preset.ai_label.reminder.length > 20, `${preset.id} has an AI-label reminder`);
  }
});

test('the Meta Reels safe zone on 1080x1920 is x 65-1015, y 269-1248', () => {
  const safe = safeAreaFor(findPreset('instagram-reels'), 1080, 1920);
  assert.deepEqual(safe.area, { x_min: 65, x_max: 1015, y_min: 269, y_max: 1248 });
  assert.deepEqual(safe.margins, { top: 269, bottom: 672, left: 65, right: 65 });
  assert.equal(safe.source, 'meta-ads-ig-reels');
});

test('a network with no published safe zone gets the pack default, labelled as such', () => {
  const square = safeAreaFor(findPreset('linkedin-video'), 1080, 1080);
  assert.equal(square.source, 'pack-default');
  assert.deepEqual(square.area, { x_min: 54, x_max: 1026, y_min: 54, y_max: 1026 });
  assert.equal(safeAreaFor(findPreset('tiktok-ad'), 1080, 1920).source, 'pack-default');
});

test('a clean reel plan passes', () => {
  const result = checkExport(reel({ elements: [{ id: 'title', kind: 'text', x: 96, y: 400, w: 880, h: 300 }] }));
  assert.deepEqual(rules(result, 'error'), []);
});

test('text below the safe area of a reel is an error with a fix in pixels', () => {
  const result = checkExport(reel({ elements: [{ id: 'price', kind: 'price', x: 96, y: 1500, w: 400, h: 100 }] }));
  const hit = result.findings.find((f) => f.rule === 'outside-safe-zone');
  assert.equal(hit.severity, 'error');
  assert.match(hit.message, /bottom by 352 px/);
  assert.match(hit.fix, /y 269 to 1248/);
  assert.match(hit.source, /facebook\.com\/business\/ads-guide/);
});

test('a product that bleeds out of the safe area is a warning, a background is ignored', () => {
  const result = checkExport(reel({ elements: [{ id: 'ring', kind: 'product', x: 0, y: 900, w: 1080, h: 700 }, { id: 'bg', kind: 'background', x: 0, y: 0, w: 1080, h: 1920 }] }));
  assert.deepEqual(rules(result), ['outside-safe-zone']);
  assert.equal(result.findings[0].severity, 'warn');
});

test('instagram reels: wrong shape, low frame rate and small canvas are errors', () => {
  assert.ok(rules(checkExport(reel({ width: 2560, height: 1080 })), 'error').includes('aspect'));
  assert.ok(rules(checkExport(reel({ fps: 24 })), 'error').includes('fps'));
  assert.ok(rules(checkExport(reel({ width: 540, height: 960 })), 'error').includes('resolution'));
});

test('linkedin organic refuses MOV and accepts MP4', () => {
  const mov = checkExport({ preset: 'linkedin-video', width: 1920, height: 1080, fps: 30, duration_s: 12, container: 'mov' });
  const hit = mov.findings.find((f) => f.rule === 'container');
  assert.equal(hit.severity, 'error');
  assert.match(hit.fix, /MP4/);
  assert.deepEqual(rules(checkExport({ preset: 'linkedin-video', width: 1920, height: 1080, fps: 30, duration_s: 12, container: 'mp4' }), 'error'), []);
});

test('linkedin organic: duration and bitrate limits', () => {
  const base = { preset: 'linkedin-video', width: 1080, height: 1080, fps: 30, container: 'mp4' };
  assert.ok(rules(checkExport({ ...base, duration_s: 2 }), 'error').includes('duration'));
  assert.ok(rules(checkExport({ ...base, duration_s: 601 }), 'error').includes('duration'));
  assert.ok(rules(checkExport({ ...base, duration_s: 12, video_kbps: 100 }), 'error').includes('bitrate'));
});

test('linkedin ad: exactly 30 fps is a warning because the page says "less than 30"', () => {
  const at30 = checkExport({ preset: 'linkedin-video-ad', width: 1080, height: 1350, fps: 30, duration_s: 20, container: 'mp4' });
  const hit = at30.findings.find((f) => f.rule === 'fps');
  assert.equal(hit.severity, 'warn');
  assert.match(hit.message, /not confirmed/);
  assert.ok(rules(checkExport({ preset: 'linkedin-video-ad', width: 1080, height: 1350, fps: 60, duration_s: 20, container: 'mp4' }), 'error').includes('fps'));
  assert.deepEqual(rules(checkExport({ preset: 'linkedin-video-ad', width: 1080, height: 1350, fps: 25, duration_s: 20, container: 'mp4' })), []);
});

test('linkedin ad: shape list and per-shape maximum size', () => {
  assert.ok(rules(checkExport({ preset: 'linkedin-video-ad', width: 1000, height: 1700 }), 'error').includes('aspect'));
  assert.ok(rules(checkExport({ preset: 'linkedin-video-ad', width: 2160, height: 2700 }), 'error').includes('resolution'));
});

test('tiktok ad: minimum size per shape, file size and bitrate', () => {
  assert.ok(rules(checkExport({ preset: 'tiktok-ad', width: 360, height: 640 }), 'error').includes('resolution'));
  assert.ok(rules(checkExport({ preset: 'tiktok-ad', width: 1080, height: 1920, file_mb: 600 }), 'error').includes('file-size'));
  assert.ok(rules(checkExport({ preset: 'tiktok-ad', width: 1080, height: 1920, video_kbps: 300 }), 'error').includes('bitrate'));
});

test('youtube shorts: over three minutes and a landscape canvas are errors', () => {
  assert.ok(rules(checkExport({ preset: 'youtube-shorts', width: 1080, height: 1920, duration_s: 181 }), 'error').includes('duration'));
  assert.ok(rules(checkExport({ preset: 'youtube-shorts', width: 1920, height: 1080 }), 'error').includes('aspect'));
});

test('an AI-generated realistic export gets the network label reminder', () => {
  const missing = checkExport(reel({ ai_generated: true, ai_realistic: true }));
  const hit = missing.findings.find((f) => f.rule === 'ai-label');
  assert.equal(hit.severity, 'warn');
  assert.match(hit.message, /AI info/);
  assert.match(hit.source, /about\.fb\.com/);
  const planned = checkExport(reel({ ai_generated: true, ai_realistic: true, ai_label_planned: true }));
  assert.equal(planned.findings.find((f) => f.rule === 'ai-label').severity, 'info');
  assert.equal(checkExport(reel()).findings.some((f) => f.rule === 'ai-label'), false);
});

test('captions: sidecar-only on a reel and a missing file on LinkedIn are warnings', () => {
  assert.ok(rules(checkExport(reel({ captions: { burned_in: false, sidecar: 'reel.srt' } })), 'warn').includes('captions'));
  assert.ok(rules(checkExport({ preset: 'linkedin-video', width: 1080, height: 1080, captions: { burned_in: true } }), 'warn').includes('captions'));
});

test('an empty first frame is a warning', () => {
  assert.ok(rules(checkExport(reel({ first_frame_empty: true })), 'warn').includes('empty-first-frame'));
});

test('types are checked before use: text where a number belongs, a list where text belongs', () => {
  const bad = checkExport({ preset: ['instagram-reels'], width: '1080', height: 1920, fps: '30', elements: 'none' });
  assert.ok(bad.findings.length >= 4);
  assert.ok(bad.findings.every((f) => f.rule === 'plan-shape' && f.severity === 'error'));
  const element = checkExport(reel({ elements: [{ id: ['a'], kind: 'text', x: '1', y: 2, w: 0, h: 5 }] }));
  assert.ok(element.findings.every((f) => f.rule === 'plan-shape'));
  assert.equal(checkExport(null).findings[0].rule, 'plan-shape');
  assert.match(checkExport({ preset: 'myspace', width: 10, height: 10 }).findings[0].message, /unknown preset/);
});

test('plansFrom accepts a plan, a list and a take sheet', () => {
  assert.equal(plansFrom(reel()).length, 1);
  assert.equal(plansFrom([reel(), reel()]).length, 2);
  assert.equal(plansFrom({ takesheet: 1, exports: [reel(), reel(), reel()] }).length, 3);
});

test('check-export exits 1 on an error and 0 with only warnings', () => {
  const dir = tempDir();
  const bad = writeJson(dir, 'bad.json', [reel({ container: 'mp4' }), { preset: 'linkedin-video', width: 1920, height: 1080, container: 'mov' }]);
  const out = run('check-export', [bad]);
  assert.equal(out.code, 1);
  assert.match(out.stdout, /ERROR container/);
  assert.match(out.stdout, /Fix: Export MP4/);
  const warn = writeJson(dir, 'warn.json', reel({ first_frame_empty: true }));
  assert.equal(run('check-export', [warn]).code, 0);
  const json = JSON.parse(run('check-export', [bad, '--json']).stdout);
  assert.equal(json.errors, 1);
  assert.equal(json.exports.length, 2);
});

test('presets --preset prints the safe zone for a custom canvas and the sources used', () => {
  const out = JSON.parse(run('presets', ['--preset', 'instagram-reels-ad', '--width', '1440', '--height', '2560']).stdout);
  assert.deepEqual(out.preset.safe_area.area, { x_min: 87, x_max: 1353, y_min: 359, y_max: 1664 });
  assert.ok(out.preset.sources['meta-ads-ig-reels'].url.startsWith('https://'));
  assert.equal(run('presets', ['--preset', 'nope']).code, 2);
  assert.equal(run('presets', ['--preset', 'generic', '--width', 'abc', '--height', '10']).code, 2);
});

// ---------- review round ----------
test('29.97 fps counts as 30 for a minimum, and stays under a "less than 30" limit', () => {
  assert.equal(nominalFps(29.97), 30);
  assert.equal(nominalFps(23.976), 24);
  assert.equal(nominalFps(25), 25);
  assert.equal(rules(checkExport(reel({ fps: 29.97 })), 'error').includes('fps'), false);
  assert.ok(rules(checkExport(reel({ fps: 23.976 })), 'error').includes('fps'));
  const ad = checkExport({ preset: 'linkedin-video-ad', width: 1080, height: 1350, fps: 29.97, duration_s: 20, container: 'mp4' });
  assert.equal(ad.findings.filter((f) => f.rule === 'fps').length, 0);
});

test('a 4:5 canvas does not get the 9:16 Reels zone: no figure is published for it', () => {
  const safe = safeAreaFor(findPreset('instagram-reels'), 1080, 1350);
  assert.equal(safe.source, 'pack-default');
  assert.match(safe.basis, /No figure published for this shape/);
  assert.deepEqual(safe.area, { x_min: 54, x_max: 1026, y_min: 68, y_max: 1282 });
  const plan = reel({ height: 1350, elements: [{ id: 'title', kind: 'text', x: 96, y: 1100, w: 880, h: 150 }] });
  assert.equal(rules(checkExport(plan), 'error').includes('outside-safe-zone'), false);
  assert.equal(safeAreaFor(findPreset('instagram-reels'), 1080, 1920).source, 'meta-ads-ig-reels');
});
