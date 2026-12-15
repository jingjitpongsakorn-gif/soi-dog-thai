import React from 'react';
import { MAX_PLAYER_NAME_LENGTH } from '../game/scoreboard';
import type { DifficultyLevel } from '../game/types';
import { DIFFICULTY_CONFIGS } from '../game/worldData';

interface TitleOverlayProps {
  bestScore: number;
  playerName: string;
  difficulty: DifficultyLevel;
  onChangePlayerName: (name: string) => void;
  onSelectDifficulty: (level: DifficultyLevel) => void;
  onOpenScoreboard: () => void;
  onStart: () => void;
}

const DIFFICULTY_ORDER: DifficultyLevel[] = ['easy', 'medium', 'hard'];

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  bestScore,
  playerName,
  difficulty,
  onChangePlayerName,
  onSelectDifficulty,
  onOpenScoreboard,
  onStart,
}) => {
  const activeConfig = DIFFICULTY_CONFIGS[difficulty];

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-8 md:p-12"
      role="region"
      aria-label="Title screen"
    >
      {/* Left/Upper-Left negative-space composition leaving center-right Somchai & Giant Swing clear */}
      <div className="max-w-lg pointer-events-auto mt-0.5 sm:mt-2">
        {/* Custom Inline SVG Thai Archway & Sunset Dog Emblem Lockup */}
        <svg
          viewBox="0 0 460 148"
          className="w-72 sm:w-[410px] h-auto drop-shadow-[0_6px_18px_rgba(18,7,4,0.78)]"
          role="img"
          aria-label="Soi Sunset: Thai Street Dog"
        >
          <path
            d="M42 34 L58 8 L74 34 M22 34 L424 34"
            fill="none"
            stroke="#fde047"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="58" cy="72" r="28" fill="#fb923c" stroke="#fef08a" strokeWidth="2.5" />
          <path
            d="M42 84 C42 72, 48 62, 56 60 L62 50 L67 58 C72 58, 76 62, 77 67 L83 69 L79 75 C76 78, 72 78, 69 76 L69 86 Z"
            fill="#1c0d09"
          />
          <path
            d="M43 77 C36 72, 37 64, 44 65"
            fill="none"
            stroke="#1c0d09"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <text
            x="100"
            y="76"
            fill="#fff7ed"
            stroke="#1c0d09"
            strokeWidth="6.5"
            paintOrder="stroke fill"
            fontFamily="Outfit, sans-serif"
            fontWeight="800"
            fontSize="44"
            letterSpacing="1.5"
          >
            SOI SUNSET
          </text>
          <text
            x="102"
            y="106"
            fill="#fef08a"
            stroke="#1c0d09"
            strokeWidth="4.5"
            paintOrder="stroke fill"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="700"
            fontSize="16"
            letterSpacing="1.1"
          >
            THAI STREET DOG · หมาซอยยามเย็น
          </text>
          <path
            d="M100 122 L416 122"
            stroke="#fb923c"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <polygon points="424,122 416,117 416,127" fill="#fde047" />
        </svg>

        {/* Compact Setup Card: Dog Name Input + Difficulty Mode Selector */}
        <div
          className="mt-2 max-w-md rounded-lg p-3 border border-[#fb923c]/40 shadow-[0_8px_24px_rgba(0,0,0,0.48)]"
          style={{ backgroundColor: 'rgba(26, 13, 9, 0.86)' }}
        >
          {/* Player / Dog Name Input */}
          <div className="flex items-center gap-2.5 mb-2.5">
            <label
              htmlFor="player-name-input"
              className="text-[11px] font-bold uppercase tracking-wider text-[#fdba74] shrink-0"
            >
              ชื่อน้องหมา
            </label>
            <input
              id="player-name-input"
              data-testid="player-name-input"
              type="text"
              value={playerName}
              maxLength={MAX_PLAYER_NAME_LENGTH}
              placeholder="Somchai / เจ้าตูบ"
              onChange={(e) => onChangePlayerName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                  onStart();
                }
              }}
              className="flex-1 min-w-0 px-3 py-1.5 rounded-md border border-[#fb923c]/40 bg-[#1a0c08] text-sm font-semibold text-[#fff7ed] placeholder:text-[#fdba74]/45 focus:outline-none focus:border-[#fde047]"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Difficulty mode">
            {DIFFICULTY_ORDER.map((level) => {
              const cfg = DIFFICULTY_CONFIGS[level];
              const selected = difficulty === level;
              return (
                <button
                  key={level}
                  type="button"
                  aria-pressed={selected}
                  data-difficulty-btn={level}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectDifficulty(level);
                  }}
                  className={`px-2 py-1.5 rounded-md border text-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a] ${
                    selected
                      ? level === 'hard'
                        ? 'bg-[#dc2626] border-[#fca5a5] text-[#fff7ed] font-bold shadow-[0_2px_10px_rgba(220,38,38,0.45)]'
                        : 'bg-[#fb923c] border-[#fef08a] text-[#1c0f0a] font-bold'
                      : 'bg-[#2c150e] border-[#fb923c]/25 text-[#fed7aa] hover:bg-[#3f1e14] font-semibold'
                  }`}
                >
                  <span className="block font-display text-sm leading-tight">{cfg.label}</span>
                  <span
                    className={`block text-[11px] leading-tight mt-0.5 ${
                      selected
                        ? level === 'hard'
                          ? 'text-[#fee2e2]'
                          : 'text-[#3b180b]'
                        : 'text-[#fdba74]/85'
                    }`}
                  >
                    {cfg.thaiLabel}
                  </span>
                </button>
              );
            })}
          </div>
          <p
            className="mt-2 text-xs font-medium text-[#ffedd5] leading-snug"
            data-testid="difficulty-summary"
          >
            {activeConfig.summary}
          </p>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="px-7 py-3 rounded-lg bg-[#fb923c] hover:bg-[#fdba74] active:scale-95 text-[#1c0f0a] font-display font-extrabold text-lg tracking-wide shadow-[0_5px_0_#9a3412,0_12px_24px_rgba(0,0,0,0.5)] transition-transform duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a]"
          >
            Play Now
          </button>

          <button
            type="button"
            data-testid="open-scoreboard-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenScoreboard();
            }}
            className="px-4 py-3 rounded-lg border border-[#fb923c]/45 text-[#ffedd5] hover:bg-[#422015] font-display font-bold text-sm tracking-wide cursor-pointer whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'rgba(26, 13, 9, 0.86)' }}
          >
            Scoreboard · อันดับ
          </button>

          {bestScore > 0 && (
            <div
              className="rounded-lg px-3 py-1.5 border border-[#fb923c]/35"
              style={{ backgroundColor: 'rgba(26, 13, 9, 0.8)' }}
            >
              <span className="block text-[9px] font-semibold uppercase tracking-wider text-[#fdba74]">
                {activeConfig.label} Best
              </span>
              <span className="font-mono-num text-lg font-bold text-[#fff7ed] leading-none">
                {bestScore}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Single flat, borderless inline control hint in the bottom safe margin */}
      <div className="text-center text-xs sm:text-sm font-semibold text-[#fff7ed] hud-text-stroke tracking-wide">
        WASD Move · Space Jump · Shift Sprint · Q / Click Bark · C / R-Click Dash · E Nap · Drag Look
      </div>
    </div>
  );
};
