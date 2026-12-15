import type { Address } from 'viem';
import { txUrl } from './chains';
import { getGameLogs } from './logs';
import { fetchSolanaScores, solscanTx } from './solana';

export type ScoreChain = 'kub' | 'solana';

export interface BoardRow {
  chain: ScoreChain;
  player: string;
  score: number;
  breed?: number;
  power?: number;
  day: number;
  url: string;
  key: string;
}

/** Ranked scores from SoiGame RankedScore logs (cached, chunked scan). */
export async function fetchKubScores(force = false): Promise<BoardRow[]> {
  const logs = await getGameLogs(force);
  return logs
    .filter((l) => l.eventName === 'RankedScore')
    .map((l) => ({
      chain: 'kub' as const,
      player: l.args.player as Address,
      score: Number(l.args.score as bigint),
      breed: Number(l.args.breed),
      power: Number(l.args.power),
      day: Number(l.args.day as bigint),
      url: txUrl(l.txHash),
      key: `kub:${l.txHash}:${l.logIndex}`,
    }));
}

export async function fetchSolanaRows(): Promise<BoardRow[]> {
  const rows = await fetchSolanaScores();
  return rows.map((r) => ({
    chain: 'solana' as const,
    player: r.kubAddress ?? r.signature.slice(0, 8),
    score: r.score,
    day: r.day,
    url: solscanTx(r.signature),
    key: `sol:${r.signature}`,
  }));
}

/** Merged global board: best score per (chain, player), sorted desc. Each source fails independently. */
export async function fetchLeaderboard(force = false): Promise<{ rows: BoardRow[]; errors: string[] }> {
  const errors: string[] = [];
  const [kub, sol] = await Promise.all([
    fetchKubScores(force).catch(() => {
      errors.push('โหลดคะแนน KUB ไม่สำเร็จ');
      return [] as BoardRow[];
    }),
    fetchSolanaRows().catch(() => {
      errors.push('โหลดคะแนน Solana ไม่สำเร็จ');
      return [] as BoardRow[];
    }),
  ]);
  const best = new Map<string, BoardRow>();
  for (const r of [...kub, ...sol]) {
    const k = `${r.chain}:${r.player.toLowerCase()}`;
    const cur = best.get(k);
    if (!cur || r.score > cur.score) best.set(k, r);
  }
  return { rows: [...best.values()].sort((a, b) => b.score - a.score), errors };
}
