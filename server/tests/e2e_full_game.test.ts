import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { TamerlaneGame, generateLegalMoves } from '@temur/engine';
import { buildSignedTelegramInitData } from '../src/auth.js';
import { buildServer } from '../src/app.js';

const BOT_TOKEN = 'e2e-bot-token';

function nextWsMsg<T = Record<string, unknown>>(
  ws: WebSocket,
  predicate: (m: Record<string, unknown>) => boolean,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', handler);
      reject(new Error('WS timeout'));
    }, 4000);
    const handler = (raw: WebSocket.RawData) => {
      const m = JSON.parse(raw.toString()) as Record<string, unknown>;
      if (predicate(m)) {
        clearTimeout(timer);
        ws.off('message', handler);
        resolve(m as T);
      }
    };
    ws.on('message', handler);
  });
}

describe('End-to-End Full Online Game Flow', () => {
  let closeServer: (() => Promise<void>) | null = null;

  afterEach(async () => {
    if (closeServer) {
      await closeServer();
      closeServer = null;
    }
  });

  it('plays an entire online Tamerlane Chess game from lobby to terminal result over WebSocket', async () => {
    const { app } = await buildServer({
      botToken: BOT_TOKEN,
      dbPath: ':memory:',
    });
    const address = await app.listen({ port: 0, host: '127.0.0.1' });
    closeServer = () => app.close();

    const initW = buildSignedTelegramInitData({ id: 1001, first_name: 'OqOyinchi' }, BOT_TOKEN);
    const initB = buildSignedTelegramInitData({ id: 1002, first_name: 'QoraOyinchi' }, BOT_TOKEN);

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/games',
      headers: { 'x-telegram-init-data': initW },
      payload: { timeControl: '10+0', color: 'w' },
    });
    const { game } = createRes.json() as { game: { gameId: string } };

    await app.inject({
      method: 'POST',
      url: `/api/games/${game.gameId}/join`,
      headers: { 'x-telegram-init-data': initB },
    });

    const wsUrl = address.replace('http://', 'ws://') + '/ws';
    const wsW = new WebSocket(`${wsUrl}?initData=${encodeURIComponent(initW)}`);
    const wsB = new WebSocket(`${wsUrl}?initData=${encodeURIComponent(initB)}`);

    await Promise.all([
      nextWsMsg(wsW, (m) => m.type === 'auth:ok'),
      nextWsMsg(wsB, (m) => m.type === 'auth:ok'),
    ]);

    wsW.send(JSON.stringify({ type: 'game:join', gameId: game.gameId }));
    wsB.send(JSON.stringify({ type: 'game:join', gameId: game.gameId }));

    let latestState = await nextWsMsg<{ state: { fen: string; turn: 'w' | 'b'; status: string } }>(
      wsW,
      (m) => m.type === 'game:state',
    );

    // Play 12 real legal moves synchronized across both WebSockets
    for (let ply = 0; ply < 12; ply++) {
      const mirror = TamerlaneGame.fromFEN(latestState.state.fen);
      const legal = generateLegalMoves(mirror.getState());
      expect(legal.length).toBeGreaterThan(0);

      const move = legal[(ply * 5) % legal.length]!;
      const activeWs = latestState.state.turn === 'w' ? wsW : wsB;

      const waitNext = nextWsMsg<{ state: { fen: string; turn: 'w' | 'b'; status: string; moveHistory: unknown[] } }>(
        wsW,
        (m) => m.type === 'game:state' && (m.state as { moveHistory: unknown[] }).moveHistory.length === ply + 1,
      );
      activeWs.send(
        JSON.stringify({
          type: 'game:move',
          gameId: game.gameId,
          from: move.from,
          to: move.to,
          kind: move.kind,
        }),
      );
      latestState = await waitNext;
    }

    // Complete the game by draw offer & acceptance (terminal state + ELO/history saved)
    const offerWait = nextWsMsg(wsB, (m) => m.type === 'game:draw_offered');
    wsW.send(JSON.stringify({ type: 'game:draw_offer', gameId: game.gameId }));
    await offerWait;

    const endWait = nextWsMsg<{ status: string; winner: null }>(wsW, (m) => m.type === 'game:ended');
    wsB.send(JSON.stringify({ type: 'game:draw_respond', gameId: game.gameId, accept: true }));
    const ended = await endWait;
    expect(ended.status).toBe('draw_agreement');
    expect(ended.winner).toBeNull();

    // Verify persistence in DB via REST API
    const gameRes = await app.inject({ method: 'GET', url: `/api/games/${game.gameId}` });
    const persisted = (gameRes.json() as { game: { status: string; moveHistory: unknown[] } }).game;
    expect(persisted.status).toBe('draw_agreement');
    expect(persisted.moveHistory).toHaveLength(12);

    wsW.close();
    wsB.close();
  });
});
