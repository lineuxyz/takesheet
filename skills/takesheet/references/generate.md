# Generate mode: AI stills and video

Use this mode when the footage itself comes from a model: a photoreal product film, a scene that
cannot be shot, a stylised sequence. Every hosted call costs the user money, so the spend gate in
[spend.md](spend.md) applies to each one. How to word the prompts is in
[prompt-craft.md](prompt-craft.md). What models exist is in [models.md](models.md).

## The order of work

Each step ends in something the user can look at. Do not skip ahead.

| Step | You produce | Costs money |
|---|---|---|
| 1. Brief and product photos | `brief`, with `product.reference_images` and `product.must_not_change` | no |
| 2. Shot list | `shots[]`: purpose, duration, what moves, what text the edit adds | no |
| 3. Prompts | `prompt` parts per shot, printed by `shot-prompt.mjs` | no |
| 4. Model and price lookup | provider, exact model id, parameters and price, read today | no |
| 5. Gate for stills | approval text from `cost.mjs estimate`; wait for yes | no |
| 6. Stills | one still per shot, compared with the photo, approved by the user | yes |
| 7. Gate for video | a second approval text for the video takes; wait for yes | no |
| 8. Video takes | takes recorded with job id, cost, product check, verdict | yes |
| 9. Selection | `selected_take` per shot; rejected takes stay in the file | no |

With no key and no local model, stop after step 3 and say so: the user gets the brief, the shot
list, the prompts, a blank cost request to fill in, and the take sheet. That is a plan, not a film.

## 1. The product photos come first

Ask for the real photos before anything else: at least one clean, well-lit shot of the product
alone, and more angles when the film shows more angles. Then write, with the user, the list of
what may never change (`product.must_not_change`): the silhouette, the colour, every word on the
label, the number and shape of stones, the proportions.

No photo, no product shot. Do not describe the product from memory or from a web page, and do not
"reconstruct" one from a description. Offer a motion piece or a non-product scene instead.

## 2. The shot list

Short films are built from short shots: most hosted models make clips of a few seconds, and a
shorter clip leaves less room for the product to drift. For each shot write:

- its purpose in one line (reveal, detail, scale, use, end card);
- its length, and the lengths must add up to `brief.duration_s`;
- what moves: the camera, the light, the product, or nothing but dust in the air;
- `on_screen_text`: every word, price, logo or legal line, each with `"layer": "edit"`.

Give the final product beat to the real photo or to a motion-mode end card: the frame the viewer
remembers should be the true product. Keep people out of product shots unless the user supplies
the footage or the model's release; a generated hand or face next to the product is where
realism fails first.

## 3. Still first, always

For each generated shot the still is made before any video:

1. Build the still from the real photo: as a reference image or as the image being edited, with
   the product's locked features listed in the prompt. `still.origin` is
   `generated-from-reference`, or `product-photo` when the photo itself is the first frame.
2. Compare the still with the photo, feature by feature, against `must_not_change`. Zoom in on the
   label, the edges and the count of parts. Say what you compared.
3. Show the user the still next to the photo and ask for approval. Record `approved` and
   `approved_by`.

A still that is slightly wrong gets worse in motion. Fix it or replace it before spending on video.

## 4. Video takes

- Animate the approved still: it is the first frame, and the motion prompt describes only what
  moves. When the model accepts a last frame, a second approved still pins the end of the shot.
- Turn generated audio off when the piece has its own voice or music and the model has that
  parameter. Otherwise say in the prompt what the sound is; whatever you leave out, the model
  invents.
- Submit, then poll or wait for the webhook. Do not submit again while a job is pending.
- **A timeout or a dropped connection means the job state is unknown.** Record the take as
  `unknown`, ask the provider for the job by id or list recent jobs, and only then decide. See
  [spend.md](spend.md).
- Download outputs straight away. Providers' download links expire.

## 5. Judge every take against the photo

Pull frames from the start, the middle and the end of the clip and compare each with the photo.

| What you see | Verdict |
|---|---|
| Shape, colour, label, count and proportions match in every frame | `product_check: "match"`; the user decides on taste |
| Any locked feature changed, even for a few frames | `product_check: "changed"`, `verdict: "rejected"` |
| Invented text, a logo that is not the brand's, a second product | rejected |
| The product does something it cannot do | rejected: that is a claim |
| You could not compare (no frames, no tool) | `not-checked`; it cannot be approved yet |

A rejected take is not shipped, whatever the rest looks like, and it is not "fixed in post" by
hiding the frames unless the user sees exactly what was hidden. For the next take change one thing,
the one in `reject_reason`. When the product keeps drifting, stop spending: shorten the shot,
reduce the motion, pin the last frame, or give that beat to the real photo.

Measured facts beat impressions. When `qc-media.mjs` can run, its numbers for black frames, frozen
stretches and duration outrank what the clip seems like on a quick look.

## 6. Local models

A model the user already installed needs no spend gate, and everything else still applies: still
first, the product check, the licence. State the model, where its weights came from and its
licence. Never download weights, node packs or workflows yourself. A downloaded workflow can run
code on the user's machine; they review it before it runs.

## What this mode refuses

Face swap or character swap of a real person; a dub or a lip-sync of a public figure, of a minor
or of anyone with no consent record on file; a real person shown saying or doing something they
did not agree to; a competitor's product or mark; removing a watermark, a SynthID mark or Content
Credentials from an output. Say why and offer the nearest thing that is fine: an invented
character, the user's own footage, the clean file from the source project.

A dub or a lip-sync of the user's own footage of themselves, or of a person whose consent record
passes the check, is not refused. The record and the check are in [voice.md](voice.md), section 3.
The lip-sync job is a paid generation like any other: model looked up in this run, spend gate,
one take compared with the source before the next.
