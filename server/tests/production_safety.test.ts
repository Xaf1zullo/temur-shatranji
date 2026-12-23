import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildServer } from '../src/app.js';
import { backupDatabase } from '../src/backup.js';
import { GameDatabase } from '../src/db.js';

describe('Rate limit behind a proxy', () => {
  const get = (app: Awaited<ReturnType<typeof buildServer>>['app'], forwardedFor: string, from = '172.18.0.2') =>
    app.inject({
      method: 'GET',
      url: '/health',
      remoteAddress: from,
      headers: { 'x-forwarded-for': forwardedFor },
    });

  it('counts each player separately', async () => {
    const { app } = await buildServer({ botToken: 't', rateLimitMax: 1 });
    expect((await get(app, '203.0.113.1')).statusCode).toBe(200);
    expect((await get(app, '203.0.113.1')).statusCode).toBe(429);
    expect((await get(app, '203.0.113.2')).statusCode).toBe(200);
    await app.close();
  });

  it('is not fooled by a made-up address', async () => {
    const { app } = await buildServer({ botToken: 't', rateLimitMax: 1 });
    // Through the proxies: the real address is the last public one
    expect((await get(app, '1.1.1.1, 203.0.113.1, 172.18.0.1')).statusCode).toBe(200);
    expect((await get(app, '2.2.2.2, 203.0.113.1, 172.18.0.1')).statusCode).toBe(429);
    // Directly from the internet: the header is ignored
    expect((await get(app, '3.3.3.3', '198.51.100.7')).statusCode).toBe(200);
    expect((await get(app, '4.4.4.4', '198.51.100.7')).statusCode).toBe(429);
    await app.close();
  });
});

describe('Public user data', () => {
  it('never includes the Telegram id', async () => {
    const { app, db } = await buildServer({ botToken: 't' });
    const user = db.upsertUser({ telegramId: 987654321, firstName: 'Sardor' });
    for (const url of ['/api/leaderboard', `/api/users/${user.id}`, '/api/users/by-telegram/987654321']) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(200);
      expect(res.body).toContain('Sardor');
      expect(res.body).not.toContain('987654321');
    }
    await app.close();
  });
});

describe('Database backup', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'temur-backup-'));
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('makes one restorable copy a day and keeps the newest ones', () => {
    const db = new GameDatabase();
    db.upsertUser({ telegramId: 1, firstName: 'Ulugbek' });
    for (const day of ['01', '01', '02', '03']) {
      backupDatabase(db, dir, 2, new Date(`2026-01-${day}T10:00:00Z`));
    }
    db.close();
    expect(fs.readdirSync(dir).sort()).toEqual(['temur-2026-01-02.db', 'temur-2026-01-03.db']);

    const restored = new GameDatabase(path.join(dir, 'temur-2026-01-03.db'));
    expect(restored.getUserByTelegramId(1)?.firstName).toBe('Ulugbek');
    restored.close();
  });
});
