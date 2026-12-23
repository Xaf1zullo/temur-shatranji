import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TamerlaneGame } from '@temur/engine';
import { App } from '../src/App';
import { buildInviteUrl } from '../src/telegram';

class FakeSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = FakeSocket.CONNECTING;
  sent: Array<Record<string, unknown>> = [];
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;

  constructor() {
    FakeSocket.all.push(this);
  }
  send(data: string) {
    if (this.readyState !== FakeSocket.OPEN) throw new Error('socket is not open');
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close() {
    this.readyState = 3;
  }
  open() {
    this.readyState = FakeSocket.OPEN;
    this.onopen?.();
  }
  drop() {
    this.readyState = 3;
    this.onclose?.();
  }
  receive(msg: unknown) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

// A bot that never answers, so the board stays in the "thinking" state
class SilentWorker {
  addEventListener() {}
  removeEventListener() {}
  postMessage() {}
  terminate() {}
}

const JOIN = { type: 'game:join', gameId: 'abc123' };

describe('App game flow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.all = [];
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal('Worker', SilentWorker);
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ game: { gameId: 'abc123' } })));
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  const flush = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)));
  const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

  it('unlocks the board when a move is undone while the bot is thinking', async () => {
    const { container } = render(<App />);
    await flush();
    tap('Oʻyinni boshlash');
    tap('f3');
    tap('f4');
    expect(screen.getByText('Bot fikrlamoqda...')).toBeTruthy();

    tap(/Ortga qaytarish/);
    expect(screen.queryByText('Bot fikrlamoqda...')).toBeNull();
    tap('f3');
    expect(container.querySelectorAll('.cell-target').length).toBeGreaterThan(0);
  });

  it('re-joins the online game after the connection drops', async () => {
    render(<App />);
    await flush();
    act(() => FakeSocket.all[0]!.open());
    tap(/Doʻst bilan oʻynash/);
    await flush();
    expect(FakeSocket.all[0]!.sent).toEqual([JOIN]);

    act(() => FakeSocket.all[0]!.drop());
    await act(async () => void (await vi.advanceTimersByTimeAsync(2000)));
    expect(FakeSocket.all).toHaveLength(2);
    act(() => FakeSocket.all[1]!.open());
    expect(FakeSocket.all[1]!.sent).toEqual([JOIN]);
  });

  it('joins from an invite link even if the socket opens late', async () => {
    window.history.replaceState(null, '', '/?startapp=game_abc123');
    render(<App />);
    await flush();
    act(() => FakeSocket.all[0]!.open());
    expect(FakeSocket.all[0]!.sent).toEqual([JOIN]);
  });

  it('ignores updates for an online game the player has left', async () => {
    const { container } = render(<App />);
    await flush();
    const ws = FakeSocket.all[0]!;
    act(() => ws.open());
    tap(/Doʻst bilan oʻynash/);
    await flush();
    tap(/Bosh sahifa/);
    tap(/Bitta ekranda/);

    const other = new TamerlaneGame();
    other.makeMove({ from: 'f3', to: 'f4' });
    act(() =>
      ws.receive({
        type: 'game:state',
        state: {
          gameId: 'abc123', inviteCode: 'abc123', status: 'active', turn: 'b', winner: null,
          fen: other.toFEN(), whiteMs: 1000, blackMs: 1000, lastTickAt: 0, drawOfferBy: null,
          whitePlayer: null, blackPlayer: null,
          moveHistory: [{ from: 'f3', to: 'f4', kind: 'normal', notation: 'f3-f4', color: 'w', moveNumber: 1 }],
        },
      }),
    );
    expect(container.querySelectorAll('.move-chip')).toHaveLength(0);
  });

  const roomState = (over: Record<string, unknown> = {}) => ({
    type: 'game:state',
    state: {
      gameId: 'abc123', inviteCode: 'abc123', status: 'active', turn: 'w', winner: null,
      fen: new TamerlaneGame().toFEN(), whiteMs: 1000, blackMs: 1000, lastTickAt: 0, drawOfferBy: null,
      whitePlayer: { id: 'me', firstName: 'Ali', elo: 1200 },
      blackPlayer: { id: 'other', firstName: 'Vali', elo: 1200 },
      moveHistory: [], ...over,
    },
  });
  const startOnline = async () => {
    const view = render(<App />);
    await flush();
    const ws = FakeSocket.all[0]!;
    act(() => ws.open());
    act(() => ws.receive({ type: 'auth:ok', user: { id: 'me', firstName: 'Ali', elo: 1200 } }));
    act(() => ws.receive({ type: 'matchmaking:matched', gameId: 'abc123', color: 'w' }));
    act(() => ws.receive(roomState()));
    return { ws, view };
  };

  it('offers the way back to a running online game until it ends', async () => {
    const { ws } = await startOnline();
    tap(/Bosh sahifa/);
    expect(screen.getByText(/Vali bilan oʻyiningiz davom etmoqda/)).toBeTruthy();
    ws.sent.length = 0;
    tap('Oʻyinga qaytish');
    expect(ws.sent).toEqual([JOIN]);
    act(() => ws.receive(roomState()));
    tap(/Bosh sahifa/);
    act(() => ws.receive(roomState({ status: 'timeout', winner: 'b' })));
    expect(screen.queryByText(/davom etmoqda/)).toBeNull();
  });

  it('offers and accepts another game after an online one', async () => {
    const { ws } = await startOnline();
    act(() => ws.receive(roomState({ status: 'resigned', winner: 'w', rated: false })));
    expect(screen.getByText(/Reyting oʻzgarmadi/)).toBeTruthy();
    act(() => ws.receive({ type: 'game:rematch_offered', gameId: 'abc123', by: 'b' }));
    tap('Roziman');
    expect(ws.sent.at(-1)).toEqual({ type: 'game:rematch', gameId: 'abc123' });
    act(() => ws.receive({ type: 'game:rematch_unavailable', gameId: 'abc123' }));
    expect(screen.getByText('Raqib chiqib ketdi')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Roziman' })).toBeNull();
  });

  it('says so when a move is refused or cannot be sent', async () => {
    const { ws } = await startOnline();
    act(() => ws.receive({ type: 'error', code: 'ACTION_FAILED', message: 'Not your turn' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Amal bajarilmadi/);
    expect(ws.sent.at(-1)).toEqual(JOIN);
    act(() => ws.drop());
    tap('f3');
    tap('f4');
    expect(screen.getAllByRole('alert').at(-1)!.textContent).toMatch(/aloqa yoʻq/);
  });

  it('shows captured pieces in an online game', async () => {
    const { ws, view } = await startOnline();
    const pawn = { id: 'x', color: 'b', type: 'P', pawnKind: 'PN' };
    act(() => ws.receive(roomState({ captured: { w: [pawn], b: [] } })));
    expect(view.container.querySelectorAll('.captured-icons svg')).toHaveLength(1);
  });

  it('remembers settings and choices for the next visit', async () => {
    render(<App />);
    await flush();
    tap('Qiyin');
    tap('Sozlamalar');
    fireEvent.click(screen.getByLabelText('Ovoz effektlari'));
    cleanup();
    render(<App />);
    await flush();
    expect(screen.getByRole('button', { name: 'Qiyin' }).getAttribute('aria-pressed')).toBe('true');
    tap('Sozlamalar');
    expect((screen.getByLabelText('Ovoz effektlari') as HTMLInputElement).checked).toBe(false);
  });

  it('builds invite links through the bot, or the site when the bot is unknown', () => {
    expect(buildInviteUrl('abc123', 'temur_bot')).toBe('https://t.me/temur_bot?start=game_abc123');
    expect(buildInviteUrl('abc123', null)).toBe(`${window.location.origin}/?startapp=game_abc123`);
  });
});
