import React, { useCallback, useEffect, useState } from 'react';
import { shortAddr, addressUrl } from '../web3/chains';
import { ALL_TOKEN_IDS, GAME_LIVE, ID_LABELS } from '../web3/contracts';
import { buyListing, cancelListing, getListings, listItem, type Listing } from '../web3/market';
import { useInventory } from '../web3/useInventory';
import { ConnectButton } from './ConnectButton';
import { btnGhost, btnPrimary, card, ComingSoon, fmtSoi, inputCls, Modal, Status, useAction } from './web3ui';

export const MarketModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const inv = useInventory();
  const act = useAction();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'buy' | 'sell'>('buy');
  const owned = ALL_TOKEN_IDS.filter((id) => (inv.balances[id] ?? 0n) > 0n);
  const [sellId, setSellId] = useState<number>(0);
  const [sellAmt, setSellAmt] = useState(1);
  const [sellPrice, setSellPrice] = useState('100');

  const load = useCallback(async (force = false) => {
    if (!GAME_LIVE) return;
    setLoading(true);
    try {
      setListings(await getListings(force));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(true);
  }, [load]);

  useEffect(() => {
    if (!owned.includes(sellId) && owned.length) setSellId(owned[0]);
  }, [owned, sellId]);

  const me = inv.address?.toLowerCase();
  const active = listings.filter((l) => l.active);

  return (
    <Modal title="ตลาดซอย (ซื้อขายไอเทมด้วย SOI)" onClose={onClose} wide>
      {!GAME_LIVE ? (
        <ComingSoon what="ตลาด" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-1.5 mb-3" role="tablist">
            {(['buy', 'sell'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className={tab === t ? btnPrimary : btnGhost}
                onClick={() => setTab(t)}
              >
                {t === 'buy' ? `ซื้อ (${active.length})` : 'ลงขาย'}
              </button>
            ))}
          </div>

          {!inv.connected && (
            <div className={`${card} mb-3 flex items-center justify-between gap-2`}>
              <span className="text-sm">เชื่อมกระเป๋าเพื่อซื้อหรือขาย</span>
              <ConnectButton />
            </div>
          )}

          {tab === 'buy' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#fdba74]/80">
                <span>SOI ของคุณ: {fmtSoi(inv.soi)}</span>
                <button type="button" className={btnGhost} onClick={() => load(true)} disabled={loading}>
                  {loading ? 'กำลังโหลด…' : 'รีเฟรช'}
                </button>
              </div>
              {active.length === 0 && <div className={`${card} text-center text-xs`}>ยังไม่มีของวางขาย ลงขายเป็นคนแรกเลย!</div>}
              {active.map((l) => {
                const mine = l.seller.toLowerCase() === me;
                return (
                  <div key={l.listingId.toString()} className={`${card} flex items-center justify-between gap-2`}>
                    <div className="text-xs">
                      <div className="text-sm font-bold text-[#fff7ed]">
                        {ID_LABELS[l.id] ?? `#${l.id}`} × {l.amount.toString()}
                      </div>
                      <a href={addressUrl(l.seller)} target="_blank" rel="noreferrer" className="text-[#fdba74]/80 underline">
                        ผู้ขาย {mine ? 'คุณ' : shortAddr(l.seller)}
                      </a>
                    </div>
                    {mine ? (
                      <button
                        type="button"
                        className={btnGhost}
                        disabled={!!act.busy}
                        onClick={() => act.run(`c${l.listingId}`, () => cancelListing(l.listingId), () => 'ยกเลิกแล้ว ของคืนเข้ากระเป๋า').then(() => load(true))}
                      >
                        {act.busy === `c${l.listingId}` ? '…' : 'ยกเลิก'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={btnPrimary}
                        disabled={!inv.connected || !!act.busy || inv.soi < l.price}
                        title={inv.soi < l.price ? 'SOI ไม่พอ' : undefined}
                        onClick={() => act.run(`b${l.listingId}`, () => buyListing(l.listingId), () => 'ซื้อสำเร็จ!').then(() => load(true))}
                      >
                        {act.busy === `b${l.listingId}` ? 'กำลังซื้อ…' : `${fmtSoi(l.price)} SOI`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={`${card} space-y-2`}>
              {owned.length === 0 ? (
                <p className="text-xs">ยังไม่มีของในกระเป๋า — ซื้อในร้านหรือขุดหาก่อน</p>
              ) : (
                <>
                  <label className="block text-xs">
                    ของที่จะขาย
                    <select className={inputCls} value={sellId} onChange={(e) => setSellId(Number(e.target.value))}>
                      {owned.map((id) => (
                        <option key={id} value={id}>
                          {ID_LABELS[id]} (มี {String(inv.balances[id] ?? 0n)})
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block text-xs">
                      จำนวน
                      <input
                        type="number"
                        min={1}
                        value={sellAmt}
                        className={inputCls}
                        onChange={(e) => setSellAmt(Math.max(1, Number(e.target.value) || 1))}
                      />
                    </label>
                    <label className="block text-xs">
                      ราคารวม (SOI)
                      <input
                        inputMode="decimal"
                        value={sellPrice}
                        className={inputCls}
                        onChange={(e) => setSellPrice(e.target.value.replace(/[^0-9.]/g, ''))}
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    className={`${btnPrimary} w-full`}
                    disabled={!inv.connected || !!act.busy || sellAmt > Number(inv.balances[sellId] ?? 0n)}
                    onClick={() =>
                      act.run('list', () => listItem(sellId, sellAmt, sellPrice), () => 'ลงขายแล้ว! ของถูกฝากไว้ในสัญญาจนกว่าจะขายได้').then(() => load(true))
                    }
                  >
                    {act.busy === 'list' ? 'กำลังลงขาย…' : 'ลงขาย (1 ธุรกรรม ไม่ต้อง approve)'}
                  </button>
                  <p className="text-[10px] text-[#fdba74]/70">ยกเลิกได้ตลอดถ้ายังไม่มีคนซื้อ · ราคาเป็นราคารวมทั้งล็อต</p>
                </>
              )}
            </div>
          )}
        </>
      )}
      <Status error={act.error} notice={act.notice} hash={act.hash} />
    </Modal>
  );
};

export default MarketModal;
