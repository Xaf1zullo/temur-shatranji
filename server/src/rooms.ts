import type { WebSocket } from 'ws';
import {
  DEFAULT_RULESET,
  TamerlaneGame,
  type Color,
  type GameStatus,
  type MoveRecord,
  type RuleSet,
  type SquareId,
} from '@temur/engine';
import type { GameDatabase, GameRow, TimeControl, UserRecord } from './db.js';

export interface SerializedPlayerInfo {
  id: string;
  firstName: string;
  username: string | null;
  elo: number;
  photoUrl: string | null;
}

export interface SerializedRoomState {
  gameId: string;
  inviteCode: string;
  status: 'waiting' | GameStatus;
  turn: Color;
  winner: Color | null;
  inCheck: Color | null;
  fen: string;
  timeControl: TimeControl;
  whiteMs: number;
  blackMs: number;
  incrementMs: number;
  lastTickAt: number;
  whitePlayer: SerializedPlayerInfo | null;
  blackPlayer: SerializedPlayerInfo | null;
  drawOfferBy: Color | null;
  kingSwapUsed: { w: boolean; b: boolean };
  moveHistory: Array<{
    from: string;
    to: string;
    kind: string;
    notation: string;
    color: Color;
    moveNumber: number;
    promotionTo?: string;
  }>;
  rules: RuleSet;
}

interface ActiveRoom {
  gameId: string;
  game: TamerlaneGame;
  row: GameRow;
  whiteMs: number;
  blackMs: number;
  lastTickAt: number;
  drawOfferBy: Color | null;
  sockets: Map<string, Set<WebSocket>>; // userId -> sockets
  abandonmentTimers: Map<string, NodeJS.Timeout>;
}

interface QueueEntry {
  userId: string;
  elo: number;
  timeControl: TimeControl;
  joinedAt: number;
}

export class GameRoomManager {
  private rooms = new Map<string, ActiveRoom>();
  private userSockets = new Map<string, Set<WebSocket>>();
  private queues = new Map<TimeControl, QueueEntry[]>([
    ['3+2', []],
    ['5+3', []],
    ['10+0', []],
  ]);
  private clockInterval: NodeJS.Timeout;
  private abandonmentTimeoutMs: number;

  constructor(
    private db: GameDatabase,
    options: { abandonmentTimeoutMs?: number; clockTickMs?: number } = {},
  ) {
    this.abandonmentTimeoutMs = options.abandonmentTimeoutMs ?? 60_000;
    const clockTickMs = options.clockTickMs ?? 1_000;
    this.clockInterval = setInterval(() => this.sweepClocks(), clockTickMs);
  }

  destroy(): void {
    clearInterval(this.clockInterval);
    for (const room of this.rooms.values()) {
      for (const t of room.abandonmentTimers.values()) {
        clearTimeout(t);
      }
    }
    this.rooms.clear();
  }

  registerSocket(userId: string, ws: WebSocket): void {
    let set = this.userSockets.get(userId);
    if (!set) {
      set = new Set();
      this.userSockets.set(userId, set);
    }
    set.add(ws);
  }

  unregisterSocket(userId: string, ws: WebSocket): void {
    const set = this.userSockets.get(userId);
    if (set) {
      set.delete(ws);
      if (set.size === 0) {
        this.userSockets.delete(userId);
        this.leaveQueue(userId);
      }
    }

    for (const room of this.rooms.values()) {
      const roomSockets = room.sockets.get(userId);
      if (roomSockets) {
        roomSockets.delete(ws);
        if (roomSockets.size === 0) {
          room.sockets.delete(userId);
          this.scheduleAbandonment(room, userId);
        }
      }
    }
  }

  private sendToUser(userId: string, payload: unknown): void {
    const sockets = this.userSockets.get(userId);
    if (!sockets) return;
    const msg = JSON.stringify(payload);
    for (const ws of sockets) {
      if (ws.readyState === 1) ws.send(msg);
    }
  }

  private broadcastRoom(room: ActiveRoom, payload: unknown): void {
    const msg = JSON.stringify(payload);
    const sent = new Set<WebSocket>();
    for (const set of room.sockets.values()) {
      for (const ws of set) {
        if (ws.readyState === 1 && !sent.has(ws)) {
          sent.add(ws);
          ws.send(msg);
        }
      }
    }
  }

  private loadOrGetRoom(gameId: string): ActiveRoom | null {
    const existing = this.rooms.get(gameId);
    if (existing) return existing;

    const row = this.db.getGameById(gameId);
    if (!row) return null;

    const rules = { ...DEFAULT_RULESET, ...(JSON.parse(row.rulesJson) as Partial<RuleSet>) };
    const game = TamerlaneGame.fromFEN(row.fen, rules);
    const savedMoves = JSON.parse(row.movesJson) as SerializedRoomState['moveHistory'];
    // Restore moveHistory summaries for UI display
    if (savedMoves.length > 0 && game.getState().moveHistory.length === 0) {
      const internal = game.getState();
      internal.moveHistory = savedMoves.map(
        (m) =>
          ({
            move: {
              from: m.from,
              to: m.to,
              kind: m.kind as MoveRecord['move']['kind'],
              notation: m.notation,
              promotionTo: m.promotionTo as MoveRecord['move']['promotionTo'],
            },
            notation: m.notation,
            fenAfter: row.fen,
            color: m.color,
            moveNumber: m.moveNumber,
          }) satisfies MoveRecord,
      );
    }

    if (row.status !== 'waiting' && row.status !== 'active') {
      game.getState().status = row.status;
      game.getState().winner = row.winnerColor;
    }

    const room: ActiveRoom = {
      gameId: row.id,
      game,
      row,
      whiteMs: row.whiteMs,
      blackMs: row.blackMs,
      lastTickAt: Date.now(),
      drawOfferBy: null,
      sockets: new Map(),
      abandonmentTimers: new Map(),
    };
    this.rooms.set(gameId, room);
    return room;
  }

  private toPlayerInfo(user: UserRecord | null): SerializedPlayerInfo | null {
    if (!user) return null;
    return {
      id: user.id,
      firstName: user.firstName,
      username: user.username,
      elo: user.elo,
      photoUrl: user.photoUrl,
    };
  }

  serializeRoom(room: ActiveRoom): SerializedRoomState {
    const gs = room.game.getState();
    const whiteUser = room.row.whiteId ? this.db.getUserById(room.row.whiteId) : null;
    const blackUser = room.row.blackId ? this.db.getUserById(room.row.blackId) : null;

    let whiteMs = room.whiteMs;
    let blackMs = room.blackMs;
    if (room.row.status === 'active' && gs.status === 'active' && gs.moveHistory.length > 0) {
      const elapsed = Math.max(0, Date.now() - room.lastTickAt);
      if (gs.turn === 'w') whiteMs = Math.max(0, whiteMs - elapsed);
      else blackMs = Math.max(0, blackMs - elapsed);
    }

    return {
      gameId: room.gameId,
      inviteCode: room.row.inviteCode,
      status: room.row.status === 'waiting' ? 'waiting' : gs.status,
      turn: gs.turn,
      winner: gs.winner,
      inCheck: gs.inCheck,
      fen: room.game.toFEN(),
      timeControl: room.row.timeControl,
      whiteMs,
      blackMs,
      incrementMs: room.row.incrementMs,
      lastTickAt: Date.now(),
      whitePlayer: this.toPlayerInfo(whiteUser),
      blackPlayer: this.toPlayerInfo(blackUser),
      drawOfferBy: room.drawOfferBy,
      kingSwapUsed: { ...gs.kingSwapUsed },
      moveHistory: gs.moveHistory.map((m) => ({
        from: m.move.from,
        to: m.move.to,
        kind: m.move.kind,
        notation: m.notation,
        color: m.color,
        moveNumber: m.moveNumber,
        promotionTo: m.move.promotionTo,
      })),
      rules: gs.rules,
    };
  }

  createPrivateGame(creatorId: string, timeControl: TimeControl, preferredColor?: Color): SerializedRoomState {
    const game = new TamerlaneGame();
    const color = preferredColor ?? 'w';
    const row = this.db.createGame({
      whiteId: color === 'w' ? creatorId : null,
      blackId: color === 'b' ? creatorId : null,
      timeControl,
      fen: game.toFEN(),
      rules: game.getState().rules,
      status: 'waiting',
    });
    const room = this.loadOrGetRoom(row.id)!;
    return this.serializeRoom(room);
  }

  getRoomState(gameId: string): SerializedRoomState | null {
    const room = this.loadOrGetRoom(gameId);
    return room ? this.serializeRoom(room) : null;
  }

  joinGameById(gameId: string, userId: string): SerializedRoomState {
    const room = this.loadOrGetRoom(gameId);
    if (!room) throw new Error('Game not found');

    if (room.row.status === 'waiting') {
      if (room.row.whiteId !== userId && room.row.blackId !== userId) {
        const secondColor: Color = room.row.whiteId === null ? 'w' : 'b';
        room.row = this.db.assignSecondPlayer(gameId, secondColor, userId);
        room.lastTickAt = Date.now();
      }
    }

    const serialized = this.serializeRoom(room);
    this.broadcastRoom(room, { type: 'game:state', state: serialized });
    return serialized;
  }

  subscribeToRoom(gameId: string, userId: string, ws: WebSocket): SerializedRoomState {
    const room = this.loadOrGetRoom(gameId);
    if (!room) throw new Error('Game not found');

    // Auto-join if waiting and user is new visitor
    if (room.row.status === 'waiting' && room.row.whiteId !== userId && room.row.blackId !== userId) {
      const secondColor: Color = room.row.whiteId === null ? 'w' : 'b';
      room.row = this.db.assignSecondPlayer(gameId, secondColor, userId);
      room.lastTickAt = Date.now();
    }

    let set = room.sockets.get(userId);
    if (!set) {
      set = new Set();
      room.sockets.set(userId, set);
    }
    set.add(ws);

    const timer = room.abandonmentTimers.get(userId);
    if (timer) {
      clearTimeout(timer);
      room.abandonmentTimers.delete(userId);
    }

    const serialized = this.serializeRoom(room);
    this.broadcastRoom(room, { type: 'game:state', state: serialized });
    return serialized;
  }

  getPlayerColor(room: ActiveRoom, userId: string): Color | null {
    if (room.row.whiteId === userId) return 'w';
    if (room.row.blackId === userId) return 'b';
    return null;
  }

  handleMove(
    gameId: string,
    userId: string,
    moveInput: { from: SquareId; to: SquareId; kind?: string },
  ): SerializedRoomState {
    const room = this.loadOrGetRoom(gameId);
    if (!room) throw new Error('Game not found');
    if (room.row.status !== 'active') throw new Error('Game is not active');

    const playerColor = this.getPlayerColor(room, userId);
    if (!playerColor) throw new Error('You are not a player in this game');

    const gs = room.game.getState();
    if (gs.status !== 'active') throw new Error('Game already finished');
    if (gs.turn !== playerColor) throw new Error('Not your turn');

    // Update active player's clock before applying move (clock starts after 1st move)
    const now = Date.now();
    if (gs.moveHistory.length > 0) {
      const elapsed = Math.max(0, now - room.lastTickAt);
      if (playerColor === 'w') {
        room.whiteMs -= elapsed;
        if (room.whiteMs <= 0) {
          room.whiteMs = 0;
          return this.finishRoom(room, 'timeout', 'b');
        }
      } else {
        room.blackMs -= elapsed;
        if (room.blackMs <= 0) {
          room.blackMs = 0;
          return this.finishRoom(room, 'timeout', 'w');
        }
      }
    }

    // Validate and apply via @temur/engine
    const nextState = room.game.makeMove({
      from: moveInput.from,
      to: moveInput.to,
      ...(moveInput.kind ? { kind: moveInput.kind as MoveRecord['move']['kind'] } : {}),
    });

    // Apply increment after legal move
    if (gs.moveHistory.length > 0 || playerColor === 'w') {
      if (playerColor === 'w') room.whiteMs += room.row.incrementMs;
      else room.blackMs += room.row.incrementMs;
    }
    room.lastTickAt = now;
    room.drawOfferBy = null;

    if (nextState.status !== 'active') {
      return this.finishRoom(room, nextState.status, nextState.winner);
    }

    const serialized = this.serializeRoom(room);
    this.db.updateGameProgress({
      gameId: room.gameId,
      fen: serialized.fen,
      movesJson: JSON.stringify(serialized.moveHistory),
      whiteMs: room.whiteMs,
      blackMs: room.blackMs,
    });
    this.broadcastRoom(room, { type: 'game:state', state: serialized });
    return serialized;
  }

  handleResign(gameId: string, userId: string): SerializedRoomState {
    const room = this.loadOrGetRoom(gameId);
    if (!room) throw new Error('Game not found');
    const color = this.getPlayerColor(room, userId);
    if (!color) throw new Error('Not a player in this game');
    if (room.game.getState().status !== 'active') throw new Error('Game already finished');

    const next = room.game.resign(color);
    return this.finishRoom(room, next.status, next.winner);
  }

  handleDrawOffer(gameId: string, userId: string): void {
    const room = this.loadOrGetRoom(gameId);
    if (!room) throw new Error('Game not found');
    const color = this.getPlayerColor(room, userId);
    if (!color) throw new Error('Not a player in this game');
    if (room.game.getState().status !== 'active') throw new Error('Game already finished');

    room.drawOfferBy = color;
    this.broadcastRoom(room, { type: 'game:draw_offered', by: color });
  }

  handleDrawResponse(gameId: string, userId: string, accept: boolean): void {
    const room = this.loadOrGetRoom(gameId);
    if (!room) throw new Error('Game not found');
    const color = this.getPlayerColor(room, userId);
    if (!color) throw new Error('Not a player in this game');
    if (!room.drawOfferBy || room.drawOfferBy === color) {
      throw new Error('No pending draw offer from opponent');
    }

    if (accept) {
      const next = room.game.drawByAgreement();
      this.finishRoom(room, next.status, next.winner);
    } else {
      room.drawOfferBy = null;
      this.broadcastRoom(room, { type: 'game:draw_declined', by: color });
    }
  }

  joinQueue(user: UserRecord, timeControl: TimeControl): { matchedGameId?: string } {
    this.leaveQueue(user.id);
    const queue = this.queues.get(timeControl)!;

    if (queue.length > 0) {
      // Pick closest ELO opponent
      queue.sort((a, b) => Math.abs(a.elo - user.elo) - Math.abs(b.elo - user.elo));
      const opponent = queue.shift()!;
      if (opponent.userId !== user.id) {
        const whiteFirst = Math.random() < 0.5;
        const whiteId = whiteFirst ? user.id : opponent.userId;
        const blackId = whiteFirst ? opponent.userId : user.id;

        const game = new TamerlaneGame();
        const row = this.db.createGame({
          whiteId,
          blackId,
          timeControl,
          fen: game.toFEN(),
          rules: game.getState().rules,
          status: 'active',
        });
        this.loadOrGetRoom(row.id);

        this.sendToUser(whiteId, { type: 'matchmaking:matched', gameId: row.id, color: 'w' });
        this.sendToUser(blackId, { type: 'matchmaking:matched', gameId: row.id, color: 'b' });
        return { matchedGameId: row.id };
      }
    }

    queue.push({ userId: user.id, elo: user.elo, timeControl, joinedAt: Date.now() });
    this.sendToUser(user.id, { type: 'queue:status', waiting: true, timeControl });
    return {};
  }

  leaveQueue(userId: string): void {
    for (const [tc, queue] of this.queues.entries()) {
      const idx = queue.findIndex((e) => e.userId === userId);
      if (idx !== -1) {
        queue.splice(idx, 1);
        this.sendToUser(userId, { type: 'queue:status', waiting: false, timeControl: tc });
      }
    }
  }

  private scheduleAbandonment(room: ActiveRoom, userId: string): void {
    if (room.row.status !== 'active' || room.game.getState().status !== 'active') return;
    const color = this.getPlayerColor(room, userId);
    if (!color) return;

    const existing = room.abandonmentTimers.get(userId);
    if (existing) clearTimeout(existing);

    const timer = setTimeout(() => {
      room.abandonmentTimers.delete(userId);
      if (room.game.getState().status === 'active' && !room.sockets.has(userId)) {
        const next = room.game.resign(color);
        this.finishRoom(room, next.status, next.winner);
      }
    }, this.abandonmentTimeoutMs);
    room.abandonmentTimers.set(userId, timer);
  }

  private sweepClocks(): void {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      const gs = room.game.getState();
      if (room.row.status !== 'active' || gs.status !== 'active') continue;
      if (gs.moveHistory.length === 0) continue;

      const elapsed = Math.max(0, now - room.lastTickAt);
      if (gs.turn === 'w' && room.whiteMs - elapsed <= 0) {
        room.whiteMs = 0;
        const next = room.game.timeout('w');
        this.finishRoom(room, next.status, next.winner);
      } else if (gs.turn === 'b' && room.blackMs - elapsed <= 0) {
        room.blackMs = 0;
        const next = room.game.timeout('b');
        this.finishRoom(room, next.status, next.winner);
      }
    }
  }

  private finishRoom(
    room: ActiveRoom,
    status: GameStatus,
    winner: Color | null,
  ): SerializedRoomState {
    for (const timer of room.abandonmentTimers.values()) {
      clearTimeout(timer);
    }
    room.abandonmentTimers.clear();
    room.drawOfferBy = null;

    const gs = room.game.getState();
    gs.status = status;
    gs.winner = winner;
    room.row.status = status;
    room.row.winnerColor = winner;

    const serialized = this.serializeRoom(room);
    const { whiteElo, blackElo } = this.db.finishGameAndUpdateElo({
      gameId: room.gameId,
      status,
      winnerColor: winner,
      fen: serialized.fen,
      movesJson: JSON.stringify(serialized.moveHistory),
      whiteMs: room.whiteMs,
      blackMs: room.blackMs,
    });

    this.broadcastRoom(room, { type: 'game:state', state: serialized });
    this.broadcastRoom(room, {
      type: 'game:ended',
      status,
      winner,
      whiteElo,
      blackElo,
    });
    return serialized;
  }
}
