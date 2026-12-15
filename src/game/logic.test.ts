import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceQuestProgress,
  BARK_COOLDOWN,
  buildHudSnapshot,
  computeCompassInfo,
  createInitialSimulation,
  damagePlayer,
  DASH_COOLDOWN,
  levelRamp,
  resolveCircleVsBoxes,
  stepSimulation,
  telegraphFor,
} from './logic';
import {
  createEmptyScoreboards,
  getBestScoreForDifficulty,
  insertScoreEntry,
  sanitizePlayerName,
} from './scoreboard';
import {
  ARP_PATTERN,
  BASS_PATTERN,
  DRUM_PATTERN,
  getBgmTempo,
  getStepDurationSec,
  LEAD_PATTERN,
  midiToFreq,
  STEPS_PER_LOOP,
} from './chiptuneData';
import type { InputState } from './types';
import {
  GARLAND_SPAWN_SPOT,
  SEVEN_SOI_NAP_SPOT,
  SPIRIT_HOUSE_SPOT,
  WORLD_COLLIDERS,
} from './worldData';

function idleInput(overrides: Partial<InputState> = {}): InputState {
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

test('player spawns on open soi road without overlapping any building collider', () => {
  const sim = createInitialSimulation('playing', 0, 'medium');
  const resolved = resolveCircleVsBoxes(sim.player.x, sim.player.z, 0.55, WORLD_COLLIDERS);
  assert.equal(resolved.x, sim.player.x);
  assert.equal(resolved.z, sim.player.z);
});

test('player moves forward, jumps with gravity, and survives idle seconds safely', () => {
  const sim = createInitialSimulation('playing', 0, 'medium');
  const startZ = sim.player.z;

  for (let i = 0; i < 60; i++) {
    stepSimulation(sim, idleInput(), 0.033);
  }
  assert.equal(sim.phase, 'playing');
  assert.equal(sim.player.hearts, 4);

  for (let i = 0; i < 20; i++) {
    stepSimulation(sim, idleInput({ moveZ: 1 }), 0.033);
  }
  assert.ok(sim.player.z < startZ - 2, 'Dog should move north down the soi');

  stepSimulation(sim, idleInput({ jumpJustPressed: true, jumpHeld: true }), 0.033);
  assert.equal(sim.player.grounded, false);
  assert.ok(sim.player.y > 0.1);
});

test('Moo Ping Heist quest completes after collecting all 4 skewers and grants bonus time', () => {
  const sim = createInitialSimulation('playing', 0, 'medium');
  const initialTime = sim.timeRemaining;
  const skewers = sim.pickups.filter((p) => p.kind === 'moo_ping');
  assert.equal(skewers.length, 4);

  for (const s of skewers) {
    sim.player.x = s.x;
    sim.player.z = s.z;
    stepSimulation(sim, idleInput(), 0.016);
  }

  const quest = sim.quests.find((q) => q.id === 'moo_ping');
  assert.ok(quest?.completed, 'Moo Ping quest should be completed');
  assert.ok(sim.score >= 400, 'Score should include skewer pickups and quest reward');
  assert.ok(sim.timeRemaining > initialTime, 'Completing quest should award bonus sunset seconds');
});

test('Easy mode allows peaceful 7-Soi Cool Nap with 0 AC guards and heals a heart', () => {
  const sim = createInitialSimulation('playing', 0, 'easy');
  assert.equal(sim.guards.length, 0);
  sim.player.hearts = 3;
  sim.player.x = SEVEN_SOI_NAP_SPOT.x;
  sim.player.z = SEVEN_SOI_NAP_SPOT.z;

  for (let i = 0; i < 100; i++) {
    stepSimulation(sim, idleInput({ interact: true }), 0.033);
  }

  const napQuest = sim.quests.find((q) => q.id === 'seven_nap');
  assert.ok(napQuest?.completed, '7-Soi nap quest should complete after 3s');
  assert.equal(sim.player.hearts, 4, 'Refreshing AC nap should restore 1 heart');
});

test('Medium & Hard modes spawn 7-Soi Store Guard who disrupts AC nap and retreats when barked at', () => {
  const sim = createInitialSimulation('playing', 0, 'medium');
  assert.equal(sim.guards.length, 1);

  // Move Somchai into 7-Soi AC zone and start napping
  sim.player.x = SEVEN_SOI_NAP_SPOT.x;
  sim.player.z = SEVEN_SOI_NAP_SPOT.z;
  const warnEvents = stepSimulation(sim, idleInput({ interact: true }), 0.033);
  assert.ok(warnEvents.some((e) => e.type === 'guard_warn'), 'Guard should warn when dog naps at 7-Soi');
  assert.equal(sim.guards[0].state, 'telegraph');

  // Let telegraph complete -> guard walks over to disrupt nap
  for (let i = 0; i < 30; i++) {
    stepSimulation(sim, idleInput({ interact: true }), 0.033);
  }
  assert.equal(sim.guards[0].state, 'disrupt');

  // Barking startles guard into retreat!
  const barkEvents = stepSimulation(sim, idleInput({ barkJustPressed: true }), 0.033);
  assert.ok(barkEvents.some((e) => e.type === 'guard_startled'));
  assert.equal(sim.guards[0].state, 'stunned_retreat');
});

test('Hard mode scales disruptors (2 Tuk-Tuks, 3 Aunties, 1 Guard) and deals 2 hearts per heavy hit', () => {
  const sim = createInitialSimulation('playing', 0, 'hard');
  assert.equal(sim.tukTuks.length, 2);
  assert.equal(sim.aunties.length, 3);
  assert.equal(sim.guards.length, 1);
  assert.equal(sim.timeRemaining, 125);

  // Single hit deals 2 hearts in Hard mode
  damagePlayer(sim, 1, 0, [], 'Hard hit');
  assert.equal(sim.player.hearts, 2);

  // Second hit finishes all 4 hearts -> Game Over
  sim.player.invulnTimer = 0;
  damagePlayer(sim, 1, 0, [], 'Second hard hit');
  assert.equal(sim.player.hearts, 0);
  assert.equal(sim.phase, 'gameover');
  assert.equal(sim.outcome, 'defeat_hearts');
});

test('Spirit House Garland fetch & delivery completes quest', () => {
  const sim = createInitialSimulation('playing', 0, 'easy');
  sim.player.x = GARLAND_SPAWN_SPOT.x;
  sim.player.z = GARLAND_SPAWN_SPOT.z;
  stepSimulation(sim, idleInput(), 0.016);
  assert.equal(sim.player.carryingGarland, true);

  sim.player.x = SPIRIT_HOUSE_SPOT.x;
  sim.player.z = SPIRIT_HOUSE_SPOT.z;
  stepSimulation(sim, idleInput(), 0.016);
  assert.equal(sim.player.carryingGarland, false);
  const spiritQuest = sim.quests.find((q) => q.id === 'spirit_garland');
  assert.ok(spiritQuest?.completed);
});

test('Barking near Tuk-Tuk and Alley Cats advances both quests', () => {
  const sim = createInitialSimulation('playing', 0, 'medium');

  sim.player.x = sim.tukTuks[0].x + 2.5;
  sim.player.z = sim.tukTuks[0].z;
  const evs = stepSimulation(sim, idleInput({ barkJustPressed: true }), 0.016);
  assert.ok(evs.some((e) => e.type === 'tuk_tuk_honk'));
  assert.equal(sim.quests.find((q) => q.id === 'tuk_tuk_bark')?.current, 1);

  sim.player.barkCooldown = 0;
  sim.hitstopTimer = 0;
  sim.player.x = sim.cats[0].x + 1.5;
  sim.player.z = sim.cats[0].z;
  const catEvs = stepSimulation(sim, idleInput({ barkJustPressed: true }), 0.016);
  assert.ok(catEvs.some((e) => e.type === 'cat_scared'));
  assert.equal(sim.cats[0].chasedOff, true);
  assert.equal(sim.quests.find((q) => q.id === 'soi_cats')?.current, 1);
});

function clearAllSideQuests(sim: ReturnType<typeof createInitialSimulation>, events: ReturnType<typeof stepSimulation>) {
  advanceQuestProgress(sim, 'moo_ping', 4, events);
  advanceQuestProgress(sim, 'seven_nap', 1, events);
  advanceQuestProgress(sim, 'tuk_tuk_bark', 3, events);
  advanceQuestProgress(sim, 'spirit_garland', 1, events);
  advanceQuestProgress(sim, 'soi_cats', 3, events);
}

test('clearing all 5 side quests starts the next level instead of ending the run', () => {
  const sim = createInitialSimulation('playing', 0, 'hard');
  const events: ReturnType<typeof stepSimulation> = [];
  const timeBefore = sim.timeRemaining;
  clearAllSideQuests(sim, events);

  assert.equal(sim.phase, 'playing');
  assert.equal(sim.outcome, 'none');
  assert.equal(sim.level, 2);
  assert.equal(sim.activeQuestIndex, 0);
  assert.ok(sim.quests.every((q) => !q.completed && q.current === 0));
  assert.ok(sim.pickups.every((p) => !p.collected));
  assert.ok(sim.timeRemaining > timeBefore);
  assert.ok(events.some((e) => e.type === 'quest_complete' && e.label === 'Level 2'));
  assert.ok(!events.some((e) => e.type === 'victory'));
});

test('the endless loop keeps going through several levels and the level climbs each time', () => {
  const sim = createInitialSimulation('playing', 0, 'medium');
  const events: ReturnType<typeof stepSimulation> = [];
  for (let cycle = 1; cycle <= 4; cycle++) {
    assert.equal(sim.level, cycle);
    clearAllSideQuests(sim, events);
  }
  assert.equal(sim.level, 5);
  assert.equal(sim.phase, 'playing');
});

test('hazard speed keeps rising with level without a cap, and telegraphs stay readable', () => {
  assert.equal(levelRamp(1), 1);
  assert.ok(levelRamp(10) > levelRamp(5));
  assert.ok(levelRamp(40) > 3, 'speed is uncapped');
  assert.equal(telegraphFor(0.55, 1), 0.55);
  assert.ok(telegraphFor(0.55, 4) < 0.55);
  assert.equal(telegraphFor(0.55, 50), 0.25, 'telegraph floor keeps the warning readable');
});

test('losing all hearts on Medium or running out of sunset time triggers defeat', () => {
  const simHearts = createInitialSimulation('playing', 0, 'medium');
  for (let i = 0; i < 4; i++) {
    simHearts.player.invulnTimer = 0;
    damagePlayer(simHearts, 1, 0, [], 'Hit');
  }
  assert.equal(simHearts.phase, 'gameover');
  assert.equal(simHearts.outcome, 'defeat_hearts');

  const simTime = createInitialSimulation('playing', 0, 'medium');
  simTime.timeRemaining = 0.01;
  stepSimulation(simTime, idleInput(), 0.03);
  assert.equal(simTime.phase, 'gameover');
  assert.equal(simTime.outcome, 'defeat_time');
});

test('compass bearing points straight ahead (0 deg) and HUD snapshot reflects difficulty', () => {
  const info = computeCompassInfo(0, 10, 0, { x: 0, z: -10 });
  assert.equal(Math.round(info.angleDeg), 0);
  assert.equal(info.distance, 20);

  const sim = createInitialSimulation('playing', 0, 'hard');
  const hud = buildHudSnapshot(sim, 0);
  assert.equal(hud.totalQuests, 5);
  assert.equal(hud.difficulty, 'hard');
  assert.equal(hud.damagePerHit, 2);
});

test('Sonic Bark and Soi Dash skills enforce cooldowns, burst speed, and dodge i-frames', () => {
  const sim = createInitialSimulation('playing', 0, 'hard');
  sim.player.stamina = 40;

  // Bark sets 3.2s cooldown and blocks immediate repeat
  const firstBark = stepSimulation(sim, idleInput({ barkJustPressed: true }), 0.033);
  assert.ok(firstBark.some((e) => e.type === 'bark'));
  assert.ok(sim.player.barkCooldown > BARK_COOLDOWN - 0.1);
  const blockedBark = stepSimulation(sim, idleInput({ barkJustPressed: true }), 0.033);
  assert.equal(blockedBark.some((e) => e.type === 'bark'), false);

  // Soi Dash sets 6.0s cooldown, gives burst speed, stamina refill, and i-frames
  const dashEvents = stepSimulation(sim, idleInput({ moveZ: 1, dashJustPressed: true }), 0.033);
  assert.ok(dashEvents.some((e) => e.type === 'dash'));
  assert.equal(sim.player.isDashing, true);
  assert.ok(sim.player.dashCooldown > DASH_COOLDOWN - 0.1);
  assert.ok(sim.player.stamina >= 65, 'Dash should refill stamina');
  assert.ok(sim.player.invulnTimer > 0.4, 'Dash should grant dodge i-frames');

  // Cannot take damage during Dash i-frames
  const tookDamage = damagePlayer(sim, 1, 0, [], 'Should dodge');
  assert.equal(tookDamage, false);
  assert.equal(sim.player.hearts, 4);

  const hud = buildHudSnapshot(sim, 0);
  assert.ok(hud.barkCooldown > 0 && hud.barkCooldownRatio > 0);
  assert.ok(hud.dashCooldown > 0 && hud.dashCooldownRatio > 0);
});

test('Per-mode scoreboard isolates Easy/Medium/Hard, sorts properly, and sanitizes names', () => {
  assert.equal(sanitizePlayerName('   '), 'Somchai');
  assert.equal(sanitizePlayerName('  เจ้าตูบ  ซอย 9  '), 'เจ้าตูบ ซอย 9');

  let boards = createEmptyScoreboards();
  for (let i = 1; i <= 6; i++) {
    const res = insertScoreEntry(boards, {
      playerName: `Dog ${i}`,
      difficulty: 'hard',
      score: i * 500,
      questsCompleted: 5,
      totalQuests: 5,
      elapsedPlayTime: 60 - i,
      outcome: 'victory',
    });
    boards = res.boards;
  }

  // Easy and Medium remain untouched
  assert.equal(boards.easy.length, 0);
  assert.equal(boards.medium.length, 0);
  // Hard keeps top 5 sorted descending by score
  assert.equal(boards.hard.length, 5);
  assert.equal(boards.hard[0].playerName, 'Dog 6');
  assert.equal(boards.hard[0].score, 3000);
  assert.equal(boards.hard[4].score, 1000);
  assert.equal(getBestScoreForDifficulty(boards, 'hard'), 3000);
});

test('Pixel arcade chiptune sequencer patterns align across 64 steps and scale tempo by difficulty', () => {
  assert.equal(LEAD_PATTERN.length, STEPS_PER_LOOP);
  assert.equal(ARP_PATTERN.length, STEPS_PER_LOOP);
  assert.equal(BASS_PATTERN.length, STEPS_PER_LOOP);
  assert.equal(DRUM_PATTERN.length, STEPS_PER_LOOP);

  assert.equal(midiToFreq(0), 0);
  assert.ok(Math.abs(midiToFreq(69) - 440) < 0.001, 'MIDI 69 should be A4 = 440Hz');
  assert.ok(Math.abs(midiToFreq(60) - 261.6256) < 0.01, 'MIDI 60 should be middle C');

  const titleBpm = getBgmTempo('title', 'medium');
  const easyBpm = getBgmTempo('playing', 'easy');
  const medBpm = getBgmTempo('playing', 'medium');
  const hardBpm = getBgmTempo('playing', 'hard');

  assert.ok(titleBpm < easyBpm && easyBpm < medBpm && medBpm < hardBpm);
  assert.ok(getStepDurationSec(hardBpm) < getStepDurationSec(easyBpm));
});

