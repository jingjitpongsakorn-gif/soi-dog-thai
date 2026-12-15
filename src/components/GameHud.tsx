import React, { useEffect, useRef, useState } from 'react';
import type { HudSkillSlot, HudSnapshot } from '../game/types';
import { HowToPlayModal, useFullscreen } from './StatusModal';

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
  <div className="mt-0.5 flex items-center gap-1.5">
    <span
      className={`w-[36px] md:w-[44px] shrink-0 truncate text-[8px] md:text-[9px] font-semibold leading-none ${
        warn ? 'text-[#f87171]' : 'text-[#fed7aa]'
      }`}
    >
      {label}
    </span>
    <div className="flex-1 h-1.5 rounded-sm bg-[#3a1f16]/80 overflow-hidden border border-[#fb923c]/25">
      <div
        className="h-full transition-transform duration-75 origin-left"
        style={{ backgroundColor: color, transform: `scaleX(${Math.max(0, Math.min(1, value / max))})` }}
      />
    </div>
    <span className="w-[30px] md:w-[34px] shrink-0 text-right font-mono-num text-[8px] md:text-[9px] font-bold text-[#ffedd5] leading-none" data-testid={testId}>
      {Math.round(value)}
      {max !== 100 ? `/${max}` : ''}
    </span>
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
  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" aria-hidden="true">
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

const JOYSTICK_SIZE = 108;
const JOYSTICK_MAX_RADIUS = 38;
const JOYSTICK_DEAD_ZONE = 0.15;

const VirtualJoystick: React.FC<{
  active: boolean;
  onMove: (x: number, z: number) => void;
}> = ({ active, onMove }) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [engaged, setEngaged] = useState(false);

  useEffect(() => {
    if (!active) {
      pointerIdRef.current = null;
      setKnob({ x: 0, y: 0 });
      setEngaged(false);
      onMove(0, 0);
    }
  }, [active, onMove]);

  useEffect(() => {
    return () => {
      onMove(0, 0);
    };
  }, [onMove]);

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > JOYSTICK_MAX_RADIUS) {
      const scale = JOYSTICK_MAX_RADIUS / dist;
      dx *= scale;
      dy *= scale;
    }
    setKnob({ x: dx, y: dy });

    const norm = Math.min(1, dist / JOYSTICK_MAX_RADIUS);
    if (norm < JOYSTICK_DEAD_ZONE || dist < 0.001) {
      onMove(0, 0);
      return;
    }
    const scaled = (norm - JOYSTICK_DEAD_ZONE) / (1 - JOYSTICK_DEAD_ZONE);
    onMove((dx / dist) * scaled, (-dy / dist) * scaled);
  };

  const resetStick = (pointerId: number) => {
    if (pointerIdRef.current !== pointerId) return;
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    setEngaged(false);
    onMove(0, 0);
  };

  return (
    <div
      ref={baseRef}
      role="application"
      aria-label="Virtual movement joystick"
      data-testid="virtual-joystick"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (pointerIdRef.current !== null) return;
        pointerIdRef.current = e.pointerId;
        setEngaged(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Synthetic pointer events in tests may not support capture
        }
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        resetStick(e.pointerId);
      }}
      onPointerCancel={(e) => {
        e.stopPropagation();
        resetStick(e.pointerId);
      }}
      onLostPointerCapture={(e) => {
        resetStick(e.pointerId);
      }}
      className="touch-control pointer-events-auto relative rounded-full border-2 flex items-center justify-center backdrop-blur-[2px] shadow-[0_4px_16px_rgba(0,0,0,0.45)]"
      style={{
        width: JOYSTICK_SIZE,
        height: JOYSTICK_SIZE,
        backgroundColor: engaged ? 'rgba(18, 11, 8, 0.52)' : 'rgba(15, 10, 8, 0.34)',
        borderColor: engaged ? 'rgba(253, 224, 71, 0.75)' : 'rgba(255, 247, 237, 0.36)',
      }}
    >
      {/* Roblox-style subtle cardinal dots */}
      <span className="absolute top-2 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#fff7ed]/35 pointer-events-none" />
      <span className="absolute bottom-2 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#fff7ed]/35 pointer-events-none" />
      <span className="absolute left-2 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-[#fff7ed]/35 pointer-events-none" />
      <span className="absolute right-2 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-[#fff7ed]/35 pointer-events-none" />
      <div
        className="w-[46px] h-[46px] rounded-full border-2 pointer-events-none shadow-[0_2px_10px_rgba(0,0,0,0.5)] transition-colors"
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
          backgroundColor: engaged ? 'rgba(251, 146, 60, 0.92)' : 'rgba(255, 247, 237, 0.74)',
          borderColor: engaged ? '#fef08a' : 'rgba(255, 247, 237, 0.92)',
          boxShadow: 'inset 0 0 0 3px rgba(28, 15, 10, 0.25), 0 2px 10px rgba(0, 0, 0, 0.45)',
        }}
      />
    </div>
  );
};

const CooldownRing: React.FC<{ ratio: number; color: string }> = ({ ratio, color }) => {
  const r = 28;
  const circumference = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, ratio));
  const offset = circumference * (1 - clamped);
  return (
    <svg viewBox="0 0 64 64" className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" aria-hidden="true">
      <circle cx="32" cy="32" r={r} fill="none" stroke="rgba(255,247,237,0.14)" strokeWidth="4" />
      {clamped > 0 && (
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      )}
    </svg>
  );
};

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
  const [helpOpen, setHelpOpen] = useState(false);
  const [sprintHeld, setSprintHeld] = useState(false);
  const [napHeld, setNapHeld] = useState(false);
  const sprintPointerRef = useRef<number | null>(null);
  const napPointerRef = useRef<number | null>(null);
  const fullscreen = useFullscreen();

  const isPlaying = hud.phase === 'playing';
  const lowTime = hud.timeRemaining <= 15;
  const activeQuest = hud.activeQuest;
  const battle = hud.battle;
  const slot1 = hud.skillSlots[0] ?? null;
  const slot2 = hud.skillSlots[1] ?? null;
  const skillHandlers = [onBark, onSkill2];

  useEffect(() => {
    if (!isPlaying) {
      sprintPointerRef.current = null;
      napPointerRef.current = null;
      setSprintHeld(false);
      setNapHeld(false);
      onSprintChange(false);
      onInteractChange(false);
    }
  }, [isPlaying, onSprintChange, onInteractChange]);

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

      {/* TOP BAR: Safe-area & top-center wallet pill clearance */}
      <div className="hud-safe-top md:pt-4 md:px-4 flex flex-col md:flex-row md:items-start md:justify-between gap-1.5 md:gap-2">
        {/* Row 1 on mobile (Left + Right on desktop): Hearts/Score & Utility Controls */}
        <div className="flex items-start justify-between gap-2 md:contents">
          {/* Top-Left: Ultra-Compact Vitality Paw Hearts, Stats, Score */}
          <div
            className="rounded-lg px-2 py-1 md:px-2.5 md:py-1.5 border border-[#fb923c]/35 shadow-[0_4px_14px_rgba(0,0,0,0.4)] w-[142px] md:w-[172px] shrink-0 md:order-1"
            style={{ backgroundColor: 'rgba(26, 13, 9, 0.72)' }}
          >
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-0.5" aria-label={`Hearts: ${hud.hearts} of ${hud.maxHearts}`}>
                {Array.from({ length: hud.maxHearts }).map((_, idx) => (
                  <PawHeartIcon key={idx} filled={idx < hud.hearts} />
                ))}
              </div>
              <span
                className="text-[9px] md:text-[10px] font-bold text-[#fde68a] truncate max-w-[54px] md:max-w-[74px]"
                data-testid="hud-player-name"
              >
                {playerName}
              </span>
            </div>

            {/* HP / Heat / Fatigue */}
            <div className="mt-0.5">
              <StatBar label="HP" value={hud.hp} max={hud.maxHp} color="#f43f5e" testId="hud-hp" warn={hud.hp < hud.maxHp * 0.3} />
              <StatBar
                label={hud.stunned ? 'ลมแดด!' : hud.inShade ? 'ร่ม ❄' : 'ร้อน'}
                value={hud.heat}
                max={100}
                color={hud.heat > 70 ? '#ef4444' : '#f97316'}
                testId="hud-heat"
                warn={hud.heat > 70}
              />
              <StatBar label="เหนื่อย" value={hud.fatigue} max={100} color="#a78bfa" testId="hud-fatigue" warn={hud.fatigue > 80} />
            </div>

            {/* Score, Combo & Quiet Inline Difficulty Label */}
            <div className="mt-1 flex items-baseline justify-between gap-1">
              <div className="flex items-baseline gap-1">
                <span className="text-[8px] md:text-[9px] font-semibold tracking-wider text-[#fdba74]">SCR</span>
                <span
                  className="font-mono-num text-xs md:text-base font-bold text-[#fff7ed] leading-none"
                  data-testid="hud-score"
                >
                  {hud.score}
                </span>
                <span
                  className="font-mono-num text-[9px] md:text-[10px] font-bold text-[#fdba74]/90 leading-none"
                  data-testid="hud-level"
                >
                  {battle ? `KO ${battle.kills}` : `LV ${hud.level}`}
                </span>
              </div>
              <div className="flex items-baseline gap-1">
                {hud.combo > 1 && (
                  <span className="font-display font-extrabold text-[10px] md:text-xs text-[#fde047] hud-text-shadow leading-none">
                    x{hud.combo}
                  </span>
                )}
                <span
                  className={`text-[8px] md:text-[9px] font-bold uppercase tracking-wider leading-none ${
                    hud.difficulty === 'hard' ? 'text-[#fca5a5]' : 'text-[#fdba74]/85'
                  }`}
                  data-testid="hud-difficulty"
                >
                  {hud.damagePerHit > 1
                    ? `${hud.difficulty}·${hud.damagePerHit}♥`
                    : hud.difficulty}
                </span>
              </div>
            </div>
          </div>

          {/* Top-Right: Utility Buttons + Compact Quest Box directly underneath */}
          <div className="flex flex-col items-end gap-1 pointer-events-auto shrink-0 md:order-3">
            <div className="flex items-center gap-1 md:gap-1.5">
            {fullscreen.supported && (
              <button
                type="button"
                tabIndex={-1}
                aria-label={fullscreen.isFullscreen ? 'ออกจากเต็มจอ' : 'เต็มจอ'}
                title={fullscreen.isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                data-testid="hud-fullscreen-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  fullscreen.toggle();
                }}
                className="w-8 h-8 md:w-10 md:h-10 rounded-lg border border-[#fb923c]/35 text-[#ffedd5] hover:bg-[#4a2417] flex items-center justify-center cursor-pointer"
                style={{ backgroundColor: 'rgba(26, 13, 9, 0.72)' }}
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 md:w-5 md:h-5" fill="none" stroke="currentColor" strokeWidth="2">
                  {fullscreen.isFullscreen ? (
                    <path d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6" strokeLinecap="round" strokeLinejoin="round" />
                  ) : (
                    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" strokeLinecap="round" strokeLinejoin="round" />
                  )}
                </svg>
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              aria-label="วิธีเล่น"
              title="วิธีเล่น (?)"
              data-testid="hud-help-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                setHelpOpen(true);
              }}
              className="w-8 h-8 md:w-10 md:h-10 rounded-lg border border-[#fb923c]/35 text-[#fef08a] hover:bg-[#4a2417] font-display font-extrabold text-sm md:text-base flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'rgba(26, 13, 9, 0.72)' }}
            >
              ?
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              title="Mute (M)"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-8 h-8 md:w-10 md:h-10 rounded-lg border border-[#fb923c]/35 text-[#ffedd5] hover:bg-[#4a2417] flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'rgba(26, 13, 9, 0.72)' }}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 md:w-5 md:h-5" fill="none" stroke="currentColor" strokeWidth="2">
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
              className="w-8 h-8 md:w-10 md:h-10 rounded-lg border border-[#fb923c]/35 text-[#ffedd5] hover:bg-[#4a2417] flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'rgba(26, 13, 9, 0.72)' }}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 md:w-5 md:h-5" fill="none" stroke="currentColor" strokeWidth="2">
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
              className="w-8 h-8 md:w-10 md:h-10 rounded-lg border border-[#fb923c]/35 text-[#ffedd5] hover:bg-[#4a2417] flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'rgba(26, 13, 9, 0.72)' }}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 md:w-5 md:h-5" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            </button>
            </div>

            {/* Compact Solo Quest Box directly under top-right settings */}
            {!battle && (
              <div
                className="w-[176px] md:w-[218px] rounded-lg px-2 py-1 border border-[#fb923c]/40 shadow-[0_4px_14px_rgba(0,0,0,0.42)]"
                style={{ backgroundColor: 'rgba(26, 13, 9, 0.76)' }}
                data-testid="quest-compact-box"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[9px] font-bold text-[#fb923c] whitespace-nowrap">
                      Q {hud.questsCompleted}/{hud.totalQuests}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <svg
                      viewBox="0 0 24 24"
                      className="w-3.5 h-3.5 transition-transform duration-100"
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
                    <span className="font-mono-num text-[9px] font-bold text-[#ffedd5]">
                      {hud.compassDistance}m
                    </span>
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label="Toggle side quest list"
                      aria-expanded={questDrawerOpen}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setQuestDrawerOpen((v) => !v);
                      }}
                      className="w-5 h-5 rounded border border-[#fb923c]/40 bg-[#3a1d13] hover:bg-[#52291b] text-[#fed7aa] flex items-center justify-center cursor-pointer"
                    >
                      <svg viewBox="0 0 24 24" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.4">
                        <path d={questDrawerOpen ? 'M18 15l-6-6-6 6' : 'M6 9l6 6 6-6'} strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  </div>
                </div>

                {activeQuest && (
                  <div className="mt-0.5 flex items-baseline justify-between gap-1 text-[10px] leading-tight">
                    <span className="font-display font-bold text-[#fff7ed] truncate">
                      {activeQuest.thaiLabel || activeQuest.title}
                    </span>
                    <span className="font-mono-num font-bold text-[#fde047] shrink-0">
                      {activeQuest.current}/{activeQuest.target}
                    </span>
                  </div>
                )}
              </div>
            )}

            {!battle && questDrawerOpen && (
              <div
                className="w-[196px] md:w-[240px] rounded-lg p-1.5 border border-[#fb923c]/45 shadow-[0_8px_24px_rgba(0,0,0,0.55)] flex flex-col gap-0.5"
                style={{ backgroundColor: 'rgba(26, 13, 9, 0.92)' }}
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
                    className={`w-full text-left px-2 py-1 rounded flex items-center justify-between gap-1.5 text-[10px] transition-colors ${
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

        {/* Row 2 on mobile / Top-Center on desktop (Battle panel + live banners) */}
        <div className="flex flex-col items-center gap-1 w-full md:w-auto md:max-w-[440px] md:order-2 md:mt-9">
          {/* Solo sunset timer: its own pill, separate from the quest box */}
          {!battle && (
            <div
              className={`flex items-center gap-2 rounded-lg px-3 py-1 md:px-4 md:py-1.5 border shadow-[0_4px_14px_rgba(0,0,0,0.4)] ${
                lowTime ? 'border-[#f87171] animate-pulse' : 'border-[#fb923c]/40'
              }`}
              style={{ backgroundColor: 'rgba(26, 13, 9, 0.78)' }}
              data-testid="hud-timer-pill"
            >
              <span className="text-[9px] md:text-[11px] font-semibold tracking-wider text-[#fdba74]">พระอาทิตย์ตก</span>
              <span
                className={`font-mono-num text-lg md:text-2xl font-bold leading-none ${lowTime ? 'text-[#f87171]' : 'text-[#fef08a]'}`}
                data-testid="hud-timer"
              >
                {formatClock(hud.timeRemaining)}
              </span>
            </div>
          )}
          {battle && (
            <div
              className="w-full max-w-[280px] md:max-w-none flex items-center justify-between gap-2.5 md:gap-3 rounded-lg px-2.5 py-1 md:px-3.5 md:py-2 border border-[#fb923c]/40 shadow-[0_4px_14px_rgba(0,0,0,0.4)]"
              style={{ backgroundColor: 'rgba(26, 13, 9, 0.74)' }}
              data-testid="battle-panel"
            >
              <div className="text-center">
                <span className="block text-[8px] md:text-[10px] font-semibold tracking-wider text-[#fdba74]">เหลือ · ALIVE</span>
                <span className="font-mono-num text-sm md:text-2xl font-bold text-[#fef08a] leading-none">
                  {battle.alive}/{battle.total}
                </span>
              </div>
              <div className="text-center">
                <span className="block text-[8px] md:text-[10px] font-semibold tracking-wider text-[#fdba74]">KILLS</span>
                <span className="font-mono-num text-sm md:text-2xl font-bold text-[#fff7ed] leading-none">{battle.kills}</span>
              </div>
              <div className="text-center">
                <span className="block text-[8px] md:text-[10px] font-semibold tracking-wider text-[#fdba74]">วงแดดหดใน · RING</span>
                <span className="font-mono-num text-sm md:text-2xl font-bold text-[#fdba74] leading-none">
                  {battle.ringRadius > 0.1 && battle.nextShrinkIn > 0 ? `${Math.ceil(battle.nextShrinkIn)}s` : 'MAX'}
                </span>
              </div>
              {battle.ranked && (
                <span className="px-1.5 py-0.5 rounded bg-[#fde047] text-[#1c0f0a] text-[9px] md:text-[10px] font-extrabold">RANKED</span>
              )}
            </div>
          )}
          {/* Live Event Banner & Ring/Heatstroke Warning cleanly stacked below center bar */}
          {hud.bannerText && (
            <div
              className="px-3 py-1 md:px-4 md:py-1.5 rounded-lg border border-[#fde047]/65 text-center shadow-[0_6px_20px_rgba(0,0,0,0.55)] max-w-[calc(100vw-2rem)]"
              style={{ backgroundColor: 'rgba(34, 15, 9, 0.86)' }}
            >
              <span className="font-display font-bold text-xs md:text-sm text-[#fef08a] tracking-wide whitespace-nowrap">
                {hud.bannerText}
              </span>
            </div>
          )}

          {(battle?.outsideRing || hud.stunned) && isPlaying && (
            <div className="px-3 py-1 rounded-lg border border-[#f87171] bg-[#450a0a]/90 text-center max-w-[calc(100vw-2rem)]">
              <span className="font-display font-bold text-xs md:text-sm text-[#fecaca] whitespace-nowrap">
                {hud.stunned ? 'ลมแดด! มึนอยู่… หาที่ร่ม (วงฟ้า)' : 'นอกวงแดด! กลับเข้าวงด่วน · Get back in the ring'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Contextual Action Prompt (7-Soi AC Nap / Spirit House) */}
      {hud.contextPrompt && (
        <div className="fixed bottom-44 md:bottom-20 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[calc(100vw-2rem)]">
          <div
            className="px-3.5 py-1.5 rounded-lg border border-[#38bdf8]/60 text-xs sm:text-sm font-semibold text-[#e0f2fe] shadow-[0_4px_16px_rgba(0,0,0,0.5)] text-center"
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
      <div className="desktop-only fixed bottom-3 left-1/2 -translate-x-1/2 flex-col items-center gap-1.5">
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

      {/* Mobile / Touch Controls: Analog Joystick (bottom-left) + Thumb-Arc Buttons (bottom-right) */}
      <div className="touch-only hud-safe-bottom fixed items-end justify-between pointer-events-none">
        {/* Bottom-Left: Analog Virtual Joystick */}
        <VirtualJoystick active={isPlaying} onMove={onVirtualMove} />

        {/* Bottom-Right: Compact Translucent Circular Action Buttons (min 56x56 px) */}
        <div
          className="relative pointer-events-none shrink-0"
          style={{ width: 198, height: battle ? 126 : 190 }}
        >
          {/* Skill 1 (Bottom-Right Primary Anchor, 62x62) */}
          {slot1 && (
            <button
              type="button"
              aria-label={`Skill 1: ${slot1.name}`}
              data-testid="touch-skill-1"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.stopPropagation();
                skillHandlers[0]();
              }}
              className="touch-control pointer-events-auto absolute right-0 bottom-0 w-[62px] h-[62px] rounded-full border-2 backdrop-blur-[2px] flex flex-col items-center justify-center px-1 text-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] active:scale-95 transition-transform"
              style={
                slot1.ready
                  ? { backgroundColor: `${slot1.color}d9`, borderColor: 'rgba(255,247,237,0.9)', color: '#1c0f0a' }
                  : { backgroundColor: 'rgba(26, 13, 9, 0.72)', borderColor: 'rgba(251,146,60,0.35)', color: '#fed7aa' }
              }
            >
              {slot1.cooldown > 0 && <CooldownRing ratio={slot1.cooldownRatio} color={slot1.color} />}
              <span className="relative z-10 font-display font-extrabold text-[10px] leading-[1.1] line-clamp-2">
                {slot1.name}
              </span>
              {slot1.cooldown > 0 && (
                <span className="relative z-10 font-mono-num text-[10px] font-extrabold text-[#fef08a] leading-none mt-0.5">
                  {slot1.cooldown.toFixed(1)}s
                </span>
              )}
            </button>
          )}

          {/* Skill 2 (Arc Left of Skill 1, 58x58) */}
          {slot2 && (
            <button
              type="button"
              aria-label={`Skill 2: ${slot2.name}`}
              data-testid="touch-skill-2"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.stopPropagation();
                skillHandlers[1]();
              }}
              className="touch-control pointer-events-auto absolute right-[70px] bottom-[4px] w-[58px] h-[58px] rounded-full border-2 backdrop-blur-[2px] flex flex-col items-center justify-center px-1 text-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] active:scale-95 transition-transform"
              style={
                slot2.ready
                  ? { backgroundColor: `${slot2.color}d9`, borderColor: 'rgba(255,247,237,0.9)', color: '#1c0f0a' }
                  : { backgroundColor: 'rgba(26, 13, 9, 0.72)', borderColor: 'rgba(251,146,60,0.35)', color: '#fed7aa' }
              }
            >
              {slot2.cooldown > 0 && <CooldownRing ratio={slot2.cooldownRatio} color={slot2.color} />}
              <span className="relative z-10 font-display font-extrabold text-[9.5px] leading-[1.1] line-clamp-2">
                {slot2.name}
              </span>
              {slot2.cooldown > 0 && (
                <span className="relative z-10 font-mono-num text-[10px] font-extrabold text-[#fef08a] leading-none mt-0.5">
                  {slot2.cooldown.toFixed(1)}s
                </span>
              )}
            </button>
          )}

          {/* Dash (Arc Above Skill 1, 56x56) */}
          <button
            type="button"
            aria-label="Dash"
            data-testid="touch-dash"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.stopPropagation();
              onDash();
            }}
            className="touch-control pointer-events-auto absolute right-[2px] bottom-[70px] w-[56px] h-[56px] rounded-full border-2 backdrop-blur-[2px] flex flex-col items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] active:scale-95 transition-transform"
            style={
              hud.dashCooldown > 0
                ? { backgroundColor: 'rgba(15, 28, 42, 0.72)', borderColor: 'rgba(56,189,248,0.35)', color: '#7dd3fc' }
                : { backgroundColor: 'rgba(2, 132, 199, 0.82)', borderColor: 'rgba(224,242,254,0.9)', color: '#fff7ed' }
            }
          >
            {hud.dashCooldown > 0 && <CooldownRing ratio={hud.dashCooldownRatio} color="#38bdf8" />}
            <span className="relative z-10 font-display font-extrabold text-[11px] leading-tight">Dash</span>
            {hud.dashCooldown > 0 && (
              <span className="relative z-10 font-mono-num text-[10px] font-bold leading-none mt-0.5">
                {hud.dashCooldown.toFixed(1)}s
              </span>
            )}
          </button>

          {/* Jump (Arc Upper-Left of Skill 1, 56x56) */}
          <button
            type="button"
            aria-label="Jump"
            data-testid="touch-jump"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.stopPropagation();
              onJump();
            }}
            className="touch-control pointer-events-auto absolute right-[68px] bottom-[70px] w-[56px] h-[56px] rounded-full border-2 border-[#fed7aa]/90 bg-[#ea580c]/82 backdrop-blur-[2px] text-[#fff7ed] flex flex-col items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] active:scale-95 transition-transform"
          >
            <span className="font-display font-extrabold text-xs leading-tight">โดด</span>
            <span className="text-[9px] font-bold opacity-85 leading-none">Jump</span>
          </button>

          {/* Sprint Hold Button (Outer-Left of Thumb Arc, 56x56) */}
          <button
            type="button"
            aria-label="Hold to Sprint"
            data-testid="touch-sprint"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.stopPropagation();
              sprintPointerRef.current = e.pointerId;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              setSprintHeld(true);
              onSprintChange(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              if (sprintPointerRef.current !== e.pointerId) return;
              sprintPointerRef.current = null;
              setSprintHeld(false);
              onSprintChange(false);
            }}
            onPointerCancel={(e) => {
              e.stopPropagation();
              if (sprintPointerRef.current !== e.pointerId) return;
              sprintPointerRef.current = null;
              setSprintHeld(false);
              onSprintChange(false);
            }}
            onLostPointerCapture={(e) => {
              if (sprintPointerRef.current !== e.pointerId) return;
              sprintPointerRef.current = null;
              setSprintHeld(false);
              onSprintChange(false);
            }}
            className="touch-control pointer-events-auto absolute right-[134px] bottom-[34px] w-[56px] h-[56px] rounded-full border-2 backdrop-blur-[2px] flex flex-col items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] transition-colors"
            style={
              sprintHeld
                ? { backgroundColor: 'rgba(253, 224, 71, 0.9)', borderColor: '#fff7ed', color: '#1c0f0a' }
                : { backgroundColor: 'rgba(26, 13, 9, 0.65)', borderColor: 'rgba(255, 247, 237, 0.45)', color: '#ffedd5' }
            }
          >
            <span className="font-display font-extrabold text-xs leading-tight">วิ่ง</span>
            <span className="text-[9px] font-bold opacity-85 leading-none">Sprint</span>
          </button>

          {/* Nap Hold Button (Solo only, above Dash, 56x56) */}
          {!battle && (
            <button
              type="button"
              aria-label="Hold to Nap or Interact"
              data-testid="touch-nap"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.stopPropagation();
                napPointerRef.current = e.pointerId;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
                setNapHeld(true);
                onInteractChange(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                if (napPointerRef.current !== e.pointerId) return;
                napPointerRef.current = null;
                setNapHeld(false);
                onInteractChange(false);
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                if (napPointerRef.current !== e.pointerId) return;
                napPointerRef.current = null;
                setNapHeld(false);
                onInteractChange(false);
              }}
              onLostPointerCapture={(e) => {
                if (napPointerRef.current !== e.pointerId) return;
                napPointerRef.current = null;
                setNapHeld(false);
                onInteractChange(false);
              }}
              className="touch-control pointer-events-auto absolute right-[6px] bottom-[134px] w-[56px] h-[56px] rounded-full border-2 backdrop-blur-[2px] flex flex-col items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] transition-colors"
              style={
                napHeld
                  ? { backgroundColor: 'rgba(56, 189, 248, 0.9)', borderColor: '#fff7ed', color: '#082f49' }
                  : { backgroundColor: 'rgba(14, 24, 34, 0.72)', borderColor: 'rgba(56, 189, 248, 0.6)', color: '#e0f2fe' }
              }
            >
              <span className="font-display font-extrabold text-xs leading-tight">งีบ</span>
              <span className="text-[9px] font-bold opacity-85 leading-none">Nap</span>
            </button>
          )}
        </div>
      </div>

      <HowToPlayModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
};
