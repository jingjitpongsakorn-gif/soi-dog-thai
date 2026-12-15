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
import { HOW_TO_PLAY_STORAGE_KEY, HowToPlayModal, useFullscreen } from './StatusModal';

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
  <div className="flex items-center gap-2">
    <span className="w-8 text-xs font-medium text-[#85786e]">{label}</span>
    <div className="flex-1 h-1 rounded-sm bg-[#2c2521] overflow-hidden">
      <div className="h-full" style={{ width: `${Math.min(100, (value / 10) * 100)}%`, backgroundColor: color }} />
    </div>
    <span className="w-4 text-right font-mono-num text-xs font-medium text-[#f3ece2]">{value}</span>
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
  const fullscreen = useFullscreen();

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
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between pt-[calc(env(safe-area-inset-top,0px)+44px)] pb-[calc(env(safe-area-inset-bottom,0px)+12px)] px-4 sm:p-8 md:p-10"
      role="region"
      aria-label="Title screen"
    >
      {/* Left/Upper-Left negative-space composition leaving center-right Somchai & Giant Swing clear */}
      <div className="max-w-md w-full pointer-events-auto flex flex-col flex-1 min-h-0">
        {/* Flat Sun-Dog Emblem + Real Wordmark */}
        <header className="flex items-center gap-3 shrink-0">
          <svg
            viewBox="0 0 40 40"
            className="w-9 h-9 sm:w-10 sm:h-10 shrink-0"
            role="img"
            aria-label="ซอยหมาไทย Soi Dog Thai"
          >
            <circle cx="20" cy="20" r="18" fill="#f58232" />
            <path
              d="M11 28 C11 21, 14 15, 19 14 L23 8 L26 13 C29 13, 31 15, 32 18 L35 19 L33 23 C31 25, 29 25, 27 24 L27 28 Z"
              fill="#171311"
            />
            <path
              d="M11 24 C7 21, 8 16, 12 17"
              fill="none"
              stroke="#171311"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </svg>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#f3ece2] hud-text-shadow leading-none">
              ซอยหมาไทย
            </h1>
            <p className="mt-1 text-xs font-medium text-[#f3ece2]/90 hud-text-shadow leading-none">
              Soi Dog Thai · Last Dog Standing
            </p>
          </div>
        </header>

        {/* Scrollable Loadout Card */}
        <div className="mt-3 flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y rounded-2xl p-4 border border-[#f3ece2]/10 bg-[#171311]/90 shadow-[0_16px_40px_rgba(0,0,0,0.45)] space-y-3">
          {/* Player / Dog Name Input */}
          <div className="flex items-center gap-3">
            <label
              htmlFor="player-name-input"
              className="text-xs font-medium text-[#b8aba0] shrink-0"
            >
              ชื่อน้องหมา
            </label>
            <input
              id="player-name-input"
              data-testid="player-name-input"
              type="text"
              value={playerName}
              maxLength={MAX_PLAYER_NAME_LENGTH}
              placeholder="Somchai"
              onChange={(e) => onChangePlayerName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                  onStart();
                }
              }}
              className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-lg border border-[#f3ece2]/10 bg-[#221d1a] text-sm font-medium text-[#f3ece2] placeholder:text-[#85786e] focus:outline-none focus:border-[#f58232]/75"
            />
          </div>

          {/* Mode select */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Game mode">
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
                    className={`min-h-[44px] px-2 py-2 rounded-lg border text-center cursor-pointer transition-colors duration-150 ${
                      selected
                        ? 'bg-[#2f2722] border-[#f58232]/75 text-[#f3ece2] font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
                        : 'bg-[#221d1a] border-[#f3ece2]/10 text-[#b8aba0] hover:bg-[#2c2521] hover:text-[#f3ece2]'
                    }`}
                  >
                    <span className="block font-display text-sm leading-tight text-[#f3ece2]">{MODE_INFO[m].label}</span>
                    <span className={`block text-[11px] leading-tight mt-0.5 ${selected ? 'text-[#f58232]' : 'text-[#85786e]'}`}>
                      {MODE_INFO[m].th}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#b8aba0] leading-snug" data-testid="mode-summary">
              {MODE_INFO[mode].summary}
              {mode === 'ranked' && !connected && <span className="block mt-0.5 text-[#e5484d]">ต้องเชื่อมกระเป๋าก่อนลงแรงก์</span>}
            </p>
          </div>

          {/* Breed select */}
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[#b8aba0]">สายพันธุ์</div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2" role="group" aria-label="Breed">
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
                    title={owned ? def.perk : 'ยังไม่มี · ซื้อในร้านหรือขุดหา'}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectBreed(b);
                    }}
                    className={`relative min-h-[52px] px-1.5 py-2 rounded-lg border text-center transition-colors duration-150 ${
                      selected
                        ? 'bg-[#2f2722] border-[#f58232]/75 text-[#f3ece2] font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
                        : owned
                          ? 'bg-[#221d1a] border-[#f3ece2]/10 text-[#b8aba0] hover:bg-[#2c2521] hover:text-[#f3ece2] cursor-pointer'
                          : 'bg-[#171311] border-[#f3ece2]/5 text-[#85786e]/50 cursor-not-allowed'
                    }`}
                  >
                    <span
                      className="mx-auto mb-1 block w-3 h-3 rounded-full border border-[#f3ece2]/20"
                      style={{ backgroundColor: `#${def.color.toString(16).padStart(6, '0')}` }}
                    />
                    <span className="block text-[11px] font-medium leading-tight truncate">{def.name}</span>
                    {!owned && <span className="block text-[10px] leading-tight text-[#85786e]">ล็อก</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Item slots */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#b8aba0]">ไอเทม</span>
              <span
                className={`font-mono-num text-xs font-medium ${legal ? 'text-[#4cc38a]' : 'text-[#e5484d]'}`}
                data-testid="power-meter"
              >
                พลัง {loadout.power}/{MAX_RANKED_POWER}
              </span>
            </div>
            <div className="h-1 w-full rounded-sm bg-[#2c2521] overflow-hidden">
              <div
                className="h-full transition-[width] duration-150"
                style={{
                  width: `${Math.min(100, (loadout.power / MAX_RANKED_POWER) * 100)}%`,
                  backgroundColor: legal ? '#4cc38a' : '#e5484d',
                }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {itemSlots.map((val, slot) => (
                <select
                  key={slot}
                  aria-label={`Item slot ${slot + 1}`}
                  value={val ?? ''}
                  onChange={(e) => onSetItem(slot, e.target.value === '' ? null : Number(e.target.value))}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-[#f3ece2]/10 bg-[#221d1a] text-xs font-medium text-[#f3ece2] focus:outline-none focus:border-[#f58232]/75"
                >
                  <option value="">ช่อง {slot + 1}: ว่าง</option>
                  {ITEM_IDS.map((id: ItemId) => (
                    <option key={id} value={id} disabled={!ownedItems.includes(id)}>
                      {ITEMS[id].name} (พลัง {ITEMS[id].power}){ownedItems.includes(id) ? '' : ' · ล็อก'}
                    </option>
                  ))}
                </select>
              ))}
            </div>
            {ownedItems.length === 0 && (
              <p className="text-xs text-[#85786e]">ยังไม่มีไอเทม ซื้อในร้านหรือขุดหา</p>
            )}
          </div>

          {/* Stats + skills */}
          <div className="space-y-2 pt-1 border-t border-[#f3ece2]/8">
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              <StatPip label="SPD" value={loadout.spd} color="#38bdf8" />
              <StatPip label="END" value={loadout.end} color="#4cc38a" />
              <StatPip label="PWR" value={loadout.pwr} color="#f58232" />
              <div className="text-[11px] font-mono-num text-[#b8aba0] leading-tight self-center">
                HP {loadout.maxHp} · {BREEDS[loadout.breed as BreedId].perk}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-[#f3ece2]/10 bg-[#221d1a] text-xs text-[#f3ece2]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8]" />
                <kbd className="font-mono-num text-[11px] text-[#85786e]">C</kbd>
                <span>{SKILLS.dash.name}</span>
              </span>
              {slots.map((sk, i) =>
                sk ? (
                  <span key={sk} className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-[#f3ece2]/10 bg-[#221d1a] text-xs text-[#f3ece2]">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: SKILLS[sk].color }} />
                    <kbd className="font-mono-num text-[11px] text-[#85786e]">{i === 0 ? 'Q' : 'E'}</kbd>
                    <span>{SKILLS[sk].name}</span>
                  </span>
                ) : null,
              )}
            </div>
          </div>

          {mode === 'solo' && (
            <div className="space-y-1.5 pt-1 border-t border-[#f3ece2]/8">
              <div className="text-xs font-medium text-[#b8aba0]">ระดับความยาก</div>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Difficulty mode">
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
                      className={`min-h-[44px] px-2 py-2 rounded-lg border text-center transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f58232] ${
                        selected
                          ? level === 'hard'
                            ? 'bg-[#2f2222] border-[#e5484d]/75 text-[#f3ece2] font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
                            : 'bg-[#2f2722] border-[#f58232]/75 text-[#f3ece2] font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
                          : 'bg-[#221d1a] border-[#f3ece2]/10 text-[#b8aba0] hover:bg-[#2c2521] hover:text-[#f3ece2]'
                      }`}
                    >
                      <span className="block font-display text-sm leading-tight text-[#f3ece2]">{cfg.label}</span>
                      <span className={`block text-[11px] leading-tight mt-0.5 ${selected ? (level === 'hard' ? 'text-[#e5484d]' : 'text-[#f58232]') : 'text-[#85786e]'}`}>
                        {cfg.thaiLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[#b8aba0] leading-snug" data-testid="difficulty-summary">
                {activeConfig.summary}
              </p>
            </div>
          )}
        </div>

        {/* Pinned Bottom Action Bar (Always reachable on phones) */}
        <div className="shrink-0 pt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-start="true"
            disabled={Boolean(startBlockedReason) || startBusy}
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="flex-1 sm:flex-initial h-11 disabled:opacity-50 disabled:cursor-not-allowed px-6 rounded-lg bg-[#f58232] hover:bg-[#fb923c] active:scale-[0.98] text-[#171311] font-display font-semibold text-sm sm:text-base shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] transition-[background-color,transform] duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3ece2]"
          >
            {startBusy ? 'กำลังเข้า' : mode === 'solo' ? 'เริ่มเล่น' : mode === 'battle' ? 'เริ่ม Battle' : 'เข้าแรงก์'}
          </button>

          <button
            type="button"
            data-testid="open-scoreboard-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenScoreboard();
            }}
            className="h-11 px-4 rounded-lg border border-[#f3ece2]/12 bg-[#171311]/90 hover:bg-[#26201c] text-[#f3ece2] font-medium text-sm transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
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
            className="h-11 min-w-[44px] px-3 rounded-lg border border-[#f3ece2]/12 bg-[#171311]/90 hover:bg-[#26201c] text-[#b8aba0] hover:text-[#f3ece2] font-medium text-sm transition-colors duration-150 cursor-pointer shrink-0"
          >
            ?
          </button>

          {fullscreen.supported && (
            <button
              type="button"
              aria-label={fullscreen.isFullscreen ? 'ออกจากเต็มจอ' : 'เต็มจอ'}
              title={fullscreen.isFullscreen ? 'ออกจากเต็มจอ' : 'เต็มจอ'}
              data-testid="title-fullscreen-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                fullscreen.toggle();
              }}
              className="h-11 min-w-[44px] px-3 rounded-lg border border-[#f3ece2]/12 bg-[#171311]/90 hover:bg-[#26201c] text-[#b8aba0] hover:text-[#f3ece2] flex items-center justify-center transition-colors duration-150 cursor-pointer shrink-0"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.5">
                {fullscreen.isFullscreen ? (
                  <path d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6" strokeLinecap="round" strokeLinejoin="round" />
                ) : (
                  <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" strokeLinecap="round" strokeLinejoin="round" />
                )}
              </svg>
            </button>
          )}

          <span
            className={`h-11 px-3 rounded-lg border border-[#f3ece2]/12 bg-[#171311]/90 inline-flex items-center font-mono-num text-xs font-medium shrink-0 ${
              legal ? 'text-[#4cc38a]' : 'text-[#e5484d]'
            }`}
          >
            {loadout.power}/{MAX_RANKED_POWER}
          </span>

          {bestScore > 0 && mode === 'solo' && (
            <span className="h-11 px-3 rounded-lg border border-[#f3ece2]/12 bg-[#171311]/90 inline-flex items-center font-mono-num text-xs text-[#f3ece2] shrink-0">
              Best {bestScore}
            </span>
          )}

          {startBlockedReason && (
            <span className="basis-full text-xs font-medium text-[#e5484d]" data-testid="start-blocked">
              {startBlockedReason}
            </span>
          )}
        </div>
      </div>

      {/* Quiet inline control hint on desktop */}
      <div className="desktop-only justify-center text-center text-xs font-medium text-[#f3ece2]/75">
        WASD Move · Space Jump · Shift Sprint · Q / Click Skill 1 · E Skill 2 · C / R-Click Dash · F Nap · Drag Look
      </div>

      <HowToPlayModal open={helpOpen} onClose={handleCloseHelp} />
    </div>
  );
};
