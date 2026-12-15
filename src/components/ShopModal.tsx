import React, { useEffect, useState } from 'react';
import { parseEther } from 'viem';
import { BREED_TOKEN_IDS, GAME_LIVE, ID_LABELS, ID_NOTES, ITEM_IDS, SHOP_PRICES_SOI, USDT_LIVE } from '../web3/contracts';
import { buyWithToken } from '../web3/runs';
import { buyBones, quoteKubToUsdt, swapKubToUsdt, SWAP_AVAILABLE } from '../web3/usdt';
import { useInventory } from '../web3/useInventory';
import { ConnectButton } from './ConnectButton';
import { btnGhost, btnPrimary, card, ComingSoon, fmtKub, fmtSoi, fmtUsdt, inputCls, Modal, Status, useAction } from './web3ui';

export const ShopModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const inv = useInventory();
  const act = useAction();
  const [bones, setBones] = useState(1);
  const [kubIn, setKubIn] = useState('0.5');
  const [quote, setQuote] = useState<bigint | null>(null);

  // debounced KUB → USDT quote
  useEffect(() => {
    if (!SWAP_AVAILABLE || !USDT_LIVE) return;
    setQuote(null);
    let wei: bigint;
    try {
      wei = parseEther(kubIn || '0');
    } catch {
      return;
    }
    if (wei <= 0n) return;
    const t = setTimeout(() => {
      quoteKubToUsdt(wei).then(setQuote).catch(() => setQuote(null));
    }, 800);
    return () => clearTimeout(t);
  }, [kubIn]);

  const ids = [...BREED_TOKEN_IDS.filter((id) => SHOP_PRICES_SOI[id]), ...ITEM_IDS];

  return (
    <Modal title="ร้านค้าซอย" onClose={onClose} wide>
      {!inv.connected ? (
        <div className={`${card} flex items-center justify-between gap-2`}>
          <span className="text-sm">เชื่อมกระเป๋าเพื่อซื้อสายพันธุ์และไอเทม</span>
          <ConnectButton />
        </div>
      ) : (
        <div className={`${card} grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs`}>
          <div>SOI <b className="block text-sm text-[#fef08a]">{fmtSoi(inv.soi)}</b></div>
          <div>USDT <b className="block text-sm text-[#fef08a]">{fmtUsdt(inv.usdt)}</b></div>
          <div>KUB <b className="block text-sm text-[#fef08a]">{fmtKub(inv.kub)}</b></div>
          <div>กระดูก <b className="block text-sm text-[#fef08a]">{inv.bones}</b></div>
        </div>
      )}

      <h3 className="mt-4 mb-2 text-sm font-bold text-[#fef08a]">ซื้อด้วย SOI (ได้จากการเล่น)</h3>
      {!GAME_LIVE ? (
        <ComingSoon what="ร้านค้า" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {ids.map((id) => {
            const owned = Number(inv.balances[id] ?? 0n);
            const price = SHOP_PRICES_SOI[id];
            const short = inv.soi < parseEther(String(price));
            return (
              <div key={id} className={`${card} flex items-center justify-between gap-2`}>
                <div>
                  <div className="text-sm font-bold text-[#fff7ed]">
                    {ID_LABELS[id]} {owned > 0 && <span className="text-[10px] text-[#bbf7d0]">มี {owned}</span>}
                  </div>
                  <div className="text-[11px] text-[#fdba74]/80">{ID_NOTES[id]}</div>
                </div>
                <button
                  type="button"
                  className={btnPrimary}
                  disabled={!inv.connected || !!act.busy || short}
                  title={short ? 'SOI ไม่พอ' : undefined}
                  onClick={() => act.run(`buy${id}`, () => buyWithToken(id), () => `ซื้อ ${ID_LABELS[id]} แล้ว!`)}
                >
                  {act.busy === `buy${id}` ? 'กำลังซื้อ…' : `${price} SOI`}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <h3 className="mt-4 mb-2 text-sm font-bold text-[#fef08a]">กระดูก (ตั๋วแรงก์) · 0.5 USDT/ชิ้น</h3>
      {!GAME_LIVE || !USDT_LIVE ? (
        <ComingSoon what="กระดูก" />
      ) : (
        <div className={`${card} flex flex-wrap items-center gap-2`}>
          <input
            type="number"
            min={1}
            max={20}
            value={bones}
            onChange={(e) => setBones(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
            className={`${inputCls} w-20`}
            aria-label="จำนวนกระดูก"
          />
          <button
            type="button"
            className={btnPrimary}
            disabled={!inv.connected || !!act.busy}
            onClick={() => act.run('bones', () => buyBones(bones), () => `ได้กระดูก ${bones} ชิ้น!`)}
          >
            {act.busy === 'bones' ? 'กำลังซื้อ… (อาจมี approve)' : `ซื้อ ${bones} ชิ้น (${(bones * 0.5).toFixed(1)} USDT)`}
          </button>
          <span className="text-[11px] text-[#fdba74]/80">หรือขุดหาฟรี (โอกาส 6%)</span>
        </div>
      )}

      {SWAP_AVAILABLE && USDT_LIVE && (
        <>
          <h3 className="mt-4 mb-2 text-sm font-bold text-[#fef08a]">แลก KUB → USDT (KUBLERX)</h3>
          <div className={`${card} flex flex-wrap items-center gap-2`}>
            <input
              inputMode="decimal"
              value={kubIn}
              onChange={(e) => setKubIn(e.target.value.replace(/[^0-9.]/g, ''))}
              className={`${inputCls} w-24`}
              aria-label="จำนวน KUB"
            />
            <span className="text-xs">KUB ≈ {quote !== null ? fmtUsdt(quote) : '…'} USDT</span>
            <button
              type="button"
              className={btnGhost}
              disabled={!inv.connected || !!act.busy}
              onClick={() =>
                act.run(
                  'swap',
                  () => swapKubToUsdt(parseEther(kubIn || '0')),
                  (r) => `แลกแล้ว ~${fmtUsdt(r.quoted)} USDT`,
                )
              }
            >
              {act.busy === 'swap' ? 'กำลังแลก…' : 'แลก'}
            </button>
            <span className="text-[10px] text-[#fdba74]/70 w-full">slippage 0.5% · ต้องมี KUB เหลือไว้จ่ายค่าแก๊ส</span>
          </div>
        </>
      )}

      <Status error={act.error ?? inv.error} notice={act.notice} hash={act.hash} />
    </Modal>
  );
};

export default ShopModal;
