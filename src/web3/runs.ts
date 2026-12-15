import { type Address, type Hex } from 'viem';
import { ACTIVE_CHAIN } from './chains';
import { DEPLOYMENT, GAME_LIVE, soiGameAbi } from './contracts';
import { connectedAddress, publicClient, TxError, writeLegacy } from './tx';

/** Game-over payload from the game track. `elapsed` is in SECONDS. */
export interface GameOverPayload {
  mode: 'solo' | 'battle' | string;
  ranked: boolean;
  score: number;
  elapsed: number;
  breed: number;
  power: number;
  kills: number;
  won: boolean;
}

export const SIGNER_URL = ((import.meta.env.VITE_SIGNER_URL as string | undefined) || '').replace(/\/$/, '');

const KIND_RUN = 0;
const KIND_RANKED = 1;

function randomNonce(): bigint {
  const b = new Uint32Array(2);
  crypto.getRandomValues(b);
  return (BigInt(b[0]) << 32n) | BigInt(b[1]) | (BigInt(Date.now()) << 64n);
}

/** Ask the score-signer worker for a signature. Without VITE_SIGNER_URL returns "0x" (contract skips when signer == 0). */
export async function signScore(args: {
  player: Address;
  score: number;
  breed: number;
  power: number;
  nonce: bigint;
  kind: 0 | 1;
  elapsed: number;
}): Promise<Hex> {
  if (!SIGNER_URL) return '0x';
  const res = await fetch(`${SIGNER_URL}/sign`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      player: args.player,
      score: Math.floor(args.score),
      breed: args.breed,
      power: args.power,
      nonce: args.nonce.toString(),
      kind: args.kind,
      elapsed: Math.floor(args.elapsed),
      chainId: ACTIVE_CHAIN.id,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { sig?: Hex; error?: string };
  if (!res.ok || !body.sig) throw new TxError(`เซิร์ฟเวอร์ไม่รับรองคะแนน: ${body.error ?? res.status}`);
  return body.sig;
}

function requireLive() {
  if (!GAME_LIVE) throw new TxError('สัญญายังไม่ deploy (เร็วๆ นี้)');
}

/** Expected SOI reward (whole tokens) shown before the claim tx. */
export const expectedReward = (score: number) => Math.min(Math.floor(score / 10), 200);

/** "รับ SOI": sign (worker) + claimRun(score, nonce, sig). */
export async function claimRewards(payload: GameOverPayload) {
  requireLive();
  const player = connectedAddress();
  const score = Math.max(0, Math.floor(payload.score));
  const nonce = randomNonce();
  const sig = await signScore({ player, score, breed: 0, power: 0, nonce, kind: KIND_RUN, elapsed: payload.elapsed });
  return writeLegacy({
    address: DEPLOYMENT.game,
    abi: soiGameAbi,
    functionName: 'claimRun',
    args: [BigInt(score), nonce, sig],
  });
}

export async function hasRankedTicket(player?: Address): Promise<boolean> {
  if (!GAME_LIVE) return false;
  const who = player ?? connectedAddress();
  return publicClient().readContract({
    address: DEPLOYMENT.game,
    abi: soiGameAbi,
    functionName: 'rankedTicket',
    args: [who],
  });
}

/** Burn 1 bone for a ranked ticket. Call BEFORE starting a ranked run. No-op if a ticket is already held. */
export async function enterRanked() {
  requireLive();
  if (await hasRankedTicket()) return null;
  return writeLegacy({ address: DEPLOYMENT.game, abi: soiGameAbi, functionName: 'enterRanked' });
}

/** "ส่งคะแนนแรงก์": sign (worker) + submitRanked(score, breed, power, nonce, sig). Emits RankedScore. */
export async function submitRanked(payload: GameOverPayload) {
  requireLive();
  if (payload.power > 8) throw new TxError('พลังไอเทมเกิน 8 ลงแรงก์ไม่ได้');
  const player = connectedAddress();
  if (!(await hasRankedTicket(player))) throw new TxError('ยังไม่ได้ใช้กระดูกเข้าแรงก์');
  const score = Math.max(0, Math.floor(payload.score));
  const nonce = randomNonce();
  const sig = await signScore({
    player,
    score,
    breed: payload.breed,
    power: payload.power,
    nonce,
    kind: KIND_RANKED,
    elapsed: payload.elapsed,
  });
  return writeLegacy({
    address: DEPLOYMENT.game,
    abi: soiGameAbi,
    functionName: 'submitRanked',
    args: [BigInt(score), payload.breed, payload.power, nonce, sig],
  });
}

/** Spend SOI in the shop (contract burns the price; no approve). */
export async function buyWithToken(id: number) {
  requireLive();
  return writeLegacy({ address: DEPLOYMENT.game, abi: soiGameAbi, functionName: 'buyWithToken', args: [BigInt(id)] });
}
