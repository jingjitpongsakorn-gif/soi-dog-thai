import { zeroAddress, type Address } from 'viem';
import { ACTIVE_CHAIN } from './chains';
// Generated from Hardhat artifacts (scripts/export-abis.cjs). Fallback: './abisManual' (hand-written, same names).
import * as ABIS from './abis';

export const soiTokenAbi = ABIS.soiTokenAbi;
export const soiItemsAbi = ABIS.soiItemsAbi;
export const soiGameAbi = ABIS.soiGameAbi;
export const usdtAbi = ABIS.usdtAbi;
export const mockEntropyAbi = ABIS.mockEntropyAbi;

export interface Deployment {
  token: Address;
  items: Address;
  game: Address;
  usdt: Address;
  /** Durian Entropy (mainnet) or MockEntropy (testnet) */
  entropy: Address;
  /** first block to scan for logs (leaderboard / market) */
  deployBlock: bigint;
}

const Z = zeroAddress;

// Fill in after `scripts/deploy.cjs` (Task C4). Zero address = "not deployed" → UI shows "เร็วๆ นี้".
export const DEPLOYMENTS: Record<number, Deployment> = {
  96: {
    token: Z,
    items: Z,
    game: Z,
    usdt: '0x21CdC3706B8C7B1836Df0E533Dd884069521350B',
    entropy: '0xa32236611eC11980B1F15760eB3432f7e25EFdC8',
    deployBlock: 0n,
  },
  25925: {
    token: Z,
    items: Z,
    game: Z,
    usdt: Z, // MockUSDT from the testnet deploy
    entropy: Z, // MockEntropy from the testnet deploy
    deployBlock: 0n,
  },
};

// deployments/<chainId>.json written by scripts/deploy.cjs overrides the placeholders above (if present at build time).
interface DeployJson {
  chainId: number;
  deployBlock?: number;
  SoiToken?: Address;
  SoiItems?: Address;
  SoiGame?: Address;
  USDT?: Address;
  Entropy?: Address;
}
const deployFiles = import.meta.glob<DeployJson>('../../deployments/*.json', { eager: true, import: 'default' });
for (const d of Object.values(deployFiles)) {
  if (!d?.chainId) continue;
  const base = DEPLOYMENTS[d.chainId] ?? { token: Z, items: Z, game: Z, usdt: Z, entropy: Z, deployBlock: 0n };
  DEPLOYMENTS[d.chainId] = {
    token: d.SoiToken ?? base.token,
    items: d.SoiItems ?? base.items,
    game: d.SoiGame ?? base.game,
    usdt: d.USDT ?? base.usdt,
    entropy: d.Entropy ?? base.entropy,
    deployBlock: d.deployBlock !== undefined ? BigInt(d.deployBlock) : base.deployBlock,
  };
}

export const DEPLOYMENT: Deployment = DEPLOYMENTS[ACTIVE_CHAIN.id];
export const isLive = (a: Address | undefined) => !!a && a.toLowerCase() !== Z;
export const GAME_LIVE = isLive(DEPLOYMENT.game) && isLive(DEPLOYMENT.items) && isLive(DEPLOYMENT.token);
export const USDT_LIVE = isLive(DEPLOYMENT.usdt);

// Shared IDs (plan "Shared IDs")
export const BREED_TOKEN_IDS = [1, 2, 3] as const;
export const ITEM_IDS = [10, 11, 12, 13, 14] as const;
export const BONE_ID = 20;
export const ALL_TOKEN_IDS = [...BREED_TOKEN_IDS, ...ITEM_IDS, BONE_ID];

export const ID_LABELS: Record<number, string> = {
  0: 'ไอ้ด่าง',
  1: 'เจ้าลม',
  2: 'บางแก้วโล่',
  3: 'หมาไฟ',
  10: 'ถุงเท้าวิ่ง',
  11: 'ปลอกคอไฟ',
  12: 'ปลอกคอน้ำแข็ง',
  13: 'เสื้อกั๊กโคลน',
  14: 'กระดิ่งทอง',
  20: 'กระดูก',
};

export const ID_NOTES: Record<number, string> = {
  1: 'SPD 8 · END 4 · PWR 3',
  2: 'SPD 3 · END 8 · PWR 4',
  3: 'SPD 4 · END 3 · PWR 8 (ขุดได้เท่านั้น)',
  10: 'พลัง 2',
  11: 'พลัง 3 · ปลดล็อกพ่นไฟ',
  12: 'พลัง 3 · ปลดล็อกหอนเยือกแข็ง',
  13: 'พลัง 3 · ปลดล็อกกลิ้งโคลน',
  14: 'พลัง 2',
  20: 'ตั๋วเข้าแรงก์ 1 ใบ',
};

/** SOI price (whole tokens) per shop id. Contract is the source of truth; these are display defaults. */
export const SHOP_PRICES_SOI: Record<number, number> = { 1: 300, 2: 300, 10: 120, 11: 120, 12: 120, 13: 120, 14: 120 };
export const BONE_PRICE_USDT = 500_000n; // 0.5 USDT (6 dec)

export const DIG_CB_GAS = 150_000;
export const DIG_ODDS_TEXT = [
  { label: 'หมาไฟ (สายพันธุ์หายาก)', pct: '1%' },
  { label: 'กระดูก (ตั๋วแรงก์)', pct: '6%' },
  { label: 'ไอเทมสุ่ม 1 ชิ้น (id 10–14)', pct: '10%' },
  { label: '5 SOI', pct: '83%' },
];

export const DURIAN_ENTROPY = '0xa32236611eC11980B1F15760eB3432f7e25EFdC8' as const;
export const DURIAN_KEEPER = 'https://keeper-v21.durianfun.xyz/reveal';
