import React, { useEffect, useState } from 'react';
import { useAccount } from 'wagmi';
import { GAME_LIVE } from '../web3/contracts';
import { claimRewards, enterRanked, expectedReward, hasRankedTicket, submitRanked, type GameOverPayload } from '../web3/runs';
import { postScoreToSolana, solscanTx, SOLANA_ENABLED } from '../web3/solana';
import { friendlyError } from '../web3/tx';
import { useInventory } from '../web3/useInventory';
import { ConnectButton } from './ConnectButton';
import { DigModal } from './DigModal';
import { LeaderboardModal } from './LeaderboardModal';
import { MarketModal } from './MarketModal';
import { ShopModal } from './ShopModal';
import { btnGhost, btnPrimary, fmtSoi, Status, useAction } from './web3ui';

export type Web3ModalId = 'shop' | 'dig' | 'market' | 'leaderboard';

/** Renders one of the web3 modals (or nothing). */
export const Web3Modals: React.FC<{ open: Web3ModalId | null; onClose: () => void }> = ({ open, onClose }) => {
  if (open === 'shop') return <ShopModal onClose={onClose} />;
  if (open === 'dig') return <DigModal onClose={onClose} />;
  if (open === 'market') return <MarketModal onClose={onClose} />;
  if (open === 'leaderboard') return <LeaderboardModal onClose={onClose} />;
  return null;
};

/**
 * Drop-in toolbar: wallet button + ร้านค้า / ขุด / ตลาด / อันดับโลก, with its own modal state.
 * Safe with no wallet and with contracts not deployed.
 */
export const Web3Panel: React.FC<{ className?: string; compact?: boolean }> = ({ className = '', compact }) => {
  const [open, setOpen] = useState<Web3ModalId | null>(null);
  const inv = useInventory();
  const items: { id: Web3ModalId; label: string }[] = [
    { id: 'shop', label: 'ร้านค้า' },
    { id: 'dig', label: 'ขุด' },
    { id: 'market', label: 'ตลาด' },
    { id: 'leaderboard', label: 'อันดับโลก' },
  ];
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`} data-testid="web3-panel">
      <ConnectButton compact={compact} />
      {inv.connected && GAME_LIVE && (
        <span className="text-[10px] text-[#fed7aa]/90 px-1">
          {fmtSoi(inv.soi)} SOI · กระดูก {inv.bones}
        </span>
      )}
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className={btnGhost}
          onClick={(e) => {
            e.currentTarget.blur();
            setOpen(it.id);
          }}
        >
          {it.label}
        </button>
      ))}
      <Web3Modals open={open} onClose={() => setOpen(null)} />
    </div>
  );
};

/**
 * Ranked gate: burns 1 bone (enterRanked) then calls onReady(). If a ticket is already held it just calls onReady().
 */
export const EnterRankedButton: React.FC<{ onReady: () => void; className?: string }> = ({ onReady, className = '' }) => {
  const inv = useInventory();
  const act = useAction();
  const [ticket, setTicket] = useState(false);

  useEffect(() => {
    if (inv.connected && GAME_LIVE) hasRankedTicket().then(setTicket).catch(() => setTicket(false));
  }, [inv.connected, inv.bones]);

  if (!GAME_LIVE) return <span className="text-[11px] text-[#fdba74]">แรงก์: เร็วๆ นี้</span>;
  if (!inv.connected) return <ConnectButton />;
  return (
    <div className={className}>
      <button
        type="button"
        className={btnPrimary}
        disabled={!!act.busy || (!ticket && inv.bones < 1)}
        onClick={() =>
          act.run('enter', async () => {
            await enterRanked();
            setTicket(true);
            onReady();
            return null;
          })
        }
      >
        {act.busy ? 'กำลังใช้กระดูก…' : ticket ? 'มีตั๋วแล้ว เริ่มแรงก์!' : `ใช้กระดูก 1 ชิ้นเข้าแรงก์ (มี ${inv.bones})`}
      </button>
      {!ticket && inv.bones < 1 && <p className="text-[10px] text-[#fdba74]/80 mt-1">ไม่มีกระดูก — ซื้อในร้าน (0.5 USDT) หรือขุดหา</p>}
      <Status error={act.error} hash={act.hash} />
    </div>
  );
};

/** Game-over actions: "รับ SOI" and, for ranked runs, "ส่งคะแนนแรงก์" (+ mirror to Solana devnet). */
export const GameOverWeb3Actions: React.FC<{ payload: GameOverPayload }> = ({ payload }) => {
  const { address, isConnected } = useAccount();
  const act = useAction();
  const [claimed, setClaimed] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [solSig, setSolSig] = useState<string | null>(null);
  const [solErr, setSolErr] = useState<string | null>(null);
  const [solBusy, setSolBusy] = useState(false);

  if (!GAME_LIVE) return <p className="text-[11px] text-[#fdba74]">รางวัลบนเชน: เร็วๆ นี้</p>;
  if (!isConnected) {
    return (
      <div className="flex flex-col items-center gap-1">
        <p className="text-[11px] text-[#fdba74]">เชื่อมกระเป๋าเพื่อรับ SOI จากรอบนี้</p>
        <ConnectButton />
      </div>
    );
  }
  const reward = expectedReward(payload.score);
  return (
    <div className="flex flex-col items-center gap-1.5" data-testid="gameover-web3">
      <div className="flex flex-wrap justify-center gap-1.5">
        <button
            type="button"
            className={btnPrimary}
            disabled={!!act.busy || claimed || reward === 0}
            onClick={() =>
              act.run('claim', () => claimRewards(payload), () => {
                setClaimed(true);
                return `ได้ ${reward} SOI แล้ว!`;
              })
            }
          >
            {claimed ? 'รับแล้ว ✓' : act.busy === 'claim' ? 'กำลังรับ…' : `รับ ${reward} SOI`}
          </button>
        {payload.ranked && (
          <button
            type="button"
            className={btnPrimary}
            disabled={!!act.busy || submitted}
            onClick={() =>
              act.run('ranked', () => submitRanked(payload), () => {
                setSubmitted(true);
                return 'ส่งคะแนนแรงก์ขึ้นเชนแล้ว!';
              })
            }
          >
            {submitted ? 'ส่งแล้ว ✓' : act.busy === 'ranked' ? 'กำลังส่ง…' : `ส่งคะแนนแรงก์ (${payload.score})`}
          </button>
        )}
        {payload.ranked && submitted && SOLANA_ENABLED && (
          <button
            type="button"
            className={btnGhost}
            disabled={solBusy || !!solSig}
            onClick={async () => {
              setSolBusy(true);
              setSolErr(null);
              try {
                setSolSig(await postScoreToSolana(address, payload.score));
              } catch (e) {
                setSolErr(friendlyError(e));
              } finally {
                setSolBusy(false);
              }
            }}
          >
            {solSig ? 'อยู่บน Solana แล้ว ✓' : solBusy ? 'กำลังส่ง…' : 'ส่งต่อไป Solana (Phantom, devnet)'}
          </button>
        )}
      </div>
      <Status error={act.error ?? solErr} notice={act.notice} hash={act.hash} />
      {solSig && (
        <a href={solscanTx(solSig)} target="_blank" rel="noreferrer" className="underline text-[#c4b5fd] text-[11px]">
          ดูบน Solana Explorer
        </a>
      )}
    </div>
  );
};

export default Web3Panel;
