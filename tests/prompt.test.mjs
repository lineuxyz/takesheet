// Prompt assembly and lint for generated shots.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildShotPrompt, buildSheetPrompts } from '../skills/takesheet/scripts/lib/prompt.mjs';
import { clone, run, tempDir, validSheet, writeJson } from './support/helpers.mjs';

const hero = () => clone(validSheet().shots[1]);
const rulesOf = (shot, brief) => buildShotPrompt(shot, brief).findings.map((f) => `${f.severity}:${f.rule}`);
const withPart = (part, text) => { const shot = hero(); shot.prompt[part] = text; return shot; };

test('parts are joined in a fixed order and the locks close both prompts', () => {
  const out = buildShotPrompt(hero());
  assert.deepEqual(out.findings, []);
  assert.equal(out.still_prompt, 'A plain yellow-gold band holding one oval champagne stone in four claws. The ring stands on a slab of dark slate. One narrow strip light from the upper left, a black card on the right. Macro, 100 mm lens, the stone sharp and the far side of the band soft. Keep exactly as in the reference image: the oval shape of the stone; four claws; the plain band.');
  assert.equal(out.motion_prompt, 'The ring turns a quarter turn to the right, slowly. Keep exactly as in the reference image: the oval shape of the stone; four claws; the plain band.');
});

test('the motion prompt carries motion only: nothing of the scene or the light', () => {
  const out = buildShotPrompt(hero());
  assert.doesNotMatch(out.motion_prompt, /slate|strip light|100 mm/);
});

test('praise words are reported with a concrete replacement', () => {
  const found = buildShotPrompt(withPart('scene', 'A stunning premium setting'));
  const hit = found.findings.find((f) => f.rule === 'empty-praise');
  assert.equal(hit.severity, 'warn');
  assert.match(hit.fix, /material, the lens/);
});

test('a reference to another shot is an error', () => {
  assert.ok(rulesOf(withPart('product', 'The same ring as before')).includes('error:memory'));
  assert.ok(rulesOf(withPart('scene', 'As in the previous shot, on slate')).includes('error:memory'));
});

test('words, prices and marks in the prompt are an error; naming them in a lock is not', () => {
  assert.ok(rulesOf(withPart('scene', 'A card with text that says "New"')).includes('error:text-in-edit'));
  assert.ok(rulesOf(withPart('composition', 'Leave room for the price R$ 1.290 at the bottom')).includes('error:text-in-edit'));
  assert.ok(rulesOf(withPart('scene', 'A sign showing 20% off')).includes('error:text-in-edit'));
  const locked = hero();
  locked.prompt.locks.push('the engraved caption inside the band');
  assert.equal(rulesOf(locked).includes('error:text-in-edit'), false);
});

test('negative phrasing is a warning, except the two audio exclusions', () => {
  assert.ok(rulesOf(withPart('scene', 'A table with no clutter')).includes('warn:negation'));
  assert.equal(rulesOf(withPart('audio', 'No subtitles, no background music')).includes('warn:negation'), false);
});

test('more than two light sources is a warning', () => {
  assert.ok(rulesOf(withPart('light', 'A softbox on the left, window light behind, a candle and a neon sign')).includes('warn:one-light'));
});

test('a product shot needs the product part and locks; an animated still needs motion', () => {
  const noProduct = hero(); delete noProduct.prompt.product;
  assert.ok(rulesOf(noProduct).includes('error:missing-part'));
  const noLocks = hero(); delete noLocks.prompt.locks;
  assert.ok(rulesOf(noLocks).includes('error:missing-part'));
  const noMotion = hero(); delete noMotion.prompt.motion;
  assert.ok(rulesOf(noMotion).includes('error:missing-part'));
  const noLight = hero(); delete noLight.prompt.light;
  assert.ok(rulesOf(noLight).includes('warn:missing-part'));
});

test('a long motion part is flagged', () => {
  assert.ok(rulesOf(withPart('motion', Array(80).fill('turns').join(' '))).includes('warn:motion-only'));
});

test('a claim the brief does not list is a warning; a listed one is not', () => {
  const shot = withPart('role', 'The best ring for an engagement');
  assert.ok(rulesOf(shot, { claims: [] }).includes('warn:claim'));
  assert.equal(rulesOf(shot, { claims: ['Voted best ring of 2026 by the guild'] }).includes('warn:claim'), false);
});

test('types are checked before use', () => {
  assert.deepEqual(rulesOf({ id: 's', kind: 'generated' }), ['error:schema']);
  assert.ok(rulesOf(withPart('scene', ['a', 'b'])).includes('error:schema'));
  const badLocks = hero(); badLocks.prompt.locks = 'the stone';
  assert.ok(rulesOf(badLocks).includes('error:schema'));
  assert.equal(buildShotPrompt(badLocks).still_prompt, null);
  assert.deepEqual(buildSheetPrompts(null), []);
});

test('shot-prompt.mjs prints both prompts, filters by shot and exits 1 on an error', () => {
  const dir = tempDir();
  const good = writeJson(dir, 'takesheet.json', validSheet());
  const out = run('shot-prompt', [good]);
  assert.equal(out.code, 0, out.stderr);
  assert.match(out.stdout, /## s02\nstill: {2}A plain yellow-gold band/);
  assert.match(out.stdout, /motion: The ring turns/);
  assert.equal(run('shot-prompt', [good, '--shot', 's99']).code, 2);
  const sheet = validSheet();
  sheet.shots[1].prompt.scene = 'A card with text that says "New"';
  const bad = run('shot-prompt', [writeJson(dir, 'bad.json', sheet), '--json']);
  assert.equal(bad.code, 1);
  assert.equal(JSON.parse(bad.stdout).errors, 1);
});

// ---------- review round ----------
test('labels, logos and prices written without quotes or symbols are caught', () => {
  for (const text of ['A bottle with the brand label facing the camera', 'The logo sits on the cap', 'A tag showing 89 dollars', 'Um cartão com o preço de 89 reais', 'Una tarjeta con 89 euros', 'A banner with 15 percent', 'Uma faixa com 15 por cento', 'A sign in the window that reads Open', 'the box says «Novo» on the lid']) {
    assert.ok(rulesOf(withPart('scene', text)).includes('error:text-in-edit'), text);
  }
});

test('a lock may name a label or a logo, and may not carry its words or a price', () => {
  const lock = (text) => { const shot = hero(); shot.prompt.locks = [...shot.prompt.locks, text]; return rulesOf(shot); };
  assert.equal(lock('the position of the logo on the cap').includes('error:text-in-edit'), false);
  assert.ok(lock('the label reads "Tessaluz"').includes('error:text-in-edit'));
  assert.ok(lock('the price of 89 dollars on the tag').includes('error:text-in-edit'));
});

test('the product name in a prompt is a warning: a model may try to write it', () => {
  const brief = { product: { name: 'Tessaluz' } };
  assert.ok(rulesOf(withPart('scene', 'A tessaluz box on the slate'), brief).includes('warn:text-in-edit'));
  assert.equal(rulesOf(hero(), brief).includes('warn:text-in-edit'), false);
});

test('negation is read in the language of the text: Portuguese "no" is not a negation', () => {
  assert.equal(rulesOf(withPart('scene', 'O anel fica no centro da mesa de ardósia, com uma luz lateral')).includes('warn:negation'), false);
  assert.ok(rulesOf(withPart('scene', 'O anel fica na mesa de ardósia, sem reflexos e com uma luz lateral')).includes('warn:negation'));
  assert.ok(rulesOf(withPart('scene', 'El anillo está en la mesa de pizarra y no hay otros objetos')).includes('warn:negation'));
  assert.ok(rulesOf(withPart('scene', 'A table with no clutter'), { language: 'pt-BR' }).includes('warn:negation'), 'an English prompt in a Portuguese piece');
});

test('a very long part is refused instead of scanned', () => {
  const started = Date.now();
  const out = buildShotPrompt(withPart('scene', `A sign showing ${'9'.repeat(400_000)}% off`));
  assert.ok(Date.now() - started < 500, 'the lint must not slow down with the length of a part');
  assert.ok(out.findings.some((f) => f.rule === 'schema' && /at most/.test(f.message)));
  assert.equal(out.still_prompt, null);
  const manyLocks = hero(); manyLocks.prompt.locks = Array(200).fill('the band');
  assert.ok(rulesOf(manyLocks).includes('error:schema'));
});

// ---------- second review round ----------
const DRAWN_WORDS = [
  "A card with 'SALE' on it", 'A card with ‘SALE’ on it', 'A tag at USD 89', 'A tag at EUR 89', 'A tag at BRL 89',
  'A tag at 89 US dollars', 'A banner reading SALE', 'A card saying SALE', 'A sign that says sale',
  'El cartel dice OFERTA', 'Uma placa escrito OFERTA', 'A card with 50 per cent off', 'Um cartão com 50 por cento',
  'Una tarjeta con 50 por ciento', 'Uma mesa por 89,00 ao fundo', 'Uma mesa por 89 mil reais', 'Buy 1 get 1 free on a card',
  'Um cartão leve 2 pague 1', 'Una tarjeta 2x1 en la mesa',
];
const PLAIN_SCENES = [
  "The ring's band and the stone's glow on the slate", 'A woman reading a book by the window', 'Two rings on a tray, 3 cm apart',
  'Shot at 1/250 with a 100 mm lens', 'A dice on the table', 'Uma placa de ardósia escura', 'The 18 karat band on a 4x5 sheet of slate',
  'Filmed at 30 fps, 9:16, the ring 0,25 m from the lens', "The girls' rings on the boys' tray", 'A person saying goodbye at the door',
];

test('single quotes, currency codes, offers and "reading SALE" are words the model would draw', () => {
  for (const text of DRAWN_WORDS) assert.ok(rulesOf(withPart('scene', text)).includes('error:text-in-edit'), text);
});

test('apostrophes, measures and people reading are not mistaken for drawn words', () => {
  for (const text of PLAIN_SCENES) assert.equal(rulesOf(withPart('scene', text)).includes('error:text-in-edit'), false, text);
});

test('a product name too long to search for is a schema error, not a crash', () => {
  const out = buildShotPrompt(hero(), { product: { name: 'x('.repeat(75_000) } });
  const hit = out.findings.find((f) => f.rule === 'schema');
  assert.equal(hit.severity, 'error');
  assert.match(hit.message, /brief\.product\.name.*at most 120/);
  assert.equal(out.still_prompt, null);
});

test('shot-prompt and check-sheet both name a product name that is too long', () => {
  const dir = tempDir();
  const sheet = validSheet(); sheet.brief.product.name = 'n'.repeat(150_000);
  const file = writeJson(dir, 'sheet.json', sheet);
  for (const script of ['shot-prompt', 'check-sheet']) {
    const out = run(script, [file], { cwd: dir });
    assert.equal(out.code, 1, script);
    assert.match(out.stdout, /brief\.product\.name" is 150000 characters long/, script);
    assert.doesNotMatch(out.stdout + out.stderr, /Invalid regular expression/, script);
  }
});
