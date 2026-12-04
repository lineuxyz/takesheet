# Prompt craft for photoreal product shots

Read on 2026-12-03 from the prompting guides of the model makers listed at the end. Guides
change with each model version: when the user's model has its own guide, read it and let it win.

The plan lives in the take sheet as named parts. The text sent to a model is assembled from them,
per model, by `shot-prompt.mjs`:

```bash
node <skill-dir>/scripts/shot-prompt.mjs takesheet-out/takesheet.json
```

## The parts

Still prompt, in this order:

| Part | Write | Example for a ring |
|---|---|---|
| `product` | What the object is, in material terms, as the photo shows it | "A yellow gold ring with one oval champagne-coloured stone held by four claws" |
| `role` | What the reference image is for | "Image 1 is the product. Reproduce it exactly" |
| `scene` | The surface and the space | "It stands on a slab of dark honed basalt" |
| `light` | One source, its direction and its quality | "A single soft box high on the left, a black card on the right" |
| `camera` | Lens and distance | "100 mm macro lens, product fills two thirds of the frame, shallow depth of field" |
| `composition` | Where the product sits; where the edit will put text | "Product in the upper half, lower third left empty" |
| `style` | The medium | "Studio product photograph, natural colour" |
| `locks` | A list of what must stay as in the reference | "the oval outline of the stone", "four claws", "the plain round band" |

Motion prompt, for the video take that animates the approved still:

| Part | Write |
|---|---|
| `motion` | What moves in the scene, in the present tense, and how fast |
| `camera_move` | The camera's move relative to the product |
| `audio` | The sound, or that there is none |

The locks are repeated at the end of both prompts.

## Rules, with the reason for each

1. Still first. The still fixes composition, subject, light and style. The motion prompt then
   speaks almost only about movement. Describing the scene again in the motion prompt invites the
   model to redraw it.
2. A clean still. A smudged edge or a soft label in the first frame gets worse once it moves.
3. Things a camera can record, not praise. "Premium", "luxurious", "stunning" tell a model
   nothing. Name the material, the colour, the finish, the light. The linter flags the praise.
4. Say what is there, not what is absent. Several current models have no negative prompt, and
   "no people" can put people in the frame. Write "an empty counter". The two exclusions that are
   still worth writing where a model reads them are: without captions, without background music.
5. One light logic per shot. One key source with a direction and a quality, plus at most a
   fill or a card. Mixed sources give reflections that agree with nothing.
6. Camera relative to the subject, present tense. "The camera moves slowly toward the stone
   while the ring stays still." One move per shot.
7. Every shot stands alone. A model has no memory of the previous shot. "Same as before" means
   nothing to it: repeat the full product description and the locks every time.
8. Give each reference a job. When a model takes several references, say in the text what each
   one is for. A reference with no role gives less predictable results.
9. Pin both ends when you can. A first and a last frame that both come from approved stills
   leave little room to change the product. They must be clearly the same subject and scene; a
   large jump between them makes the middle unpredictable.
10. No words for the model to draw. Names, prices, calls to action, legal lines and logos go
    in `on_screen_text` with `"layer": "edit"`. This holds for models that claim stable text: a
    price that is almost right is wrong. The lint catches words in double, single or curly
    quotes, words after "says" and "reads", a sign "reading SALE" or "dice OFERTA", prices with a
    symbol, a currency code or a currency word (`$89`, `USD 89`, `89 mil reais`, `89,00`),
    percentages (`50%`, `50 per cent`), offers such as "buy 1 get 1" and `2x1`, and label, logo,
    caption and price terms outside `locks`; it warns when a part uses the product's name. Two
    things get past it: a brand name the brief does not give, written without quotes, and numbers
    written out in words ("eighty-nine dollars", "two for one"). Read each prompt before it is
    sent.
11. Sound is part of the prompt on models that generate audio. Say what is heard or turn the
    audio off. For a piece with its own voice track, turn it off.
12. One fix per retry. Change only what the last take got wrong. Drift in the product is
    fixed with the reference image, not by drawing another seed.
13. Length matches the beats. Two or three things can happen in five seconds. More detail than
    the clip can hold makes motion incoherent.

## How the models differ

Wording and limits here were read on 2026-12-03 and will age. Model names are in
[models.md](models.md).

| Family | What its guide asks for |
|---|---|
| Kling | The role of each reference first, then setting and camera tone, then the events in order with their timing, then audio. A short prompt gets expanded by the model; a detailed one is followed closely. No negative-prompt parameter |
| Seedance | Subject and action, then setting, style, camera, audio. Each reference with an explicit role. For several events, stages with a start state, one event and a visible end state. Time marks spread the rhythm; they are not exact cut points |
| FLUX video | Six labelled sections: summary, scene, subject, what happens, audio, style and colour. Shots labelled with a time range. Two or three beats for five seconds |
| LTX | One flowing paragraph of four to eight sentences for a single shot: shot, scene, action in sequence, camera, audio. Critical text belongs in post |
| Gemini video | Framing and movement, style, light, place, action. For one continuous shot, say that it is one shot with no cuts. No negative-prompt field |
| Runway | No fixed formula. Describe the subject's action, the movement of the environment, the camera, and direction and speed |

Structured (JSON) prompts are documented by few makers and at least one model has been reported
to print the keys into the image. Keep the plan as JSON in the take sheet and send prose, unless
the model's own guide documents a JSON format.

## Macro, jewellery and beauty

This is where the pack is on thin ground, and you must tell the user so. No model maker's guide
read for this pack covers how metal and cut stones behave under light, or jewellery on skin. The
advice below is general product-photography practice plus the few lines the guides do give. It has
not been tested on rendered output by this pack.

- Name the lens and the distance: a macro lens around 100 mm, how much of the frame the piece
  fills, where focus sits.
- Light for the material. Polished metal shows whatever surrounds it, so describe the
  surroundings: a large soft source, black cards to draw dark edges on the metal, one small hard
  source for a point of sparkle on the stone. A rim light from behind and to the side draws the
  outline.
- Keep the motion small: a slow push in, a few degrees of rotation, a light that travels across
  the surface. Large moves expose errors in reflections first.
- Count things in the locks: stones, claws, links. Counts are what drift.
- Check reflections and sparkle frame by frame. Look for highlights with no possible source,
  facets that change number, and a stone that changes colour as it turns.
- Skin, hands and faces are a second risk on top of the product. A piece on a model needs the
  user's own footage, or the user's acceptance of what a generated person implies for labelling.

## Sources read

Prompting guides from Kling (model user guide), Black Forest Labs (text-to-video, image-to-video,
product consistency, product mock-ups), Lightricks (LTX prompting guide), Google DeepMind (Gemini
Omni prompt guide) and Runway (image-to-video prompting guide), all read on 2026-12-03. The
Seedance guide was read from a copy hosted by a reseller, not from ByteDance's own page: treat
that row as unconfirmed. Links are in the pack's `CREDITS.md`.
