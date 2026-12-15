import React, { useEffect, useState } from 'react';
import { formatEther } from 'viem';
import { IS_TESTNET } from '../web3/chains';
import { DIG_ODDS_TEXT, GAME_LIVE, ID_LABELS } from '../web3/contracts';
import { dig, digKindLabel, type DigOutcome, type DigState } from '../web3/dig';
import { useInventory } from '../web3/useInventory';
import { ConnectButton } from './ConnectButton';
import { btnPrimary, card, ComingSoon, fmtKub, Modal, Status, useAction, withWalletWait } from './web3ui';

const STATE_TEXT: Record<DigState, string> = {
  paying: 'ยืนยันธุรกรรมในกระเป๋า…',
  settling: 'กำลังขุด… (Durian Entropy สุ่มผล ~6–9 วินาที)',
  fallback: 'ผู้ช่วยสุ่มเงียบ — ขอให้คุณยืนยันการเปิดผลเอง',
  sealing: 'กำลังล็อกผลสุ่ม (seal)…',
  revealing: 'กำลังเปิดผล (reveal)…',
  reading: 'กำลังอ่านผลจากสัญญา…',
  done: 'เสร็จแล้ว!',
};

function outcomeText(o: DigOutcome) {
  if (o.kind === 3) return `ได้ ${formatEther(o.amount)} SOI`;
  return `ได้ ${ID_LABELS[o.itemId] ?? `#${o.itemId}`}${o.kind === 0 ? ' — สายพันธุ์หายาก!!' : ''}`;
}

export const DigModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const inv = useInventory();
  const act = useAction();
  const [state, setState] = useState<DigState | null>(null);
  const [result, setResult] = useState<DigOutcome | null>(null);
  const [dots, setDots] = useState(0);

  useEffect(() => {
    if (!act.busy) return;
    const t = setInterval(() => setDots((d) => (d + 1) % 4), 400);
    return () => clearInterval(t);
  }, [act.busy]);

  return (
    <Modal title="ขุดหาของ (สุ่มบนเชน)" onClose={() => !act.busy && onClose()}>
      {!GAME_LIVE ? (
        <ComingSoon what="การขุด" />
      ) : (
        <>
          <div className={`${card} text-center`}>
            <div className={`text-5xl select-none ${act.busy ? 'animate-bounce' : ''}`} aria-hidden>
              {result ? (result.kind === 0 ? '🔥' : result.kind === 1 ? '🦴' : result.kind === 2 ? '🎁' : '🪙') : '🕳️'}
            </div>
            <p className="mt-2 text-sm min-h-[1.5rem] text-[#fff7ed]">
              {act.busy && state ? STATE_TEXT[state] + '.'.repeat(dots) : result ? outcomeText(result) : 'น้องหมาพร้อมขุดแล้ว'}
            </p>
            {result && !act.busy && <p className="text-[11px] text-[#fdba74]">{digKindLabel(result.kind)} · คำขอ #{result.id.toString()}</p>}
            {!inv.connected ? (
              <div className="mt-3 flex justify-center">
                <ConnectButton />
              </div>
            ) : (
              <button
                type="button"
                className={`${btnPrimary} mt-3 text-sm px-5 py-2`}
                disabled={!!act.busy}
                onClick={() =>
                  act.run(
                    'dig',
                    async () => {
                      setResult(null);
                      const r = await withWalletWait(() => dig(setState));
                      setResult(r);
                      return r;
                    },
                    (r) => outcomeText(r),
                  )
                }
              >
                {act.busy ? 'กำลังขุด…' : 'ขุด! (ค่าสุ่ม ~0.02–0.03 KUB, คืนส่วนเกิน)'}
              </button>
            )}
            {inv.connected && <p className="mt-1 text-[10px] text-[#fdba74]/70">KUB ในกระเป๋า: {fmtKub(inv.kub)}</p>}
          </div>

          <div className={`${card} mt-3`}>
            <p className="text-xs font-bold text-[#fef08a] mb-1">โอกาสดรอป (ต่อการขุด 1 ครั้ง)</p>
            <table className="w-full text-xs">
              <tbody>
                {DIG_ODDS_TEXT.map((o) => (
                  <tr key={o.label} className="border-t border-[#fb923c]/10">
                    <td className="py-1">{o.label}</td>
                    <td className="py-1 text-right font-bold text-[#fff7ed]">{o.pct}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-[10px] text-[#fdba74]/70">
              {IS_TESTNET
                ? 'Testnet: ใช้ MockEntropy (ไม่ยุติธรรม ใช้ทดสอบเท่านั้น)'
                : 'สุ่มด้วย Durian Entropy (blockhash commit-reveal) ตรวจสอบย้อนหลังได้บนเชน'}
            </p>
          </div>
        </>
      )}
      <Status error={act.error} notice={null} hash={act.hash} />
    </Modal>
  );
};

export default DigModal;
