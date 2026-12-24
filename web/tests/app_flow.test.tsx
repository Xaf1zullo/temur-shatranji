import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TamerlaneGame } from '@temur/engine';
import { App } from '../src/App';
import { PUZZLES, today } from '../src/puzzles';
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

/** Workers that record what they are asked and answer when the test says so */
function useAnsweringWorkers() {
  class AnsweringWorker extends EventTarget {
    asked: Array<Record<string, unknown>> = [];
    constructor() {
      super();
      workers.push(this);
    }
    postMessage(message: Record<string, unknown>) {
      this.asked.push(message);
    }
    terminate() {}
    answer(message: Record<string, unknown>) {
      this.dispatchEvent(new MessageEvent('message', { data: { id: this.asked.at(-1)!.id, ...message } }));
    }
  }
  const workers: AnsweringWorker[] = [];
  vi.stubGlobal('Worker', AnsweringWorker);
  return workers;
}

// jsdom has no pointer events
class FakePointerEvent extends MouseEvent {
  readonly pointerId: number;
  readonly pointerType: string;
  readonly isPrimary: boolean;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
    this.pointerType = init.pointerType ?? '';
    this.isPrimary = init.isPrimary ?? false;
  }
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
  const goHome = () => fireEvent.click(screen.getAllByRole('button', { name: 'Bosh sahifaga' })[0]!);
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

  it('continues an unfinished bot game after a reload, with undo', async () => {
    render(<App />);
    await flush();
    tap('Qoralar');
    tap('Oqlar');
    tap('Qiyin');
    tap('Oʻyinni boshlash');
    tap('f3');
    tap('f4');
    cleanup();

    const { container } = render(<App />);
    await flush();
    tap('Oson');
    expect(screen.getByText(/qiyin daraja, 1-yurish/)).toBeTruthy();
    tap('Davom ettirish');
    expect(container.querySelectorAll('.move-chip')).toHaveLength(1);
    expect(screen.getByText('Bot (qiyin)')).toBeTruthy();
    tap(/Ortga qaytarish/);
    expect(container.querySelectorAll('.move-chip')).toHaveLength(0);
    tap(/Bosh sahifa/);
    expect(screen.queryByText(/tugamagan/)).toBeNull();
  });

  it('asks before a new game replaces an unfinished one', async () => {
    const { container } = render(<App />);
    await flush();
    tap(/Bitta ekranda/);
    tap('f3');
    tap('f4');
    tap(/Bosh sahifa/);
    tap('Oʻyinni boshlash');
    const dialog = () => screen.getByRole('dialog');
    expect(dialog().textContent).toMatch(/u oʻchadi/);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Davom ettirish' }));
    expect(container.querySelectorAll('.move-chip')).toHaveLength(1);
    tap(/Bosh sahifa/);
    tap('Oʻyinni boshlash');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Yangi oʻyin' }));
    expect(container.querySelectorAll('.move-chip')).toHaveLength(0);
    expect(screen.getByText('Bot (oʻrta)')).toBeTruthy();
  });

  it('ignores a saved game that is damaged or no longer legal', async () => {
    const saved = { mode: 'bot', playerColor: 'w', difficulty: 'easy' };
    localStorage.setItem('unfinishedGame', JSON.stringify({ ...saved, moves: 'x' }));
    render(<App />);
    await flush();
    expect(screen.queryByText(/tugamagan/)).toBeNull();
    cleanup();
    localStorage.setItem(
      'unfinishedGame',
      JSON.stringify({ ...saved, moves: [{ from: 'f3', to: 'f9', kind: 'normal' }] }),
    );
    render(<App />);
    await flush();
    tap('Davom ettirish');
    expect(screen.getByRole('alert').textContent).toMatch(/ochib boʻlmadi/);
  });

  it('lets the player resign against the bot', async () => {
    render(<App />);
    await flush();
    tap('Oʻyinni boshlash');
    expect(screen.queryByRole('button', { name: /Taslim/ })).toBeNull();
    tap('f3');
    tap('f4');
    tap(/Taslim boʻlish/);
    tap('Ha');
    expect(screen.getByText('Siz yutqazdingiz')).toBeTruthy();
    expect(screen.getByText('Oqlar taslim boʻldi.')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Bosh sahifaga' })[0]!);
    expect(screen.queryByText(/tugamagan/)).toBeNull();
  });

  it('teaches with exercises, puts a wrong move back, and starts an easy game', async () => {
    const { container } = render(<App />);
    await flush();
    tap('Darsni boshlash');
    expect(screen.getByText('Dars: 1 / 9')).toBeTruthy();
    // A legal Giraffe move that misses the Rook
    tap('d3');
    tap('e7');
    act(() => void vi.advanceTimersByTime(1000));
    expect(screen.getByText(/yana urinib koʻring/)).toBeTruthy();
    tap('d3');
    tap('e9');
    expect(screen.getByText('Barakalla!')).toBeTruthy();
    tap('Keyingisi');
    expect(screen.getByText('Dars: 2 / 9')).toBeTruthy();
    tap('c2');
    tap('d5');
    expect(screen.getByText('Yaxshi, davom eting.')).toBeTruthy();
    for (let i = 0; i < 8; i++) tap(/yuborish|Keyingisi|tugatish/);
    tap('Oson bot bilan oʻynash');
    expect(screen.getByText('Bot (oson)')).toBeTruthy();
    tap(/Bosh sahifa/);
    expect(screen.queryByRole('button', { name: 'Darsni boshlash' })).toBeNull();
    tap('Qoidalar');
    tap('Darsni ochish');
    expect(container.querySelectorAll('.board-piece')).toHaveLength(2);
  });

  it('explains the selected piece, unless the player has switched that off', async () => {
    render(<App />);
    await flush();
    tap(/Bitta ekranda/);
    tap('j2');
    expect(screen.getByText(/^Ot: 2 katak/)).toBeTruthy();
    tap(/Bosh sahifa/);
    tap('Sozlamalar');
    fireEvent.click(screen.getByLabelText('Oʻyin davomida tushuntirish'));
    tap('Bosh sahifa');
    tap(/Bitta ekranda/);
    tap('j2');
    expect(screen.queryByText(/^Ot: 2 katak/)).toBeNull();
  });

  it('shows a hint until the position changes, and drops one that comes too late', async () => {
    const move = { from: 'f3', to: 'f4', kind: 'normal', notation: 'f3-f4' };
    const workers = useAnsweringWorkers();
    const { container } = render(<App />);
    await flush();
    const arrows = () => container.querySelectorAll('.hint-arrow').length;
    tap(/Bitta ekranda/);
    tap('Maslahat');
    expect(arrows()).toBe(0);
    act(() => workers[0]!.answer({ type: 'move', move }));
    expect(arrows()).toBe(1);
    expect(screen.getByText('Shoh piyodasini f4 ga yuring.')).toBeTruthy();
    tap('e3');
    tap('e4');
    expect(arrows()).toBe(0);

    tap('Maslahat');
    tap(/Ortga qaytarish/);
    act(() => workers[0]!.answer({ type: 'move', move }));
    expect(arrows()).toBe(0);
    expect((screen.getByRole('button', { name: 'Maslahat' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('gives no hints against another person online', async () => {
    await startOnline();
    expect(screen.queryByRole('button', { name: 'Maslahat' })).toBeNull();
  });

  it('counts the results against the bot on each level', async () => {
    render(<App />);
    await flush();
    tap('Oson');
    for (let i = 1; i <= 2; i++) {
      tap('Oʻyinni boshlash');
      tap('f3');
      tap('f4');
      tap(/Taslim boʻlish/);
      tap('Ha');
      expect(screen.getByText(`Oson: 0 gʻalaba, 0 durang, ${i} magʻlubiyat`)).toBeTruthy();
      goHome();
    }
    tap('Qiyin');
    expect(screen.queryByText(/magʻlubiyat/)).toBeNull();
    cleanup();
    render(<App />);
    await flush();
    tap('Oson');
    expect(screen.getByText(/2 magʻlubiyat/)).toBeTruthy();
  });

  it('goes through a finished game and shows the biggest mistake', async () => {
    const workers = useAnsweringWorkers();
    const { container } = render(<App />);
    await flush();
    tap('Oʻyinni boshlash');
    tap('f3');
    tap('f4');
    act(() => workers[0]!.answer({ type: 'move', move: { from: 'f8', to: 'f7', kind: 'normal' } }));
    tap(/Taslim boʻlish/);
    tap('Ha');
    tap('Oʻyinni koʻrish');

    const asked = workers[0]!.asked.at(-1) as { type: string; fens: string[]; color: string; drawn: boolean };
    expect(asked).toMatchObject({ type: 'review', color: 'w', drawn: false });
    expect(asked.fens).toHaveLength(3);
    act(() => workers[0]!.answer({ type: 'progress', done: 0.5 }));
    expect(screen.getByText(/qidirilmoqda: 50%/)).toBeTruthy();

    const better = { from: 'e3', to: 'e4', kind: 'normal', notation: 'e3-e4' };
    act(() => workers[0]!.answer({ type: 'mistake', mistake: { ply: 0, better, punishment: null } }));
    expect(screen.getByText(/^Eng katta xato 1-yurishda: Shoh piyodasi f4 ga bordi\. Yaxshisi: /)).toBeTruthy();
    expect(container.querySelectorAll('.hint-arrow')).toHaveLength(2);
    expect((screen.getByRole('button', { name: 'Oldingi yurish' }) as HTMLButtonElement).disabled).toBe(true);

    tap('Keyingi yurish');
    expect(container.querySelectorAll('.hint-arrow')).toHaveLength(0);
    expect(container.querySelector('[aria-current="step"]')!.textContent).toBe('f3-f4');
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(container.querySelector('[aria-current="step"]')!.textContent).toBe('f8-f7');
    tap('Koʻrsatish');
    expect(container.querySelectorAll('.hint-arrow')).toHaveLength(2);

    tap('Tahlildan chiqish');
    expect(screen.getByText('Siz yutqazdingiz')).toBeTruthy();
    expect(workers[0]!.asked.at(-1)!.type).toBe('stop');
  });

  it('closes the review when the opponent starts another online game', async () => {
    const { ws } = await startOnline();
    const moveHistory = [
      { from: 'f3', to: 'f4', kind: 'normal', notation: 'f3-f4', color: 'w', moveNumber: 1 },
      { from: 'f8', to: 'f7', kind: 'normal', notation: 'f8-f7', color: 'b', moveNumber: 1 },
    ];
    act(() => ws.receive(roomState({ status: 'resigned', winner: 'w', moveHistory })));
    tap('Oʻyinni koʻrish');
    expect(screen.getByText('Oʻyin tahlili')).toBeTruthy();
    act(() => ws.receive(roomState()));
    expect(screen.queryByText('Oʻyin tahlili')).toBeNull();
  });

  it('gives a puzzle a day and counts the days in a row', async () => {
    const index = PUZZLES.findIndex((p) => p.moves.length === 3 && p.moves.every((m) => m.kind !== 'promotion'));
    const day = (n: number) => vi.setSystemTime(new Date(2026, 0, 1 + n, 12));
    day(0);
    const first = (((index - today()) % PUZZLES.length) + PUZZLES.length) % PUZZLES.length;
    const { moves, fen } = PUZZLES[index]!;
    const play = ({ from, to }: { from: string; to: string }) => {
      tap(from);
      tap(to);
    };
    const wrong = new TamerlaneGame(TamerlaneGame.fromFEN(fen).getState())
      .getLegalMoves()
      .find((m) => m.from !== moves[0]!.from && m.kind === 'normal')!;

    day(first);
    render(<App />);
    await flush();
    expect(screen.getByText('Bugungi masala: oqlar 2 yurishda yutadi.')).toBeTruthy();
    tap('Yechish');
    play(wrong);
    expect(screen.getByText(/yutuqqa olib bormaydi/)).toBeTruthy();
    act(() => void vi.advanceTimersByTime(1000));
    play(moves[0]!);
    expect(screen.getByText(/Endi oxirgi yurishni toping/)).toBeTruthy();
    act(() => void vi.advanceTimersByTime(1000));
    play(moves[2]!);
    expect(screen.getByText(/kunlaringiz: 1\./)).toBeTruthy();
    goHome();
    expect(screen.getByText(/Ertaga yangisi chiqadi\. Ketma-ket: 1 kun/)).toBeTruthy();
    cleanup();

    day(first + 1);
    render(<App />);
    await flush();
    expect(screen.getByText(/Bugungi masala.*Ketma-ket: 1 kun/)).toBeTruthy();
    cleanup();
    day(first + 2);
    render(<App />);
    await flush();
    expect(screen.queryByText(/Ketma-ket/)).toBeNull();
  });

  describe('dragging a piece', () => {
    // 100 px squares: the board starts at 0,0 with an 80 px citadel column
    const at = (sq: string) => ({
      clientX: 80 + (sq.charCodeAt(0) - 97) * 100 + 50,
      clientY: (10 - Number(sq.slice(1))) * 100 + 50,
    });
    const setup = async () => {
      vi.stubGlobal('PointerEvent', FakePointerEvent);
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
        left: 0, top: 0, width: 1260, height: 1000, right: 1260, bottom: 1000, x: 0, y: 0, toJSON: () => ({}),
      });
      const view = render(<App />);
      await flush();
      tap(/Bitta ekranda/);
      const drag = (from: string, to: { clientX: number; clientY: number }, holdMs = 0) => {
        const cell = screen.getByRole('button', { name: from });
        const pointer = { pointerId: 1, isPrimary: true, pointerType: 'touch', bubbles: true };
        fireEvent.pointerDown(cell, { ...pointer, ...at(from) });
        act(() => void vi.advanceTimersByTime(holdMs));
        fireEvent.pointerMove(cell, { ...pointer, ...to });
        const halo = view.container.querySelector('.drop-halo') !== null;
        fireEvent.pointerUp(cell, { ...pointer, ...to });
        fireEvent.click(cell);
        act(() => void vi.advanceTimersByTime(1));
        return halo;
      };
      const chips = () => [...view.container.querySelectorAll('.move-chip')].map((c) => c.textContent);
      return { ...view, drag, chips };
    };
    afterEach(() => vi.restoreAllMocks());

    it('moves it to the square it is dropped on, or just beside', async () => {
      const { drag, chips } = await setup();
      expect(drag('f3', at('f4'))).toBe(true);
      const { clientX, clientY } = at('f7');
      drag('f8', { clientX: clientX + 65, clientY });
      expect(chips()).toEqual(['1f3-f4', 'f8-f7']);
    });

    it('tells a held piece that is dragged from one held in place', async () => {
      const { drag, chips } = await setup();
      drag('f3', at('f4'), 2000);
      expect(chips()).toEqual(['1f3-f4']);
      expect(screen.queryByRole('dialog')).toBeNull();
      drag('g8', at('g8'), 2000);
      expect(screen.getByRole('dialog')).toBeTruthy();
    });

    it('puts it back when dropped where it cannot go', async () => {
      const { drag, chips, container } = await setup();
      drag('f8', at('f7')); // not this side's turn
      expect(drag('f3', at('f6'))).toBe(false);
      expect(chips()).toEqual([]);
      expect(container.querySelector('.drag-piece')).toBeNull();
      // The piece stays selected, so a tap can finish the move
      tap('f4');
      expect(chips()).toEqual(['1f3-f4']);
    });
  });

  it('builds invite links through the bot, or the site when the bot is unknown', () => {
    expect(buildInviteUrl('abc123', 'temur_bot')).toBe('https://t.me/temur_bot?start=game_abc123');
    expect(buildInviteUrl('abc123', null)).toBe(`${window.location.origin}/?startapp=game_abc123`);
  });
});
