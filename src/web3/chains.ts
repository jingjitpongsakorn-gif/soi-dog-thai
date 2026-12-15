import { defineChain } from 'viem';

const MULTICALL3 = '0xcA11bde05977b3631167028862bE2a173976CA11' as const;

export const kubMainnet = defineChain({
  id: 96,
  name: 'KUB Mainnet',
  nativeCurrency: { name: 'KUB', symbol: 'KUB', decimals: 18 },
  rpcUrls: { default: { http: ['https://rpc.bitkubchain.io', 'https://rpc.kubchain.io'] } },
  blockExplorers: { default: { name: 'KubScan', url: 'https://www.kubscan.com' } },
  contracts: { multicall3: { address: MULTICALL3 } },
});

export const kubTestnet = defineChain({
  id: 25925,
  name: 'KUB Testnet',
  nativeCurrency: { name: 'tKUB', symbol: 'tKUB', decimals: 18 },
  rpcUrls: { default: { http: ['https://rpc-testnet.bitkubchain.io'] } },
  blockExplorers: { default: { name: 'KubScan Testnet', url: 'https://testnet.kubscan.com' } },
  contracts: { multicall3: { address: MULTICALL3 } },
  testnet: true,
});

export const IS_TESTNET = import.meta.env.VITE_KUB_NETWORK === 'testnet';
export const ACTIVE_CHAIN = IS_TESTNET ? kubTestnet : kubMainnet;
export const EXPLORER = ACTIVE_CHAIN.blockExplorers.default.url;

export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const addressUrl = (addr: string) => `${EXPLORER}/address/${addr}`;
export const shortAddr = (a?: string | null) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '-');
