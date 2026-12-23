export type Color = 'w' | 'b';

/**
 * K   - Shoh (King)
 * PR  - Shahzoda (Prince, promoted from King's Pawn)
 * AK  - Sun'iy Shoh (Adventitious King, 3rd-stage Pawn of Pawns)
 * G   - Farzin (General / Ferz)
 * V   - Vazir (Vizier / Wazir)
 * R   - Rux (Rook)
 * N   - Ot (Knight)
 * C   - Tuya (Camel)
 * E   - Fil (Elephant)
 * D   - Dabboba (War Engine)
 * T   - Qorovul (Picket / Scout)
 * Z   - Jirafa (Giraffe)
 * P   - Piyoda (Pawn, with specific PawnKind)
 */
export type PieceType =
  | 'K'
  | 'PR'
  | 'AK'
  | 'G'
  | 'V'
  | 'R'
  | 'N'
  | 'C'
  | 'E'
  | 'D'
  | 'T'
  | 'Z'
  | 'P';

export type PromotablePieceType = Exclude<PieceType, 'K' | 'P'>;

/**
 * 11 distinct pawn subtypes corresponding to the piece they represent.
 * PP  - Pawn of Pawns
 * PD  - Pawn of Dabbabas (War Engines)
 * PC  - Pawn of Camels
 * PE  - Pawn of Elephants
 * PG  - Pawn of Generals (Ferz)
 * PK  - Pawn of Kings (promotes to Prince PR)
 * PV  - Pawn of Viziers
 * PZ  - Pawn of Giraffes
 * PT  - Pawn of Pickets
 * PN  - Pawn of Knights
 * PRK - Pawn of Rooks
 */
export type PawnKind =
  | 'PP'
  | 'PD'
  | 'PC'
  | 'PE'
  | 'PG'
  | 'PK'
  | 'PV'
  | 'PZ'
  | 'PT'
  | 'PN'
  | 'PRK';

export interface Coord {
  file: number; // 0..10 for main board (a..k); 11 for White citadel (l2); -1 for Black citadel (z9)
  rank: number; // 0..9 for main board (1..10); 1 for White citadel; 8 for Black citadel
}

/**
 * Canonical square identifier:
 * - Main board: 'a1'..'k10'
 * - White's citadel: 'l2'
 * - Black's citadel: 'z9'
 */
export type SquareId = string;

export interface Piece {
  id: string;
  color: Color;
  type: PieceType;
  pawnKind?: PawnKind;
  /**
   * Used only for Pawn of Pawns ('PP') in 'historical_3_stage':
   * 0 = initial journey toward far rank
   * 1 = after 1st far-rank fork/trap jump
   * 2 = after 2nd far-rank teleport to King's pawn start square (next arrival -> AK)
   */
  pawnStage?: 0 | 1 | 2;
  /**
   * True when Pawn of Pawns ('PP') has reached the far rank on Stage 0
   * and is resting there (immobile & immune to capture) awaiting a fork/trap jump.
   */
  restingAtEnd?: boolean;
}

export interface RuleSet {
  startingArray: 'masculine' | 'feminine';
  stalemateOutcome: 'loss' | 'draw';
  citadelRule: 'draw_with_adventitious_block' | 'draw_only' | 'disabled';
  kingSwapRule: 'once_when_checked' | 'once_anytime' | 'disabled';
  royalCheckmateRule: 'last_royal_only' | 'main_king_always';
  pawnOfPawnsVariant: 'historical_3_stage' | 'direct_adventitious' | 'promotes_to_vizier';
  bareKingRule: 'continue' | 'loss_for_bare_king';
  repetitionRule: 'threefold_draw' | 'disabled';
  fiftyMoveRule: 50 | 70 | 0;
}

export const DEFAULT_RULESET: RuleSet = {
  startingArray: 'masculine',
  stalemateOutcome: 'loss',
  citadelRule: 'draw_with_adventitious_block',
  kingSwapRule: 'once_when_checked',
  royalCheckmateRule: 'last_royal_only',
  pawnOfPawnsVariant: 'historical_3_stage',
  bareKingRule: 'continue',
  repetitionRule: 'threefold_draw',
  fiftyMoveRule: 50,
};

export type MoveKind =
  | 'normal'
  | 'capture'
  | 'promotion'
  | 'king_swap'
  | 'citadel_enter'
  | 'citadel_exchange'
  | 'pawn_of_pawns_rest'
  | 'pawn_of_pawns_jump'
  | 'pawn_of_pawns_teleport';

export interface Move {
  from: SquareId;
  to: SquareId;
  kind: MoveKind;
  captured?: Piece;
  promotionTo?: PromotablePieceType;
  /** For king_swap and citadel_exchange, the friendly piece at `to` whose square the King takes. */
  swappedPiece?: Piece;
  /**
   * For pawn_of_pawns_teleport, the far-rank square stepped onto before teleporting to `to`.
   * For citadel_exchange, the citadel that the Prince or Adventitious King at `to` is sent to.
   */
  via?: SquareId;
  notation: string;
}

export type GameStatus =
  | 'active'
  | 'checkmate'
  | 'stalemate'
  | 'draw_citadel'
  | 'draw_repetition'
  | 'draw_fifty_move'
  | 'draw_agreement'
  | 'bare_king'
  | 'resigned'
  | 'timeout';

export interface MoveRecord {
  move: Move;
  notation: string;
  fenAfter: string;
  color: Color;
  moveNumber: number;
}

export interface GameSnapshot {
  board: Map<SquareId, Piece>;
  turn: Color;
  kingSwapUsed: { w: boolean; b: boolean };
  /** Whether each side has used its one exchange in the opponent's citadel */
  citadelExchangeUsed: { w: boolean; b: boolean };
  halfMoveClock: number;
  fullMoveNumber: number;
  positionCounts: Map<string, number>;
  status: GameStatus;
  winner: Color | null;
  inCheck: Color | null;
  capturedByWhite: Piece[];
  capturedByBlack: Piece[];
}

export interface GameState extends GameSnapshot {
  rules: RuleSet;
  moveHistory: MoveRecord[];
  undoStack: GameSnapshot[];
}
