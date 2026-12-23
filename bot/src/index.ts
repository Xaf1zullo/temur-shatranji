import { createTemurBot } from './bot.js';

const BOT_TOKEN = process.env.BOT_TOKEN ?? '';
const MINI_APP_URL = process.env.MINI_APP_URL ?? 'https://example.com';
const API_BASE_URL = process.env.API_BASE_URL ?? 'http://localhost:3001';

if (!BOT_TOKEN) {
  console.error('BOT_TOKEN environment variable is required');
  process.exit(1);
}

const bot = createTemurBot({
  token: BOT_TOKEN,
  miniAppUrl: MINI_APP_URL,
  apiBaseUrl: API_BASE_URL,
});

console.log('Temur Shatranji bot is starting...');
await bot.start();
