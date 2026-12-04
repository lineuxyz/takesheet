// Layout for the three canvases, in pixels from the top-left corner. Both the composition and the
// export plans (scripts/export-plans.mjs) read these boxes, so what check-export.mjs checks is
// what was rendered.
//
// The safe areas were printed by the pack's own script:
//   node skills/takesheet/scripts/presets.mjs --preset instagram-reels   (1080x1920)
//   node skills/takesheet/scripts/presets.mjs --preset linkedin-video --width 1080 --height 1080
//   node skills/takesheet/scripts/presets.mjs --preset linkedin-video --width 1920 --height 1080

export const FPS = 30;
export const DURATION_S = 12;
export const DURATION_FRAMES = FPS * DURATION_S;

export const CANVASES = {
  'Reel-9x16': {
    id: 'Reel-9x16', preset: 'instagram-reels', width: 1080, height: 1920, align: 'center',
    safe: { x_min: 65, x_max: 1015, y_min: 269, y_max: 1248 },
    wordmark: { x: 96, y: 286, w: 888, h: 56 },
    ring: { x: 350, y: 356, w: 380, h: 380 },
    title: { x: 96, y: 770, w: 888, h: 280 },
    captions: { x: 96, y: 1110, w: 888, h: 124 },
    dusk: { cx: 540, cy: 1830, r: 560 },
    type: { wordmark: 30, name: 140, sub: 38, fact: 44, caption: 52, small: 28 },
  },
  'Reel-1x1': {
    id: 'Reel-1x1', preset: 'linkedin-video', width: 1080, height: 1080, align: 'center',
    safe: { x_min: 54, x_max: 1026, y_min: 54, y_max: 1026 },
    wordmark: { x: 90, y: 84, w: 900, h: 50 },
    ring: { x: 380, y: 170, w: 320, h: 320 },
    title: { x: 90, y: 530, w: 900, h: 230 },
    captions: { x: 90, y: 860, w: 900, h: 120 },
    dusk: { cx: 540, cy: 1330, r: 520 },
    type: { wordmark: 26, name: 128, sub: 36, fact: 40, caption: 46, small: 26 },
  },
  'Reel-16x9': {
    id: 'Reel-16x9', preset: 'linkedin-video', width: 1920, height: 1080, align: 'left',
    safe: { x_min: 96, x_max: 1824, y_min: 54, y_max: 1026 },
    wordmark: { x: 1010, y: 190, w: 780, h: 50 },
    ring: { x: 300, y: 250, w: 500, h: 500 },
    title: { x: 1010, y: 320, w: 780, h: 300 },
    captions: { x: 1010, y: 770, w: 780, h: 124 },
    dusk: { cx: 550, cy: 1420, r: 640 },
    type: { wordmark: 28, name: 150, sub: 40, fact: 44, caption: 46, small: 28 },
  },
};

// Scene boundaries in seconds. Each narration line in data/narration.*.json starts with its scene
// or up to 0.4 s after it. The facts scene starts at 5.2 s so that its line, the longest one
// (3.3 s in English), is over before the end card comes in at 9.0 s.
export const SCENES = {
  open: { from: 0, to: 2.6 },
  name: { from: 2.6, to: 5.2 },
  facts: { from: 5.2, to: 9.0 },
  end: { from: 9.0, to: 12 },
};

export const frames = (seconds) => Math.round(seconds * FPS);
