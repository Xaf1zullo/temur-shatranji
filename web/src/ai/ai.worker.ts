import type { Move } from '@temur/engine';
import { chooseBestAiMove, type AiDifficulty } from './aiEngine';
import { findMistake, type Mistake, type ReviewRequest } from './review';

export interface MoveRequest {
  type: 'move';
  id: number;
  fen: string;
  pastFens: string[];
  difficulty: AiDifficulty;
  /** Shortens the thinking time of the hard level */
  timeMs?: number;
}

/** `stop` ends a review that nobody is waiting for any more */
export type WorkerRequest =
  | MoveRequest
  | (ReviewRequest & { type: 'review'; id: number })
  | { type: 'stop'; id: number };

export type WorkerAnswer =
  | { type: 'move'; id: number; move: Move | null }
  | { type: 'progress'; id: number; done: number }
  | { type: 'mistake'; id: number; mistake: Mistake | null };

/** An instant answer would start before the player has seen their own move land */
const SHORTEST_THOUGHT_MS = 500;

const answer = (message: WorkerAnswer) => self.postMessage(message);
let latestId = 0;

function chooseMove({ id, fen, difficulty, pastFens, timeMs }: MoveRequest): void {
  const started = Date.now();
  const move = chooseBestAiMove(fen, difficulty, pastFens, timeMs ? { timeMs } : {});
  const wait = Math.max(0, SHORTEST_THOUGHT_MS - (Date.now() - started));
  setTimeout(() => answer({ type: 'move', id, move }), wait);
}

/** Works in short steps, so that a new request (the next game's first move) need not wait for it */
function review(id: number, request: ReviewRequest): void {
  const work = findMistake(request);
  const step = () => {
    if (id !== latestId) return;
    const next = work.next();
    if (next.done) {
      answer({ type: 'mistake', id, mistake: next.value });
    } else {
      answer({ type: 'progress', id, done: next.value });
      setTimeout(step, 0);
    }
  };
  step();
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  latestId = request.id;
  if (request.type === 'review') review(request.id, request);
  else if (request.type === 'move') chooseMove(request);
};
