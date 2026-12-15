import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Address } from 'viem';
import { useAccount } from 'wagmi';
import { ACTIVE_CHAIN } from './chains';
import {
  ALL_TOKEN_IDS,
  BONE_ID,
  BREED_TOKEN_IDS,
  DEPLOYMENT,
  GAME_LIVE,
  ITEM_IDS,
  USDT_LIVE,
  soiItemsAbi,
  soiTokenAbi,
  usdtAbi,
} from './contracts';
import { onTxMined, publicClient } from './tx';

export interface Inventory {
  /** owned breeds: always includes 0 (ไอ้ด่าง) */
  breeds: number[];
  /** owned item ids 10–14 */
  items: number[];
  connected: boolean;
  bones: number;
  soi: bigint;
  usdt: bigint;
  kub: bigint;
  /** raw ERC-1155 balances by id */
  balances: Record<number, bigint>;
  address?: Address;
  loading: boolean;
  /** contracts deployed on the active chain */
  live: boolean;
  error: string | null;
  refresh: () => void;
}

const EMPTY = { breeds: [0], items: [] as number[], bones: 0, soi: 0n, usdt: 0n, kub: 0n, balances: {} as Record<number, bigint> };
type InvData = typeof EMPTY;

let backoffUntil = 0;

async function fetchInventory(address: Address): Promise<InvData> {
  if (Date.now() < backoffUntil) throw new Error('backoff');
  try {
    const pc = publicClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const contracts: any[] = [];
    if (GAME_LIVE) {
      contracts.push({
        address: DEPLOYMENT.items,
        abi: soiItemsAbi,
        functionName: 'balanceOfBatch',
        args: [ALL_TOKEN_IDS.map(() => address), ALL_TOKEN_IDS.map((i) => BigInt(i))],
      });
      contracts.push({ address: DEPLOYMENT.token, abi: soiTokenAbi, functionName: 'balanceOf', args: [address] });
    }
    if (USDT_LIVE) {
      contracts.push({ address: DEPLOYMENT.usdt, abi: usdtAbi, functionName: 'balanceOf', args: [address] });
    }
    const [res, kub] = await Promise.all([
      contracts.length ? pc.multicall({ contracts, allowFailure: true }) : Promise.resolve([]),
      pc.getBalance({ address }),
    ]);
    const next: InvData = { ...EMPTY, kub, balances: {} };
    let i = 0;
    if (GAME_LIVE) {
      const batch = res[i++];
      const soi = res[i++];
      if (batch?.status === 'success') {
        const arr = batch.result as readonly bigint[];
        ALL_TOKEN_IDS.forEach((id, k) => (next.balances[id] = arr[k] ?? 0n));
      }
      if (soi?.status === 'success') next.soi = soi.result as bigint;
    }
    if (USDT_LIVE) {
      const u = res[i++];
      if (u?.status === 'success') next.usdt = u.result as bigint;
    }
    next.breeds = [0, ...BREED_TOKEN_IDS.filter((id) => (next.balances[id] ?? 0n) > 0n)];
    next.items = ITEM_IDS.filter((id) => (next.balances[id] ?? 0n) > 0n);
    next.bones = Number(next.balances[BONE_ID] ?? 0n);
    return next;
  } catch (e) {
    if (/403|429|1006/.test(String((e as Error)?.message ?? e))) backoffUntil = Date.now() + 60_000;
    throw e;
  }
}

/**
 * Superset of useInventoryStub(): {breeds:[0], items:[], connected:false} with no wallet.
 * One shared react-query fetch for every caller (multicall + KUB balance), refreshed every 30 s and after own txs.
 */
export function useInventory(): Inventory {
  const { address, isConnected, chainId } = useAccount();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['soi-inventory', ACTIVE_CHAIN.id, address],
    queryFn: () => fetchInventory(address!),
    enabled: !!address,
    refetchInterval: 30_000,
    staleTime: 10_000,
    retry: false,
  });

  useEffect(() => onTxMined(() => qc.invalidateQueries({ queryKey: ['soi-inventory'] })), [qc]);

  const onChain = isConnected && chainId === ACTIVE_CHAIN.id;
  const err = q.error
    ? Date.now() < backoffUntil
      ? 'เครือข่ายไม่ว่าง จะลองใหม่ใน 1 นาที'
      : 'โหลดกระเป๋าไม่สำเร็จ'
    : null;
  return {
    ...(address && q.data ? q.data : EMPTY),
    connected: !!address && isConnected,
    address,
    loading: q.isFetching,
    live: GAME_LIVE && onChain,
    error: err,
    refresh: () => {
      backoffUntil = 0;
      void q.refetch();
    },
  };
}

export default useInventory;
