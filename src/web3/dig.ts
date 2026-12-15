import { parseEventLogs } from 'viem';
import { getConnectorClient } from 'wagmi/actions';
import { ACTIVE_CHAIN, IS_TESTNET } from './chains';
import { wagmiConfig } from './config';
import { DEPLOYMENT, DIG_CB_GAS, DURIAN_KEEPER, GAME_LIVE, mockEntropyAbi, soiGameAbi } from './contracts';
import { notifyTxMined, publicClient, TxError, writeLegacy } from './tx';

export type DigState =
  | 'paying'
  | 'settling'
  | 'fallback'
  | 'sealing'
  | 'revealing'
  | 'reading'
  | 'done';

export interface DigOutcome {
  id: bigint;
  /** 0 breed, 1 bone, 2 item, 3 coin */
  kind: number;
  itemId: number;
  amount: bigint;
  hash: `0x${string}`;
}

const DIG_KIND_LABEL = ['สายพันธุ์หายาก!', 'กระดูก', 'ไอเทม', 'เหรียญ SOI'];
export const digKindLabel = (k: number) => DIG_KIND_LABEL[k] ?? '?';

// Proprietary SDK lives in the gitignored src/vendor/durian/. Glob so a fresh clone without it still builds.
type DurianModule = typeof import('../vendor/durian/durian-entropy.js');
const durianLoaders = import.meta.glob<DurianModule>('../vendor/durian/durian-entropy.js');
async function loadDurian(): Promise<DurianModule> {
  const loader = Object.values(durianLoaders)[0];
  if (!loader) throw new TxError('ไม่พบ Durian Entropy SDK (src/vendor/durian/durian-entropy.js)');
  return loader();
}

async function ethersReadProvider() {
  const { JsonRpcProvider } = await import('ethers');
  const p = new JsonRpcProvider(ACTIVE_CHAIN.rpcUrls.default.http[0], ACTIVE_CHAIN.id, { staticNetwork: true });
  p.pollingInterval = 12_000;
  return p;
}

/** ethers v6 signer bridged from the connected wagmi connector (for the SDK's user-signed fallback). */
async function ethersSigner() {
  const { BrowserProvider, JsonRpcSigner } = await import('ethers');
  const client = await getConnectorClient(wagmiConfig, { chainId: ACTIVE_CHAIN.id });
  const provider = new BrowserProvider(client.transport, { chainId: ACTIVE_CHAIN.id, name: ACTIVE_CHAIN.name });
  // KUB Mainnet has no EIP-1559: the SDK's seal/reveal fallback txs must go out as legacy (type 0).
  class LegacySigner extends JsonRpcSigner {
    override async sendTransaction(tx: import('ethers').TransactionRequest) {
      const gasPrice = (await (await ethersReadProvider()).getFeeData()).gasPrice ?? undefined;
      return super.sendTransaction({ ...tx, type: 0, gasPrice, maxFeePerGas: undefined, maxPriorityFeePerGas: undefined });
    }
  }
  return new LegacySigner(provider, client.account.address);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function readResult(id: bigint, timeoutMs = 45_000) {
  const pc = publicClient();
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const [kind, done, itemId, amount] = await pc.readContract({
      address: DEPLOYMENT.game,
      abi: soiGameAbi,
      functionName: 'digResults',
      args: [id],
    });
    if (done) return { kind: Number(kind), itemId: Number(itemId), amount: BigInt(amount) };
    await sleep(4_000);
  }
  throw new TxError('ยังไม่ได้ผลขุด ลองเปิดหน้าต่างนี้ใหม่อีกครั้งภายหลัง');
}

/** Testnet MockEntropy: no keeper; reveal(id) ourselves once 2 blocks have passed. */
async function settleOnMock(id: bigint, requestBlock: bigint, onState: (s: DigState) => void) {
  const pc = publicClient();
  onState('settling');
  while ((await pc.getBlockNumber()) <= requestBlock + 1n) await sleep(3_000);
  onState('revealing');
  await writeLegacy({ address: DEPLOYMENT.entropy, abi: mockEntropyAbi, functionName: 'reveal', args: [id] });
}

/**
 * One dig: player signs ONE tx (dig{value: feeAndGas}), then Durian keeper settles (~6–9 s),
 * falling back to player-signed seal+reveal. Outcome is read from SoiGame.digResults(id).
 */
export async function dig(onState: (s: DigState) => void = () => {}): Promise<DigOutcome> {
  if (!GAME_LIVE) throw new TxError('สัญญายังไม่ deploy (เร็วๆ นี้)');
  onState('paying');

  let value: bigint;
  let entropy: InstanceType<DurianModule['DurianEntropy']> | null = null;
  if (IS_TESTNET) {
    const fee = await publicClient().readContract({
      address: DEPLOYMENT.entropy,
      abi: mockEntropyAbi,
      functionName: 'fee',
      args: [DIG_CB_GAS],
    });
    value = BigInt(fee as bigint);
  } else {
    const { DurianEntropy } = await loadDurian();
    entropy = new DurianEntropy({ address: DEPLOYMENT.entropy, workerUrl: DURIAN_KEEPER, provider: await ethersReadProvider() });
    // 2× gas-price headroom; the contract refunds the surplus.
    value = BigInt((await entropy.feeAndGas(DIG_CB_GAS)).value);
  }

  const { hash, receipt } = await writeLegacy({ address: DEPLOYMENT.game, abi: soiGameAbi, functionName: 'dig', value });
  const logs = parseEventLogs({ abi: soiGameAbi, eventName: 'DigRequested', logs: receipt.logs });
  const id = logs[0]?.args.id;
  if (id === undefined) throw new TxError('ไม่พบหมายเลขการขุดใน receipt');

  if (entropy) {
    try {
      const settle = entropy.settle.bind(entropy) as unknown as (
        id: bigint,
        o: { signer: unknown; onState: (s: string) => void },
      ) => Promise<unknown>;
      await settle(id, {
        signer: await ethersSigner(),
        onState: (s: string) => onState(s === 'done' ? 'reading' : (s as DigState)),
      });
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === 'USER_REJECTED') throw new TxError('ยกเลิกแล้ว (การขุดยังรอผลอยู่ ลองใหม่ได้)');
      if (code === 'EXPIRED') throw new TxError('การขุดหมดเวลา (เกิน 256 บล็อก)');
      throw e;
    }
  } else {
    await settleOnMock(id, receipt.blockNumber, onState);
  }

  onState('reading');
  const r = await readResult(id);
  notifyTxMined();
  onState('done');
  return { id, hash, ...r };
}
