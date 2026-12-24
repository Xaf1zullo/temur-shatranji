import { chooseBestAiMove, type AiDifficulty } from './aiEngine';

interface AiRequest {
  id: number;
  fen: string;
  pastFens: string[];
  difficulty: AiDifficulty;
}

/** An instant answer would start before the player has seen their own move land */
const SHORTEST_THOUGHT_MS = 500;

self.onmessage = (event: MessageEvent<AiRequest>) => {
  const { id, fen, pastFens, difficulty } = event.data;
  const started = Date.now();
  const move = chooseBestAiMove(fen, difficulty, pastFens);
  const wait = Math.max(0, SHORTEST_THOUGHT_MS - (Date.now() - started));
  setTimeout(() => self.postMessage({ id, move }), wait);
};
