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

export const HOW_TO_PLAY_STORAGE_KEY = 'soi_sunset_howto_seen_v1';

export function useFullscreen(): { supported: boolean; isFullscreen: boolean; toggle: () => void } {
  const supported =
    typeof document !== 'undefined' &&
    typeof document.documentElement?.requestFullscreen === 'function';
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  );

  useEffect(() => {
    if (!supported) return;
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [supported]);

  const toggle = () => {
    if (!supported) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  return { supported, isFullscreen, toggle };
}

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      // pointer-events-auto: this modal mounts inside the Title/HUD layers, which are pointer-events-none
      // (so clicks reach the 3D canvas). Without it every click, including ✕, fell through and it never closed.
      className="fixed inset-0 z-[60] pointer-events-auto flex items-center justify-center p-3 pt-10 sm:p-4"
      style={{ backgroundColor: 'rgba(18, 8, 5, 0.8)' }}
      role="dialog"
      aria-modal="true"
      aria-label="วิธีเล่น Soi Sunset"
      data-testid="howto-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[82dvh] overflow-y-auto overscroll-contain rounded-xl p-3.5 sm:p-5 border border-[#fb923c]/55 shadow-[0_20px_50px_rgba(0,0,0,0.72)] text-[#fff7ed]"
        style={{ backgroundColor: '#21110c' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#fb923c]/25">
          <div>
            <h2 className="font-display font-extrabold text-lg sm:text-2xl text-[#fef08a]">
              วิธีเล่น · How to Play
            </h2>
            <p className="text-[11px] sm:text-xs text-[#fdba74]">เอาตัวรอดในซอยร้อนระอุให้ถึงคนสุดท้าย</p>
          </div>
          <button
            type="button"
            aria-label="ปิดหน้าวิธีเล่น"
            onClick={onClose}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-[#fb923c]/40 bg-[#321a12] hover:bg-[#4a2417] text-[#fed7aa] font-bold text-sm sm:text-base cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Heat & Shade rule */}
        <div className="mt-2.5 rounded-lg p-2.5 border border-[#38bdf8]/45 bg-[#0c2333]/80">
          <div className="font-display font-bold text-xs sm:text-sm text-[#7dd3fc]">
            ❄ กฎความร้อนและที่ร่ม (สำคัญ!)
          </div>
          <p className="mt-0.5 text-[11px] sm:text-sm text-[#e0f2fe] leading-snug sm:leading-relaxed">
            ยืนใน <span className="font-bold text-[#38bdf8]">วงกลมสีฟ้า (ที่ร่ม)</span> เพื่อลดความร้อน · ถ้าความร้อนถึง{' '}
            <span className="font-bold text-[#fca5a5]">100</span> จะเป็น <span className="font-bold text-[#fca5a5]">ลมแดด</span> มึน 2 วิ และเสีย HP!
          </p>
        </div>

        {/* Controls grid */}
        <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="rounded-lg p-2.5 border border-[#fb923c]/30 bg-[#2d1710]">
            <div className="font-display font-bold text-[11px] uppercase tracking-wider text-[#fde047] mb-1">
              คีย์บอร์ด (Desktop)
            </div>
            <ul className="space-y-0.5 text-[11px] sm:text-xs text-[#ffedd5] leading-snug">
              <li><span className="font-mono-num font-bold text-[#fdba74]">WASD / ลูกศร</span> · เดิน</li>
              <li><span className="font-mono-num font-bold text-[#fdba74]">Shift</span> · วิ่งเร็ว (Sprint)</li>
              <li><span className="font-mono-num font-bold text-[#fdba74]">Q / E</span> · สกิล 1 / 2</li>
              <li><span className="font-mono-num font-bold text-[#fdba74]">C</span> · พุ่งหลบ (Dash)</li>
              <li><span className="font-mono-num font-bold text-[#fdba74]">Space</span> · กระโดด · <span className="font-mono-num font-bold text-[#fdba74]">F</span> · งีบ (Solo)</li>
              <li><span className="font-mono-num font-bold text-[#fdba74]">ลากเมาส์</span> · หมุนกล้อง</li>
            </ul>
          </div>

          <div className="rounded-lg p-2.5 border border-[#fb923c]/30 bg-[#2d1710]">
            <div className="font-display font-bold text-[11px] uppercase tracking-wider text-[#fde047] mb-1">
              มือถือ (Mobile Touch)
            </div>
            <ul className="space-y-0.5 text-[11px] sm:text-xs text-[#ffedd5] leading-snug">
              <li><span className="font-bold text-[#fdba74]">จอยซ้ายล่าง</span> · เดินทุกทิศทาง</li>
              <li><span className="font-bold text-[#fdba74]">ปุ่มขวาล่าง</span> · สกิล 1 / 2, พุ่ง, โดด</li>
              <li><span className="font-bold text-[#fdba74]">กดค้าง วิ่ง / งีบ</span> · วิ่งเร็ว / งีบ (Solo)</li>
              <li><span className="font-bold text-[#fdba74]">ลากนิ้วฝั่งขวา</span> · หมุนมุมกล้อง</li>
            </ul>
          </div>
        </div>

        <button
          type="button"
          data-testid="howto-close-btn"
          onClick={onClose}
          className="mt-3 w-full min-h-[42px] sm:min-h-[46px] px-5 py-2 rounded-lg bg-[#fb923c] hover:bg-[#fdba74] active:scale-[0.99] text-[#1c0f0a] font-display font-extrabold text-sm sm:text-base cursor-pointer shadow-[0_4px_0_#9a3412]"
        >
          เข้าใจแล้ว · ลุยเลย!
        </button>
      </div>
    </div>
  );
};
