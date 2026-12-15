import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { ScoreboardModal } from './components/ScoreboardModal';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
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
import type { DifficultyLevel, GamePhase, HudSnapshot } from './game/types';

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

export default function App() {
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
        if (prevPhaseRef.current === 'playing' && snapshot.phase === 'gameover') {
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
    );
    engineRef.current = engine;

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

  const handleStart = useCallback(() => {
    const safe = savePlayerName(playerNameRef.current);
    setPlayerName(safe);
    playerNameRef.current = safe;
    setScoreboardOpen(false);
    setLastEntryId(null);
    setLastRank(null);
    engineRef.current?.startGame();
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
  const handleBark = useCallback(() => engineRef.current?.triggerBark(), []);
  const handleDash = useCallback(() => engineRef.current?.triggerDash(), []);
  const handleSprintChange = useCallback((active: boolean) => engineRef.current?.setVirtualSprint(active), []);
  const handleInteractChange = useCallback((active: boolean) => engineRef.current?.setVirtualInteract(active), []);

  const activeModeBest = getBestScoreForDifficulty(scoreboards, difficulty);
  const displayName = sanitizePlayerName(playerName);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#1c0f0a]">
      {/* Dedicated isolated WebGL canvas container (mounted once, never torn down by HUD updates) */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {hud.phase === 'title' && (
        <TitleOverlay
          bestScore={activeModeBest}
          playerName={playerName}
          difficulty={difficulty}
          onChangePlayerName={handleChangePlayerName}
          onSelectDifficulty={handleSelectDifficulty}
          onOpenScoreboard={() => setScoreboardOpen(true)}
          onStart={handleStart}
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
