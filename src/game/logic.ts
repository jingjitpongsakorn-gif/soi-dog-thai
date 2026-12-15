import {
  applySkillHit,
  emptyCooldowns,
  HEAT_STROKE_HP,
  inSkillArea,
  isOutsideRing,
  RING_BURN_HP,
  tickHeat,
  FIRE_RANGE,
  FIRE_CONE_COS,
  FROST_RADIUS,
  FROST_SELF_COOL,
  MUD_SHIELD,
} from './combat';
import { equippedSkills, SKILLS, skillCooldownFor, type Loadout, type SkillId } from './stats';
import type {
  BotDog,
  Combatant,
  ColliderBox,
  HudSkillSlot,
  DifficultyLevel,
  GamePhase,
  HudSnapshot,
  InputState,
  QuestProgress,
  SimEvent,
  SimulationState,
  Vec2,
} from './types';
import {
  createInitialAunties,
  createInitialCats,
  createInitialGuards,
  createInitialPickups,
  createInitialTukTuks,
  DIFFICULTY_CONFIGS,
  GARLAND_SPAWN_SPOT,
  PLAYER_SPAWN,
  QUEST_DEFINITIONS,
  SEVEN_SOI_NAP_SPOT,
  SPIRIT_HOUSE_SPOT,
  TUK_TUK_WAYPOINTS,
  WORLD_COLLIDERS,
  WORLD_PLAY_HALF_EXTENT,
  isInShade,
} from './worldData';

const BEST_SCORE_STORAGE_KEY = 'soi_sunset_best_score_v1';

export const DOG_RADIUS = 0.55;
export const WALK_SPEED = 7.4;
export const SPRINT_SPEED = 12.2;
export const JUMP_VELOCITY = 8.4;
export const GRAVITY = 23.0;
export const COYOTE_TIME = 0.11;
export const JUMP_BUFFER_TIME = 0.12;
export const BARK_COOLDOWN = 3.2;
export const BARK_RADIUS = 5.4;
export const DASH_COOLDOWN = 6.0;
export const DASH_DURATION = 0.42;
export const DASH_SPEED = 19.5;
export const NAP_DURATION = 3.0;

// Endless loop tuning
export const CYCLE_TIME_BONUS = 20; // seconds added when a level starts
export const LEVEL_UP_SCORE = 300;
export const LEVEL_SPEED_STEP = 0.08; // hazard speed +8% per level, no cap
export const TELEGRAPH_FLOOR = 0.25; // warning time never drops below this (seconds)

/** Hazard speed multiplier. Grows with the level and has no cap, so the run keeps escalating. */
export function levelRamp(level: number): number {
  return 1 + LEVEL_SPEED_STEP * (Math.max(1, level) - 1);
}

/** Telegraph (warning) time shrinks with the level, down to a floor that stays readable. */
export function telegraphFor(base: number, level: number): number {
  return Math.max(TELEGRAPH_FLOOR, base - 0.04 * (Math.max(1, level) - 1));
}

export function createQuestProgressList(): QuestProgress[] {
  return QUEST_DEFINITIONS.map((q) => ({
    id: q.id,
    title: q.title,
    thaiLabel: q.thaiLabel,
    instruction: q.instruction,
    current: 0,
    target: q.targetCount,
    completed: false,
  }));
}

export function loadBestScore(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveBestScore(score: number): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(Math.max(0, Math.round(score))));
  } catch {
    // Ignore storage quota errors
  }
}

export function createInitialSimulation(
  phase: GamePhase = 'title',
  bestScore = loadBestScore(),
  difficulty: DifficultyLevel = 'medium',
  loadout: Loadout | null = null,
): SimulationState {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const quests = createQuestProgressList();
  const maxHp = loadout ? loadout.maxHp : 100;

  return {
    phase,
    outcome: 'none',
    difficulty,
    elapsedPlayTime: 0,
    timeRemaining: cfg.sunsetSeconds,
    maxTime: cfg.sunsetSeconds,
    score: 0,
    bestScore,
    combo: 1,
    comboTimer: 0,
    hitstopTimer: 0,
    cameraTrauma: 0,
    napProgress: 0,
    activeQuestIndex: 0,
    level: 1,
    quests,
    player: {
      x: PLAYER_SPAWN.x,
      y: PLAYER_SPAWN.y,
      z: PLAYER_SPAWN.z,
      vx: 0,
      vy: 0,
      vz: 0,
      heading: PLAYER_SPAWN.heading,
      grounded: true,
      coyoteTimer: COYOTE_TIME,
      jumpBufferTimer: 0,
      stamina: 100,
      maxStamina: 100,
      hearts: 4,
      maxHearts: 4,
      invulnTimer: 0,
      barkCooldown: 0,
      barkActiveTimer: 0,
      dashCooldown: 0,
      dashActiveTimer: 0,
      isSprinting: false,
      isDashing: false,
      isNapping: false,
      carryingGarland: false,
      distanceTraveled: 0,
      hurtFlashTimer: 0,
      id: 'player',
      hp: maxHp,
      maxHp,
      heat: 0,
      stunTimer: 0,
      slowTimer: 0,
      mudShieldTimer: 0,
      heatGainMul: loadout ? loadout.heatGainMul : 1,
      skillCooldowns: emptyCooldowns(),
      lastHitBy: null,
      shieldCharges: loadout?.breed === 4 ? 1 : 0,
      dodgeChance: loadout?.dodgeChance ?? 0,
    },
    pickups: createInitialPickups(),
    tukTuks: createInitialTukTuks(difficulty),
    aunties: createInitialAunties(difficulty),
    guards: createInitialGuards(difficulty),
    cats: createInitialCats(),
    bannerText: '',
    bannerTimer: 0,
    contextPrompt: null,
    mode: 'solo',
    loadout,
    bots: [],
    battle: null,
  };
}

/** Hearts are a view of hp: hpPerHeart = maxHp / maxHearts. */
export function syncHearts(p: SimulationState['player']): void {
  const per = p.maxHp / p.maxHearts;
  p.hearts = Math.max(0, Math.min(p.maxHearts, Math.ceil(p.hp / per - 1e-9)));
}

/**
 * Remove hp from the player (heat stroke, ring burn, bot skills) and end the run at 0 hp.
 * Pass amount 0 when the hp was already removed (applySkillHit) to just run feedback + death check.
 */
export function hurtPlayerHp(
  state: SimulationState,
  amount: number,
  events: SimEvent[],
  reason: string,
  feedback = true,
): void {
  const p = state.player;
  if (state.phase !== 'playing') return;
  p.hp = Math.max(0, p.hp - amount);
  syncHearts(p);
  if (feedback) {
    p.hurtFlashTimer = 0.3;
    state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.4);
    state.bannerText = reason;
    state.bannerTimer = 1.6;
    events.push({ type: 'player_hurt', x: p.x, y: p.y + 0.6, z: p.z, label: reason });
  }
  if (p.hp <= 0) {
    state.phase = 'gameover';
    state.outcome = 'defeat_hearts';
    events.push({ type: 'defeat', x: p.x, y: p.y, z: p.z });
  }
}

/** Everyone a caster's skill can hit in battle (player + live bots, minus the caster). */
function combatTargets(state: SimulationState, casterId: string): Combatant[] {
  const out: Combatant[] = [];
  if (state.mode === 'battle' && casterId !== 'player' && state.phase === 'playing') out.push(state.player);
  for (const b of state.bots) {
    if (b.alive && b.id !== casterId) out.push(b);
  }
  return out;
}

/** Apply a skill from caster to every combatant in its area. */
export function hitCombatants(
  state: SimulationState,
  caster: Combatant,
  skill: SkillId,
  power: number,
  events: SimEvent[],
): void {
  for (const t of combatTargets(state, caster.id)) {
    if (!inSkillArea(caster, t, skill)) continue;
    const dmg = applySkillHit(t, skill, power, caster.x, caster.z, caster.id);
    if (t.id === 'player') {
      if (dmg > 0) hurtPlayerHp(state, 0, events, `${SKILLS[skill].nameEn}!`);
    } else if (dmg > 0) {
      events.push({ type: 'skill_hit', x: t.x, y: 1, z: t.z, label: `-${Math.round(dmg)}`, source: caster.id });
    }
  }
}

type SkillCaster = Combatant & { stamina: number; skillCooldowns: Record<SkillId, number> };

/**
 * Cast fire_breath / frost_howl / mud_roll (and bark / dash for bots). Player bark/dash keep their
 * legacy code paths in stepSimulation. Returns true when the skill fired.
 */
export function castSkill(
  state: SimulationState,
  caster: SkillCaster,
  loadout: Loadout | null,
  skill: SkillId,
  events: SimEvent[],
): boolean {
  if (caster.stunTimer > 0 || caster.hp <= 0) return false;
  if (caster.skillCooldowns[skill] > 0) return false;
  const def = SKILLS[skill];
  if (caster.stamina < def.fatigueCost) return false;

  caster.skillCooldowns[skill] = loadout ? skillCooldownFor(skill, loadout) : def.cooldown;
  caster.stamina = Math.max(0, caster.stamina - def.fatigueCost);
  caster.heat = Math.min(100, caster.heat + def.heatCost);

  const dmgMul = loadout ? loadout.damageMul : 1;
  const power = skill === 'fire_breath' ? dmgMul * (loadout ? loadout.fireMul : 1) : dmgMul;

  if (skill === 'frost_howl') caster.heat = Math.max(0, caster.heat - FROST_SELF_COOL);
  if (skill === 'mud_roll') caster.mudShieldTimer = MUD_SHIELD;

  if (skill !== 'mud_roll' && skill !== 'dash') hitCombatants(state, caster, skill, power, events);
  if (caster.id === 'player' && state.mode === 'solo') scareSoloNpcs(state, caster, skill, events);

  events.push({
    type: skill === 'bark' ? 'bark' : skill === 'dash' ? 'dash' : skill,
    x: caster.x,
    y: caster.y + 0.6,
    z: caster.z,
    heading: caster.heading,
    source: caster.id,
  });
  return true;
}

/** Solo mode: fire breath scares cats / aunties / guards in its cone, frost howl startles aunties / guards. */
function scareSoloNpcs(state: SimulationState, caster: Combatant, skill: SkillId, events: SimEvent[]): void {
  if (skill !== 'fire_breath' && skill !== 'frost_howl') return;
  const hits = (x: number, z: number): boolean => {
    const dx = x - caster.x;
    const dz = z - caster.z;
    const d = Math.hypot(dx, dz);
    if (skill === 'frost_howl') return d <= FROST_RADIUS;
    if (d > FIRE_RANGE + 0.8) return false;
    if (d < 0.8) return true;
    return (dx * Math.sin(caster.heading) + dz * Math.cos(caster.heading)) / d >= FIRE_CONE_COS - 0.1;
  };
  // Fire / frost also honk tuk-tuks and scare cats so loadouts without bark can finish every quest.
  for (const tt of state.tukTuks) {
    if (tt.barkedCooldown > 0) continue;
    const near = Math.hypot(tt.x - caster.x, tt.z - caster.z) <= (skill === 'frost_howl' ? FROST_RADIUS + 1.8 : FIRE_RANGE + 1.8);
    if (!near || (skill === 'fire_breath' && !hits(tt.x, tt.z) && Math.hypot(tt.x - caster.x, tt.z - caster.z) > 2.5)) continue;
    tt.barkedCooldown = 2.0;
    tt.boostTimer = 1.6;
    addScoreWithCombo(state, 120);
    events.push({ type: 'tuk_tuk_honk', x: tt.x, y: 1.2, z: tt.z, label: 'BEEP BEEP!' });
    advanceQuestProgress(state, 'tuk_tuk_bark', 1, events);
  }
  {
    for (const cat of state.cats) {
      if (cat.chasedOff || !hits(cat.x, cat.z)) continue;
      const dist = Math.hypot(cat.x - caster.x, cat.z - caster.z);
      cat.chasedOff = true;
      cat.fleeTimer = 2.6;
      const inv = dist > 0.01 ? 1 / dist : 1;
      cat.fleeDirX = (cat.x - caster.x) * inv;
      cat.fleeDirZ = (cat.z - caster.z) * inv;
      addScoreWithCombo(state, 160);
      events.push({ type: 'cat_scared', x: cat.x, y: 0.6, z: cat.z, label: 'HISSS!' });
      advanceQuestProgress(state, 'soi_cats', 1, events);
    }
  }
  for (const a of state.aunties) {
    if ((a.state === 'chase' || a.state === 'telegraph') && hits(a.x, a.z)) {
      a.state = 'return';
      a.stateTimer = 0;
    }
  }
  for (const g of state.guards) {
    if (g.state !== 'stunned_retreat' && hits(g.x, g.z)) {
      g.state = 'stunned_retreat';
      g.stateTimer = 3.8;
      addScoreWithCombo(state, 80);
      events.push({ type: 'guard_startled', x: g.x, y: 1.5, z: g.z, label: 'WHOA!' });
    }
  }
}

function legacyOrLoadoutCd(state: SimulationState, skill: 'bark' | 'dash', legacy: number): number {
  return state.loadout ? skillCooldownFor(skill, state.loadout) : legacy;
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function resolveCircleVsBoxes(
  x: number,
  z: number,
  radius: number,
  colliders: ColliderBox[],
): Vec2 {
  let outX = Math.max(-WORLD_PLAY_HALF_EXTENT + radius, Math.min(WORLD_PLAY_HALF_EXTENT - radius, x));
  let outZ = Math.max(-WORLD_PLAY_HALF_EXTENT + radius, Math.min(WORLD_PLAY_HALF_EXTENT - radius, z));

  for (const box of colliders) {
    const closestX = Math.max(box.minX, Math.min(outX, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(outZ, box.maxZ));
    const dx = outX - closestX;
    const dz = outZ - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        outX += (dx / dist) * push;
        outZ += (dz / dist) * push;
      } else {
        const leftPen = Math.abs(outX - box.minX);
        const rightPen = Math.abs(box.maxX - outX);
        const topPen = Math.abs(outZ - box.minZ);
        const bottomPen = Math.abs(box.maxZ - outZ);
        const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
        if (minPen === leftPen) outX = box.minX - radius;
        else if (minPen === rightPen) outX = box.maxX + radius;
        else if (minPen === topPen) outZ = box.minZ - radius;
        else outZ = box.maxZ + radius;
      }
    }
  }

  return { x: outX, z: outZ };
}

export function addScoreWithCombo(state: SimulationState, basePoints: number): number {
  const diffMult = DIFFICULTY_CONFIGS[state.difficulty].scoreMultiplier;
  const awarded = Math.round(basePoints * state.combo * diffMult);
  state.score += awarded;
  state.combo = Math.min(5, state.combo + 1);
  state.comboTimer = 6.5;
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    saveBestScore(state.bestScore);
  }
  return awarded;
}

export function advanceQuestProgress(
  state: SimulationState,
  questId: QuestProgress['id'],
  amount: number,
  events: SimEvent[],
): void {
  const qIndex = state.quests.findIndex((q) => q.id === questId);
  if (qIndex < 0) return;
  const quest = state.quests[qIndex];
  if (quest.completed) return;

  quest.current = Math.min(quest.target, quest.current + amount);
  if (quest.current >= quest.target) {
    quest.completed = true;
    const def = QUEST_DEFINITIONS[qIndex];
    addScoreWithCombo(state, def.rewardScore);
    state.timeRemaining = Math.min(state.maxTime + 30, state.timeRemaining + def.bonusSeconds);
    state.bannerText = `Side Quest Clear: ${quest.title} (+${def.bonusSeconds}s)`;
    state.bannerTimer = 3.2;
    state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.25);
    events.push({
      type: 'quest_complete',
      x: state.player.x,
      y: state.player.y + 1,
      z: state.player.z,
      label: quest.title,
    });

    const nextIncomplete = state.quests.findIndex((q) => !q.completed);
    if (nextIncomplete === -1) {
      startNextLevel(state, events);
    } else {
      state.activeQuestIndex = nextIncomplete;
    }
  }
}

/**
 * Endless loop: a full set of side quests starts the next level instead of ending the run.
 * Quests, pickups and alley cats reset; hazards get faster and warn for less time.
 */
export function startNextLevel(state: SimulationState, events: SimEvent[]): void {
  addScoreWithCombo(state, LEVEL_UP_SCORE);
  state.level += 1;
  state.quests = createQuestProgressList();
  state.activeQuestIndex = 0;
  state.timeRemaining += CYCLE_TIME_BONUS;

  for (const item of state.pickups) item.collected = false;
  for (const cat of state.cats) {
    cat.chasedOff = false;
    cat.fleeTimer = 0;
    cat.x = cat.homeX;
    cat.z = cat.homeZ;
  }
  state.player.carryingGarland = false;

  state.bannerText = `Level ${state.level}! The soi gets busier`;
  state.bannerTimer = 3.2;
  state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.3);
  events.push({
    type: 'quest_complete',
    x: state.player.x,
    y: state.player.y + 1,
    z: state.player.z,
    label: `Level ${state.level}`,
  });
}

export function damagePlayer(
  state: SimulationState,
  knockDirX: number,
  knockDirZ: number,
  events: SimEvent[],
  reason: string,
  damageOverride?: number,
): boolean {
  const p = state.player;
  if (p.invulnTimer > 0 || state.phase !== 'playing') return false;

  if (p.dodgeChance > 0 && Math.random() < p.dodgeChance) {
    p.invulnTimer = 0.55;
    state.bannerText = 'เจ้าลมหลบการโจมตี!';
    state.bannerTimer = 0.8;
    return false;
  }

  if (p.shieldCharges > 0) {
    p.shieldCharges -= 1;
    p.invulnTimer = 1.0;
    p.hurtFlashTimer = 0.2;
    state.bannerText = `โล่โกลเด้นรับความเสียหาย · เหลือ ${p.shieldCharges}`;
    state.bannerTimer = 1.2;
    return true;
  }

  const dmg = damageOverride ?? DIFFICULTY_CONFIGS[state.difficulty].damagePerHit;
  p.hp = Math.max(0, p.hp - dmg * (p.maxHp / p.maxHearts));
  syncHearts(p);
  p.invulnTimer = 1.6;
  p.hurtFlashTimer = 0.35;
  p.isNapping = false;
  p.vy = 5.4;
  p.grounded = false;
  p.vx = knockDirX * 10;
  p.vz = knockDirZ * 10;
  state.combo = 1;
  state.comboTimer = 0;
  state.hitstopTimer = dmg >= 2 ? 0.08 : 0.06;
  state.cameraTrauma = Math.min(1, state.cameraTrauma + (dmg >= 2 ? 0.85 : 0.65));
  state.bannerText = dmg >= 2 ? `${reason} (-${dmg} Hearts!)` : reason;
  state.bannerTimer = 2.2;

  events.push({
    type: 'player_hurt',
    x: p.x,
    y: p.y + 0.6,
    z: p.z,
    label: reason,
  });

  if (p.hearts <= 0) {
    state.phase = 'gameover';
    state.outcome = 'defeat_hearts';
    events.push({
      type: 'defeat',
      x: p.x,
      y: p.y,
      z: p.z,
    });
  }
  return true;
}

export function getActiveObjectiveTarget(state: SimulationState): Vec2 {
  const active = state.quests[state.activeQuestIndex];
  if (!active || active.completed) {
    return { x: 0, z: 0 };
  }

  switch (active.id) {
    case 'moo_ping': {
      let bestDist = Infinity;
      let best: Vec2 = { x: 0, z: 0 };
      for (const p of state.pickups) {
        if (p.kind === 'moo_ping' && !p.collected) {
          const d = Math.hypot(p.x - state.player.x, p.z - state.player.z);
          if (d < bestDist) {
            bestDist = d;
            best = { x: p.x, z: p.z };
          }
        }
      }
      return best;
    }
    case 'seven_nap':
      return { x: SEVEN_SOI_NAP_SPOT.x, z: SEVEN_SOI_NAP_SPOT.z };
    case 'tuk_tuk_bark': {
      let bestDist = Infinity;
      let best: Vec2 = { x: 0, z: 0 };
      for (const tt of state.tukTuks) {
        const d = Math.hypot(tt.x - state.player.x, tt.z - state.player.z);
        if (d < bestDist) {
          bestDist = d;
          best = { x: tt.x, z: tt.z };
        }
      }
      return best;
    }
    case 'spirit_garland':
      return state.player.carryingGarland
        ? { x: SPIRIT_HOUSE_SPOT.x, z: SPIRIT_HOUSE_SPOT.z }
        : { x: GARLAND_SPAWN_SPOT.x, z: GARLAND_SPAWN_SPOT.z };
    case 'soi_cats': {
      let bestDist = Infinity;
      let best: Vec2 = { x: 0, z: 0 };
      for (const c of state.cats) {
        if (!c.chasedOff) {
          const d = Math.hypot(c.x - state.player.x, c.z - state.player.z);
          if (d < bestDist) {
            bestDist = d;
            best = { x: c.x, z: c.z };
          }
        }
      }
      return best;
    }
  }
}

export function computeCompassInfo(
  playerX: number,
  playerZ: number,
  cameraYaw: number,
  target: Vec2,
): { angleDeg: number; distance: number } {
  const dx = target.x - playerX;
  const dz = target.z - playerZ;
  const distance = Math.hypot(dx, dz);
  const fwdX = -Math.sin(cameraYaw);
  const fwdZ = -Math.cos(cameraYaw);
  const rightX = Math.cos(cameraYaw);
  const rightZ = -Math.sin(cameraYaw);

  const forwardDot = dx * fwdX + dz * fwdZ;
  const rightDot = dx * rightX + dz * rightZ;
  const relRad = Math.atan2(rightDot, forwardDot);
  return {
    angleDeg: (relRad * 180) / Math.PI,
    distance: Math.round(distance),
  };
}

export function stepSimulation(
  state: SimulationState,
  input: InputState,
  rawDt: number,
  colliders: ColliderBox[] = WORLD_COLLIDERS,
): SimEvent[] {
  const events: SimEvent[] = [];
  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  state.cameraTrauma = Math.max(0, state.cameraTrauma - dt * 1.85);
  state.player.hurtFlashTimer = Math.max(0, state.player.hurtFlashTimer - dt);

  if (state.bannerTimer > 0) {
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.bannerTimer === 0) state.bannerText = '';
  }

  if (state.phase === 'title') {
    updateTukTuks(state, dt, false, events);
    return events;
  }

  if (state.phase !== 'playing') {
    return events;
  }

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return events;
  }

  state.elapsedPlayTime += dt;
  state.timeRemaining = Math.max(0, state.timeRemaining - dt);
  if (state.timeRemaining <= 0) {
    state.phase = 'gameover';
    state.outcome = 'defeat_time';
    events.push({
      type: 'defeat',
      x: state.player.x,
      y: state.player.y,
      z: state.player.z,
    });
    return events;
  }

  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) state.combo = 1;
  }

  const p = state.player;
  p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  p.barkCooldown = Math.max(0, p.barkCooldown - dt);
  p.barkActiveTimer = Math.max(0, p.barkActiveTimer - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  p.dashActiveTimer = Math.max(0, p.dashActiveTimer - dt);
  p.stunTimer = Math.max(0, p.stunTimer - dt);
  p.slowTimer = Math.max(0, p.slowTimer - dt);
  p.mudShieldTimer = Math.max(0, p.mudShieldTimer - dt);
  for (const k of Object.keys(p.skillCooldowns) as SkillId[]) {
    p.skillCooldowns[k] = Math.max(0, p.skillCooldowns[k] - dt);
  }
  const stunned = p.stunTimer > 0;
  const speedMul = (state.loadout ? state.loadout.walkSpeed / WALK_SPEED : 1) * (p.slowTimer > 0 ? 0.5 : 1);

  // Skill slots (Q / E): map to bark or a G2 skill
  let barkPressed = input.barkJustPressed;
  let dashPressed = Boolean(input.dashJustPressed);
  const slotSkills: SkillId[] = [];
  const slots = equippedSkills(state.loadout ?? { skills: ['dash', 'bark'] });
  if (input.skill1JustPressed && slots[0]) slotSkills.push(slots[0]);
  if (input.skill2JustPressed && slots[1]) slotSkills.push(slots[1]);
  for (const sk of slotSkills) {
    if (sk === 'bark') barkPressed = true;
    else if (sk === 'dash') dashPressed = true;
  }
  if (stunned) {
    barkPressed = false;
    dashPressed = false;
  }

  // 1. Movement, Soi Dash Skill & Stamina
  const moveX = stunned ? 0 : input.moveX;
  const moveZ = stunned ? 0 : input.moveZ;
  const mag = Math.hypot(moveX, moveZ);
  const normX = mag > 1 ? moveX / mag : moveX;
  const normZ = mag > 1 ? moveZ / mag : moveZ;

  const fwdX = -Math.sin(input.cameraYaw);
  const fwdZ = -Math.cos(input.cameraYaw);
  const rightX = Math.cos(input.cameraYaw);
  const rightZ = -Math.sin(input.cameraYaw);

  const wishX = rightX * normX + fwdX * normZ;
  const wishZ = rightZ * normX + fwdZ * normZ;
  const wishMag = Math.hypot(wishX, wishZ);

  // Skill 2: Soi Dash (6s cooldown — burst speed + dodge i-frames + stamina boost)
  if (dashPressed && p.dashCooldown <= 0) {
    p.dashCooldown = legacyOrLoadoutCd(state, 'dash', DASH_COOLDOWN);
    p.dashActiveTimer = DASH_DURATION;
    p.invulnTimer = Math.max(p.invulnTimer, DASH_DURATION + 0.14);
    p.stamina = Math.min(p.maxStamina, p.stamina + 28);
    p.isNapping = false;
    const dashDirX = wishMag > 0.08 ? wishX / wishMag : Math.sin(p.heading);
    const dashDirZ = wishMag > 0.08 ? wishZ / wishMag : Math.cos(p.heading);
    p.heading = Math.atan2(dashDirX, dashDirZ);
    p.vx = dashDirX * DASH_SPEED;
    p.vz = dashDirZ * DASH_SPEED;
    state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.18);
    events.push({ type: 'dash', x: p.x, y: p.y + 0.45, z: p.z });
  }

  p.isDashing = p.dashActiveTimer > 0;
  const wantsSprint = !p.isDashing && input.sprint && wishMag > 0.1 && p.stamina > 4;
  p.isSprinting = wantsSprint || p.isDashing;
  if (wantsSprint) {
    p.stamina = Math.max(0, p.stamina - 34 * dt);
  } else if (!p.isDashing) {
    p.stamina = Math.min(p.maxStamina, p.stamina + 22 * dt);
  }

  if (p.isDashing) {
    const dashDirX = Math.sin(p.heading);
    const dashDirZ = Math.cos(p.heading);
    p.vx = dashDirX * DASH_SPEED;
    p.vz = dashDirZ * DASH_SPEED;
  } else {
    const targetSpeed = (wantsSprint ? SPRINT_SPEED : WALK_SPEED) * speedMul;
    const accel = p.grounded ? 14 : 6;
    const dampAlpha = 1 - Math.exp(-accel * dt);
    const targetVx = wishMag > 0.05 ? (wishX / wishMag) * targetSpeed : 0;
    const targetVz = wishMag > 0.05 ? (wishZ / wishMag) * targetSpeed : 0;

    p.vx += (targetVx - p.vx) * dampAlpha;
    p.vz += (targetVz - p.vz) * dampAlpha;

    if (wishMag > 0.08) {
      const targetHeading = Math.atan2(wishX, wishZ);
      const diff = normalizeAngle(targetHeading - p.heading);
      p.heading = normalizeAngle(p.heading + diff * (1 - Math.exp(-14 * dt)));
    }
  }

  // 2. Jump with Coyote Time, Input Buffer & Variable Jump Cut
  if (p.grounded) {
    p.coyoteTimer = COYOTE_TIME;
  } else {
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
  }

  if (input.jumpJustPressed && !stunned) {
    p.jumpBufferTimer = JUMP_BUFFER_TIME;
  } else {
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
  }

  if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
    p.vy = JUMP_VELOCITY;
    p.grounded = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    events.push({ type: 'jump', x: p.x, y: p.y, z: p.z });
  }

  if (!input.jumpHeld && p.vy > 3.0) {
    p.vy *= 0.45;
  }

  const wasGrounded = p.grounded;
  p.vy -= GRAVITY * dt;
  p.y += p.vy * dt;
  if (p.y <= 0) {
    p.y = 0;
    p.vy = 0;
    p.grounded = true;
    if (!wasGrounded) {
      events.push({ type: 'land', x: p.x, y: 0, z: p.z });
    }
  }

  const prevX = p.x;
  const prevZ = p.z;
  const resolved = resolveCircleVsBoxes(p.x + p.vx * dt, p.z + p.vz * dt, DOG_RADIUS, colliders);
  p.x = resolved.x;
  p.z = resolved.z;
  p.distanceTraveled += Math.hypot(p.x - prevX, p.z - prevZ);

  // 3. Bark Action (Interacts with Tuk-Tuks, Alley Cats, Aunties, and 7-Soi Store Guard!)
  if (barkPressed && p.barkCooldown <= 0) {
    p.barkCooldown = legacyOrLoadoutCd(state, 'bark', BARK_COOLDOWN);
    p.barkActiveTimer = 0.32;
    state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.16);
    events.push({ type: 'bark', x: p.x, y: p.y + 0.55, z: p.z });
    hitCombatants(state, p, 'bark', state.loadout ? state.loadout.damageMul : 1, events);

    for (const tt of state.tukTuks) {
      const dist = Math.hypot(tt.x - p.x, tt.z - p.z);
      if (dist <= BARK_RADIUS + 1.8 && tt.barkedCooldown <= 0) {
        tt.barkedCooldown = 2.0;
        tt.boostTimer = 1.6;
        state.hitstopTimer = 0.04;
        addScoreWithCombo(state, 120);
        events.push({ type: 'tuk_tuk_honk', x: tt.x, y: 1.2, z: tt.z, label: 'BEEP BEEP!' });
        advanceQuestProgress(state, 'tuk_tuk_bark', 1, events);
      }
    }

    for (const cat of state.cats) {
      if (cat.chasedOff) continue;
      const dist = Math.hypot(cat.x - p.x, cat.z - p.z);
      if (dist <= BARK_RADIUS + 0.8) {
        cat.chasedOff = true;
        cat.fleeTimer = 2.6;
        const inv = dist > 0.01 ? 1 / dist : 1;
        cat.fleeDirX = (cat.x - p.x) * inv;
        cat.fleeDirZ = (cat.z - p.z) * inv;
        state.hitstopTimer = 0.045;
        addScoreWithCombo(state, 160);
        events.push({ type: 'cat_scared', x: cat.x, y: 0.6, z: cat.z, label: 'HISSS!' });
        advanceQuestProgress(state, 'soi_cats', 1, events);
      }
    }

    // Startle nearby chasing Aunties back into return
    for (const auntie of state.aunties) {
      if (auntie.state === 'chase' || auntie.state === 'telegraph') {
        const dist = Math.hypot(auntie.x - p.x, auntie.z - p.z);
        if (dist <= BARK_RADIUS) {
          auntie.state = 'return';
          auntie.stateTimer = 0;
        }
      }
    }

    // Startle 7-Soi Store Guard disruptor so Somchai gets a window to finish the AC nap!
    for (const guard of state.guards) {
      if (guard.state !== 'stunned_retreat') {
        const dist = Math.hypot(guard.x - p.x, guard.z - p.z);
        if (dist <= BARK_RADIUS + 0.6) {
          guard.state = 'stunned_retreat';
          guard.stateTimer = 3.8;
          addScoreWithCombo(state, 80);
          state.bannerText = 'Clerk startled! Finish your AC nap!';
          state.bannerTimer = 2.2;
          events.push({ type: 'guard_startled', x: guard.x, y: 1.5, z: guard.z, label: 'WHOA!' });
        }
      }
    }
  }

  // 3b. G2 skills (fire breath / frost howl / mud roll)
  if (!stunned) {
    for (const sk of slotSkills) {
      if (sk !== 'bark' && sk !== 'dash') castSkill(state, p, state.loadout, sk, events);
    }
  }

  // 4. Pickups
  for (const item of state.pickups) {
    if (item.collected) continue;
    const dist = Math.hypot(item.x - p.x, item.z - p.z);
    if (dist <= 1.35) {
      item.collected = true;
      if (item.kind === 'moo_ping') {
        addScoreWithCombo(state, 100);
        p.stamina = Math.min(p.maxStamina, p.stamina + 30);
        events.push({ type: 'pickup_skewer', x: item.x, y: item.y, z: item.z, label: '+Moo Ping!' });
        advanceQuestProgress(state, 'moo_ping', 1, events);
      } else if (item.kind === 'garland') {
        p.carryingGarland = true;
        addScoreWithCombo(state, 120);
        state.bannerText = 'Got Marigold Garland! Deliver to the Spirit House';
        state.bannerTimer = 3.0;
        events.push({ type: 'pickup_garland', x: item.x, y: item.y, z: item.z, label: 'Garland!' });
      } else {
        addScoreWithCombo(state, 50);
        p.stamina = Math.min(p.maxStamina, p.stamina + 25);
        events.push({ type: 'pickup_snack', x: item.x, y: item.y, z: item.z, label: '+50' });
      }
    }
  }

  // 5. Contextual Zone Interactions (7-Soi AC Nap & Spirit House Offering)
  state.contextPrompt = null;
  p.isNapping = false;

  const napQuest = state.quests.find((q) => q.id === 'seven_nap');
  const distToSeven = Math.hypot(p.x - SEVEN_SOI_NAP_SPOT.x, p.z - SEVEN_SOI_NAP_SPOT.z);
  if (napQuest && !napQuest.completed && distToSeven <= SEVEN_SOI_NAP_SPOT.radius) {
    if (input.interact) {
      p.isNapping = !stunned;
      state.napProgress = Math.min(1, state.napProgress + dt / NAP_DURATION);
      const guardApproaching = state.guards.some(
        (g) => g.state === 'telegraph' || g.state === 'disrupt',
      );
      state.contextPrompt = guardApproaching
        ? `Napping ${Math.round(state.napProgress * 100)}% — Clerk coming! Bark [Q] to shoo!`
        : `Napping in 7-Soi AC... ${Math.round(state.napProgress * 100)}%`;
      if (state.napProgress >= 1) {
        p.isNapping = false;
        p.hp = Math.min(p.maxHp, p.hp + p.maxHp / p.maxHearts);
        syncHearts(p);
        advanceQuestProgress(state, 'seven_nap', 1, events);
      }
    } else {
      state.contextPrompt = 'Hold [F] to Nap in 7-Soi AC Breeze';
    }
  } else {
    state.napProgress = Math.max(0, state.napProgress - dt * 0.45);
  }

  const garlandQuest = state.quests.find((q) => q.id === 'spirit_garland');
  const distToShrine = Math.hypot(p.x - SPIRIT_HOUSE_SPOT.x, p.z - SPIRIT_HOUSE_SPOT.z);
  if (garlandQuest && !garlandQuest.completed && distToShrine <= SPIRIT_HOUSE_SPOT.radius) {
    if (p.carryingGarland) {
      p.carryingGarland = false;
      advanceQuestProgress(state, 'spirit_garland', 1, events);
    } else {
      state.contextPrompt = 'Bring the Giant Swing Marigold Garland here';
    }
  }

  // 5b. Heat (sun +2/s, shade/nap -10/s, outside the battle ring +12/s) and heat stroke
  const ring = state.battle?.ring ?? null;
  if (tickHeat(p, dt, { napping: p.isNapping, ring })) {
    p.isNapping = false;
    events.push({ type: 'heat_stroke', x: p.x, y: p.y + 1.2, z: p.z, label: 'ลมแดด! Heat stroke' });
    hurtPlayerHp(state, HEAT_STROKE_HP, events, 'ลมแดด! Heat stroke! Find shade');
  }
  if (ring && isOutsideRing(p.x, p.z, ring)) {
    hurtPlayerHp(state, RING_BURN_HP * dt, events, '', false);
  }
  syncHearts(p);
  p.skillCooldowns.bark = p.barkCooldown;
  p.skillCooldowns.dash = p.dashCooldown;
  if (state.phase !== 'playing') return events;

  // 6. Update Distinct NPC Archetypes & Quest Disruptors
  updateTukTuks(state, dt, true, events);
  updateAunties(state, dt, colliders, events);
  updateStoreGuards(state, dt, colliders, events);
  updateAlleyCats(state, dt, colliders);

  return events;
}

function updateTukTuks(
  state: SimulationState,
  dt: number,
  checkHazard: boolean,
  events: SimEvent[],
): void {
  const speedRamp = levelRamp(state.level);

  for (const tt of state.tukTuks) {
    tt.honkCooldown = Math.max(0, tt.honkCooldown - dt);
    tt.barkedCooldown = Math.max(0, tt.barkedCooldown - dt);
    tt.boostTimer = Math.max(0, tt.boostTimer - dt);

    const wp = TUK_TUK_WAYPOINTS[tt.waypointIndex];
    const dx = wp.x - tt.x;
    const dz = wp.z - tt.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 1.1) {
      tt.waypointIndex = (tt.waypointIndex + 1) % TUK_TUK_WAYPOINTS.length;
    } else {
      const targetHeading = Math.atan2(dx, dz);
      const diff = normalizeAngle(targetHeading - tt.heading);
      tt.heading = normalizeAngle(tt.heading + diff * (1 - Math.exp(-7 * dt)));

      const currentSpeed = tt.speed * speedRamp * (tt.boostTimer > 0 ? 1.45 : 1);
      tt.x += Math.sin(tt.heading) * currentSpeed * dt;
      tt.z += Math.cos(tt.heading) * currentSpeed * dt;
    }

    if (!checkHazard) continue;

    const pdx = state.player.x - tt.x;
    const pdz = state.player.z - tt.z;
    const pDist = Math.hypot(pdx, pdz);
    if (pDist < 7.5 && pDist > 2.0 && tt.honkCooldown <= 0) {
      const fwdDot = pdx * Math.sin(tt.heading) + pdz * Math.cos(tt.heading);
      if (fwdDot > 0) {
        tt.honkCooldown = 3.2;
        events.push({ type: 'tuk_tuk_honk', x: tt.x, y: 1.2, z: tt.z });
      }
    }

    if (pDist < 1.65 && state.player.y < 1.25) {
      const inv = pDist > 0.01 ? 1 / pDist : 1;
      damagePlayer(state, pdx * inv, pdz * inv, events, 'Watch out for the Tuk-Tuk!');
    }
  }
}

function updateAunties(
  state: SimulationState,
  dt: number,
  colliders: ColliderBox[],
  events: SimEvent[],
): void {
  const p = state.player;
  const cfg = DIFFICULTY_CONFIGS[state.difficulty];
  const aggroRamp = levelRamp(state.level);

  for (const a of state.aunties) {
    a.stateTimer += dt;
    const distToPlayer = Math.hypot(p.x - a.x, p.z - a.z);
    const distFromHome = Math.hypot(a.x - a.homeX, a.z - a.homeZ);

    if (a.state === 'patrol') {
      a.patrolPhase += dt * 1.1;
      const targetX = a.homeX;
      const targetZ = a.homeZ + Math.sin(a.patrolPhase) * 2.2;
      const dx = targetX - a.x;
      const dz = targetZ - a.z;
      a.x += dx * Math.min(1, dt * 3);
      a.z += dz * Math.min(1, dt * 3);
      a.heading = dz >= 0 ? 0 : Math.PI;

      // Extra alert when Somchai is carrying the garland in Hard mode
      const effectiveAggro = cfg.auntieAggroRadius + (p.carryingGarland && state.difficulty === 'hard' ? 1.4 : 0);
      if (state.elapsedPlayTime > 3 && distToPlayer < effectiveAggro && p.invulnTimer <= 0) {
        a.state = 'telegraph';
        a.stateTimer = 0;
        a.heading = Math.atan2(p.x - a.x, p.z - a.z);
        events.push({ type: 'auntie_warn', x: a.x, y: 1.6, z: a.z, label: 'HEY! SHU!' });
      }
    } else if (a.state === 'telegraph') {
      a.heading = Math.atan2(p.x - a.x, p.z - a.z);
      if (a.stateTimer >= telegraphFor(cfg.auntieTelegraphDuration, state.level)) {
        a.state = 'chase';
        a.stateTimer = 0;
      }
    } else if (a.state === 'chase') {
      const dx = p.x - a.x;
      const dz = p.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.01) {
        const chaseSpeed = cfg.auntieChaseSpeed * aggroRamp;
        const resolved = resolveCircleVsBoxes(
          a.x + (dx / dist) * chaseSpeed * dt,
          a.z + (dz / dist) * chaseSpeed * dt,
          0.55,
          colliders,
        );
        a.x = resolved.x;
        a.z = resolved.z;
        a.heading = Math.atan2(dx, dz);
      }

      if (dist < 1.15 && p.y < 1.0) {
        const inv = dist > 0.01 ? 1 / dist : 1;
        damagePlayer(state, dx * inv, dz * inv, events, 'Market Auntie shooed you!');
        a.state = 'return';
        a.stateTimer = 0;
      } else if (a.stateTimer > 3.4 || distFromHome > 10.5 || dist > 9.5) {
        a.state = 'return';
        a.stateTimer = 0;
      }
    } else if (a.state === 'return') {
      const dx = a.homeX - a.x;
      const dz = a.homeZ - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.4) {
        a.state = 'patrol';
        a.stateTimer = 0;
      } else {
        const resolved = resolveCircleVsBoxes(
          a.x + (dx / dist) * 4.0 * dt,
          a.z + (dz / dist) * 4.0 * dt,
          0.55,
          colliders,
        );
        a.x = resolved.x;
        a.z = resolved.z;
        a.heading = Math.atan2(dx, dz);
      }
    }
  }
}

/**
 * 7-Soi Store Clerk / Guard Quest Disruptor (Active in Medium & Hard):
 * Patrols outside 7-Soi Mart and walks over to bother Somchai whenever he naps in the AC breeze!
 * Bark [Q / Click] to startle the clerk back into retreat so you can finish your nap.
 */
function updateStoreGuards(
  state: SimulationState,
  dt: number,
  colliders: ColliderBox[],
  events: SimEvent[],
): void {
  const p = state.player;
  const cfg = DIFFICULTY_CONFIGS[state.difficulty];
  const distPlayerToPad = Math.hypot(p.x - SEVEN_SOI_NAP_SPOT.x, p.z - SEVEN_SOI_NAP_SPOT.z);
  const playerAtAcZone = p.isNapping || distPlayerToPad <= SEVEN_SOI_NAP_SPOT.radius + 0.8;

  for (const g of state.guards) {
    if (g.state === 'stunned_retreat') {
      g.stateTimer = Math.max(0, g.stateTimer - dt);
      const dx = g.homeX - g.x;
      const dz = g.homeZ - g.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.35) {
        const resolved = resolveCircleVsBoxes(
          g.x + (dx / dist) * 4.5 * dt,
          g.z + (dz / dist) * 4.5 * dt,
          0.55,
          colliders,
        );
        g.x = resolved.x;
        g.z = resolved.z;
        g.heading = Math.atan2(dx, dz);
      }
      if (g.stateTimer <= 0) {
        g.state = 'patrol';
        g.stateTimer = 0;
      }
      continue;
    }

    g.stateTimer += dt;

    if (g.state === 'patrol') {
      g.patrolPhase += dt * 1.05;
      const targetX = g.homeX + Math.sin(g.patrolPhase * 0.7) * 0.9;
      const targetZ = g.homeZ + Math.sin(g.patrolPhase) * 1.4;
      const dx = targetX - g.x;
      const dz = targetZ - g.z;
      g.x += dx * Math.min(1, dt * 2.8);
      g.z += dz * Math.min(1, dt * 2.8);
      g.heading = Math.atan2(dx, dz || 0.01);

      // Spots Somchai napping or loitering at the 7-Soi AC door!
      if (playerAtAcZone && p.invulnTimer <= 0) {
        g.state = 'telegraph';
        g.stateTimer = 0;
        g.heading = Math.atan2(p.x - g.x, p.z - g.z);
        state.bannerText = '7-Soi Clerk spotted your AC nap! Bark [Q] to shoo!';
        state.bannerTimer = 2.4;
        events.push({ type: 'guard_warn', x: g.x, y: 1.65, z: g.z, label: 'NO NAPPING!' });
      }
    } else if (g.state === 'telegraph') {
      g.heading = Math.atan2(p.x - g.x, p.z - g.z);
      if (!playerAtAcZone && Math.hypot(p.x - g.x, p.z - g.z) > 6.5) {
        g.state = 'patrol';
        g.stateTimer = 0;
      } else if (g.stateTimer >= telegraphFor(cfg.guardTelegraphDuration, state.level)) {
        g.state = 'disrupt';
        g.stateTimer = 0;
      }
    } else if (g.state === 'disrupt') {
      const dx = p.x - g.x;
      const dz = p.z - g.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.01) {
        const resolved = resolveCircleVsBoxes(
          g.x + (dx / dist) * cfg.guardChaseSpeed * dt,
          g.z + (dz / dist) * cfg.guardChaseSpeed * dt,
          0.55,
          colliders,
        );
        g.x = resolved.x;
        g.z = resolved.z;
        g.heading = Math.atan2(dx, dz);
      }

      if (dist < 1.2 && p.y < 1.0) {
        const inv = dist > 0.01 ? 1 / dist : 1;
        state.napProgress = Math.max(0, state.napProgress - 0.5);
        damagePlayer(state, dx * inv, dz * inv, events, '7-Soi Clerk interrupted your AC nap!');
        g.state = 'stunned_retreat';
        g.stateTimer = 2.6;
      } else if (!playerAtAcZone && dist > 6.5) {
        g.state = 'stunned_retreat';
        g.stateTimer = 1.6;
      }
    }
  }
}

function updateAlleyCats(
  state: SimulationState,
  dt: number,
  colliders: ColliderBox[],
): void {
  const p = state.player;
  const speedMult = DIFFICULTY_CONFIGS[state.difficulty].catSpeedMultiplier;

  for (const cat of state.cats) {
    if (cat.chasedOff) {
      if (cat.fleeTimer > 0) {
        cat.fleeTimer = Math.max(0, cat.fleeTimer - dt);
        cat.x += cat.fleeDirX * 12.5 * dt;
        cat.z += cat.fleeDirZ * 12.5 * dt;
        cat.heading = Math.atan2(cat.fleeDirX, cat.fleeDirZ);
      }
      continue;
    }

    const dx = cat.x - p.x;
    const dz = cat.z - p.z;
    const dist = Math.hypot(dx, dz);

    if (cat.archetype === 'orbiter') {
      cat.orbitAngle += dt * (dist < 7 ? 2.4 * speedMult : 1.1 * speedMult);
      const tx = cat.homeX + Math.cos(cat.orbitAngle) * 2.2;
      const tz = cat.homeZ + Math.sin(cat.orbitAngle) * 2.2;
      const mvX = tx - cat.x;
      const mvZ = tz - cat.z;
      cat.x += mvX * Math.min(1, dt * 5 * speedMult);
      cat.z += mvZ * Math.min(1, dt * 5 * speedMult);
      cat.heading = Math.atan2(mvX, mvZ);
    } else if (cat.archetype === 'dasher') {
      if (dist < 5.2 && dist > 0.05) {
        const nx = dx / dist;
        const nz = dz / dist;
        const resolved = resolveCircleVsBoxes(
          cat.x + nx * 4.6 * speedMult * dt,
          cat.z + nz * 4.6 * speedMult * dt,
          0.4,
          colliders,
        );
        cat.x = resolved.x;
        cat.z = resolved.z;
        cat.heading = Math.atan2(nx, nz);
      } else {
        const hx = cat.homeX - cat.x;
        const hz = cat.homeZ - cat.z;
        if (Math.hypot(hx, hz) > 0.5) {
          cat.x += hx * dt * 0.9;
          cat.z += hz * dt * 0.9;
          cat.heading = Math.atan2(hx, hz);
        }
      }
    } else {
      cat.orbitAngle += dt * 2.0;
      if (dist < 6.0 && dist > 0.05) {
        const perpX = -dz / dist;
        const perpZ = dx / dist;
        const resolved = resolveCircleVsBoxes(
          cat.x + (perpX * 4.2 + (dx / dist) * 1.4) * speedMult * dt,
          cat.z + (perpZ * 4.2 + (dz / dist) * 1.4) * speedMult * dt,
          0.4,
          colliders,
        );
        cat.x = resolved.x;
        cat.z = resolved.z;
        cat.heading = Math.atan2(perpX, perpZ);
      }
    }
  }
}

export function buildHudSnapshot(state: SimulationState, cameraYaw: number): HudSnapshot {
  const activeQuest = state.quests[state.activeQuestIndex] ?? null;
  const target = getActiveObjectiveTarget(state);
  const compass = computeCompassInfo(state.player.x, state.player.z, cameraYaw, target);
  const cfg = DIFFICULTY_CONFIGS[state.difficulty];

  return {
    phase: state.phase,
    outcome: state.outcome,
    difficulty: state.difficulty,
    level: state.level,
    damagePerHit: cfg.damagePerHit,
    score: Math.round(state.score),
    bestScore: Math.round(state.bestScore),
    combo: state.combo,
    hearts: state.player.hearts,
    maxHearts: state.player.maxHearts,
    staminaRatio: state.player.stamina / state.player.maxStamina,
    timeRemaining: Math.ceil(state.timeRemaining),
    elapsedPlayTime: Math.round(state.elapsedPlayTime),
    barkCooldown: state.player.barkCooldown,
    barkCooldownRatio: Math.max(0, state.player.barkCooldown / BARK_COOLDOWN),
    dashCooldown: state.player.dashCooldown,
    dashCooldownRatio: Math.max(0, state.player.dashCooldown / DASH_COOLDOWN),
    isDashing: state.player.isDashing,
    napProgress: state.napProgress,
    carryingGarland: state.player.carryingGarland,
    questsCompleted: state.quests.filter((q) => q.completed).length,
    totalQuests: state.quests.length,
    activeQuest: activeQuest ? { ...activeQuest } : null,
    quests: state.quests.map((q) => ({ ...q })),
    compassAngleDeg: compass.angleDeg,
    compassDistance: compass.distance,
    bannerText: state.bannerText,
    contextPrompt: state.contextPrompt,
    hurtFlash: state.player.hurtFlashTimer > 0,
    mode: state.mode,
    hp: Math.ceil(state.player.hp),
    maxHp: state.player.maxHp,
    heat: Math.round(state.player.heat),
    fatigue: Math.round(100 - (state.player.stamina / state.player.maxStamina) * 100),
    stunned: state.player.stunTimer > 0,
    inShade: isInShade(state.player.x, state.player.z) || state.player.isNapping,
    skillSlots: buildSkillSlots(state),
    battle: buildBattleHud(state),
  };
}

function buildSkillSlots(state: SimulationState): (HudSkillSlot | null)[] {
  const p = state.player;
  const slots = equippedSkills(state.loadout ?? { skills: ['dash', 'bark'] });
  const keys = ['Q', 'E'];
  const out: (HudSkillSlot | null)[] = slots.map((id, i) => {
    if (!id) return null;
    const cd = id === 'bark' ? p.barkCooldown : id === 'dash' ? p.dashCooldown : p.skillCooldowns[id];
    const full = state.loadout ? skillCooldownFor(id, state.loadout) : SKILLS[id].cooldown;
    const def = SKILLS[id];
    const affordable = p.stamina >= def.fatigueCost;
    return {
      id,
      name: def.name,
      key: keys[i],
      cooldown: cd,
      cooldownRatio: full > 0 ? Math.min(1, cd / full) : 0,
      ready: cd <= 0 && affordable && p.stunTimer <= 0,
      color: def.color,
    };
  });
  return out;
}

function buildBattleHud(state: SimulationState): HudSnapshot['battle'] {
  const b = state.battle;
  if (!b) return null;
  const alive = state.bots.filter((bot: BotDog) => bot.alive).length + (state.player.hp > 0 ? 1 : 0);
  return {
    alive,
    total: state.bots.length + 1,
    kills: b.kills,
    ringRadius: b.ring.radius,
    nextShrinkIn: b.ring.nextShrinkIn,
    outsideRing: isOutsideRing(state.player.x, state.player.z, b.ring),
    placement: b.placement,
    won: b.won,
    ranked: b.ranked,
  };
}
