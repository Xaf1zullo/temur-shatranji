export interface TelegramWebApp {
  initData: string;
  initDataUnsafe: {
    user?: {
      id: number;
      first_name: string;
      last_name?: string;
      username?: string;
      language_code?: string;
      photo_url?: string;
    };
    start_param?: string;
  };
  colorScheme: 'light' | 'dark';
  themeParams: {
    bg_color?: string;
    text_color?: string;
    hint_color?: string;
    link_color?: string;
    button_color?: string;
    button_text_color?: string;
    secondary_bg_color?: string;
  };
  ready: () => void;
  expand: () => void;
  openTelegramLink?: (url: string) => void;
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged: () => void;
  };
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
  MainButton?: {
    setText: (text: string) => void;
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getTelegramWebApp(): TelegramWebApp | null {
  return typeof window !== 'undefined' ? window.Telegram?.WebApp ?? null : null;
}

export function initTelegramWebApp(): void {
  const tg = getTelegramWebApp();
  if (!tg) return;
  tg.ready();
  tg.expand();

  const root = document.documentElement;
  if (tg.colorScheme === 'dark') {
    root.dataset.theme = 'dark';
  } else {
    root.dataset.theme = 'light';
  }
}

export function getStartParam(): string | null {
  const tg = getTelegramWebApp();
  if (tg?.initDataUnsafe?.start_param) return tg.initDataUnsafe.start_param;
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    return params.get('startapp');
  }
  return null;
}

/**
 * Link a friend can open to join a game. With a known bot it opens the bot chat, whose
 * /start game_<id> reply has the button that opens the Mini App signed in to Telegram.
 * Without one (local development) it points at this site directly.
 */
export function buildInviteUrl(gameId: string, botUsername: string | null): string {
  return botUsername
    ? `https://t.me/${botUsername}?start=game_${gameId}`
    : `${window.location.origin}/?startapp=game_${gameId}`;
}

export function hapticImpact(
  enabled: boolean,
  style: 'light' | 'medium' | 'heavy' = 'light',
): void {
  if (!enabled) return;
  getTelegramWebApp()?.HapticFeedback?.impactOccurred(style);
}

export function hapticNotify(
  enabled: boolean,
  type: 'error' | 'success' | 'warning',
): void {
  if (!enabled) return;
  getTelegramWebApp()?.HapticFeedback?.notificationOccurred(type);
}

export function getDevUserId(): string {
  if (typeof window === 'undefined') return '1001';
  const key = 'temur_dev_uid';
  let uid = localStorage.getItem(key);
  if (!uid) {
    uid = String(Math.floor(10000 + Math.random() * 90000));
    localStorage.setItem(key, uid);
  }
  return uid;
}
