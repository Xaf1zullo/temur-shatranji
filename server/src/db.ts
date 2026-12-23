import { createRequire } from 'node:module';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';
import crypto from 'node:crypto';
import type { Color, GameStatus, RuleSet } from '@temur/engine';
import { calculateEloUpdate } from './elo.js';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');

export type TimeControl = '3+2' | '5+3' | '10+0';

export const TIME_CONTROLS: Record<TimeControl, { initialMs: number; incrementMs: number }> = {
  '3+2': { initialMs: 180_000, incrementMs: 2_000 },
  '5+3': { initialMs: 300_000, incrementMs: 3_000 },
  '10+0': { initialMs: 600_000, incrementMs: 0 },
};

const DAY_MS = 24 * 60 * 60 * 1000;
export const RATED_GAMES_PER_PAIR_A_DAY = 3;

export interface UserRecord {
  id: string;
  telegramId: number;
  username: string | null;
  firstName: string;
  lastName: string | null;
  photoUrl: string | null;
  language: string;
  elo: number;
  wins: number;
  losses: number;
  draws: number;
  createdAt: number;
  updatedAt: number;
}

export interface GameRow {
  id: string;
  inviteCode: string;
  whiteId: string | null;
  blackId: string | null;
  timeControl: TimeControl;
  initialMs: number;
  incrementMs: number;
  whiteMs: number;
  blackMs: number;
  status: 'waiting' | GameStatus;
  winnerColor: Color | null;
  fen: string;
  movesJson: string;
  rulesJson: string;
  createdAt: number;
  updatedAt: number;
  finishedAt: number | null;
}

export interface UpsertTelegramUserInput {
  telegramId: number;
  username?: string;
  firstName: string;
  lastName?: string;
  photoUrl?: string;
  language?: string;
}

export class GameDatabase {
  private db: DatabaseSyncType;

  constructor(dbPath = ':memory:') {
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.migrate();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        telegram_id INTEGER UNIQUE NOT NULL,
        username TEXT,
        first_name TEXT NOT NULL,
        last_name TEXT,
        photo_url TEXT,
        language TEXT NOT NULL DEFAULT 'uz',
        elo INTEGER NOT NULL DEFAULT 1200,
        wins INTEGER NOT NULL DEFAULT 0,
        losses INTEGER NOT NULL DEFAULT 0,
        draws INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS games (
        id TEXT PRIMARY KEY,
        invite_code TEXT UNIQUE NOT NULL,
        white_id TEXT REFERENCES users(id),
        black_id TEXT REFERENCES users(id),
        time_control TEXT NOT NULL,
        initial_ms INTEGER NOT NULL,
        increment_ms INTEGER NOT NULL,
        white_ms INTEGER NOT NULL,
        black_ms INTEGER NOT NULL,
        status TEXT NOT NULL,
        winner_color TEXT,
        fen TEXT NOT NULL,
        moves_json TEXT NOT NULL,
        rules_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        finished_at INTEGER
      );

      CREATE INDEX IF NOT EXISTS idx_users_elo ON users(elo DESC);
      CREATE INDEX IF NOT EXISTS idx_games_players ON games(white_id, black_id);
      CREATE INDEX IF NOT EXISTS idx_games_status ON games(status);
    `);
    this.addColumnIfMissing('games', 'rated', 'INTEGER NOT NULL DEFAULT 0');
  }

  private addColumnIfMissing(table: string, column: string, definition: string): void {
    const columns = this.db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!columns.some((c) => c.name === column)) {
      this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }

  /** Writes a complete copy of the live database to a new file */
  backupTo(filePath: string): void {
    this.db.prepare('VACUUM INTO ?').run(filePath);
  }

  close(): void {
    this.db.close();
  }

  private mapUser(row: Record<string, unknown>): UserRecord {
    return {
      id: String(row.id),
      telegramId: Number(row.telegram_id),
      username: row.username ? String(row.username) : null,
      firstName: String(row.first_name),
      lastName: row.last_name ? String(row.last_name) : null,
      photoUrl: row.photo_url ? String(row.photo_url) : null,
      language: String(row.language),
      elo: Number(row.elo),
      wins: Number(row.wins),
      losses: Number(row.losses),
      draws: Number(row.draws),
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
    };
  }

  private mapGame(row: Record<string, unknown>): GameRow {
    return {
      id: String(row.id),
      inviteCode: String(row.invite_code),
      whiteId: row.white_id ? String(row.white_id) : null,
      blackId: row.black_id ? String(row.black_id) : null,
      timeControl: String(row.time_control) as TimeControl,
      initialMs: Number(row.initial_ms),
      incrementMs: Number(row.increment_ms),
      whiteMs: Number(row.white_ms),
      blackMs: Number(row.black_ms),
      status: String(row.status) as GameRow['status'],
      winnerColor: row.winner_color ? (String(row.winner_color) as Color) : null,
      fen: String(row.fen),
      movesJson: String(row.moves_json),
      rulesJson: String(row.rules_json),
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
      finishedAt: row.finished_at !== null && row.finished_at !== undefined ? Number(row.finished_at) : null,
    };
  }

  upsertUser(input: UpsertTelegramUserInput): UserRecord {
    const now = Date.now();
    const existing = this.getUserByTelegramId(input.telegramId);
    if (existing) {
      this.db
        .prepare(
          `UPDATE users SET username = ?, first_name = ?, last_name = ?, photo_url = ?, language = ?, updated_at = ? WHERE id = ?`,
        )
        .run(
          input.username ?? null,
          input.firstName,
          input.lastName ?? null,
          input.photoUrl ?? null,
          input.language ?? existing.language,
          now,
          existing.id,
        );
      return this.getUserById(existing.id)!;
    }

    const id = `u_${crypto.randomUUID().slice(0, 12)}`;
    this.db
      .prepare(
        `INSERT INTO users (id, telegram_id, username, first_name, last_name, photo_url, language, elo, wins, losses, draws, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1200, 0, 0, 0, ?, ?)`,
      )
      .run(
        id,
        input.telegramId,
        input.username ?? null,
        input.firstName,
        input.lastName ?? null,
        input.photoUrl ?? null,
        input.language ?? 'uz',
        now,
        now,
      );
    return this.getUserById(id)!;
  }

  getUserById(id: string): UserRecord | null {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapUser(row) : null;
  }

  getUserByTelegramId(telegramId: number): UserRecord | null {
    const row = this.db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(telegramId) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapUser(row) : null;
  }

  getLeaderboard(limit = 50): UserRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM users ORDER BY elo DESC, wins DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapUser(r));
  }

  getUserGames(userId: string, limit = 20): GameRow[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM games WHERE white_id = ? OR black_id = ? ORDER BY created_at DESC LIMIT ?`,
      )
      .all(userId, userId, limit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapGame(r));
  }

  createGame(params: {
    id?: string;
    whiteId: string | null;
    blackId: string | null;
    timeControl: TimeControl;
    fen: string;
    rules: RuleSet;
    status: 'waiting' | 'active';
  }): GameRow {
    const now = Date.now();
    const id = params.id ?? crypto.randomUUID().slice(0, 10);
    const inviteCode = id;
    const tc = TIME_CONTROLS[params.timeControl];
    this.db
      .prepare(
        `INSERT INTO games (id, invite_code, white_id, black_id, time_control, initial_ms, increment_ms, white_ms, black_ms, status, winner_color, fen, moves_json, rules_json, created_at, updated_at, finished_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, '[]', ?, ?, ?, NULL)`,
      )
      .run(
        id,
        inviteCode,
        params.whiteId,
        params.blackId,
        params.timeControl,
        tc.initialMs,
        tc.incrementMs,
        tc.initialMs,
        tc.initialMs,
        params.status,
        params.fen,
        JSON.stringify(params.rules),
        now,
        now,
      );
    return this.getGameById(id)!;
  }

  getGameById(id: string): GameRow | null {
    const row = this.db.prepare('SELECT * FROM games WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapGame(row) : null;
  }

  getActiveGameIds(): string[] {
    const rows = this.db.prepare(`SELECT id FROM games WHERE status = 'active'`).all() as Array<{ id: string }>;
    return rows.map((r) => r.id);
  }

  /** Games between these two players that counted for the rating since the given time */
  private countRatedGames(a: string, b: string, since: number): number {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS n FROM games
         WHERE rated = 1 AND finished_at > ? AND ((white_id = ? AND black_id = ?) OR (white_id = ? AND black_id = ?))`,
      )
      .get(since, a, b, b, a) as { n: number };
    return Number(row.n);
  }

  assignSecondPlayer(gameId: string, color: Color, userId: string): GameRow {
    const now = Date.now();
    const col = color === 'w' ? 'white_id' : 'black_id';
    this.db
      .prepare(`UPDATE games SET ${col} = ?, status = 'active', updated_at = ? WHERE id = ?`)
      .run(userId, now, gameId);
    return this.getGameById(gameId)!;
  }

  updateGameProgress(params: {
    gameId: string;
    fen: string;
    movesJson: string;
    whiteMs: number;
    blackMs: number;
  }): void {
    this.db
      .prepare(
        `UPDATE games SET fen = ?, moves_json = ?, white_ms = ?, black_ms = ?, updated_at = ? WHERE id = ?`,
      )
      .run(params.fen, params.movesJson, params.whiteMs, params.blackMs, Date.now(), params.gameId);
  }

  finishGameAndUpdateElo(params: {
    gameId: string;
    status: GameStatus;
    winnerColor: Color | null;
    fen: string;
    movesJson: string;
    whiteMs: number;
    blackMs: number;
  }): { game: GameRow; rated: boolean; whiteElo?: number; blackElo?: number } {
    const existing = this.getGameById(params.gameId);
    if (!existing) throw new Error(`Game ${params.gameId} not found`);

    const now = Date.now();
    this.db
      .prepare(
        `UPDATE games SET status = ?, winner_color = ?, fen = ?, moves_json = ?, white_ms = ?, black_ms = ?, updated_at = ?, finished_at = ? WHERE id = ?`,
      )
      .run(
        params.status,
        params.winnerColor,
        params.fen,
        params.movesJson,
        params.whiteMs,
        params.blackMs,
        now,
        now,
        params.gameId,
      );

    // Rated once, between two different players, and only so often per pair: otherwise one
    // person could raise a rating by beating their own second account
    let rated = false;
    let whiteElo: number | undefined;
    let blackElo: number | undefined;
    if (
      existing.finishedAt === null &&
      existing.whiteId &&
      existing.blackId &&
      existing.whiteId !== existing.blackId &&
      this.countRatedGames(existing.whiteId, existing.blackId, now - DAY_MS) < RATED_GAMES_PER_PAIR_A_DAY
    ) {
      const whiteUser = this.getUserById(existing.whiteId);
      const blackUser = this.getUserById(existing.blackId);
      if (whiteUser && blackUser) {
        rated = true;
        this.db.prepare('UPDATE games SET rated = 1 WHERE id = ?').run(params.gameId);
        const scoreWhite: 1 | 0.5 | 0 =
          params.winnerColor === 'w' ? 1 : params.winnerColor === 'b' ? 0 : 0.5;
        const { whiteNewElo, blackNewElo } = calculateEloUpdate(
          whiteUser.elo,
          blackUser.elo,
          scoreWhite,
        );
        whiteElo = whiteNewElo;
        blackElo = blackNewElo;

        this.db
          .prepare(
            `UPDATE users SET elo = ?, wins = wins + ?, losses = losses + ?, draws = draws + ?, updated_at = ? WHERE id = ?`,
          )
          .run(
            whiteNewElo,
            scoreWhite === 1 ? 1 : 0,
            scoreWhite === 0 ? 1 : 0,
            scoreWhite === 0.5 ? 1 : 0,
            now,
            whiteUser.id,
          );

        this.db
          .prepare(
            `UPDATE users SET elo = ?, wins = wins + ?, losses = losses + ?, draws = draws + ?, updated_at = ? WHERE id = ?`,
          )
          .run(
            blackNewElo,
            scoreWhite === 0 ? 1 : 0,
            scoreWhite === 1 ? 1 : 0,
            scoreWhite === 0.5 ? 1 : 0,
            now,
            blackUser.id,
          );
      }
    }

    return { game: this.getGameById(params.gameId)!, rated, whiteElo, blackElo };
  }
}
