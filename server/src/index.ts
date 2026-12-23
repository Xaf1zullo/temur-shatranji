import fs from 'node:fs';
import path from 'node:path';
import { buildServer } from './app.js';
import { startDailyBackups } from './backup.js';
import { resolveBotUsername } from './botUsername.js';

const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';
const BOT_TOKEN = process.env.BOT_TOKEN ?? '';
const DB_PATH = process.env.DB_PATH ?? './data/temur.db';
const ALLOW_DEV_AUTH = process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_AUTH === 'true';

if (!BOT_TOKEN && !ALLOW_DEV_AUTH) {
  console.error('BOT_TOKEN is required in production');
  process.exit(1);
}

if (DB_PATH !== ':memory:') {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
}

const botUsername = await resolveBotUsername(process.env.BOT_USERNAME, BOT_TOKEN);
if (!botUsername) {
  console.warn('Bot username unknown: invite links will open the website instead of Telegram');
}

const { app, db } = await buildServer({
  botToken: BOT_TOKEN || 'dev-token',
  botUsername,
  dbPath: DB_PATH,
  allowDevAuth: ALLOW_DEV_AUTH,
  logger: true,
});

if (process.env.BACKUP_DIR) {
  startDailyBackups(db, process.env.BACKUP_DIR, (err) => app.log.error(err, 'Database backup failed'));
}

await app.listen({ port: PORT, host: HOST });
