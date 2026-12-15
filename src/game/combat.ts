import type { SkillId } from './stats';
import type { Combatant, SunRing } from './types';
import { isInShade } from './worldData';

// Heat tuning (DESIGN §4)
export const HEAT_SUN_RATE = 2; // +2/s in sun (x heatGainMul)
export const HEAT_SHADE_RATE = -10; // -10/s in shade / nap
export const HEAT_RING_RATE = 12; // +12/s outside the sun ring
export const RING_BURN_HP = 4; // hp/s outside the ring (guarantees the battle ends)
export const MUD_COOL_RATE = -8; // extra heat drop while mud shield is up
export const HEAT_STROKE_STUN = 2;
export const HEAT_STROKE_HP = 15;
export const HEAT_STROKE_RESET = 60;

// Skill geometry / effects
export const FIRE_RANGE = 5.5;
export const FIRE_CONE_COS = 0.6;
export const FIRE_DAMAGE = 18;
export const FIRE_TARGET_HEAT = 35;
export const FROST_RADIUS = 6;
export const FROST_SELF_COOL = 40;
export const FROST_SLOW = 2;
export const MUD_SHIELD = 3;
export const BARK_HIT_RADIUS = 5.4;
export const BARK_DAMAGE = 8;
export const BARK_STUN = 0.8;
export const DASH_RAM_RADIUS = 1.3;
export const DASH_DAMAGE = 12;

export function emptyCooldowns(): Record<SkillId, number> {
  return { dash: 0, bark: 0, fire_breath: 0, frost_howl: 0, mud_roll: 0 };
}

export function isOutsideRing(x: number, z: number, ring: SunRing | null | undefined): boolean {
  if (!ring) return false;
  return Math.hypot(x - ring.x, z - ring.z) > ring.radius;
}

/** Is target inside the caster's skill area? */
export function inSkillArea(caster: Combatant, target: { x: number; z: number }, skill: SkillId): boolean {
  const dx = target.x - caster.x;
  const dz = target.z - caster.z;
  const dist = Math.hypot(dx, dz);
  switch (skill) {
    case 'bark':
      return dist <= BARK_HIT_RADIUS;
    case 'frost_howl':
      return dist <= FROST_RADIUS;
    case 'dash':
      return dist <= DASH_RAM_RADIUS;
    case 'fire_breath': {
      if (dist > FIRE_RANGE) return false;
      if (dist < 0.8) return true;
      const fx = Math.sin(caster.heading);
      const fz = Math.cos(caster.heading);
      return (dx * fx + dz * fz) / dist >= FIRE_CONE_COS;
    }
    default:
      return false;
  }
}

/**
 * Apply one skill hit to a target (player or bot). Returns hp damage dealt.
 * `power` is the caster's damage multiplier (fire already includes the firedog perk).
 */
export function applySkillHit(
  target: Combatant,
  skill: SkillId,
  power: number,
  fromX: number,
  fromZ: number,
  sourceId: string,
): number {
  if (target.invulnTimer > 0 || target.hp <= 0) return 0;
  if (target.dodgeChance > 0 && Math.random() < target.dodgeChance) {
    target.invulnTimer = Math.max(target.invulnTimer, 0.55);
    return 0;
  }
  if (target.shieldCharges > 0) {
    target.shieldCharges -= 1;
    target.invulnTimer = Math.max(target.invulnTimer, 0.8);
    target.lastHitBy = sourceId;
    return 0;
  }
  const dx = target.x - fromX;
  const dz = target.z - fromZ;
  const d = Math.hypot(dx, dz);
  const nx = d > 0.01 ? dx / d : 0;
  const nz = d > 0.01 ? dz / d : 1;
  let dmg = 0;
  let knock = 0;

  switch (skill) {
    case 'bark':
      dmg = BARK_DAMAGE * power;
      knock = 6;
      target.stunTimer = Math.max(target.stunTimer, BARK_STUN);
      break;
    case 'dash':
      dmg = DASH_DAMAGE * power;
      knock = 8;
      break;
    case 'fire_breath':
      if (target.mudShieldTimer > 0) {
        dmg = FIRE_DAMAGE * power * 0.4;
      } else {
        dmg = FIRE_DAMAGE * power;
        target.heat = Math.min(100, target.heat + FIRE_TARGET_HEAT);
      }
      knock = 3;
      break;
    case 'frost_howl':
      target.slowTimer = Math.max(target.slowTimer, FROST_SLOW);
      break;
    case 'mud_roll':
      return 0;
  }

  target.hp = Math.max(0, target.hp - dmg);
  target.vx = nx * knock;
  target.vz = nz * knock;
  target.invulnTimer = Math.max(target.invulnTimer, 0.3);
  target.lastHitBy = sourceId;
  return dmg;
}

/**
 * Advance heat for one combatant. Returns true when a heat stroke fires this tick
 * (caller applies HEAT_STROKE_HP damage and the event).
 */
export function tickHeat(
  c: Combatant,
  dt: number,
  opts: { napping?: boolean; ring?: SunRing | null; suddenDeath?: boolean } = {},
): boolean {
  const outside = isOutsideRing(c.x, c.z, opts.ring) || Boolean(opts.suddenDeath);
  let rate: number;
  if (outside) {
    rate = (HEAT_SUN_RATE + HEAT_RING_RATE) * c.heatGainMul;
  } else if (opts.napping || isInShade(c.x, c.z)) {
    rate = HEAT_SHADE_RATE;
  } else {
    rate = HEAT_SUN_RATE * c.heatGainMul;
  }
  if (c.mudShieldTimer > 0) rate += MUD_COOL_RATE;
  c.heat = Math.max(0, Math.min(100, c.heat + rate * dt));
  if (c.heat >= 100) {
    c.heat = HEAT_STROKE_RESET;
    c.stunTimer = Math.max(c.stunTimer, HEAT_STROKE_STUN);
    return true;
  }
  return false;
}
