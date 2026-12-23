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

  it('builds invite links through the bot, or the site when the bot is unknown', () => {
    expect(buildInviteUrl('abc123', 'temur_bot')).toBe('https://t.me/temur_bot?start=game_abc123');
    expect(buildInviteUrl('abc123', null)).toBe(`${window.location.origin}/?startapp=game_abc123`);
  });
});
