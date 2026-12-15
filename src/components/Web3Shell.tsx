import React, { useCallback, useState } from 'react';
import App from '../App';
import type { GameOverPayload } from '../game/types';
import { getAccount } from 'wagmi/actions';
import { wagmiConfig } from '../web3/config';
import { GAME_LIVE } from '../web3/contracts';
import { enterRanked } from '../web3/runs';
import { friendlyError } from '../web3/tx';
import { btnGhost, card, WalletWaitHint, withWalletWait } from './web3ui';
import { GameOverWeb3Actions, Web3Panel } from './Web3Panel';

/**
 * Wraps <App/> with the web3 layer without touching App internals:
 * - floating, collapsible Web3Panel (wallet / shop / dig / market / global leaderboard)
 * - beforeRankedStart → burns 1 bone (enterRanked)
 * - onGameOver → shows "รับ SOI" / "ส่งคะแนนแรงก์" card
 */
export const Web3Shell: React.FC = () => {
  const [payload, setPayload] = useState<GameOverPayload | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [gateMsg, setGateMsg] = useState<string | null>(null);

  const [runId, setRunId] = useState(0);
  const onGameOver = useCallback((p: GameOverPayload) => {
    setPayload(p);
    setRunId((n) => n + 1);
  }, []);

  const beforeRankedStart = useCallback(async () => {
    setGateMsg(null);
    setPayload(null);
    if (!GAME_LIVE) return true; // contracts not deployed: ranked plays locally
    if (!getAccount(wagmiConfig).address) {
      setGateMsg('แรงก์ต้องเชื่อมกระเป๋าและใช้กระดูก 1 ชิ้น');
      setPanelOpen(true);
      return false;
    }
    try {
      await withWalletWait(() => enterRanked());
      return true;
    } catch (e) {
      setGateMsg(friendlyError(e));
      return false;
    }
  }, []);

  return (
    <>
      <App onGameOver={onGameOver} beforeRankedStart={beforeRankedStart} />
      <WalletWaitHint />

      {/* top-center: HUD owns the top-right (mute/restart/pause) corner */}
      <div className="fixed top-1 left-1/2 -translate-x-1/2 z-[55] flex flex-col items-center gap-1.5 w-max max-w-[calc(100vw-1rem)]">
        <button type="button" className={btnGhost} onClick={() => setPanelOpen((v) => !v)} aria-expanded={panelOpen}>
          {panelOpen ? 'ซ่อน' : 'กระเป๋า · ร้านค้า'}
        </button>
        {panelOpen && <Web3Panel className={`${card} justify-center`} compact />}
        {gateMsg && (
          <div className={`${card} text-[12px] text-[#fca5a5] max-w-xs`} role="alert">
            {gateMsg}
            <button type="button" className="ml-2 underline" onClick={() => setGateMsg(null)}>
              ปิด
            </button>
          </div>
        )}
      </div>

      {payload && (
        <div className="fixed top-12 right-2 left-2 sm:left-auto sm:w-96 z-[56]">
          <div className={`${card} shadow-2xl`}>
            <div className="mb-2 flex items-center justify-between text-xs text-[#fed7aa]">
              <span>
                จบรอบ{payload.ranked ? 'แรงก์' : ''} · คะแนน <b className="text-[#fef08a]">{payload.score}</b>
                {payload.kills ? ` · ล้ม ${payload.kills}` : ''}
                {payload.won ? ' · ชนะ!' : ''}
              </span>
              <button type="button" className="underline" onClick={() => setPayload(null)}>
                ปิด
              </button>
            </div>
            <GameOverWeb3Actions key={runId} payload={payload} />
          </div>
        </div>
      )}
    </>
  );
};

export default Web3Shell;
