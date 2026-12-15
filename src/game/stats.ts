// Shared game IDs and loadout math. Contract and web3 tracks use the same ids (see plan "Shared IDs").

export type SkillId = 'dash' | 'bark' | 'fire_breath' | 'frost_howl' | 'mud_roll';
export type BreedId = 0 | 1 | 2 | 3 | 4;
export type ItemId = 10 | 11 | 12 | 13 | 14;

export const BONE_ID = 20;
export const MAX_RANKED_POWER = 8;
export const MAX_ITEM_SLOTS = 2;
/** Same value as logic.ts WALK_SPEED (kept here to avoid an import cycle). */
export const BASE_WALK_SPEED = 7.4;

export interface BreedDef {
  key: string;
  name: string;
  nameEn: string;
  spd: number;
  end: number;
  pwr: number;
  perk: string;
  /** Tint for the fur in the 3D model. */
  color: number;
}

export interface ItemDef {
  key: string;
  name: string;
  nameEn: string;
  power: number;
  mods: { spd?: number; end?: number; pwr?: number };
  unlocks?: SkillId;
  heatGainMul?: number;
  /** Collar colour shown on the dog. */
  color: number;
}

export interface SkillDef {
  id: SkillId;
  name: string;
  nameEn: string;
  /** Base cooldown in seconds (before skillCdMul). */
  cooldown: number;
  /** FATIGUE cost (stamina spent). 0 for skills whose cost is heat. */
  fatigueCost: number;
  /** HEAT added to the user. */
  heatCost: number;
  color: string;
}

export const BREEDS: Record<BreedId, BreedDef> = {
  0: { key: 'mutt', name: 'ไอ้ด่าง', nameEn: 'Mutt', spd: 5, end: 5, pwr: 5, perk: 'สมดุล · Balanced', color: 0xf5c896 },
  1: { key: 'wind', name: 'เจ้าลม', nameEn: 'Wind', spd: 8, end: 4, pwr: 3, perk: 'Dash คูลดาวน์ −20%', color: 0xe5e7eb },
  2: { key: 'bangkaew', name: 'บางแก้วโล่', nameEn: 'Bangkaew', spd: 3, end: 8, pwr: 4, perk: 'พลังโจมตี +15%', color: 0x9ca3af },
  3: { key: 'firedog', name: 'หมาไฟ', nameEn: 'Fire Dog', spd: 4, end: 3, pwr: 8, perk: 'พ่นไฟแรง +25%', color: 0xc2410c },
  4: { key: 'golden', name: 'โกลเด้น', nameEn: 'Golden Retriever', spd: 5, end: 6, pwr: 4, perk: 'โล่รับความเสียหาย 1 ครั้ง', color: 0xd99b3d },
};

export const ITEMS: Record<ItemId, ItemDef> = {
  10: { key: 'socks', name: 'ถุงเท้าวิ่ง', nameEn: 'Running Socks', power: 2, mods: { spd: 2 }, color: 0xf8fafc },
  11: { key: 'fire_collar', name: 'ปลอกคอไฟ', nameEn: 'Fire Collar', power: 3, mods: { pwr: 1 }, unlocks: 'fire_breath', color: 0xef4444 },
  12: { key: 'ice_collar', name: 'ปลอกคอน้ำแข็ง', nameEn: 'Ice Collar', power: 3, mods: {}, unlocks: 'frost_howl', heatGainMul: 0.85, color: 0x38bdf8 },
  13: { key: 'mud_vest', name: 'เสื้อกั๊กโคลน', nameEn: 'Mud Vest', power: 3, mods: { end: 1 }, unlocks: 'mud_roll', color: 0x92400e },
  14: { key: 'gold_bell', name: 'กระดิ่งทอง', nameEn: 'Gold Bell', power: 2, mods: { pwr: 2, end: -1 }, color: 0xfbbf24 },
};

export const BREED_IDS: BreedId[] = [0, 1, 2, 3, 4];
export const ITEM_IDS: ItemId[] = [10, 11, 12, 13, 14];

export const SKILLS: Record<SkillId, SkillDef> = {
  dash: { id: 'dash', name: 'พุ่งซอย', nameEn: 'Soi Dash', cooldown: 6, fatigueCost: 0, heatCost: 0, color: '#38bdf8' },
  // Bark keeps the tuned 3.2 s solo cooldown (DESIGN lists 8 s; 8 s made solo quests drag).
  bark: { id: 'bark', name: 'เห่าคลื่นเสียง', nameEn: 'Sonic Bark', cooldown: 3.2, fatigueCost: 0, heatCost: 0, color: '#fde047' },
  fire_breath: { id: 'fire_breath', name: 'พ่นไฟ', nameEn: 'Fire Breath', cooldown: 7, fatigueCost: 0, heatCost: 15, color: '#f97316' },
  frost_howl: { id: 'frost_howl', name: 'หอนเย็น', nameEn: 'Frost Howl', cooldown: 12, fatigueCost: 25, heatCost: 0, color: '#67e8f9' },
  mud_roll: { id: 'mud_roll', name: 'คลุกโคลน', nameEn: 'Mud Roll', cooldown: 10, fatigueCost: 20, heatCost: 0, color: '#a16207' },
};

export interface Loadout {
  breed: BreedId;
  items: ItemId[];
  spd: number;
  end: number;
  pwr: number;
  /** Sum of item power values. Ranked requires <= 8. */
  power: number;
  skills: SkillId[];
  heatGainMul: number;
  walkSpeed: number;
  maxHp: number;
  skillCdMul: number;
  /** Breed perk: wind dash cooldown x0.8. */
  dashCdMul: number;
  /** Breed perk: firedog fire breath x1.25. */
  fireMul: number;
  /** Breed perk: chance to evade an incoming hit. */
  dodgeChance: number;
  /** Damage multiplier from PWR (mutt = 1). */
  damageMul: number;
}

export function isBreedId(n: number): n is BreedId {
  return n === 0 || n === 1 || n === 2 || n === 3 || n === 4;
}

export function isItemId(n: number): n is ItemId {
  return n === 10 || n === 11 || n === 12 || n === 13 || n === 14;
}

export function computeLoadout(breed: number, items: number[]): Loadout {
  const breedId: BreedId = isBreedId(breed) ? breed : 0;
  const b = BREEDS[breedId];
  const itemIds: ItemId[] = [];
  for (const id of items) {
    if (isItemId(id) && !itemIds.includes(id)) itemIds.push(id);
  }

  let spd = b.spd;
  let end = b.end;
  let pwr = b.pwr;
  let power = 0;
  let heatGainMul = 1;
  const skills: SkillId[] = ['dash', 'bark'];

  for (const id of itemIds) {
    const it = ITEMS[id];
    spd += it.mods.spd ?? 0;
    end += it.mods.end ?? 0;
    pwr += it.mods.pwr ?? 0;
    power += it.power;
    if (it.unlocks && !skills.includes(it.unlocks)) skills.push(it.unlocks);
    if (it.heatGainMul) heatGainMul *= it.heatGainMul;
  }

  return {
    breed: breedId,
    items: itemIds,
    spd,
    end,
    pwr,
    power,
    skills,
    heatGainMul,
    walkSpeed: BASE_WALK_SPEED * (0.8 + spd * 0.04),
    maxHp: 70 + end * 6,
    skillCdMul: 1 - pwr * 0.03,
    dashCdMul: breedId === 1 ? 0.8 : 1,
    fireMul: breedId === 3 ? 1.25 : 1,
    dodgeChance: breedId === 1 ? 0.15 : 0,
    damageMul: (1 + (pwr - 5) * 0.06) * (breedId === 2 ? 1.15 : 1),
  };
}

export function isRankedLegal(l: Pick<Loadout, 'power'>): boolean {
  return l.power <= MAX_RANKED_POWER;
}

/**
 * The two skill slots (Q / E) besides Dash: item-unlocked skills first, then Bark.
 * Mutt with no items -> ['bark', null].
 */
export function equippedSkills(l: Pick<Loadout, 'skills'>): [SkillId | null, SkillId | null] {
  const unlocked = l.skills.filter((s) => s !== 'dash' && s !== 'bark');
  const slots: SkillId[] = [...unlocked, 'bark' as SkillId].slice(0, 2);
  return [slots[0] ?? null, slots[1] ?? null];
}

/** Cooldown for a skill under a loadout. */
export function skillCooldownFor(skill: SkillId, l: Pick<Loadout, 'skillCdMul' | 'dashCdMul'>): number {
  const base = SKILLS[skill].cooldown * l.skillCdMul;
  return skill === 'dash' ? base * l.dashCdMul : base;
}
