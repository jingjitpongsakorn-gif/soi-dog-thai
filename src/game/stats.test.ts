import test from 'node:test';
import assert from 'node:assert/strict';
import { BREEDS, computeLoadout, equippedSkills, isRankedLegal, ITEMS, skillCooldownFor } from './stats';

test('mutt with no items: spd 5, power 0, skills dash + bark, 100 hp, base walk speed', () => {
  const l = computeLoadout(0, []);
  assert.equal(l.spd, 5);
  assert.equal(l.power, 0);
  assert.deepEqual(l.skills, ['dash', 'bark']);
  assert.equal(l.maxHp, 100);
  assert.ok(Math.abs(l.walkSpeed - 7.4) < 1e-9);
  assert.equal(isRankedLegal(l), true);
  assert.deepEqual(equippedSkills(l), ['bark', null]);
});

test('firedog + fire collar: pwr 9, unlocks fire_breath, fire perk', () => {
  const l = computeLoadout(3, [11]);
  assert.equal(l.pwr, 9);
  assert.ok(l.skills.includes('fire_breath'));
  assert.equal(l.fireMul, 1.25);
  assert.deepEqual(equippedSkills(l), ['fire_breath', 'bark']);
});

test('three collars are power 9 and not ranked legal', () => {
  const l = computeLoadout(0, [11, 12, 13]);
  assert.equal(l.power, 9);
  assert.equal(isRankedLegal(l), false);
  assert.deepEqual(equippedSkills(l), ['fire_breath', 'frost_howl']);
});

test('bangkaew hits 15% harder; ice collar still cuts heat gain 15%', () => {
  const mutt = computeLoadout(0, []);
  const bangkaew = computeLoadout(2, []);
  // bangkaew PWR 4 -> base 0.94, times the 1.15 perk
  assert.ok(Math.abs(bangkaew.damageMul - 0.94 * 1.15) < 1e-9);
  assert.ok(bangkaew.damageMul > mutt.damageMul);
  assert.equal(bangkaew.heatGainMul, 1);
  assert.ok(Math.abs(computeLoadout(2, [12]).heatGainMul - 0.85) < 1e-9);
});

test('wind dodges 15% of hits; golden retriever is a free shield breed', () => {
  assert.equal(computeLoadout(1, []).dodgeChance, 0.15);
  assert.equal(computeLoadout(0, []).dodgeChance, 0);
  assert.equal(BREEDS[4].key, 'golden');
  assert.equal(computeLoadout(4, []).breed, 4);
});

test('item mods apply: socks spd +2, gold bell pwr +2 end -1, duplicates and bad ids ignored', () => {
  assert.equal(computeLoadout(0, [10]).spd, 7);
  const bell = computeLoadout(0, [14, 14, 99]);
  assert.equal(bell.pwr, 7);
  assert.equal(bell.end, 4);
  assert.equal(bell.power, 2);
  assert.equal(computeLoadout(42, []).breed, 0);
});

test('wind dash perk and PWR shorten cooldowns', () => {
  const wind = computeLoadout(1, []);
  const mutt = computeLoadout(0, []);
  assert.ok(skillCooldownFor('dash', wind) < skillCooldownFor('dash', mutt) * 0.9);
  assert.ok(skillCooldownFor('fire_breath', computeLoadout(3, [11])) < skillCooldownFor('fire_breath', mutt));
});

test('tables cover shared ids', () => {
  // 0 mutt and 4 golden are free (not tokens); 1–3 are ERC-1155 ids in SoiItems
  assert.deepEqual(Object.keys(BREEDS).map(Number), [0, 1, 2, 3, 4]);
  assert.deepEqual(Object.keys(ITEMS).map(Number), [10, 11, 12, 13, 14]);
  assert.equal(BREEDS[1].spd, 8);
  assert.equal(BREEDS[2].end, 8);
  assert.equal(BREEDS[3].pwr, 8);
});
