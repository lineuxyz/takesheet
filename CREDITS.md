# Credits

This pack was written after reading the projects and pages below on 2026-12-03. From each one it
took ideas and the lesson of what went wrong; it took no text, prompt, code, workflow or asset.
The skill, the references, the agent, the scripts and the example reel are new work.

Because nothing was copied or adapted from an Apache-2.0 project, the pack ships no `NOTICE`
file: there is no third-party material in it to give notice of. The sources are credited here
instead, with what each one taught.

Licences were read in each repository's `LICENSE` file unless a line says otherwise. Stars are
from the GitHub API on 2026-12-03. Sources were cloned and read; none of their scripts,
installers or hooks was run, and no model weights were downloaded for that reading. The one model
used later, for the narration of the example reel, is listed at the end of this file.

Many of these repositories are weeks old: a community challenge that opened on 2026-10-16
produced most of the open "studio" projects. Stars gathered in a two-week contest say little
about use, so the list says what was read in each, not how popular it is.

## Projects that shaped the pack

### heygen-com/hyperframes

- https://github.com/heygen-com/hyperframes. Apache-2.0. 95,276 stars.
- What it is: a framework that renders HTML and CSS animation to video, with a set of agent skills.
- Ideas used: a render contract made of rules a command can check, each violation with a line
  that says how to fix it; a safe zone treated as a lint rule; caption rules stated as numbers
  (short groups, one on screen at a time, each leaving on its own end time, no caption at zero);
  a short entry skill with reference files read on demand.
- Done differently: our safe-zone figures come from the networks' own pages where one exists and
  are labelled as a default where none does; theirs are the project's own.
- Not carried over: usage telemetry that runs unless the user objects; the instruction not to
  offer prices or cheaper options; prompts to sign in to the vendor's service.

### jamiepine/voicebox

- https://github.com/jamiepine/voicebox. MIT. 61,751 stars.
- What it is: a local voice studio with several speech engines.
- Ideas used: a table that separates the licence of the code from the licence of the model
  weights and states commercial use yes or no; a short responsible-use statement; the plain
  admission that software cannot verify whose voice is in a recording.

### digitalsamba/agent-video-toolkit

- https://github.com/digitalsamba/agent-video-toolkit. MIT. 2,947 stars.
- What it is: Remotion templates, agent skills and Python tools for video production.
- Ideas used: a word budget of 2.5 words a second with numbers and acronyms counted as longer;
  the list of media checks (black for half a second, no motion for three seconds, an empty first
  frame, loudness against a target, true peak); writing a receipt for every paid job.
- Not carried over: a watermark-removal tool; installers piped from the network into a shell.

### Orkas-AI/Orkas-VideoStudio

- https://github.com/Orkas-AI/Orkas-VideoStudio. MIT. 493 stars.
- What it is: a CLI, an MCP server and agent skills for video.
- Ideas used: a credential is not an authorisation to spend, and an approval names provider,
  model, purpose, limits and estimated cost; an unknown network failure does not allow a
  resubmission; product fidelity rules (start from the real image, pin first and last frame,
  never trust generated text, show the real product at the main moment, compare frames with the
  photo and stop after a set number of tries); exact offer text lives in an editable layer;
  technical success does not certify what the picture looks like.
- Lesson from its issue #52: installed skills named commands that did not exist. Every command in
  this pack's skill is exercised by a test or was run for the example.

### fal-ai-community/skills

- https://github.com/fal-ai-community/skills. MIT. 291 stars.
- What it is: agent skills around one media aggregator.
- Ideas used: the order of a commercial prompt (the product as it is, its role, scene, light,
  camera, composition, tone, then what must be preserved), which is the basis of the named prompt
  parts in `shot-prompt.mjs`; never invent an endpoint id, read the schema and the price first;
  photorealism from concrete photographic facts in place of prestige adjectives; for jewellery,
  a macro lens, dark cards and controlled highlights; no claims the user did not supply.
- Lesson: its fixed model lists were already a generation behind. This pack looks models up at
  run time and dates its own list.
- Not carried over: a CLI installed by piping a download into a shell, with auto-update; routing
  that picks a paid endpoint from the prompt text.

### mojomast/open-higgsfield-skills

- https://github.com/mojomast/open-higgsfield-skills. MIT for its own text and scripts;
  third-party workflows keep their own licences. 106 stars.
- What it is: an orchestrator skill and 36 skills over open-weight models.
- Ideas used: one resumable JSON manifest that records every attempt, which became the take
  sheet; an approved still before any video; hard caps on attempts that stop and are recorded;
  measured numbers outrank a description; an intake with recorded defaults and at most three
  questions; marking what was not verified as unverified; captions from the script when the
  speech came from the script.
- Not carried over: character-swap and lip-sync skills; any of its copied workflows.

## Also read

| Project | Licence | Stars | What it taught |
|---|---|---:|---|
| [remotion-dev/skills](https://github.com/remotion-dev/skills) | no licence file in the mirror; the source is under the Remotion License | 8,696 | A minimal router skill; re-read files the user changed before editing; always pass the composition id. Ideas only |
| [neuregex/freefield](https://github.com/neuregex/freefield) | MIT | 1,908 | A per-model table of licence and memory; an identity lock repeated in every product prompt |
| [elevenlabs/skills](https://github.com/elevenlabs/skills) | MIT | 603 | What a vendor's speech skills cover, and that they say nothing about consent for cloning, which this pack therefore states itself |
| [wide-trace/open-higgsfield](https://github.com/wide-trace/open-higgsfield) | no licence | 7,581 | Each model declares its own allowed parameters. Ideas only |
| [debpalash/VoiceStudio](https://github.com/debpalash/VoiceStudio) | AGPL-3.0 | 122,209 | Its default model has non-commercial weights, which is why this pack flags such models. Ideas only |

Read and set aside because they package what this pack refuses (character swap or face swap of
real people): D3voz/openjutsu and hypit-ai/hypit.

## Pages the references rely on

Prompting guides, read on 2026-12-03:

- Kling: https://kling.ai/quickstart/kling-4-model-user-guide
- Black Forest Labs: https://docs.bfl.ai/guides/prompting_unified_technical.md,
  https://docs.bfl.ai/guides/prompting_video_text_to_video.md,
  https://docs.bfl.ai/guides/prompting_video_image_to_video.md,
  https://docs.bfl.ai/guides/usecases_editing_product_consistency.md,
  https://docs.bfl.ai/guides/usecases_t2i_product_mockups
- Lightricks: https://docs.ltx.io/open-source-model/usage-guides/prompting-guide
- Google DeepMind: https://deepmind.google/models/gemini-omni/prompt-guide/
- Runway: https://help.runwayml.com/hc/en-us/articles/48324313115155-Image-to-Video-Prompting-Guide
- Seedance: read from a copy hosted at
  https://higgsfield.ai/enterprise-help-center/platform/seedance-prompt-guides, not from
  ByteDance's own page. Unconfirmed at the original source.

Model, licence and policy pages, read on 2026-12-03:

- https://docs.byteplus.com/docs/en/modelark/seedance-2-5.md
- https://kling.ai/document-api/api/usage-guide/kling-4-0.md
- https://aistudio.google.com/docs/omni and https://aistudio.google.com/docs/image-generation
- https://docs.bfl.ai/flux_3/flux3_video
- https://huggingface.co/MiniMaxAI/MiniMax-H3 and its `LICENSE`
- https://huggingface.co/Lightricks/LTX-2.5
- https://docs.agents.lumalabs.ai/guides/video-generation
- https://docs.dev.runwayml.com/guides/pricing/
- https://developers.openai.com/api/docs/guides/video-generation,
  https://developers.openai.com/api/docs/guides/text-to-speech and
  https://developers.openai.com/api/docs/guides/image-generation
- https://elevenlabs.io/docs/overview/models and https://elevenlabs.io/use-policy
- https://huggingface.co/hexgrad/Kokoro-82M, https://huggingface.co/ResembleAI/chatterbox,
  https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base, https://huggingface.co/SWivid/F5-TTS,
  https://huggingface.co/coqui/XTTS-v2
- https://github.com/Blaizzy/mlx-audio
- https://fal.ai/docs, https://replicate.com/docs/reference/mcp,
  https://openrouter.ai/docs/features/multimodal/video-generation, https://docs.higgsfield.ai/

Platform pages behind every figure in `presets.mjs` are listed in that script's `sources` block
and in `skills/takesheet/references/platforms.md`. Provenance and law:
https://spec.c2pa.org/specifications/specifications/2.2/explainer/Explainer.html,
https://artificialintelligenceact.eu/article/50/ (an unofficial site that reproduces the text),
https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm.

Third-party leaderboards (Artificial Analysis) were used only to learn which model names to look
up. No fact in the pack rests on them.

## What the example reel uses

- [Remotion](https://github.com/remotion-dev/remotion) 4.0.548, under the Remotion License: free
  for individuals, for companies of up to 3 people and for non-profits; a paid licence above
  that. It is a dependency of the example in `docs/showcase/reel/`, not of the skill or its
  scripts, and none of its code is in this repository.
- [Cormorant Garamond](https://github.com/CatharsisFonts/Cormorant) and
  [Jost](https://github.com/indestructible-type/Jost), both under the SIL Open Font License 1.1,
  installed through the `@fontsource` packages. The font files are not in this repository; they
  are embedded in the rendered video frames as shapes.
- React 19 (MIT).
- [Kokoro 82M](https://huggingface.co/hexgrad/Kokoro-82M), in the conversion published as
  `mlx-community/Kokoro-82M-bf16`: Apache-2.0, as read from the model card metadata. Its stock
  voices `bf_emma`, `pf_dora` and `ef_dora` speak the narration. The weights were downloaded
  after the maintainer approved it and are not in this repository; the three WAV files they
  produced are.
- [mlx-audio](https://github.com/Blaizzy/mlx-audio) 0.6.9 (MIT) and misaki 0.9.4 ran the model.
  Neither is a dependency of the skill, and none of their code is in this repository.

## Tooling

The installer, the validator and the benchmark runner come from the shared kit used by the other
lineuxyz skill packs. The runner here was forked from the copy in the `trip-scout` pack.
