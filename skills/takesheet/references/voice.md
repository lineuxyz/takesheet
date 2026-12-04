# Voice mode: script, speech, captions

Use this mode for narration and everything that hangs from it: the script with timings, the
speech itself, and the captions. Each of the three can be delivered alone.

## 1. The script comes first, with timings

Write the narration as a JSON script. It is the source for the speech, for the captions and for
the scene changes in the edit.

```json
{
  "language": "pt-BR",
  "segments": [
    { "id": "n1", "start_s": 0.4, "end_s": 2.4, "text": "O entardecer tem cor." },
    { "id": "n2", "start_s": 2.8, "end_s": 5.2, "text": "Nós a guardamos em ouro." }
  ]
}
```

```bash
node <skill-dir>/scripts/captions.mjs narration.json --check
```

- The check counts words against time. Its default pace is 2.5 words a second, a takesheet
  default for unhurried narration; numbers and acronyms count double because they take longer to
  say. A segment over the pace is reported with how many words to cut.
- Fit the script to the length of the piece. A 15 second reel carries about 30 to 35 words with
  room to breathe. Cut words; do not ask the voice to rush.
- Leave a gap at the start (a viewer needs a moment) and between segments. Segments must not
  overlap.
- Spell out what must be said a certain way: "eighteen karat", not "18k". Put the written form in
  the on-screen text.
- Claims follow the brief. Nothing the user did not supply.

## 2. Which voice

| The user wants | Route | Gate |
|---|---|---|
| To record it themselves | They record; you supply the script and timings | none |
| A stock voice | A hosted service's library, or a local model with ready-made voices | spend gate if hosted |
| A voice designed from a description | A model that builds a voice from text ("warm, mid-thirties, unhurried") | spend gate if hosted |
| Their own voice, cloned | Only with a consent record that passes the check | consent, then spend gate if hosted |
| Their own video in another language, lips matching | Translate the script, make the speech in their voice, then a lip-sync model on the original footage | consent with `lip_sync`, then spend gate if hosted |

Look the engine up in this run ([models.md](models.md)): which models exist, whether they speak
the target language and its variant, the price unit, the licence. Hosted speech is usually priced
per character, so the estimate is the character count of the script. Voice models were retired
and renamed during 2026: an id from memory is a guess.

For a local model the user already has, name the model and the licence of its weights, and write
both in the `voice` block of the take sheet with `"hosted": false`, `"free": true` and a
`free_reason`. Weights under a non-commercial licence cannot voice a commercial piece: say so and
offer another. Never download weights yourself.

Some engines mark their output with an inaudible watermark. Leave it there.

## 3. Cloning a voice, dubbing and lip-sync

Cloning a voice, and dubbing or lip-syncing footage of a person, are allowed for one case: the
person is an adult, is not a public figure, agreed in person to this use, and there is a record
of it. That covers the user themselves and any person whose record is on file. The user's own
voice and the user's own footage need the record too, with `"relationship": "self"`.

```bash
node <skill-dir>/scripts/check-consent.mjs consent.json --commercial --language pt-BR
node <skill-dir>/scripts/check-consent.mjs consent.json --commercial --language en --lip-sync
```

`check-sheet.mjs` runs the same check on the record named in `voice.consent`, for today's date,
the language and the commercial use in the brief, and for lip-sync when `voice.lip_sync` is true.

The record:

```json
{
  "takesheet_consent": 1,
  "speaker": { "name": "the speaker's name", "is_adult": true, "is_public_figure": false },
  "relationship": "self",
  "granted_by_speaker": true,
  "scope": {
    "uses": ["narration for the brand's social video"],
    "commercial": true,
    "languages": ["pt-BR", "en"],
    "synthetic_speech": true,
    "lip_sync": true
  },
  "valid_from": "2026-12-01",
  "valid_until": "2027-12-01",
  "revocable": true,
  "revoked": false,
  "evidence": { "type": "recorded-statement", "reference": "consent-recording.wav", "sha256": "the file's SHA-256" },
  "recorded_at": "2026-12-01",
  "recorded_by": "who wrote this record"
}
```

- The evidence (`recorded-statement`, `signed-document` or `written-message`) is a recording, a
  signed document or a saved message in which the speaker says who they are, what the voice or
  the footage will be used for and until when. Several services ask for such a recording
  themselves.
- The evidence is a file kept in the folder of the record. `evidence.reference` is its relative
  path and `evidence.sha256` its hash (`shasum -a 256 <file>`). The check reads the file,
  compares the hash and fails when the file is missing, is empty, is a link or was changed, and
  when the reference names the folder itself or a place outside it. No option skips this.
- A person writes the record: the user, or whoever collected the consent, with their name in
  `recorded_by`. Never write the record, the evidence or the name yourself; a record signed
  "Claude", "Claude Code" or "the assistant" fails the check. That field is a declaration the
  script cannot verify: it catches the obvious signatures and nothing else, and a person whose
  first name is Claude passes.
- `scope.languages` lists at least one language. A code matches by its language part, so a
  record for `pt` covers a piece in `pt-BR`. `scope.lip_sync` is needed only for a dub or a
  lip-sync. Dates must exist on the calendar.
- The record stays with the user, next to the take sheet. Do not upload it anywhere the user did
  not choose, and do not put it in a public repository.
- A record covers the uses, languages and dates written in it. A new use needs a new record.
- `revoked` is written as `false`, a JSON boolean. If the speaker withdraws, set it to `true`:
  the check then fails, and the cloned voice is not used again. Any other value (`"true"`, `1`,
  `"no"`) is an error, and a record without the field gets a warning.

Tell the user what the check does and does not do: it confirms the record is complete, in date
and tied to one evidence file. It cannot read the evidence and cannot tell whose voice or face
is in a recording. The responsibility for the consent being real is theirs.

A dub of the user's own video: translate the script and fit it to the timings of the original,
make the speech (their own recording in the new language, or their cloned voice), then run a
lip-sync model on the original footage. Each hosted step goes through the spend gate, and the
result is labelled as altered where the network asks for it. Explain this route when asked; the
record is needed before anything is generated, not before answering.

Declined, whatever the paperwork: a public figure, a politician or candidate, a minor, a person
who has died, a voice "in the style of" a named person, and any voice or footage whose owner did
not agree themselves. Face swap and character swap of a real person are out of scope, with or
without a record. Offer a stock voice, a designed voice, an invented character, or the user's
own voice or footage with a record.

## 4. Captions

When the speech was generated from the script, the captions come from the script and its
timings. No speech-recognition model is needed.

```bash
node <skill-dir>/scripts/captions.mjs narration.json --out captions/piece.pt-BR.srt
node <skill-dir>/scripts/captions.mjs narration.json --format vtt --out captions/piece.pt-BR.vtt
node <skill-dir>/scripts/captions.mjs narration.json --format json --max-words 4 --out cues.json
```

- Defaults: lines of up to 42 characters, two lines, groups split at punctuation and balanced so
  no word is left alone. `--max-words` makes the short groups that suit a vertical video. A break
  never falls inside a number or a price, and a word longer than the line is cut to the line
  length.
- The output lands in the folder the script is run from, or below it. A `.vtt` or `.json` the
  script wrote is replaced; a `.vtt` someone edited afterwards is left alone.
- An existing `.srt` is never overwritten unless the new content is identical: the format has no
  place to mark a file as generated, so the script cannot tell its own output from yours. Delete
  or rename the old file first.
- After the speech is generated or recorded, listen against the timings. If the real audio runs
  longer or shorter than a segment, correct the timings in the script and generate the captions
  again. The script only knows the planned times.
- When the speech came from a recording with no script, a transcription tool is needed (the
  Whisper family is the usual choice). That is a separate install the user decides on; this pack
  does not ship one.
- Which networks take a caption file, and which need the captions inside the picture, is in
  [platforms.md](platforms.md).

## 5. What to hand over

The script, the audio file if one was produced (with the engine, the voice and the licence), the
captions, and plain statements of: what was not produced, whether the voice is synthetic (it
matters for labelling on some networks), and where the consent record is kept.
