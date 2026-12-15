// Soi Sunset score signer (Cloudflare Worker).
// POST /sign {player, score, breed, power, nonce, kind, elapsed}
//   -> {sig, hash}   sig = EIP-191 signature over
//      keccak256(abi.encode(chainId, gameAddress, player, score, breed, power, nonce, kind))
// matching SoiGame.scoreHash + MessageHashUtils.toEthSignedMessageHash.
// Secrets/vars: SIGNER_KEY (secret, 0x…), GAME_ADDRESS, CHAIN_ID (vars in wrangler.toml).
import { encodeAbiParameters, isAddress, keccak256, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

export interface Env {
  SIGNER_KEY: string;
  GAME_ADDRESS: string;
  CHAIN_ID: string;
}

const CORS: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
  'access-control-allow-headers': 'content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...CORS } });

const MAX_POWER = 8;
// Plan W3 rule is score <= elapsed*60 + 500. Battle adds a fixed kills*150 (max 7 bots = 1050) + 1000 win bonus,
// so a fast win would fail the plain rule; the base slack covers that fixed bonus.
const MAX_SCORE_PER_SEC = 60n;
const SCORE_BASE_SLACK = 500n + 2050n;
const UINT256_MAX = (1n << 256n) - 1n;

function toUint(v: unknown, max = UINT256_MAX): bigint | null {
  try {
    if (typeof v !== 'number' && typeof v !== 'string') return null;
    if (typeof v === 'number' && (!Number.isFinite(v) || !Number.isInteger(v))) return null;
    const b = BigInt(v);
    return b < 0n || b > max ? null : b;
  } catch {
    return null;
  }
}

export function scoreHash(
  chainId: bigint,
  game: Address,
  player: Address,
  score: bigint,
  breed: number,
  power: number,
  nonce: bigint,
  kind: number,
): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: 'uint256' },
        { type: 'address' },
        { type: 'address' },
        { type: 'uint256' },
        { type: 'uint8' },
        { type: 'uint8' },
        { type: 'uint256' },
        { type: 'uint8' },
      ],
      [chainId, game, player, score, breed, power, nonce, kind],
    ),
  );
}

async function handleSign(req: Request, env: Env): Promise<Response> {
  if (!env.SIGNER_KEY || !env.GAME_ADDRESS || !env.CHAIN_ID) return json({ error: 'signer not configured' }, 500);
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'bad json' }, 400);
  }
  const player = String(b.player ?? '');
  if (!isAddress(player)) return json({ error: 'bad player' }, 400);
  const score = toUint(b.score);
  const nonce = toUint(b.nonce);
  const breed = toUint(b.breed, 255n);
  const power = toUint(b.power, 255n);
  const kind = toUint(b.kind, 1n);
  const elapsed = toUint(b.elapsed, 86_400n); // seconds
  if (score === null || nonce === null || breed === null || power === null || kind === null || elapsed === null) {
    return json({ error: 'bad fields' }, 400);
  }
  // plausibility rules (plan W3)
  if (score > elapsed * MAX_SCORE_PER_SEC + SCORE_BASE_SLACK) return json({ error: 'score not plausible' }, 422);
  if (power > BigInt(MAX_POWER)) return json({ error: 'power too high' }, 422);
  if (breed > 3n) return json({ error: 'bad breed' }, 422);
  const isRun = kind === 0n;
  const hash = scoreHash(
    BigInt(env.CHAIN_ID),
    env.GAME_ADDRESS as Address,
    player as Address,
    score,
    isRun ? 0 : Number(breed), // contract signs breed = power = 0 for runs
    isRun ? 0 : Number(power),
    nonce,
    Number(kind),
  );
  const account = privateKeyToAccount(env.SIGNER_KEY as Hex);
  const sig = await account.signMessage({ message: { raw: hash } });
  return json({ sig, hash, signer: account.address });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method === 'POST' && url.pathname === '/sign') {
      try {
        return await handleSign(req, env);
      } catch (e) {
        return json({ error: 'sign failed', detail: String((e as Error)?.message ?? e).slice(0, 120) }, 500);
      }
    }
    if (req.method === 'GET' && url.pathname === '/') {
      const address = env.SIGNER_KEY ? privateKeyToAccount(env.SIGNER_KEY as Hex).address : null;
      return json({ ok: true, signer: address, game: env.GAME_ADDRESS, chainId: env.CHAIN_ID });
    }
    return json({ error: 'not found' }, 404);
  },
};
