import type { DifficultyLevel, GamePhase } from './types';

export const STEPS_PER_LOOP = 64; // 4 bars of 16th notes

// MIDI note number to Hz (pure helper, 0 = rest)
export function midiToFreq(midi: number): number {
  if (midi <= 0) return 0;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// MIDI note constants for bright C-major / Thai pentatonic sunset arcade groove
const _ = 0;
const C3 = 48, D3 = 50, E3 = 52, F3 = 53, G3 = 55, A3 = 57, B3 = 59;
const C4 = 60, D4 = 62, E4 = 64, F4 = 65, G4 = 67, A4 = 69, B4 = 71;
const C5 = 72, D5 = 74, E5 = 76, G5 = 79, A5 = 81;

/**
 * 64-step Pixel Arcade Lead Melody (Square wave)
 * Upbeat, joyful Bangkok sunset pentatonic chiptune hook (A-A'-B-C phrasing).
 */
export const LEAD_PATTERN: readonly number[] = [
  // Bar 1 (C major — bouncy soi trot)
  E5, _, G5, _, A5, _, G5, _, E5, D5, C5, _, D5, _, E5, _,
  // Bar 2 (G -> Am — playful leap)
  G5, _, E5, _, D5, _, C5, _, D5, _, E5, G5, A5, _, _, _,
  // Bar 3 (F -> C — warm sunset refrain)
  A5, _, G5, _, E5, _, C5, _, D5, E5, G5, _, E5, _, D5, _,
  // Bar 4 (Dm -> G7 -> turnaround)
  C5, _, D5, _, E5, _, G5, _, A5, _, G5, E5, D5, _, C5, _,
];

/**
 * 64-step Harmony / 8-bit Arpeggio Sparkle (Soft Square wave)
 */
export const ARP_PATTERN: readonly number[] = [
  // Bar 1 (C)
  C4, E4, G4, E4, C4, E4, G4, E4, C4, E4, G4, E4, C4, E4, G4, E4,
  // Bar 2 (G -> Am)
  B3, D4, G4, D4, B3, D4, G4, D4, C4, E4, A4, E4, C4, E4, A4, E4,
  // Bar 3 (F -> C)
  C4, F4, A4, F4, C4, F4, A4, F4, C4, E4, G4, E4, C4, E4, G4, E4,
  // Bar 4 (Dm -> G7)
  D4, F4, A4, F4, D4, F4, A4, F4, B3, D4, G4, F4, D4, G4, B4, G4,
];

/**
 * 64-step Arcade Bassline (Triangle wave)
 */
export const BASS_PATTERN: readonly number[] = [
  // Bar 1 (C)
  C3, _, C3, _, G3, _, C3, _, C3, _, G3, _, E3, _, G3, _,
  // Bar 2 (G -> Am)
  G3, _, D3, _, G3, _, B3, _, A3, _, E3, _, A3, _, E3, _,
  // Bar 3 (F -> C)
  F3, _, C3, _, F3, _, A3, _, C3, _, G3, _, C3, _, E3, _,
  // Bar 4 (Dm -> G)
  D3, _, A3, _, D3, _, F3, _, G3, _, D3, _, G3, _, B3, _,
];

export type DrumHit = 0 | 1 | 2 | 3; // 0 = rest, 1 = kick, 2 = snare, 3 = hi-hat

/**
 * 64-step Chiptune Drum Pattern (Kick / Snare / Hi-hat)
 */
export const DRUM_PATTERN: readonly DrumHit[] = [
  1, 3, 3, 3, 2, 3, 1, 3, 1, 3, 3, 1, 2, 3, 3, 3,
  1, 3, 3, 3, 2, 3, 1, 3, 1, 3, 3, 3, 2, 3, 2, 3,
  1, 3, 3, 3, 2, 3, 1, 3, 1, 3, 3, 1, 2, 3, 3, 3,
  1, 3, 1, 3, 2, 3, 1, 3, 1, 3, 2, 3, 2, 1, 2, 3,
];

/**
 * Computes arcade BGM tempo (BPM) from game phase & difficulty level.
 */
export function getBgmTempo(phase: GamePhase, difficulty: DifficultyLevel): number {
  if (phase === 'title') return 120;
  switch (difficulty) {
    case 'easy':
      return 134;
    case 'medium':
      return 146;
    case 'hard':
      return 158;
  }
}

/**
 * Returns step duration in seconds for a 16th-note grid at the given BPM.
 */
export function getStepDurationSec(bpm: number): number {
  const safeBpm = Math.max(60, Math.min(240, bpm));
  return 60 / safeBpm / 4;
}
