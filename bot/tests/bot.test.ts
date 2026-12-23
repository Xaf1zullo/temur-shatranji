import { describe, expect, it } from 'vitest';
import { createTemurBot } from '../src/bot.js';

describe('Temur Shatranji grammY Bot', () => {
  function setupBot(mockFetch?: typeof fetch) {
    const sent: Array<{ method: string; payload: Record<string, unknown> }> = [];
    const bot = createTemurBot({
      token: '123456:TESTTOKEN',
      miniAppUrl: 'https://tamerlane.example.uz',
      apiBaseUrl: 'http://localhost:3001',
      fetchImpl: mockFetch,
    });

    bot.botInfo = {
      id: 999999,
      is_bot: true,
      first_name: 'TemurShatranjBot',
      username: 'temur_shatranj_bot',
      can_join_groups: true,
      can_read_all_group_messages: false,
      supports_inline_queries: false,
      can_connect_to_business: false,
      has_main_web_app: true,
    };

    bot.api.config.use(async (_prev, method, payload) => {
      sent.push({ method, payload: payload as Record<string, unknown> });
      return { ok: true, result: { message_id: sent.length, date: 0, chat: { id: 1, type: 'private' } } } as never;
    });

    return { bot, sent };
  }

  function makeTextUpdate(text: string) {
    return {
      update_id: 1,
      message: {
        message_id: 10,
        date: 1_700_000_000,
        chat: { id: 777, type: 'private' as const, first_name: 'Sardor' },
        from: { id: 777, is_bot: false, first_name: 'Sardor' },
        text,
        entities: [{ offset: 0, length: text.split(' ')[0]!.length, type: 'bot_command' as const }],
      },
    };
  }

  it('/start sends welcome message with web_app button', async () => {
    const { bot, sent } = setupBot();
    await bot.handleUpdate(makeTextUpdate('/start'));
    expect(sent).toHaveLength(1);
    const reply = sent[0]!.payload;
    expect(String(reply.text)).toContain('Temur Shatranji');
    const kb = reply.reply_markup as { inline_keyboard: Array<Array<{ web_app?: { url: string } }>> };
    expect(kb.inline_keyboard[0]![0]!.web_app?.url).toBe('https://tamerlane.example.uz');
  });

  it('/start game_abc123 attaches startapp=game_abc123 to web_app URL', async () => {
    const { bot, sent } = setupBot();
    await bot.handleUpdate(makeTextUpdate('/start game_abc123'));
    const reply = sent[0]!.payload;
    const kb = reply.reply_markup as { inline_keyboard: Array<Array<{ web_app?: { url: string } }>> };
    expect(kb.inline_keyboard[0]![0]!.web_app?.url).toBe(
      'https://tamerlane.example.uz/?startapp=game_abc123',
    );
  });

  it('/play sends mini app web_app button', async () => {
    const { bot, sent } = setupBot();
    await bot.handleUpdate(makeTextUpdate('/play'));
    expect(sent).toHaveLength(1);
    const kb = sent[0]!.payload.reply_markup as { inline_keyboard: Array<Array<{ web_app?: { url: string } }>> };
    expect(kb.inline_keyboard[0]![0]!.web_app?.url).toBe('https://tamerlane.example.uz');
  });

  it('/rating fetches user rating and leaderboard', async () => {
    const mockFetch = (async (url: string) => {
      if (url.includes('/api/leaderboard')) {
        return new Response(
          JSON.stringify({
            leaderboard: [{ telegramId: 777, firstName: 'Sardor', username: 'sardor', elo: 1340, wins: 5, draws: 1, losses: 2 }],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          user: { telegramId: 777, firstName: 'Sardor', username: 'sardor', elo: 1340, wins: 5, draws: 1, losses: 2 },
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const { bot, sent } = setupBot(mockFetch);
    await bot.handleUpdate(makeTextUpdate('/rating'));
    expect(sent).toHaveLength(1);
    expect(String(sent[0]!.payload.text)).toContain('1340 ELO');
    expect(String(sent[0]!.payload.text)).toContain('Sardor');
  });

  it('/help explains commands and Uzbek rules with proper U+02BB apostrophes', async () => {
    const { bot, sent } = setupBot();
    await bot.handleUpdate(makeTextUpdate('/help'));
    const text = String(sent[0]!.payload.text);
    expect(text).toContain('Qalʼa');
    expect(text).toContain('oʻyinchi');
  });
});
