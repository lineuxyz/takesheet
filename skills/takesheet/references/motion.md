# Motion mode: video drawn by code

Use this mode for anything that is design in motion: titles, kinetic type, product reels built
from shapes and photos, charts, explainers, end cards. Nothing here calls a paid service, so there
is no spend gate. It needs Node and a Chromium-based browser that the renderer can drive.

A worked example ships with the pack: `docs/showcase/reel/` in the takesheet repository. It is a
12 second reel in three canvases, with the commands and the check output next to it.

## 1. Pick the renderer, and say the licence

| Route | When | Licence |
|---|---|---|
| Remotion | Several scenes, data-driven text, the same piece in several canvases and languages | **Free for individuals, for companies of up to 3 people and for non-profits. A larger company needs a paid Remotion licence.** Read https://github.com/remotion-dev/remotion/blob/main/LICENSE.md and tell the user before you start |
| Plain HTML and CSS, captured frame by frame | The user cannot or will not take the Remotion licence, or the piece is one simple scene | The user's own code. The capture tool has its own licence: name it |
| The user's existing project | They already render with something | Follow their project. Do not add a second renderer |

Ask how many people work at the company when you are about to recommend Remotion for commercial
work and do not know. Do not install anything without the user's go-ahead: say what `npm install`
would add and let them run it or approve it.

If the project's files changed outside this conversation, read them again before you edit. Never
overwrite a composition the user has touched with a version from your memory.

## 2. The determinism contract

A renderer captures frame N on its own, often out of order and in parallel. A frame must look the
same every time it is drawn.

- Everything on screen is a function of the frame number. In Remotion that means
  `useCurrentFrame()` with `interpolate()` or `spring()`.
- No CSS transitions or CSS animations, no `setTimeout`, no `Date.now()`, no `Math.random()`
  without a fixed seed, no animation library that runs on its own clock.
- Fonts are loaded before the first frame is captured. Hold the render until they are ready
  (`delayRender` and `continueRender` around `document.fonts.load`), with the exact strings the
  piece draws, accents included. A frame captured with a fallback font is a defect.
- Bundle the fonts with the project (for example the `@fontsource` packages, most of them under
  the SIL Open Font License). Do not load a font from a network at render time, and state the
  licence of every font you add.
- Remote images and video are downloaded into the project first. A render that depends on the
  network is not reproducible.

## 3. One layout, read by the composition and by the checker

Put the canvas sizes and every box that holds text, a logo or the product in one data file, in
pixels from the top-left corner. The composition positions elements from it and the export plan is
built from it, so what `check-export.mjs` checks is what was rendered.

```bash
node <skill-dir>/scripts/presets.mjs --preset instagram-reels
node <skill-dir>/scripts/presets.mjs --preset linkedin-video --width 1920 --height 1080
```

Each prints the safe area in pixels for that canvas, with the source of the figure. Rules:

- Text, captions, logos, prices and calls to action stay inside the safe area. Background art may
  fill the whole canvas, and the area the network covers with its interface is a good place for it.
- A different shape is a different layout. Do not crop a vertical piece to make the wide one:
  move the blocks. Keep the same scenes and timings so one script serves every canvas.
- A box in the layout file must contain what is drawn in it. Render a still with the boxes drawn
  on top and look at it before you trust the check.
- Frame 0 is the cover until the user picks another. Do not start on an empty frame.

## 4. Text that survives a phone

- One idea per scene. A viewer reads about three words a second: a line that is on screen for
  two seconds carries six words at most.
- Two type families at most. Size text for a phone held at arm's length: on a 1080 wide canvas,
  body text under about 36 px is hard to read.
- Enough contrast against whatever passes behind it. When the background moves, give the text a
  shadow or a plate.
- Scene changes follow the narration timings. Take them from the same script the captions come
  from ([voice.md](voice.md)).

## 5. Captions inside the video

Generate the cue groups from the narration script and render those; never retype them.

```bash
node <skill-dir>/scripts/captions.mjs narration.json --format json --max-words 4 --out cues.json
```

One group on screen at a time, two lines at most, and each group leaves on its own end time. Keep
the caption block inside the safe area and clear of the other text. Deliver the SRT next to the
video as well ([export.md](export.md)).

## 6. Render

Before the first render, check that Remotion is installed in the project:

```bash
npm ls remotion @remotion/cli
```

Both packages listed with a version means it is there. If either is missing, stop and ask the
user. Say what `npm install` will download and that the Remotion licence applies (section 1),
and install only after a yes, with the versions pinned in `package.json` and a lockfile. A bare
`npx remotion` in a project without the package downloads and runs whatever version is current,
with no question asked: every command below passes `--no-install`, which makes npx fail instead.

These are the Remotion commands the worked example was built with (Remotion 4.0.548). Always pass the
composition id. Other flags exist; check `npx --no-install remotion render --help` on the user's
version rather than trusting this list.

```bash
npx --no-install remotion still src/index.ts Reel-9x16 out/check.png --frame 110 --props='{"guides":true}'
npx --no-install remotion render src/index.ts Reel-9x16 out/reel-9x16.mp4 --crf 23 --image-format png --audio-codec aac --audio-bitrate 192k
npx --no-install remotion render src/index.ts Reel-9x16 out/reel-9x16.pt-BR.mp4 --crf 23 --image-format png --audio-codec aac --audio-bitrate 192k --props='{"locale":"pt-BR"}'
npx --no-install remotion render src/index.ts Reel-9x16 out/silent.mp4 --crf 23 --image-format png --muted
npx --no-install remotion still src/index.ts Reel-9x16 out/still.jpg --frame 110 --image-format jpeg --jpeg-quality 90
```

- Render stills first, at the frames where each scene is fully in, and look at them. Then render
  the video.
- `--muted` writes a file with no audio track. Use it only when the composition has no audio.
- `--image-format png` on a render: with the default JPEG frames, the worked example came out in
  the full-range `yuvj420p` pixel format, which `qc-media.mjs` warns about, and at 1.27 MB
  instead of 0.85 MB. With PNG frames it is `yuv420p`.
- Remotion ships its own reduced ffmpeg for encoding. That build is not a full ffmpeg. With the
  one in 4.0.548, `qc-media.mjs` read the basic facts and the loudness, and reported black frames
  and frozen stretches as not measured.
- A company that needs the paid licence passes its licence key to the render. Ask the user for
  the flag their account documents; do not invent one.

## 7. Check and hand over

```bash
node <skill-dir>/scripts/check-export.mjs export-plans.json
node <skill-dir>/scripts/qc-media.mjs out/reel-9x16.mp4 --preset instagram-reels --expect-duration 12
```

Report both outputs as they are, including every "Not measured" line. Then say which files were
rendered, which canvases were not, and that code-drawn graphics need no AI label unless the piece
also carries realistic generated footage or a synthetic voice.
