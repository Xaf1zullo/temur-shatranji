import { chooseBestAiMove, type AiDifficulty } from './aiEngine';

interface AiRequest {
  id: number;
  fen: string;
  difficulty: AiDifficulty;
}

self.onmessage = (event: MessageEvent<AiRequest>) => {
  const { id, fen, difficulty } = event.data;
  const move = chooseBestAiMove(fen, difficulty);
  self.postMessage({ id, move });
};
