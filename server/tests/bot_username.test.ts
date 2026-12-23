import { describe, expect, it } from 'vitest';
import { buildServer } from '../src/app.js';
import { resolveBotUsername } from '../src/botUsername.js';

const noFetch = (async () => {
  throw new Error('network must not be used');
}) as unknown as typeof fetch;

describe('Bot username for invite links', () => {
  it('prefers BOT_USERNAME and strips a leading @', async () => {
    expect(await resolveBotUsername('@temur_bot', 'token', noFetch)).toBe('temur_bot');
  });

  it('asks Telegram when BOT_USERNAME is not set', async () => {
    const fetchOk = (async () =>
      new Response(JSON.stringify({ ok: true, result: { username: 'temur_bot' } }))) as unknown as typeof fetch;
    expect(await resolveBotUsername('', 'token', fetchOk)).toBe('temur_bot');
  });

  it('returns null without a token, on a network error, or on a rejected token', async () => {
    const fetch401 = (async () => new Response('{}', { status: 401 })) as unknown as typeof fetch;
    expect(await resolveBotUsername(undefined, '', noFetch)).toBeNull();
    expect(await resolveBotUsername(undefined, 'token', noFetch)).toBeNull();
    expect(await resolveBotUsername(undefined, 'token', fetch401)).toBeNull();
  });

  it('is exposed at /api/config', async () => {
    const { app } = await buildServer({ botToken: 'token', botUsername: 'temur_bot' });
    const res = await app.inject({ method: 'GET', url: '/api/config' });
    expect(res.json()).toEqual({ botUsername: 'temur_bot' });
    await app.close();
  });
});
