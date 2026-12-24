import type { Color } from '@temur/engine';
import type { AiDifficulty } from './ai/aiEngine';
import { uz } from './i18n';

export interface Tally {
  wins: number;
  draws: number;
  losses: number;
}
export type BotResults = Record<AiDifficulty, Tally>;

const EMPTY: Tally = { wins: 0, draws: 0, losses: 0 };
const count = (n: unknown) => (Number.isInteger(n) && (n as number) > 0 ? (n as number) : 0);

export function restoreBotResults(stored: unknown): BotResults {
  const saved = (stored ?? {}) as Partial<Record<AiDifficulty, Partial<Tally>>>;
  const tally = (level: AiDifficulty): Tally => ({
    wins: count(saved[level]?.wins),
    draws: count(saved[level]?.draws),
    losses: count(saved[level]?.losses),
  });
  return { easy: tally('easy'), medium: tally('medium'), hard: tally('hard') };
}

export function addResult(
  results: BotResults,
  level: AiDifficulty,
  winner: Color | null,
  player: Color,
): BotResults {
  const key = winner === null ? 'draws' : winner === player ? 'wins' : 'losses';
  const tally = results[level] ?? EMPTY;
  return { ...results, [level]: { ...tally, [key]: tally[key] + 1 } };
}

/** Null until a game has been finished on this level */
export function describeResults(results: BotResults, level: AiDifficulty): string | null {
  const { wins, draws, losses } = results[level];
  if (wins + draws + losses === 0) return null;
  return uz.home.results
    .replace('{level}', uz.home[level])
    .replace('{wins}', String(wins))
    .replace('{draws}', String(draws))
    .replace('{losses}', String(losses));
}
