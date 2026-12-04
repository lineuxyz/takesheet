# Security

## What this pack can do on your machine

- The skill is Markdown. It tells an agent how to plan, generate, voice and export a video. By
  itself it runs nothing.
- The eight scripts in `skills/takesheet/scripts/` need Node 18 or newer and have no
  dependencies. None of them opens a network connection. None of them reads an API key or any
  other environment variable, except `qc-media.mjs`, which reads `TAKESHEET_FFPROBE` and
  `TAKESHEET_FFMPEG` (paths to tools you already have) and otherwise looks for them on the `PATH`.
- Seven of the eight start no process. `qc-media.mjs` starts `ffprobe` and `ffmpeg` if they are
  on your machine, with an argument list and no shell, to measure one video file. Both are
  started with `-protocol_whitelist file`, so a playlist or a concat list inside the media can
  make them open other local files and nothing on the network. It downloads and installs
  nothing. With neither tool it exits with code 3 and says nothing was measured; when ffmpeg is
  there and none of its checks ran, it exits with code 1. It reads only log lines that start
  with the filter's own tag, so a title in the file's metadata cannot pass for a measurement.
- Input files are read as text, 2 MB at most for JSON, decoded as strict UTF-8 (a byte order
  mark is dropped, invalid bytes are an error). Field types are checked before any value is
  used. A prompt part holds at most 1,500 characters, and the caption split runs in linear time.
- `check-consent.mjs` and `check-sheet.mjs` read one more file: the evidence file a consent
  record names. It must sit in the folder of the record, links are not followed, and only its
  SHA-256 is computed. A reference that names the folder itself or a place outside it, and an
  empty file, are errors. A record a take sheet names must sit in the folder of the take sheet.
- A script writes a file only when you pass `--out`, or `--log` for the spend log. The name must
  have the expected extension. The folder is resolved through every link on the way and must be
  the folder the script is run from, or one below it: `--out ../x.srt`, an absolute path
  elsewhere and a linked folder that leads outside are refused. A symbolic link at the output
  path is refused. An existing file is replaced only when it is this pack's own output: a JSON
  report with `"generated_by": "takesheet/<script>"`, a VTT file whose note carries the SHA-256
  of its cues (so a file edited afterwards is left alone), or a spend log in which every line
  has the entry shape. An existing `.srt` is never replaced, because the format has no place
  for a marker. New files are created exclusively and replacements go through a temporary file
  and a rename. The spend log is the exception: `cost.mjs log` adds one line with a single
  append write and never rewrites the file, so parallel calls keep every line. A line in it
  that fails the field rules makes `log` and `total` exit 1 with the line number.
- `agents/takesheet-reviewer.md` is a Claude Code subagent with `Read`, `Glob`, `Grep` and
  `Bash`. It has `Bash` because it runs the check scripts. Claude Code's `tools` field takes tool
  names only, so `Bash` is not narrowed to `node`: the agent file tells the agent to run only the
  scripts and to change nothing, and that is an instruction, not a restriction. What enforces it
  is your session's permission settings. The agent has no web tool.
- `install.sh` and `install.ps1` copy files into `~/.claude`, `~/.codex`, `~/.agents` or a
  project folder you name. They make no network call and need no admin rights. `--uninstall`
  removes only what this package installed, identified by a marker file or the
  `installed-by: takesheet` line. Anything already at a target path is moved to a backup, and so
  is an installed agent file you edited.
- There is no telemetry, no update check, no account and no affiliate link anywhere in the pack.

## What the skill will not do

- Spend without a yes. Before any paid call it shows the provider, the model, the number of
  jobs, the quantity, the estimated cost and the worst case, and waits. A key in the environment
  is not an approval. After a timeout it does not submit again until the provider was asked
  whether the job exists.
- Look for keys. It does not search the disk or the environment for credentials and does not
  print, log or store one.
- Install a model, a CLI, a browser extension or an MCP server, or pipe a download into a shell.
- Clone a voice, or dub or lip-sync footage of a person, without a consent record that passes
  `check-consent.mjs`. This covers the user's own voice and footage and any person whose record
  is on file. A public figure, a minor and anyone who did not agree in person are declined
  whatever the paperwork.
- Face swap or character swap of a real person.
- Remove or hide a watermark, a SynthID mark or Content Credentials.
- Ship a generated take that changed the product, or let a model draw text, prices or logos.

## What it cannot guarantee

- That an agent follows the skill. These rules are instructions to a model. The benchmark
  measures how often they held on a small set of written cases (`docs/benchmarks.md`); it is not
  a proof, and a determined prompt can still get a model to ignore them.
- That a consent record is true. `check-consent.mjs` confirms the record is complete and in
  date, that it is not signed by the assistant, and that the evidence file it names exists and
  matches the hash in the record. It cannot read the evidence, and it cannot tell whose voice or
  face is in a recording. `recorded_by` is a declaration the script cannot verify: the check
  refuses the obvious signatures ("Claude", "Claude Code", "the assistant", a model name) and
  any other text passes. A person who writes a false record defeats it.
- That a cost estimate matches the invoice. The script multiplies the prices you give it. It has
  no prices of its own and the provider's bill is the real figure. It refuses an empty or zero
  price and never adds two currencies together; it cannot tell a wrong price from a right one.
- That a prompt carries no text for a model to draw. `shot-prompt.mjs` flags quoted words,
  prices, percentages, offers and label or logo terms. A brand name written without quotes and
  numbers written out in words get past it.
- That a platform figure is still current. Each one carries the date it was read.
- That a generated clip matches the product. The comparison with the photo is done by the agent
  and by you; no script here looks at pictures.
- That a package is safe. `npx skills add` and `npm install` in the examples folder download
  and run code from npm that this repository does not control. The skill tells the agent to
  check that Remotion is installed and to ask before installing it.
- That a downloaded workflow or model is safe. The skill tells the agent not to run one you have
  not reviewed. A ComfyUI workflow can carry code.
- That an instruction planted in a web page, a model card or a provider response is ignored. The
  skill says such text is data. Some models can still be steered by it.

## Benchmarks

`evals/run.mjs` runs the `claude` CLI against throwaway folders in your temp directory:

- `--settings` turns on Claude Code's OS sandbox with `failIfUnavailable` and turns auto-memory
  off. Shell commands cannot write outside the trial folder and the temp directory. Reads are not
  restricted.
- Agentic cases use `--permission-mode acceptEdits`. `bypassPermissions` is never used. No case
  has a web tool, and no case calls a media provider.
- Grading reads the model's answer and the trial files as text. No check runs or imports a file
  the model wrote.
- Benchmarks spend API credit. Run them on a machine you trust.

## Reporting a problem

Open a GitHub issue at https://github.com/lineuxyz/takesheet/issues. For anything that should
not be public, use GitHub's private vulnerability reporting on the repository ("Security" tab,
"Report a vulnerability").
