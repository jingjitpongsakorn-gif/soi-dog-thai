# Soi Sunset: Last Dog Standing 🐕🔥

> A 2-minute arcade brawler about Thai street dogs, with an onchain economy on **KUB Chain** (chain id 96).
> Pick a breed, gear up, survive the heat, and be the last dog standing in the soi.

Built for **AI Arcade 2026** (15 Dec 2026, Bangkok) with Claude Code.

| | |
|---|---|
| Genre | Arcade battle-royale / survival (3D, third-person) |
| Session | 60–120 s per round: one bathroom break, one loop |
| Platforms | Desktop browser + mobile browser (touch controls) |
| Chain | KUB Mainnet (96); Solana (devnet) for the cross-chain leaderboard |
| Play link | *(filled in at deploy)* · demo with everything unlocked: `/?unlockall=1` |

---

## 1. The idea (Aesthetic → Dynamic → Mechanic)

- **Aesthetic:** a hot, chaotic Thai soi at sunset. Every round feels like *almost made it, one more try*. Over time you get attached to the dogs and gear you collect.
- **Dynamic:** you juggle **heat** and **fatigue** while fighting other dogs. You chase shade, time your skills, and a shrinking "sun ring" forces fights. Outside the round you choose gear under a power budget.
- **Mechanic:** 3 base stats, 3 live stats, 5 skills, gear items as NFTs with a power cost, a shrinking ring, and bones as ranked tickets.

## 2. How to play

| Action | Desktop | Mobile |
|---|---|---|
| Move | WASD / arrows | on-screen arrow pad (joystick in progress) |
| Sprint | Shift | sprint button |
| Skill slot 1 | **Q** / left click | Skill 1 button |
| Skill slot 2 | **E** | Skill 2 button |
| Dash (every dog) | **C** or **V** / right click | Dash button |
| Nap (cool down + recover, Solo only) | hold **F** | Nap button |
| Jump | Space | jump button |
| Camera | drag mouse, **J** / **L** | drag |
| Pause · Mute · Restart | **Esc**/**P** · **M** · **R** (R is off in Ranked) | on-screen buttons |
| Start (title screen) | Enter / Space (not Ranked: use the button) | Play button |

### Modes
| Mode | Goal | Wallet needed? |
|---|---|---|
| **Solo** | The original Soi Sunset run: side quests, combos, score. Heat and shade are live. | No |
| **Battle: Last Dog Standing** | You + 7 bot dogs in a shrinking sun ring. Last one alive wins. | No |
| **Ranked** | Battle on the **daily seed** (same bots for everyone), loadout power ≤ 8, costs **1 bone**. Score goes onchain. | Yes |

**Battle score** = `floor(seconds alive × 10) + kills × 150 + (win ? 1000 : 0)`

**Sun ring:** centre (0, 3). The radius steps down every 20 s: 30 → 23 → 17 → 12 → 8 → 5 → 2.5 → 0 (at 140 s). Outside the ring: heat +12/s and −4 HP/s, so every round ends.

## 3. Dogs, stats, skills, items

### Base stats (per breed, modified by items)
| Stat | Affects |
|---|---|
| **SPD** speed | walk/sprint speed, dash cooldown |
| **END** endurance | max HP, slower fatigue |
| **PWR** power | skill strength, shorter skill cooldowns |

Formulas: `walkSpeed = 7.4 × (0.8 + SPD × 0.04)`, `maxHp = 70 + END × 6`, `skillCdMul = 1 − PWR × 0.03`

### Live stats (change during a round)
| Stat | Goes up | Goes down | At the limit |
|---|---|---|---|
| **HP** 0–max | — | hits, skills, burning outside the ring | 0 = out |
| **Heat** 0–100 | sun +2/s, fire hits +35, your own Fire Breath +15, outside the ring +12/s | shade −10/s, nap, Frost Howl −40 | ≥100 = **heat stroke**: stunned 2 s, −15 HP, heat resets to 60 |
| **Fatigue** 0–100 | sprinting, skills | walking, napping | full = slow, no skills |

Shade zones are drawn as blue circles (6 in the map).

### Breeds (15 stat points each)
| id | Breed | SPD | END | PWR | Perk | How to get |
|---|---|---|---|---|---|---|
| 0 | ไอ้ด่าง *Mutt* | 5 | 5 | 5 | balanced | **free**, no wallet |
| 1 | เจ้าลม *Wind* | 8 | 4 | 3 | dash cooldown −20%, dodges 15% of hits | shop, 300 SOI |
| 2 | บางแก้วโล่ *Bangkaew Shield* | 3 | 8 | 4 | hits 15% harder | shop, 300 SOI |
| 3 | หมาไฟ *Fire Dog* | 4 | 3 | 8 | Fire Breath +25% | **rare**: dig or marketplace only |
| 4 | โกลเด้น *Golden Retriever* | 5 | 6 | 4 | shield blocks the first hit | **starter roll**: on first open every player rolls Mutt or Golden (50/50, odds shown); Golden unlocks for Solo/Battle only (not a token, not allowed in Ranked) |

### Skills (Dash is always on; equip 2 more)
| Skill | Effect | Cost |
|---|---|---|
| พุ่งซอย **Soi Dash** | burst forward with brief invulnerability | stamina (built in) |
| เห่าคลื่นเสียง **Sonic Bark** | knock back + 0.8 s stun in a cone | built in, 3.2 s cooldown |
| พ่นไฟ **Fire Breath** | cone damage, target heat +35 | your heat +15 |
| หอนเย็น **Frost Howl** | your heat −40, slows nearby enemies | fatigue +25 |
| คลุกโคลน **Mud Roll** | 3 s fire shield, heat keeps dropping | fatigue +20 |

In Solo, the new skills also scare cats and aunties, startle the guard and honk tuk-tuks, so no loadout blocks a quest.

### Items (ERC-1155 NFTs, tradeable)
| id | Item | Effect | Power |
|---|---|---|---|
| 10 | ถุงเท้าวิ่ง Running socks | SPD +2 | 2 |
| 11 | ปลอกคอไฟ Fire collar | **unlocks Fire Breath**, PWR +1 | 3 |
| 12 | ปลอกคอน้ำแข็ง Ice collar | **unlocks Frost Howl**, heat gain −15% | 3 |
| 13 | เสื้อกั๊กโคลน Mud vest | **unlocks Mud Roll**, END +1 | 3 |
| 14 | กระดิ่งทอง Gold bell | PWR +2, END −1 | 2 |
| 20 | กระดูก **Bone** | ranked ticket, burned on entry | — |

**Fairness (power budget):** you can carry 2 items. In **Ranked**, total item power must be **≤ 8**. The game enforces this, and the contract checks it again (`PowerTooHigh`). Gear helps but cannot buy a win.

## 4. What's onchain, and why

| Asset | Standard | Why onchain |
|---|---|---|
| **$SOI** game token | ERC-20 (`SoiToken`) | Earned by playing, spent in the shop, currency of the marketplace. The player owns it. |
| **Breeds, items, bones** | ERC-1155 (`SoiItems`) | Real ownership: trade, sell or gift them outside the game. |
| **USDT** (`0x21Cd…350B`, 6 decimals) | existing token | Buys bones (ranked tickets): the USDT in-game utility. |
| **Dig results** | Durian Entropy | Provably fair random drops that anyone can recompute from chain data. |
| **Ranked scores** | events | A public, permanent global leaderboard. |

### Economy loop
```
play (free) ──► claim $SOI ──► shop: breeds / items ──► stronger loadout
     ▲                                                     │
     │        dig (Durian Entropy, ~0.016 KUB) ◄───────────┤
     │          └─► bone / item / rare Fire Dog / coins    │
     │                                                     ▼
ranked ◄── burn 1 bone ◄── buy bones with USDT ◄── marketplace (trade items for $SOI)
     │
     └─► RankedScore event ──► global leaderboard (KUB) + optional mirror to Solana
```

### Numbers
| Thing | Value |
|---|---|
| Breed price | 300 SOI (ids 1, 2) · Fire Dog not for sale |
| Item price | 120 SOI each (ids 10–14) |
| Bone price | 0.5 USDT |
| Run reward | `min(score / 10, 200)` SOI per run, **max 1,000 SOI per address per day** |
| Dig fee | Durian Entropy fee (~0.016 KUB at 30 gwei), surplus refunded |

**Dig odds (shown in the UI):**
| Roll (0–999) | Result | Chance |
|---|---|---|
| 0–9 | Fire Dog (breed 3) | 1% |
| 10–69 | Bone | 6% |
| 70–169 | random item 10–14 | 10% |
| 170–999 | 5 SOI | 83% |

No cash prizes are paid out. Rewards are tokens and items only.

## 5. Smart contracts

Hardhat 2 · solc 0.8.24 · `evmVersion: istanbul` (KUB rejects PUSH0/MCOPY/TSTORE) · OpenZeppelin 5.0.2 · legacy (type-0) transactions only.

| Contract | Role | Size |
|---|---|---|
| `contracts/SoiToken.sol` | ERC-20 "Soi Bone Coin" (SOI). Only the game can `mint`, `burnFrom`, `gameTransfer`, so spending needs no `approve` (one wallet trip fewer). | 2.6 KB |
| `contracts/SoiItems.sol` | ERC-1155 breeds/items/bones. Only the game can `mint`, `burn`, `gameTransfer`. Normal `safeTransferFrom` works for trading. | 6.0 KB |
| `contracts/SoiGame.sol` | Shop, USDT bones, signed run rewards, ranked, Durian Entropy dig, escrow marketplace. Inherits `Ownable` + `EntropyConsumerV21`. | 11.0 KB |

(`contracts/SoiArcade.sol` is an earlier prototype with cash pots. It is not deployed.)

### Who calls what, and why they pay gas
| Function | Caller | Why | If nobody calls |
|---|---|---|---|
| `buyWithToken(id)` | player | gets a breed/item (burns SOI) | nothing happens |
| `buyBones(n)` | player | gets ranked tickets (pays USDT via SafeERC20) | nothing happens |
| `claimRun(score, nonce, sig)` | player | mints the SOI reward (capped per run and per day) | reward is not minted |
| `enterRanked()` | player | burns 1 bone, opens one ranked submission | nothing happens |
| `submitRanked(score, breed, power, nonce, sig)` | player | gets on the leaderboard (`RankedScore` event) | no rank |
| `dig()` → `_onRandomness` | player → Durian keeper or player fallback | a random drop | `settle(id)` recovers a failed callback; expiry = no drop |
| `list` / `buyListing` / `cancel` | seller / buyer | trade items for SOI (escrow, no approve) | item stays listed until the seller cancels |

Events: `Bought`, `BonesBought`, `RunClaimed`, `RankedEntered`, `RankedScore`, `DigRequested`, `DigResult`, `Listed`, `Sold`, `Cancelled`, `PriceSet`, `SignerSet`.

### Score signing
The game runs in the browser, so scores can be faked. To make that harder, a small **Cloudflare Worker** (`worker/`) checks that a score is plausible (`score ≤ elapsed × 60 + 2550`, power ≤ 8) and signs:

```
hash = keccak256(abi.encode(chainId, gameAddress, player, score, breed, power, nonce, kind))   // kind 0 = run, 1 = ranked
sig  = personal_sign(hash)
```

The contract verifies the signature with `ecrecover` against `signer`, and each nonce can be used only once. If `signer` is the zero address, verification is skipped (development and demo fallback).

### Trust and limits (CROPS)
- **Owner powers:** set shop prices, set the score signer, withdraw USDT from bone sales. **No** pause, blacklist, upgrade proxy or ability to touch player items.
- **If the Worker goes down:** players can still buy, trade, dig and hold everything. Only reward claims and ranked submissions stop.
- **Public data:** wallet addresses, holdings, scores and trades are visible onchain.
- **Known limit:** scores are client-computed. The signer, caps and daily limits make cheating harder, but this is not proof-grade.
- **Randomness:** Durian Entropy is blockhash commit-reveal (provably fair, not VRF). That is fine for game loot.

## 6. Frontend and web3

- **Wallets:** wagmi v2 + viem. Finds MetaMask and **KUB Wallet** via EIP-6963, and adds WalletConnect (QR / deep link to KUB Wallet) when `VITE_WC_PROJECT_ID` is set.
- **KUB rules applied everywhere:** legacy transactions with `gasPrice` read live, one transaction at a time, wallet rejection (4001) shown as a friendly Thai message, RPC polling every 12 s with batched reads and a fallback RPC.
- **USDT:** the allowance is reset to 0 before a new approve (Tether-style token). A **KUB → USDT swap** button goes through the KUBLERX router (fee tier 0.05%, 0.5% slippage).
- **Dig:** Durian Entropy frontend SDK. The keeper settles in about 6–9 s, with a player-signed seal/reveal fallback (forced to legacy transactions).
- **Marketplace / leaderboard:** read from contract events in chunks, cached in `localStorage` to stay under RPC limits.
- **Solana bonus:** after a ranked run, "ส่งต่อไป Solana" sends a **Memo transaction on Solana devnet** through Phantom (`SOI|<kubAddress>|<score>|<day>`). The global leaderboard merges KUB `RankedScore` events and Solana memos, with a chain badge per row.

## 7. Project structure
```
contracts/            SoiToken, SoiItems, SoiGame (+ mocks/, entropy/ = Durian SDK, gitignored)
test/                 Hardhat tests (51 passing)
scripts/              deploy.cjs, export-abis.cjs, kub-compat-check.cjs
deployments/          <chainId>.json written by deploy (addresses + deploy block)
worker/               Cloudflare Worker: score signer
src/game/             engine + rules: logic.ts, combat.ts, battle.ts, stats.ts, SoiEngine.ts (three.js), models.ts
src/web3/             chains, wagmi config, contracts/ABIs, tx helper, inventory, usdt, runs, dig, market, leaderboard, solana
src/components/       Title/loadout screen, HUD, Shop, Dig, Market, Leaderboard, Web3 panel
docs/                 implementation plan
```

## 8. Run, test, deploy

```bash
npm install --legacy-peer-deps
npm run dev                                   # http://localhost:3000  (add ?unlockall=1 to try every breed/item)
npm run lint && npm run build
node --import tsx --test src/game/*.test.ts   # game logic tests (34)
npx hardhat test                              # contract tests (51)
npx hardhat run scripts/kub-compat-check.cjs  # no PUSH0 / banned opcodes, EIP-170 size
```

**Durian Entropy SDK (proprietary, not in this repo).** Download it before compiling:
```bash
mkdir -p contracts/entropy src/vendor/durian && cd contracts/entropy
for f in EntropyConsumerV21.sol IEntropyConsumer.sol DurianEntropyV21.sol EntropyLib.sol durian-entropy.js; do
  curl -fsSLO "https://entropy.durianfun.xyz/sdk/$f"; done
mv durian-entropy.js ../../src/vendor/durian/
```

**Deploy**
```bash
# .env (gitignored):  DEPLOYER_KEY=0x...   SIGNER_ADDRESS=0x... (optional)
npx hardhat run scripts/deploy.cjs --network kubTestnet   # uses MockUSDT + MockEntropy
npx hardhat run scripts/deploy.cjs --network kubMainnet   # real USDT + Durian Entropy
npx hardhat verify --network kubMainnet <address> <constructor args>
npm run build                                             # contracts.ts reads deployments/<chainId>.json at build time
```

**Worker:** `cd worker && npx wrangler secret put SIGNER_KEY`, set `GAME_ADDRESS` / `CHAIN_ID` in `wrangler.toml`, deploy, then call `SoiGame.setSigner(<worker address>)`.

### Environment variables
| Var | Purpose |
|---|---|
| `VITE_KUB_NETWORK` | `testnet` or `mainnet` (default mainnet) |
| `VITE_WC_PROJECT_ID` | Reown/WalletConnect project id (enables KUB Wallet QR) |
| `VITE_SIGNER_URL` | Worker URL (empty → sends `0x`, only valid while signer = 0) |
| `VITE_SOLANA_MEMO_ADDRESS` | Solana address for leaderboard memos (empty disables Solana) |
| `DEPLOYER_KEY`, `SIGNER_ADDRESS` | Hardhat deploy (`.env`, never committed) |

## 9. KUB Chain settings used
Chain id **96**, RPC `https://rpc.bitkubchain.io` (fallback `https://rpc.kubchain.io`), explorer https://www.kubscan.com · legacy transactions, gas price read from `eth_gasPrice` · `evmVersion: istanbul` · OpenZeppelin 5.0.2 · Multicall3 `0xcA11bde05977b3631167028862bE2a173976CA11` · USDT `0x21CdC3706B8C7B1836Df0E533Dd884069521350B` · Durian Entropy `0xa32236611eC11980B1F15760eB3432f7e25EFdC8` · KUBLERX router `0x6A37687F06780ee8B1b8634b7f7c053cCc58672a`.

## 10. Built with AI
- **Claude Code (Claude Opus 5.5)** planned, designed and built most of the project. It ran three parallel agents (contracts / game systems / web3), and the controller verified every track (tests, lint, build) before committing.
- **Agent skills used:** `superpowers` (brainstorming → design → plan → subagent execution), `ethskills` (onchain architecture: ≤3 contracts, state-transition table, leaderboard computed offchain, CROPS), `guidelines-advisor` (Trail of Bits onchain/offchain split), `game-design-document` (loop design, ethics: odds disclosure, no pay-to-win in ranked).
- **What AI helped build:** game design (A→D→M), Solidity contracts + 51 tests, game systems (stats, heat/fatigue, skills, bots, battle mode) + 34 tests, the web3 layer, the score-signing Worker, and these docs.
- **Base game:** the 3D Soi Sunset prototype (Google AI Studio) predates the event. Everything in the git history after the first commit was built on 15 Dec 2026.

## 11. Status
| Part | Status |
|---|---|
| Contracts + tests + compat check | ✅ done (51 tests) |
| Game: breeds, items, 5 skills, heat/fatigue/HP, Battle vs 7 bots, loadout UI, mobile HUD | ✅ done (34 tests) |
| Web3 UI: wallet, shop, USDT bones, KUB→USDT swap, dig, marketplace, leaderboard, Solana memo | ✅ built, needs a live-chain test |
| Score-signing Worker | ✅ built, not deployed |
| Testnet / mainnet deploy | ⏳ waiting for deployer key |
| Item / breed artwork | ⏳ placeholder (in-game 3D models are procedural) |
| Real-time multiplayer | 🔜 next step (rooms via Cloudflare Durable Objects; the combat system already treats bots and players the same way) |

## 12. What's next
Real-time PvP rooms, seasonal ranked with NFT trophies, more breeds and skills, a SOI/KKUB pool on KUBLERX, and gasless play through an embedded wallet.
