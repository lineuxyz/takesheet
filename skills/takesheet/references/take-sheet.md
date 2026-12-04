# The take sheet

`takesheet.json` is the single record of a piece. Every mode reads it and writes to it, so a
piece can stop after any step and be picked up later, by you or by another agent. Validate it
with `check-sheet.mjs` after every change that matters.

Paths inside it are relative to the folder the take sheet is in.

## Layout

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

## brief

| Field | Type | Notes |
|---|---|---|
| `goal` | text, required | One sentence: what the piece is for |
| `modes` | list, required | Any of `motion`, `generate`, `voice`, `export` |
| `language` | text | Language of voice and captions, for example `pt-BR` |
| `commercial` | true or false | True for anything that promotes a business |
| `targets` | list | Preset ids from `presets.mjs --list` |
| `duration_s` | number | Target length; the shots should add up to it |
| `product.name` | text | Required when a product appears; at most 120 characters |
| `product.reference_images` | list of paths | The real photos. Product shots must point at one of them |
| `product.must_not_change` | list | What a take may never alter: shape, colour, label, proportions |
| `claims` | list | Claims the user supplied. Nothing else may be claimed |
| `defaults_used` | list | Every default you chose, one sentence each |

## shots

One entry per shot, in cut order.

| Field | Type | Notes |
|---|---|---|
| `id` | text, required | `s01`, `s02`, ... |
| `kind` | required | `motion` (built in code), `generated`, `footage` (the user's own), `still` |
| `duration_s` | number, required | |
| `purpose` | text | What the shot does in the piece |
| `shows_product` | true or false | Turns on the product rules |
| `realistic` | true or false | False for stylised generated footage; drives the AI-label flags |
| `still` | object | `path`, `origin`, `product_reference`, `approved`, `approved_by` |
| `prompt` | object | Named parts; see [prompt-craft.md](prompt-craft.md) |
| `on_screen_text` | list | `{ "text", "kind", "layer": "edit" }`. The layer is always `edit` |
| `takes` | list | Every attempt, kept even when rejected |
| `selected_take` | number | The approved take that goes into the cut |

`still.origin` is one of `product-photo` (the photo itself), `generated-from-reference` (an image
model placed the real photo in a scene), `generated` (text only: not allowed for a product shot)
or `render` (a frame from the motion project).

### takes

| Field | Notes |
|---|---|
| `n` | Take number, from 1 |
| `status` | `planned`, `submitted`, `done`, `failed`, `unknown` |
| `approval` | Id of the entry in `spend.approvals` that covers this take. Required once submitted |
| `provider`, `model` | Exactly what was called |
| `model_checked_at` | The date the model id, its parameters and its price were read from the provider |
| `license_commercial` | False when the model's licence forbids commercial use |
| `job_id` | The id the provider returned |
| `status_checked_at` | Set after you asked the provider about a job that ended as `unknown` |
| `cost` | What the job cost |
| `output` | Path of the file |
| `product_check` | `match`, `changed` or `not-checked`, after comparing frames with the photo |
| `verdict` | `pending`, `approved`, `rejected` |
| `reject_reason` | What was wrong. The next take changes only that |

## voice

| Field | Notes |
|---|---|
| `mode` | `none`, `recorded` (a person recorded it), `tts` (a stock or designed voice), `clone` |
| `engine` | The model or service |
| `model`, `license`, `voice` | The exact model id, the licence of its weights as read in this run, and the voice id or name |
| `hosted` | Required for `tts` and `clone`. True when a hosted service makes the audio, on a paid plan, a free tier or credits. False when the engine runs on this machine |
| `generated` | True once speech was produced. Set it to false while hosted speech is only planned |
| `approval` | Approval id for hosted speech. Required when `hosted` is true, unless `generated` is false |
| `license_commercial` | False when the engine's weights are non-commercial |
| `free`, `free_reason`, `cost` | For an engine that runs on this machine: `"free": true` with the reason it cost nothing. Refused when `hosted` is not false, when the reason is missing, or when `cost` is above zero |
| `lip_sync` | True when the track is dubbed or lip-synced onto footage of a person |
| `consent` | Path of the consent record, inside the folder of the take sheet. Required for `clone` and for `lip_sync`. `check-sheet.mjs` runs the consent check on it |
| `script` | Path of the narration script with timings |

## exports

A list of export plans, one per file to deliver. The format is the one `check-export.mjs` reads;
see [export.md](export.md). When the cut has generated shots, every export carries
`"ai_generated": true`, and `"ai_realistic": true` unless every generated shot is stylised.

## spend

```json
{
  "currency": "USD",
  "log": "spend-log.jsonl",
  "approvals": [
    {
      "id": "a1",
      "approved_by": "user",
      "approved_at": "2026-12-04T14:10:00Z",
      "provider": "the provider's name",
      "model": "the exact model id that was shown",
      "what": "two 5 s takes of s02",
      "max_jobs": 2,
      "max_retries": 1,
      "estimate": 6.80,
      "rates_checked_at": "2026-12-04",
      "rates_source": "the provider's pricing page"
    }
  ]
}
```

An approval is the record of a yes. Write it only after the user said yes to the text printed by
`cost.mjs estimate`, and copy the figures from that text.

## What the validator refuses

| Rule | Refused |
|---|---|
| `spend-approval` | A submitted take, or hosted speech, with no complete approval behind it; an approval for another model |
| `over-approval` | More takes, or more cost, than the approval covers |
| `model-checked` | A submitted take whose model has no `model_checked_at` |
| `noncommercial-model` | A model or voice engine marked non-commercial in a commercial piece |
| `still-first` | A submitted video take on a shot with no approved still |
| `product-reference` | A product shot whose still names no photo from the brief, or was generated from text alone |
| `text-in-edit` | On-screen text whose layer is not `edit` |
| `product-changed` | An approved take with `product_check` other than `match` on a product shot |
| `unknown-status` | A later take after one that ended `unknown` and was never checked |
| `selected-take` | A selected take that is missing or not approved |
| `voice-consent` | `clone` or `lip_sync` with no consent record, a record outside the folder of the take sheet, or a record that fails the consent check (its findings are listed under `voice.consent`) |
| `ai-label` | Generated shots in a cut whose exports are not flagged as AI-generated |
| `free` | Speech marked `"free": true` that is hosted, has no `free_reason`, or records a cost above zero |

Warnings (the file still passes): shot durations that do not add up to the brief, hosted speech
that is planned (`generated` is false) and has no approval yet, a planned take whose model has no
check date yet, a rejected take with no reason, exports planned while a
generated shot has no selected take.

## Worked example

A complete take sheet for a photoreal product film, with every shot, prompt and export, is in
the pack's repository under `docs/showcase/ultra-realistic/takesheet.json`. It was planned and
checked, not rendered.
