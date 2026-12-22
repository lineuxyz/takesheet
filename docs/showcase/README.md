# What the pack produced, and what it did not

Examples made with invented brands only. **Tessaluz and the Vésper ring do not exist.** Tessaluz
is the brand and Vésper is the ring it sells. The six other brands in section 3 are made up as
well, so that no real company, person or client appears in any example.

| Example | Mode | State |
|---|---|---|
| [A 12 second reel in three canvases](#1-the-reel-rendered) | motion | Rendered, with narration. The files are in `media/` |
| [A 15 second photoreal product film](#2-the-photoreal-film-rendered) | generate | Rendered: four generated takes of an invented ring. The file is in `media/` |
| [Ten more films in other trades](#3-six-more-films-six-trades-rendered) | generate | Rendered: beach, skin care, coffee, running, perfume, fire, a dive watch, headphones, a bakery and a ceramics studio. Six in Portuguese, three in English, one in Spanish. The files are in `media/` |
| [Four short stories, shown in a presentation](#four-short-stories-and-a-new-presentation-2026-12-21) | generate | Rendered: two in anime and two photoreal, in Portuguese. The 83 second presentation is in `media/`; the four full films are not in the repository |
| [Narration and captions](#4-voice-narration-from-a-local-model) | voice | Spoken by a synthetic voice on the maintainer's machine, in three languages. **No one has listened to it** |

## 1. The reel (rendered)

![The reel in 9:16, 1:1 and 16:9](media/preview.gif)

One narration script and one layout file drive three canvases and three languages. The ring is
drawn in SVG; nothing in the picture came from an image or video model. The voice is synthetic:
[section 4](#4-voice-narration-from-a-local-model) says how it was made and what was checked.

| File | Canvas | Language | Size |
|---|---|---|---|
| `media/vesper-9x16.en.mp4` | 1080 x 1920 | English | 851 KB |
| `media/vesper-9x16.pt-BR.mp4` | 1080 x 1920 | Brazilian Portuguese | 859 KB |
| `media/vesper-9x16.es.mp4` | 1080 x 1920 | Spanish | 851 KB |
| `media/vesper-1x1.en.mp4` | 1080 x 1080 | English | 680 KB |
| `media/vesper-16x9.en.mp4` | 1920 x 1080 | English | 785 KB |
| `media/preview.gif` | 820 x 300, 15 fps, silent | English | 2.00 MB |

Each video is 12 seconds at 30 fps, H.264 in MP4, with the narration as an AAC track at 192 kbps.

### The safe area is a number, not a guess

![The three canvases with the safe area and the layout boxes drawn on top](media/three-canvases-safe-zones.png)

The dashed line is the safe area `presets.mjs` prints for each canvas. The blue boxes are the
layout: `reel/src/layout.mjs` holds them, the composition places its elements from them, and
`reel/scripts/export-plans.mjs` writes the export plans from the same file. So the checker reads
the boxes that were rendered.

```text
$ node skills/takesheet/scripts/check-export.mjs docs/showcase/reel/checks/export-plans.json
instagram-reels 1080x1920: safe area x 65-1015, y 269-1248
  INFO ai-label [media/vesper-9x16.en.mp4]: Instagram: Meta shows an "AI info" label when it detects industry signals or when you declare it. Its update of 2026-12-02 says realistic AI content posted without a label, and in some cases the profile, can lose eligibility for recommendation. Declare realistic AI content when you post.
linkedin-video 1080x1080: safe area x 54-1026, y 54-1026
  INFO ai-label [media/vesper-1x1.en.mp4]: LinkedIn: LinkedIn shows a Content Credentials icon on media signed with C2PA and names the AI tool. The page read states no duty for the creator. Re-encoding a file can drop the C2PA manifest, so say in the post that the footage is AI-generated when it is realistic.
linkedin-video 1920x1080: safe area x 96-1824, y 54-1026
  INFO ai-label [media/vesper-16x9.en.mp4]: LinkedIn: LinkedIn shows a Content Credentials icon on media signed with C2PA and names the AI tool. The page read states no duty for the creator. Re-encoding a file can drop the C2PA manifest, so say in the post that the footage is AI-generated when it is realistic.
0 error(s), 0 warning(s) in 3 export(s).
exit code: 0
```

No box leaves its safe area. The `ai-label` lines are there because of the voice: the plans are
flagged as AI-generated, and the script prints each network's rule for the person who posts.

The dusk disc sits in the bottom third of the vertical canvas on purpose. That is the part a
network covers with its buttons and caption, so it carries background art and no text.

### Captions come from the script

`reel/data/narration.<language>.json` holds the lines and their timings. `captions.mjs` turned
each into the cue groups the video draws (`reel/data/cues.*.json`) and into the caption files in
`reel/captions/` (SRT and VTT, three languages). The reel shows groups of at most four words, so
every file was written with `--max-words 4`. Without that option the script keeps each line
whole, which gives four cues where the reel has seven.

Once the audio existed, each line's end time in the script was set to where the line ends in the
audio, rounded up to a tenth of a second, and the cue and caption files were written again. That
is the step `voice.md` asks for after speech is generated. The check's budget of 2.5 words a
second is a planning figure, and this voice says the short lines faster, so the default check
now reports them:

```text
$ node skills/takesheet/scripts/captions.mjs docs/showcase/reel/data/narration.en.json --check
WARN pace [n1]: 4 spoken words in 1.3 s is 3.1 words per second; the budget is 2.5
  Fix: Cut the line to about 3 spoken words or give it 1.6 s. Numbers and acronyms count double.
WARN pace [n2]: 5 spoken words in 1.4 s is 3.6 words per second; the budget is 2.5
  Fix: Cut the line to about 3 spoken words or give it 2 s. Numbers and acronyms count double.
WARN pace [n4]: 6 spoken words in 2 s is 3.0 words per second; the budget is 2.5
  Fix: Cut the line to about 5 spoken words or give it 2.4 s. Numbers and acronyms count double.
4 cue(s), 3 warning(s). Nothing written (--check).
exit code: 0
```

The lines were kept as spoken. Whether 3.6 words a second is comfortable to follow is for a
listener to say, and none has heard it. The files were written with the budget raised above the
fastest line:

```text
$ node skills/takesheet/scripts/captions.mjs docs/showcase/reel/data/narration.en.json --check --wps 4
4 cue(s), 0 warning(s). Nothing written (--check).
exit code: 0
$ node skills/takesheet/scripts/captions.mjs docs/showcase/reel/data/narration.en.json --wps 4 --max-words 4 --out docs/showcase/reel/data/cues.en.json
exit code: 0
$ node skills/takesheet/scripts/captions.mjs docs/showcase/reel/data/narration.en.json --wps 4 --max-words 4 --out docs/showcase/reel/captions/vesper.en.srt
docs/showcase/reel/captions/vesper.en.srt: 7 cue(s).
exit code: 0
$ node skills/takesheet/scripts/captions.mjs docs/showcase/reel/data/narration.en.json --wps 4 --max-words 4 --out docs/showcase/reel/captions/vesper.en.vtt
docs/showcase/reel/captions/vesper.en.vtt: 7 cue(s).
exit code: 0
```

Run from the root of the repository: a script writes only in the folder it is run from, or
below it. The same commands for Portuguese and Spanish are in `reel/checks/captions.txt`. An
existing `.srt` is never replaced, so the old caption files were deleted first.

### What the media check could and could not measure

The machine this was built on has no ffmpeg. With nothing to measure with, the script says so:

```text
$ node skills/takesheet/scripts/qc-media.mjs docs/showcase/media/vesper-9x16.en.mp4
Nothing was measured: no ffprobe and no ffmpeg on this machine. Install ffmpeg yourself if you want this check, or point --ffprobe and --ffmpeg at existing binaries. The video was not inspected.
exit code: 3
```

Remotion ships a reduced ffmpeg for encoding. After `npm ci` in `docs/showcase/reel` it sits in
`node_modules/@remotion/compositor-<platform>/` and loads its libraries from that folder, so the
folder goes in `DYLD_LIBRARY_PATH` on macOS (`LD_LIBRARY_PATH` on Linux). That build has the
`loudnorm` filter, which `qc-media.mjs` falls back to when `ebur128` is missing. Pointed at it,
the script measures the sound and reports the picture checks as not measured:

```text
$ R=docs/showcase/reel/node_modules/@remotion/compositor-darwin-arm64
$ export DYLD_LIBRARY_PATH=$R TAKESHEET_FFPROBE=$R/ffprobe TAKESHEET_FFMPEG=$R/ffmpeg
$ node skills/takesheet/scripts/qc-media.mjs docs/showcase/media/vesper-9x16.en.mp4 --preset instagram-reels --expect-duration 12 --expect-audio
docs/showcase/media/vesper-9x16.en.mp4: 1080x1920, 30 fps, 12.011 s, mp4 / h264 / aac, 0.85 MB
Tools: ffprobe found (TAKESHEET_FFPROBE), ffmpeg found (TAKESHEET_FFMPEG).
Loudness: -14.17 LUFS integrated, true peak -4.43 dB
Not measured: black (ffmpeg stopped with an error: Error opening output files: Encoder not found).
Not measured: freeze (ffmpeg stopped with an error: Error opening output files: Encoder not found).
0 error(s), 0 warning(s).
exit code: 0
```

This is the first time `qc-media.mjs` measured loudness on a real file; before, that part was
tested against recorded log lines only. What it measured on the five videos:

| File | Integrated loudness | True peak |
|---|---|---|
| `vesper-9x16.en.mp4` | -14.17 LUFS | -4.43 dB |
| `vesper-9x16.pt-BR.mp4` | -14.15 LUFS | -4.28 dB |
| `vesper-9x16.es.mp4` | -14.09 LUFS | -4.49 dB |
| `vesper-1x1.en.mp4` | -14.17 LUFS | -4.43 dB |
| `vesper-16x9.en.mp4` | -14.17 LUFS | -4.43 dB |

The target is -14 LUFS, give or take 2, with the true peak at -1 dB or lower. Both are takesheet
defaults, not rules of any network. Resolution, frame rate, duration, container and codecs were
measured too, and passed the preset check.

Black frames and frozen stretches were **not** measured, on any file. The bundled build has
neither the `blackdetect` nor the `freezedetect` filter and cannot write video to ffmpeg's null
output, which is the error the two lines quote. The full output is in `reel/checks/qc-media.txt`.

### Build it yourself

The source is in `reel/`. It needs Node 18 or newer and installs Remotion 4.0.548, React 19 and
two font packages. `reel/package-lock.json` pins every package, and `npm ci` installs exactly
that set.

```bash
cd docs/showcase/reel
npm ci
npx --no-install tsc --noEmit
npx --no-install remotion render src/index.ts Reel-9x16 out/vesper-9x16.en.mp4 --crf 23 --image-format png --audio-codec aac --audio-bitrate 192k
npx --no-install remotion render src/index.ts Reel-9x16 out/vesper-9x16.pt-BR.mp4 --crf 23 --image-format png --audio-codec aac --audio-bitrate 192k --props='{"locale":"pt-BR"}'
npx --no-install remotion render src/index.ts Preview out/preview.mp4 --crf 18 --image-format png --muted
npx --no-install remotion still src/index.ts Preview out/safe-zones.png --frame 215 --props='{"guides":true}'
```

The narration files are in `reel/public/voice/`, so these commands need no speech model. The
frames are rendered as PNG: with Remotion's default JPEG frames the vertical English video came
out at 1.27 MB instead of 0.85 MB, and in the full-range `yuvj420p` pixel format instead of
`yuv420p`.

Licences of what the reel uses:

- Remotion is free for individuals, for companies of up to 3 people and for non-profits. A
  larger company needs a paid licence. Read
  [the Remotion licence](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md) before
  using it at work.
- The fonts, Cormorant Garamond and Jost, come through the `@fontsource` packages under the SIL
  Open Font License 1.1.
- The speech model, Kokoro 82M (`mlx-community/Kokoro-82M-bf16`), is under Apache-2.0, as read
  from the model card metadata. It was run with mlx-audio 0.6.9 (MIT) and misaki 0.9.4. Neither
  the model nor those packages are in this repository.
- The preview GIF and the stills were made from the rendered video with Remotion and its
  bundled ffmpeg. The GIF has no sound.

## 2. The photoreal film (rendered)

[`media/vesper-film-9x16.en.mp4`](media/vesper-film-9x16.en.mp4): 15 seconds, 1080 x 1920, four
generated takes, an end card drawn in code, narration and burned-in captions.

| s01 | s02 | s03 | s04 |
|---|---|---|---|
| <img src="ultra-realistic/stills/s01.jpg" width="190" alt="The ring upright on dark basalt, lit from the left"> | <img src="ultra-realistic/stills/s02.jpg" width="190" alt="Close view of the oval stone and its four claws"> | <img src="ultra-realistic/stills/s03.jpg" width="190" alt="The ring in profile with its reflection on the stone"> | <img src="ultra-realistic/stills/s04.jpg" width="190" alt="The ring on linen in evening sun"> |

These are the first frames. Each one was generated from the same reference image of the ring,
and each video take starts from its still.

> **The ring does not exist, so its "product photo" is generated too.** With a real product the
> reference is the client's own photograph and no product shot starts without it. Here
> `ultra-realistic/ref/vesper-three-quarter.jpg` was generated from text and plays that part.
> What the example shows is that four shots made from one reference keep the same object. It
> does not show a real product being kept true.

### What was called

| Step | Model | Jobs |
|---|---|---|
| Reference image, three candidates from three models, one kept | `blackforestlabs/flux-3.1/text-to-image` (kept), `bytedance/seedream/v5.5/text-to-image`, `fal-ai/nano-banana-pro` | 3 |
| First frame of each shot, from the reference | `fal-ai/nano-banana-pro/edit`, 2K | 5 |
| Video takes, 1080p, 3 or 4 seconds | `kling/v4/image-to-video` | 4 |
| Narration | Kokoro 82M on the maintainer's machine, nothing billed | 1 |
| **Total** | | **12 paid jobs** |

An estimate was printed before the first job. One retry was used: the first still of s02 came
back with a star-shaped flare on a claw, the kind a filter draws, and was made again without it.
Every paid job ran under an approval recorded in the take sheet.

**Amounts are not published on this page.** The prices, the estimates and the spend logs of the
seven films were taken out of the published files. The take sheets keep each approval (who,
when, model, job limit) without its estimate, so `check-sheet.mjs` run on these copies reports
the approvals as incomplete. The sheet and cost checks named below were run on the full sheets,
before the amounts were removed, and their saved output is not in the repository.

**The approval did not follow the skill's own order.** The skill asks for a yes after the
estimate is shown. Here the person paying loaded the credit and said to use it before the
estimate existed, and saw the estimate together with the result. The approvals in the take sheet
say so in their `note`.

### Shot list

| Shot | Length | What it shows | Made from |
|---|---|---|---|
| s01 | 3.0 s | The ring on dark basalt while the light moves along the band and the camera pushes in | Still from the reference, then one take |
| s02 | 3.5 s | The stone and its four claws, a highlight crossing the facets | Still from the reference (second try), then one take |
| s03 | 3.0 s | The profile of the band, turning a few degrees | Still from the reference, then one take |
| s04 | 2.5 s | The ring on linen as the evening sun dims | Still from the reference, then one take |
| s05 | 3.0 s | End card: the name, a hairline and the address | Drawn in code (`reel/src/Film.tsx`), no model |

### What kept the ring the same

- Every shot starts from a still made from the one reference image, and every take starts from
  its still. No shot was generated from text alone.
- Each prompt repeats the description of the ring and ends with the list of what must not
  change: the oval stone, four claws, the plain round band, the colours.
- Every shot has one light source with a direction, a macro lens, and one small movement.
- No person appears. The takes came back with a sound track, which the edit drops, because the
  piece has its own narration.
- The name and the address are text in the edit. No prompt asks a model to draw a word.

### One prompt, as assembled

```text
still:  A yellow gold ring with a plain round polished band and one oval champagne-coloured stone held by four claws. Image 1 is the product. Reproduce it exactly as photographed. The ring stands upright on a slab of dark honed basalt, the background falls to black. A single narrow strip light high on the left, a black card on the right that draws a dark edge on the metal. 100 mm macro lens at table height, three-quarter view, the ring fills half the frame height, the stone is sharp and the far side of the band is soft. The ring sits in the upper half of a vertical frame, the lower third is empty dark stone. Studio product photograph, natural colour, fine film grain. Keep exactly as in the reference image: the oval outline of the stone; four claws; the plain round band; the champagne colour of the stone; the polished yellow gold.
motion: The light travels slowly from left to right along the band and its reflection slides across the metal. The ring stays still. The camera holds its position. Silent. Keep exactly as in the reference image: the oval outline of the stone; four claws; the plain round band; the champagne colour of the stone; the polished yellow gold.
```

`ultra-realistic/prompts.txt` has the four as `shot-prompt.mjs` assembles them. The prompts that
were sent differ from that file in small ways: each still prompt got a closing sentence (vertical
frame, blank inside of the band, no text), the s02 still prompt was rewritten for the second try,
and three motion prompts ask for a slow push-in or a moving highlight where the file says the
camera holds.

### What was checked, and what was not

| Check | Result |
|---|---|
| `check-sheet.mjs` on the full take sheet | 0 errors, 0 warnings |
| `check-export.mjs` on the two export plans | 0 errors, 0 warnings. It reminds that both networks want realistic AI video declared when it is posted |
| `cost.mjs total` against the approvals | Every logged job under its approval |
| `qc-media.mjs` on the film | 1080 x 1920, 30 fps, 15.019 s, h264 and aac, -14.25 LUFS, true peak -4.26 dB. Black and frozen frames were not measured, because the ffmpeg build at hand lacks those filters |

- **The product check was done on three frames of each take** (first, middle, last), compared
  by eye with the reference. Nobody compared every frame, and nobody measured anything.
- In s02 the caption sits on the lower part of the stone. The caption box is inside the safe
  area, the stone is not kept clear of it.
- s02 shows the stone facing the camera with the band behind it, an angle a ring standing on a
  table does not take. It reads as a close-up, not as a physical set-up.
- The takes are 1076 x 1924 at 24 frames a second. The edit scales them by 0.6 % to cover the
  canvas and plays them on a 30 frames a second timeline, so some frames repeat.
- The narration was not listened to by anyone before the film was handed over. The bed under it
  is a chord of sine waves written by `reel/voice/make_film_narration.py`, not music.
- One model family was used for the takes. How other models hold the same ring is unknown.

### Build it yourself

The takes are in `ultra-realistic/takes/`. From `docs/showcase/reel`, after `npm ci`:

```bash
npm run film:takes
npm run render:film
```

The first copies the takes into `public/film/`, the second writes `out/vesper-film-9x16.mp4`.
The narration files are already in `public/voice/`.

### The cost request still stops at the gate

`ultra-realistic/cost-request.form.json` is the same request with every price empty. The
estimate refuses to print an approval text for it:

```text
$ node skills/takesheet/scripts/cost.mjs estimate docs/showcase/ultra-realistic/cost-request.form.json
ERROR rates: "rates_source" is required: the page or the person the prices came from
  Fix: Read the provider's price page or ask the user, then record where the figures came from.
ERROR price [Stills for s01 to s04]: "unit_price" must be a number above zero; null and 0 are the empty form, not a price
  Fix: Copy the price from the provider's page. Only work that runs on this machine may be marked "free": true with a "free_reason".
(... and the other errors of an empty form)
exit code: 1
```

The request that was used, with its prices, is not published.

## 3. Six more films, six trades (rendered)

The same recipe as the ring, run six more times on other subjects: water, fire, steam, rain,
skin, people. Four films are narrated in Brazilian Portuguese and two in English. Each is 15
seconds, 1080 x 1920: four generated takes of 3 seconds, an end card drawn in code, narration from
the local voice and burned-in captions.

| Areialume | Lumiorva | Torraluz | Ventoalto | Nevoalta | Fogolume |
|---|---|---|---|---|---|
| [<img src="films/areialume/stills/s02.jpg" width="130" alt="A woman walks along the waterline at golden hour">](media/areialume-9x16.pt-BR.mp4) | [<img src="films/lumiorva/stills/s04.jpg" width="130" alt="A serum bottle in a splash of water">](media/lumiorva-9x16.pt-BR.mp4) | [<img src="films/torraluz/stills/s04.jpg" width="130" alt="Milk blooming through a glass of iced coffee">](media/torraluz-9x16.en.mp4) | [<img src="films/ventoalto/stills/s03.jpg" width="130" alt="A runner on an empty wet street at night">](media/ventoalto-9x16.en.mp4) | [<img src="films/nevoalta/stills/s03.jpg" width="130" alt="A perfume bottle with a crown of water rising around it">](media/nevoalta-9x16.pt-BR.mp4) | [<img src="films/fogolume/stills/s02.jpg" width="130" alt="A cook tosses vegetables in a pan under a tall flame">](media/fogolume-9x16.pt-BR.mp4) |
| Beach guesthouse | Face serum | Coffee roaster | Running shoe | Perfume | Fire restaurant |
| pt-BR | pt-BR | en | en | pt-BR | pt-BR |

Each picture is the first frame of one shot and links to the film.

`media/films.gif` (324 x 405, 10 frames a second, silent, 5.4 MB) is a loop of seven shots, the four
newest films first, cut by `reel/src/Showreel.tsx`. The same component makes a 33.5 second cut in
4:5 with one shot of each of the eleven films, for a feed post; that file is not in the repository.

> **None of these brands, products, places or people exist.** The six names were made up for
> this page, and the addresses end in `.example`. The woman on the beach, the woman with the
> serum, the runner and the cook were generated and are not meant to look like anyone. The three
> product references (serum, shoe, perfume) were generated from text, as the ring's was: with a
> real product the reference is the client's own photograph.

| Film | File | What the four shots show | Paid jobs |
|---|---|---|---|
| Areialume | [`media/areialume-9x16.pt-BR.mp4`](media/areialume-9x16.pt-BR.mp4) | The beach from the air at sunrise, a guest walking the waterline, a wave over shells in slow motion, a deck with a hammock at sunset | 9 |
| Lumiorva | [`media/lumiorva-9x16.pt-BR.mp4`](media/lumiorva-9x16.pt-BR.mp4) | A drop falling from the dropper, a face opening its eyes in morning light, the same woman spreading the serum, the bottle in a splash of water | 9 |
| Torraluz | [`media/torraluz-9x16.en.mp4`](media/torraluz-9x16.en.mp4) | Beans falling into the cooling tray, espresso flowing into a glass, a steaming cup lifted by a window, milk blooming through iced coffee | 8 |
| Ventoalto | [`media/ventoalto-9x16.en.mp4`](media/ventoalto-9x16.en.mp4) | The shoe on wet asphalt in the rain, a step into a puddle, the runner on an empty street at night, the shoe alone in mist | 9 |
| Nevoalta | [`media/nevoalta-9x16.pt-BR.mp4`](media/nevoalta-9x16.pt-BR.mp4) | The bottle as mist rolls past, figs, cedar and wet stones in the rain, a crown of water around the bottle, the bottle on moss as sun comes through the trees | 9 |
| Fogolume | [`media/fogolume-9x16.pt-BR.mp4`](media/fogolume-9x16.pt-BR.mp4) | Embers and rising sparks, a cook tossing a pan under a tall flame, a thick cut over the fire, the sliced meat salted on the plate | 8 |
| **Six films** | | | **52** |

### How each one was made

- **Reference.** The three product films start from one generated image of the product
  (`films/<name>/ref/product.jpg`, with its prompt beside it), from
  `blackforestlabs/flux-3.1/text-to-image`. The beach, the coffee and the restaurant
  have no product to keep, so they have no reference.
- **First frames.** A shot that shows the product was made from the reference with
  `fal-ai/nano-banana-pro/edit`. A shot without it was made from text with FLUX.
  In Lumiorva the third shot was made from the second, so the woman is the same one.
- **Takes.** Every take is 3 seconds at 1080p from `kling/v4/image-to-video`,
  started from its first frame. Twenty-four takes were made and twenty-four were used.
- **Edit.** One component, `reel/src/Film.tsx`, plays all seven films. What changes per film is
  an entry in `reel/data/films.json`: the name, the colours of the end card, the clips, the voice
  track and the caption cues. Bright footage gets a soft dark band behind the name and the
  captions.
- **Voice and captions.** `reel/voice/make_film_narration.py` speaks each script with the local
  model, and `captions.mjs` writes the cues from the same script (`films/<name>/captions/`).

Each folder under `films/` holds the take sheet, the narration script, the prompts as
`shot-prompt.mjs` assembles them, the first frames and the output of the export and media checks.

### What went wrong, and what was not done

- **One still was made twice.** The first frame of Areialume's third shot came back with a hand
  in it, because the prompt gave the camera height as "a hand above the sand". The prompt was
  rewritten and the still made again. No video take was made twice.
- **The approval did not follow the skill's own order**, as with the ring. The person paying
  said to spend the remaining credit on more films before any estimate for them existed, and saw
  the stills and the takes together at the end. Each approval in the take sheets says so in its
  `note`.
- **Each take was looked at in two frames** (at 1.4 and 2.8 seconds) and the product compared by
  eye with its reference. Nobody watched every frame, and nobody measured anything.
- **Nobody listened to the narration** before the films were handed over. The Portuguese tracks
  needed 12 to 14 dB of limiting to reach -14 LUFS, more than the English ones.
- In Ventoalto's second shot the shoe stands in the puddle at the end and its reflection is not
  what a real puddle would show.
- `qc-media.mjs` passed on all six: 1080 x 1920, 30 fps, 15.019 s, between -14.4 and -14.1 LUFS.
  Black and frozen frames were not measured, for the same reason as above.
- The takes are 24 frames a second on a 30 frames a second timeline, so some frames repeat.
- **The video takes of these six films are not in the repository** (about 145 MB). The take
  sheets name them and carry their job ids, but the films cannot be rebuilt from
  a clone. The first frames in `films/<name>/stills/` are copies 1080 pixels wide; the models
  received the 2K originals.
- The narration lines make claims no one can check, such as a hundred bottles or a Friday
  delivery. They are part of the invented brands, not facts.

### Four more films, made on 2026-12-15

The same recipe again, on four new trades, and the first film narrated in Spanish.

| Horavela | Ondessa | Fornalva | Barroluna |
|---|---|---|---|
| [<img src="films/horavela/stills/s02.jpg" width="130" alt="A dive watch sinking through deep blue water">](media/horavela-9x16.en.mp4) | [<img src="films/ondessa/stills/s03.jpg" width="130" alt="A woman with sand-coloured headphones asleep on a night train">](media/ondessa-9x16.pt-BR.mp4) | [<img src="films/fornalva/stills/s03.jpg" width="130" alt="A baker pulls loaves out of a wood-fired oven">](media/fornalva-9x16.pt-BR.mp4) | [<img src="films/barroluna/stills/s01.jpg" width="130" alt="Hands centre wet clay on a potter's wheel">](media/barroluna-9x16.es.mp4) |
| Dive watch | Headphones | Bakery | Ceramics studio |
| en | pt-BR | pt-BR | es |

> **None of these brands, products, places or people exist.** The watch and the headphones
> start from a reference image generated from text (`films/<name>/ref/`), as the ring's did.

| Film | What the four shots show | Paid jobs |
|---|---|---|
| Horavela | The watch on wet basalt as a band of light crosses it, sinking through blue water, the dial up close, on a diver's wrist on a boat at dawn | 11 |
| Ondessa | The headphones on travertine in late sun, the knit of a cushion, a listener on a night train, the headphones on a blanket by a cup of tea | 9 |
| Fornalva | Flour falling through a shaft of light, hands folding dough, loaves leaving a wood-fired oven, a knife opening a warm loaf | 9 |
| Barroluna | Hands centring clay on the wheel, a bowl rising between the fingers, the bowl lifted out of glaze, the fired bowl holding tea | 8 |
| **Four films** | | **37** |

What changed in the recipe, and what happened:

- **The approval came first this time.** `cost.mjs estimate` printed the list (34 jobs, the
  expected cost and a worst case with one retry each, prices read from fal's pricing API that
  day) and the person paying said yes to it before the first job. As for the seven films above,
  the amounts were taken out of the published take sheets, so `check-sheet.mjs` on these copies
  reports the approvals as incomplete. Thirty-seven jobs ran, 34
  planned and 3 retries, inside the approved worst case.
- **Two takes were rejected.** Horavela s03: the first frame put drops of water on the dial,
  under the crystal, which reads as water inside a dive watch. The still and the take were made
  again with a dry crystal. Fornalva s02: the hands left the frame and the dough lost its shape
  at the end; the take was made again from the same still. Each take sheet says why in
  `reject_reason`. The other 14 takes were used, and all 16 first frames passed on the first try.
- **One job ended unknown.** Barroluna s03 was still running when the client stopped waiting
  after 15 minutes. It was not sent again: fal was asked for the job by its id, it had finished,
  and the spend log has one line that settles the unknown one.
- **The caption check changed a line.** The last line of Fornalva was at the 2.5 words a second
  budget; the line was rewritten shorter rather than the budget raised.
- **`cost.mjs total` reports two approvals as exceeded** (Horavela's edit and video approvals,
  Fornalva's video approval). Each approval in the take sheet records the expected cost of its
  planned jobs, and the retries were counted only in the worst case the person approved. The
  check is right to say so; the records were left as they are.
- `qc-media.mjs` passed on all four: 1080 x 1920, 30 fps, 15 s, between -14.3 and -14.1 LUFS.
  Black and frozen frames were not measured, as above. `check-export.mjs`: 0 errors, 0 warnings.
- Each take was looked at in two frames (1.4 and 2.8 seconds), and a crop of the dial at the end
  of Horavela s03. Nobody watched every frame, and nobody listened to the narration.
- The video takes are not in the repository, as with the six films before.
- `media/films.gif` now opens with the four new films.
- [`media/takesheet-apresentacao-4x5.pt-BR.mp4`](media/takesheet-apresentacao-4x5.pt-BR.mp4) is a 61 second
  presentation of the pack in 4:5, in Portuguese, built on these four films only: it opens with
  the six features as blocks that enter one by one, shows five of them one at a time, plays two
  takes of each film and ends with the numbers and the address. It is silent, like the launch
  video it follows, and its Remotion source is kept with the LinkedIn post, outside this
  repository. Checked on still frames, not watched in full by an agent.

### One more film, from the free generations (2026-12-15)

| [<img src="films/mirelva/stills/s02.jpg" width="130" alt="A hand lifts the brass lid off a sage-green tea tin">](media/mirelva-30s-9x16.pt-BR.mp4) | [<img src="films/mirelva/stills/s03.jpg" width="130" alt="The open tea tin on slate with rolled leaves">](media/mirelva-9x16.pt-BR.mp4) |
|---|---|
| Tea house, 30 s, pt-BR | The 15 s cut |

> **Mirelva does not exist.** The tin, its reference image and every frame are generated.

The fal account came with free generations that only work on the fal site, not through the API.
The agent operated the site in the maintainer's logged-in browser and, before each click, checked
that the button read Free. The paid balance read the same before and after.

- **What the free quota made.** 22 generations: 10 images in 4K with Nano Banana 3 (the
  reference of a blank tea tin, seven scenes made from it and two 4:5 versions), 5 background
  textures with FLUX.3 Klein, 2 videos with HappyWan Prime and 5 runs of the image tools (a
  background cut-out and four upscales). One upscale came back smaller than its source and was
  rejected. Three more upscales were refused because the 4K files are over the tool's 5 MB input
  limit; those runs returned to the quota. The list, with the text the site showed for each run,
  is not in the repository.
- **Why the takes were paid.** The two free videos came back at 480 x 854, too soft to cut next to
  1080p first frames. The agent proposed four 3 second takes at 1080p from four of the free
  first frames, printed `cost.mjs estimate` and waited for a yes before the first job. Four jobs
  ran, none was made again, and the spend stayed inside the approved worst case. As for the other
  films, the amount was taken out of the published take sheet, so `check-sheet.mjs` on this copy
  reports the approval as incomplete; on the full sheet it reported 0 errors and 0 warnings.
- **A 30 second film that uses the rest.** `media/mirelva-30s-9x16.pt-BR.mp4` has ten shots:
  the four video takes, five free images moved in code by `reel/src/LongFilm.tsx` (a push and a
  turn on the leaf texture, a push with a second layer of leaf shadows drifting over the tin, a
  pan along the shelf, a turn over the flat lay) and a packshot built from the cut-out over the
  steam texture, then the end card over the slate texture. Its take sheet is
  `films/mirelva/takesheet.30s.json`; its narration and captions are the `-30s` files. The cup
  texture is left out of the film: it exists only at 576 x 1024. `qc-media.mjs`: 1080 x 1920,
  30 s, -14.2 LUFS, 0 errors. `check-export.mjs`: 0 errors.
- **The name is in the edit.** The tin was generated blank; MIRELVA, the end card and the captions
  are drawn by `reel/src/Film.tsx`.
- `shot-prompt.mjs`: 0 errors, 0 warnings. `qc-media.mjs`: 1080 x 1920, 30 fps, 15 s, -14.3 LUFS,
  0 errors; black and frozen frames not measured. `check-export.mjs`: 0 errors, 0 warnings.
- Each take was looked at in two or three frames. Nobody watched every frame, and nobody listened
  to the narration. The video takes are not in the repository.

### Four short stories, and a new presentation (2026-12-21)

[![Eight blocks with the steps of the skill, then excerpts of the four short films](media/takesheet-curtas.gif)](media/takesheet-curtas-4x5.pt-BR.mp4)

> **The stories and the characters are invented.** Every picture, voice and piece of music in the
> four films is generated. They have no brand and sell nothing.

| Film | Look | Length | Story |
|---|---|---|---|
| *Para quem o farol acende* | anime | 18 s | A lighthouse keeper finds out who is crossing the storm by her father's light |
| *O último golpe* | anime | 18 s | A fighter faces a stone giant with what her grandmother taught her |
| *A chave do sol* | photoreal | 22 s | A son remembers the father who opened the castle tower before dawn |
| *A primeira valsa* | photoreal | 22 s | A princess remembers how she danced with the king, and the secret the two of them kept |

Each film has six shots and is told in the first person, in Brazilian Portuguese.

- **What ran.** 77 paid jobs under a ceiling approved before the first one: 27 stills with
  FLUX 3.1, 24 takes at 1080p with Kling 4.0, 22 lines of narration with Eleven v3 and 4 pieces of
  music with Eleven Music. The spend stayed under the ceiling. The amounts are not published here.
- **What was made again.** Three stills of *A primeira valsa* and two lines of narration. In two of
  the stills the girl was standing in front of the camera, and the film is seen through her eyes.
  Each was made again before its own video take was paid for. None of the 24 takes was made again.
- **The same person from shot to shot.** The first stills of each film were the reference images of
  the later ones, so the faces, clothes and places hold.
- **Who approved.** The agent approved the stills and the takes, by looking at frames spread over
  each one. The takes were not watched from start to end one by one.
- **The presentation.**
  [`media/takesheet-curtas-4x5.pt-BR.mp4`](media/takesheet-curtas-4x5.pt-BR.mp4) is 83 seconds,
  1080 x 1350, 30 fps, silent, in Portuguese. It opens with eight blocks, shows them one at a time
  and then plays excerpts of the four films, from versions without burned-in captions. The copy here
  is compressed to 10.4 MB. Its Remotion source is kept with the LinkedIn post, outside this
  repository.
- `qc-media.mjs` on the four films without captions: 0 errors, 0 warnings, between -14.9 and
  -14.3 LUFS. Black and frozen frames were measured by running the ffmpeg filters directly: none.
  The presentation was checked on still frames and by measurement, not watched in full by an agent.
- The four full films, their take sheets and their prompts are not in the repository.
- `media/takesheet-curtas.gif` (344 x 430, 8 frames a second, silent, 5.5 MB) is a 15 second cut of
  the presentation.

## 4. Voice: narration from a local model

> **No one has listened to this audio.** No agent that worked on the pack can hear. The files
> were checked by duration, timing and level, and by nothing else. Pronunciation, tone and how
> the limiting sounds are for a person to judge.

The reel is narrated in English, Brazilian Portuguese and Spanish by a synthetic voice.

| | |
|---|---|
| Model | Kokoro 82M, as `mlx-community/Kokoro-82M-bf16` |
| Licence of the weights | Apache-2.0, read from the model card metadata |
| Run with | Python 3.12 with mlx-audio 0.6.9 (MIT), misaki 0.9.4 and soundfile |
| Voices | `bf_emma` (English), `pf_dora` (Brazilian Portuguese), `ef_dora` (Spanish) |
| Where it ran | On the maintainer's machine. Nothing was sent to a service |
| Cost | Zero. No service was called and nothing was billed |

The weights were downloaded after the maintainer approved it. The skill does not do that:
`voice.md` tells an agent never to download weights itself, and
`reel/voice/make_narration.py` runs with the network switched off for the model hub, so it
stops if the weights are not already on the machine.

The three voices are stock voices that ship with the model. No person's voice was cloned, so the
consent record that `voice.md` requires for a clone, a dub or a lip-sync does not apply here.
Kokoro's own notes warn that languages other than English can be weaker. That was not assessed.

### One speed, and a script retimed to fit

Every line in every language is spoken at speed 1.0. The first timings were written before any
audio existed, and the longest English line did not fit its slot. The script was retimed; no
line was sped up. The facts scene now starts at 5.2 s instead of 5.6 s, so the line that goes
with it is over before the end card comes in at 9.0 s.

The English narration as generated:

| Line | Text | Starts | Speech ends | End in the script | Silence after |
|---|---|---|---|---|---|
| n1 | Evening has a colour. | 0.4 s | 1.623 s | 1.7 s | 1.177 s |
| n2 | We set it in gold. | 2.8 s | 4.141 s | 4.2 s | 1.259 s |
| n3 | One oval stone. Recycled gold, eighteen karat. | 5.4 s | 8.675 s | 8.7 s | 0.325 s |
| n4 | Made to order, in twenty-one days. | 9.0 s | 10.912 s | 11.0 s | 1.088 s |

`make_narration.py` refuses to place a line that would end less than 0.2 s before the next one
starts, so the lines cannot overlap. The shortest silence between two lines is 0.325 s in
English, 0.667 s in Portuguese and 0.661 s in Spanish. The same figures for the other two
languages are in `reel/voice/narration-report.json`.

### One loudness for the three languages

The model's output was much quieter than the target and not equally loud across languages. Each
track was brought to -14 LUFS, the target `export.md` gives, with the peaks held by a limiter:

| Language | Gain applied | Most the limiter took off | Integrated loudness | True peak |
|---|---|---|---|---|
| English | 10.83 dB | 6.59 dB | -14.04 LUFS | -1.39 dB |
| Brazilian Portuguese | 16.96 dB | 13.69 dB | -14.04 LUFS | -1.51 dB |
| Spanish | 17.02 dB | 13.90 dB | -14.05 LUFS | -1.46 dB |

These are the generating script's own measurements of the WAV files. `qc-media.mjs` measured
the finished videos separately and agrees within 0.15 LU (the table in section 1). Its true peak
is about 3 dB lower because the encoder spreads the mono track over two channels.

A limiter that takes 13 dB off the loudest syllables is heavy processing. The numbers say the
three tracks are equally loud. They do not say the Portuguese and Spanish tracks sound natural
after it, and nobody has listened.

### The pack's own rules, applied to the reel

The reel has a take sheet, `reel/takesheet.json`. Its voice block names the engine, the model,
the licence, the voices, that it ran locally and why it cost nothing:

```text
$ node skills/takesheet/scripts/check-sheet.mjs docs/showcase/reel/takesheet.json
4 shot(s), 12 s, 0 approval(s), recorded cost 0. 0 error(s), 0 warning(s).
exit code: 0
```

A stock synthetic voice can pass for a person, and `export.md` asks for that to be declared when
posting. So the five exports are flagged as AI-generated and realistic, with the label planned,
and `check-export.mjs` prints the rule of each network for whoever posts the file:

```text
$ node skills/takesheet/scripts/check-export.mjs docs/showcase/reel/takesheet.json
instagram-reels 1080x1920: safe area x 65-1015, y 269-1248
  INFO ai-label [../media/vesper-9x16.en.mp4]: Instagram: Meta shows an "AI info" label when it detects industry signals or when you declare it. Its update of 2026-12-02 says realistic AI content posted without a label, and in some cases the profile, can lose eligibility for recommendation. Declare realistic AI content when you post.
```

The other four files get the same kind of line; the full output is in
`reel/checks/check-export.txt`. These files were not posted anywhere, so no label was applied
on a network. The picture needs none: it is drawn by code.

### What is in the repository

- `reel/voice/make_narration.py`: generates the three tracks, places each line at its start
  time, sets the level and writes the report.
- `reel/public/voice/vesper.<language>.wav`: the three tracks, 24 kHz mono, 12 seconds, 576 KB
  each.
- `reel/voice/narration-report.json`: model, licence, package versions, levels, the measured
  end of every line, and the SHA-256 of each WAV.

Running the script again does not give the same bytes. Durations moved by about a millisecond
between runs, so the hashes in the report identify the committed files, not what a new run will
write. The model and the Python packages are not in the repository.

