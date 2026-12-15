import React, { useEffect, useState } from 'react';
import { MAX_PLAYER_NAME_LENGTH } from '../game/scoreboard';
import type { DifficultyLevel } from '../game/types';
import { DIFFICULTY_CONFIGS } from '../game/worldData';
import {
  BREED_IDS,
  BREEDS,
  equippedSkills,
  isRankedLegal,
  ITEM_IDS,
  ITEMS,
  MAX_RANKED_POWER,
  SKILLS,
  type BreedId,
  type ItemId,
  type Loadout,
} from '../game/stats';
import { HOW_TO_PLAY_STORAGE_KEY, HowToPlayModal } from './StatusModal';

type UiMode = 'solo' | 'battle' | 'ranked';

const MODE_INFO: Record<UiMode, { label: string; th: string; summary: string }> = {
  solo: { label: 'Solo', th: 'วิ่งทำคะแนน', summary: 'เควสต์ในซอย หนีตุ๊กตุ๊ก หาที่ร่มก่อนลมแดด · Endless soi run' },
  battle: { label: 'Battle', th: 'หมาตัวสุดท้าย', summary: '8 ตัว วงแดดหดทุก 20 วิ ตัวสุดท้ายชนะ · Last Dog Standing vs 7 bots' },
  ranked: { label: 'Ranked', th: 'แรงก์รายวัน', summary: 'ใช้กระดูก 1 ชิ้น · seed เดียวกันทั้งโลก · พลังรวม ≤ 8' },
};

interface TitleOverlayProps {
  bestScore: number;
  playerName: string;
  difficulty: DifficultyLevel;
  onChangePlayerName: (name: string) => void;
  onSelectDifficulty: (level: DifficultyLevel) => void;
  onOpenScoreboard: () => void;
  onStart: () => void;
  mode: UiMode;
  onSelectMode: (m: UiMode) => void;
  breed: number;
  itemSlots: (number | null)[];
  ownedBreeds: number[];
  ownedItems: number[];
  onSelectBreed: (b: number) => void;
  onSetItem: (slot: number, id: number | null) => void;
  loadout: Loadout;
  connected: boolean;
  startBlockedReason: string | null;
  startBusy: boolean;
}

const StatPip: React.FC<{ label: string; value: number; color: string }> = ({ label, value, color }) => (
  <div className="flex items-center gap-1.5">
    <span className="w-8 text-[10px] font-bold text-[#fdba74]">{label}</span>
    <div className="flex-1 h-1.5 rounded-sm bg-[#3a1f16] overflow-hidden">
      <div className="h-full" style={{ width: `${Math.min(100, (value / 10) * 100)}%`, backgroundColor: color }} />
    </div>
    <span className="w-4 text-right font-mono-num text-[11px] font-bold text-[#fff7ed]">{value}</span>
  </div>
);

const DIFFICULTY_ORDER: DifficultyLevel[] = ['easy', 'medium', 'hard'];

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  bestScore,
  playerName,
  difficulty,
  onChangePlayerName,
  onSelectDifficulty,
  onOpenScoreboard,
  onStart,
  mode,
  onSelectMode,
  breed,
  itemSlots,
  ownedBreeds,
  ownedItems,
  onSelectBreed,
  onSetItem,
  loadout,
  connected,
  startBlockedReason,
  startBusy,
}) => {
  const activeConfig = DIFFICULTY_CONFIGS[difficulty];
  const legal = isRankedLegal(loadout);
  const slots = equippedSkills(loadout);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    try {
      const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';
      if (autostart) return;
      if (!window.localStorage.getItem(HOW_TO_PLAY_STORAGE_KEY)) {
        setHelpOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleCloseHelp = () => {
    setHelpOpen(false);
    try {
      window.localStorage.setItem(HOW_TO_PLAY_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between pt-[calc(env(safe-area-inset-top,0px)+2.75rem)] pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] px-3 sm:p-8 md:p-12"
      role="region"
      aria-label="Title screen"
    >
      {/* Left/Upper-Left negative-space composition leaving center-right Somchai & Giant Swing clear */}
      <div className="max-w-lg w-full pointer-events-auto flex flex-col flex-1 min-h-0">
        {/* Custom Inline SVG Thai Archway & Sunset Dog Emblem Lockup */}
        <svg
          viewBox="0 0 460 148"
          className="w-56 sm:w-[390px] h-auto shrink-0 drop-shadow-[0_6px_18px_rgba(18,7,4,0.78)]"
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

        {/* Scrollable Loadout Card */}
        <div
          className="mt-1.5 sm:mt-2 max-w-md flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y rounded-lg p-3 border border-[#fb923c]/40 shadow-[0_8px_24px_rgba(0,0,0,0.48)]"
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
              className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 rounded-md border border-[#fb923c]/40 bg-[#1a0c08] text-sm font-semibold text-[#fff7ed] placeholder:text-[#fdba74]/45 focus:outline-none focus:border-[#fde047]"
            />
          </div>

          {/* Mode select */}
          <div className="grid grid-cols-3 gap-1.5 mb-2" role="group" aria-label="Game mode">
            {(['solo', 'battle', 'ranked'] as UiMode[]).map((m) => {
              const selected = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={selected}
                  data-mode-btn={m}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectMode(m);
                  }}
                  className={`min-h-[46px] px-2 py-1.5 rounded-md border text-center cursor-pointer ${
                    selected
                      ? 'bg-[#fde047] border-[#fef08a] text-[#1c0f0a] font-bold'
                      : 'bg-[#2c150e] border-[#fb923c]/25 text-[#fed7aa] hover:bg-[#3f1e14] font-semibold'
                  }`}
                >
                  <span className="block font-display text-sm leading-tight">{MODE_INFO[m].label}</span>
                  <span className="block text-[11px] leading-tight mt-0.5">{MODE_INFO[m].th}</span>
                </button>
              );
            })}
          </div>
          <p className="mb-2 text-xs text-[#ffedd5] leading-snug" data-testid="mode-summary">
            {MODE_INFO[mode].summary}
            {mode === 'ranked' && !connected && <span className="block text-[#fca5a5]">ต้องเชื่อมกระเป๋า · wallet required</span>}
          </p>

          {/* Breed select */}
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#fdba74] mb-1">สายพันธุ์ · Breed</div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mb-2.5" role="group" aria-label="Breed">
            {BREED_IDS.map((b) => {
              const owned = ownedBreeds.includes(b);
              const selected = breed === b;
              const def = BREEDS[b];
              return (
                <button
                  key={b}
                  type="button"
                  disabled={!owned}
                  aria-pressed={selected}
                  title={owned ? def.perk : 'ยังไม่มี · buy in the shop or dig'}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectBreed(b);
                  }}
                  className={`relative min-h-[52px] px-1.5 py-2 rounded-md border text-center ${
                    selected
                      ? 'bg-[#fb923c] border-[#fef08a] text-[#1c0f0a] font-bold'
                      : owned
                        ? 'bg-[#2c150e] border-[#fb923c]/25 text-[#fed7aa] hover:bg-[#3f1e14] cursor-pointer'
                        : 'bg-[#1a0c08] border-[#fb923c]/10 text-[#fed7aa]/35 cursor-not-allowed'
                  }`}
                >
                  <span
                    className="mx-auto mb-1 block w-3.5 h-3.5 rounded-full border border-black/40"
                    style={{ backgroundColor: `#${def.color.toString(16).padStart(6, '0')}` }}
                  />
                  <span className="block text-[11px] font-bold leading-tight truncate">{def.name}</span>
                  {!owned && <span className="block text-[9px] leading-tight">ล็อก</span>}
                </button>
              );
            })}
          </div>

          {/* Item slots */}
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#fdba74]">ไอเทม · Items</span>
            <span
              className={`font-mono-num text-xs font-bold ${legal ? 'text-[#86efac]' : 'text-[#f87171]'}`}
              data-testid="power-meter"
            >
              พลัง {loadout.power}/{MAX_RANKED_POWER}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-sm bg-[#3a1f16] overflow-hidden mb-1.5">
            <div
              className="h-full"
              style={{
                width: `${Math.min(100, (loadout.power / MAX_RANKED_POWER) * 100)}%`,
                backgroundColor: legal ? '#86efac' : '#f87171',
              }}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
            {itemSlots.map((val, slot) => (
              <select
                key={slot}
                aria-label={`Item slot ${slot + 1}`}
                value={val ?? ''}
                onChange={(e) => onSetItem(slot, e.target.value === '' ? null : Number(e.target.value))}
                className="w-full min-h-[44px] px-2.5 py-2 rounded-md border border-[#fb923c]/40 bg-[#1a0c08] text-xs sm:text-sm font-semibold text-[#fff7ed]"
              >
                <option value="">— ช่อง {slot + 1}: ว่าง / empty —</option>
                {ITEM_IDS.map((id: ItemId) => (
                  <option key={id} value={id} disabled={!ownedItems.includes(id)}>
                    {ITEMS[id].name} (พลัง {ITEMS[id].power}){ownedItems.includes(id) ? '' : ' · ล็อก'}
                  </option>
                ))}
              </select>
            ))}
          </div>
          {ownedItems.length === 0 && (
            <p className="mb-2 text-[11px] text-[#fdba74]/80">ยังไม่มีไอเทม: ซื้อในร้านหรือขุดหา · No items yet: shop or dig</p>
          )}

          {/* Stats + skills */}
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 mb-2">
            <StatPip label="SPD" value={loadout.spd} color="#38bdf8" />
            <StatPip label="END" value={loadout.end} color="#86efac" />
            <StatPip label="PWR" value={loadout.pwr} color="#f97316" />
            <div className="text-[10px] text-[#fed7aa] leading-tight">
              HP {loadout.maxHp} · {BREEDS[loadout.breed as BreedId].perk}
            </div>
          </div>
          <div className="flex flex-wrap gap-1 mb-2.5 text-[10px] font-bold">
            <span className="px-1.5 py-0.5 rounded bg-[#0c4a6e] text-[#e0f2fe]">C · {SKILLS.dash.name}</span>
            {slots.map((sk, i) =>
              sk ? (
                <span key={sk} className="px-1.5 py-0.5 rounded text-[#1c0f0a]" style={{ backgroundColor: SKILLS[sk].color }}>
                  {i === 0 ? 'Q' : 'E'} · {SKILLS[sk].name}
                </span>
              ) : null,
            )}
          </div>

          {mode === 'solo' && (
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
                  className={`min-h-[46px] px-2 py-1.5 rounded-md border text-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a] ${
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
          )}
          {mode === 'solo' && (
            <p
              className="mt-2 text-xs font-medium text-[#ffedd5] leading-snug"
              data-testid="difficulty-summary"
            >
              {activeConfig.summary}
            </p>
          )}
        </div>

        {/* Pinned Bottom Action Bar (Always reachable on phones) */}
        <div className="shrink-0 pt-2.5 max-w-md flex flex-wrap items-center gap-2 sm:gap-3">
          <button
            type="button"
            data-start="true"
            disabled={Boolean(startBlockedReason) || startBusy}
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="flex-1 sm:flex-initial min-h-[48px] disabled:opacity-50 disabled:cursor-not-allowed px-6 sm:px-7 py-2.5 rounded-lg bg-[#fb923c] hover:bg-[#fdba74] active:scale-95 text-[#1c0f0a] font-display font-extrabold text-base sm:text-lg tracking-wide shadow-[0_5px_0_#9a3412,0_12px_24px_rgba(0,0,0,0.5)] transition-transform duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a]"
          >
            {startBusy ? 'กำลังเข้า…' : mode === 'solo' ? 'เล่นเลย · Play' : mode === 'battle' ? 'ลุย Battle!' : 'เข้าแรงก์'}
          </button>

          <button
            type="button"
            data-testid="open-scoreboard-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenScoreboard();
            }}
            className="min-h-[48px] px-3.5 sm:px-4 py-2.5 rounded-lg border border-[#fb923c]/45 text-[#ffedd5] hover:bg-[#422015] font-display font-bold text-sm tracking-wide cursor-pointer whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'rgba(26, 13, 9, 0.86)' }}
          >
            อันดับ
          </button>

          <button
            type="button"
            aria-label="วิธีเล่น"
            title="วิธีเล่น"
            data-testid="title-help-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              setHelpOpen(true);
            }}
            className="min-h-[48px] min-w-[48px] px-3 py-2.5 rounded-lg border border-[#fb923c]/45 text-[#fef08a] hover:bg-[#422015] font-display font-extrabold text-base cursor-pointer shrink-0"
            style={{ backgroundColor: 'rgba(26, 13, 9, 0.86)' }}
          >
            ?
          </button>

          <div
            className={`px-2.5 py-1.5 rounded-lg border font-mono-num text-xs font-bold shrink-0 ${
              legal
                ? 'border-[#86efac]/40 text-[#86efac]'
                : 'border-[#f87171]/60 text-[#f87171]'
            }`}
            style={{ backgroundColor: 'rgba(26, 13, 9, 0.86)' }}
          >
            {loadout.power}/{MAX_RANKED_POWER}
          </div>

          {startBlockedReason && (
            <span className="basis-full text-xs font-semibold text-[#fca5a5]" data-testid="start-blocked">
              {startBlockedReason}
            </span>
          )}

          {bestScore > 0 && mode === 'solo' && (
            <div
              className="rounded-lg px-3 py-1 border border-[#fb923c]/35"
              style={{ backgroundColor: 'rgba(26, 13, 9, 0.8)' }}
            >
              <span className="block text-[9px] font-semibold uppercase tracking-wider text-[#fdba74]">
                {activeConfig.label} Best
              </span>
              <span className="font-mono-num text-base font-bold text-[#fff7ed] leading-none">
                {bestScore}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Single flat, borderless inline control hint on desktop */}
      <div className="desktop-only justify-center text-center text-xs sm:text-sm font-semibold text-[#fff7ed] hud-text-stroke tracking-wide">
        WASD Move · Space Jump · Shift Sprint · Q / Click Skill 1 · E Skill 2 · C / R-Click Dash · F Nap · Drag Look
      </div>

      <HowToPlayModal open={helpOpen} onClose={handleCloseHelp} />
    </div>
  );
};
