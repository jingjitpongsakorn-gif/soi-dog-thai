// Last Dog Standing: player + 7 seeded bot dogs, shrinking sun ring.
import {
  applySkillHit,
  DASH_RAM_RADIUS,
  emptyCooldowns,
  HEAT_STROKE_HP,
  isOutsideRing,
  RING_BURN_HP,
  tickHeat,
  BARK_HIT_RADIUS,
  FIRE_RANGE,
} from './combat';
import { castSkill, createInitialSimulation, DOG_RADIUS, hurtPlayerHp, normalizeAngle, resolveCircleVsBoxes, stepSimulation, WALK_SPEED } from './logic';
import { BREEDS, computeLoadout, equippedSkills, type BreedId, type ItemId, type Loadout, type SkillId } from './stats';
import type { BotDog, InputState, SimEvent, SimulationState, SunRing } from './types';
import { SHADE_ZONES, WORLD_COLLIDERS } from './worldData';

export type BattleState = SimulationState & { battle: NonNullable<SimulationState['battle']> };

export const BOT_COUNT = 7;
export const RING_CENTER = { x: 0, z: 3 };
export const RING_STEP_SECONDS = 20;
/** Radius per stage; stage advances every 20 s. Reaches 0 at 140 s. */
export const RING_RADII = [30, 23, 17, 12, 8, 5, 2.5, 0];
const RING_LERP_RATE = 2.2; // units/s while shrinking
const BOT_SPEED_MUL = 0.82;
/** Bots hit softer than the player so fights last and the player can carry. */
const BOT_DAMAGE_MUL = 0.5;
const BOT_NAMES = ['ตูบ', 'ดำ', 'ขาว', 'โกโก้', 'ส้มโอ', 'บราวนี่', 'ถั่วแดง'];

const BOT_SPAWNS = [
  { x: -5, z: 15 },
  { x: 5, z: 15 },
  { x: -5, z: 4 },
  { x: 5, z: 4 },
  { x: -5, z: -7 },
  { x: 5, z: -7 },
  { x: 0, z: -14 },
];

/** mulberry32 step on a stored state; returns [0,1). */
export function nextRandom(b: { rngState: number }): number {
  b.rngState = (b.rngState + 0x6d2b79f5) | 0;
  let t = b.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Same seed for everyone on a UTC day (ranked). */
export function dailySeed(now = Date.now()): number {
  return Math.floor(now / 86_400_000);
}

export function battleScore(aliveTime: number, kills: number, won: boolean): number {
  return Math.floor(aliveTime * 10) + kills * 150 + (won ? 1000 : 0);
}

function makeBot(index: number, rng: { rngState: number }): BotDog {
  const breed = Math.floor(nextRandom(rng) * 5) as BreedId;
  const items: ItemId[] = [];
  if (nextRandom(rng) < 0.75) items.push((11 + Math.floor(nextRandom(rng) * 3)) as ItemId);
  if (nextRandom(rng) < 0.3) items.push(nextRandom(rng) < 0.5 ? 10 : 14);
  const base = computeLoadout(breed, items);
  const loadout: Loadout = { ...base, damageMul: base.damageMul * BOT_DAMAGE_MUL };
  const spawn = BOT_SPAWNS[index % BOT_SPAWNS.length];
  const pos = resolveCircleVsBoxes(spawn.x, spawn.z, DOG_RADIUS, WORLD_COLLIDERS);
  return {
    id: `bot${index}`,
    name: `${BOT_NAMES[index % BOT_NAMES.length]} (${BREEDS[breed].name})`,
    breed,
    loadout,
    slots: equippedSkills(loadout),
    x: pos.x,
    y: 0,
    z: pos.z,
    vx: 0,
    vz: 0,
    heading: Math.atan2(RING_CENTER.x - pos.x, RING_CENTER.z - pos.z),
    hp: loadout.maxHp,
    maxHp: loadout.maxHp,
    heat: 0,
    stunTimer: 0,
    slowTimer: 0,
    mudShieldTimer: 0,
    invulnTimer: 0,
    heatGainMul: loadout.heatGainMul,
    lastHitBy: null,
    shieldCharges: breed === 4 ? 1 : 0,
    dodgeChance: loadout.dodgeChance,
    stamina: 100,
    skillCooldowns: emptyCooldowns(),
    dashActiveTimer: 0,
    barkActiveTimer: 0,
    alive: true,
    brain: 'seek',
    aiTimer: 0.6 + nextRandom(rng) * 0.8, // short grace period at the start
    strafeDir: nextRandom(rng) < 0.5 ? -1 : 1,
    targetId: null,
    distanceTraveled: 0,
  };
}

export function createBattleSimulation(loadout: Loadout, seed: number, ranked = false): BattleState {
  const sim = createInitialSimulation('playing', 0, 'medium', loadout);
  const rng = { rngState: seed | 0 };
  const bots: BotDog[] = [];
  for (let i = 0; i < BOT_COUNT; i++) bots.push(makeBot(i, rng));
  const ring: SunRing = {
    x: RING_CENTER.x,
    z: RING_CENTER.z,
    radius: RING_RADII[0],
    targetRadius: RING_RADII[0],
    stage: 0,
    nextShrinkIn: RING_STEP_SECONDS,
  };
  const state: BattleState = {
    ...sim,
    mode: 'battle',
    timeRemaining: 9999,
    maxTime: 9999,
    quests: [],
    pickups: [],
    tukTuks: [],
    aunties: [],
    guards: [],
    cats: [],
    bots,
    battle: { seed, rngState: rng.rngState, ranked, kills: 0, won: false, placement: 0, ring },
    bannerText: 'Last Dog Standing! อยู่ในวงแดด หาที่ร่ม',
    bannerTimer: 3,
  };
  return state;
}

function aliveBots(state: BattleState): BotDog[] {
  return state.bots.filter((b) => b.alive);
}

function updateRing(state: BattleState, dt: number, events: SimEvent[]): void {
  const ring = state.battle.ring;
  ring.nextShrinkIn -= dt;
  if (ring.nextShrinkIn <= 0 && ring.stage < RING_RADII.length - 1) {
    ring.stage += 1;
    ring.targetRadius = RING_RADII[ring.stage];
    ring.nextShrinkIn += RING_STEP_SECONDS;
    state.bannerText = 'วงแดดหดลง! The sun ring is shrinking';
    state.bannerTimer = 2.4;
    events.push({ type: 'ring_shrink', x: ring.x, y: 0, z: ring.z });
  }
  if (ring.stage >= RING_RADII.length - 1) ring.nextShrinkIn = 0;
  if (ring.radius > ring.targetRadius) {
    ring.radius = Math.max(ring.targetRadius, ring.radius - RING_LERP_RATE * dt);
  }
}

interface Target {
  id: string;
  x: number;
  z: number;
}

function nearestEnemy(state: BattleState, bot: BotDog): Target | null {
  let best: Target | null = null;
  let bestD = Infinity;
  const consider = (id: string, x: number, z: number) => {
    const d = Math.hypot(x - bot.x, z - bot.z);
    if (d < bestD) {
      bestD = d;
      best = { id, x, z };
    }
  };
  if (state.phase === 'playing' && state.player.hp > 0) consider('player', state.player.x, state.player.z);
  for (const o of state.bots) if (o.alive && o.id !== bot.id) consider(o.id, o.x, o.z);
  return best;
}

function nearestShadeInRing(state: BattleState, bot: BotDog): { x: number; z: number } {
  const ring = state.battle.ring;
  let best = { x: ring.x, z: ring.z };
  let bestD = Infinity;
  for (const s of SHADE_ZONES) {
    if (Math.hypot(s.x - ring.x, s.z - ring.z) > ring.radius - 1) continue;
    const d = Math.hypot(s.x - bot.x, s.z - bot.z);
    if (d < bestD) {
      bestD = d;
      best = { x: s.x, z: s.z };
    }
  }
  return best;
}

function botHas(bot: BotDog, skill: SkillId): boolean {
  return skill === 'dash' || bot.slots.includes(skill);
}

function botTryCast(state: BattleState, bot: BotDog, skill: SkillId, events: SimEvent[]): boolean {
  if (!botHas(bot, skill)) return false;
  const ok = castSkill(state, bot, bot.loadout, skill, events);
  if (ok && skill === 'dash') {
    bot.dashActiveTimer = 0.42;
    bot.invulnTimer = Math.max(bot.invulnTimer, 0.5);
  }
  if (ok && skill === 'bark') bot.barkActiveTimer = 0.32;
  return ok;
}

function updateBot(state: BattleState, bot: BotDog, dt: number, events: SimEvent[]): void {
  const ring = state.battle.ring;
  bot.stunTimer = Math.max(0, bot.stunTimer - dt);
  bot.slowTimer = Math.max(0, bot.slowTimer - dt);
  bot.mudShieldTimer = Math.max(0, bot.mudShieldTimer - dt);
  bot.invulnTimer = Math.max(0, bot.invulnTimer - dt);
  bot.dashActiveTimer = Math.max(0, bot.dashActiveTimer - dt);
  bot.barkActiveTimer = Math.max(0, bot.barkActiveTimer - dt);
  bot.stamina = Math.min(100, bot.stamina + 18 * dt);
  for (const k of Object.keys(bot.skillCooldowns) as SkillId[]) {
    bot.skillCooldowns[k] = Math.max(0, bot.skillCooldowns[k] - dt);
  }

  if (tickHeat(bot, dt, { ring })) {
    bot.hp = Math.max(0, bot.hp - HEAT_STROKE_HP);
    events.push({ type: 'heat_stroke', x: bot.x, y: 1.2, z: bot.z, source: bot.id });
  }
  if (isOutsideRing(bot.x, bot.z, ring)) bot.hp = Math.max(0, bot.hp - RING_BURN_HP * dt);
  if (bot.hp <= 0) return;

  // Knockback decay
  const decay = Math.exp(-6 * dt);
  let mvx = bot.vx;
  let mvz = bot.vz;
  bot.vx *= decay;
  bot.vz *= decay;

  if (bot.stunTimer <= 0) {
    // Brain decisions on a reaction timer
    bot.aiTimer -= dt;
    const enemy = nearestEnemy(state, bot);
    const enemyDist = enemy ? Math.hypot(enemy.x - bot.x, enemy.z - bot.z) : Infinity;
    if (bot.aiTimer <= 0) {
      bot.aiTimer = 0.45 + nextRandom(state.battle) * 0.5;
      if (bot.brain === 'cool' && bot.heat < 35) bot.brain = 'seek';
      if (bot.heat > 70) bot.brain = 'cool';
      else if (bot.brain !== 'cool') bot.brain = enemyDist < 6 ? 'attack' : 'seek';
      bot.targetId = enemy?.id ?? null;

      // Skill use
      if (bot.brain === 'cool') {
        if (!botTryCast(state, bot, 'frost_howl', events)) botTryCast(state, bot, 'mud_roll', events);
      } else if (enemy) {
        bot.heading = Math.atan2(enemy.x - bot.x, enemy.z - bot.z);
        if (enemyDist <= FIRE_RANGE - 0.5 && botTryCast(state, bot, 'fire_breath', events)) {
          // fired
        } else if (enemyDist <= BARK_HIT_RADIUS - 1 && botTryCast(state, bot, 'bark', events)) {
          // barked
        } else if (enemyDist <= 4 && botTryCast(state, bot, 'frost_howl', events)) {
          // slowed
        } else if (enemyDist > 3 && enemyDist < 8 && nextRandom(state.battle) < 0.35) {
          botTryCast(state, bot, 'dash', events);
        }
      }
    }

    // Movement goal
    let goalX = enemy ? enemy.x : ring.x;
    let goalZ = enemy ? enemy.z : ring.z;
    let keepDist = 0;
    const distToCenter = Math.hypot(bot.x - ring.x, bot.z - ring.z);
    if (distToCenter > ring.radius - 1.5) {
      goalX = ring.x;
      goalZ = ring.z;
    } else if (bot.brain === 'cool') {
      const shade = nearestShadeInRing(state, bot);
      goalX = shade.x;
      goalZ = shade.z;
    } else if (bot.brain === 'attack') {
      keepDist = 2.6;
    }

    const gx = goalX - bot.x;
    const gz = goalZ - bot.z;
    const gd = Math.hypot(gx, gz);
    const speed = bot.loadout.walkSpeed * BOT_SPEED_MUL * (bot.slowTimer > 0 ? 0.5 : 1);
    let dirX = 0;
    let dirZ = 0;
    if (gd > 0.05) {
      dirX = gx / gd;
      dirZ = gz / gd;
      if (keepDist > 0 && gd < keepDist) {
        // circle the target
        const px = -dirZ * bot.strafeDir;
        const pz = dirX * bot.strafeDir;
        dirX = px * 0.8 - dirX * 0.3;
        dirZ = pz * 0.8 - dirZ * 0.3;
      } else if (bot.brain === 'cool' && gd < 0.8) {
        dirX = 0;
        dirZ = 0;
      }
    }
    if (bot.dashActiveTimer > 0) {
      mvx += Math.sin(bot.heading) * 19.5;
      mvz += Math.cos(bot.heading) * 19.5;
    } else {
      mvx += dirX * speed;
      mvz += dirZ * speed;
      if (Math.abs(dirX) + Math.abs(dirZ) > 0.01) {
        const target = Math.atan2(dirX, dirZ);
        bot.heading = normalizeAngle(bot.heading + normalizeAngle(target - bot.heading) * (1 - Math.exp(-10 * dt)));
      }
    }
  }

  const prevX = bot.x;
  const prevZ = bot.z;
  const res = resolveCircleVsBoxes(bot.x + mvx * dt, bot.z + mvz * dt, DOG_RADIUS, WORLD_COLLIDERS);
  bot.x = res.x;
  bot.z = res.z;
  bot.distanceTraveled += Math.hypot(bot.x - prevX, bot.z - prevZ);

  // Dash ram
  if (bot.dashActiveTimer > 0) {
    if (state.player.hp > 0 && Math.hypot(state.player.x - bot.x, state.player.z - bot.z) <= DASH_RAM_RADIUS) {
      const dmg = applySkillHit(state.player, 'dash', bot.loadout.damageMul, bot.x, bot.z, bot.id);
      if (dmg > 0) hurtPlayerHp(state, 0, events, 'Rammed!');
    }
    for (const o of state.bots) {
      if (o === bot || !o.alive) continue;
      if (Math.hypot(o.x - bot.x, o.z - bot.z) <= DASH_RAM_RADIUS) {
        applySkillHit(o, 'dash', bot.loadout.damageMul, bot.x, bot.z, bot.id);
      }
    }
  }
}

function separateDogs(state: BattleState): void {
  const dogs: { x: number; z: number }[] = [];
  if (state.player.hp > 0) dogs.push(state.player);
  for (const b of state.bots) if (b.alive) dogs.push(b);
  const minD = DOG_RADIUS * 2;
  for (let i = 0; i < dogs.length; i++) {
    for (let j = i + 1; j < dogs.length; j++) {
      const a = dogs[i];
      const b = dogs[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d < minD && d > 1e-4) {
        const push = (minD - d) / 2;
        a.x -= (dx / d) * push;
        a.z -= (dz / d) * push;
        b.x += (dx / d) * push;
        b.z += (dz / d) * push;
      }
    }
  }
}

/** Step the battle: player via stepSimulation, then ring, bots, deaths, score. */
export function stepBattle(state: BattleState, input: InputState, rawDt: number): SimEvent[] {
  if (state.phase !== 'playing') return stepSimulation(state, input, rawDt);
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const hitstop = state.hitstopTimer > 0;
  const events = stepSimulation(state, input, rawDt);
  if (hitstop) return events;

  if (state.phase === 'playing') {
    updateRing(state, dt, events);

    // Player dash ram
    const p = state.player;
    if (p.isDashing) {
      for (const bot of aliveBots(state)) {
        if (Math.hypot(bot.x - p.x, bot.z - p.z) <= DASH_RAM_RADIUS) {
          const dmg = applySkillHit(bot, 'dash', state.loadout ? state.loadout.damageMul : 1, p.x, p.z, 'player');
          if (dmg > 0) events.push({ type: 'skill_hit', x: bot.x, y: 1, z: bot.z, label: `-${Math.round(dmg)}`, source: 'player' });
        }
      }
    }

    for (const bot of aliveBots(state)) updateBot(state, bot, dt, events);
    separateDogs(state);
  }

  // Deaths
  for (const bot of state.bots) {
    if (bot.alive && bot.hp <= 0) {
      bot.alive = false;
      if (bot.lastHitBy === 'player') {
        state.battle.kills += 1;
        state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.35);
        state.bannerText = `ล้ม ${bot.name}! +150`;
        state.bannerTimer = 2;
      }
      events.push({ type: 'bot_down', x: bot.x, y: 0.6, z: bot.z, label: bot.name, source: bot.lastHitBy ?? undefined });
    }
  }

  const botsLeft = aliveBots(state).length;
  const playerAlive = state.player.hp > 0 && state.phase === 'playing';
  if (playerAlive && botsLeft === 0) {
    state.battle.won = true;
    state.phase = 'gameover';
    state.outcome = 'victory';
    state.bannerText = 'หมาตัวสุดท้าย! Last Dog Standing!';
    state.bannerTimer = 5;
    events.push({ type: 'victory', x: state.player.x, y: 1, z: state.player.z });
  }
  if (state.phase === 'gameover') {
    // Player dead -> loss even if the last bot died on the same tick.
    state.battle.won = state.player.hp > 0 && botsLeft === 0;
    state.battle.placement = state.battle.won ? 1 : botsLeft + 1;
  }
  state.score = battleScore(state.elapsedPlayTime, state.battle.kills, state.battle.won);
  return events;
}

/** Walk-speed ratio helper for rendering bot legs. */
export function botSpeedRatio(bot: BotDog): number {
  return bot.loadout.walkSpeed / WALK_SPEED;
}
