# Changelog

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses semantic versioning.

## [Unreleased]

### Fixed
- `qc-media.mjs` reported no black and no frozen stretches with ffmpeg 9.0, whatever the video had.
  That version opens the log lines of `blackdetect` and `freezedetect` with
  `[Parsed_blackdetect_0 @ ...]` and the script only read `[blackdetect @ ...]`. Both forms are
  read now. A file checked with ffmpeg 9.0 before this fix should be checked again.
- `qc-media.mjs` lists black or frozen stretches as not measured, and not as zero, when ffmpeg
  prints them and the script can read none of them. Colour codes are switched off in ffmpeg's log
  (`AV_LOG_FORCE_COLOR` had the same effect as the bug above), a start time printed as
  `6.51042e-05` is read, and a title with the character U+2028 can no longer pass for a measurement.

### Added
- Four more photoreal films for invented brands (`docs/showcase/films/horavela`, `ondessa`,
  `fornalva`, `barroluna`): a dive watch, headphones, a bakery and a ceramics studio, the last
  one narrated in Spanish. The showcase now has eleven films. `media/films.gif` and the 4:5 cut
  in `reel/src/Showreel.tsx` open with them.
- A twelfth film, Mirelva, for an invented tea house (`docs/showcase/films/mirelva`). Its
  reference image and first frames came from the fal account's free generations, made on the
  fal site; the four video takes are paid API jobs approved after the estimate. A 30 second
  cut adds five free images moved in code and a packshot from the cut-out
  (`reel/src/LongFilm.tsx`, `reel/data/mirelva-long.json`).
- A 61 second presentation in 4:5 built on the four new films
  (`docs/showcase/media/takesheet-apresentacao-4x5.pt-BR.mp4`).
- An 83 second silent presentation in 4:5, in Portuguese, with the skill in eight steps and
  excerpts of four new short stories, two in anime and two photoreal
  (`docs/showcase/media/takesheet-curtas-4x5.pt-BR.mp4`). It opens the three READMEs, with a GIF
  cut from it. The four full films are not in the repository.

## [1.0.0] - 2026-12-04

### Changed after two independent reviews, before release
- Money. `cost.mjs estimate` refuses a missing, zero or non-finite `unit_price`; an item is free
  only with `"free": true` and a `free_reason`, for work that runs on the user's machine. The sum
  is rounded up once, to the cent, and a spend above zero never prints as zero. One retry per job
  is the default in the script and in `SKILL.md`. Currencies are totalled apart and never added.
  The spend log is append-only: every entry counts, shot ids are compared without case or
  spaces, and `checked-missing` needs a note and a pending unknown job. The `--today` option is
  gone. A hosted free tier, trial credits and prepaid quota go through the gate.
- Consent. A consent record names an evidence file that sits next to it, with its SHA-256,
  and the check reads the file and compares the hash. A record with a placeholder name, signed
  by the assistant, with no languages or with a date that does not exist fails. `pt` covers
  `pt-BR`. `check-sheet.mjs` runs the same check on the record the take sheet names, which must
  sit in the sheet's folder. `voice.hosted` is required for synthetic speech, and hosted speech
  needs an approval unless it is marked as only planned.
- Policy. A dub or a lip-sync of the user's own footage, or of a person whose consent record
  passes the check (`check-consent.mjs --lip-sync`, `voice.lip_sync` in the sheet), is allowed.
  A public figure, a minor and anyone with no record are declined. Face swap and character swap
  of real people stay out of scope.
- `shot-prompt.mjs` also catches prices written with a currency word, percentages, words after
  "says" or "reads", and label, logo and price terms outside `locks`; a lock may name a label,
  never its words. Negations are read in English, Portuguese or Spanish, so the Portuguese "no"
  is no longer one. Parts are capped at 1,500 characters.
- `captions.mjs` splits in linear time, breaks at the end of a clause when one is near, never
  inside a number or a price, cuts a word longer than the line, and never writes a cue with no
  duration.
- `check-export.mjs` accepts 29.97 fps where 30 is the minimum, and a 4:5 or 2:3 canvas no
  longer gets the 9:16 Reels safe zone.
- Outputs land only in the folder a script is run from, or below it, after links are resolved.
  A `.vtt` is replaced only while its note matches its cues.
- `qc-media.mjs` reads only log lines that carry the filter's tag, opens local files only, and
  exits with code 1 when ffmpeg is found and none of its checks ran.
- `motion.md` checks that Remotion is installed and asks before installing; its commands use
  `npx --no-install`. The example reel has a lockfile.
- The skill description opens with the rule for when to load it.
- A held-out set of 10 cases written by a reviewer, with the run made before these changes and
  the run made after. `evals/run.mjs --claude-md` measures loading with the recommended line.
  Result files keep `~` for any home folder a model writes in an answer.
- Benchmark run 2 was repeated after these changes. Runs 1 and 3 were not.

### Changed after a second review round, before release
- Consent. `revoked` must be the JSON boolean `false`; `"true"`, `1` and any other value are
  errors, and a record without the field gets a warning. An evidence reference that names the
  folder itself (`.`, `./`) or does not resolve to a file inside it is an error, and so is an
  empty evidence file. A file whose name starts with two dots is read like any other. The
  `recorded_by` check reads the name after normalising it, catches `claude_code`, `ClaudeCode`
  and model names, and lets a person named Claude through. `voice.md` and `SECURITY.md` say
  that this field is a declaration the script cannot verify.
- Spend log. A line that resolves an unknown job points at it with `--settles <time>`; a note
  alone settles nothing. Every line read from the log is checked with the rules `log` applies,
  and a bad one makes `log` and `total` exit 1 with its line number. `log` appends with one
  write, so parallel calls keep every line. Approval, currency and shot names such as
  `__proto__` are plain keys. `--cost` takes plain decimals only. Rounding up to the cent no
  longer loses a cent on large amounts. An approval with no currency, in a sheet that names
  none, is an error. A price date with a time of day is compared by its date.
- `qc-media.mjs` judges black frames, freezes and loudness when ffmpeg is present and ffprobe is
  not. Before, those problems were listed and the run still ended with zero findings.
- `shot-prompt.mjs` also catches single and curly single quotes, currency codes (`USD 89`),
  "89 US dollars", "89 mil reais", `89,00`, "per cent", a sign "reading SALE" or "dice OFERTA"
  and offers such as "buy 1 get 1" and `2x1`. Numbers written out in words still get past it.
  `brief.product.name` holds at most 120 characters.
- `captions.mjs` rounds cue times to the millisecond before checking them, so a segment shorter
  than a millisecond is an error instead of a cue that starts and ends at the same time.
- `evals/run.mjs` replaces home folders in the decoded text of every answer, which also covers
  a path after an escaped line break, a `file://` address and a Windows profile folder. The
  committed result files were checked again and none needed rewriting.

### Narration in the example reel
- The example reel is narrated in English, Brazilian Portuguese and Spanish by a synthetic voice:
  Kokoro 82M (Apache-2.0 weights) run on the maintainer's machine with mlx-audio 0.6.9. The
  weights were downloaded after the maintainer approved it; the skill still tells an agent never
  to download weights. The generating script, the three WAV files and a report with their
  SHA-256 are in `docs/showcase/reel/`. No one has listened to the audio: it was checked by
  duration, timing and level.
- The five videos carry the narration as an AAC track. The script was retimed to the audio, the
  facts scene starts 0.4 s earlier, and the caption files were written again.
- `qc-media.mjs` measured loudness and true peak on the five videos, its first run on real
  media. Black frames and frozen stretches are still unmeasured there.
- The reel has a take sheet. The `voice` block of a take sheet takes `model`, `license`, `free`,
  `free_reason` and `cost`, and `check-sheet.mjs` has a rule `free`: speech marked free is
  refused when it is hosted, has no reason or records a cost above zero.
- `motion.md` gives the render commands with an audio track and with PNG frames, which keep the
  video in `yuv420p`.

### Added
- `takesheet` skill: a router with four modes that work alone or together: `motion` (graphics
  drawn by code), `generate` (AI stills and video), `voice`, and `export` (assembly and one file
  per network). One intake round of at most
  three questions. One `takesheet.json` that records the brief, every shot, every take, every
  approval and every export.
- Rules that hold in every mode: a spend gate before any paid call, no resubmission after an
  unknown result, model facts looked up at run time, product shots from the real photo with the
  still approved first, on-screen text composed in the edit, a consent record before cloning a
  voice, AI-label reminders at export, and a list of declined requests.
- References: `take-sheet.md`, `spend.md`, `motion.md`, `generate.md`, `prompt-craft.md`,
  `voice.md`, `export.md`, `platforms.md` (figures read on 2026-12-03, each with its source) and
  `models.md` (a dated list of model families and licences).
- Eight scripts with no dependencies: `check-sheet.mjs`, `presets.mjs`, `check-export.mjs`,
  `captions.mjs`, `shot-prompt.mjs`, `cost.mjs`, `check-consent.mjs` and `qc-media.mjs`.
- `agents/takesheet-reviewer.md`: a Claude Code subagent that reviews a production before money
  is spent or a file is posted. It cannot generate or approve.
- An example reel built with Remotion for an invented brand, rendered in 9:16, 1:1 and 16:9.
  The vertical one is also in Portuguese and Spanish. Source, media and the output of the pack's
  checks are in `docs/showcase/`.
- A photoreal product film (`docs/showcase/ultra-realistic/`, `docs/showcase/media/vesper-film-9x16.en.mp4`):
  four generated takes of an invented ring, with the take sheet and the prompts.
- Six more photoreal films for invented brands in other trades (`docs/showcase/films/`,
  `docs/showcase/media/`): a beach guesthouse, a face serum, a coffee roaster, a running shoe, a
  perfume and a fire restaurant, four narrated in Portuguese and two in English. Each has its
  take sheet, prompts, first frames and captions. The video takes are not in the
  repository.
- A silent loop of the seven films at the top of the README (`docs/showcase/media/films.gif`),
  cut by `docs/showcase/reel/src/Showreel.tsx`.
- Unit tests for every script and a benchmark suite of 16 cases in English, Portuguese and
  Spanish, with the results of each run.
