export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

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
  | 'defeat';

export interface SimEvent {
  type: SimEventType;
  x: number;
  y: number;
  z: number;
  label?: string;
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
}
