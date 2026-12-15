import type {
  AlleyCatState,
  AuntieState,
  ColliderBox,
  DifficultyConfig,
  DifficultyLevel,
  PickupItem,
  QuestDefinition,
  StoreGuardState,
  TukTukState,
  Vec2,
} from './types';

export const WORLD_PLAY_HALF_EXTENT = 29;
export const INITIAL_SUNSET_SECONDS = 150;

export const DIFFICULTY_CONFIGS: Record<DifficultyLevel, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    thaiLabel: 'สบายๆ',
    summary: '3:00 sunset · 1-heart hits · Peaceful 7-Soi AC nap',
    sunsetSeconds: 180,
    damagePerHit: 1,
    scoreMultiplier: 1.0,
    tukTukCount: 1,
    tukTukSpeed: 5.4,
    auntieCount: 2,
    auntieAggroRadius: 3.9,
    auntieChaseSpeed: 3.9,
    auntieTelegraphDuration: 0.7,
    enableAcGuard: false,
    guardChaseSpeed: 0,
    guardTelegraphDuration: 0.8,
    catSpeedMultiplier: 0.9,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    thaiLabel: 'ซอยวุ่น',
    summary: '2:30 sunset · 1-heart hits · Store clerk disrupts AC nap (Bark to shoo!)',
    sunsetSeconds: 150,
    damagePerHit: 1,
    scoreMultiplier: 1.25,
    tukTukCount: 1,
    tukTukSpeed: 6.7,
    auntieCount: 2,
    auntieAggroRadius: 4.8,
    auntieChaseSpeed: 4.7,
    auntieTelegraphDuration: 0.55,
    enableAcGuard: true,
    guardChaseSpeed: 3.7,
    guardTelegraphDuration: 0.7,
    catSpeedMultiplier: 1.05,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    thaiLabel: 'ซอยเดือด',
    summary: '2:05 sunset · 2-heart heavy hits · 2 Tuk-Tuks · Aggressive AC guard & extra Auntie',
    sunsetSeconds: 125,
    damagePerHit: 2,
    scoreMultiplier: 1.6,
    tukTukCount: 2,
    tukTukSpeed: 8.1,
    auntieCount: 3,
    auntieAggroRadius: 5.8,
    auntieChaseSpeed: 5.5,
    auntieTelegraphDuration: 0.42,
    enableAcGuard: true,
    guardChaseSpeed: 4.6,
    guardTelegraphDuration: 0.48,
    catSpeedMultiplier: 1.25,
  },
};

export const PLAYER_SPAWN = {
  x: 0,
  y: 0,
  z: 19,
  heading: Math.PI, // Facing -Z toward the Golden Temple Chedi & Main Soi
};

export const SEVEN_SOI_NAP_SPOT = {
  x: -9.8,
  z: 5,
  radius: 2.8,
};

export const SPIRIT_HOUSE_SPOT = {
  x: 13.5,
  z: -6,
  radius: 3.1,
};

export const GARLAND_SPAWN_SPOT = {
  x: 0,
  z: -21.5,
};

/** Cool shade spots (awnings, 7-Soi AC, temple tree). Heat drops -10/s inside. */
export const SHADE_ZONES: { x: number; z: number; r: number }[] = [
  { x: -9.8, z: 5, r: 2.8 },
  { x: -9.4, z: 18, r: 2.2 },
  { x: 9.8, z: 6, r: 2.2 },
  { x: -9.4, z: -8, r: 2.2 },
  { x: 9.6, z: -19, r: 2.2 },
  { x: 0, z: -20.5, r: 2.4 },
];

export function isInShade(x: number, z: number): boolean {
  for (const s of SHADE_ZONES) {
    if ((x - s.x) * (x - s.x) + (z - s.z) * (z - s.z) <= s.r * s.r) return true;
  }
  return false;
}

export const QUEST_DEFINITIONS: QuestDefinition[] = [
  {
    id: 'moo_ping',
    title: 'Moo Ping Heist',
    thaiLabel: 'หมูปิ้งยามเย็น',
    instruction: 'Snatch 4 sizzling pork skewers along the street stalls',
    targetCount: 4,
    rewardScore: 400,
    bonusSeconds: 15,
  },
  {
    id: 'seven_nap',
    title: '7-Soi Cool Nap',
    thaiLabel: 'นอนตากแอร์หน้าเซเว่น',
    instruction: 'Hold [E] in the cool AC breeze outside 7-Soi Mart',
    targetCount: 1,
    rewardScore: 450,
    bonusSeconds: 18,
  },
  {
    id: 'tuk_tuk_bark',
    title: 'Bark at the Tuk-Tuk',
    thaiLabel: 'เห่าไล่ตุ๊กตุ๊ก',
    instruction: 'Bark [Q / Click] near the cruising blue Tuk-Tuk 3 times',
    targetCount: 3,
    rewardScore: 500,
    bonusSeconds: 18,
  },
  {
    id: 'spirit_garland',
    title: 'Spirit House Offering',
    thaiLabel: 'พวงมาลัยศาลพระภูมิ',
    instruction: 'Fetch the Marigold Garland by the Giant Swing & bring it to the Spirit House',
    targetCount: 1,
    rewardScore: 550,
    bonusSeconds: 20,
  },
  {
    id: 'soi_cats',
    title: 'Alley Cat Showdown',
    thaiLabel: 'ไล่แมวเจ้าถิ่น',
    instruction: 'Bark near all 3 sneaky alley cats to reclaim the soi',
    targetCount: 3,
    rewardScore: 700,
    bonusSeconds: 20,
  },
];

export interface ShophouseSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotationY: number;
  wallColor: number;
  awningColor: number;
  signText: string;
  signSubtext: string;
  signBg: string;
  signFg: string;
}

export const SHOPHOUSES: ShophouseSpec[] = [
  // West side of Main Soi
  {
    id: 'shop_w1',
    x: -14.5,
    z: 18,
    width: 8,
    depth: 7,
    height: 7.5,
    rotationY: Math.PI / 2,
    wallColor: 0xe8b288,
    awningColor: 0xc2410c,
    signText: 'ร้านชำป้าแดง',
    signSubtext: 'SUNSET GROCERY',
    signBg: '#9a3412',
    signFg: '#fef3c7',
  },
  {
    id: 'shop_w2',
    x: -14.5,
    z: -8,
    width: 8.5,
    depth: 7,
    height: 8.2,
    rotationY: Math.PI / 2,
    wallColor: 0xd9a07e,
    awningColor: 0x0f766e,
    signText: 'ก๋วยเตี๋ยวเรือ',
    signSubtext: 'BOAT NOODLES 40฿',
    signBg: '#0f766e',
    signFg: '#fef9c3',
  },
  {
    id: 'shop_w3',
    x: -14.5,
    z: -19,
    width: 8,
    depth: 7,
    height: 7.2,
    rotationY: Math.PI / 2,
    wallColor: 0xeec49c,
    awningColor: 0xb45309,
    signText: 'ชาไทยโบราณ',
    signSubtext: 'THAI ICED TEA',
    signBg: '#c2410c',
    signFg: '#fffbeb',
  },
  // East side of Main Soi
  {
    id: 'shop_e1',
    x: 15,
    z: 18,
    width: 8.5,
    depth: 7,
    height: 7.8,
    rotationY: -Math.PI / 2,
    wallColor: 0xe6b992,
    awningColor: 0xb91c1c,
    signText: 'ส้มตำแซ่บ',
    signSubtext: 'PAPAYA SALAD',
    signBg: '#991b1b',
    signFg: '#fde68a',
  },
  {
    id: 'shop_e2',
    x: 15,
    z: 6,
    width: 8.5,
    depth: 7,
    height: 8.4,
    rotationY: -Math.PI / 2,
    wallColor: 0xd69f82,
    awningColor: 0x1d4ed8,
    signText: 'ซ่อมมอไซค์',
    signSubtext: 'SOI MOTO SHOP',
    signBg: '#1e3a8a',
    signFg: '#fde047',
  },
  {
    id: 'shop_e3',
    x: 15,
    z: -19,
    width: 8,
    depth: 7,
    height: 7.6,
    rotationY: -Math.PI / 2,
    wallColor: 0xebc09a,
    awningColor: 0x9a3412,
    signText: 'ข้าวเหนียวมะม่วง',
    signSubtext: 'MANGO STICKY RICE',
    signBg: '#d97706',
    signFg: '#fff7ed',
  },
];

export const SEVEN_SOI_BUILDING = {
  id: 'seven_soi',
  x: -15.2,
  z: 5,
  width: 7.2,
  depth: 8.4,
  height: 5.4,
};

export interface FoodCartSpec {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  label: string;
  umbrellaColor: number;
}

export const FOOD_CARTS: FoodCartSpec[] = [
  { id: 'cart_1', x: -7.2, z: 12.5, rotationY: Math.PI / 2, label: 'หมูปิ้ง 10฿', umbrellaColor: 0xea580c },
  { id: 'cart_2', x: 7.4, z: 11, rotationY: -Math.PI / 2, label: 'ลูกชิ้นปิ้ง', umbrellaColor: 0xdc2626 },
  { id: 'cart_3', x: -7.2, z: -2.2, rotationY: Math.PI / 2, label: 'ไก่ย่าง', umbrellaColor: 0xd97706 },
  { id: 'cart_4', x: 7.4, z: -13.5, rotationY: -Math.PI / 2, label: 'หมูปิ้งนมสด', umbrellaColor: 0x0284c7 },
];

export const GIANT_SWING_LANDMARK = {
  x: 0,
  z: -26.5,
};

// Build deterministic AABB colliders for all solid structures
export function createWorldColliders(): ColliderBox[] {
  const boxes: ColliderBox[] = [];

  for (const s of SHOPHOUSES) {
    // Rotated +-90deg means X extent is depth, Z extent is width
    const halfX = s.depth / 2;
    const halfZ = s.width / 2;
    boxes.push({
      id: s.id,
      minX: s.x - halfX,
      maxX: s.x + halfX,
      minZ: s.z - halfZ,
      maxZ: s.z + halfZ,
      height: s.height,
    });
  }

  // 7-Soi Convenience Store
  boxes.push({
    id: SEVEN_SOI_BUILDING.id,
    minX: SEVEN_SOI_BUILDING.x - SEVEN_SOI_BUILDING.width / 2,
    maxX: SEVEN_SOI_BUILDING.x + SEVEN_SOI_BUILDING.width / 2,
    minZ: SEVEN_SOI_BUILDING.z - SEVEN_SOI_BUILDING.depth / 2,
    maxZ: SEVEN_SOI_BUILDING.z + SEVEN_SOI_BUILDING.depth / 2,
    height: SEVEN_SOI_BUILDING.height,
  });

  // Food Carts (compact colliders so player can weave around them)
  for (const c of FOOD_CARTS) {
    boxes.push({
      id: c.id,
      minX: c.x - 1.15,
      maxX: c.x + 1.15,
      minZ: c.z - 1.45,
      maxZ: c.z + 1.45,
      height: 2.3,
    });
  }

  // Spirit House Pedestal
  boxes.push({
    id: 'spirit_house_pedestal',
    minX: SPIRIT_HOUSE_SPOT.x + 1.4,
    maxX: SPIRIT_HOUSE_SPOT.x + 3.2,
    minZ: SPIRIT_HOUSE_SPOT.z - 1.1,
    maxZ: SPIRIT_HOUSE_SPOT.z + 1.1,
    height: 3.4,
  });

  // Giant Swing (Sao Chingcha) marble pedestal base
  boxes.push({
    id: 'giant_swing_base',
    minX: -6.9,
    maxX: 6.9,
    minZ: -29.4,
    maxZ: -23.6,
    height: 18,
  });

  return boxes;
}

export const WORLD_COLLIDERS: ColliderBox[] = createWorldColliders();

export const TUK_TUK_WAYPOINTS: Vec2[] = [
  { x: 2.3, z: 24 },
  { x: 2.3, z: -16 },
  { x: -2.3, z: -16 },
  { x: -2.3, z: 24 },
];

export function createInitialPickups(): PickupItem[] {
  return [
    // 4 Moo Ping Skewers for Quest 1 (placed visibly along the main soi!)
    { id: 'mp_1', kind: 'moo_ping', x: -4.2, y: 0.45, z: 12.2, collected: false },
    { id: 'mp_2', kind: 'moo_ping', x: 4.5, y: 0.45, z: 10.6, collected: false },
    { id: 'mp_3', kind: 'moo_ping', x: -4.4, y: 0.45, z: -2.2, collected: false },
    { id: 'mp_4', kind: 'moo_ping', x: 4.5, y: 0.45, z: -13.2, collected: false },
    // 1 Temple Marigold Garland for Quest 4
    {
      id: 'garland_1',
      kind: 'garland',
      x: GARLAND_SPAWN_SPOT.x,
      y: 0.55,
      z: GARLAND_SPAWN_SPOT.z,
      collected: false,
    },
    // Bonus arcade Golden Fishballs scattered across side alleys & soi
    { id: 'fb_1', kind: 'fishball', x: 0, y: 0.4, z: 14, collected: false },
    { id: 'fb_2', kind: 'fishball', x: 0, y: 0.4, z: 6, collected: false },
    { id: 'fb_3', kind: 'fishball', x: -8.5, y: 0.4, z: 18, collected: false },
    { id: 'fb_4', kind: 'fishball', x: 9.2, y: 0.4, z: 4, collected: false },
    { id: 'fb_5', kind: 'fishball', x: -8.5, y: 0.4, z: -13, collected: false },
    { id: 'fb_6', kind: 'fishball', x: 9.2, y: 0.4, z: -17, collected: false },
    { id: 'fb_7', kind: 'fishball', x: 0, y: 0.4, z: -8, collected: false },
    { id: 'fb_8', kind: 'fishball', x: 0, y: 0.4, z: -16, collected: false },
  ];
}

export function createInitialTukTuks(difficulty: DifficultyLevel = 'medium'): TukTukState[] {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const list: TukTukState[] = [
    {
      id: 'tuktuk_1',
      x: 2.3,
      z: 1.5,
      heading: Math.PI,
      speed: cfg.tukTukSpeed,
      waypointIndex: 1,
      honkCooldown: 0,
      barkedCooldown: 0,
      boostTimer: 0,
    },
  ];
  if (cfg.tukTukCount >= 2) {
    list.push({
      id: 'tuktuk_2',
      x: -2.3,
      z: -12.0,
      heading: 0,
      speed: cfg.tukTukSpeed * 1.04,
      waypointIndex: 3,
      honkCooldown: 0,
      barkedCooldown: 0,
      boostTimer: 0,
    });
  }
  return list;
}

export function createInitialAunties(difficulty: DifficultyLevel = 'medium'): AuntieState[] {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const list: AuntieState[] = [
    {
      id: 'auntie_1',
      homeX: -6.2,
      homeZ: 10.2,
      x: -6.2,
      z: 10.2,
      heading: Math.PI / 2,
      state: 'patrol',
      stateTimer: 0,
      patrolPhase: 0,
    },
    {
      id: 'auntie_2',
      homeX: 6.4,
      homeZ: -11.5,
      x: 6.4,
      z: -11.5,
      heading: -Math.PI / 2,
      state: 'patrol',
      stateTimer: 0,
      patrolPhase: 2.1,
    },
  ];
  if (cfg.auntieCount >= 3) {
    // Hard mode extra disruptor patrolling the Spirit House / Giant Swing corridor!
    list.push({
      id: 'auntie_3',
      homeX: 9.2,
      homeZ: -6.0,
      x: 9.2,
      z: -6.0,
      heading: Math.PI,
      state: 'patrol',
      stateTimer: 0,
      patrolPhase: 1.2,
    });
  }
  return list;
}

export function createInitialGuards(difficulty: DifficultyLevel = 'medium'): StoreGuardState[] {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  if (!cfg.enableAcGuard) return [];
  return [
    {
      id: 'seven_guard_1',
      homeX: -10.4,
      homeZ: 1.0,
      x: -10.4,
      z: 1.0,
      heading: 0,
      state: 'patrol',
      stateTimer: 0,
      patrolPhase: 0,
    },
  ];
}

export function createInitialCats(): AlleyCatState[] {
  return [
    {
      id: 'cat_dasher',
      archetype: 'dasher',
      homeX: -8.8,
      homeZ: -14.2,
      x: -8.8,
      z: -14.2,
      heading: 0.5,
      chasedOff: false,
      fleeTimer: 0,
      fleeDirX: 0,
      fleeDirZ: -1,
      orbitAngle: 0,
    },
    {
      id: 'cat_orbiter',
      archetype: 'orbiter',
      homeX: 10.2,
      homeZ: 12.2,
      x: 10.2,
      z: 12.2,
      heading: -1.1,
      chasedOff: false,
      fleeTimer: 0,
      fleeDirX: 1,
      fleeDirZ: 0,
      orbitAngle: 0,
    },
    {
      id: 'cat_flanker',
      archetype: 'flanker',
      homeX: 8.8,
      homeZ: -17.5,
      x: 8.8,
      z: -17.5,
      heading: -2.2,
      chasedOff: false,
      fleeTimer: 0,
      fleeDirX: 0,
      fleeDirZ: -1,
      orbitAngle: 1.5,
    },
  ];
}
