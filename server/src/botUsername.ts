/**
 * Bot username for t.me invite links: BOT_USERNAME when set, otherwise asked from Telegram
 * with the bot token. Returns null when neither works, so the server can still start.
 */
export async function resolveBotUsername(
  configured: string | undefined,
  botToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const name = configured?.trim().replace(/^@/, '');
  if (name) return name;
  if (!botToken) return null;

  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${botToken}/getMe`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: { username?: string } };
    return data.result?.username ?? null;
  } catch {
    return null;
  }
}
