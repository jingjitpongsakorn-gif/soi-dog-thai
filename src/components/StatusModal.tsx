import React, { useEffect, useState } from 'react';
import type { ScoreboardMap } from '../game/scoreboard';
import type { DifficultyLevel, HudSnapshot } from '../game/types';
import { DIFFICULTY_CONFIGS } from '../game/worldData';
import { ScoreboardTable } from './ScoreboardModal';

interface StatusModalProps {
  hud: HudSnapshot;
  playerName: string;
  difficulty: DifficultyLevel;
  scoreboards: ScoreboardMap;
  lastEntryId: string | null;
  lastRank: number | null;
  onSelectDifficulty: (level: DifficultyLevel) => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

const DIFFICULTY_ORDER: DifficultyLevel[] = ['easy', 'medium', 'hard'];

export const StatusModal: React.FC<StatusModalProps> = ({
  hud,
  playerName,
  difficulty,
  scoreboards,
  lastEntryId,
  lastRank,
  onSelectDifficulty,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  const [boardTab, setBoardTab] = useState<DifficultyLevel>(hud.difficulty);

  useEffect(() => {
    setBoardTab(hud.difficulty);
  }, [hud.difficulty, hud.phase]);

  if (hud.phase !== 'paused' && hud.phase !== 'gameover') {
    return null;
  }

  const isPaused = hud.phase === 'paused';
  const isVictory = hud.phase === 'gameover' && hud.outcome === 'victory';
  const activeCfg = DIFFICULTY_CONFIGS[difficulty];
  const playedCfg = DIFFICULTY_CONFIGS[hud.difficulty];

  const battle = hud.battle;
  const title = isPaused
    ? 'Paused'
    : battle
      ? battle.won
        ? 'หมาตัวสุดท้าย! Last Dog Standing'
        : `ล้มแล้ว · #${battle.placement} of ${battle.total}`
      : isVictory
      ? 'Soi Legend!'
      : hud.outcome === 'defeat_time'
        ? 'Sunset Faded'
        : 'Out of Hearts';

  const subtitle = isPaused
    ? `${playerName} is taking a quick breather by the noodle stall.`
    : battle
      ? `${battle.kills} kills · score = time×10 + kills×150${battle.won ? ' + 1000 win bonus' : ''}${battle.ranked ? ' · Ranked run' : ''}`
      : isVictory
      ? `${playerName} cleared all 5 Thai street dog side quests before nightfall!`
      : hud.outcome === 'defeat_time'
        ? `The golden hour ended before ${playerName} finished every side quest.`
        : `${playerName} ran into too many Tuk-Tuks, brooms, and store guards — try again!`;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 overflow-y-auto"
      style={{ backgroundColor: 'rgba(18, 8, 5, 0.76)' }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-md rounded-xl p-5 sm:p-6 border border-[#fb923c]/50 shadow-[0_20px_50px_rgba(0,0,0,0.68)]"
        style={{ backgroundColor: '#21110c' }}
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#fff7ed] tracking-tight">
            {title}
          </h2>
          <span
            className={`text-xs font-bold uppercase tracking-wider ${
              playedCfg.id === 'hard' ? 'text-[#fca5a5]' : 'text-[#fdba74]'
            }`}
          >
            {playedCfg.label} · {playedCfg.thaiLabel}
          </span>
        </div>
        <p className="mt-1 text-xs sm:text-sm text-[#fed7aa]/90 leading-relaxed">{subtitle}</p>

        {/* Tabular Metrics Strip */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-lg p-2.5 border border-[#fb923c]/25 bg-[#2d1710]">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#fdba74]">
              Score
            </span>
            <span className="font-mono-num text-lg sm:text-xl font-bold text-[#fff7ed]">
              {hud.score}
            </span>
          </div>
          <div className="rounded-lg p-2.5 border border-[#fb923c]/25 bg-[#2d1710]">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#fdba74]">
              {battle ? 'Kills' : 'Quests'}
            </span>
            <span className="font-mono-num text-lg sm:text-xl font-bold text-[#fde047]">
              {battle ? battle.kills : `${hud.questsCompleted}/${hud.totalQuests}`}
            </span>
          </div>
          <div className="rounded-lg p-2.5 border border-[#fb923c]/25 bg-[#2d1710]">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#fdba74]">
              {lastRank ? 'Rank' : 'Time'}
            </span>
            <span className="font-mono-num text-lg sm:text-xl font-bold text-[#ffedd5]">
              {lastRank ? `#${lastRank}` : `${hud.elapsedPlayTime}s`}
            </span>
          </div>
        </div>

        {/* Per-Mode Scoreboard on Game Over */}
        {!isPaused && (
          <div className="mt-4">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#fdba74]">
                Scoreboard · อันดับคะแนน
              </span>
              {lastRank === 1 && (
                <span className="text-[11px] font-bold text-[#fde047]">New #1 Record!</span>
              )}
            </div>
            <ScoreboardTable
              boards={scoreboards}
              activeTab={boardTab}
              onTabChange={setBoardTab}
              highlightEntryId={lastEntryId}
              compact
            />
          </div>
        )}

        {/* Quick Difficulty Switcher for Next Run on Game Over */}
        {!isPaused && (
          <div className="mt-3.5">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#fdba74] mb-1.5">
              Next Run Mode ({activeCfg.label})
            </span>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Next run difficulty">
              {DIFFICULTY_ORDER.map((level) => {
                const cfg = DIFFICULTY_CONFIGS[level];
                const selected = difficulty === level;
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={selected}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectDifficulty(level);
                    }}
                    className={`px-2 py-1.5 rounded-md border text-xs font-bold transition-colors cursor-pointer ${
                      selected
                        ? level === 'hard'
                          ? 'bg-[#dc2626] border-[#fca5a5] text-[#fff7ed]'
                          : 'bg-[#fb923c] border-[#fef08a] text-[#1c0f0a]'
                        : 'bg-[#2d1710] border-[#fb923c]/25 text-[#fed7aa] hover:bg-[#3f1e14]'
                    }`}
                  >
                    {cfg.label} · {cfg.thaiLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          {isPaused ? (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onResume();
              }}
              className="flex-1 px-5 py-2.5 rounded-lg bg-[#fb923c] hover:bg-[#fdba74] text-[#1c0f0a] font-display font-extrabold text-base cursor-pointer whitespace-nowrap"
            >
              Resume
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="flex-1 px-5 py-2.5 rounded-lg bg-[#fb923c] hover:bg-[#fdba74] text-[#1c0f0a] font-display font-extrabold text-base cursor-pointer whitespace-nowrap"
            >
              {isVictory ? 'Play Again' : 'Try Again'}
            </button>
          )}

          {isPaused && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="px-4 py-2.5 rounded-lg border border-[#fb923c]/45 bg-[#321a12] hover:bg-[#462418] text-[#ffedd5] font-semibold text-sm cursor-pointer whitespace-nowrap"
            >
              Restart
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onReturnTitle();
            }}
            className="px-4 py-2.5 rounded-lg border border-[#fb923c]/35 bg-[#2a150f] hover:bg-[#3d1f16] text-[#fed7aa] font-semibold text-sm cursor-pointer whitespace-nowrap"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
};
