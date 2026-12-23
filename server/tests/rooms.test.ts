import { afterEach, describe, expect, it } from 'vitest';
import type { WebSocket } from 'ws';
import { GameDatabase, RATED_GAMES_PER_PAIR_A_DAY } from '../src/db.js';
import { GameRoomManager } from '../src/rooms.js';

type Msg = Record<string, any>;

function fakeSocket() {
  const inbox: Msg[] = [];
  const ws = { readyState: 1, send: (raw: string) => inbox.push(JSON.parse(raw) as Msg) } as unknown as WebSocket;
  return { ws, inbox, of: (type: string) => inbox.filter((m) => m.type === type) };
}

describe('GameRoomManager', () => {
  const cleanup: Array<() => void> = [];
  afterEach(() => cleanup.splice(0).forEach((fn) => fn()));

  const setup = (options: { clockTickMs?: number } = {}) => {
    const db = new GameDatabase();
    const open = (opts = options) => {
      const manager = new GameRoomManager(db, { clockTickMs: 60_000, ...opts });
      cleanup.push(() => manager.destroy());
      return manager;
    };
    const white = db.upsertUser({ telegramId: 1, firstName: 'Ali' });
    const black = db.upsertUser({ telegramId: 2, firstName: 'Vali' });
    const rooms = open();
    const [w, b] = [fakeSocket(), fakeSocket()];
    const start = (manager = rooms) => {
      const { gameId } = manager.createPrivateGame(white.id, '5+3', 'w');
      manager.subscribeToRoom(gameId, white.id, w.ws);
      manager.subscribeToRoom(gameId, black.id, b.ws);
      return gameId;
    };
    rooms.registerSocket(white.id, w.ws);
    rooms.registerSocket(black.id, b.ws);
    return { db, open, rooms, white, black, w, b, start };
  };

  it('continues a game after a restart with its captures and repetitions', () => {
    const { rooms, open, white, black, start } = setup();
    const id = start();
    const play = (manager: GameRoomManager, moves: string[]) =>
      moves.map((m, i) => {
        const [from, to] = m.split('-') as [string, string];
        return manager.handleMove(id, i % 2 === 0 ? white.id : black.id, { from, to });
      });
    // A capture, then the position after it is seen twice
    const before = play(rooms, ['b2-c4', 'e8-e7', 'c4-d6', 'k8-k7', 'd6-c8', 'b9-c7', 'c8-d6', 'c7-b9', 'd6-c8', 'b9-c7']);
    rooms.destroy();

    const restarted = open();
    const state = restarted.getRoomState(id)!;
    expect(state.captured.w).toHaveLength(1);
    expect(state.captured).toEqual(before.at(-1)!.captured);
    expect(state.status).toBe('active');
    const after = play(restarted, ['c8-d6', 'c7-b9', 'd6-c8']);
    expect(after.at(-1)!.status).toBe('draw_repetition');
  });

  it('stops counting for the rating after too many games between one pair in a day', () => {
    const { rooms, db, white, black, start } = setup();
    const elos: number[] = [];
    const rated: unknown[] = [];
    for (let i = 0; i <= RATED_GAMES_PER_PAIR_A_DAY; i++) {
      rated.push(rooms.handleResign(start(), black.id).rated);
      elos.push(db.getUserById(white.id)!.elo);
    }
    expect(rated).toEqual([true, true, true, false]);
    expect(elos[2]).toBeGreaterThan(elos[1]!);
    expect(elos[3]).toBe(elos[2]);
    expect(db.getUserById(white.id)!.wins).toBe(RATED_GAMES_PER_PAIR_A_DAY);
  });

  it('shows the new rating in the final state', () => {
    const { rooms, black, start } = setup();
    const final = rooms.handleResign(start(), black.id);
    expect([final.whitePlayer?.elo, final.blackPlayer?.elo]).toEqual([1216, 1184]);
  });

  it('starts a rematch with colours swapped once both agree', () => {
    const { rooms, white, black, w, b, start } = setup();
    const id = start();
    rooms.handleResign(id, black.id);
    rooms.handleRematch(id, white.id);
    expect(b.of('game:rematch_offered')[0]).toMatchObject({ gameId: id, by: 'w' });
    expect(b.of('matchmaking:matched')).toHaveLength(0);

    rooms.handleRematch(id, black.id);
    expect(w.of('matchmaking:matched')[0]).toMatchObject({ color: 'b' });
    expect(b.of('matchmaking:matched')[0]).toMatchObject({ color: 'w' });
  });

  it('refuses a rematch when the opponent has closed the game', () => {
    const { rooms, white, black, w, b, start } = setup();
    const id = start();
    rooms.handleResign(id, black.id);
    rooms.leaveRoom(id, black.id, b.ws);
    expect(w.of('game:rematch_unavailable')).toHaveLength(1);
    expect(() => rooms.handleRematch(id, white.id)).toThrow('The opponent has left');
  });

  it('forgets a finished game when both players have closed it, but not a running one', () => {
    const { rooms, white, black, w, b, start } = setup();
    const size = () => (rooms as unknown as { rooms: Map<string, unknown> }).rooms.size;
    const id = start();
    rooms.leaveRoom(id, white.id, w.ws); // has no effect during the game
    expect(size()).toBe(1);
    rooms.handleResign(id, black.id);
    rooms.leaveRoom(id, white.id, w.ws);
    rooms.leaveRoom(id, black.id, b.ws);
    expect(size()).toBe(0);
    expect(rooms.getRoomState(id)?.status).toBe('resigned');
  });

  it('tells a returning player about the running game', () => {
    const { rooms, white, start } = setup();
    const id = start();
    const phone = fakeSocket();
    rooms.registerSocket(white.id, phone.ws);
    expect(phone.of('game:state')[0]?.state).toMatchObject({ gameId: id, status: 'active' });
  });
});
