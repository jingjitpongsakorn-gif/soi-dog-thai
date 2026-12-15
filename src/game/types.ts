import type { BreedId, Loadout, SkillId } from './stats';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'solo' | 'battle';

export interface GameOptions {
  mode: GameMode;
  ranked: boolean;
  loadout: Loadout;
}

/** Sent to App when a run ends (web3 track uses it to claim rewards / submit ranked). */
export interface GameOverPayload {
  mode: GameMode;
  ranked: boolean;
  score: number;
  /** Seconds survived / played. */
  elapsed: number;
  breed: BreedId;
  /** Loadout power (sum of item powers). */
  power: number;
  items: number[];
  kills: number;
  won: boolean;
  /** Battle seed (daily seed when ranked); 0 in solo. */
  seed: number;
  /** Battle placement 1..8 (1 = winner); 0 in solo. */
  placement: number;
}

export type GameOutcome = 'none' | 'victory' | 'defeat_hearts' | 'defeat_time';

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export interface DifficultyConfig {
  id: DifficultyLevel;
  label: string;
  thaiLabel: string;
  summary: string;
  sunsetSeconds: number;
  damagePerHit: number;
  scoreMultiplier: number;
  tukTukCount: number;
  tukTukSpeed: number;
  auntieCount: number;
  auntieAggroRadius: number;
  auntieChaseSpeed: number;
  auntieTelegraphDuration: number;
  enableAcGuard: boolean;
  guardChaseSpeed: number;
  guardTelegraphDuration: number;
  catSpeedMultiplier: number;
}

export type QuestId =
  | 'moo_ping'
  | 'seven_nap'
  | 'tuk_tuk_bark'
  | 'spirit_garland'
  | 'soi_cats';

export interface Vec2 {
  x: number;
  z: number;
}

export interface ColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface QuestDefinition {
  id: QuestId;
  title: string;
  thaiLabel: string;
  instruction: string;
  targetCount: number;
  rewardScore: number;
  bonusSeconds: number;
}

export interface QuestProgress {
  id: QuestId;
  title: string;
  thaiLabel: string;
  instruction: string;
  current: number;
  target: number;
  completed: boolean;
}

export interface PickupItem {
  id: string;
  kind: 'moo_ping' | 'garland' | 'fishball';
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

export interface TukTukState {
  id: string;
  x: number;
  z: number;
  heading: number;
  speed: number;
  waypointIndex: number;
  honkCooldown: number;
  barkedCooldown: number;
  boostTimer: number;
}

export interface AuntieState {
  id: string;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  heading: number;
  state: 'patrol' | 'telegraph' | 'chase' | 'return';
  stateTimer: number;
  patrolPhase: number;
}

export interface StoreGuardState {
  id: string;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  heading: number;
  state: 'patrol' | 'telegraph' | 'disrupt' | 'stunned_retreat';
  stateTimer: number;
  patrolPhase: number;
}

export interface AlleyCatState {
  id: string;
  archetype: 'dasher' | 'orbiter' | 'flanker';
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  heading: number;
  chasedOff: boolean;
  fleeTimer: number;
  fleeDirX: number;
  fleeDirZ: number;
  orbitAngle: number;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  stamina: number;
  maxStamina: number;
  hearts: number;
  maxHearts: number;
  invulnTimer: number;
  barkCooldown: number;
  barkActiveTimer: number;
  dashCooldown: number;
  dashActiveTimer: number;
  isSprinting: boolean;
  isDashing: boolean;
  isNapping: boolean;
  carryingGarland: boolean;
  distanceTraveled: number;
  hurtFlashTimer: number;
  // Combat stats (G2)
  id: string;
  hp: number;
  maxHp: number;
  heat: number;
  stunTimer: number;
  slowTimer: number;
  mudShieldTimer: number;
  heatGainMul: number;
  skillCooldowns: Record<SkillId, number>;
  lastHitBy: string | null;
  shieldCharges: number;
  dodgeChance: number;
}

/** Anything skills can hit: the player and bot dogs. */
export interface Combatant {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  hp: number;
  maxHp: number;
  heat: number;
  stunTimer: number;
  slowTimer: number;
  mudShieldTimer: number;
  invulnTimer: number;
  heatGainMul: number;
  lastHitBy: string | null;
  shieldCharges: number;
  dodgeChance: number;
}

export type BotBrain = 'seek' | 'attack' | 'cool';

export interface BotDog extends Combatant {
  name: string;
  breed: BreedId;
  loadout: Loadout;
  slots: [SkillId | null, SkillId | null];
  stamina: number;
  skillCooldowns: Record<SkillId, number>;
  dashActiveTimer: number;
  barkActiveTimer: number;
  alive: boolean;
  brain: BotBrain;
  aiTimer: number;
  strafeDir: number;
  targetId: string | null;
  distanceTraveled: number;
}

export interface SunRing {
  x: number;
  z: number;
  radius: number;
  /** Radius being lerped toward after a shrink step. */
  targetRadius: number;
  stage: number;
  /** Seconds until the next shrink step. */
  nextShrinkIn: number;
}

export interface BattleData {
  seed: number;
  rngState: number;
  ranked: boolean;
  kills: number;
  won: boolean;
  placement: number;
  ring: SunRing;
}

export interface InputState {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  interact: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  barkJustPressed: boolean;
  dashJustPressed?: boolean;
  skill1JustPressed?: boolean;
  skill2JustPressed?: boolean;
  cameraYaw: number;
}

export type SimEventType =
  | 'jump'
  | 'land'
  | 'bark'
  | 'dash'
  | 'pickup_skewer'
  | 'pickup_snack'
  | 'pickup_garland'
  | 'tuk_tuk_honk'
  | 'cat_scared'
  | 'auntie_warn'
  | 'guard_warn'
  | 'guard_startled'
  | 'player_hurt'
  | 'quest_complete'
  | 'nap_tick'
  | 'victory'
  | 'defeat'
  | 'fire_breath'
  | 'frost_howl'
  | 'mud_roll'
  | 'heat_stroke'
  | 'skill_hit'
  | 'bot_down'
  | 'ring_shrink';

export interface SimEvent {
  type: SimEventType;
  x: number;
  y: number;
  z: number;
  label?: string;
  /** Who caused it: 'player' or a bot id. Undefined = player / world. */
  source?: string;
  heading?: number;
}

export interface SimulationState {
  phase: GamePhase;
  outcome: GameOutcome;
  difficulty: DifficultyLevel;
  elapsedPlayTime: number;
  timeRemaining: number;
  maxTime: number;
  score: number;
  bestScore: number;
  combo: number;
  comboTimer: number;
  hitstopTimer: number;
  cameraTrauma: number;
  napProgress: number; // 0..1 (3 seconds)
  activeQuestIndex: number;
  level: number; // endless loop: each completed set of side quests starts the next level
  quests: QuestProgress[];
  player: PlayerState;
  pickups: PickupItem[];
  tukTuks: TukTukState[];
  aunties: AuntieState[];
  guards: StoreGuardState[];
  cats: AlleyCatState[];
  bannerText: string;
  bannerTimer: number;
  contextPrompt: string | null;
  // Last Dog Standing (G2/G3)
  mode: GameMode;
  /** Null = legacy defaults (no loadout given). */
  loadout: Loadout | null;
  bots: BotDog[];
  battle: BattleData | null;
}

export interface HudSkillSlot {
  id: SkillId;
  name: string;
  key: string;
  cooldown: number;
  cooldownRatio: number;
  ready: boolean;
  color: string;
}

export interface HudBattleInfo {
  alive: number;
  total: number;
  kills: number;
  ringRadius: number;
  nextShrinkIn: number;
  outsideRing: boolean;
  placement: number;
  won: boolean;
  ranked: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  outcome: GameOutcome;
  difficulty: DifficultyLevel;
  level: number;
  damagePerHit: number;
  score: number;
  bestScore: number;
  combo: number;
  hearts: number;
  maxHearts: number;
  staminaRatio: number;
  timeRemaining: number;
  elapsedPlayTime: number;
  barkCooldown: number;
  barkCooldownRatio: number;
  dashCooldown: number;
  dashCooldownRatio: number;
  isDashing: boolean;
  napProgress: number;
  carryingGarland: boolean;
  questsCompleted: number;
  totalQuests: number;
  activeQuest: QuestProgress | null;
  quests: QuestProgress[];
  compassAngleDeg: number;
  compassDistance: number;
  bannerText: string;
  contextPrompt: string | null;
  hurtFlash: boolean;
  // G2/G4 additions
  mode: GameMode;
  hp: number;
  maxHp: number;
  heat: number;
  fatigue: number;
  stunned: boolean;
  inShade: boolean;
  skillSlots: (HudSkillSlot | null)[];
  battle: HudBattleInfo | null;
}
