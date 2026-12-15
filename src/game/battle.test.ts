import test from 'node:test';
import assert from 'node:assert/strict';
import { battleScore, createBattleSimulation, RING_RADII, stepBattle } from './battle';
import { castSkill, createInitialSimulation, stepSimulation } from './logic';
import { computeLoadout, skillCooldownFor } from './stats';
import type { InputState } from './types';

function idle(overrides: Partial<InputState> = {}): InputState {
  return {
    moveX: 0,
    moveZ: 0,
    sprint: false,
    interact: false,
    jumpHeld: false,
    jumpJustPressed: false,
    barkJustPressed: false,
    cameraYaw: 0,
    ...overrides,
  };
}

/** Battle with bots parked far away and frozen so tests control contact. */
function quietBattle(breed = 0, items: number[] = []) {
  const s = createBattleSimulation(computeLoadout(breed, items), 1234);
  s.bots.forEach((b, i) => {
    b.x = -22; // behind the west shophouses, inside the first ring
    b.z = i * 1.5;
    b.stunTimer = 999;
  });
  return s;
}

// ---- G2: heat / fatigue / skills ----

test('standing in the sun for 10 s raises heat by about 20', () => {
  const sim = createInitialSimulation('playing', 0, 'easy', computeLoadout(0, []));
  for (let i = 0; i < 200; i++) stepSimulation(sim, idle(), 0.05);
  assert.ok(sim.player.heat > 18 && sim.player.heat < 22, `heat ${sim.player.heat}`);
});

test('heat 100 triggers heat stroke: 2 s stun, -15 hp, heat back to 60', () => {
  const sim = createInitialSimulation('playing', 0, 'easy', computeLoadout(0, []));
  sim.player.heat = 99.99;
  const ev = stepSimulation(sim, idle(), 0.05);
  assert.ok(ev.some((e) => e.type === 'heat_stroke'));
  assert.ok(sim.player.stunTimer > 1.9);
  assert.equal(sim.player.hp, 85);
  assert.ok(Math.abs(sim.player.heat - 60) < 1);
  // stunned: cannot move
  const z0 = sim.player.z;
  for (let i = 0; i < 10; i++) stepSimulation(sim, idle({ moveZ: 1 }), 0.05);
  assert.ok(Math.abs(sim.player.z - z0) < 0.05);
});

test('fire breath: target heat +35, own heat +15, target takes damage', () => {
  const s = quietBattle(0, [11]);
  const target = s.bots[0];
  target.x = s.player.x;
  target.z = s.player.z - 2; // player faces -Z (heading PI)
  target.heat = 0;
  const hp0 = target.hp;
  const heat0 = s.player.heat;
  stepBattle(s, idle({ skill1JustPressed: true }), 0.016);
  assert.ok(target.heat >= 34, `target heat ${target.heat}`);
  assert.ok(s.player.heat >= heat0 + 14.9);
  assert.ok(target.hp < hp0);
});

test('frost howl lowers own heat by 40 and costs fatigue', () => {
  const s = quietBattle(0, [12]);
  s.player.heat = 80;
  stepBattle(s, idle({ skill1JustPressed: true }), 0.016);
  assert.ok(s.player.heat < 41, `heat ${s.player.heat}`);
  assert.ok(s.player.stamina <= 76);
});

test('mud roll blocks fire heat for 3 s', () => {
  const s = quietBattle(0, [13]);
  stepBattle(s, idle({ skill1JustPressed: true }), 0.016);
  assert.ok(s.player.mudShieldTimer > 2.9);
  const bot = s.bots[0];
  bot.stunTimer = 0;
  bot.slots = ['fire_breath', 'bark'];
  bot.x = s.player.x;
  bot.z = s.player.z - 2;
  bot.heading = 0; // facing +Z toward player
  const heat0 = s.player.heat;
  assert.equal(castSkill(s, bot, bot.loadout, 'fire_breath', []), true);
  assert.ok(s.player.heat <= heat0 + 0.01, 'fire heat blocked by mud');
});

test('cooldowns respect skillCdMul', () => {
  const fast = quietBattle(3, [11]); // pwr 9
  const slow = quietBattle(1, [11]); // pwr 4
  stepBattle(fast, idle({ skill1JustPressed: true }), 0.016);
  stepBattle(slow, idle({ skill1JustPressed: true }), 0.016);
  assert.ok(fast.player.skillCooldowns.fire_breath < slow.player.skillCooldowns.fire_breath);
  assert.ok(Math.abs(fast.player.skillCooldowns.fire_breath - skillCooldownFor('fire_breath', computeLoadout(3, [11]))) < 0.05);
  // blocked while on cooldown
  const heat = fast.player.heat;
  stepBattle(fast, idle({ skill1JustPressed: true }), 0.016);
  assert.ok(fast.player.heat < heat + 1);
});

// ---- G3: Last Dog Standing ----

test('same seed gives the same bot breeds and items; 7 bots', () => {
  const a = createBattleSimulation(computeLoadout(0, []), 42);
  const b = createBattleSimulation(computeLoadout(0, []), 42);
  const c = createBattleSimulation(computeLoadout(0, []), 43);
  assert.equal(a.bots.length, 7);
  assert.deepEqual(a.bots.map((x) => [x.breed, x.loadout.items]), b.bots.map((x) => [x.breed, x.loadout.items]));
  assert.notDeepEqual(
    a.bots.map((x) => [x.breed, x.loadout.items, x.strafeDir]),
    c.bots.map((x) => [x.breed, x.loadout.items, x.strafeDir]),
  );
});

test('no-wallet player (mutt, no items) idle: battle ends within 180 s', () => {
  const s = createBattleSimulation(computeLoadout(0, []), 7);
  let t = 0;
  while (s.phase === 'playing' && t < 180) {
    stepBattle(s, idle(), 0.05);
    t += 0.05;
  }
  assert.equal(s.phase, 'gameover');
  assert.ok(s.battle.placement >= 1 && s.battle.placement <= 8);
  assert.equal(s.score, battleScore(s.elapsedPlayTime, s.battle.kills, s.battle.won));
});

test('ring shrinks after 20 s', () => {
  const s = quietBattle();
  for (let i = 0; i < 400; i++) stepBattle(s, idle(), 0.05); // 20 s
  stepBattle(s, idle(), 0.05);
  stepBattle(s, idle(), 0.05);
  assert.equal(s.battle.ring.stage, 1);
  assert.ok(s.battle.ring.radius < RING_RADII[0]);
});

test('kill counts when a bot drops to 0 hp from a player skill; win when all bots are down', () => {
  const s = quietBattle(0, []);
  const bot = s.bots[0];
  bot.x = s.player.x + 1.5;
  bot.z = s.player.z;
  bot.hp = 1;
  stepBattle(s, idle({ skill1JustPressed: true }), 0.016); // slot 1 = bark
  assert.equal(bot.alive, false);
  assert.equal(s.battle.kills, 1);
  for (const b of s.bots) b.hp = 0;
  stepBattle(s, idle(), 0.016);
  assert.equal(s.phase, 'gameover');
  assert.equal(s.outcome, 'victory');
  assert.equal(s.battle.won, true);
  assert.equal(s.battle.placement, 1);
  assert.ok(s.score >= 1000 + 150);
});

test('solo loadout without bark (ice + mud) can still honk tuk-tuks and scare cats', () => {
  const sim = createInitialSimulation('playing', 0, 'easy', computeLoadout(0, [12, 13]));
  // stand next to a tuk-tuk and a cat, then howl (slot 1 = frost_howl)
  const tt = sim.tukTuks[0];
  sim.player.x = tt.x + 1.5;
  sim.player.z = tt.z;
  const cat = sim.cats[0];
  cat.x = sim.player.x + 2;
  cat.z = sim.player.z;
  stepSimulation(sim, idle({ skill1JustPressed: true }), 0.016);
  assert.equal(sim.quests.find((q) => q.id === 'tuk_tuk_bark')?.current, 1);
  assert.ok((sim.quests.find((q) => q.id === 'soi_cats')?.current ?? 0) >= 1);
});
