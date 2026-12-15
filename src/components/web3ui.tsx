import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatUnits } from 'viem';
import { txUrl } from '../web3/chains';
import { friendlyError } from '../web3/tx';

export const btnBase =
  'px-3 py-1.5 rounded-md border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
export const btnPrimary = `${btnBase} bg-[#fb923c] border-[#fef08a] text-[#1c0f0a] hover:bg-[#fdba74]`;
export const btnGhost = `${btnBase} bg-[#2b150e] border-[#fb923c]/30 text-[#fed7aa] hover:bg-[#3f1e14]`;
export const card = 'rounded-lg border border-[#fb923c]/25 bg-[#1b0d09] p-3';
export const inputCls =
  'w-full rounded-md border border-[#fb923c]/30 bg-[#2b150e] px-2 py-1.5 text-sm text-[#fff7ed] outline-none focus:border-[#fef08a]';

export const fmtSoi = (v: bigint) => Number(formatUnits(v, 18)).toLocaleString(undefined, { maximumFractionDigits: 2 });
export const fmtUsdt = (v: bigint) => Number(formatUnits(v, 6)).toLocaleString(undefined, { maximumFractionDigits: 2 });
export const fmtKub = (v: bigint) => Number(formatUnits(v, 18)).toLocaleString(undefined, { maximumFractionDigits: 4 });

// Portal to <body>: modals are opened from the top-center bar, which uses a CSS transform; a transformed ancestor
// turns `position: fixed` into "fixed to that bar", so the shop rendered off the top of the screen.
export const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }> = ({
  title,
  onClose,
  children,
  wide,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return createPortal(
    <div
      className="fixed inset-0 z-[80] pointer-events-auto flex items-center justify-center bg-black/70 p-2 sm:p-4"
      style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))', paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain rounded-xl border border-[#fb923c]/40 bg-[#160a07] px-4 pb-4 text-[#fed7aa] shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 -mx-4 mb-3 flex items-center justify-between gap-2 border-b border-[#fb923c]/20 bg-[#160a07] px-4 py-3">
          <h2 className="text-base font-extrabold text-[#fef08a]">{title}</h2>
          <button type="button" className={btnGhost} onClick={onClose} aria-label="ปิด">
            ปิด ✕
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
};

export const ComingSoon: React.FC<{ what?: string }> = ({ what }) => (
  <div className={`${card} text-center text-sm text-[#fdba74]`}>
    {what ? `${what} ` : ''}เร็วๆ นี้ — สัญญายังไม่ deploy บนเครือข่ายนี้
  </div>
);

export const TxLink: React.FC<{ hash?: string | null }> = ({ hash }) =>
  hash ? (
    <a href={txUrl(hash)} target="_blank" rel="noreferrer" className="underline text-[#fef08a] text-[11px]">
      ดูธุรกรรมบน KubScan
    </a>
  ) : null;

// Global "waiting for the wallet" counter: some browsers (Opera) do not bring the MetaMask popup to the front,
// so players think nothing happened. While a wallet request is open we show a hint telling them where to click.
let walletWaits = 0;
const waitListeners = new Set<(n: number) => void>();
export async function withWalletWait<T>(fn: () => Promise<T>): Promise<T> {
  walletWaits++;
  waitListeners.forEach((l) => l(walletWaits));
  try {
    return await fn();
  } finally {
    walletWaits--;
    waitListeners.forEach((l) => l(walletWaits));
  }
}

export const WalletWaitHint: React.FC = () => {
  const [n, setN] = useState(walletWaits);
  const [show, setShow] = useState(false);
  useEffect(() => {
    waitListeners.add(setN);
    return () => void waitListeners.delete(setN);
  }, []);
  useEffect(() => {
    if (n <= 0) return setShow(false);
    const t = setTimeout(() => setShow(true), 1200);
    return () => clearTimeout(t);
  }, [n]);
  if (!show) return null;
  return (
    <div
      role="status"
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[70] pointer-events-none max-w-[92vw] rounded-lg border border-[#fef08a] bg-[#1b0d09]/95 px-3 py-2 text-center text-xs text-[#fff7ed] shadow-xl"
    >
      <b className="text-[#fef08a]">รอยืนยันในกระเป๋า…</b> ถ้าหน้าต่างไม่เด้ง ให้กด<b>ไอคอน MetaMask 🦊</b> ที่แถบด้านบนขวาของเบราว์เซอร์
      <br />
      <span className="text-[#fdba74]">Opera: ไอคอนอยู่ในเมนู Extensions (รูปกล่อง) · เปิดหน้าต่าง MetaMask ค้างไว้ได้</span>
    </div>
  );
};

/** Runs one async action with busy / error / last-tx state. */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [hash, setHash] = useState<string | null>(null);
  const run = async <T,>(key: string, fn: () => Promise<T>, ok?: (r: T) => string | void) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const r = await withWalletWait(fn);
      const h = (r as { hash?: string } | null)?.hash;
      if (h) setHash(h);
      const msg = ok?.(r);
      if (msg) setNotice(msg);
      return r;
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };
  return { busy, error, notice, hash, run, setError, setNotice };
}

export const Status: React.FC<{ error?: string | null; notice?: string | null; hash?: string | null }> = ({
  error,
  notice,
  hash,
}) => (
  <div className="min-h-[1.25rem] mt-2 space-y-0.5" aria-live="polite">
    {error && <p className="text-[12px] text-[#fca5a5]">{error}</p>}
    {notice && <p className="text-[12px] text-[#bbf7d0]">{notice}</p>}
    <TxLink hash={hash} />
  </div>
);
