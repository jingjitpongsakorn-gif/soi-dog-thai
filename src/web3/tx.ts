import type { Abi, Address, Hash, TransactionReceipt } from 'viem';
import { BaseError } from 'viem';
import {
  getAccount,
  getPublicClient,
  switchChain,
  waitForTransactionReceipt,
  writeContract,
} from 'wagmi/actions';
import { ACTIVE_CHAIN } from './chains';
import { wagmiConfig } from './config';

export interface WriteParams {
  address: Address;
  abi: Abi;
  functionName: string;
  args?: readonly unknown[];
  value?: bigint;
}

export class TxError extends Error {
  constructor(message: string, readonly cause?: unknown, readonly rejected = false) {
    super(message);
  }
}

export function publicClient() {
  const c = getPublicClient(wagmiConfig, { chainId: ACTIVE_CHAIN.id });
  if (!c) throw new TxError('ไม่พบเครือข่าย KUB');
  return c;
}

function hasCode(e: unknown, code: number): boolean {
  if (e instanceof BaseError) {
    return !!e.walk((x) => (x as { code?: number }).code === code);
  }
  return (e as { code?: number })?.code === code;
}

const CUSTOM_ERRORS: Record<string, string> = {
  PowerTooHigh: 'พลังไอเทมเกิน 8 ลงแรงก์ไม่ได้',
  NotForSale: 'ของชิ้นนี้ยังไม่วางขาย',
  NonceUsed: 'คะแนนนี้ถูกส่งไปแล้ว',
  BadSignature: 'ลายเซ็นคะแนนไม่ถูกต้อง',
  DailyCapReached: 'รับ SOI ครบโควต้าวันนี้แล้ว (1000 SOI)',
  NoBone: 'ไม่มีกระดูก ซื้อหรือขุดก่อน',
  AlreadyHasTicket: 'มีตั๋วแรงก์อยู่แล้ว เล่นแรงก์ได้เลย',
  NoTicket: 'ยังไม่ได้ใช้กระดูกเข้าแรงก์',
  BreedNotOwned: 'ยังไม่มีสายพันธุ์นี้',
  FeeTooLow: 'ค่าธรรมเนียมขุดไม่พอ',
  RefundFailed: 'คืนเงินส่วนเกินไม่สำเร็จ',
  ListingInactive: 'รายการนี้ขายไปแล้วหรือถูกยกเลิก',
  NotSeller: 'ยกเลิกได้เฉพาะผู้ขาย',
  ERC20InsufficientBalance: 'SOI ไม่พอ',
  ERC1155InsufficientBalance: 'ไอเทมไม่พอ',
};

/** Turn any wallet / RPC error into a short Thai message for the player. */
export function friendlyError(e: unknown): string {
  if (e instanceof TxError) return e.message;
  const name = (e as { name?: string })?.name ?? '';
  if (hasCode(e, 4001) || name === 'UserRejectedRequestError' || /user rejected|denied/i.test(String(e))) {
    return 'ยกเลิกแล้ว';
  }
  const text = e instanceof BaseError ? `${e.shortMessage} ${e.details ?? ''}` : String((e as Error)?.message ?? e);
  if (/provider not found|ProviderNotFound|ConnectorNotFound/i.test(text)) return 'ไม่พบกระเป๋าในเบราว์เซอร์นี้ ติดตั้ง MetaMask หรือเปิดลิงก์ในแอป MetaMask / KUB Wallet';
  if (/403|429|1006|rate/i.test(text)) return 'เครือข่ายไม่ว่าง รอสักครู่แล้วลองใหม่';
  if (/insufficient funds/i.test(text)) return 'KUB ไม่พอจ่ายค่าแก๊ส';
  const errName = e instanceof BaseError ? ((e.walk((x) => !!(x as { data?: { errorName?: string } }).data?.errorName) as { data?: { errorName?: string } } | null)?.data?.errorName ?? '') : '';
  const named = CUSTOM_ERRORS[errName] ?? Object.entries(CUSTOM_ERRORS).find(([k]) => text.includes(k))?.[1];
  if (named) return named;
  if (/reverted with the following reason:\s*(.+)/i.test(text)) {
    return `ธุรกรรมถูกปฏิเสธ: ${text.match(/reason:\s*(.+)/i)![1].split('\n')[0]}`;
  }
  if (e instanceof BaseError) return e.shortMessage;
  return text.slice(0, 160);
}

export function isRejected(e: unknown) {
  return friendlyError(e) === 'ยกเลิกแล้ว';
}

export function connectedAddress(): Address {
  const acc = getAccount(wagmiConfig);
  if (!acc.address) throw new TxError('กรุณาเชื่อมกระเป๋าก่อน');
  return acc.address;
}

export async function ensureChain() {
  const acc = getAccount(wagmiConfig);
  if (!acc.address) throw new TxError('กรุณาเชื่อมกระเป๋าก่อน');
  if (acc.chainId !== ACTIVE_CHAIN.id) {
    await switchChain(wagmiConfig, { chainId: ACTIVE_CHAIN.id });
  }
}

// One tx in flight at a time (kub-wallet-connect §5): avoids nonce clashes and surprise prompts.
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}

/**
 * Legacy (type-0) write with gasPrice read from the chain, simulated first so reverts show a reason,
 * then waits for the receipt. Throws TxError with a Thai message.
 */
export function writeLegacy(p: WriteParams): Promise<{ hash: Hash; receipt: TransactionReceipt }> {
  return enqueue(async () => {
    try {
      await ensureChain();
      const account = connectedAddress();
      const pc = publicClient();
      const simulate = pc.simulateContract as unknown as (a: unknown) => Promise<unknown>;
      await simulate({
        account,
        address: p.address,
        abi: p.abi,
        functionName: p.functionName,
        args: p.args,
        value: p.value,
      });
      const gasPrice = await pc.getGasPrice();
      const write = writeContract as unknown as (c: typeof wagmiConfig, a: unknown) => Promise<Hash>;
      const hash = await write(wagmiConfig, {
        address: p.address,
        abi: p.abi,
        functionName: p.functionName,
        args: p.args,
        value: p.value,
        chainId: ACTIVE_CHAIN.id,
        type: 'legacy',
        gasPrice,
      });
      const receipt = await waitForTransactionReceipt(wagmiConfig, {
        hash,
        chainId: ACTIVE_CHAIN.id,
        pollingInterval: 3_000,
      });
      if (receipt.status !== 'success') throw new TxError('ธุรกรรมล้มเหลว (reverted)');
      notifyTxMined();
      return { hash, receipt };
    } catch (e) {
      if (e instanceof TxError) throw e;
      throw new TxError(friendlyError(e), e, isRejected(e));
    }
  });
}

/** Small pub/sub so inventory refreshes after any of our own txs. */
const listeners = new Set<() => void>();
export function onTxMined(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function notifyTxMined() {
  listeners.forEach((fn) => fn());
}
