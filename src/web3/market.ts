import { parseEther, type Address } from 'viem';
import { DEPLOYMENT, GAME_LIVE, soiGameAbi } from './contracts';
import { getGameLogs } from './logs';
import { TxError, writeLegacy } from './tx';

export interface Listing {
  listingId: bigint;
  seller: Address;
  id: number;
  amount: bigint;
  /** total SOI price (wei) for the whole lot */
  price: bigint;
  active: boolean;
  buyer?: Address;
  txHash: `0x${string}`;
}

/** Listings rebuilt from Listed / Sold / Cancelled logs (newest first). */
export async function getListings(force = false): Promise<Listing[]> {
  const logs = await getGameLogs(force);
  const map = new Map<string, Listing>();
  for (const l of logs) {
    const a = l.args;
    const key = String(a.listingId);
    if (l.eventName === 'Listed') {
      map.set(key, {
        listingId: a.listingId as bigint,
        seller: a.seller as Address,
        id: Number(a.id),
        amount: a.amount as bigint,
        price: a.price as bigint,
        active: true,
        txHash: l.txHash,
      });
    } else if (l.eventName === 'Sold' || l.eventName === 'Cancelled') {
      const x = map.get(key);
      if (x) {
        x.active = false;
        if (l.eventName === 'Sold') x.buyer = a.buyer as Address;
      }
    }
  }
  return [...map.values()].sort((a, b) => (a.listingId > b.listingId ? -1 : 1));
}

function requireLive() {
  if (!GAME_LIVE) throw new TxError('สัญญายังไม่ deploy (เร็วๆ นี้)');
}

/** Escrow `amount` of item `id` for a total of `priceSoi` SOI. No approve needed (game-only transfer). */
export async function listItem(id: number, amount: number, priceSoi: string) {
  requireLive();
  const price = parseEther(priceSoi || '0');
  if (amount < 1 || price <= 0n) throw new TxError('ใส่จำนวนและราคาให้ถูกต้อง');
  return writeLegacy({
    address: DEPLOYMENT.game,
    abi: soiGameAbi,
    functionName: 'list',
    args: [BigInt(id), BigInt(amount), price],
  });
}

export async function buyListing(listingId: bigint) {
  requireLive();
  return writeLegacy({ address: DEPLOYMENT.game, abi: soiGameAbi, functionName: 'buyListing', args: [listingId] });
}

export async function cancelListing(listingId: bigint) {
  requireLive();
  return writeLegacy({ address: DEPLOYMENT.game, abi: soiGameAbi, functionName: 'cancel', args: [listingId] });
}
