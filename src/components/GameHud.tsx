import React, { useState } from 'react';
import type { HudSkillSlot, HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  playerName: string;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onSelectQuest: (index: number) => void;
  onVirtualMove: (x: number, z: number) => void;
  onJump: () => void;
  /** Skill slot 1 (Q). Named onBark for backwards compatibility. */
  onBark: () => void;
  onSkill2: () => void;
  onDash: () => void;
  onSprintChange: (active: boolean) => void;
  onInteractChange: (active: boolean) => void;
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const StatBar: React.FC<{ label: string; value: number; max: number; color: string; testId: string; warn?: boolean }> = ({
  label,
  value,
  max,
  color,
  testId,
  warn,
}) => (
  <div className="mt-1">
    <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider text-[#fed7aa]">
      <span className={warn ? 'text-[#f87171]' : ''}>{label}</span>
      <span className="font-mono-num" data-testid={testId}>
        {Math.round(value)}
        {max !== 100 ? `/${max}` : ''}
      </span>
    </div>
    <div className="mt-0.5 h-1.5 sm:h-2 w-full rounded-sm bg-[#3a1f16] overflow-hidden border border-[#fb923c]/25">
      <div
        className="h-full transition-transform duration-75 origin-left"
        style={{ backgroundColor: color, transform: `scaleX(${Math.max(0, Math.min(1, value / max))})` }}
      />
    </div>
  </div>
);

/** Desktop skill card with cooldown curtain. */
const SkillCard: React.FC<{ slot: HudSkillSlot; onUse: () => void }> = ({ slot, onUse }) => (
  <button
    type="button"
    tabIndex={-1}
    data-testid={`skill-slot-${slot.key}`}
    onClick={(e) => {
      e.currentTarget.blur();
      onUse();
    }}
    className={`relative overflow-hidden w-36 px-3 py-2 rounded-lg border text-left cursor-pointer shadow-[0_4px_16px_rgba(0,0,0,0.48)] ${
      slot.ready ? 'text-[#fff7ed]' : 'text-[#fed7aa]/70'
    }`}
    style={{ backgroundColor: 'rgba(26, 13, 9, 0.88)', borderColor: slot.ready ? slot.color : 'rgba(251,146,60,0.3)' }}
  >
    {slot.cooldown > 0 && (
      <div
        className="absolute inset-0 bg-[#120704]/78 origin-bottom pointer-events-none"
        style={{ transform: `scaleY(${Math.min(1, slot.cooldownRatio)})` }}
      />
    )}
    <div className="relative z-10 flex items-center justify-between gap-2">
      <div>
        <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: slot.color }}>
          {slot.key}
          {slot.key === 'Q' ? ' · Click' : ''}
        </div>
        <div className="font-display font-bold text-xs leading-tight">{slot.name}</div>
      </div>
      <span className={`font-mono-num text-xs font-extrabold ${slot.cooldown > 0 ? 'text-[#fb923c]' : slot.ready ? 'text-[#86efac]' : 'text-[#fca5a5]'}`}>
        {slot.cooldown > 0 ? `${slot.cooldown.toFixed(1)}s` : slot.ready ? 'RDY' : 'TIRED'}
      </span>
    </div>
  </button>
);

const PawHeartIcon: React.FC<{ filled: boolean }> = ({ filled }) => (
  <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
    <path
      d="M12 20.5 C7.5 17.5, 4 14.3, 4 10.4 C4 7.7, 6.1 5.8, 8.6 5.8 C10.2 5.8, 11.4 6.6, 12 7.8 C12.6 6.6, 13.8 5.8, 15.4 5.8 C17.9 5.8, 20 7.7, 20 10.4 C20 14.3, 16.5 17.5, 12 20.5 Z"
      fill={filled ? '#fb7185' : 'rgba(28, 14, 10, 0.7)'}
      stroke="#1c0d09"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    {filled && (
      <path
        d="M7.5 9.2 C7.8 8.2, 8.8 7.7, 9.7 8.0"
        fill="none"
        stroke="#ffe4e6"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    )}
  </svg>
);

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  playerName,
  muted,
  onToggleMute,
  onPause,
  onRestart,
  onSelectQuest,
  onVirtualMove,
  onJump,
  onBark,
  onSkill2,
  onDash,
  onSprintChange,
  onInteractChange,
}) => {
  const [questDrawerOpen, setQuestDrawerOpen] = useState(false);

  const lowTime = hud.timeRemaining <= 25;
  const activeQuest = hud.activeQuest;
  const battle = hud.battle;
  const slot1 = hud.skillSlots[0] ?? null;
  const slot2 = hud.skillSlots[1] ?? null;
  const skillHandlers = [onBark, onSkill2];

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Subtle peripheral red vignette on damage */}
      {hud.hurtFlash && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 95px 28px rgba(220, 38, 38, 0.65)',
          }}
        />
      )}

      {/* TOP BAR: Responsive 2-row compact mobile layout, 3 perimeter clusters on desktop */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-2 p-2.5 sm:p-4">
        {/* Row 1 on mobile (Left + Right on desktop): Hearts/Score & Utility Controls */}
        <div className="flex items-start justify-between gap-2 md:contents">
          {/* Top-Left: Vitality Paw Hearts, Stamina Bar, Score & Combo */}
          <div
            className="rounded-lg px-3 py-2 sm:px-3.5 sm:py-2.5 border border-[#fb923c]/40 shadow-[0_4px_16px_rgba(0,0,0,0.45)] min-w-[148px] sm:min-w-[196px] md:order-1"
            style={{ backgroundColor: 'rgba(26, 13, 9, 0.84)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1" aria-label={`Hearts: ${hud.hearts} of ${hud.maxHearts}`}>
                {Array.from({ length: hud.maxHearts }).map((_, idx) => (
                  <PawHeartIcon key={idx} filled={idx < hud.hearts} />
                ))}
              </div>
              <span
                className="text-[11px] font-bold text-[#fde68a] truncate max-w-[84px]"
                data-testid="hud-player-name"
              >
                {playerName}
              </span>
            </div>

            {/* HP / Heat / Fatigue */}
            <div className="mt-1">
              <StatBar label="HP" value={hud.hp} max={hud.maxHp} color="#f43f5e" testId="hud-hp" warn={hud.hp < hud.maxHp * 0.3} />
              <StatBar
                label={hud.stunned ? 'HEAT · ลมแดด!' : hud.inShade ? 'HEAT · ร่ม ❄' : 'HEAT · ร้อน'}
                value={hud.heat}
                max={100}
                color={hud.heat > 70 ? '#ef4444' : '#f97316'}
                testId="hud-heat"
                warn={hud.heat > 70}
              />
              <StatBar label="FATIGUE · เหนื่อย" value={hud.fatigue} max={100} color="#a78bfa" testId="hud-fatigue" warn={hud.fatigue > 80} />
            </div>

            {/* Score, Combo & Quiet Inline Difficulty Label */}
            <div className="mt-1.5 sm:mt-2 flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2 md:block">
                <span className="text-[10px] font-semibold tracking-wider text-[#fdba74]">SCORE</span>
                <span
                  className="font-mono-num text-lg sm:text-2xl font-bold text-[#fff7ed] leading-none"
                  data-testid="hud-score"
                >
                  {hud.score}
                </span>
                <span
                  className="font-mono-num text-[11px] font-bold text-[#fdba74]/90 leading-none"
                  data-testid="hud-level"
                >
                  {battle ? `KO ${battle.kills}` : `LV ${hud.level}`}
                </span>
              </div>
              <div className="flex flex-col items-end">
                {hud.combo > 1 && (
                  <span className="font-display font-extrabold text-sm text-[#fde047] hud-text-shadow leading-none">
                    x{hud.combo}
                  </span>
                )}
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider leading-tight ${
                    hud.difficulty === 'hard' ? 'text-[#fca5a5]' : 'text-[#fdba74]/85'
                  }`}
                  data-testid="hud-difficulty"
                >
                  {hud.damagePerHit > 1
                    ? `${hud.difficulty} · ${hud.damagePerHit}♥ DMG`
                    : hud.difficulty}
                </span>
              </div>
            </div>
          </div>

          {/* Top-Right: Compact Square Utility Buttons (Mute, Restart, Pause) */}
          <div className="flex items-center gap-1.5 pointer-events-auto shrink-0 md:order-3">
            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              title="Mute (M)"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-10 h-10 rounded-lg border border-[#fb923c]/40 text-[#ffedd5] hover:bg-[#4a2417] flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'rgba(26, 13, 9, 0.84)' }}
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" strokeLinejoin="round" />
                {muted ? (
                  <path d="M23 9l-6 6M17 9l6 6" strokeLinecap="round" />
                ) : (
                  <path d="M15.5 8.5a5 5 0 010 7M19 5a9.5 9.5 0 010 14" strokeLinecap="round" />
                )}
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart run"
              title="Restart (R)"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-10 h-10 rounded-lg border border-[#fb923c]/40 text-[#ffedd5] hover:bg-[#4a2417] flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'rgba(26, 13, 9, 0.84)' }}
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M3 3v5h5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game"
              title="Pause (P / Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="w-10 h-10 rounded-lg border border-[#fb923c]/40 text-[#ffedd5] hover:bg-[#4a2417] flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'rgba(26, 13, 9, 0.84)' }}
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            </button>
          </div>
        </div>

        {/* Row 2 on mobile / Top-Center on desktop: Sunset Countdown + Active Side Quest Tracker & Compass */}
        <div className="flex flex-col items-center gap-1.5 w-full md:w-auto md:max-w-[440px] md:order-2">
          {battle && (
            <div
              className="w-full flex items-center justify-between gap-3 rounded-lg px-3 py-1.5 sm:px-3.5 sm:py-2 border border-[#fb923c]/45 shadow-[0_4px_16px_rgba(0,0,0,0.45)]"
              style={{ backgroundColor: 'rgba(26, 13, 9, 0.86)' }}
              data-testid="battle-panel"
            >
              <div className="text-center">
                <span className="block text-[9px] sm:text-[10px] font-semibold tracking-wider text-[#fdba74]">เหลือ · ALIVE</span>
                <span className="font-mono-num text-lg sm:text-2xl font-bold text-[#fef08a] leading-none">
                  {battle.alive}/{battle.total}
                </span>
              </div>
              <div className="text-center">
                <span className="block text-[9px] sm:text-[10px] font-semibold tracking-wider text-[#fdba74]">KILLS</span>
                <span className="font-mono-num text-lg sm:text-2xl font-bold text-[#fff7ed] leading-none">{battle.kills}</span>
              </div>
              <div className="text-center">
                <span className="block text-[9px] sm:text-[10px] font-semibold tracking-wider text-[#fdba74]">วงแดดหดใน · RING</span>
                <span className="font-mono-num text-lg sm:text-2xl font-bold text-[#fdba74] leading-none">
                  {battle.ringRadius > 0.1 && battle.nextShrinkIn > 0 ? `${Math.ceil(battle.nextShrinkIn)}s` : 'MAX'}
                </span>
              </div>
              {battle.ranked && (
                <span className="px-1.5 py-0.5 rounded bg-[#fde047] text-[#1c0f0a] text-[10px] font-extrabold">RANKED</span>
              )}
            </div>
          )}
          {!battle && (
          <div
            className="w-full flex items-center gap-2.5 sm:gap-3.5 rounded-lg px-3 py-1.5 sm:px-3.5 sm:py-2 border border-[#fb923c]/45 shadow-[0_4px_16px_rgba(0,0,0,0.45)] pointer-events-auto"
            style={{ backgroundColor: 'rgba(26, 13, 9, 0.86)' }}
          >
            {/* Sunset Timer */}
            <div className="text-center pr-2.5 sm:pr-3 border-r border-[#fb923c]/25 shrink-0">
              <span className="block text-[9px] sm:text-[10px] font-semibold tracking-wider text-[#fdba74]">SUNSET</span>
              <span
                className={`font-mono-num text-lg sm:text-2xl font-bold leading-none ${
                  lowTime ? 'text-[#f87171]' : 'text-[#fef08a]'
                }`}
                data-testid="hud-timer"
              >
                {formatClock(hud.timeRemaining)}
              </span>
            </div>

            {/* Active Side Quest Readout */}
            {activeQuest && (
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold text-[#fb923c]">
                  <span className="whitespace-nowrap">
                    QUEST {hud.questsCompleted}/{hud.totalQuests}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate text-[#fde68a]">{activeQuest.thaiLabel}</span>
                </div>
                <div className="font-display font-bold text-xs sm:text-base text-[#fff7ed] truncate">
                  {activeQuest.title}{' '}
                  <span className="font-mono-num text-[#fde047]">
                    ({activeQuest.current}/{activeQuest.target})
                  </span>
                </div>
                <div className="hidden sm:block text-xs text-[#fed7aa]/90 truncate">
                  {hud.carryingGarland && activeQuest.id === 'spirit_garland'
                    ? 'Deliver the Marigold Garland to the Spirit House'
                    : activeQuest.instruction}
                </div>
              </div>
            )}

            {/* Rotating Compass Arrow pointing to active quest target */}
            <div className="flex flex-col items-center shrink-0 pl-2 border-l border-[#fb923c]/25">
              <svg
                viewBox="0 0 24 24"
                className="w-5 h-5 sm:w-6 sm:h-6 transition-transform duration-100"
                style={{ transform: `rotate(${hud.compassAngleDeg}deg)` }}
                aria-hidden="true"
              >
                <polygon
                  points="12,2 19,20 12,15.5 5,20"
                  fill="#fde047"
                  stroke="#1c0d09"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="font-mono-num text-[10px] sm:text-[11px] font-bold text-[#ffedd5]">
                {hud.compassDistance}m
              </span>
            </div>

            {/* Expandable Quest List Toggle */}
            <button
              type="button"
              tabIndex={-1}
              aria-label="Toggle side quest list"
              aria-expanded={questDrawerOpen}
              onClick={(e) => {
                e.currentTarget.blur();
                setQuestDrawerOpen((v) => !v);
              }}
              className="w-8 h-8 rounded-md border border-[#fb923c]/40 bg-[#3a1d13] hover:bg-[#52291b] text-[#fed7aa] flex items-center justify-center cursor-pointer shrink-0"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d={questDrawerOpen ? 'M18 15l-6-6-6 6' : 'M6 9l6 6 6-6'} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>

          )}
          {/* Optional Dropdown of all 5 Thai Dog Side Quests */}
          {!battle && questDrawerOpen && (
            <div
              className="w-full rounded-lg p-2.5 border border-[#fb923c]/45 shadow-[0_8px_24px_rgba(0,0,0,0.55)] pointer-events-auto flex flex-col gap-1"
              style={{ backgroundColor: 'rgba(26, 13, 9, 0.94)' }}
            >
              {hud.quests.map((q, idx) => (
                <button
                  key={q.id}
                  type="button"
                  disabled={q.completed}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectQuest(idx);
                    setQuestDrawerOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between gap-2 text-xs transition-colors ${
                    q.completed
                      ? 'text-[#86efac]/75 line-through cursor-default'
                      : hud.activeQuest?.id === q.id
                        ? 'bg-[#fb923c]/25 text-[#fff7ed] font-semibold cursor-pointer'
                        : 'text-[#fed7aa] hover:bg-[#fb923c]/15 cursor-pointer'
                  }`}
                >
                  <span className="truncate">
                    {idx + 1}. {q.title}
                  </span>
                  <span className="font-mono-num shrink-0">
                    {q.completed ? 'DONE' : `${q.current}/${q.target}`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Live Event Banner (Quest Clear / Auntie Warning) */}
      {hud.bannerText && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 px-5 py-2 rounded-lg border border-[#fde047]/65 text-center shadow-[0_6px_20px_rgba(0,0,0,0.55)]"
          style={{ backgroundColor: 'rgba(34, 15, 9, 0.9)' }}
        >
          <span className="font-display font-bold text-sm sm:text-base text-[#fef08a] tracking-wide whitespace-nowrap">
            {hud.bannerText}
          </span>
        </div>
      )}

      {(battle?.outsideRing || hud.stunned) && hud.phase === 'playing' && (
        <div className="fixed top-36 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-lg border border-[#f87171] bg-[#450a0a]/90 text-center">
          <span className="font-display font-bold text-sm text-[#fecaca] whitespace-nowrap">
            {hud.stunned ? 'ลมแดด! มึนอยู่… หาที่ร่ม (วงฟ้า)' : 'นอกวงแดด! กลับเข้าวงด่วน · Get back in the ring'}
          </span>
        </div>
      )}

      {/* Contextual Action Prompt (7-Soi AC Nap / Spirit House) */}
      {hud.contextPrompt && (
        <div className="fixed bottom-16 md:bottom-12 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
          <div
            className="px-4 py-2 rounded-lg border border-[#38bdf8]/60 text-sm font-semibold text-[#e0f2fe] shadow-[0_4px_16px_rgba(0,0,0,0.5)] whitespace-nowrap"
            style={{ backgroundColor: 'rgba(14, 24, 34, 0.9)' }}
          >
            {hud.contextPrompt}
          </div>
          {hud.napProgress > 0.01 && (
            <div className="w-48 h-2.5 rounded-sm bg-[#1e293b] border border-[#38bdf8]/50 overflow-hidden">
              <div
                className="h-full bg-[#38bdf8] origin-left"
                style={{ transform: `scaleX(${Math.min(1, hud.napProgress)})` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Desktop Bottom-Center Arcade Skill Cooldown Bar (Sonic Bark & Soi Dash) */}
      <div className="hidden md:flex fixed bottom-3 left-1/2 -translate-x-1/2 flex-col items-center gap-1.5">
        <div className="flex items-center gap-2.5 pointer-events-auto">
          {hud.skillSlots.map((slot, idx) => (slot ? <SkillCard key={slot.key} slot={slot} onUse={skillHandlers[idx]} /> : null))}

          {/* Skill 2: Soi Dash */}
          <button
            type="button"
            tabIndex={-1}
            data-testid="skill-dash-slot"
            onClick={(e) => {
              e.currentTarget.blur();
              onDash();
            }}
            className={`relative overflow-hidden w-36 px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer shadow-[0_4px_16px_rgba(0,0,0,0.48)] ${
              hud.isDashing
                ? 'border-[#38bdf8] text-[#e0f2fe] shadow-[0_0_16px_rgba(56,189,248,0.65)]'
                : hud.dashCooldown > 0
                  ? 'border-[#38bdf8]/30 text-[#bae6fd]/65'
                  : 'border-[#38bdf8] text-[#fff7ed] hover:bg-[#172838]'
            }`}
            style={{ backgroundColor: 'rgba(18, 22, 32, 0.88)' }}
          >
            {hud.dashCooldown > 0 && (
              <div
                className="absolute inset-0 bg-[#0b101a]/78 origin-bottom pointer-events-none"
                style={{ transform: `scaleY(${Math.min(1, hud.dashCooldownRatio)})` }}
              />
            )}
            <div className="relative z-10 flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#38bdf8]">
                  C · R-Click
                </div>
                <div className="font-display font-bold text-xs leading-tight">
                  Dash · พุ่งหลบ
                </div>
              </div>
              <span
                className={`font-mono-num text-xs font-extrabold ${
                  hud.dashCooldown > 0 ? 'text-[#7dd3fc]' : 'text-[#86efac]'
                }`}
                data-testid="skill-dash-cd"
              >
                {hud.dashCooldown > 0 ? `${hud.dashCooldown.toFixed(1)}s` : 'RDY'}
              </span>
            </div>
          </button>
        </div>

        <div className="text-[11px] font-medium text-[#ffedd5]/85 hud-text-shadow">
          {battle ? 'WASD Move · Space Jump · Shift Sprint · Stay in the ring · Shade = blue circles' : 'WASD Move · Space Jump · Shift Sprint · F Nap · Drag Look'}
        </div>
      </div>

      {/* Mobile / Touch Controls (Visible on narrow viewports < md) */}
      <div className="md:hidden fixed bottom-4 inset-x-4 flex items-end justify-between pointer-events-auto">
        {/* Compact Touch D-Pad */}
        <div className="grid grid-cols-3 gap-1.5 w-36">
          <div />
          <button
            type="button"
            aria-label="Move forward"
            onPointerDown={() => onVirtualMove(0, 1)}
            onPointerUp={() => onVirtualMove(0, 0)}
            onPointerLeave={() => onVirtualMove(0, 0)}
            className="h-11 rounded-lg border border-[#fb923c]/50 text-[#fff7ed] font-bold text-base active:bg-[#fb923c] active:text-[#1c0f0a]"
            style={{ backgroundColor: 'rgba(26, 13, 9, 0.84)' }}
          >
            ▲
          </button>
          <div />
          <button
            type="button"
            aria-label="Move left"
            onPointerDown={() => onVirtualMove(-1, 0)}
            onPointerUp={() => onVirtualMove(0, 0)}
            onPointerLeave={() => onVirtualMove(0, 0)}
            className="h-11 rounded-lg border border-[#fb923c]/50 text-[#fff7ed] font-bold text-base active:bg-[#fb923c] active:text-[#1c0f0a]"
            style={{ backgroundColor: 'rgba(26, 13, 9, 0.84)' }}
          >
            ◀
          </button>
          <button
            type="button"
            aria-label="Move backward"
            onPointerDown={() => onVirtualMove(0, -1)}
            onPointerUp={() => onVirtualMove(0, 0)}
            onPointerLeave={() => onVirtualMove(0, 0)}
            className="h-11 rounded-lg border border-[#fb923c]/50 text-[#fff7ed] font-bold text-base active:bg-[#fb923c] active:text-[#1c0f0a]"
            style={{ backgroundColor: 'rgba(26, 13, 9, 0.84)' }}
          >
            ▼
          </button>
          <button
            type="button"
            aria-label="Move right"
            onPointerDown={() => onVirtualMove(1, 0)}
            onPointerUp={() => onVirtualMove(0, 0)}
            onPointerLeave={() => onVirtualMove(0, 0)}
            className="h-11 rounded-lg border border-[#fb923c]/50 text-[#fff7ed] font-bold text-base active:bg-[#fb923c] active:text-[#1c0f0a]"
            style={{ backgroundColor: 'rgba(26, 13, 9, 0.84)' }}
          >
            ▶
          </button>
        </div>

        {/* Touch Action Buttons with Live Skill Cooldowns */}
        <div className="grid grid-cols-2 gap-1.5">
          {[slot1, slot2].map((slot, idx) =>
            slot ? (
              <button
                key={slot.key}
                type="button"
                aria-label={`Skill ${idx + 1}: ${slot.name}`}
                data-testid={`touch-skill-${idx + 1}`}
                onPointerDown={() => skillHandlers[idx]()}
                className="h-12 px-3 rounded-lg border font-display font-bold text-xs"
                style={
                  slot.ready
                    ? { backgroundColor: slot.color, borderColor: '#fff7ed', color: '#1c0f0a' }
                    : { backgroundColor: '#331a10', borderColor: 'rgba(251,146,60,0.35)', color: '#fdba74' }
                }
              >
                {slot.cooldown > 0 ? `${slot.name} ${slot.cooldown.toFixed(1)}s` : slot.name}
              </button>
            ) : (
              <div key={`empty-${idx}`} />
            ),
          )}
          <button
            type="button"
            aria-label="Dash"
            onPointerDown={() => onDash()}
            className={`h-11 px-3.5 rounded-lg border font-display font-bold text-xs ${
              hud.dashCooldown > 0
                ? 'border-[#38bdf8]/35 bg-[#122030] text-[#7dd3fc]'
                : 'border-[#7dd3fc]/80 bg-[#0284c7] text-[#fff7ed]'
            }`}
          >
            {hud.dashCooldown > 0 ? `Dash ${hud.dashCooldown.toFixed(1)}s` : 'Dash'}
          </button>
          <button
            type="button"
            aria-label="Jump"
            onPointerDown={() => onJump()}
            className="h-11 px-3.5 rounded-lg border border-[#fb923c]/65 bg-[#ea580c] text-[#fff7ed] font-display font-bold text-xs"
          >
            Jump
          </button>
          {!battle && (
          <button
            type="button"
            aria-label="Nap or Interact"
            onPointerDown={() => onInteractChange(true)}
            onPointerUp={() => onInteractChange(false)}
            onPointerLeave={() => onInteractChange(false)}
            className="h-11 px-3 rounded-lg border border-[#38bdf8]/55 text-[#e0f2fe] font-semibold text-xs"
            style={{ backgroundColor: 'rgba(14, 24, 34, 0.88)' }}
          >
            Nap [F]
          </button>
          )}
          <button
            type="button"
            aria-label="Sprint"
            onPointerDown={() => onSprintChange(true)}
            onPointerUp={() => onSprintChange(false)}
            onPointerLeave={() => onSprintChange(false)}
            className="col-span-2 h-9 px-3 rounded-lg border border-[#fb923c]/45 text-[#ffedd5] font-semibold text-xs"
            style={{ backgroundColor: 'rgba(26, 13, 9, 0.86)' }}
          >
            Hold Sprint
          </button>
        </div>
      </div>
    </div>
  );
};
