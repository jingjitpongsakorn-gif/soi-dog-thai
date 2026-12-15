import React, { useMemo, useState } from 'react';
import { useAccount, useConnect, useDisconnect, useSwitchChain } from 'wagmi';
import { ACTIVE_CHAIN, IS_TESTNET, shortAddr } from '../web3/chains';
import { friendlyError } from '../web3/tx';
import { withWalletWait } from './web3ui';

const btn =
  'px-3 py-1.5 rounded-md border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
const primary = `${btn} bg-[#fb923c] border-[#fef08a] text-[#1c0f0a] hover:bg-[#fdba74]`;
const ghost = `${btn} bg-[#2b150e] border-[#fb923c]/30 text-[#fed7aa] hover:bg-[#3f1e14]`;

const hasInjectedProvider = () => typeof window !== 'undefined' && !!(window as unknown as { ethereum?: unknown }).ethereum;
const isMobile = () => typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
// opens this exact page inside the MetaMask mobile app's built-in browser
const metamaskDeepLink = () =>
  typeof window === 'undefined' ? 'https://metamask.io/download/' : `https://metamask.app.link/dapp/${window.location.host}${window.location.pathname}${window.location.search}`;

export const ConnectButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { address, chainId, isConnected, connector } = useAccount();
  const { connectors, connectAsync, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChainAsync, isPending: switching } = useSwitchChain();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const options = useMemo(() => {
    // EIP-6963 wallets (com.kubwallet, io.metamask, ...) first; drop the generic "injected" if any were discovered.
    const discovered = connectors.filter((c) => c.type === 'injected' && c.id !== 'injected');
    const generic = connectors.find((c) => c.id === 'injected');
    const wc = connectors.find((c) => c.id === 'walletConnect');
    const list = [...discovered];
    // only offer the generic injected connector when a provider really exists (else wagmi throws "Provider not found")
    if (!discovered.length && generic && hasInjectedProvider()) list.push(generic);
    if (wc) list.push(wc);
    list.sort((a, b) => (a.id === 'com.kubwallet' ? -1 : b.id === 'com.kubwallet' ? 1 : 0));
    return list;
  }, [connectors]);

  const label = (id: string, name: string) =>
    id === 'com.kubwallet' ? 'KUB Wallet' : id === 'walletConnect' ? 'KUB Wallet (QR / WalletConnect)' : id === 'injected' ? 'Browser Wallet' : name;

  if (isConnected && address) {
    const wrong = chainId !== ACTIVE_CHAIN.id;
    return (
      <div className="flex items-center gap-1.5" data-testid="connect-button">
        {wrong ? (
          <button
            type="button"
            className={`${btn} bg-[#dc2626] border-[#fca5a5] text-[#fff7ed]`}
            disabled={switching}
            onClick={async () => {
              setErr(null);
              try {
                await withWalletWait(() => switchChainAsync({ chainId: ACTIVE_CHAIN.id }));
              } catch (e) {
                setErr(friendlyError(e));
              }
            }}
          >
            สลับไป {ACTIVE_CHAIN.name}
          </button>
        ) : (
          <span className={`${ghost} cursor-default`} title={`${connector?.name ?? ''} · ${address}`}>
            {IS_TESTNET ? 'Testnet · ' : ''}
            {shortAddr(address)}
          </span>
        )}
        <button type="button" className={ghost} onClick={() => disconnect()} aria-label="ตัดการเชื่อมต่อ">
          {compact ? '⏏' : 'ออก'}
        </button>
        {err && <span className="text-[10px] text-[#fca5a5]">{err}</span>}
      </div>
    );
  }

  return (
    <div className="relative" data-testid="connect-button">
      <button type="button" className={primary} disabled={isPending} onClick={() => setOpen((v) => !v)}>
        {isPending ? 'กำลังเชื่อม…' : 'เชื่อมกระเป๋า'}
      </button>
      {open && (
        <div className="absolute right-0 mt-1.5 z-50 w-64 rounded-lg border border-[#fb923c]/30 bg-[#1b0d09] p-2 shadow-xl">
          {!options.some((c) => c.type === 'injected') && (
            <div className="p-1.5 mb-1 text-[11px] text-[#fdba74]/90 leading-snug">
              <p className="mb-1.5">ไม่พบกระเป๋าในเบราว์เซอร์นี้</p>
              {isMobile() ? (
                <a className={`${primary} block text-center no-underline`} href={metamaskDeepLink()}>
                  เปิดเกมในแอป MetaMask
                </a>
              ) : (
                <a className={`${primary} block text-center no-underline`} href="https://metamask.io/download/" target="_blank" rel="noopener noreferrer">
                  ติดตั้ง MetaMask
                </a>
              )}
              <p className="mt-1.5 text-[10px] text-[#fdba74]/70">หรือเปิดลิงก์นี้ในเบราว์เซอร์ของแอป KUB Wallet</p>
            </div>
          )}
          {options.map((c) => (
            <button
              key={c.uid}
              type="button"
              className={`${ghost} w-full text-left mb-1 flex items-center gap-2`}
              onClick={async () => {
                setErr(null);
                try {
                  await withWalletWait(() => connectAsync({ connector: c, chainId: ACTIVE_CHAIN.id }));
                  setOpen(false);
                } catch (e) {
                  setErr(friendlyError(e));
                }
              }}
            >
              {c.icon && <img src={c.icon} alt="" className="w-4 h-4" />}
              {label(c.id, c.name)}
            </button>
          ))}
          {IS_TESTNET && (
            <p className="text-[10px] text-[#fdba74]/70 px-1">Testnet: ใช้ MetaMask (KUB Wallet รองรับเฉพาะ mainnet)</p>
          )}
          {err && <p className="text-[11px] text-[#fca5a5] px-1 mt-1">{err}</p>}
        </div>
      )}
    </div>
  );
};

export default ConnectButton;
