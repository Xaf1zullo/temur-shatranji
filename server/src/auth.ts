import crypto from 'node:crypto';

export interface TelegramUserPayload {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

export interface VerifiedInitData {
  user: TelegramUserPayload;
  authDate: number;
  startParam?: string;
  queryId?: string;
}

/**
 * Validates Telegram WebApp initData using HMAC-SHA256 per Telegram's specification:
 * secret_key = HMAC_SHA256("WebAppData", bot_token)
 * expected_hash = HMAC_SHA256(secret_key, data_check_string)
 */
export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds = 86400,
  nowSeconds = Math.floor(Date.now() / 1000),
): VerifiedInitData {
  if (!initData || !botToken) {
    throw new Error('Missing initData or botToken');
  }

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) {
    throw new Error('Invalid or missing Telegram initData hash');
  }

  const entries: Array<[string, string]> = [];
  for (const [key, value] of params.entries()) {
    if (key !== 'hash') {
      entries.push([key, value]);
    }
  }
  entries.sort(([a], [b]) => a.localeCompare(b));
  const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHashHex = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const actualBuf = Buffer.from(hash.toLowerCase(), 'hex');
  const expectedBuf = Buffer.from(computedHashHex.toLowerCase(), 'hex');
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    throw new Error('Invalid Telegram initData signature');
  }

  const authDateRaw = params.get('auth_date');
  const authDate = Number(authDateRaw);
  if (!Number.isInteger(authDate) || authDate <= 0) {
    throw new Error('Invalid auth_date in initData');
  }
  if (maxAgeSeconds > 0 && nowSeconds - authDate > maxAgeSeconds) {
    throw new Error('Expired Telegram initData');
  }

  const userJson = params.get('user');
  if (!userJson) {
    throw new Error('Missing user payload in initData');
  }

  let user: TelegramUserPayload;
  try {
    user = JSON.parse(userJson) as TelegramUserPayload;
  } catch {
    throw new Error('Malformed user JSON in initData');
  }
  if (!user || typeof user.id !== 'number' || !user.first_name) {
    throw new Error('Incomplete user payload in initData');
  }

  return {
    user,
    authDate,
    startParam: params.get('start_param') ?? undefined,
    queryId: params.get('query_id') ?? undefined,
  };
}

/**
 * Helper for tests and local tooling to build validly signed initData.
 */
export function buildSignedTelegramInitData(
  user: TelegramUserPayload,
  botToken: string,
  authDate = Math.floor(Date.now() / 1000),
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams();
  params.set('auth_date', String(authDate));
  params.set('user', JSON.stringify(user));
  for (const [k, v] of Object.entries(extra)) {
    params.set(k, v);
  }

  const entries: Array<[string, string]> = [];
  for (const [k, v] of params.entries()) {
    entries.push([k, v]);
  }
  entries.sort(([a], [b]) => a.localeCompare(b));
  const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  params.set('hash', hash);
  return params.toString();
}
