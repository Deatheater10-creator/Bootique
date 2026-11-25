// Catalogue checks. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  validateCatalogue, validateOutfitRecord, getThemes, getTheme, getItem, getAllItems,
  getItemsForTheme, areCompatible, getCompatibleItems, getCuratedOutfits, getCuratedOutfit,
  slotOf, isMain, isRigid, applyOutfitState, listOf,
} from '../src/data/catalogue.js';
import { getAsset } from '../src/data/manifest.js';
import { INTERPRETATIONS } from '../src/data/taxonomy.js';

const NEW_IDS = ['witch', 'vampire', 'superhero', 'princess', 'ghost', 'pirate', 'cat', 'skeleton', 'clown', 'pumpkin'];
const OLD_IDS = ['gothic-royalty', 'dark-fairy', 'cyberpunk-witch', 'haunted-victorian', 'celestial-angel',
  'futuristic-phantom', 'enchanted-forest', 'vampire-aristocrat', 'midnight-sorcerer', 'dark-carnival'];

test('whole catalogue validates with no errors and no warnings', () => {
  const r = validateCatalogue();
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.equal(r.valid, true);
});

test('the ten costume categories load from the catalogue', () => {
  const required = ['Witch', 'Vampire', 'Superhero', 'Princess', 'Ghost', 'Pirate', 'Cat', 'Skeleton', 'Clown', 'Pumpkin'];
  assert.deepEqual(getThemes().map(t => t.name).sort(), [...required].sort());
  assert.deepEqual(getThemes().map(t => t.id).sort(), [...NEW_IDS].sort());
  for (const t of getThemes()) {
    assert.equal(getTheme(t.id), t);
    assert.ok(t.description.length > 20, `${t.id} description`);
    assert.ok(t.tagline.length > 10, `${t.id} tagline`);
    assert.match(t.identity.from, /^#[0-9a-f]{6}$/i);
    assert.ok(t.colours.length >= 3, `${t.id} palette`);
    assert.ok(t.styles.length > 0 && t.materials.length > 0 && t.keywords.length > 0, `${t.id} styles, materials, keywords`);
    assert.ok(t.visualGaps.length > 0, `${t.id} declares visual gaps`);
    for (const mode of INTERPRETATIONS) assert.ok(t.interpretations[mode]?.length > 10, `${t.id} ${mode} interpretation`);
  }
});

test('no obsolete theme ids remain in items or outfits', () => {
  for (const i of getAllItems()) for (const th of i.themes) assert.ok(!OLD_IDS.includes(th), `${i.id} → ${th}`);
  for (const o of getCuratedOutfits()) assert.ok(!OLD_IDS.includes(o.themeId), o.id);
});

test('every theme has a main garment and footwear of its own', () => {
  for (const t of getThemes()) {
    assert.ok(getItemsForTheme(t.id, { slot: 'main' }).length > 0, `${t.id} main`);
    assert.ok(getItemsForTheme(t.id, { slot: 'footwear' }).length > 0, `${t.id} footwear`);
  }
});

test('theme-to-garment compatibility: listed garment types exist and fit a main garment of the theme', () => {
  for (const t of getThemes()) {
    const mains = getItemsForTheme(t.id, { slot: 'main' });
    for (const ty of t.garmentTypes) {
      const items = getItemsForTheme(t.id).filter(i => i.type === ty);
      assert.ok(items.length > 0, `${t.id}: a "${ty}" is tagged`);
      for (const it of items) {
        if (isMain(it)) continue;
        assert.ok(mains.some(m => areCompatible(m, it)), `${t.id}: ${it.id} fits one of its main garments`);
      }
    }
  }
});

test('theme-to-accessory compatibility: listed accessory types exist and fit a main garment of the theme', () => {
  for (const t of getThemes()) {
    const mains = getItemsForTheme(t.id, { slot: 'main' });
    for (const ty of t.accessoryTypes) {
      const items = getItemsForTheme(t.id).filter(i => i.type === ty);
      assert.ok(items.length > 0, `${t.id}: a "${ty}" is tagged`);
      for (const it of items) assert.ok(mains.some(m => areCompatible(m, it)), `${t.id}: ${it.id} fits one of its main garments`);
    }
  }
});

test('every item points at a manifest asset and has construction notes', () => {
  for (const i of getAllItems()) {
    assert.ok(getAsset(i.asset), `${i.id} → ${i.asset}`);
    assert.ok(i.construction?.length > 10, `${i.id} construction`);
    assert.ok(i.themes.length || (i.concepts || []).length, `${i.id} theme or concept`);
  }
});

test('compatibility rules identify valid and invalid pairs', () => {
  const I = id => getItem(id);
  assert.equal(areCompatible(I('gown-velvet-ball'), I('cape-black-floor')), true, 'cape over gown');
  assert.equal(areCompatible(I('suit-ringmaster'), I('vest-brocade')), true, 'waistcoat over suit');
  assert.equal(areCompatible(I('gown-velvet-ball'), I('vest-brocade')), false, 'waistcoat needs a suit');
  assert.equal(areCompatible(I('suit-ringmaster'), I('corset-lace')), false, 'lace corset not with a suit');
  assert.equal(areCompatible(I('cape-black-floor'), I('wings-organza')), false, 'wings exclude capes');
  assert.equal(areCompatible(I('wings-feather'), I('coat-long-ghost')), false, 'wings exclude coats (reverse direction)');
  assert.equal(areCompatible(I('crown-gold-filigree'), I('halo-gold')), false, 'one headpiece slot');
  assert.equal(areCompatible(I('gown-velvet-ball'), I('robe-midnight')), false, 'one main garment');
  assert.equal(areCompatible(I('robe-forest'), I('boots-bark')), true, 'footwear fits any main');
  assert.equal(areCompatible(I('gown-velvet-ball'), I('gown-velvet-ball')), false, 'not with itself');
  assert.equal(areCompatible(I('corset-leather'), I('skirt-tulle-moss')), true, 'corset and overskirt use different slots');
  assert.equal(areCompatible(I('corset-lace'), I('vest-brocade')), false, 'corset and waistcoat share the bodice slot');
  // Structures
  assert.equal(areCompatible(I('bodysuit-phantom'), I('tower-rook')), true, 'tower over a base bodysuit');
  assert.equal(areCompatible(I('gown-velvet-ball'), I('tower-rook')), false, 'tower needs a bodysuit base layer');
  assert.equal(areCompatible(I('tower-rook'), I('cape-black-floor')), false, 'tower excludes capes');
  assert.equal(areCompatible(I('wings-bat'), I('tower-rook')), false, 'wings exclude towers');
  assert.equal(areCompatible(I('headpiece-rook'), I('hat-witch-classic')), false, 'one head slot');
});

test('getCompatibleItems groups options by slot for a main garment', () => {
  const g = getCompatibleItems('suit-aristocrat', { themeId: 'vampire' });
  assert.ok(g.bodice.some(i => i.id === 'vest-brocade'));
  // corset-lace is a Vampire item, but corsets don't go over a shirt and trousers
  assert.ok(getItem('corset-lace').themes.includes('vampire'));
  assert.ok(!g.bodice.some(i => i.id === 'corset-lace'));
  assert.ok(g.outerwear.some(i => i.id === 'coat-tail-black'));
  assert.ok(Object.values(g).flat().every(i => i.themes.includes('vampire')));
  const pirate = getCompatibleItems('suit-ringmaster', { themeId: 'pirate' });
  assert.ok(pirate.bodice.some(i => i.id === 'vest-brocade') && pirate.outerwear.some(i => i.id === 'coat-tail-scarlet'));
  assert.deepEqual(getCompatibleItems('cape-black-floor'), {}, 'only main garments have options');
  assert.ok(getCompatibleItems('bodysuit-phantom').structure.some(i => i.id === 'tower-rook'));
});

test('curated outfits are all valid and unique, including the two reference costumes', () => {
  const outfits = getCuratedOutfits();
  assert.ok(outfits.length >= 2);
  assert.equal(new Set(outfits.map(o => o.id)).size, outfits.length);
  for (const o of outfits) {
    const r = validateOutfitRecord(o);
    assert.deepEqual(r.errors, [], o.id);
    assert.deepEqual(r.warnings, [], o.id);
    assert.ok(getTheme(o.themeId) || o.concept, `${o.id} has a theme or a concept`);
    const all = [...o.garments, ...(o.structures || []), ...o.accessories];
    assert.equal(all.filter(g => slotOf(getItem(g.id)) === 'main').length, 1, `${o.id} one main`);
  }
  const witch = getCuratedOutfit('coven-witch');
  assert.equal(witch.themeId, 'witch');
  assert.equal(witch.reference, true);
  const rook = getCuratedOutfit('sacrificed-rook');
  assert.equal(rook.themeId, null, 'original concept outside the ten categories');
  assert.equal(rook.concept, 'Chess');
  assert.ok(rook.structures.some(s => listOf(getItem(s.id)) === 'structures'));
});

test('outfit states switch pose and add items without touching the base record', () => {
  const rook = getCuratedOutfit('sacrificed-rook');
  const s = applyOutfitState(rook, 'sacrificed');
  assert.equal(s.pose, 'lying-side');
  assert.equal(s.activeState, 'sacrificed');
  assert.ok(s.accessories.some(a => a.id === 'effect-rook-debris'));
  assert.ok(!rook.accessories.some(a => a.id === 'effect-rook-debris'), 'base record unchanged');
  const none = applyOutfitState(rook, 'no-such-state');
  assert.equal(none.pose, 'standing-front');
  assert.equal(none.activeState, null);
});

test('rigid component classes are flagged', () => {
  for (const id of ['tower-rook', 'headpiece-rook', 'broom-twig', 'effect-rook-debris', 'crown-gold-filigree']) assert.equal(isRigid(getItem(id)), true, id);
  for (const id of ['cape-black-floor', 'dress-violet-lace', 'hat-witch-classic']) assert.equal(isRigid(getItem(id)), false, id);
  for (const i of getAllItems()) if (isRigid(i)) assert.ok(!['sway', 'flow'].includes(i.animation), `${i.id} is rigid but sways`);
});

test('outfit validation reports bad records instead of passing them', () => {
  const base = { id: 'x', name: 'X', themeId: 'vampire', version: 1, garments: [], accessories: [] };
  const two = validateOutfitRecord({ ...base, garments: ['gown-velvet-ball', 'robe-midnight'] });
  assert.ok(two.errors.some(e => /exactly one main/.test(e)));
  const unknown = validateOutfitRecord({ ...base, garments: ['gown-velvet-ball', 'no-such-thing'] });
  assert.ok(unknown.errors.some(e => /unknown item "no-such-thing"/.test(e)));
  const clash = validateOutfitRecord({ ...base, garments: ['gown-velvet-ball', 'cape-black-floor'], accessories: ['wings-bat'] });
  assert.ok(clash.errors.some(e => /can't be worn together/.test(e)));
  const colour = validateOutfitRecord({ ...base, garments: [{ id: 'gown-velvet-ball', colours: ['ultraviolet'] }] });
  assert.ok(colour.errors.some(e => /override colour "ultraviolet"/.test(e)));
  const wrongList = validateOutfitRecord({ ...base, garments: ['gown-velvet-ball'], accessories: ['heels-satin'] });
  assert.ok(wrongList.errors.some(e => /belongs in garments/.test(e)));
  const structureInGarments = validateOutfitRecord({ ...base, garments: ['bodysuit-phantom', 'tower-rook'] });
  assert.ok(structureInGarments.errors.some(e => /belongs in structures/.test(e)));
  const noCategory = validateOutfitRecord({ ...base, themeId: null, garments: ['gown-velvet-ball'] });
  assert.ok(noCategory.errors.some(e => /themeId or a concept/.test(e)));
  const oldTheme = validateOutfitRecord({ ...base, themeId: 'gothic-royalty', garments: ['gown-velvet-ball'] });
  assert.ok(oldTheme.errors.some(e => /unknown theme "gothic-royalty"/.test(e)));
  const badPose = validateOutfitRecord({ ...base, garments: ['gown-velvet-ball'], pose: 'upside-down' });
  assert.ok(badPose.errors.some(e => /unknown pose set "upside-down"/.test(e)));
  const badState = validateOutfitRecord({ ...base, garments: ['gown-velvet-ball'],
    states: [{ id: 's', label: 'S', pose: 'floating' }, { id: 's', label: 'Again' }, { id: 't', label: 'T', remove: ['cape-black-floor'] }] });
  assert.ok(badState.errors.some(e => /unknown pose set "floating"/.test(e)));
  assert.ok(badState.errors.some(e => /duplicate state id/.test(e)));
  assert.ok(badState.errors.some(e => /removes "cape-black-floor"/.test(e)));
  const badComposite = validateOutfitRecord({ ...base, garments: ['gown-velvet-ball'], compositeAsset: 'garments/gown-velvet-ball' });
  assert.ok(badComposite.errors.some(e => /not a composite asset/.test(e)));
  const noPoseDrawing = validateOutfitRecord({ ...base, garments: ['gown-velvet-ball', 'heels-satin'], pose: 'lying-side' });
  assert.ok(noPoseDrawing.warnings.some(w => /no drawing for pose "lying-side"/.test(w)));
});
