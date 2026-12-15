import { createConfig, fallback, http, type CreateConnectorFn } from 'wagmi';
import { injected, walletConnect } from 'wagmi/connectors';
import { ACTIVE_CHAIN, kubMainnet, kubTestnet } from './chains';

export const WC_PROJECT_ID = (import.meta.env.VITE_WC_PROJECT_ID as string | undefined) || '';

const origin = typeof window !== 'undefined' ? window.location.origin : 'https://localhost';

const connectors: CreateConnectorFn[] = [injected({ shimDisconnect: true })];
if (WC_PROJECT_ID) {
  connectors.push(
    walletConnect({
      projectId: WC_PROJECT_ID,
      showQrModal: true,
      // own storage so another WalletConnect lib on the page cannot swallow replies (kit gotcha 5)
      customStoragePrefix: 'soisunset',
      metadata: {
        name: 'Soi Sunset: Last Dog Standing',
        description: 'AI Arcade game on KUB Chain',
        url: origin,
        icons: [`${origin}/favicon.ico`],
      },
    }),
  );
}

const mainnetTransport = fallback([
  http('https://rpc.bitkubchain.io', { batch: true }),
  http('https://rpc.kubchain.io', { batch: true }),
]);
const testnetTransport = http('https://rpc-testnet.bitkubchain.io', { batch: true });

export const wagmiConfig = createConfig({
  chains: [ACTIVE_CHAIN],
  connectors,
  // multiInjectedProviderDiscovery (EIP-6963) is on by default: KUB Wallet shows up as "com.kubwallet"
  transports: { [kubMainnet.id]: mainnetTransport, [kubTestnet.id]: testnetTransport },
  pollingInterval: 12_000, // public RPC bans fast pollers
});
