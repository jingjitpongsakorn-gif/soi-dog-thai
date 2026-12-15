// Solana devnet mirror of ranked scores: a Memo tx + 0-lamport transfer to the game's memo address,
// so getSignaturesForAddress(memoAddress) lists every submission. Loaded lazily (dynamic import).

export const SOLANA_MEMO_ADDRESS = (import.meta.env.VITE_SOLANA_MEMO_ADDRESS as string | undefined) || '';
export const SOLANA_ENABLED = !!SOLANA_MEMO_ADDRESS;
export const SOLANA_CLUSTER = 'devnet';
export const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
export const solscanTx = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=${SOLANA_CLUSTER}`;

interface PhantomProvider {
  isPhantom?: boolean;
  publicKey?: { toBase58(): string; toBytes(): Uint8Array } | null;
  connect(): Promise<{ publicKey: { toBase58(): string } }>;
  signTransaction<T>(tx: T): Promise<T>;
}

export function getPhantom(): PhantomProvider | null {
  const w = window as unknown as { phantom?: { solana?: PhantomProvider }; solana?: PhantomProvider };
  const p = w.phantom?.solana ?? w.solana;
  return p?.isPhantom ? p : null;
}

export const dayNumber = (ms = Date.now()) => Math.floor(ms / 86_400_000);

export function buildMemo(kubAddress: string | undefined, score: number, day = dayNumber()) {
  return `SOI|${kubAddress || '-'}|${Math.floor(score)}|${day}`;
}

let connPromise: Promise<import('@solana/web3.js').Connection> | null = null;
export async function devnetConnection() {
  connPromise ??= import('@solana/web3.js').then(({ Connection, clusterApiUrl }) => new Connection(clusterApiUrl(SOLANA_CLUSTER), 'confirmed'));
  return connPromise;
}

/** Post a score memo on Solana devnet via Phantom. Returns the tx signature. */
export async function postScoreToSolana(kubAddress: string | undefined, score: number): Promise<string> {
  if (!SOLANA_ENABLED) throw new Error('ยังไม่ได้ตั้งค่า VITE_SOLANA_MEMO_ADDRESS');
  const phantom = getPhantom();
  if (!phantom) {
    window.open('https://phantom.app/', '_blank', 'noopener');
    throw new Error('ไม่พบ Phantom — ติดตั้งแล้วลองใหม่');
  }
  const { PublicKey, SystemProgram, Transaction, TransactionInstruction } = await import('@solana/web3.js');
  const { publicKey } = await phantom.connect();
  const payer = new PublicKey(publicKey.toBase58());
  const conn = await devnetConnection();
  const bal = await conn.getBalance(payer);
  if (bal < 10_000) throw new Error('SOL devnet ไม่พอ — ขอฟรีที่ faucet.solana.com (เลือก devnet)');

  const memo = buildMemo(kubAddress, score);
  const tx = new Transaction();
  tx.add(
    new TransactionInstruction({
      programId: new PublicKey(MEMO_PROGRAM_ID),
      keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
      data: new TextEncoder().encode(memo),
    }),
    SystemProgram.transfer({ fromPubkey: payer, toPubkey: new PublicKey(SOLANA_MEMO_ADDRESS), lamports: 0 }),
  );
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash();
  tx.recentBlockhash = blockhash;
  tx.feePayer = payer;
  // sign in Phantom, send ourselves to DEVNET (Phantom's signAndSend would use whatever network it is set to)
  const signed = await phantom.signTransaction(tx);
  const sig = await conn.sendRawTransaction(await signed.serialize());
  await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed');
  return sig;
}

export interface SolanaScore {
  signature: string;
  kubAddress: string | null;
  score: number;
  day: number;
  time: number | null;
}

/** Parse "SOI|addr|score|day" (RPC memo field may be prefixed with "[len] "). */
export function parseMemo(raw: string | null | undefined): Omit<SolanaScore, 'signature' | 'time'> | null {
  if (!raw) return null;
  const m = raw.match(/SOI\|([^|]*)\|(\d+)\|(\d+)/);
  if (!m) return null;
  return { kubAddress: m[1] && m[1] !== '-' ? m[1] : null, score: Number(m[2]), day: Number(m[3]) };
}

/** Memo scores sent to the game memo address (newest 200). Uses the `memo` field of getSignaturesForAddress. */
export async function fetchSolanaScores(): Promise<SolanaScore[]> {
  if (!SOLANA_ENABLED) return [];
  const { PublicKey } = await import('@solana/web3.js');
  const conn = await devnetConnection();
  const sigs = await conn.getSignaturesForAddress(new PublicKey(SOLANA_MEMO_ADDRESS), { limit: 200 });
  const out: SolanaScore[] = [];
  for (const s of sigs) {
    const info = s as unknown as { signature: string; memo?: string | null; err?: unknown; blockTime?: number | bigint | null };
    if (info.err) continue;
    const p = parseMemo(info.memo);
    if (p) out.push({ ...p, signature: info.signature, time: info.blockTime != null ? Number(info.blockTime) * 1000 : null });
  }
  return out;
}
