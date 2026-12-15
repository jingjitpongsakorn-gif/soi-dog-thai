# ซอยหมาไทย · Soi Dog Thai: Last Dog Standing — AI Arcade 2026 submission

> Copy each block into the matching form field. **Submissions close 17:40** (editable until then).
> Fields still missing are marked **⚠️ TODO**; the full list is at the end of this file.

Files in this folder:
| File | Form field |
|---|---|
| `cover-16x9.png` (1920×1080) | Cover image |
| `shot-1-title.jpg` | Screenshot 1: dog select, breeds, items and modes |
| `shot-2-battle.jpg` | Screenshot 2: 8-dog Battle with overhead HP bars and shrinking ring |
| `shot-3-shop.jpg` | Screenshot 3: on-chain shop (SOI items, USDT bones, KUB→USDT swap) |

---

## 1 Team
- Picked from your account (solo or up to 3 people)
- LINE / Telegram / phone: ⚠️ fill in yourself (optional)

## 2 Game

**Game name \***
```
ซอยหมาไทย · Soi Dog Thai: Last Dog Standing
```

**One-line pitch \***
```
Thai street dogs battle in a scorching Bangkok soi until one is left. One round fits a bathroom break, and your dogs and gear are really yours on KUB Chain.
```

**About the game \***
```
Soi Dog Thai is a 3D arcade game that runs in the browser on desktop and mobile. You are a street dog trying to survive a blazing Bangkok sunset.

How to play
• Solo: run the soi for points, dodge people and traffic, and reach the shade (blue circles) before the heat knocks you out.
• Battle: 8 dogs in one soi, a shrinking safe ring, and fantasy skills (fire breath, sonic bark, frost howl, mud roll, dash) until only one dog is left.
• Ranked: burn 1 "bone" ticket to enter. Everyone gets the same daily stage and bots (daily seed) and competes on a global leaderboard.

What makes it fun
• A round lasts 2–3 minutes, perfect for "one more run".
• Three live stats, HP, Heat and Fatigue, force constant choices: push, hide in the shade, or nap.
• 5 breeds with different base stats (Speed, Endurance, Power) and perks: the Wind dog dodges 15% of hits, the Bangkaew hits 15% harder, the Golden has a one-hit shield.
• Items (collars, socks, vests, bells) boost stats and unlock skills, with a power cap in Ranked so paying cannot simply buy wins.

Everything you earn is yours: SOI coins come from playing, dogs and items are NFTs you can trade in the in-game market, and bones can be bought with USDT or dug up (drop odds are shown openly). There are no cash prizes.
```

**Genre \***
```
Arcade / Battle Royale (3D, casual-competitive, browser + mobile)
```

**Cover image \*** → `cover-16x9.png`
**Screenshots \*** → `shot-1-title.jpg`, `shot-2-battle.jpg`, `shot-3-shop.jpg`

## 3 Links

**Playable game link \***
```
⚠️ TODO permanent link (Cloudflare Pages). Temporary link for now:
https://affairs-comparable-year-vernon.trycloudflare.com/
```
> The trycloudflare link runs from your PC. If the PC sleeps or shuts down, the link dies, and judging happens after 17:40. Replace it with a permanent link before submitting (see TODO list).
> Demo tip: `?unlockall=1` unlocks every dog and item in Solo/Battle (Ranked still checks real on-chain ownership).

**Source code \***
```
⚠️ TODO public GitHub repo link
```

**Demo video \***
```
⚠️ TODO YouTube (Unlisted) / Google Drive / Loom link, under 3 minutes (script at the end of this file)
```

**KUB Developer Center project link \***
```
⚠️ TODO register at https://developers.kubchain.com/ and paste the project link
```

## 4 On KUB Mainnet

**Contract address \***
```
0xA80bA859558A7e7c7B31ACb37BeaCeB01E6fE71b
```
(SoiGame, the main contract, source verified: https://www.kubscan.com/address/0xA80bA859558A7e7c7B31ACb37BeaCeB01E6fE71b#code)

**A game transaction (tx hash) \***
```
⚠️ TODO a tx from real play on mainnet, e.g. "Claim SOI" after a run or "Buy bone"
```
> Deploy/setGame txs do not count as game transactions. It must be a tx a player sends to SoiGame while playing.

**What's on-chain, and why \***
```
Three contracts on KUB Mainnet (Solidity 0.8.24, evmVersion istanbul, OpenZeppelin 5.0.2, all source-verified on KubScan):

• SoiGame 0xA80bA859558A7e7c7B31ACb37BeaCeB01E6fE71b: the game hub
  - claimRun: finish a run and claim SOI based on score (max 200 per run, 1,000 per day to stop farming)
  - buyBones: buy "bones" (Ranked tickets) with real USDT on KUB, 0.5 USDT each
  - enterRanked / submitRanked: burn 1 bone to enter Ranked, then record the score as an on-chain event, checking the player really owns that dog and the item power is under the cap
  - dig: dig for loot using Durian Entropy verifiable randomness (odds shown in game: item 10%, bone 6%, Fire Dog 1%)
  - list / buyListing / cancel: player-to-player escrow market for dogs and items, priced in SOI
• SoiToken (SOI) 0xbee3c22372ed8438634C3baed346deD528c26693: in-game currency (ERC-20), only SoiGame can mint/burn
• SoiItems 0x191AceE72767b3d8B5C3d62d0aFA077Fb3fEB046: dogs and items as NFTs (ERC-1155) with art and metadata

Why on-chain
• Ownership: dogs and items you earn really belong to you. You can resell them or move wallets, and they survive even if the game shuts down.
• Fairness: dig results come from Durian Entropy and can be audited afterwards, not rolled by the game, and the odds are public.
• A leaderboard that is hard to fake: Ranked scores are on-chain events anyone can recount from KubScan, and tickets are actually burned.
• Only what needs trust goes on-chain (ownership, money, randomness, ranked scores). Frame-by-frame gameplay runs in the browser, so play stays smooth with no tx prompts mid-run.
• KUB Wallet (smart account) friendly: no tx.origin checks, legacy transactions as KUB requires.
```

## 5 Built with AI

**AI tools you used \*** → tick: ✅ Claude Code ✅ Claude ✅ Codex ✅ Other (Antigravity)
> ⚠️ Tick only what you really used. If you used Gemini/ChatGPT/Midjourney for art or anything else, tick those too.

**What AI helped you build \***
```
• Claude Code (Claude Opus): planned the game against the rules and judging criteria, designed the systems (Aesthetic → Dynamic → Mechanic), wrote all 3 smart contracts with 51 tests, deploy/verify scripts and a KUB opcode compatibility check, the wallet layer (wagmi + MetaMask/KUB Wallet + WalletConnect/Reown), shop/market/dig/leaderboard, the KUB→USDT swap via KUBLERX, posting scores to Solana, the stats/skills/Battle mode with 35 tests, UI bug fixes and documentation. It split the work across parallel subagents (contracts / game / web3).
• Codex: mobile layout, the how-to-play screen, per-breed dog models, and the Golden breed.
• Antigravity: mobile touch controls and in-browser testing (QA).
• AI-assisted art for the dog and item NFTs and the cover.

The human set the idea, made the design and economy decisions, playtested, and approved every step before deploying to mainnet.
```
> ⚠️ Check the art line and name the tool you actually used for images.

## 6 Bonus

**Solana feature**
```
Cross-chain global leaderboard: after a Ranked run, the player taps "Post score to Solana" and signs with Phantom. The game records the score as a memo on Solana (SPL Memo program, signed by the player) together with the player's KUB wallet address. The "Solana" tab in the leaderboard reads those scores straight back from the Solana chain. Valuable items live on KUB; the leaderboard is visible from any chain.
```

**Solana proof**
```
⚠️ TODO Solana Explorer tx link (needs a Phantom address to switch the feature on)
```

**USDT in the game**
```
Real USDT on KUB (0x21CdC3706B8C7B1836Df0E533Dd884069521350B) buys "bones", the Ranked entry ticket, at 0.5 USDT each, paid directly into SoiGame (SafeERC20, Tether-style approve reset to 0 first). Players without USDT can swap KUB→USDT inside the shop via KUBLERX (QuoterV2 + SwapRouter, 0.05% fee tier, 0.5% slippage) and buy right away.
```

**USDT transaction on KUB (tx hash)**
```
⚠️ TODO the "Buy bone" (buyBones) tx on mainnet
```

## 7 Confirm and submit
- ✅ Tick "This game was built at AI Arcade 2026 and runs on KUB Mainnet…"
  > ⚠️ The base 3D game (Soi Sunset) existed before the event. What was built today: the on-chain layer, Battle/Ranked modes, skills, breeds, shop, market and Solana. If you have not asked the organizers whether a pre-existing base is allowed, ask before ticking.
- Website: same link as the Playable field

---

## On-chain reference (KUB Mainnet, chain 96)
| | Address | Deploy tx |
|---|---|---|
| SoiGame | `0xA80bA859558A7e7c7B31ACb37BeaCeB01E6fE71b` | `0xcb04f4293f78492bb637c3fef54e26fbe52468af3d9cd8bb472f12b289c11eab` |
| SoiToken (SOI) | `0xbee3c22372ed8438634C3baed346deD528c26693` | `0xdf531db3251b5bfacb76472bc1c1047d5e7cbcb077b6945d5d77dcc2f9a6ca31` |
| SoiItems | `0x191AceE72767b3d8B5C3d62d0aFA077Fb3fEB046` | `0x383c69caeb375be0d1208e2903276c452d8aa8b0c77cff8a840fc9928b5d57bc` |
| USDT (real) | `0x21CdC3706B8C7B1836Df0E533Dd884069521350B` | — |
| Durian Entropy | `0xa32236611eC11980B1F15760eB3432f7e25EFdC8` | — |

- Deployer: `0x0cc60260dDf556d5D433060F8d1E7c2C5FB45e91` · deploy block 37895938
- All 3 contracts are source-verified on KubScan.
- **Known limitation (for judge questions):** score-signature checks are currently off (signer = 0) because there was no time to host the signing server. The signer service (`worker/`) is written and can be switched on with `setSigner`, no redeploy needed. Meanwhile the 1,000 SOI/day cap limits farming.

---

## Demo video script (~2:30)
| Time | On screen | Voice-over |
|---|---|---|
| 0:00–0:15 | Title screen, dog running down a sunset soi | "Soi Dog Thai: street dogs fight until one is left, and a round fits a bathroom break." |
| 0:15–0:35 | Pick a breed, equip the fire collar | "Five breeds with different stats. Items unlock skills, and they're all NFTs you own on KUB." |
| 0:35–1:20 | Battle: fire breath, duck into shade, ring shrinks | "Heat, fatigue and HP: you're always choosing between pushing in or hiding in the shade." |
| 1:20–1:50 | Run ends → Claim SOI → MetaMask/KUB Wallet → open tx on KubScan | "Claiming SOI is a real transaction on KUB Mainnet." |
| 1:50–2:10 | Shop: swap KUB→USDT → buy a bone → enter Ranked | "Ranked tickets cost USDT, and if you only have KUB you can swap right in the game." |
| 2:10–2:25 | Global leaderboard, KUB / Solana tabs | "The leaderboard lives on KUB and can be mirrored to Solana." |
| 2:25–2:30 | Logo | "Built with Claude Code in one day." |

## Stage pitch order (as the event requires)
1. **Hook:** "Thai street dogs fight until one is left, and every item is yours on KUB."
2. **Live demo:** play one Battle round (use `?unlockall=1`)
3. **On-chain:** open SoiGame on KubScan → Events tab → show RunClaimed / BonesBought
4. **Built with AI:** Claude Code planned it → 3 parallel subagents built contracts / game / web3 → 51 + 35 tests
5. **Bonus:** USDT buys bones + in-game KUB→USDT swap; scores mirrored to Solana
6. **Next:** switch on the score signer, weekly tournaments, real-time multiplayer

---

## ⚠️ TODO before 17:40 (most important first)
| # | Task | Who | Time |
|---|---|---|---|
| 1 | **Register on KUB Developer Center** → project link | You | 5 min |
| 2 | **Play once on mainnet:** swap KUB→USDT → buy a bone → finish a run → Claim SOI → send me the tx hashes (= game tx + USDT tx) | You (needs ~2–3 real KUB in MetaMask) | 10 min |
| 3 | **Permanent game link** (Cloudflare Pages) | Me, once you approve | 5 min |
| 4 | **Public GitHub repo** + push | Me, once you approve (already checked: no keys or SDK leak) | 5 min |
| 5 | **Record the video** from the script above → upload to YouTube Unlisted | You | 15 min |
| 6 | Solana proof (needs a Phantom Devnet address) | You + me | 10 min |
| 7 | Fill in the form and submit **by 17:30** in case the site is slow | You | 10 min |

> You can submit early with gaps and keep editing until 17:40.
