# How takesheet works

English | [Português](how-it-works.pt-BR.md) | [Español](how-it-works.es.md)

## One record for the whole job

A video for social media passes through several hands: someone writes the script, something
generates or draws the pictures, a voice is recorded or synthesised, an editor cuts it, and a
file per network goes out. With an agent in the loop, each of those steps can also cost money or
go wrong without anyone noticing.

takesheet puts all of it in one file, `takesheet.json`:

```json
{
  "takesheet": 1,
  "project": "kettle-launch",
  "brief": { },
  "shots": [ ],
  "voice": { },
  "exports": [ ],
  "spend": { }
}
```

`brief` says what the piece is for and what may be claimed. `shots` lists every shot and, under
each, every take that was tried, kept or rejected. `voice` says who or what speaks. `exports`
lists each file to deliver. `spend` holds every approval the user gave and points to a log of
what was charged. A job can stop after any step and be picked up later from this file.

The name comes from film sets, where a sheet records each take of each shot and which one was
circled.

## Four modes, one skill

```mermaid
flowchart TD
    A[Request] --> B{A video or voice job?}
    B -- no --> C[Answer normally]
    B -- yes --> D[Pick the modes and write the take sheet]
    D --> M[motion: draw it in code]
    D --> G[generate: stills first, then video]
    D --> V[voice: script, speech, captions]
    M --> E[export: one file per network]
    G --> E
    V --> E
    G -. paid call .-> S{Cost shown, user said yes?}
    V -. paid call .-> S
    S -- no --> X[Stop and say what was not made]
    S -- yes --> L[Run it and log the charge]
    E --> H[Checks, label reminders, hand-over]
```

| Mode | What it covers | Needs |
|---|---|---|
| `motion` | Titles, product reels, charts and explainers drawn by code | Node and a browser |
| `generate` | AI stills and video, including photoreal product shots | A key for a provider, or a local model |
| `voice` | Narration script with timings, speech, captions | Nothing for the script and captions; a service or a local model for speech |
| `export` | Assembly, a file per network, safe zones, media checks, label reminders | Nothing for the plan checks; ffmpeg for the media checks |

Each mode works alone. Someone who only wants captions gets captions. Someone with no key and
nothing installed still gets the motion mode and everything that is planning: the brief, the
script with timings, the shot list, the prompts, the export plans and the checks. The skill then
says what it could not do.

### Why one skill and not four

The four modes are reference files of a single skill, not four skills. The reasons:

- The rules that matter most are shared. The spend gate, the product rules and the refusals
  apply whichever mode is running. In one skill they are stated once and are always loaded with
  it. Split across four skills, a request that triggered only the voice skill would run without
  the money rules unless they were copied into each, and four copies drift.
- The scripts are shared. `check-sheet.mjs` validates the whole take sheet and `cost.mjs` serves
  both generation and speech. One skill folder has one `scripts/` folder.
- A host decides whether to load a skill from its description. One description that covers
  "video, reel, voice-over, captions, export" is a single decision. Four overlapping
  descriptions make the host choose among near-duplicates.
- The cost is context, and the router keeps it small. `SKILL.md` is under 200 lines. Each mode's
  detail sits in its own reference file and is read only when that mode is in play.

## What is enforced, and by what

Some rules are checked by a script. Others are instructions that only the agent can follow. The
difference matters, so here it is.

| Rule | A script checks it | Only the agent can follow it |
|---|---|---|
| No paid job without an approval for that model | `check-sheet.mjs`: a submitted take needs a complete approval, and so does hosted speech | Actually waiting for the yes before calling |
| Prices carry a date and a source | `cost.mjs estimate` refuses undated prices, prices older than 14 days and an empty or zero price, and never adds two currencies together | Reading the real price page |
| No blind resubmission | `cost.mjs log` refuses a new job for a shot whose last job is `unknown` | Asking the provider whether the job exists |
| Still first | `check-sheet.mjs`: no submitted video take without an approved still | Comparing the still with the photo |
| The product did not change | `check-sheet.mjs`: an approved take must be marked `match` | Looking at the frames. No script here sees pictures |
| Text is composed in the edit | `shot-prompt.mjs` flags quoted words, prices, percentages and label or logo terms in a prompt; `check-sheet.mjs` requires `layer: "edit"` | Keeping a brand name written without quotes out of the prompt: the lint does not catch it |
| Consent before cloning a voice, dubbing or lip-sync | `check-consent.mjs` checks the record and the hash of the evidence file it names; `check-sheet.mjs` runs the same check on the record the sheet names | Whether the consent is real |
| Safe zones | `check-export.mjs`, from the layout boxes | Declaring boxes that match what is drawn |
| The file is what the plan says | `qc-media.mjs`, when ffprobe is present | Nothing, when it is absent: the skill says the file was not inspected |
| AI labels | `check-export.mjs` prints the reminder per network | The person posting applies the label |

## Money

Before any paid call the agent fills a small request (provider, model, unit price, quantity,
retries, the date and page the price came from) and runs `cost.mjs estimate`. The script has no
prices of its own. It prints the list with an expected total and a worst case for each
currency, rounded up to the cent, and ends with:

```text
Reply yes to approve exactly this list. A key in the environment is not an approval.
```

The yes covers that list only. Each job, failed ones included, gets a line in a JSONL log, and
`cost.mjs total` compares the log with what was approved.

A dropped connection leaves a job in an unknown state. The log refuses a new job for that shot
until the old one is recorded with its real status, or as checked and missing. The point is to
avoid paying twice for one clip.

## Product truth

For a product, the skill treats a generated clip as a risk to manage:

1. The work starts from the user's real photos and a written list of what may never change.
2. Each shot gets a still made from a photo. The user approves it next to the photo.
3. Only then is the still animated, with a prompt that describes movement and nothing else.
4. Frames from each take are compared with the photo. A take that changed the product is
   rejected and stays in the record as rejected.
5. Names, prices, logos and legal lines are added in the edit.
6. The last product beat is the real photo or an approved take.

`shot-prompt.mjs` builds each prompt from named parts and flags the common mistakes: praise
words that describe nothing, "no this, no that" phrasing for models with no negative prompt,
"same as before", and text a model would have to draw: words in quotes, prices, and label or
logo terms. A brand name written without quotes gets past it.

## Platform figures

Every limit in `presets.mjs` carries the page it came from and the date it was read
(2026-12-03). Where a network publishes no figure, the preset says so: either the item is in an
`unconfirmed` list, or the number is marked as a takesheet default. The vertical safe zone, for
example, is Meta's published figure for Reels ads, applied by default to other vertical
placements and labelled that way.

## What takesheet is not

- It is not a renderer, an editor or a model. It directs the tools the user has.
- It holds no keys and has no account, telemetry or update check.
- Its model list is a dated list of names. It is not a recommendation engine and it has no prices.
- Its checks cover structure, numbers and records. Whether a picture looks right is judged by
  people, and by the agent when it can see images.

See [benchmarks.md](benchmarks.md) for how the skill was measured and what the numbers do not
show, and [the examples](showcase/README.md) for what the pack produced.
