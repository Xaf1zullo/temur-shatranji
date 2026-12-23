import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import { z } from 'zod';
import { verifyTelegramInitData } from './auth.js';
import { GameDatabase, type UserRecord } from './db.js';
import { GameRoomManager, RoomError } from './rooms.js';

export interface ServerConfig {
  botToken: string;
  botUsername?: string | null;
  dbPath?: string;
  allowDevAuth?: boolean;
  corsOrigin?: string | string[] | boolean;
  abandonmentTimeoutMs?: number;
  clockTickMs?: number;
  logger?: boolean;
  /** Requests allowed per IP address each minute */
  rateLimitMax?: number;
}

/** What other people may see of a user: everything but the Telegram identity and account dates */
function toPublicUser(user: UserRecord) {
  const { id, username, firstName, lastName, photoUrl, elo, wins, losses, draws } = user;
  return { id, username, firstName, lastName, photoUrl, elo, wins, losses, draws };
}

const TimeControlSchema = z.enum(['3+2', '5+3', '10+0']);

const WsIncomingSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('queue:join'), timeControl: TimeControlSchema }),
  z.object({ type: z.literal('queue:leave') }),
  z.object({ type: z.literal('game:join'), gameId: z.string().min(1).max(64) }),
  z.object({
    type: z.literal('game:move'),
    gameId: z.string().min(1).max(64),
    from: z.string().min(2).max(4),
    to: z.string().min(2).max(4),
    kind: z.string().optional(),
  }),
  z.object({ type: z.literal('game:leave'), gameId: z.string().min(1).max(64) }),
  z.object({ type: z.literal('game:rematch'), gameId: z.string().min(1).max(64) }),
  z.object({ type: z.literal('game:resign'), gameId: z.string().min(1).max(64) }),
  z.object({ type: z.literal('game:draw_offer'), gameId: z.string().min(1).max(64) }),
  z.object({
    type: z.literal('game:draw_respond'),
    gameId: z.string().min(1).max(64),
    accept: z.boolean(),
  }),
  z.object({ type: z.literal('ping') }),
]);

export async function buildServer(config: ServerConfig): Promise<{
  app: FastifyInstance;
  db: GameDatabase;
  rooms: GameRoomManager;
}> {
  const db = new GameDatabase(config.dbPath ?? ':memory:');
  const rooms = new GameRoomManager(db, {
    abandonmentTimeoutMs: config.abandonmentTimeoutMs,
    clockTickMs: config.clockTickMs,
  });

  const app = Fastify({
    logger: config.logger ?? false,
    // Behind our own proxies, take the player's address from X-Forwarded-For. Only private
    // addresses are trusted, so a player cannot pass off a made-up one.
    trustProxy: ['loopback', 'linklocal', 'uniquelocal'],
  });

  await app.register(cors, {
    origin: config.corsOrigin ?? true,
  });

  await app.register(rateLimit, {
    // Mobile operators put many players behind one address, so leave room for them
    max: config.rateLimitMax ?? 600,
    timeWindow: '1 minute',
  });

  await app.register(websocket);

  const authenticateInitData = (initData: string | undefined, devUserId?: string): UserRecord => {
    if (initData) {
      const verified = verifyTelegramInitData(initData, config.botToken);
      return db.upsertUser({
        telegramId: verified.user.id,
        username: verified.user.username,
        firstName: verified.user.first_name,
        lastName: verified.user.last_name,
        photoUrl: verified.user.photo_url,
        language: verified.user.language_code ?? 'uz',
      });
    }

    if (config.allowDevAuth && devUserId) {
      const numericId = Number(devUserId);
      if (!Number.isInteger(numericId) || numericId <= 0) {
        throw new Error('Invalid dev user id');
      }
      return db.upsertUser({
        telegramId: numericId,
        firstName: `Player_${numericId}`,
        username: `player_${numericId}`,
        language: 'uz',
      });
    }

    throw new Error('Unauthorized: missing Telegram initData');
  };

  const getRequestUser = (req: FastifyRequest): UserRecord => {
    const headerInitData = req.headers['x-telegram-init-data'];
    const devId = req.headers['x-dev-user-id'];
    return authenticateInitData(
      typeof headerInitData === 'string' ? headerInitData : undefined,
      typeof devId === 'string' ? devId : undefined,
    );
  };

  app.get('/health', async () => ({ ok: true }));

  app.get('/api/config', async () => ({ botUsername: config.botUsername ?? null }));

  app.post('/api/auth/telegram', async (req, reply) => {
    const bodySchema = z.object({ initData: z.string().min(1) });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'initData required' });
    }
    try {
      const user = authenticateInitData(parsed.data.initData);
      return { user };
    } catch (err) {
      return reply.status(401).send({ error: (err as Error).message });
    }
  });

  app.get('/api/me', async (req, reply) => {
    try {
      const user = getRequestUser(req);
      return { user };
    } catch (err) {
      return reply.status(401).send({ error: (err as Error).message });
    }
  });

  app.get('/api/users/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = db.getUserById(id);
    if (!user) return reply.status(404).send({ error: 'User not found' });
    return { user: toPublicUser(user) };
  });

  // For the bot, inside the private network; nginx.conf hides it from the internet
  app.get('/api/users/by-telegram/:telegramId', async (req, reply) => {
    const { telegramId } = req.params as { telegramId: string };
    const tgId = Number(telegramId);
    if (!Number.isInteger(tgId)) return reply.status(400).send({ error: 'Invalid telegramId' });
    const user = db.getUserByTelegramId(tgId);
    if (!user) return reply.status(404).send({ error: 'User not found' });
    return { user: toPublicUser(user) };
  });

  app.get('/api/users/:id/games', async (req) => {
    const { id } = req.params as { id: string };
    const games = db.getUserGames(id, 30);
    return { games };
  });

  app.get('/api/leaderboard', async (req) => {
    const query = req.query as { limit?: string };
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 50) || 50));
    return { leaderboard: db.getLeaderboard(limit).map(toPublicUser) };
  });

  app.post('/api/games', async (req, reply) => {
    let user: UserRecord;
    try {
      user = getRequestUser(req);
    } catch (err) {
      return reply.status(401).send({ error: (err as Error).message });
    }

    const bodySchema = z.object({
      timeControl: TimeControlSchema.default('5+3'),
      color: z.enum(['w', 'b']).optional(),
    });
    const parsed = bodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid game parameters' });
    }

    const state = rooms.createPrivateGame(user.id, parsed.data.timeControl, parsed.data.color);
    return reply.status(201).send({ game: state });
  });

  app.get('/api/games/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const state = rooms.getRoomState(id);
    if (!state) return reply.status(404).send({ error: 'Game not found' });
    return { game: state };
  });

  app.post('/api/games/:id/join', async (req, reply) => {
    let user: UserRecord;
    try {
      user = getRequestUser(req);
    } catch (err) {
      return reply.status(401).send({ error: (err as Error).message });
    }

    const { id } = req.params as { id: string };
    try {
      const state = rooms.joinGameById(id, user.id);
      return { game: state };
    } catch (err) {
      return reply.status(404).send({ error: (err as Error).message });
    }
  });

  app.get('/ws', { websocket: true }, (socket, req) => {
    const query = req.query as { initData?: string; devUserId?: string };
    let user: UserRecord;
    try {
      user = authenticateInitData(query.initData, query.devUserId);
    } catch (err) {
      socket.send(JSON.stringify({ type: 'error', code: 'UNAUTHORIZED', message: (err as Error).message }));
      socket.close(4001, 'Unauthorized');
      return;
    }

    socket.send(JSON.stringify({ type: 'auth:ok', user }));
    rooms.registerSocket(user.id, socket);

    socket.on('message', (raw: Buffer | ArrayBuffer | Buffer[]) => {
      try {
        const json = JSON.parse(raw.toString()) as unknown;
        const parsed = WsIncomingSchema.safeParse(json);
        if (!parsed.success) {
          socket.send(
            JSON.stringify({ type: 'error', code: 'INVALID_MESSAGE', message: 'Malformed WS message' }),
          );
          return;
        }

        const msg = parsed.data;
        switch (msg.type) {
          case 'ping':
            socket.send(JSON.stringify({ type: 'pong' }));
            break;
          case 'queue:join':
            rooms.joinQueue(user, msg.timeControl);
            break;
          case 'queue:leave':
            rooms.leaveQueue(user.id);
            break;
          case 'game:join':
            rooms.subscribeToRoom(msg.gameId, user.id, socket);
            break;
          case 'game:move':
            rooms.handleMove(msg.gameId, user.id, {
              from: msg.from,
              to: msg.to,
              kind: msg.kind,
            });
            break;
          case 'game:resign':
            rooms.handleResign(msg.gameId, user.id);
            break;
          case 'game:leave':
            rooms.leaveRoom(msg.gameId, user.id, socket);
            break;
          case 'game:rematch':
            rooms.handleRematch(msg.gameId, user.id);
            break;
          case 'game:draw_offer':
            rooms.handleDrawOffer(msg.gameId, user.id);
            break;
          case 'game:draw_respond':
            rooms.handleDrawResponse(msg.gameId, user.id, msg.accept);
            break;
        }
      } catch (err) {
        socket.send(
          JSON.stringify({
            type: 'error',
            code: err instanceof RoomError ? err.code : 'ACTION_FAILED',
            message: (err as Error).message,
          }),
        );
      }
    });

    socket.on('close', () => {
      rooms.unregisterSocket(user.id, socket);
    });
  });

  app.addHook('onClose', async () => {
    rooms.destroy();
    db.close();
  });

  return { app, db, rooms };
}
