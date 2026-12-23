import { oppositeColor } from './coords.js';
import { boardPositionKey, fromFEN, toFEN } from './fen.js';
import { applyMove, generateLegalMoves, isSideInCheck, undoMove } from './movegen.js';
import { createInitialBoard, createSnapshot } from './setup.js';
import type { Color, GameState, Move, RuleSet, SquareId } from './types.js';
import { DEFAULT_RULESET } from './types.js';

export function createInitialGameState(customRules: Partial<RuleSet> = {}): GameState {
  const rules: RuleSet = { ...DEFAULT_RULESET, ...customRules };
  const board = createInitialBoard(rules);
  const snapshot = createSnapshot(board, {
    turn: 'w',
    kingSwapUsed: { w: false, b: false },
    halfMoveClock: 0,
    fullMoveNumber: 1,
  });
  const key = boardPositionKey(snapshot);
  snapshot.positionCounts.set(key, 1);
  snapshot.inCheck = isSideInCheck(snapshot.board, 'w', rules) ? 'w' : null;
  return {
    ...snapshot,
    rules,
    moveHistory: [],
    undoStack: [],
  };
}

export class TamerlaneGame {
  private state: GameState;

  constructor(initialState?: GameState | Partial<RuleSet>) {
    if (initialState && 'board' in initialState) {
      this.state = initialState;
      if (this.state.positionCounts.size === 0) {
        this.state.positionCounts.set(boardPositionKey(this.state), 1);
      }
    } else {
      this.state = createInitialGameState(initialState as Partial<RuleSet> | undefined);
    }
  }

  static fromFEN(fen: string, rules?: Partial<RuleSet>): TamerlaneGame {
    const parsed = fromFEN(fen, rules);
    parsed.inCheck = isSideInCheck(parsed.board, parsed.turn, parsed.rules) ? parsed.turn : null;
    return new TamerlaneGame(parsed);
  }

  getState(): GameState {
    return this.state;
  }

  getLegalMoves(from?: SquareId): Move[] {
    const all = generateLegalMoves(this.state);
    if (!from) return all;
    return all.filter((m) => m.from === from);
  }

  makeMove(candidate: Move | { from: SquareId; to: SquareId }): GameState {
    this.state = applyMove(this.state, candidate);
    return this.state;
  }

  undo(): GameState {
    this.state = undoMove(this.state);
    return this.state;
  }

  resign(color: Color): GameState {
    if (this.state.status !== 'active') return this.state;
    this.state = {
      ...this.state,
      status: 'resigned',
      winner: oppositeColor(color),
    };
    return this.state;
  }

  drawByAgreement(): GameState {
    if (this.state.status !== 'active') return this.state;
    this.state = {
      ...this.state,
      status: 'draw_agreement',
      winner: null,
    };
    return this.state;
  }

  timeout(loser: Color): GameState {
    if (this.state.status !== 'active') return this.state;
    this.state = {
      ...this.state,
      status: 'timeout',
      winner: oppositeColor(loser),
    };
    return this.state;
  }

  toFEN(): string {
    return toFEN(this.state);
  }
}
