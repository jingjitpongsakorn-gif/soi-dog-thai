import { useCallback, useEffect, useRef, useState } from 'react';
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

/** Superset of useInventoryStub(): {breeds:[0], items:[], connected:false} with no wallet. */
export function useInventory(): Inventory {
  const { address, isConnected, chainId } = useAccount();
  const [state, setState] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const backoff = useRef(0);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (!address || inFlight.current) return;
    if (Date.now() < backoff.current) return;
    inFlight.current = true;
    setLoading(true);
    try {
      const pc = publicClient();
      const contracts = [] as Parameters<typeof pc.multicall>[0]['contracts'][number][];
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
      const next = { ...EMPTY, kub, balances: {} as Record<number, bigint> };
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
      setState(next);
      setError(null);
      backoff.current = 0;
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      if (/403|429|1006/.test(msg)) {
        backoff.current = Date.now() + 60_000;
        setError('เครือข่ายไม่ว่าง จะลองใหม่ใน 1 นาที');
      } else {
        setError('โหลดกระเป๋าไม่สำเร็จ');
      }
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    if (!address) {
      setState(EMPTY);
      return;
    }
    load();
    const t = setInterval(load, 30_000);
    const off = onTxMined(() => load());
    return () => {
      clearInterval(t);
      off();
    };
  }, [address, load]);

  const onChain = isConnected && chainId === ACTIVE_CHAIN.id;
  return {
    ...(address ? state : EMPTY),
    connected: !!address && isConnected,
    address,
    loading,
    live: GAME_LIVE && onChain,
    error,
    refresh: () => {
      backoff.current = 0;
      load();
    },
  };
}

export default useInventory;
