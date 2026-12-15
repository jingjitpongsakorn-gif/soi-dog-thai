import { parseAbi, type Address } from 'viem';
import { IS_TESTNET } from './chains';
import { BONE_PRICE_USDT, DEPLOYMENT, soiGameAbi, usdtAbi } from './contracts';
import { connectedAddress, publicClient, TxError, writeLegacy } from './tx';

// KUBLERX (mainnet only) — defi-master §1, §6, §7A
export const KKUB = '0x67eBD850304c70d983B2d1b93ea79c7CD6c3F6b5' as const;
export const KUBLERX_ROUTER = '0x6A37687F06780ee8B1b8634b7f7c053cCc58672a' as const;
export const KUBLERX_QUOTER = '0x63661462C66f13eD121f394Dc57726c1c33672de' as const;
const FEE = 500;
export const SWAP_AVAILABLE = !IS_TESTNET; // no KKUB/USDT pool on testnet

const quoterAbi = parseAbi([
  'function quoteExactInputSingle((address tokenIn, address tokenOut, uint256 amountIn, uint24 fee, uint160 sqrtPriceLimitX96) params) returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)',
]);
const routerAbi = parseAbi([
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params) payable returns (uint256 amountOut)',
]);

/**
 * Old-Tether USDT: approve reverts on non-zero → non-zero. Reset to 0 first, then approve the exact amount.
 * Up to 2 txs; skipped when allowance already covers `amount`.
 */
export async function ensureUsdtAllowance(spender: Address, amount: bigint) {
  const owner = connectedAddress();
  const current = await publicClient().readContract({
    address: DEPLOYMENT.usdt,
    abi: usdtAbi,
    functionName: 'allowance',
    args: [owner, spender],
  });
  if (current >= amount) return;
  if (current > 0n) {
    await writeLegacy({ address: DEPLOYMENT.usdt, abi: usdtAbi, functionName: 'approve', args: [spender, 0n] });
  }
  await writeLegacy({ address: DEPLOYMENT.usdt, abi: usdtAbi, functionName: 'approve', args: [spender, amount] });
}

/** Buy n bones for n × 0.5 USDT: approve (reset rule) + buyBones. */
export async function buyBones(n: number) {
  if (n < 1) throw new TxError('จำนวนไม่ถูกต้อง');
  const cost = BONE_PRICE_USDT * BigInt(n);
  const bal = await publicClient().readContract({
    address: DEPLOYMENT.usdt,
    abi: usdtAbi,
    functionName: 'balanceOf',
    args: [connectedAddress()],
  });
  if (bal < cost) throw new TxError('USDT ไม่พอ ลองแลก KUB → USDT ก่อน');
  await ensureUsdtAllowance(DEPLOYMENT.game, cost);
  return writeLegacy({ address: DEPLOYMENT.game, abi: soiGameAbi, functionName: 'buyBones', args: [BigInt(n)] });
}

/** USDT out (6 dec) for `kubWei` via KUBLERX QuoterV2 (static simulation, no gas). */
export async function quoteKubToUsdt(kubWei: bigint): Promise<bigint> {
  if (!SWAP_AVAILABLE) throw new TxError('แลกได้เฉพาะ mainnet');
  const { result } = await publicClient().simulateContract({
    address: KUBLERX_QUOTER,
    abi: quoterAbi,
    functionName: 'quoteExactInputSingle',
    args: [{ tokenIn: KKUB, tokenOut: DEPLOYMENT.usdt, amountIn: kubWei, fee: FEE, sqrtPriceLimitX96: 0n }],
  });
  return result[0];
}

/** Swap native KUB → USDT (router wraps KUB itself; no approve). 0.5 % slippage from a fresh quote. */
export async function swapKubToUsdt(kubWei: bigint) {
  const quoted = await quoteKubToUsdt(kubWei);
  if (quoted === 0n) throw new TxError('ไม่มีสภาพคล่องพอ');
  const me = connectedAddress();
  const params = {
    tokenIn: KKUB,
    tokenOut: DEPLOYMENT.usdt,
    fee: FEE,
    recipient: me,
    deadline: BigInt(Math.floor(Date.now() / 1000) + 600),
    amountIn: kubWei,
    amountOutMinimum: (quoted * 995n) / 1000n,
    sqrtPriceLimitX96: 0n,
  };
  const r = await writeLegacy({
    address: KUBLERX_ROUTER,
    abi: routerAbi,
    functionName: 'exactInputSingle',
    args: [params],
    value: kubWei,
  });
  return { ...r, quoted };
}
