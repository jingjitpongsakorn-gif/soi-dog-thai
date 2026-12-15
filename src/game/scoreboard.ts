import type { DifficultyLevel, GameOutcome } from './types';

export interface ScoreboardEntry {
  id: string;
  playerName: string;
  difficulty: DifficultyLevel;
  score: number;
  questsCompleted: number;
  totalQuests: number;
  elapsedPlayTime: number;
  outcome: GameOutcome;
  createdAt: number;
}

export type ScoreboardMap = Record<DifficultyLevel, ScoreboardEntry[]>;

const SCOREBOARD_STORAGE_KEY = 'soi_sunset_scoreboards_v1';
const PLAYER_NAME_STORAGE_KEY = 'soi_sunset_player_name_v1';

export const DEFAULT_PLAYER_NAME = 'Somchai';
export const MAX_PLAYER_NAME_LENGTH = 16;
export const MAX_ENTRIES_PER_MODE = 5;

export function sanitizePlayerName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_PLAYER_NAME_LENGTH);
  return cleaned.length > 0 ? cleaned : DEFAULT_PLAYER_NAME;
}

export function loadPlayerName(): string {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_PLAYER_NAME;
    const stored = window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY);
    return stored ? sanitizePlayerName(stored) : DEFAULT_PLAYER_NAME;
  } catch {
    return DEFAULT_PLAYER_NAME;
  }
}

export function savePlayerName(name: string): string {
  const safe = sanitizePlayerName(name);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, safe);
    }
  } catch {
    // Ignore storage quota errors
  }
  return safe;
}

export function createEmptyScoreboards(): ScoreboardMap {
  return {
    easy: [],
    medium: [],
    hard: [],
  };
}

export function sortEntries(entries: ScoreboardEntry[]): ScoreboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.questsCompleted !== a.questsCompleted) return b.questsCompleted - a.questsCompleted;
    if (a.elapsedPlayTime !== b.elapsedPlayTime) return a.elapsedPlayTime - b.elapsedPlayTime;
    return a.createdAt - b.createdAt;
  });
}

export function loadScoreboards(): ScoreboardMap {
  const empty = createEmptyScoreboards();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return empty;
    const raw = window.localStorage.getItem(SCOREBOARD_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<Record<DifficultyLevel, ScoreboardEntry[]>>;
    for (const mode of ['easy', 'medium', 'hard'] as DifficultyLevel[]) {
      const list = parsed[mode];
      if (Array.isArray(list)) {
        empty[mode] = sortEntries(
          list.filter(
            (e): e is ScoreboardEntry =>
              Boolean(e) &&
              typeof e.id === 'string' &&
              typeof e.playerName === 'string' &&
              typeof e.score === 'number' &&
              Number.isFinite(e.score),
          ),
        ).slice(0, MAX_ENTRIES_PER_MODE);
      }
    }
    return empty;
  } catch {
    return empty;
  }
}

export function saveScoreboards(boards: ScoreboardMap): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SCOREBOARD_STORAGE_KEY, JSON.stringify(boards));
  } catch {
    // Ignore storage quota errors
  }
}

export function insertScoreEntry(
  boards: ScoreboardMap,
  input: Omit<ScoreboardEntry, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
): { boards: ScoreboardMap; rank: number | null; entry: ScoreboardEntry } {
  const entry: ScoreboardEntry = {
    ...input,
    playerName: sanitizePlayerName(input.playerName),
    score: Math.max(0, Math.round(input.score)),
    id: input.id ?? `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: input.createdAt ?? Date.now(),
  };

  const nextList = sortEntries([...boards[entry.difficulty], entry]).slice(0, MAX_ENTRIES_PER_MODE);
  const rankIdx = nextList.findIndex((item) => item.id === entry.id);

  const nextBoards: ScoreboardMap = {
    easy: entry.difficulty === 'easy' ? nextList : [...boards.easy],
    medium: entry.difficulty === 'medium' ? nextList : [...boards.medium],
    hard: entry.difficulty === 'hard' ? nextList : [...boards.hard],
  };

  return {
    boards: nextBoards,
    rank: rankIdx >= 0 ? rankIdx + 1 : null,
    entry,
  };
}

export function recordScoreToStorage(
  input: Omit<ScoreboardEntry, 'id' | 'createdAt'>,
): { boards: ScoreboardMap; rank: number | null; entry: ScoreboardEntry } {
  const current = loadScoreboards();
  const result = insertScoreEntry(current, input);
  saveScoreboards(result.boards);
  return result;
}

export function getBestScoreForDifficulty(
  boards: ScoreboardMap,
  difficulty: DifficultyLevel,
): number {
  const top = boards[difficulty][0];
  return top ? top.score : 0;
}
