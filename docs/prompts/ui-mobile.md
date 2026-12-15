You are improving the UI and mobile controls of a hackathon game. HARD DEADLINE: finish by 14:30 today (Asia/Bangkok). Ship small, safe changes. Do not refactor.

PROJECT
- Path: C:\Users\jingj\Projects\AI Arcade kub\soi-sunset_-thai-street-dog
- Stack: React 19 + Vite 8 + TypeScript + Tailwind 4 + three.js (3D). Game: "Soi Sunset: Last Dog Standing", a 2-minute arcade battle-royale with Thai street dogs. Modes: Solo, Battle (you + 7 bot dogs, shrinking sun ring), Ranked.
- Read first: README.md (sections 2 "How to play" and 3 "Dogs, stats, skills, items").
- Test link for the current build: https://exam-studio-tower-biodiversity.trycloudflare.com/?unlockall=1 (or run `npm run dev` → http://localhost:3000/?unlockall=1)

FILES YOU MAY EDIT
- src/components/GameHud.tsx: HUD + touch controls (currently a 4-button D-pad at ~line 530, skill buttons ~586, dash/jump/nap/sprint ~604–640)
- src/components/TitleOverlay.tsx: title + mode tabs + breed/item loadout picker
- src/components/StatusModal.tsx, src/index.css, index.html (viewport meta)
- src/game/SoiEngine.ts: ONLY input handling (setVirtualMove ~line 1060, pointer handlers ~1244) and renderer settings (pixel ratio, shadows)
- src/App.tsx: only to pass new props to GameHud

DO NOT TOUCH
- contracts/, test/, scripts/, worker/, src/web3/*, src/components/{Web3Shell,Web3Panel,ShopModal,DigModal,MarketModal,LeaderboardModal,ConnectButton,web3ui}.tsx
- src/game/{logic,combat,battle,stats,types}.ts game rules, and the App props `onGameOver` / `beforeRankedStart`
- Keep existing data-testid attributes. Never edit .env files.
- The wallet toggle "กระเป๋า · ร้านค้า" sits at the TOP-CENTRE of the screen (rendered by Web3Shell). Don't cover it.

TASKS (in priority order; stop when time runs out)
1. Virtual joystick: replace the D-pad with an analog joystick bottom-left (pointer events, multi-touch safe, dead zone ~0.15). Call the existing `onVirtualMove(x, z)` with values in -1..1 and `onVirtualMove(0,0)` on release/cancel.
2. Action buttons bottom-right in a thumb arc: Skill 1, Skill 2 (with cooldown rings and the skill name), Dash, Jump; Sprint as a hold button. Min touch target 56×56 px, works with two thumbs at once. Nap (hold) appears only in Solo.
3. Mobile layout at 390×844 portrait AND 844×390 landscape: no element overlap, respect safe areas (`env(safe-area-inset-*)`), no page scroll/zoom during play (`touch-action: none` on the game area, viewport `width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover`), long-press menu and text selection disabled on controls.
4. Camera on mobile: one-finger drag on the empty right half of the screen rotates the camera (desktop mouse drag already works).
5. Title/loadout screen on phones: scrollable, large tap targets for breeds/items, power meter "x/8" visible, Start button always reachable.
6. "How to play" overlay (first visit + a "?" button): short Thai text with desktop keys (WASD/arrows move, Shift sprint, Q/E skills, C dash, Space jump, F nap) and mobile gestures, plus the heat/shade rule: stand in the blue shade circles to cool down; at 100 heat you get heatstroke.
7. Performance on phones: cap devicePixelRatio at 1.5 on touch devices and turn off shadows there. Target ≥30 fps in Battle with 7 bots.

ACCEPTANCE (all must pass before you report)
- `npm run lint` → no errors
- `node --import tsx --test src/game/*.test.ts` → all pass
- `npm run build` → succeeds
- Manual: Battle playable at 390 px wide with touch only (move, both skills, dash, camera); desktop keyboard still works exactly as before.

UI text in Thai (short English allowed for skill names). Match the existing warm orange sunset style. Do NOT git commit; report the changed files and what you tested.
