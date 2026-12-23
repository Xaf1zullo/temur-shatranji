import { describe, expect, it } from 'vitest';
import { buildSignedTelegramInitData, verifyTelegramInitData } from '../src/auth.js';
import { calculateEloUpdate } from '../src/elo.js';

describe('Telegram initData HMAC verification', () => {
  const BOT_TOKEN = '123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11';

  it('validates a properly signed initData payload', () => {
    const now = 1_700_000_000;
    const initData = buildSignedTelegramInitData(
      { id: 42, first_name: 'Amir', username: 'amir_t', language_code: 'uz' },
      BOT_TOKEN,
      now,
      { start_param: 'game_xyz123' },
    );
    const verified = verifyTelegramInitData(initData, BOT_TOKEN, 3600, now + 100);
    expect(verified.user.id).toBe(42);
    expect(verified.user.first_name).toBe('Amir');
    expect(verified.startParam).toBe('game_xyz123');
  });

  it('rejects tampered initData', () => {
    const now = 1_700_000_000;
    const initData = buildSignedTelegramInitData({ id: 42, first_name: 'Amir' }, BOT_TOKEN, now);
    const tampered = initData.replace('Amir', 'Fake');
    expect(() => verifyTelegramInitData(tampered, BOT_TOKEN, 3600, now + 10)).toThrow(
      /signature/i,
    );
  });

  it('rejects expired initData', () => {
    const now = 1_700_000_000;
    const initData = buildSignedTelegramInitData({ id: 42, first_name: 'Amir' }, BOT_TOKEN, now);
    expect(() => verifyTelegramInitData(initData, BOT_TOKEN, 60, now + 120)).toThrow(/Expired/i);
  });

  it('rejects initData signed with wrong bot token', () => {
    const now = 1_700_000_000;
    const initData = buildSignedTelegramInitData({ id: 42, first_name: 'Amir' }, BOT_TOKEN, now);
    expect(() => verifyTelegramInitData(initData, 'wrong-token', 3600, now + 10)).toThrow();
  });
});

describe('ELO Rating Calculation', () => {
  it('increases winner ELO and decreases loser ELO on equal ratings', () => {
    const res = calculateEloUpdate(1200, 1200, 1);
    expect(res.whiteNewElo).toBe(1216);
    expect(res.blackNewElo).toBe(1184);
  });

  it('keeps equal ratings unchanged on a draw', () => {
    const res = calculateEloUpdate(1200, 1200, 0.5);
    expect(res.whiteNewElo).toBe(1200);
    expect(res.blackNewElo).toBe(1200);
  });
});
