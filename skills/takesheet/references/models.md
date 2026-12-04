# Models: a dated starting list, and how to look one up

**Read on 2026-12-03. This list ages in months.** During 2026 one major video API was shut down,
another maker retired its preview model ids, and a speech API announced the retirement of three
models. Use this file to know which names to look for. Never copy an id, a price or a limit from
it into a call or an estimate.

## Look it up in this run

Before any estimate or call:

1. The list. Read the provider's current model list: its models page, its list endpoint, or
   the aggregator's catalogue. Confirm the model still exists and copy the id exactly.
2. The schema. Read the model's parameters: accepted durations, resolutions, aspect ratios,
   how references and first and last frames are passed, whether audio can be turned off. Each
   model declares its own allowed values; a value that worked on another model may be rejected.
3. The price. Read the price and its unit (per second of video and resolution, per image, per
   character or per second of audio), any minimum per request, and what a failed job costs.
4. The terms. Commercial use, any revenue ceiling or excluded territory, required credit,
   whether real faces are accepted as input, whether outputs carry a watermark.
5. Record it. `model_checked_at` on the take, `rates_checked_at` and `rates_source` in the
   cost request. `cost.mjs estimate` refuses prices with no date or older than 14 days.

If you cannot read those pages in this run, ask the user to paste the model id and the price
from their account, and record that the user supplied them.

## Where one key reaches many models

Aggregators resell many makers' models behind one account. As read on 2026-12-03: fal.ai,
Replicate, OpenRouter (which now lists video models), the Runway API (which resells several
makers' models, priced in credits) and Higgsfield. Each has its own way to submit a job and then
poll or receive a webhook; read its documentation. A reseller's price is not the maker's price.

For orders of magnitude only: on the one price table read in full (a reseller's), hosted video ran
from about 0.07 to 0.68 US dollars per generated second depending on model and resolution, which
put a 10 second clip at 1080p on the most expensive model near 7 dollars. That is a snapshot of
one table on one day. It is here so that nobody assumes a take is free, not to price a job.

## Hosted video

| Family (maker) | Seen on the maker's page | Notes |
|---|---|---|
| Seedance 2.5 (ByteDance) | Text, first frame, first and last frame, many references; native audio that can be turned off; up to 4K | Whether real faces are accepted as input: not confirmed |
| Kling 4.0 | Text, image, keyframes, references; native audio with speech in several languages; up to 4K | No negative-prompt parameter. Do not resubmit while a job is pending; download links expire |
| Gemini Omni Flash 1.2 (Google) | References, first and last frame, multi-turn edits; native audio | Rejects images of certain recognisable people. Every video carries an invisible SynthID mark. No negative-prompt field |
| FLUX 3 Video (Black Forest Labs) | Text, image with timed keyframes, continuation; audio on by default and switchable | |
| MiniMax H3 | Text, first and last frame, references; native audio | Weights also published, under a licence with conditions (below) |
| Luma Ray 3.2 | First and last frame, keyframes | |
| Runway Gen-4.5 | Image to video, text to video | Duration, resolution and audio: not confirmed on Runway's page |
| Wan 3.0 (Alibaba) | Announced with long clips and several input types | Model id and limits: press only, not confirmed |

**Retired, do not route to them:** OpenAI's Sora 2 models and Videos API were shut down on
2026-09-24 with no direct replacement. Google's `veo-3.1-*-preview` ids were shut down on
2026-10-22. Names that appear only on third-party leaderboards were left out.

## Open-weight video

| Model | Licence of the weights | Commercial use |
|---|---|---|
| LTX-2.5 (Lightricks) | LTX community licence | Free below a yearly revenue ceiling stated in the licence; paid above it |
| MiniMax H3 | MiniMax H3 community licence | Excludes several territories, sets a revenue ceiling, requires showing the model name in a commercial product, forbids using outputs to improve another model |
| Wan 2.2 | Apache-2.0 on the code repository | Licence of each weight file: not checked |
| HunyuanVideo | Not read | **Not confirmed** |

Local video on a laptop is experimental. The only report read for a 24 GB Apple Silicon machine is
a community conversion of LTX-2.5 at low resolution; this pack did not test it. Do not promise it.

## Images for the first frame

| Family (maker) | Notes |
|---|---|
| Nano Banana 2.1 (Google) | Many reference images; every image carries SynthID |
| GPT Image 2.5 and 2.6 (OpenAI) | Several reference images in edits |
| FLUX 3 Image (Black Forest Labs) | No negative-prompt field. An open-weight variant (Klein) exists under its own licence, whose commercial terms were not read: **not confirmed** |

## Speech: hosted

| Service | Notes |
|---|---|
| ElevenLabs | Several multilingual models; Portuguese and Spanish listed; priced per character. Its use policy forbids cloning a living person's voice without explicit informed consent, using a minor's recording, and imitating candidates or elected officials |
| OpenAI | `tts-1`, `tts-1-hd` and `gpt-4o-mini-tts` are deprecated and will be shut down on 2027-01-06; the page points to a newer model. Requires telling listeners the voice is AI-generated, and a consent recording for a custom voice |

Other hosted speech services appear on third-party leaderboards only and were left out.

## Speech: local

| Model | Licence of the weights | Commercial use | Portuguese and Spanish | Cloning |
|---|---|---|---|---|
| Kokoro-82M | Apache-2.0 | Yes | Ready-made voices for both; the model's own notes warn that languages other than English can be weaker | No |
| Chatterbox Multilingual (Resemble AI) | MIT | Yes | Both, with dedicated fine-tunes | Yes. Marks every output with an inaudible watermark |
| Qwen3-TTS | Apache-2.0 | Yes | Both | Yes, from a few seconds; a variant designs a voice from a description |
| XTTS-v2 (Coqui) | Coqui Public Model Licence | **Not confirmed**; the model card does not say | Both | Yes |
| F5-TTS | CC-BY-NC-4.0 | **No. Non-commercial** | Not confirmed | Yes |
| OmniVoice | CC-BY-NC | **No. Non-commercial** | Many languages claimed | Yes |

A non-commercial model is never a default and never voices a commercial piece. How each of these
sounds in Brazilian Portuguese or Spanish was not listened to or measured by this pack.

On Apple Silicon, `mlx-audio` (MIT) runs Kokoro, Qwen3-TTS and Chatterbox. Installing it and
downloading weights is the user's decision.

## Transcription

Only needed when speech came from a recording with no script: Whisper, whisper.cpp,
faster-whisper (all MIT) and WhisperX (BSD-2-Clause).

## Sources

Makers' model and API pages, model cards and licence files, read on 2026-12-03. Third-party
leaderboards were used only to know which names to look up. Links are in the pack's `CREDITS.md`.
