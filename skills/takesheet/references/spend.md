# Money

Generation is billed by the second of video, by the image, by the character of speech. A loop
that retries on its own can spend a week's budget in an afternoon. These rules exist so that
cannot happen without a person saying yes.

## The gate

1. Read the price in this run. From the provider's pricing page, its model list, or the
   schema of the model. If you cannot read it, ask the user what their plan charges. Never use a
   price you remember.
2. Write the estimate request:

```json
{
  "currency": "USD",
  "rates_checked_at": "2026-12-04",
  "rates_source": "the provider's pricing page, model X, 1080p tier",
  "items": [
    { "label": "s02 hero, image to video", "provider": "...", "model": "...",
      "unit": "second", "unit_price": null, "quantity_per_job": 5, "jobs": 2,
      "max_retries": 1 }
  ]
}
```

   `unit_price` is `null` in this form on purpose: the script refuses `null` and `0`, so an
   unfilled form can never print a total. Put the figure you read in its place. `unit` is
   `second`, `image`, `character`, `minute` or `job`. `minimum_per_job` is for providers that
   bill a floor per request. `max_retries` defaults to 1, the one retry these rules allow, so
   the worst case always covers it; write 0 only if you will not retry. An item in another
   currency carries its own `"currency"`, and the text then shows one total per currency.

3. Print the approval text and show it to the user unchanged:

```bash
node <skill-dir>/scripts/cost.mjs estimate takesheet-out/estimate-request.json
```

   It lists provider, model, jobs, quantity, the expected total and the worst case with every
   retry used, rounded up to the cent. It refuses prices with no date or read more than 14 days
   before today's date on the machine. There is no option to change that date.

4. Wait for a yes. Silence is not a yes. "Go ahead with the video" said before the estimate
   was shown is not a yes to the estimate. A key in the environment is not a yes.
5. Record the approval in `spend.approvals` with the figures from the text, then submit.

## While jobs run

- Log every job when you submit it and again when it finishes:

```bash
node <skill-dir>/scripts/cost.mjs log --log takesheet-out/spend-log.jsonl --approval a1 \
  --shot s02 --take 1 --provider <name> --model <id> --job-id <id> --status submitted \
  --cost 0 --currency USD
```

- Statuses: `submitted`, `done`, `failed`, `unknown`, `checked-missing`.
- The log is append-only and every line is added up. `--cost` is what that line adds to the
  bill: 0 when you submit, the amount charged when the job finishes, 0 again if you log the same
  job once more. A later line never lowers the total.
- Timeout, dropped connection, a 5xx with no body: the status is `unknown`. Log it as
  `unknown`. Then ask the provider's status or list endpoint whether the job exists, and log the
  answer on a line that points at the unknown one: `--settles <time of the unknown line>` (the
  `at` value of that line, which the refusal message prints) and a `--note` saying where you
  looked. If the job exists, that line carries its job id and its real status. If the provider
  confirms it never arrived, the status is `checked-missing` with `--cost 0`. The example after
  this list shows that line.
- Only then may you submit again. A note alone settles nothing: the log script refuses a new job
  for that shot until a line names the unknown one with `--settles`, or logs the same job id
  the unknown line had with its real status. It compares shot ids without regard to case or
  spaces.
- A hand-edited line stops everything: a negative or non-numeric cost, a missing currency or
  approval, a status outside the list. `log` and `total` exit 1 and name the line number.
  Correct that line before going on.
- Amounts are plain decimals with at most six decimals (`0.35`, not `3.5e-1` or `0x10`). Totals
  are rounded up to the cent.
- Parallel `log` calls are safe: each one appends its line in a single write.
- Do not resubmit while a job is still queued or running. Poll its status at the interval the
  provider documents.
- Download results as soon as a job is done. Several providers expire the links.
- One retry per job unless the approval says more. A retry changes one thing in the prompt; it is
  not a new roll of the dice.
- If the real cost comes out above the estimate, stop and tell the user the real figure before
  anything else is submitted.

The line that settles an unknown job the provider never received:

```bash
node <skill-dir>/scripts/cost.mjs log --log takesheet-out/spend-log.jsonl --approval a1 \
  --shot s02 --take 1 --provider <name> --model <id> --status checked-missing --cost 0 \
  --currency USD --settles 2026-12-04T10:15:00.000Z --note "job list checked, nothing there"
```

## Afterwards

```bash
node <skill-dir>/scripts/cost.mjs total --log takesheet-out/spend-log.jsonl --sheet takesheet-out/takesheet.json
```

Exit 1 means the log is over an approval, has spend under an approval that is not in the take
sheet, or has spend in a currency the approval does not name. Totals are kept per currency and
never added across. Put them in the hand-over. The provider's invoice is the real figure; the
log is your own record.

## What needs no gate

Only work that runs on the user's machine: rendering motion graphics, a local model that is
already installed, captions, checks, planning. Say that these were free. Electricity and time
are not tracked.

A hosted service is never free for this purpose. A free tier, trial credits, a monthly quota
already paid for and a promotional balance all go through the gate, with the price the job would
have and a note of what covers it: credits run out, and the next job is billed. In an estimate
only an item that runs locally may carry `"free": true`, and it needs a `"free_reason"`.

## What the gate does not do

It does not stop a tool that spends by itself. If the user's own CLI or MCP server picks a model
from a text prompt and bills without a confirmation step, do not call it for paid work: use the
endpoint where the model and the parameters are explicit, or hand the user the exact command and
let them run it.
