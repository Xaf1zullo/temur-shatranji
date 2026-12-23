import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { buildSignedTelegramInitData } from '../src/auth.js';
import { buildServer } from '../src/app.js';

const BOT_TOKEN = 'test-bot-token-999';

function waitForMessage<T = Record<string, unknown>>(
  ws: WebSocket,
  predicate: (msg: Record<string, unknown>) => boolean,
  timeoutMs = 3000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMsg);
      reject(new Error('Timed out waiting for WebSocket message'));
    }, timeoutMs);

    const onMsg = (raw: WebSocket.RawData) => {
      const parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
      if (predicate(parsed)) {
        clearTimeout(timer);
        ws.off('message', onMsg);
        resolve(parsed as T);
      }
    };
    ws.on('message', onMsg);
  });
}

describe('Server HTTP API & Real-Time WebSocket', () => {
  let closeServer: (() => Promise<void>) | null = null;

  afterEach(async () => {
    if (closeServer) {
      await closeServer();
      closeServer = null;
    }
  });

  it('authenticates via Telegram initData, creates/joins a private game, plays legal moves, rejects illegal moves, and updates ELO on resign', async () => {
    const { app } = await buildServer({
      botToken: BOT_TOKEN,
      dbPath: ':memory:',
      abandonmentTimeoutMs: 5000,
    });
    const address = await app.listen({ port: 0, host: '127.0.0.1' });
    closeServer = () => app.close();

    const init1 = buildSignedTelegramInitData({ id: 101, first_name: 'Alisher', username: 'ali' }, BOT_TOKEN);
    const init2 = buildSignedTelegramInitData({ id: 202, first_name: 'Bobur', username: 'bobur' }, BOT_TOKEN);

    // Auth check
    const authRes = await app.inject({
      method: 'POST',
      url: '/api/auth/telegram',
      payload: { initData: init1 },
    });
    expect(authRes.statusCode).toBe(200);
    const { user: u1 } = authRes.json() as { user: { id: string; elo: number } };
    expect(u1.elo).toBe(1200);

    // Reject invalid auth
    const badRes = await app.inject({
      method: 'POST',
      url: '/api/auth/telegram',
      payload: { initData: 'hash=0000' },
    });
    expect(badRes.statusCode).toBe(401);

    // Create private game as White
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/games',
      headers: { 'x-telegram-init-data': init1 },
      payload: { timeControl: '3+2', color: 'w' },
    });
    expect(createRes.statusCode).toBe(201);
    const { game } = createRes.json() as { game: { gameId: string; status: string } };
    expect(game.status).toBe('waiting');

    // Join private game as Black
    const joinRes = await app.inject({
      method: 'POST',
      url: `/api/games/${game.gameId}/join`,
      headers: { 'x-telegram-init-data': init2 },
    });
    expect(joinRes.statusCode).toBe(200);
    expect((joinRes.json() as { game: { status: string } }).game.status).toBe('active');

    // Connect both players over WebSocket
    const wsUrl = address.replace('http://', 'ws://') + '/ws';
    const ws1 = new WebSocket(`${wsUrl}?initData=${encodeURIComponent(init1)}`);
    const ws2 = new WebSocket(`${wsUrl}?initData=${encodeURIComponent(init2)}`);

    await Promise.all([
      waitForMessage(ws1, (m) => m.type === 'auth:ok'),
      waitForMessage(ws2, (m) => m.type === 'auth:ok'),
    ]);

    ws1.send(JSON.stringify({ type: 'game:join', gameId: game.gameId }));
    ws2.send(JSON.stringify({ type: 'game:join', gameId: game.gameId }));

    await Promise.all([
      waitForMessage(ws1, (m) => m.type === 'game:state'),
      waitForMessage(ws2, (m) => m.type === 'game:state'),
    ]);

    // White makes legal move f3 -> f4
    const p2MoveWait = waitForMessage<{ state: { turn: string; moveHistory: unknown[] } }>(
      ws2,
      (m) => m.type === 'game:state' && (m.state as { moveHistory: unknown[] }).moveHistory.length === 1,
    );
    ws1.send(JSON.stringify({ type: 'game:move', gameId: game.gameId, from: 'f3', to: 'f4' }));
    const afterW = await p2MoveWait;
    expect(afterW.state.turn).toBe('b');

    // White tries illegal move out of turn -> rejected
    const errWait = waitForMessage<{ type: string; code: string }>(ws1, (m) => m.type === 'error');
    ws1.send(JSON.stringify({ type: 'game:move', gameId: game.gameId, from: 'a3', to: 'a4' }));
    const errMsg = await errWait;
    expect(errMsg.code).toBe('ACTION_FAILED');

    // Black tries illegal 2-square pawn push f8 -> f6 -> rejected by server engine
    const illegalWait = waitForMessage<{ type: string; code: string }>(ws2, (m) => m.type === 'error');
    ws2.send(JSON.stringify({ type: 'game:move', gameId: game.gameId, from: 'f8', to: 'f6' }));
    expect((await illegalWait).code).toBe('ACTION_FAILED');

    // Black resigns -> White wins & ELO updates
    const endWait = waitForMessage<{ type: string; status: string; winner: string; whiteElo: number; blackElo: number }>(
      ws1,
      (m) => m.type === 'game:ended',
    );
    ws2.send(JSON.stringify({ type: 'game:resign', gameId: game.gameId }));
    const ended = await endWait;
    expect(ended.status).toBe('resigned');
    expect(ended.winner).toBe('w');
    expect(ended.whiteElo).toBe(1216);
    expect(ended.blackElo).toBe(1184);

    // Check leaderboard reflects updated ELO
    const lbRes = await app.inject({ method: 'GET', url: '/api/leaderboard' });
    const lb = (lbRes.json() as { leaderboard: Array<{ firstName: string; elo: number }> }).leaderboard;
    expect(lb[0]?.firstName).toBe('Alisher');
    expect(lb[0]?.elo).toBe(1216);

    ws1.close();
    ws2.close();
  });

  it('matches two players in the matchmaking queue', async () => {
    const { app } = await buildServer({
      botToken: BOT_TOKEN,
      dbPath: ':memory:',
    });
    const address = await app.listen({ port: 0, host: '127.0.0.1' });
    closeServer = () => app.close();

    const init1 = buildSignedTelegramInitData({ id: 301, first_name: 'Temur' }, BOT_TOKEN);
    const init2 = buildSignedTelegramInitData({ id: 302, first_name: 'Ulugbek' }, BOT_TOKEN);

    const wsUrl = address.replace('http://', 'ws://') + '/ws';
    const ws1 = new WebSocket(`${wsUrl}?initData=${encodeURIComponent(init1)}`);
    const ws2 = new WebSocket(`${wsUrl}?initData=${encodeURIComponent(init2)}`);

    await Promise.all([
      waitForMessage(ws1, (m) => m.type === 'auth:ok'),
      waitForMessage(ws2, (m) => m.type === 'auth:ok'),
    ]);

    const match1 = waitForMessage<{ gameId: string; color: string }>(
      ws1,
      (m) => m.type === 'matchmaking:matched',
    );
    const match2 = waitForMessage<{ gameId: string; color: string }>(
      ws2,
      (m) => m.type === 'matchmaking:matched',
    );

    ws1.send(JSON.stringify({ type: 'queue:join', timeControl: '5+3' }));
    await waitForMessage(ws1, (m) => m.type === 'queue:status');
    ws2.send(JSON.stringify({ type: 'queue:join', timeControl: '5+3' }));

    const [m1, m2] = await Promise.all([match1, match2]);
    expect(m1.gameId).toBe(m2.gameId);
    expect([m1.color, m2.color].sort()).toEqual(['b', 'w']);

    ws1.close();
    ws2.close();
  });
});
