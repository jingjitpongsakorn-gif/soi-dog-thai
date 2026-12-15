import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BREEDS, type BreedId } from '../game/stats';
import { STARTER_POOL } from '../game/starter';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const ODDS = Math.round(100 / STARTER_POOL.length);

/** First-open "who's your starter dog?" roll. The result is decided by the caller and only revealed here. */
export const StarterRevealModal: React.FC<{ result: BreedId; onDone: () => void }> = ({ result, onDone }) => {
  const [shown, setShown] = useState<BreedId>(STARTER_POOL[0]);
  const [revealed, setRevealed] = useState(false);
  const [rolling, setRolling] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const roll = () => {
    if (rolling || revealed) return;
    setRolling(true);
    // flip between the candidates, slowing down, then land on the real result
    let delay = 70;
    let at = 0;
    for (let i = 0; i < 14; i++) {
      at += delay;
      delay = Math.round(delay * 1.18);
      const b = STARTER_POOL[i % STARTER_POOL.length];
      timers.current.push(window.setTimeout(() => setShown(b), at));
    }
    timers.current.push(
      window.setTimeout(() => {
        setShown(result);
        setRevealed(true);
        setRolling(false);
      }, at + delay),
    );
  };

  const b = BREEDS[shown];
  const lucky = revealed && result === 4;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] pointer-events-auto flex items-center justify-center bg-black/80 p-3"
      role="dialog"
      aria-modal="true"
      aria-label="สุ่มหมาตัวแรก"
    >
      <div className="w-full max-w-sm rounded-2xl border border-[#fb923c]/50 bg-[#1b0d09] p-5 text-center text-[#fff7ed] shadow-2xl">
        <p className="text-xs font-bold tracking-wide text-[#fdba74]">ยินดีต้อนรับสู่ซอย!</p>
        <h2 className="mt-1 font-display text-xl font-extrabold text-[#fef08a]">สุ่มหมาตัวแรกของคุณ</h2>

        <div
          className={`mx-auto mt-4 flex h-32 w-32 items-center justify-center rounded-full border-4 text-6xl transition-transform duration-150 ${
            rolling ? 'scale-95' : revealed ? 'scale-110' : ''
          } ${lucky ? 'border-[#fde047] shadow-[0_0_40px_rgba(253,224,71,0.6)]' : 'border-[#fb923c]/60'}`}
          style={{ backgroundColor: hex(b.color) }}
          aria-live="polite"
        >
          <span aria-hidden>{revealed ? '🐕' : '❔'}</span>
        </div>

        <p className="mt-3 text-2xl font-extrabold">{revealed || rolling ? b.name : '???'}</p>
        <p className="text-xs text-[#fdba74]">{revealed || rolling ? b.nameEn : 'กดสุ่มเพื่อดูว่าได้น้องตัวไหน'}</p>

        {revealed && (
          <div className="mt-3 rounded-lg border border-[#fb923c]/25 bg-[#26120c] p-2 text-xs">
            <p>
              SPD <b>{b.spd}</b> · END <b>{b.end}</b> · PWR <b>{b.pwr}</b>
            </p>
            <p className="mt-0.5 text-[#fde68a]">{b.perk}</p>
            <p className="mt-1.5 text-[11px] text-[#fdba74]">
              {lucky
                ? 'โชคดี! ปลดล็อกโกลเด้นถาวรสำหรับ Solo / Battle · ไอ้ด่างก็ยังใช้ได้ (ตัวหลักของ Ranked)'
                : 'ไอ้ด่างคือตัวหลักของ Ranked · พันธุ์อื่นหาได้จากร้านค้าหรือการขุด'}
            </p>
          </div>
        )}

        <div className="mt-4">
          {revealed ? (
            <button
              type="button"
              onClick={onDone}
              className="w-full rounded-lg border border-[#fef08a] bg-[#fb923c] px-4 py-2.5 text-sm font-extrabold text-[#1c0f0a] hover:bg-[#fdba74] cursor-pointer"
            >
              รับน้องเข้าซอย
            </button>
          ) : (
            <button
              type="button"
              onClick={roll}
              disabled={rolling}
              className="w-full rounded-lg border border-[#fef08a] bg-[#fb923c] px-4 py-2.5 text-sm font-extrabold text-[#1c0f0a] hover:bg-[#fdba74] cursor-pointer disabled:opacity-60"
            >
              {rolling ? 'กำลังสุ่ม…' : 'สุ่มเลย!'}
            </button>
          )}
        </div>
        <p className="mt-2 text-[10px] text-[#fdba74]/70">
          โอกาส: {STARTER_POOL.map((id) => `${BREEDS[id].name} ${ODDS}%`).join(' · ')} · สุ่มได้ครั้งเดียวต่อเครื่อง
        </p>
      </div>
    </div>,
    document.body,
  );
};

export default StarterRevealModal;
