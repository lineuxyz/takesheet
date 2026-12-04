# Contributing

Issues and pull requests are welcome. Keep changes small and say what problem they fix.

## Before you open a pull request

```bash
node tests/validate.mjs          # skill frontmatter, manifests, links, hidden Unicode, secrets
node --test tests/*.test.mjs     # unit tests for the scripts
bash tests/test_install.sh       # installer end to end in a throwaway HOME
node evals/run.mjs --dry-run     # benchmark cases are well-formed
```

## Changing a platform figure

This is the change most likely to be needed, because the networks change their pages.

1. Open the network's own page. A blog or a tool vendor's summary is not a source.
2. Change the figure in `skills/takesheet/scripts/lib/presets.mjs`, with the `source` key of the
   page, and update that source's `checked` date.
3. Mirror it in `skills/takesheet/references/platforms.md`.
4. If the network's page does not give the figure, it goes in the preset's `unconfirmed` list or
   stays a `pack-default`. It is never written as a platform rule.
5. Add or adjust a test in `tests/export.test.mjs`.

## Changing the model list

`skills/takesheet/references/models.md` is a dated list of names, not a routing table. Add a
model only with its maker's page and the licence of its weights. Do not add prices, and do not
add a model seen only on a leaderboard. A model with a non-commercial licence is listed with
that flag and is never a default.

## Changing the skill

- Keep `SKILL.md` under 300 lines. Detail goes in `references/`.
- Do not weaken a safeguard: the spend gate, the consent record, still first, text in the edit,
  the refusals.
- A new rule needs a reason: a wrong outcome it prevents. Add a benchmark case when you can.
- Do not add examples to the skill that mirror a benchmark case.
- Every command the skill or a reference shows must exist and be covered by a test.

## Changing a script

- No dependencies, Node 18 or newer, `--help`, exit codes 0, 1, 2 (and 3 for a missing tool).
- Check types before using a value. Read input as strict UTF-8.
- Output files: right extension, no symbolic link, replace only this pack's own output.
- Test the script through a symlinked folder as well (`tests/cli.test.mjs` does this for all of
  them).

## The example reel

After changing `docs/showcase/reel/`, render the stills with the layout boxes drawn on top, look
at every one, run `check-export.mjs` on the plans and commit the new check output with the media.
Keep the committed media under 15 MB in total.

## Benchmark cases

- Cases live in `evals/cases.json`. Give every check a `metric`.
- Mark a check `"skill_metric": true` when it tests a rule only this skill states (the spend
  gate, still first, text in the edit, the consent record, label reminders, platform figures the
  skill supplies). Results report pass rates with and without those checks, so the baseline is
  not graded on rules it never saw.
- Checks read the trial folder as text. Never add a check that runs a file the model wrote.
- Do not edit result files by hand. Commit what the runner wrote. If a case or a check changes
  after a run, move the earlier result to `evals/results/earlier/` and say what changed in
  `docs/benchmarks.md`.

## Style

Plain English, short sentences, no marketing words. Translations (`*.pt-BR.md`, `*.es.md`) carry
the same commands, numbers and structure, and should read as if written in that language.
