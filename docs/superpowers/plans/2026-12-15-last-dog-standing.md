# Soi Sunset: Last Dog Standing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the existing Soi Sunset 3D dog game into "Last Dog Standing": breeds, items, 5 skills, heat/fatigue, an 8-dog battle-royale vs bots, and a KUB Mainnet economy (token, ERC-1155 items, USDT bones, Durian Entropy dig, marketplace, ranked leaderboard mirrored to Solana), shipped by 17:40 on 2026-12-15.

**Architecture:** Three tracks run in parallel and meet at `src/web3/contracts.ts` (addresses + ABIs) and `src/game/stats.ts` (shared IDs). Contracts: `SoiToken` (ERC-20), `SoiItems` (ERC-1155), `SoiGame` (shop, bones, runs, ranked, dig, market). The game stays client-side; a tiny Cloudflare Worker signs plausible scores; the leaderboard is computed offchain from events.

**Tech Stack:** Hardhat 2.30 + toolbox 5, solc 0.8.24 `istanbul`, OZ 5.0.2 (already installed), React 19 + Vite 8 + three 0.187 (existing), wagmi + viem + @tanstack/react-query + @walletconnect/ethereum-provider, @solana/web3.js, Cloudflare Workers (cf CLI).

**Spec:** `../../DESIGN.md` → `C:\Users\jingj\Projects\AI Arcade kub\docs\DESIGN.md` (read it first), kits in `C:\Users\jingj\Projects\AI Arcade kub\docs\kits\`.

## Global Constraints
- KUB Mainnet chain id 96, RPC `https://rpc.bitkubchain.io`; testnet 25925 `https://rpc-testnet.bitkubchain.io`.
- Every write is legacy: `type: "legacy"` (viem) / `type: 0` (ethers) with `gasPrice` read from the chain. Never hard-code gas price.
- solc 0.8.24, optimizer 200, `evmVersion: "istanbul"`; OZ exactly 5.0.2; run `scripts/kub-compat-check.cjs` before any deploy.
- RPC polling ≥ 12 s, batch reads (`http(url,{batch:true})`, Multicall3 `0xcA11bde05977b3631167028862bE2a173976CA11`), back off on 403/429.
- No `tx.origin` checks; use `_mint` not `_safeMint`-style receiver hooks where avoidable (KUB Wallet is a smart account).
- USDT `0x21CdC3706B8C7B1836Df0E533Dd884069521350B`, 6 decimals: SafeERC20 in Solidity; in UI reset allowance to 0 before a new non-zero approve.
- Durian Entropy `0xa32236611eC11980B1F15760eB3432f7e25EFdC8` mainnet only; SDK is proprietary: lives in `contracts/entropy/` and `src/vendor/durian/`, both gitignored; never commit.
- No secrets in git: `DEPLOYER_KEY`, `SIGNER_KEY` only in env / `.env.local`.
- Game must stay playable with no wallet (default breed "ไอ้ด่าง", Solo + Last Dog Standing vs bots).
- Ranked loadout power ≤ 8. Drop odds shown in UI. No cash payouts.

### Shared IDs (all tracks use these exact values)
| Kind | id | key | Notes |
|---|---|---|---|
| breed | 0 | `mutt` ไอ้ด่าง | free, not a token |
| breed | 1 | `wind` เจ้าลม | SPD 8 END 4 PWR 3 |
| breed | 2 | `bangkaew` บางแก้วโล่ | SPD 3 END 8 PWR 4 |
| breed | 3 | `firedog` หมาไฟ | SPD 4 END 3 PWR 8, dig-only rare |
| item | 10 | `socks` ถุงเท้าวิ่ง | power 2 |
| item | 11 | `fire_collar` ปลอกคอไฟ | power 3, unlocks `fire_breath` |
| item | 12 | `ice_collar` ปลอกคอน้ำแข็ง | power 3, unlocks `frost_howl` |
| item | 13 | `mud_vest` เสื้อกั๊กโคลน | power 3, unlocks `mud_roll` |
| item | 14 | `gold_bell` กระดิ่งทอง | power 2 |
| ticket | 20 | `bone` กระดูก | burned by `enterRanked` |

Shop prices (SOI, 18 dec): breed 1 = 300, breed 2 = 300, items 10–14 = 120 each. Bone = 0.5 USDT (500000). Run reward: `min(score/10, 200)` SOI, daily cap 1000 SOI/address.
Dig odds out of 1000: `[0,10)` breed 3, `[10,70)` bone, `[70,170)` random item 10–14 (`rng.pick(1,5)`), else 5 SOI.

## Review Focus
1. Player with no wallet must still reach and finish both modes → test in G4 that `createBattleSimulation` works with breed 0 and empty items.
2. USDT allowance already non-zero (from an earlier session) → W2 approve helper resets to 0 first; contract test uses MockUSDT that reverts on non-zero→non-zero approve.
3. Same signed score replayed twice → C3 test: second `claimRun` with the same nonce reverts.
4. Loadout over power 8 submitted to ranked → C3 test `submitRanked` reverts `PowerTooHigh`; G1 test `isRankedLegal` false.
5. RPC 403 at the venue → W1 `publicClient` uses pollingInterval 12_000 and fallback `https://rpc.kubchain.io`; leaderboard caches logs in localStorage.

---

## Track 0 (do first, 10 min, controller)

### Task 0: Repo hygiene + Entropy SDK
**Files:** Create `.gitignore` additions, `contracts/entropy/*` (downloaded, ignored), `src/vendor/durian/durian-entropy.js` (ignored).
- [ ] `git init`; append to `.gitignore`: `node_modules/ .env* !.env.example artifacts/ cache/ typechain-types/ contracts/entropy/ src/vendor/durian/ dist/ .wrangler/`
- [ ] Download SDK per `docs/kits/durian-entropy.md` §2 into `contracts/entropy/` and copy `durian-entropy.js` to `src/vendor/durian/`.
- [ ] `npx hardhat compile` → succeeds. Commit baseline: `chore: baseline Soi Sunset + gitignore`.

## Track C: Contracts (`contracts/`, tests `test/*.test.cjs`, chai + hardhat-network-helpers, style of `test/SoiArcade.test.cjs`)

### Task C1: SoiToken + SoiItems
**Files:** Create `contracts/SoiToken.sol`, `contracts/SoiItems.sol`, `test/SoiTokenItems.test.cjs`
**Interfaces — Produces:**
- `SoiToken is ERC20("Soi Bone Coin","SOI")`: `setGame(address)` once by deployer; `mint(address to,uint256)` onlyGame; `burnFrom(address from,uint256)` onlyGame; `gameTransfer(address from,address to,uint256)` onlyGame; `getOwner()`.
- `SoiItems is ERC1155(baseURI)`: `setGame(address)` once; `mint(address to,uint256 id,uint256 amount)` onlyGame; `burn(address from,uint256 id,uint256 amount)` onlyGame; `gameTransfer(address from,address to,uint256 id,uint256 amount)` onlyGame (uses `_update`, no receiver hook); normal `safeTransferFrom` stays enabled (tradeable).
- [ ] Tests: `setGame twice reverts "setGame once"`; `non-game mint reverts "only game"`; `game mints/burns token and item`; `player can safeTransferFrom item to another EOA`.
- [ ] Run `npx hardhat test test/SoiTokenItems.test.cjs` → FAIL, implement, → PASS. Commit.

### Task C2: SoiGame shop, bones, runs, ranked
**Files:** Create `contracts/SoiGame.sol`, `contracts/mocks/MockEntropy.sol`, `test/SoiGame.test.cjs`. Reuse `contracts/mocks/MockUSDT.sol`.
**Interfaces — Consumes:** C1. **Produces:**
- `constructor(SoiToken, SoiItems, IERC20 usdt, address entropy, address signer)`; `Ownable` owner = deployer.
- `buyWithToken(uint256 id)` — burns price via `token.burnFrom(msg.sender, price)`, mints 1 id. Prices from Shared IDs; `setPrice(id, price)` onlyOwner.
- `buyBones(uint256 n)` — `usdt.safeTransferFrom(msg.sender, address(this), n*500000)`, mints n × id 20. `withdrawUsdt(to)` onlyOwner.
- `claimRun(uint256 score, uint256 nonce, bytes sig)` — reward `min(score/10,200) ether`, daily cap 1000 ether per `(player, block.timestamp/1 days)`; `usedNonce[player][nonce]`; event `RunClaimed(player, score, reward)`.
- `enterRanked()` — burns 1 bone, sets `rankedTicket[player]=true`, event `RankedEntered(player)`.
- `submitRanked(uint256 score, uint8 breed, uint8 power, uint256 nonce, bytes sig)` — requires ticket, `power <= 8` else `PowerTooHigh`, clears ticket, event `RankedScore(address indexed player, uint256 score, uint8 breed, uint8 power, uint256 day)`.
- Signature: `signer == address(0)` → skip; else `ECDSA.recover(MessageHashUtils.toEthSignedMessageHash(keccak256(abi.encode(block.chainid, address(this), player, score, breed, power, nonce, kind))), sig) == signer` where `kind` 0 = run (breed=power=0), 1 = ranked. `setSigner` onlyOwner.
- [ ] Tests: buy breed burns 300 SOI; buyBones pulls 1 USDT for 2 bones; claimRun pays 200 cap per run and 1000/day cap; replayed nonce reverts; bad signature reverts; enterRanked without bone reverts; submitRanked power 9 reverts `PowerTooHigh`; submitRanked without ticket reverts.
- [ ] FAIL → implement → PASS. Commit.

### Task C3: Dig (Durian Entropy) + Market
**Files:** Modify `contracts/SoiGame.sol` (inherit `EntropyConsumerV21`), `contracts/mocks/MockEntropy.sol`, extend `test/SoiGame.test.cjs`
- `dig() payable returns (uint256 id)` — per kit §3 pattern: `fee = entropy.fee(150_000)`, require `msg.value >= fee`, `_roll(seed,150_000)`, store `digger[id]`, refund surplus via `.call`; event `DigRequested(id, player)`.
- `_onRandomness(id, rng)` — odds from Shared IDs, mint via `items.mint`/`token.mint` (no external `.call`); event `DigResult(id, player, kind, itemId, amount)` (kind 0 breed,1 bone,2 item,3 coin).
- Market (SOI-priced escrow): `list(uint256 id,uint256 amount,uint256 price) returns (uint256 listingId)` uses `items.gameTransfer(seller, address(this), id, amount)`; `buyListing(uint256 listingId)` uses `token.gameTransfer(buyer, seller, price)` then `items.gameTransfer(this, buyer, id, amount)`; `cancel(listingId)` seller only. Events `Listed`, `Sold`, `Cancelled`. `listings(listingId)` view returns `(seller,id,amount,price,active)`.
- MockEntropy: `fee(uint32) returns 0.01 ether`; `requestCallback(seed, consumer, cbGas) payable returns id`; `fulfill(id, rng)` calls `IEntropyConsumer(consumer).onRandomness(id, rng)` with `msg.sender == entropy`. Match the real interface in `contracts/entropy/IEntropyConsumer.sol`.
- [ ] Tests: dig with rng→pick 5 mints breed 3; rng→bone; underpaid fee reverts; list→buy moves item and SOI with no approve; cancel returns item; non-seller cancel reverts.
- [ ] FAIL → implement → PASS. Commit.

### Task C4: Deploy
**Files:** Create `scripts/deploy.cjs`, update `scripts/kub-compat-check.cjs` CONTRACTS = `["SoiToken","SoiItems","SoiGame"]`, write `deployments/<chainId>.json`.
- deploy Token, Items(`https://<site>/meta/{id}.json`), Game(token, items, usdt, entropy, signer); `setGame` on both; legacy tx with `getFeeData().gasPrice`, `type: 0`. Testnet: deploy MockUSDT + MockEntropy and use them.
- [ ] `npx hardhat run scripts/kub-compat-check.cjs` → exit 0 (no PUSH0).
- [ ] `npx hardhat run scripts/deploy.cjs --network kubTestnet` → addresses printed; then `--network kubMainnet` (needs `DEPLOYER_KEY` from user, ~2 KUB). Verify all three on KubScan. Copy addresses into `src/web3/contracts.ts`. Commit.

## Track G: Game (`src/game/`, tests `node --import tsx --test src/game/*.test.ts`)

### Task G1: Stats tables + loadout math
**Files:** Create `src/game/stats.ts`, `src/game/stats.test.ts`
**Produces:** `BREEDS: Record<0|1|2|3, {key,name,spd,end,pwr,perk}>`, `ITEMS: Record<10..14,{key,name,power,mods:{spd?,end?,pwr?},unlocks?:SkillId,heatGainMul?}>`, `type SkillId = 'dash'|'bark'|'fire_breath'|'frost_howl'|'mud_roll'`, `SKILLS` (cost, cooldown from DESIGN §4), `computeLoadout(breed:number, items:number[]): {spd,end,pwr,power,skills:SkillId[],heatGainMul,walkSpeed,maxHp,skillCdMul}` using DESIGN formulas, `isRankedLegal(l) => l.power <= 8`.
- [ ] Tests: mutt + [] → spd 5, power 0, skills ['dash','bark']; firedog + [11] → pwr 9, skills includes fire_breath; [11,12,13] power 9 → not legal; bangkaew heatGainMul 0.8.
- [ ] FAIL → implement → PASS. Commit.

### Task G2: Heat / fatigue / HP in the sim + 3 new skills
**Files:** Modify `src/game/types.ts` (PlayerState: `heat`, `hp`, `maxHp`, `stunTimer`, `skillCooldowns: Record<SkillId,number>`, `mudShieldTimer`; InputState: `skill1JustPressed`, `skill2JustPressed`), `src/game/logic.ts` (`createInitialSimulation(difficulty, loadout?)`, heat/fatigue in `stepSimulation`), `src/game/worldData.ts` (add `SHADE_ZONES: {x,z,r}[]`, 4–6 zones), extend `src/game/logic.test.ts`.
- Heat: +2/s × heatGainMul in sun, −10/s in shade/nap; ≥100 → `stunTimer=2`, lose 15 hp, heat=60. Fatigue = existing stamina (display as `100 - stamina`). Hearts map to `hp` (keep `hearts` = ceil(hp/ (maxHp/maxHearts)) for the existing HUD).
- Skills apply to cats/aunties/guards in Solo and to bot dogs in G3 via one function `applySkillHit(target: Combatant, skill, power)`.
- [ ] Tests: standing in sun 10 s raises heat ~20; heat 100 stuns 2 s; fire_breath raises target heat +35 and own +15; frost_howl lowers own heat 40; mud_roll blocks fire heat for 3 s; cooldowns respect `skillCdMul`.
- [ ] FAIL → implement → PASS. Commit.

### Task G3: Last Dog Standing mode (8 dogs, shrinking sun ring)
**Files:** Create `src/game/battle.ts`, `src/game/battle.test.ts`; modify `src/game/SoiEngine.ts` (render bot dogs reusing the player dog model from `models.ts`, tinted per breed; ring as a ground circle), `types.ts` (`GameMode = 'solo'|'battle'`).
**Produces:** `createBattleSimulation(loadout, seed:number): BattleState`, `stepBattle(state, input, dt): SimEvent[]`, bots: 7, seeded breeds/skills (mulberry32(seed)); bot brain states `seek | attack | cool` (cool when heat > 70 → go to nearest shade); ring radius shrinks every 20 s, outside ring heat +12/s; winner = last alive; score = `alive_time*10 + kills*150 + (win?1000:0)`.
- [ ] Tests: same seed → same bot breeds; with no input player eventually dies or wins within 180 s of sim; ring shrinks at 20 s; kill increments when bot hp ≤ 0 by player skill.
- [ ] FAIL → implement → PASS. Manual: `npm run dev`, play one battle on desktop and phone (Chrome devtools mobile + a real phone). Commit.

### Task G4: UI — breed/loadout select, HUD, mobile skill buttons
**Files:** Modify `src/components/TitleOverlay.tsx` (mode Solo/Battle/Ranked, breed + 2 item slots, power meter "x/8"), `src/components/GameHud.tsx` (HP, Heat, Fatigue bars; skill1/skill2 buttons with cooldown rings, keys Q/E; touch buttons on mobile), `src/App.tsx` (pass loadout/mode; owned breeds/items come from a `useInventory()` hook that returns `{breeds:[0], items:[]}` without wallet).
- [ ] Manual: no wallet → only ไอ้ด่าง selectable; Battle playable on phone width 390 px; skill buttons reachable by thumb. Commit.

## Track W: Web3 frontend (`src/web3/`) + Worker (`worker/`)

### Task W1: Wallet + chain + contracts module
**Files:** Create `src/web3/chains.ts` (kubMainnet/kubTestnet via `defineChain`, from `docs/kits/kub-wallet-connect.md` §4), `src/web3/config.ts` (wagmi `createConfig`: injected discovery + `walletConnect({projectId: import.meta.env.VITE_WC_PROJECT_ID, showQrModal:true})`, `pollingInterval: 12_000`, `http(rpc,{batch:true})` with fallback `rpc.kubchain.io`), `src/web3/contracts.ts` (addresses per chain + ABIs from `artifacts/`), `src/web3/tx.ts` (`writeLegacy(config, params)` = getGasPrice + `type:'legacy'` + one-tx-at-a-time queue, maps 4001 → "ยกเลิกแล้ว"), `src/components/ConnectButton.tsx`; wrap `main.tsx` in `WagmiProvider` + `QueryClientProvider`; `.env.example` with `VITE_WC_PROJECT_ID`, `VITE_KUB_NETWORK`, `VITE_SIGNER_URL`.
- [ ] `npm i wagmi viem @tanstack/react-query @walletconnect/ethereum-provider`; `npm run lint` passes; Manual: MetaMask connects on testnet, wrong chain → switch prompt. Commit.

### Task W2: Inventory, shop, bones (USDT), KUB→USDT swap
**Files:** Create `src/web3/useInventory.ts` (one multicall `balanceOfBatch` for ids [1,2,3,10..14,20] + SOI + USDT balance; refresh after own tx and every 30 s), `src/web3/usdt.ts` (`ensureUsdtAllowance(spender, amount)` reset-to-0 rule; `swapKubToUsdt(kubWei)` via KUBLERX router `0x6A37687F06780ee8B1b8634b7f7c053cCc58672a`, QuoterV2 `0x63661462C66f13eD121f394Dc57726c1c33672de`, fee 500, 0.5 % slippage, per `docs/kits/defi-master.md` §6–7A), `src/components/ShopModal.tsx`.
- [ ] Manual on mainnet with tiny amounts: buy 1 bone (approve + buyBones), swap 0.5 KUB → USDT, buy item with SOI. Commit.

### Task W3: Score signer Worker + claim/ranked flow
**Files:** Create `worker/src/index.ts`, `worker/wrangler.toml`, `src/web3/runs.ts`, modify `src/components/StatusModal.tsx` (game-over: "รับ SOI" and, in ranked, "ส่งคะแนนแรงก์").
- Worker `POST /sign {player, score, breed, power, nonce, kind, elapsed}` → reject if `score > elapsed*60 + 500` or `power > 8`; sign the exact hash from C2 with `SIGNER_KEY` (viem `signMessage({message:{raw:hash}})`); CORS open. Deploy with cf CLI (user's global rule; no Wrangler config exists yet — if `cf` cannot deploy Workers, use `npx wrangler deploy`).
- [ ] Manual: claimRun tx lands; ranked: enterRanked → play → submitRanked; event visible on KubScan. Commit.

### Task W4: Dig UI
**Files:** Create `src/components/DigModal.tsx`, `src/web3/dig.ts` (uses `src/vendor/durian/durian-entropy.js`: `feeAndGas(150000)`, `idFromReceipt`, `settle(id,{signer,onState})`; ethers BrowserProvider from the wagmi connector client), odds table text from Shared IDs.
- [ ] Manual mainnet: one dig resolves in < 45 s and the result appears in inventory. Commit.

### Task W5: Marketplace
**Files:** Create `src/components/MarketModal.tsx`, `src/web3/market.ts` (read `Listed/Sold/Cancelled` logs from deploy block in 5 000-block chunks, cache in localStorage; `list`, `buyListing`, `cancel`).
- [ ] Manual: list an item from wallet A, buy from wallet B (or same wallet for demo). Commit.

### Task W6: Global leaderboard (KUB + Solana)
**Files:** Create `src/web3/leaderboard.ts` (KUB `RankedScore` logs, cached; Solana devnet memo txs from the game's memo address via `getSignaturesForAddress` + `getParsedTransactions`, memo format `SOI|<kubAddress|->|<score>|<day>`), `src/web3/solana.ts` (Phantom `window.phantom.solana.connect()`, build tx with Memo program `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` + 0-lamport transfer to memo address, `signAndSendTransaction`), `src/components/ScoreboardModal.tsx` (tabs: ทั้งหมด / KUB / Solana, chain badge per row).
- [ ] `npm i @solana/web3.js`; Manual: post a memo on devnet, see it in the merged board with a Solana Explorer link. Commit.

## Track S: Ship (controller, from 16:45 latest)
### Task S1: Deploy site + submission
- [ ] `npm run build`; deploy `dist/` to Cloudflare Pages with cf CLI (or Vercel). Add the URL to Reown allowed domains.
- [ ] README: what's onchain + state-transition table (copy DESIGN §5), CROPS notes, how to download the Durian SDK, deploy commands, AI usage log.
- [ ] Capture: cover 16:9, 3 screenshots, < 3 min video, contract addresses, one game tx hash, USDT tx hash, Solana proof; fill the form and the KUB Developer Center project by 17:30.
