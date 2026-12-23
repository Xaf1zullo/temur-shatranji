import { Bot, InlineKeyboard } from 'grammy';

export interface BotConfig {
  token: string;
  miniAppUrl: string;
  apiBaseUrl: string;
  fetchImpl?: typeof fetch;
}

interface LeaderboardUser {
  firstName: string;
  username: string | null;
  elo: number;
  wins: number;
  losses: number;
  draws: number;
}

export function buildMiniAppUrl(baseUrl: string, startParam?: string): string {
  if (!startParam) return baseUrl;
  const url = new URL(baseUrl);
  url.searchParams.set('startapp', startParam);
  return url.toString();
}

export function createTemurBot(config: BotConfig): Bot {
  const bot = new Bot(config.token);
  const fetcher = config.fetchImpl ?? fetch;

  bot.command('start', async (ctx) => {
    const payload = ctx.match?.trim();
    const isChallenge = Boolean(payload && payload.startsWith('game_'));
    const targetUrl = buildMiniAppUrl(config.miniAppUrl, isChallenge ? payload : undefined);

    const keyboard = new InlineKeyboard().webApp(
      isChallenge ? '⚔️ Oʻyinga qoʻshilish' : '♟️ Temur Shatranjini ochish',
      targetUrl,
    );

    const text = isChallenge
      ? `Assalomu alaykum! Sizga Temur shatranji (Shatranj al-Kabir) boʻyicha oʻyin taklifi yuborildi.\n\nOʻyinni boshlash uchun quyidagi tugmani bosing:`
      : `Assalomu alaykum! 🏰 **Temur Shatranji** (*Shatranj al-Kabir*) rasmiy botiga xush kelibsiz!\n\n11×10 taxta, 2 ta Qalʼa, 28 ta dona va qadimiy strategiya sizni kutmoqda.\n\nOʻynash uchun quyidagi tugmani bosing yoki /play buyrugʻidan foydalaning.`;

    await ctx.reply(text, {
      parse_mode: 'Markdown',
      reply_markup: keyboard,
    });
  });

  bot.command('play', async (ctx) => {
    const keyboard = new InlineKeyboard().webApp('♟️ Oʻyinni boshlash', config.miniAppUrl);
    await ctx.reply('Temur shatranji mini-ilovasini oching va raqib bilan bellashing:', {
      reply_markup: keyboard,
    });
  });

  bot.command('rating', async (ctx) => {
    const tgId = ctx.from?.id;
    try {
      const [lbRes, meRes] = await Promise.all([
        fetcher(`${config.apiBaseUrl}/api/leaderboard?limit=5`),
        tgId ? fetcher(`${config.apiBaseUrl}/api/users/by-telegram/${tgId}`) : Promise.resolve(null),
      ]);

      let message = '🏆 **Temur Shatranji — Reyting jadvali**\n\n';
      if (meRes && meRes.ok) {
        const meData = (await meRes.json()) as { user: LeaderboardUser };
        const u = meData.user;
        message += `👤 Sizning reytingingiz: **${u.elo} ELO** (Gʻalaba: ${u.wins}, Durang: ${u.draws}, Magʻlubiyat: ${u.losses})\n\n`;
      } else {
        message += '👤 Siz hali oʻyin oʻynamagansiz (boshlangʻich reyting: 1200 ELO).\n\n';
      }

      if (lbRes.ok) {
        const lbData = (await lbRes.json()) as { leaderboard: LeaderboardUser[] };
        if (lbData.leaderboard.length === 0) {
          message += 'Hozircha reyting jadvali boʻsh.';
        } else {
          message += '**Top-5 oʻyinchilar:**\n';
          lbData.leaderboard.forEach((u, i) => {
            message += `${i + 1}. ${u.firstName} — **${u.elo}** ELO (${u.wins}Gʻ/${u.draws}D/${u.losses}M)\n`;
          });
        }
      }

      await ctx.reply(message, { parse_mode: 'Markdown' });
    } catch {
      await ctx.reply('Reyting maʼlumotlarini yuklashda xatolik yuz berdi. Keyinroq urinib koʻring.');
    }
  });

  bot.command('help', async (ctx) => {
    const helpText = [
      '📖 **Temur Shatranji — Yordam**',
      '',
      'Buyruqlar:',
      '/start — Botni ishga tushirish',
      '/play — Mini-ilovani ochish',
      '/rating — Sizning ELO reytingingiz va Top-5 jadval',
      '/help — Qisqacha qoidalar va yordam',
      '',
      '🏰 **Asosiy farqlar:**',
      '• Taxta 11×10 katak + 2 ta Qalʼadan iborat.',
      '• Har tomonda 28 dona: Shoh, Rux, Ot, Fil, Tuya, Dabboba, Jirafa, Qorovul, Vazir, Farzin va 11 ta maxsus piyoda.',
      '• Pat holatiga tushgan oʻyinchi yutqazadi.',
      '• Shoh raqib Qalʼasiga kirsa — durang!',
    ].join('\n');

    await ctx.reply(helpText, { parse_mode: 'Markdown' });
  });

  return bot;
}
