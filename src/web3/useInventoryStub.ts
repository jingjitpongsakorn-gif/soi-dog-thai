// No-wallet inventory. The web3 track swaps App's import to ./useInventory (same shape + extra fields).
export interface InventoryBase {
  breeds: number[];
  items: number[];
  connected: boolean;
}

const NO_WALLET: InventoryBase = { breeds: [0], items: [], connected: false };

export function useInventoryStub(): InventoryBase {
  return NO_WALLET;
}

export default useInventoryStub;
