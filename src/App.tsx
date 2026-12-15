import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { ScoreboardModal } from './components/ScoreboardModal';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { StarterRevealModal } from './components/StarterRevealModal';
import { buildHudSnapshot, createInitialSimulation } from './game/logic';
import {
  getBestScoreForDifficulty,
  loadPlayerName,
  loadScoreboards,
  recordScoreToStorage,
  sanitizePlayerName,
  savePlayerName,
  type ScoreboardMap,
} from './game/scoreboard';
import { SoiEngine } from './game/SoiEngine';
import { computeLoadout, isRankedLegal, MAX_ITEM_SLOTS, type BreedId } from './game/stats';
import { loadStarter, rollStarter, saveStarter } from './game/starter';
import type { DifficultyLevel, GameOptions, GameOverPayload, GamePhase, HudSnapshot } from './game/types';
import { useInventory } from './web3/useInventory';

export type UiMode = 'solo' | 'battle' | 'ranked';

export interface AppProps {
  /** Called once when a run ends (web3 track: claim SOI reward / submit ranked score). */
  onGameOver?: (payload: GameOverPayload) => void;
  /** Optional gate before a ranked run starts (web3 track: burn a bone via enterRanked). Return false to cancel. */
  beforeRankedStart?: (opts: GameOptions) => Promise<boolean> | boolean;
}

/** Dev / demo flag: ?unlockall=1 lets unranked modes try every breed and item without a wallet. */
function unlockAllFlag(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('unlockall') === '1';
}

function shouldAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

function getInitialDifficulty(): DifficultyLevel {
  if (typeof window === 'undefined') return 'medium';
  const raw = new URLSearchParams(window.location.search).get('difficulty')?.toLowerCase();
  if (raw === 'easy' || raw === 'medium' || raw === 'hard') return raw;
  return 'medium';
}

export default function App({ onGameOver, beforeRankedStart }: AppProps = {}) {
  const initialPhase: GamePhase = shouldAutostart() ? 'playing' : 'title';
  const initialDifficulty: DifficultyLevel = getInitialDifficulty();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SoiEngine | null>(null);
  const prevPhaseRef = useRef<GamePhase>(initialPhase);
  const playerNameRef = useRef<string>(loadPlayerName());

  const [playerName, setPlayerName] = useState<string>(() => playerNameRef.current);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(initialDifficulty);
  const [scoreboards, setScoreboards] = useState<ScoreboardMap>(() => loadScoreboards());
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [lastEntryId, setLastEntryId] = useState<string | null>(null);
  const [lastRank, setLastRank] = useState<number | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(() =>
    buildHudSnapshot(createInitialSimulation(initialPhase, 0, initialDifficulty), 0),
  );
  const [muted, setMuted] = useState(false);

  // --- Mode + loadout (G4) ---
  const inventory = useInventory();
  const unlockAll = useMemo(() => unlockAllFlag(), []);
  const [uiMode, setUiMode] = useState<UiMode>('solo');
  // First open: roll a free starter (Mutt or Golden) and reveal it once. Golden is only unlocked if rolled.
  const [starter, setStarter] = useState<BreedId | null>(() => loadStarter());
  const [pendingStarter] = useState<BreedId | null>(() => {
    if (loadStarter() !== null) return null;
    try {
      if (new URLSearchParams(window.location.search).get('autostart') === '1') return null;
    } catch {
      // ignore
    }
    return rollStarter();
  });
  const [breed, setBreed] = useState<number>(() => loadStarter() ?? 0);
  const [itemSlots, setItemSlots] = useState<(number | null)[]>(() => Array(MAX_ITEM_SLOTS).fill(null));
  const [startBusy, setStartBusy] = useState(false);

  const ranked = uiMode === 'ranked';
  const ownedBreeds = useMemo(() => {
    const set = new Set<number>([0, ...inventory.breeds]);
    if (!ranked && (starter === 4 || unlockAll)) set.add(4);
    if (unlockAll && !ranked) [1, 2, 3].forEach((b) => set.add(b));
    return [...set].sort((a, b) => a - b);
  }, [inventory.breeds, unlockAll, ranked, starter]);
  const ownedItems = useMemo(() => {
    const set = new Set<number>(inventory.items);
    if (unlockAll && !ranked) [10, 11, 12, 13, 14].forEach((i) => set.add(i));
    return [...set].sort((a, b) => a - b);
  }, [inventory.items, unlockAll, ranked]);

  const effectiveBreed = ownedBreeds.includes(breed) ? breed : 0;
  const effectiveItems = useMemo(
    () => itemSlots.filter((i): i is number => i !== null && ownedItems.includes(i)),
    [itemSlots, ownedItems],
  );
  const loadout = useMemo(() => computeLoadout(effectiveBreed, effectiveItems), [effectiveBreed, effectiveItems]);
  const gameOptions = useMemo<GameOptions>(
    () => ({ mode: uiMode === 'solo' ? 'solo' : 'battle', ranked, loadout }),
    [uiMode, ranked, loadout],
  );
  const rankedBlock: string | null = !ranked
    ? null
    : !inventory.connected
      ? 'เชื่อมกระเป๋าก่อนลงแรงก์ · Connect a wallet to play Ranked'
      : !isRankedLegal(loadout)
        ? `พลังเกิน 8 (${loadout.power}/8) · Loadout power over 8`
        : null;

  const onGameOverRef = useRef(onGameOver);
  useEffect(() => {
    onGameOverRef.current = onGameOver;
  }, [onGameOver]);

  const gameOptionsRef = useRef(gameOptions);
  useEffect(() => {
    gameOptionsRef.current = gameOptions;
    engineRef.current?.setGameOptions(gameOptions);
  }, [gameOptions]);

  useEffect(() => {
    playerNameRef.current = playerName;
  }, [playerName]);

  useEffect(() => {
    const mountEl = mountRef.current;
    if (!mountEl) return;

    const startPhase: GamePhase = shouldAutostart() ? 'playing' : 'title';
    const startDiff: DifficultyLevel = getInitialDifficulty();
    const engine = new SoiEngine(
      mountEl,
      startPhase,
      startDiff,
      (snapshot) => {
        // Record score automatically to the played mode's scoreboard when transitioning into gameover
        if (prevPhaseRef.current === 'playing' && snapshot.phase === 'gameover' && snapshot.mode === 'solo') {
          const result = recordScoreToStorage({
            playerName: sanitizePlayerName(playerNameRef.current),
            difficulty: snapshot.difficulty,
            score: snapshot.score,
            questsCompleted: snapshot.questsCompleted,
            totalQuests: snapshot.totalQuests,
            elapsedPlayTime: snapshot.elapsedPlayTime,
            outcome: snapshot.outcome,
          });
          setScoreboards(result.boards);
          setLastEntryId(result.entry.id);
          setLastRank(result.rank);
        }
        prevPhaseRef.current = snapshot.phase;
        setHud(snapshot);
      },
      (isMuted) => {
        setMuted(isMuted);
      },
      (payload) => {
        console.info('[soi] game over', payload);
        onGameOverRef.current?.(payload);
      },
    );
    engineRef.current = engine;
    engine.setGameOptions(gameOptionsRef.current);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleChangePlayerName = useCallback((raw: string) => {
    setPlayerName(raw);
    if (raw.trim().length > 0) {
      savePlayerName(raw);
    }
  }, []);

  const handleSelectDifficulty = useCallback((level: DifficultyLevel) => {
    setDifficulty(level);
    engineRef.current?.setDifficulty(level);
  }, []);

  const launch = useCallback(() => {
    const safe = savePlayerName(playerNameRef.current);
    setPlayerName(safe);
    playerNameRef.current = safe;
    setScoreboardOpen(false);
    setLastEntryId(null);
    setLastRank(null);
    engineRef.current?.startGame();
  }, []);

  const handleStart = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || startBusy) return;
    const opts = engine.getGameOptions();
    if (opts.ranked) {
      if (rankedBlock) return;
      if (beforeRankedStart) {
        setStartBusy(true);
        try {
          const ok = await beforeRankedStart(opts);
          if (!ok) return;
        } catch (err) {
          console.error('ranked entry failed', err);
          return;
        } finally {
          setStartBusy(false);
        }
      }
    }
    launch();
  }, [beforeRankedStart, launch, rankedBlock, startBusy]);

  const handleSetItem = useCallback((slot: number, id: number | null) => {
    setItemSlots((prev) => {
      const next = [...prev];
      // one copy of each item
      if (id !== null) for (let i = 0; i < next.length; i++) if (next[i] === id) next[i] = null;
      next[slot] = id;
      return next;
    });
  }, []);

  const handleResume = useCallback(() => engineRef.current?.resumeGame(), []);
  const handlePause = useCallback(() => engineRef.current?.pauseGame(), []);
  const handleReturnTitle = useCallback(() => {
    setLastEntryId(null);
    setLastRank(null);
    engineRef.current?.returnToTitle();
  }, []);
  const handleToggleMute = useCallback(() => {
    if (!engineRef.current) return;
    setMuted(engineRef.current.toggleMute());
  }, []);
  const handleSelectQuest = useCallback((idx: number) => engineRef.current?.selectActiveQuest(idx), []);
  const handleVirtualMove = useCallback((x: number, z: number) => engineRef.current?.setVirtualMove(x, z), []);
  const handleJump = useCallback(() => engineRef.current?.triggerJump(), []);
  const handleBark = useCallback(() => engineRef.current?.triggerSkill1(), []);
  const handleSkill2 = useCallback(() => engineRef.current?.triggerSkill2(), []);
  const handleDash = useCallback(() => engineRef.current?.triggerDash(), []);
  const handleSprintChange = useCallback((active: boolean) => engineRef.current?.setVirtualSprint(active), []);
  const handleInteractChange = useCallback((active: boolean) => engineRef.current?.setVirtualInteract(active), []);

  const activeModeBest = getBestScoreForDifficulty(scoreboards, difficulty);
  const displayName = sanitizePlayerName(playerName);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#1c0f0a]">
      {/* Dedicated isolated WebGL canvas container (mounted once, never torn down by HUD updates) */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {pendingStarter !== null && starter === null && (
        <StarterRevealModal
          result={pendingStarter}
          onDone={() => {
            saveStarter(pendingStarter);
            setStarter(pendingStarter);
            setBreed(pendingStarter);
          }}
        />
      )}

      {hud.phase === 'title' && (
        <TitleOverlay
          bestScore={activeModeBest}
          playerName={playerName}
          difficulty={difficulty}
          onChangePlayerName={handleChangePlayerName}
          onSelectDifficulty={handleSelectDifficulty}
          onOpenScoreboard={() => setScoreboardOpen(true)}
          onStart={handleStart}
          mode={uiMode}
          onSelectMode={setUiMode}
          breed={effectiveBreed}
          itemSlots={itemSlots.map((i) => (i !== null && ownedItems.includes(i) ? i : null))}
          ownedBreeds={ownedBreeds}
          ownedItems={ownedItems}
          onSelectBreed={setBreed}
          onSetItem={handleSetItem}
          loadout={loadout}
          connected={inventory.connected}
          startBlockedReason={rankedBlock}
          startBusy={startBusy}
        />
      )}

      {hud.phase !== 'title' && (
        <GameHud
          hud={hud}
          playerName={displayName}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onRestart={handleStart}
          onSelectQuest={handleSelectQuest}
          onVirtualMove={handleVirtualMove}
          onJump={handleJump}
          onBark={handleBark}
          onSkill2={handleSkill2}
          onDash={handleDash}
          onSprintChange={handleSprintChange}
          onInteractChange={handleInteractChange}
        />
      )}

      <StatusModal
        hud={hud}
        playerName={displayName}
        difficulty={difficulty}
        scoreboards={scoreboards}
        lastEntryId={lastEntryId}
        lastRank={lastRank}
        onSelectDifficulty={handleSelectDifficulty}
        onResume={handleResume}
        onRestart={handleStart}
        onReturnTitle={handleReturnTitle}
      />

      <ScoreboardModal
        open={scoreboardOpen}
        initialTab={difficulty}
        boards={scoreboards}
        onClose={() => setScoreboardOpen(false)}
      />
    </main>
  );
}
