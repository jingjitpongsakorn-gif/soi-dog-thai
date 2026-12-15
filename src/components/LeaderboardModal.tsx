import React, { useCallback, useEffect, useState } from 'react';
import { useAccount } from 'wagmi';
import { shortAddr } from '../web3/chains';
import { GAME_LIVE, ID_LABELS } from '../web3/contracts';
import { fetchLeaderboard, type BoardRow, type ScoreChain } from '../web3/leaderboard';
import { postScoreToSolana, solscanTx, SOLANA_ENABLED } from '../web3/solana';
import { friendlyError } from '../web3/tx';
import { btnGhost, btnPrimary, card, Modal } from './web3ui';

type Tab = 'all' | ScoreChain;

// Clearly labelled SAMPLE Solana rows, shown until the first real Solana score exists (or always with ?demo=1),
// so the cross-chain board is visible. Every sample row gets a DEMO badge and a banner; real rows are never altered.
const FORCE_DEMO = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('demo');
const DEMO_ROWS: BoardRow[] = [
  { name: 'Wq3…demoA', score: 615 },
  { name: 'Hk8…demoB', score: 540 },
  { name: 'Zp2…demoC', score: 455 },
  { name: 'Lm7…demoD', score: 390 },
].map((d, i) => ({ chain: 'solana' as const, player: d.name, score: d.score, day: 0, url: '#', key: `demo-${i}` }));
const isDemoRow = (r: BoardRow) => r.key.startsWith('demo-');
const TABS: { id: Tab; label: string }[] = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'kub', label: 'KUB' },
  { id: 'solana', label: 'Solana' },
];

const ChainBadge: React.FC<{ chain: ScoreChain }> = ({ chain }) => (
  <span
    className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
      chain === 'kub' ? 'bg-[#16a34a] text-white' : 'bg-[#7c3aed] text-white'
    }`}
  >
    {chain === 'kub' ? 'KUB' : 'SOL'}
  </span>
);

export const LeaderboardModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { address } = useAccount();
  const [tab, setTab] = useState<Tab>('all');
  const [rows, setRows] = useState<BoardRow[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const r = await fetchLeaderboard(force);
      const useDemo = FORCE_DEMO || !r.rows.some((x) => x.chain === 'solana');
      setRows(useDemo ? [...r.rows, ...DEMO_ROWS].sort((a, b) => b.score - a.score) : r.rows);
      setErrors(r.errors);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(true);
  }, [load]);

  const shown = rows.filter((r) => tab === 'all' || r.chain === tab).slice(0, 50);
  const me = address?.toLowerCase();
  // Mirror my best on-chain KUB ranked score to Solana from here too, so it does not depend on the results screen
  // (which is gone after a page refresh, e.g. right after installing Phantom).
  // Without an EVM wallet in this browser (e.g. Phantom-only browser or Phantom's in-app browser), mirror the top
  // public KUB score instead. The memo carries that score's KUB address, so attribution stays with the KUB player.
  const myKubBest =
    (me ? rows.find((r) => r.chain === 'kub' && r.player.toLowerCase() === me) : undefined) ??
    (me ? undefined : rows.find((r) => r.chain === 'kub' && !isDemoRow(r)));
  const [solBusy, setSolBusy] = useState(false);
  const [solSig, setSolSig] = useState<string | null>(null);
  const [solErr, setSolErr] = useState<string | null>(null);
  const postMine = async () => {
    if (!myKubBest) return;
    setSolBusy(true);
    setSolErr(null);
    try {
      setSolSig(await postScoreToSolana(myKubBest.player, myKubBest.score));
      setTab('solana');
      setTimeout(() => load(true), 2500);
    } catch (e) {
      setSolErr(friendlyError(e));
    } finally {
      setSolBusy(false);
    }
  };

  return (
    <Modal title="อันดับโลก · แรงก์" onClose={onClose} wide>
      <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="เลือกเชน">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? btnPrimary : btnGhost}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-between text-[10px] text-[#fdba74]/70">
        <span>
          {!GAME_LIVE && 'KUB: เร็วๆ นี้ · '}
          {!SOLANA_ENABLED && 'Solana: ยังไม่ตั้งค่า · '}
          คะแนนดีที่สุดต่อคนต่อเชน
        </span>
        <button type="button" className={btnGhost} onClick={() => load(true)} disabled={loading}>
          {loading ? 'กำลังโหลด…' : 'รีเฟรช'}
        </button>
      </div>

      {rows.some(isDemoRow) && (
        <p className="mt-2 rounded-md border border-[#a78bfa]/60 bg-[#2e1065]/60 px-2 py-1.5 text-[11px] text-[#ddd6fe]">
          โหมดเดโม: แถวที่มีป้าย <b>DEMO</b> เป็นข้อมูลตัวอย่าง ไม่ได้อยู่บนเชน · แถวอื่นอ่านจากเชนจริง
        </p>
      )}
      <div className={`${card} mt-2 p-0 overflow-hidden`}>
        {shown.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs">
            {loading ? 'กำลังโหลดคะแนนจากเชน…' : 'ยังไม่มีคะแนนแรงก์ — ใช้กระดูก 1 ชิ้นแล้วเป็นคนแรกบนกระดาน!'}
          </div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#26120c] text-[10px] text-[#fdba74]/85">
                <th className="py-2 pl-3 w-8">#</th>
                <th className="py-2">ผู้เล่น</th>
                <th className="py-2 hidden sm:table-cell">หมา</th>
                <th className="py-2 pr-3 text-right">คะแนน</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => {
                const mine = !!me && r.player.toLowerCase() === me;
                return (
                  <tr key={r.key} className={`border-t border-[#fb923c]/10 ${mine ? 'bg-[#fb923c]/15' : ''}`}>
                    <td className="py-1.5 pl-3 font-bold text-[#fef08a]">{i + 1}</td>
                    <td className="py-1.5">
                      <a href={isDemoRow(r) ? undefined : r.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:underline">
                        <ChainBadge chain={r.chain} />
                        <span className="text-[#fff7ed]">{r.player.startsWith('0x') ? shortAddr(r.player) : r.player}</span>
                        {mine && <span className="text-[9px] text-[#bbf7d0]">คุณ</span>}
                        {isDemoRow(r) && <span className="rounded bg-[#a78bfa] px-1 text-[9px] font-extrabold text-[#1e1b4b]">DEMO</span>}
                      </a>
                    </td>
                    <td className="py-1.5 hidden sm:table-cell">
                      {r.breed !== undefined ? `${ID_LABELS[r.breed] ?? r.breed} · พลัง ${r.power}` : '-'}
                    </td>
                    <td className="py-1.5 pr-3 text-right font-extrabold text-[#fff7ed]">{r.score.toLocaleString()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {SOLANA_ENABLED && myKubBest && (
        <div className={`${card} mt-2 flex flex-wrap items-center gap-2 text-xs`}>
          <span>
            {me ? 'คะแนนแรงก์ KUB ของคุณ' : `อันดับ 1 บน KUB (${shortAddr(myKubBest.player)})`}:{' '}
            <b className="text-[#fef08a]">{myKubBest.score.toLocaleString()}</b>
          </span>
          <button type="button" className={btnPrimary} disabled={solBusy || !!solSig} onClick={postMine}>
            {solSig ? 'อยู่บน Solana แล้ว ✓' : solBusy ? 'กำลังส่ง…' : 'ส่งต่อไป Solana (Phantom, devnet)'}
          </button>
          {solSig && (
            <a className="underline text-[#c4b5fd]" href={solscanTx(solSig)} target="_blank" rel="noreferrer">
              ดูบน Solana Explorer
            </a>
          )}
          {solErr && <span className="w-full text-[11px] text-[#fca5a5]">{solErr}</span>}
        </div>
      )}
      {errors.length > 0 && <p className="mt-2 text-[11px] text-[#fca5a5]">{errors.join(' · ')}</p>}
    </Modal>
  );
};

export default LeaderboardModal;
