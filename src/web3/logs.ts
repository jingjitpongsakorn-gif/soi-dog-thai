import { parseEventLogs } from 'viem';
import { ACTIVE_CHAIN } from './chains';
import { DEPLOYMENT, GAME_LIVE, soiGameAbi } from './contracts';
import { publicClient } from './tx';

/** A decoded SoiGame event, JSON-safe for localStorage (bigints restored on load). */
export interface GameLog {
  eventName: string;
  args: Record<string, unknown>;
  blockNumber: bigint;
  txHash: `0x${string}`;
  logIndex: number;
}

const CHUNK = 5_000n;
const CACHE_KEY = `soi:gamelogs:v1:${ACTIVE_CHAIN.id}:${DEPLOYMENT.game.toLowerCase()}`;
const MIN_REFRESH_MS = 15_000;

interface Cache {
  scannedTo: bigint;
  logs: GameLog[];
}

const replacer = (_k: string, v: unknown) => (typeof v === 'bigint' ? { __b: v.toString() } : v);
const reviver = (_k: string, v: unknown) =>
  v && typeof v === 'object' && '__b' in (v as object) ? BigInt((v as { __b: string }).__b) : v;

function loadCache(): Cache {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) return JSON.parse(raw, reviver) as Cache;
  } catch {
    /* ignore corrupt cache */
  }
  return { scannedTo: DEPLOYMENT.deployBlock > 0n ? DEPLOYMENT.deployBlock - 1n : -1n, logs: [] };
}

function saveCache(c: Cache) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(c, replacer));
  } catch {
    /* quota — keep in memory only */
  }
}

let memo: Cache | null = null;
let lastRun = 0;
let running: Promise<GameLog[]> | null = null;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * All SoiGame events from the deploy block, scanned in 5 000-block chunks (incremental, cached in
 * localStorage). Throttled to one scan per 15 s; backs off on 403/429 by returning the cached logs.
 */
export function getGameLogs(force = false): Promise<GameLog[]> {
  if (!GAME_LIVE) return Promise.resolve([]);
  if (running) return running;
  memo ??= loadCache();
  if (!force && Date.now() - lastRun < MIN_REFRESH_MS) return Promise.resolve(memo.logs);
  running = (async () => {
    const cache = memo!;
    try {
      const pc = publicClient();
      const head = await pc.getBlockNumber();
      let from = cache.scannedTo + 1n;
      if (from <= 0n) from = head > 200_000n ? head - 200_000n : 0n; // deployBlock unknown → recent window
      while (from <= head) {
        const to = from + CHUNK - 1n > head ? head : from + CHUNK - 1n;
        const raw = await pc.getLogs({ address: DEPLOYMENT.game, fromBlock: from, toBlock: to });
        const parsed = parseEventLogs({ abi: soiGameAbi, logs: raw, strict: false });
        for (const l of parsed) {
          cache.logs.push({
            eventName: l.eventName,
            args: (l.args ?? {}) as Record<string, unknown>,
            blockNumber: l.blockNumber!,
            txHash: l.transactionHash!,
            logIndex: l.logIndex!,
          });
        }
        cache.scannedTo = to;
        from = to + 1n;
        saveCache(cache);
        if (from <= head) await sleep(250);
      }
    } catch (e) {
      console.warn('[soi] getLogs failed, using cache', e);
    } finally {
      lastRun = Date.now();
      running = null;
    }
    return cache.logs;
  })();
  return running;
}
