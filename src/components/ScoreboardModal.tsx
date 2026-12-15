import React, { useState } from 'react';
import type { ScoreboardMap } from '../game/scoreboard';
import type { DifficultyLevel } from '../game/types';
import { DIFFICULTY_CONFIGS } from '../game/worldData';

const DIFFICULTY_ORDER: DifficultyLevel[] = ['easy', 'medium', 'hard'];

interface ScoreboardTableProps {
  boards: ScoreboardMap;
  activeTab: DifficultyLevel;
  onTabChange: (level: DifficultyLevel) => void;
  highlightEntryId?: string | null;
  compact?: boolean;
}

export const ScoreboardTable: React.FC<ScoreboardTableProps> = ({
  boards,
  activeTab,
  onTabChange,
  highlightEntryId,
  compact = false,
}) => {
  const entries = boards[activeTab];

  return (
    <div data-testid="scoreboard-panel">
      {/* Mode Tabs */}
      <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Scoreboard difficulty tabs">
        {DIFFICULTY_ORDER.map((level) => {
          const cfg = DIFFICULTY_CONFIGS[level];
          const selected = activeTab === level;
          return (
            <button
              key={level}
              type="button"
              role="tab"
              aria-selected={selected}
              data-scoreboard-tab={level}
              onClick={(e) => {
                e.currentTarget.blur();
                onTabChange(level);
              }}
              className={`px-2 py-1.5 rounded-md border text-xs font-bold transition-colors cursor-pointer ${
                selected
                  ? level === 'hard'
                    ? 'bg-[#dc2626] border-[#fca5a5] text-[#fff7ed]'
                    : 'bg-[#fb923c] border-[#fef08a] text-[#1c0f0a]'
                  : 'bg-[#2b150e] border-[#fb923c]/25 text-[#fed7aa] hover:bg-[#3f1e14]'
              }`}
            >
              {cfg.label} · {cfg.thaiLabel}
            </button>
          );
        })}
      </div>

      {/* Ranked Table */}
      <div
        className={`mt-2.5 rounded-lg border border-[#fb923c]/25 bg-[#1b0d09] overflow-hidden ${
          compact ? 'text-xs' : 'text-sm'
        }`}
      >
        {entries.length === 0 ? (
          <div className="px-4 py-6 text-center text-[#fdba74]/80 text-xs">
            ยังไม่มีคะแนนในโหมด {DIFFICULTY_CONFIGS[activeTab].label} — ลองเล่นเป็นอันดับ 1 เลย!
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#fb923c]/20 text-[10px] uppercase tracking-wider text-[#fdba74]/85 bg-[#26120c]">
                <th className="py-2 pl-3 pr-1.5 w-10">#</th>
                <th className="py-2 px-1.5">Player</th>
                <th className="py-2 px-1.5 text-right">Quests</th>
                <th className="py-2 px-1.5 text-right">Time</th>
                <th className="py-2 pl-1.5 pr-3 text-right">Score</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, idx) => {
                const isHighlight = highlightEntryId === entry.id;
                const rankColor =
                  idx === 0
                    ? 'text-[#fde047]'
                    : idx === 1
                      ? 'text-[#e2e8f0]'
                      : idx === 2
                        ? 'text-[#fb923c]'
                        : 'text-[#fdba74]/75';
                return (
                  <tr
                    key={entry.id}
                    className={`border-b border-[#fb923c]/10 last:border-b-0 ${
                      isHighlight ? 'bg-[#fb923c]/20 text-[#fff7ed]' : 'text-[#ffedd5]'
                    }`}
                  >
                    <td className={`py-2 pl-3 pr-1.5 font-mono-num font-bold ${rankColor}`}>
                      #{idx + 1}
                    </td>
                    <td className="py-2 px-1.5 font-semibold max-w-[130px] truncate">
                      {entry.playerName}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono-num text-[#fde68a]">
                      {entry.questsCompleted}/{entry.totalQuests}
                    </td>
                    <td className="py-2 px-1.5 text-right font-mono-num text-[#fed7aa]/85">
                      {entry.elapsedPlayTime}s
                    </td>
                    <td className="py-2 pl-1.5 pr-3 text-right font-mono-num font-bold text-[#fff7ed]">
                      {entry.score}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

interface ScoreboardModalProps {
  open: boolean;
  initialTab: DifficultyLevel;
  boards: ScoreboardMap;
  onClose: () => void;
}

export const ScoreboardModal: React.FC<ScoreboardModalProps> = ({
  open,
  initialTab,
  boards,
  onClose,
}) => {
  const [tab, setTab] = useState<DifficultyLevel>(initialTab);

  React.useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(18, 8, 5, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Soi Sunset Scoreboard"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-xl p-5 sm:p-6 border border-[#fb923c]/50 shadow-[0_20px_50px_rgba(0,0,0,0.7)]"
        style={{ backgroundColor: '#21110c' }}
      >
        <div className="flex items-center justify-between gap-3 mb-3.5">
          <div>
            <h2 className="font-display font-extrabold text-2xl text-[#fff7ed] tracking-tight">
              Scoreboard
            </h2>
            <p className="text-xs text-[#fdba74]">อันดับคะแนนหมาซอยแยกตามโหมดความยาก</p>
          </div>
          <button
            type="button"
            data-testid="close-scoreboard-btn"
            aria-label="Close scoreboard"
            onClick={onClose}
            className="w-9 h-9 rounded-lg border border-[#fb923c]/35 bg-[#2d1710] hover:bg-[#462418] text-[#ffedd5] flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        <ScoreboardTable boards={boards} activeTab={tab} onTabChange={setTab} />

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-lg bg-[#fb923c] hover:bg-[#fdba74] text-[#1c0f0a] font-display font-bold text-sm cursor-pointer"
          >
            Back
          </button>
        </div>
      </div>
    </div>
  );
};
