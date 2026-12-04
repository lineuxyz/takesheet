# Export mode: assembly, versions per network, checks

Use this mode to turn approved material into the files that get posted: one per network and
shape, each checked against that network's limits, with captions and the labelling reminders.
The limits themselves are in [platforms.md](platforms.md) and in `presets.mjs`.

## 1. Plan the exports

One export plan per file to deliver. Put the plans in the take sheet under `exports`, or in a
file of their own.

```json
{
  "id": "reel-instagram",
  "preset": "instagram-reels",
  "width": 1080, "height": 1920, "fps": 30, "duration_s": 12,
  "container": "mp4", "video_codec": "h264", "audio_codec": "aac", "audio_kbps": 192,
  "captions": { "burned_in": true, "sidecar": "captions/piece.pt-BR.srt" },
  "first_frame_empty": false,
  "ai_generated": true, "ai_realistic": true, "ai_label_planned": true,
  "elements": [
    { "id": "logo", "kind": "logo", "x": 96, "y": 286, "w": 888, "h": 56 },
    { "id": "product", "kind": "product", "x": 350, "y": 356, "w": 380, "h": 380 },
    { "id": "captions", "kind": "caption", "x": 96, "y": 1110, "w": 888, "h": 124 }
  ]
}
```

```bash
node <skill-dir>/scripts/presets.mjs --list
node <skill-dir>/scripts/check-export.mjs takesheet-out/takesheet.json
```

- `elements` are the boxes of everything a viewer must be able to read or see, in pixels from the
  top-left corner. Kinds `text`, `caption`, `logo`, `price`, `cta` and `legal` outside the safe
  area are errors. `product` and `face` outside it are warnings. `background` is ignored.
- A network not in the list uses the `generic` preset, which carries no platform figure. Read
  that network's specification page with the user and say which numbers came from it.
- Plan before rendering: a layout that fails the safe-zone check is cheaper to fix as numbers.

## 2. One piece, several shapes

- 9:16 for Reels, Shorts, TikTok and vertical placements; 1:1 or 4:5 for feeds; 16:9 for
  landscape players. Each shape gets its own layout. Cropping a vertical master to square cuts
  off text and product.
- Keep one set of scene timings so the same narration and captions serve every shape.
- Frame rates differ by placement: one network asks for at least 30 fps on organic vertical video
  while another's ad specification says under 30. Use the preset for each file; do not assume one
  setting fits all.
- Per language: a file per language when the text is inside the picture, plus that language's
  caption file.

## 3. Assemble

- Motion-mode pieces are rendered per canvas by the renderer ([motion.md](motion.md)).
- A cut of generated clips, voice and titles is assembled in the user's editor, in a motion
  project that places the clips on a timeline, or with ffmpeg when the user has it. Text, prices,
  logos and legal lines are added here, never taken from a generated frame.
- The final beat that shows the product should be the real photo or an approved take with
  `product_check: "match"`.
- The delivery default is MP4 with H.264 video in the yuv420p pixel format and AAC audio, with
  the index at the start of the file (faststart). That is a takesheet default chosen because every
  network in the list plays it; one network rejects MOV outright.
- Re-encoding can drop provenance data (Content Credentials are tied to the file by a hash). Tell
  the user when a generated clip arrived with such data and the edit will not carry it over. Do
  not strip it on purpose, and do not remove a visible or invisible watermark.

## 4. Captions

- Deliver a caption file with every video, and burn captions in for placements where uploading a
  file is not confirmed ([platforms.md](platforms.md)). Many viewers watch without sound.
- Captions come from the narration script ([voice.md](voice.md)). The caption box is an element
  in the plan and must sit inside the safe area.

## 5. Measure the file

```bash
node <skill-dir>/scripts/qc-media.mjs out/reel-instagram.mp4 --preset instagram-reels --expect-duration 12 --expect-audio
```

The script reads the real resolution, frame rate, duration, codecs and size, runs them through
the same preset check, and looks for black stretches, frozen stretches and loudness. It uses
ffprobe and ffmpeg only if the user already has them:

- with neither, it measures nothing, says so and exits with code 3. Then say plainly that the
  file was not inspected. Do not install ffmpeg yourself;
- with a reduced build (for example the one inside a renderer's package), some checks report
  "Not measured" with the reason. Pass that on as it is;
- the thresholds for black, frozen and loudness are takesheet defaults, not platform rules. The
  loudness target of -14 LUFS is a common streaming reference, not a published requirement of the
  networks in the list.

A frozen stretch in a piece with deliberate holds is not a defect: say what it is and move on.

## 6. Before posting: labels and claims

`check-export.mjs` prints, for each export flagged `ai_generated`, the network's labelling
reminder with its source and the date it was read. Give those to the user as a checklist; the
user applies the label when posting. The short version, as read on 2026-12-03:

- Realistic generated footage, or a synthetic voice that could pass for a person, is declared on
  Instagram, Facebook, TikTok and YouTube when posting. Clearly unreal or code-drawn graphics
  need no declaration.
- Platforms also label automatically when a file carries provenance data.
- In the European Union, the AI Act asks whoever publishes a deepfake to disclose that it is
  artificial. In Brazil, consumer law forbids advertising that misleads about the product,
  including by omission. Neither is legal advice: tell the user to check what applies to them.

Then confirm the claims: nothing on screen or in the voice says more than `brief.claims`.

## 7. Hand over

For each file: path, preset, the check result, the QC result or "not measured", the caption file,
and the label reminder. Then what was not exported and why.
