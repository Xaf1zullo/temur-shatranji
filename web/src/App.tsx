import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import * as m from 'motion/react-m';
import {
  TamerlaneGame,
  generateLegalMoves,
  toFEN,
  type Color,
  type GameState,
  type Move,
  type Piece,
  type SquareId,
} from '@temur/engine';
import type { AiDifficulty } from './ai/aiEngine';
import type { MoveRequest, WorkerAnswer, WorkerRequest } from './ai/ai.worker';
import type { Mistake, ReviewRequest } from './ai/review';
import { addResult, describeResults, restoreBotResults } from './botResults';
import { BoardView } from './components/BoardView';
import { HomeHero } from './components/HomeHero';
import { Icon, type IconName } from './components/Icons';
import { ConfirmModal } from './components/ConfirmModal';
import { LessonScreen } from './components/LessonScreen';
import { PieceGuideModal } from './components/PieceGuideModal';
import { PieceIcon } from './components/PieceIcon';
import { PuzzleScreen } from './components/PuzzleScreen';
import { ReviewScreen } from './components/ReviewScreen';
import {
  LeaderboardScreen,
  ProfileScreen,
  RulesScreen,
  SettingsScreen,
  type AppSettings,
  type GameHistoryItem,
  type UserProfile,
} from './components/Screens';
import { ShareModal } from './components/ShareModal';
import { SegmentedControl } from './components/SegmentedControl';
import { describeHint, describePiece, explainEnd, explainSituation } from './coach';
import { uz } from './i18n';
import { playSound } from './sound';
import { hasServer } from './hosting';
import { gamePositions } from './positions';
import { puzzleOf, restorePuzzleRecord, solvedOn, streakOn, today } from './puzzles';
import { drawResultCard } from './shareCard';
import { movesToSave, replaySavedGame, restoreSavedGame } from './savedGame';
import { oneOf, usePersistentState } from './usePersistentState';
import {
  buildInviteUrl,
  getDevUserId,
  getStartParam,
  getTelegramWebApp,
  hapticImpact,
  hapticNotify,
  initTelegramWebApp,
} from './telegram';

type TabId = 'home' | 'leaderboard' | 'rules' | 'profile' | 'settings';
type TimeControl = '3+2' | '5+3' | '10+0';
type PlayMode = 'online' | 'friend' | 'bot' | 'local';

interface OnlineRoomMeta {
  gameId: string;
  inviteCode: string;
  myColor: Color | null;
  status: string;
  whiteMs: number;
  blackMs: number;
  lastTickAt: number;
  drawOfferBy: Color | null;
  whiteName: string;
  blackName: string;
  whiteElo?: number;
  blackElo?: number;
  rated: boolean | null;
}

/** A running online game the player has stepped out of */
interface PausedGame {
  gameId: string;
  opponent: string;
  myColor: Color;
}

const DEFAULT_SETTINGS: AppSettings = { sound: true, haptics: true, showCoords: true, tips: true };
const NOTICE_MS = 4000;
const HINT_THINK_MS = 1000;

const BOT_LEVELS: AiDifficulty[] = ['easy', 'medium', 'hard'];
const TIME_CONTROLS: TimeControl[] = ['3+2', '5+3', '10+0'];

const NAV_ITEMS: Array<{ id: TabId; icon: IconName; label: string }> = [
  { id: 'home', icon: 'play', label: uz.nav.home },
  { id: 'leaderboard', icon: 'leaderboard', label: uz.nav.leaderboard },
  { id: 'rules', icon: 'rules', label: uz.nav.rules },
  { id: 'profile', icon: 'profile', label: uz.nav.profile },
  { id: 'settings', icon: 'settings', label: uz.nav.settings },
];
const SERVER_TABS: TabId[] = ['leaderboard', 'profile'];
const VISIBLE_NAV = NAV_ITEMS.filter(({ id }) => hasServer || !SERVER_TABS.includes(id));

const SCREEN_IN = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  transition: { duration: 0.18 },
};

/** For panels that need an answer or announce the result */
const POP_IN = {
  initial: { opacity: 0, scale: 0.94 },
  animate: { opacity: 1, scale: 1 },
  transition: { type: 'spring', stiffness: 420, damping: 26 },
} as const;

const NOTICE_IN = {
  initial: { opacity: 0, y: -16 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -16 },
  transition: { duration: 0.18 },
};

const scrollToLatestMove = (list: HTMLOListElement | null) => {
  if (list) {
    list.scrollLeft = list.scrollWidth;
    list.scrollTop = list.scrollHeight;
  }
};

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const App: React.FC = () => {
  const [tab, setTab] = useState<TabId>('home');
  const [activeMode, setActiveMode] = useState<PlayMode | null>(null);
  const [timeControl, setTimeControl] = usePersistentState('timeControl', oneOf(TIME_CONTROLS, '5+3'));
  const [botDifficulty, setBotDifficulty] = usePersistentState('botDifficulty', oneOf(BOT_LEVELS, 'medium'));
  const [botPlayerColor, setBotPlayerColor] = usePersistentState(
    'botPlayerColor',
    oneOf<Color>(['w', 'b'], 'w'),
  );
  const [botThinking, setBotThinking] = useState(false);
  const [lessonOpen, setLessonOpen] = useState(false);
  const [botResults, setBotResults] = usePersistentState('botResults', restoreBotResults);
  const [puzzleRecord, setPuzzleRecord] = usePersistentState('puzzle', restorePuzzleRecord);
  /** The day whose puzzle is open; it does not change under the player at midnight */
  const [puzzleDay, setPuzzleDay] = useState<number | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [picture, setPicture] = useState<Blob | null>(null);
  const [preparingPicture, setPreparingPicture] = useState(false);
  const [lessonDone, setLessonDone] = usePersistentState('lessonDone', (stored) => stored === true);
  const [selectedSq, setSelectedSq] = useState<SquareId | null>(null);
  /** A suggestion, still without a move while it is being worked out; good for one position only */
  const [hint, setHint] = useState<{ position: GameState; move?: Move; text?: string } | null>(null);

  const [game, setGame] = useState<TamerlaneGame>(() => new TamerlaneGame());
  const [gameTick, setGameTick] = useState(0); // forces React re-render on mutable TamerlaneGame wrapper
  const [flipped, setFlipped] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: SquareId; to: SquareId } | null>(null);
  const [inspectedPiece, setInspectedPiece] = useState<Piece | null>(null);
  const [resignConfirm, setResignConfirm] = useState(false);

  const [savedGame, setSavedGame] = usePersistentState('unfinishedGame', restoreSavedGame);
  /** A new game the player asked for while another is unfinished */
  const [confirmStart, setConfirmStart] = useState<'bot' | 'local' | null>(null);

  const [settings, setSettings] = usePersistentState<AppSettings>('settings', (stored) => ({
    ...DEFAULT_SETTINGS,
    ...(stored as Partial<AppSettings> | null),
  }));

  // Online / Telegram state
  const [user, setUser] = useState<UserProfile | null>(null);
  const [leaderboard, setLeaderboard] = useState<UserProfile[]>([]);
  const [loadingLb, setLoadingLb] = useState(false);
  const [userGames, setUserGames] = useState<GameHistoryItem[]>([]);
  const [searchingOnline, setSearchingOnline] = useState(false);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomMeta | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [pausedGame, setPausedGame] = useState<PausedGame | null>(null);
  const [rematch, setRematch] = useState<{ by: Color } | 'unavailable' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [botUsername, setBotUsername] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  // Id of the online game on screen; a ref so WebSocket callbacks always see the current value
  const activeGameIdRef = useRef<string | null>(null);
  // What was last heard of the online game, to notice a new move or the end of the game
  const heardRef = useRef<{ gameId: string; moves: number; status: string } | null>(null);
  const feedbackRef = useRef<(next: GameState, isCapture: boolean) => void>(() => {});
  const userIdRef = useRef<string | null>(null);
  const exitGameRef = useRef(() => {});
  const workerRef = useRef<Worker | null>(null);
  const aiReqIdRef = useRef(0);
  const cancelHintRef = useRef<(() => void) | null>(null);
  const [clockDisplay, setClockDisplay] = useState<{ w: number; b: number }>({ w: 300_000, b: 300_000 });

  const state: GameState = useMemo(() => {
    void gameTick;
    return game.getState();
  }, [game, gameTick]);

  const legalMoves = useMemo(() => {
    void gameTick;
    return generateLegalMoves(state);
  }, [state, gameTick]);

  const authHeaders = (): Record<string, string> => {
    const tg = getTelegramWebApp();
    if (tg?.initData) {
      return { 'x-telegram-init-data': tg.initData };
    }
    return { 'x-dev-user-id': getDevUserId() };
  };

  // Subscribe to an online game now, or as soon as the socket (re)connects
  const subscribeToGame = (gameId: string) => {
    activeGameIdRef.current = gameId;
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'game:join', gameId }));
    }
  };

  /** Sends to the server, or tells the player that it cannot be done right now */
  const sendWs = (message: { type: string; [key: string]: unknown }): boolean => {
    const ws = wsRef.current;
    if (ws?.readyState !== WebSocket.OPEN) {
      setNotice(uz.game.notConnected);
      return false;
    }
    ws.send(JSON.stringify(message));
    return true;
  };

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(id);
  }, [notice]);

  // Init Telegram WebApp & Authenticate
  useEffect(() => {
    initTelegramWebApp();
    if (!hasServer) return;
    const fetchAuth = async () => {
      try {
        const res = await fetch('/api/me', { headers: authHeaders() });
        if (res.ok) {
          const data = (await res.json()) as { user: UserProfile };
          setUser(data.user);
        }
      } catch {
        // Offline / standalone mode
      }
    };
    void fetchAuth();

    fetch('/api/config')
      .then((r) => r.json())
      .then((d: { botUsername?: string | null }) => setBotUsername(d.botUsername ?? null))
      .catch(() => {});
  }, []);

  // Telegram BackButton integration
  useEffect(() => {
    const tg = getTelegramWebApp();
    if (!tg?.BackButton) return;
    if (activeMode || lessonOpen || puzzleDay !== null) {
      const onBack = () => {
        if (reviewing) setReviewing(false);
        else if (activeMode) exitGameRef.current();
        else {
          setLessonOpen(false);
          setPuzzleDay(null);
        }
      };
      tg.BackButton.show();
      tg.BackButton.onClick(onBack);
      return () => {
        tg.BackButton?.offClick(onBack);
        tg.BackButton?.hide();
      };
    }
    tg.BackButton.hide();
  }, [activeMode, lessonOpen, puzzleDay, reviewing]);

  // Connect WebSocket with automatic reconnect
  useEffect(() => {
    if (!hasServer) return;
    let closedByEffect = false;
    let retryTimer: number | null = null;

    const connectWs = () => {
      const tg = getTelegramWebApp();
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = tg?.initData
        ? `initData=${encodeURIComponent(tg.initData)}`
        : `devUserId=${encodeURIComponent(getDevUserId())}`;
      const ws = new WebSocket(`${proto}//${window.location.host}/ws?${qs}`);
      wsRef.current = ws;

      ws.onopen = () => {
        setReconnecting(false);
        if (activeGameIdRef.current) {
          subscribeToGame(activeGameIdRef.current);
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
          if (msg.type === 'auth:ok') {
            const me = msg.user as UserProfile;
            userIdRef.current = me.id;
            setUser(me);
          } else if (msg.type === 'matchmaking:matched') {
            const gameId = String(msg.gameId);
            const myColor = msg.color as Color;
            setSearchingOnline(false);
            const previous = activeGameIdRef.current;
            if (previous) ws.send(JSON.stringify({ type: 'game:leave', gameId: previous }));
            setActiveMode('online');
            setRematch(null);
            setResignConfirm(false);
            setFlipped(myColor === 'b');
            subscribeToGame(gameId);
          } else if (msg.type === 'game:state') {
            const roomState = msg.state as {
              gameId: string;
              inviteCode: string;
              status: string;
              turn: Color;
              winner: Color | null;
              fen: string;
              whiteMs: number;
              blackMs: number;
              lastTickAt: number;
              drawOfferBy: Color | null;
              rated?: boolean | null;
              captured?: { w: Piece[]; b: Piece[] };
              whitePlayer: { id: string; firstName: string; elo: number } | null;
              blackPlayer: { id: string; firstName: string; elo: number } | null;
              moveHistory: Array<{
                from: string;
                to: string;
                kind: string;
                notation: string;
                color: Color;
                moveNumber: number;
              }>;
            };

            // A game that is not on screen: offer the way back while it is running
            if (roomState.gameId !== activeGameIdRef.current) {
              const myId = userIdRef.current;
              const myColor = roomState.whitePlayer?.id === myId ? 'w' : 'b';
              const opponent = myColor === 'w' ? roomState.blackPlayer : roomState.whitePlayer;
              const isMine = myId !== null && [roomState.whitePlayer?.id, roomState.blackPlayer?.id].includes(myId);
              if (isMine && roomState.status === 'active') {
                setPausedGame({ gameId: roomState.gameId, opponent: opponent?.firstName ?? '', myColor });
              } else {
                setPausedGame((prev) => (prev?.gameId === roomState.gameId ? null : prev));
              }
              return;
            }
            setPausedGame((prev) => (prev?.gameId === roomState.gameId ? null : prev));

            const synced = TamerlaneGame.fromFEN(roomState.fen);
            const gs = synced.getState();
            gs.status = (roomState.status === 'waiting' ? 'active' : roomState.status) as GameState['status'];
            gs.winner = roomState.winner;
            gs.capturedByWhite = roomState.captured?.w ?? [];
            gs.capturedByBlack = roomState.captured?.b ?? [];
            gs.moveHistory = roomState.moveHistory.map((m) => ({
              move: {
                from: m.from,
                to: m.to,
                kind: m.kind as Move['kind'],
                notation: m.notation,
              },
              notation: m.notation,
              fenAfter: roomState.fen,
              color: m.color,
              moveNumber: m.moveNumber,
            }));

            setGame(synced);
            setGameTick((t) => t + 1);
            const last = roomState.moveHistory[roomState.moveHistory.length - 1];
            setLastMove(last ? { from: last.from, to: last.to } : null);
            const heard = heardRef.current;
            const moves = roomState.moveHistory.length;
            heardRef.current = { gameId: roomState.gameId, moves, status: roomState.status };

            setUser((prevUser) => {
              const myColor: Color | null =
                prevUser && roomState.whitePlayer?.id === prevUser.id
                  ? 'w'
                  : prevUser && roomState.blackPlayer?.id === prevUser.id
                    ? 'b'
                    : null;
              if (myColor === 'b') setFlipped(true);
              setOnlineRoom({
                gameId: roomState.gameId,
                inviteCode: roomState.inviteCode,
                myColor,
                status: roomState.status,
                whiteMs: roomState.whiteMs,
                blackMs: roomState.blackMs,
                lastTickAt: Date.now(),
                drawOfferBy: roomState.drawOfferBy,
                whiteName: roomState.whitePlayer?.firstName ?? uz.game.white,
                blackName: roomState.blackPlayer?.firstName ?? uz.game.black,
                whiteElo: roomState.whitePlayer?.elo,
                blackElo: roomState.blackPlayer?.elo,
                rated: roomState.rated ?? null,
              });
              setClockDisplay({ w: roomState.whiteMs, b: roomState.blackMs });
              return prevUser;
            });

            if (
              heard?.gameId === roomState.gameId &&
              (moves > heard.moves || heard.status !== roomState.status)
            ) {
              feedbackRef.current(gs, Boolean(last?.notation.includes('x')));
            }
          } else if (msg.type === 'game:draw_offered') {
            const by = msg.by as Color;
            setOnlineRoom((prev) => (prev ? { ...prev, drawOfferBy: by } : prev));
          } else if (msg.type === 'game:draw_declined') {
            setOnlineRoom((prev) => {
              if (prev?.drawOfferBy && prev.drawOfferBy === prev.myColor) setNotice(uz.game.drawDeclined);
              return prev ? { ...prev, drawOfferBy: null } : prev;
            });
          } else if (msg.type === 'game:rematch_offered' && msg.gameId === activeGameIdRef.current) {
            setRematch({ by: msg.by as Color });
          } else if (msg.type === 'game:rematch_unavailable' && msg.gameId === activeGameIdRef.current) {
            setRematch('unavailable');
          } else if (msg.type === 'error') {
            if (msg.code === 'OPPONENT_LEFT') {
              setRematch('unavailable');
              return;
            }
            if (msg.code !== 'ACTION_FAILED') return;
            setNotice(uz.game.actionFailed);
            // Show the position the server holds, in case this screen is behind
            const shown = heardRef.current?.gameId;
            if (shown && shown === activeGameIdRef.current) subscribeToGame(shown);
          }
        } catch {
          // ignore malformed WS messages
        }
      };

      ws.onclose = () => {
        if (closedByEffect) return;
        setReconnecting(true);
        retryTimer = window.setTimeout(connectWs, 2000);
      };
    };

    connectWs();
    return () => {
      closedByEffect = true;
      if (retryTimer !== null) clearTimeout(retryTimer);
      wsRef.current?.close();
    };
  }, []);

  // Handle startapp=game_<id> deep link
  useEffect(() => {
    const startParam = getStartParam();
    if (hasServer && startParam && startParam.startsWith('game_')) {
      const gameId = startParam.slice('game_'.length);
      if (gameId) {
        void joinFriendGame(gameId);
      }
    }
  }, []);

  // Tick local display clocks for online games
  useEffect(() => {
    if (!onlineRoom || onlineRoom.status !== 'active' || state.moveHistory.length === 0) return;
    const id = window.setInterval(() => {
      const elapsed = Date.now() - onlineRoom.lastTickAt;
      setClockDisplay({
        w: state.turn === 'w' ? Math.max(0, onlineRoom.whiteMs - elapsed) : onlineRoom.whiteMs,
        b: state.turn === 'b' ? Math.max(0, onlineRoom.blackMs - elapsed) : onlineRoom.blackMs,
      });
    }, 250);
    return () => clearInterval(id);
  }, [onlineRoom, state.turn, state.moveHistory.length]);

  // Setup Web Worker for Bot AI
  useEffect(() => {
    const worker = new Worker(new URL('./ai/ai.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  // Keep the unfinished bot or one-screen game for the next visit
  useEffect(() => {
    if (activeMode !== 'bot' && activeMode !== 'local') return;
    setSavedGame(
      state.status === 'active' && state.moveHistory.length > 0
        ? {
            mode: activeMode,
            playerColor: botPlayerColor,
            difficulty: botDifficulty,
            moves: movesToSave(state),
          }
        : null,
    );
  }, [activeMode, botDifficulty, botPlayerColor, state]);

  /** Sends the worker a request; returns a way to ignore the answers, or null without a worker */
  const askWorker = (
    request: Omit<MoveRequest, 'id'> | (ReviewRequest & { type: 'review' }),
    onAnswer: (answer: WorkerAnswer) => void,
  ) => {
    const worker = workerRef.current;
    if (!worker) return null;
    const send = (message: WorkerRequest) => worker.postMessage(message);
    const id = ++aiReqIdRef.current;
    const onMessage = (ev: MessageEvent<WorkerAnswer>) => {
      if (ev.data.id !== id) return;
      if (ev.data.type !== 'progress') worker.removeEventListener('message', onMessage);
      onAnswer(ev.data);
    };
    worker.addEventListener('message', onMessage);
    send({ ...request, id });
    return () => {
      worker.removeEventListener('message', onMessage);
      if (request.type === 'review') send({ type: 'stop', id: ++aiReqIdRef.current });
    };
  };

  /** Asks for a move in the position on screen */
  const askMove = (difficulty: AiDifficulty, timeMs: number | undefined, onMove: (move: Move | null) => void) =>
    askWorker(
      {
        type: 'move',
        fen: toFEN(state),
        // Only positions since the last capture or pawn move can come up again
        pastFens: state.undoStack.slice(state.undoStack.length - state.halfMoveClock).map(toFEN),
        difficulty,
        timeMs,
      },
      (answer) => answer.type === 'move' && onMove(answer.move),
    );

  const analyseGame = (
    request: ReviewRequest,
    onProgress: (done: number) => void,
    onResult: (mistake: Mistake | null) => void,
  ) =>
    askWorker({ ...request, type: 'review' }, (answer) => {
      if (answer.type === 'progress') onProgress(answer.done);
      if (answer.type === 'mistake') onResult(answer.mistake);
    }) ?? (() => {});

  const askHint = () => {
    setHint({ position: state });
    cancelHintRef.current = askMove('hard', HINT_THINK_MS, (move) =>
      setHint(move && { position: state, move, text: describeHint(state, move) }),
    );
  };

  // A hint is about one position: a move, an undo or another game ends it
  useEffect(
    () => () => {
      cancelHintRef.current?.();
      cancelHintRef.current = null;
      setHint(null);
    },
    [state, activeMode],
  );

  // Trigger AI move when it's Bot's turn
  useEffect(() => {
    if (activeMode !== 'bot' || state.status !== 'active') return;
    const aiColor: Color = botPlayerColor === 'w' ? 'b' : 'w';
    if (state.turn !== aiColor) return;

    const cancel = askMove(botDifficulty, undefined, (move) => {
      setBotThinking(false);
      if (!move) return;
      const next = game.makeMove(move);
      setLastMove({ from: move.from, to: move.to });
      setGameTick((t) => t + 1);
      triggerMoveFeedback(next, Boolean(move.captured));
    });
    if (!cancel) return;
    setBotThinking(true);

    return () => {
      // The search is abandoned (undo, exit, new game): drop its answer and unlock the board
      cancel();
      setBotThinking(false);
    };
  }, [activeMode, botDifficulty, botPlayerColor, game, gameTick, state.status, state.turn]);

  // Fetch leaderboard / profile when switching tabs
  useEffect(() => {
    if (tab === 'leaderboard') {
      setLoadingLb(true);
      fetch('/api/leaderboard?limit=30')
        .then((r) => r.json())
        .then((d: { leaderboard?: UserProfile[] }) => setLeaderboard(d.leaderboard ?? []))
        .catch(() => {})
        .finally(() => setLoadingLb(false));
    } else if (tab === 'profile' && user) {
      fetch('/api/me', { headers: authHeaders() })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { user?: UserProfile } | null) => d?.user && setUser(d.user))
        .catch(() => {});
      fetch(`/api/users/${user.id}/games`)
        .then((r) => r.json())
        .then((d: { games?: GameHistoryItem[] }) => setUserGames(d.games ?? []))
        .catch(() => {});
    }
  }, [tab, user?.id]);

  const triggerMoveFeedback = (nextState: GameState, isCapture: boolean) => {
    if (nextState.status !== 'active') {
      if (activeMode === 'bot') {
        setBotResults((results) => addResult(results, botDifficulty, nextState.winner, botPlayerColor));
      }
      const myColor =
        activeMode === 'bot' ? botPlayerColor : activeMode === 'local' ? null : (onlineRoom?.myColor ?? null);
      const lost = nextState.winner !== null && myColor !== null && nextState.winner !== myColor;
      playSound(settings.sound, nextState.winner === null ? 'draw' : lost ? 'lose' : 'win');
      hapticNotify(settings.haptics, lost ? 'warning' : 'success');
    } else if (nextState.inCheck) {
      playSound(settings.sound, 'check');
      hapticNotify(settings.haptics, 'warning');
    } else if (isCapture) {
      playSound(settings.sound, 'capture');
      hapticImpact(settings.haptics, 'medium');
    } else {
      playSound(settings.sound, 'move');
      hapticImpact(settings.haptics, 'light');
    }
  };

  feedbackRef.current = triggerMoveFeedback;

  const handleBoardMove = (move: Move) => {
    if (activeMode === 'online' || activeMode === 'friend') {
      if (!onlineRoom) return;
      sendWs({
        type: 'game:move',
        gameId: onlineRoom.gameId,
        from: move.from,
        to: move.to,
        kind: move.kind,
      });
      return;
    }

    const next = game.makeMove(move);
    setLastMove({ from: move.from, to: move.to });
    setGameTick((t) => t + 1);
    triggerMoveFeedback(next, Boolean(move.captured));
  };

  const requestLocalGame = (mode: 'bot' | 'local') => {
    if (savedGame) setConfirmStart(mode);
    else startLocalGame(mode);
  };

  const continueSavedGame = () => {
    setConfirmStart(null);
    if (!savedGame) return;
    const restored = replaySavedGame(savedGame);
    if (!restored) {
      setSavedGame(null);
      setNotice(uz.home.savedGameLost);
      return;
    }
    const last = savedGame.moves[savedGame.moves.length - 1]!;
    setGame(restored);
    setGameTick((t) => t + 1);
    setLastMove({ from: last.from, to: last.to });
    setBotDifficulty(savedGame.difficulty);
    setBotPlayerColor(savedGame.playerColor);
    setActiveMode(savedGame.mode);
    setFlipped(savedGame.mode === 'bot' && savedGame.playerColor === 'b');
  };

  const resign = () => {
    setResignConfirm(false);
    if (onlineRoom) {
      sendWs({ type: 'game:resign', gameId: onlineRoom.gameId });
      return;
    }
    const next = game.resign(botPlayerColor);
    setGameTick((t) => t + 1);
    triggerMoveFeedback(next, false);
  };

  const startLocalGame = (mode: 'bot' | 'local') => {
    const fresh = new TamerlaneGame();
    setConfirmStart(null);
    setGame(fresh);
    setGameTick((t) => t + 1);
    setLastMove(null);
    activeGameIdRef.current = null;
    setOnlineRoom(null);
    setResignConfirm(false);
    setActiveMode(mode);
    setFlipped(mode === 'bot' && botPlayerColor === 'b');
    playSound(settings.sound, 'start');
  };

  const startOnlineQueue = () => {
    if (sendWs({ type: 'queue:join', timeControl })) setSearchingOnline(true);
  };

  const cancelOnlineQueue = () => {
    setSearchingOnline(false);
    sendWs({ type: 'queue:leave' });
  };

  const createFriendGame = async () => {
    const res = await fetch('/api/games', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ timeControl, color: 'w' }),
    }).catch(() => null);
    if (!res?.ok) {
      setNotice(uz.game.notConnected);
      return;
    }
    const { game: created } = (await res.json()) as { game: { gameId: string } };
    setActiveMode('friend');
    setFlipped(false);
    subscribeToGame(created.gameId);
  };

  const joinFriendGame = async (gameId: string) => {
    const res = await fetch(`/api/games/${gameId}/join`, {
      method: 'POST',
      headers: authHeaders(),
    }).catch(() => null);
    if (!res?.ok) {
      setNotice(res?.status === 404 ? uz.game.gameNotFound : uz.game.notConnected);
      return;
    }
    setActiveMode('friend');
    subscribeToGame(gameId);
  };

  const resumeGame = ({ gameId, myColor }: PausedGame) => {
    setPausedGame(null);
    setActiveMode('online');
    setFlipped(myColor === 'b');
    subscribeToGame(gameId);
  };

  const exitGame = () => {
    if (onlineRoom?.status === 'active' && onlineRoom.myColor) {
      const { gameId, myColor, whiteName, blackName } = onlineRoom;
      setPausedGame({ gameId, myColor, opponent: myColor === 'w' ? blackName : whiteName });
    } else if (onlineRoom && onlineRoom.status !== 'waiting' && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'game:leave', gameId: onlineRoom.gameId }));
    }
    setRematch(null);
    setReviewing(false);
    setActiveMode(null);
    activeGameIdRef.current = null;
    setOnlineRoom(null);
    setResignConfirm(false);
    setBotThinking(false);
  };

  exitGameRef.current = exitGame;

  // Another game has begun, for example a rematch the opponent accepted
  useEffect(() => {
    if (state.status === 'active') setReviewing(false);
  }, [state.status]);

  const positions = useMemo(
    () => (activeMode && state.status !== 'active' && state.moveHistory.length > 1 ? gamePositions(state) : null),
    [activeMode, state],
  );

  const shareResult = async (winnerLabel: string) => {
    const myColor = activeMode === 'bot' ? botPlayerColor : (onlineRoom?.myColor ?? null);
    const outcome = state.winner === null ? 'draw' : state.winner === myColor ? 'won' : 'lost';
    const title = myColor
      ? uz.share[activeMode === 'bot' ? (`${outcome}Bot` as const) : (`${outcome}Online` as const)].replace('{level}', uz.home[botDifficulty])
      : winnerLabel;
    setPreparingPicture(true);
    try {
      const card = await drawResultCard(state, flipped, {
        game: uz.app.title,
        title,
        reason: explainEnd(state) ?? '',
        address: (window.location.host + window.location.pathname).replace(/\/$/, ''),
      });
      setPicture(card);
    } catch {
      setNotice(uz.share.failed);
    } finally {
      setPreparingPicture(false);
    }
  };

  const renderEndBanner = () => {
    const status = onlineRoom?.status === 'waiting' ? 'waiting' : state.status;
    if (status === 'active' || status === 'waiting') return null;

    const myColor = activeMode === 'bot' ? botPlayerColor : (onlineRoom?.myColor ?? null);
    const winnerLabel = state.winner && myColor
      ? state.winner === myColor
        ? uz.game.youWon
        : uz.game.youLost
      : state.winner === 'w'
        ? uz.game.winnerWhite
        : state.winner === 'b'
          ? uz.game.winnerBlack
          : uz.game.drawResult;

    const canRematch = onlineRoom?.myColor && rematch !== 'unavailable';
    const offeredByMe = rematch !== null && rematch !== 'unavailable' && rematch.by === onlineRoom?.myColor;
    const rematchText =
      rematch === 'unavailable'
        ? uz.game.opponentLeft
        : rematch && !offeredByMe
          ? uz.game.rematchOffered
          : null;

    return (
      <m.div className="end-banner" role="status" {...POP_IN}>
        <strong>{winnerLabel}</strong>
        <span>{explainEnd(state)}</span>
        {activeMode === 'bot' && <span className="end-tally">{describeResults(botResults, botDifficulty)}</span>}
        {onlineRoom?.rated === false && <span>{uz.game.unrated}</span>}
        {rematchText && <span>{rematchText}</span>}
        <div className="button-row">
          {(activeMode === 'bot' || activeMode === 'local') && (
            <button type="button" className="btn btn-gold" onClick={() => startLocalGame(activeMode)}>
              {uz.game.newGame}
            </button>
          )}
          {canRematch && (
            <button
              type="button"
              className="btn btn-gold"
              disabled={offeredByMe}
              onClick={() => sendWs({ type: 'game:rematch', gameId: onlineRoom.gameId })}
            >
              {offeredByMe ? uz.game.rematchWaiting : rematch ? uz.game.rematchAccept : uz.game.rematch}
            </button>
          )}
          {positions && (
            <button type="button" className="btn btn-on-dark" onClick={() => setReviewing(true)}>
              {uz.review.open}
            </button>
          )}
          <button
            type="button"
            className="btn btn-on-dark"
            disabled={preparingPicture}
            onClick={() => void shareResult(winnerLabel)}
          >
            {preparingPicture ? uz.share.preparing : uz.share.open}
          </button>
          <button type="button" className="btn btn-on-dark" onClick={exitGame}>
            {uz.game.backToHome}
          </button>
        </div>
      </m.div>
    );
  };

  const renderPlayerBar = (color: Color) => {
    const isRemote = activeMode === 'online' || activeMode === 'friend';
    const side = color === 'w' ? uz.game.white : uz.game.black;
    const name = isRemote
      ? (color === 'w' ? onlineRoom?.whiteName : onlineRoom?.blackName) ?? side
      : activeMode === 'bot'
        ? color === botPlayerColor
          ? uz.game.you
          : `${uz.game.bot} (${uz.home[botDifficulty].toLowerCase()})`
        : side;
    const elo = color === 'w' ? onlineRoom?.whiteElo : onlineRoom?.blackElo;
    const captured = color === 'w' ? state.capturedByWhite : state.capturedByBlack;
    const isTurn = state.status === 'active' && state.turn === color;

    return (
      <div className={isTurn ? 'player-bar is-turn' : 'player-bar'}>
        <span className="player-mark">
          <PieceIcon type="K" color={color} size={24} />
        </span>
        <span className="player-name">
          {name}
          {elo ? <span className="player-elo">{elo}</span> : null}
        </span>
        <span className="captured-icons" aria-label={uz.game.captured}>
          {captured.map((p) => (
            <PieceIcon key={p.id} type={p.type} color={p.color} pawnKind={p.pawnKind} size={18} />
          ))}
        </span>
        {isRemote && (
          <span className={clockDisplay[color] < 30_000 ? 'clock clock-low' : 'clock'}>
            {formatClock(clockDisplay[color])}
          </span>
        )}
      </div>
    );
  };

  const renderGameView = () => {
    const isRemote = activeMode === 'online' || activeMode === 'friend';
    const isWaiting = isRemote && onlineRoom?.status === 'waiting';
    const playerColor: Color | null =
      activeMode === 'bot' ? botPlayerColor : isRemote ? onlineRoom?.myColor ?? null : null;

    const interactive =
      !isWaiting &&
      state.status === 'active' &&
      !botThinking &&
      // Someone else's online game can only be watched
      (playerColor ? playerColor === state.turn : !isRemote);

    const statusText = isWaiting
      ? uz.game.waitingOpponent
      : state.status !== 'active'
        ? uz.game.finished
        : botThinking
          ? uz.game.botThinking
          : state.inCheck
            ? uz.game.check
            : playerColor
              ? playerColor === state.turn
                ? uz.game.yourTurn
                : uz.game.opponentTurn
              : state.turn === 'w'
                ? uz.game.whiteTurn
                : uz.game.blackTurn;

    // The first render after a move still has the hint for the position before it
    const currentHint = hint?.position === state ? hint : null;
    const selectedPiece = selectedSq ? state.board.get(selectedSq) : undefined;
    const coachText = selectedPiece
      ? describePiece(selectedPiece, legalMoves.filter((move) => move.from === selectedSq))
      : (currentHint?.text ??
        explainSituation(state, legalMoves, interactive) ??
        (state.moveHistory.length === 0 ? uz.coach.start : uz.coach.idle));
    // A requested hint is always worded; the other lines can be switched off
    const showCoach = state.status === 'active' && !isWaiting && (settings.tips || Boolean(currentHint?.text));

    const inviteUrl = onlineRoom ? buildInviteUrl(onlineRoom.gameId, botUsername) : '';

    return (
      <div className="game-layout">
        <div className="game-topbar">
          <button type="button" className="icon-btn" onClick={exitGame} aria-label={uz.game.backToHome}>
            <Icon name="back" />
          </button>
          <span
            className={state.inCheck && state.status === 'active' ? 'turn-status is-check' : 'turn-status'}
            role="status"
          >
            {statusText}
          </span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setFlipped((f) => !f)}
            aria-label={uz.game.flipBoard}
            title={uz.game.flipBoard}
          >
            <Icon name="flip" />
          </button>
        </div>

        <div className="game-board-col">
          {renderPlayerBar(flipped ? 'w' : 'b')}
          <BoardView
            state={state}
            legalMoves={legalMoves}
            flipped={flipped}
            showCoords={settings.showCoords}
            interactive={interactive}
            playerColor={playerColor}
            lastMove={lastMove}
            hint={currentHint?.move}
            onSelect={setSelectedSq}
            onMove={handleBoardMove}
            onInspectPiece={(p) => setInspectedPiece(p)}
          />
          {renderPlayerBar(flipped ? 'b' : 'w')}
        </div>

        <div className="game-side">
          {reconnecting && isRemote && <div className="info-strip">{uz.game.reconnecting}</div>}

          {isWaiting && onlineRoom && (
            <div className="panel">
              <h2 className="panel-title">{uz.home.inviteTitle}</h2>
              <p className="panel-text">{uz.home.inviteDesc}</p>
              <div className="button-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const share = `https://t.me/share/url?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent('Temur shatranji oʻynaymizmi?')}`;
                    const tg = getTelegramWebApp();
                    if (tg?.openTelegramLink) tg.openTelegramLink(share);
                    else window.open(share, '_blank');
                  }}
                >
                  {uz.home.shareTelegram}
                </button>
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => {
                    void navigator.clipboard?.writeText(inviteUrl);
                    setInviteCopied(true);
                    setTimeout(() => setInviteCopied(false), 1800);
                  }}
                >
                  {inviteCopied ? uz.home.copied : uz.home.copyLink}
                </button>
              </div>
            </div>
          )}

          {showCoach && (
            <div className="coach" role="status">
              {selectedPiece && (
                <PieceIcon
                  type={selectedPiece.type}
                  color={selectedPiece.color}
                  pawnKind={selectedPiece.pawnKind}
                  size={36}
                />
              )}
              <p>{coachText}</p>
            </div>
          )}

          {renderEndBanner()}

          {onlineRoom?.drawOfferBy && onlineRoom.drawOfferBy !== playerColor && state.status === 'active' && (
            <m.div className="panel" {...POP_IN}>
              <h2 className="panel-title">{uz.game.drawOffered}</h2>
              <div className="button-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => sendWs({ type: 'game:draw_respond', gameId: onlineRoom.gameId, accept: true })}
                >
                  {uz.game.acceptDraw}
                </button>
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => sendWs({ type: 'game:draw_respond', gameId: onlineRoom.gameId, accept: false })}
                >
                  {uz.game.declineDraw}
                </button>
              </div>
            </m.div>
          )}

          {resignConfirm && state.status === 'active' ? (
            <m.div className="panel" {...POP_IN}>
              <h2 className="panel-title">{uz.game.resignConfirm}</h2>
              <div className="button-row">
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={resign}
                >
                  {uz.game.yes}
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => setResignConfirm(false)}>
                  {uz.game.no}
                </button>
              </div>
            </m.div>
          ) : (
            <div className="game-actions">
              {!isRemote && state.status === 'active' && (
                <button
                  type="button"
                  className="btn btn-quiet"
                  disabled={!interactive || currentHint !== null}
                  onClick={askHint}
                >
                  <Icon name="hint" size={18} />
                  {uz.game.hint}
                </button>
              )}
              {!isRemote && state.moveHistory.length > 0 && state.status === 'active' && (
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => {
                    game.undo();
                    if (activeMode === 'bot' && game.getState().moveHistory.length > 0 && game.getState().turn !== botPlayerColor) {
                      game.undo();
                    }
                    const history = game.getState().moveHistory;
                    const last = history[history.length - 1]?.move;
                    setLastMove(last ? { from: last.from, to: last.to } : null);
                    setGameTick((t) => t + 1);
                  }}
                >
                  <Icon name="undo" size={18} />
                  {uz.game.undo}
                </button>
              )}
              {isRemote && playerColor && state.status === 'active' && !isWaiting && (
                <button
                  type="button"
                  className="btn btn-quiet"
                  disabled={Boolean(onlineRoom?.drawOfferBy)}
                  onClick={() => onlineRoom && sendWs({ type: 'game:draw_offer', gameId: onlineRoom.gameId })}
                >
                  {onlineRoom?.drawOfferBy === playerColor ? uz.game.drawSent : uz.game.offerDraw}
                </button>
              )}
              {playerColor &&
                state.status === 'active' &&
                !isWaiting &&
                (isRemote || state.moveHistory.length > 0) && (
                  <button type="button" className="btn btn-quiet" onClick={() => setResignConfirm(true)}>
                    <Icon name="flag" size={18} />
                    {uz.game.resign}
                  </button>
                )}
            </div>
          )}

          <div className="moves-box">
            {state.moveHistory.length === 0 ? (
              <p className="panel-text">{uz.game.hintLongPress}</p>
            ) : (
              <ol className="moves-list" aria-label={uz.game.moves} ref={(list) => scrollToLatestMove(list)}>
                {state.moveHistory.map((move, idx) => (
                  <li key={idx} className="move-chip">
                    {move.color === 'w' && <span className="move-number">{move.moveNumber}</span>}
                    {move.notation}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    );
  };

  const savedGameText =
    savedGame &&
    (savedGame.mode === 'bot' ? uz.home.savedBotGame : uz.home.savedLocalGame)
      .replace('{level}', uz.home[savedGame.difficulty].toLowerCase())
      .replace('{move}', String(Math.floor(savedGame.moves.length / 2) + 1));

  const day = today();
  const streak = streakOn(puzzleRecord, day);
  const isPuzzleSolved = puzzleRecord.lastSolved === day;
  const botTally = describeResults(botResults, botDifficulty);

  const renderPuzzleOffer = () => (
    <section className="panel lesson-offer">
      <div>
        <h2 className="panel-title">{uz.puzzle.title}</h2>
        <p className="panel-text">
          {isPuzzleSolved
            ? uz.puzzle.offerDone
            : uz.puzzle.offer.replace('{n}', puzzleOf(day).moves.length > 1 ? '2' : '1')}
          {streak > 0 && ` ${uz.puzzle.streak.replace('{streak}', String(streak))}`}
        </p>
      </div>
      <button
        type="button"
        className={isPuzzleSolved ? 'btn btn-quiet' : 'btn btn-gold'}
        onClick={() => setPuzzleDay(day)}
      >
        {isPuzzleSolved ? uz.puzzle.again : uz.puzzle.start}
      </button>
    </section>
  );

  const renderHome = () => (
    <div className="home">
      <HomeHero />

      {!lessonDone && (
        <section className="panel lesson-offer">
          <div>
            <h2 className="panel-title">{uz.lesson.offerTitle}</h2>
            <p className="panel-text">{uz.lesson.offerText}</p>
          </div>
          <button type="button" className="btn btn-gold" onClick={() => setLessonOpen(true)}>
            {uz.lesson.start}
          </button>
        </section>
      )}

      {pausedGame && (
        <m.section className="resume-strip" {...POP_IN}>
          <p>{uz.home.resumeText.replace('{name}', pausedGame.opponent)}</p>
          <button type="button" className="btn btn-primary" onClick={() => resumeGame(pausedGame)}>
            {uz.home.resume}
          </button>
        </m.section>
      )}

      {savedGame && (
        <m.section className="resume-strip" {...POP_IN}>
          <p>{savedGameText}</p>
          <button type="button" className="btn btn-primary" onClick={continueSavedGame}>
            {uz.home.continueGame}
          </button>
        </m.section>
      )}

      {/* A newcomer needs the lesson first; the puzzle then waits at the bottom */}
      {lessonDone && renderPuzzleOffer()}

      <section className="panel home-bot">
        <h2 className="panel-title">{uz.home.playBot}</h2>
        <SegmentedControl
          label={uz.home.difficulty}
          options={BOT_LEVELS.map((level) => ({ value: level, label: uz.home[level] }))}
          value={botDifficulty}
          onChange={setBotDifficulty}
        />
        <SegmentedControl
          label={uz.home.yourColor}
          options={[
            { value: 'w', label: uz.game.white, icon: <PieceIcon type="K" color="w" size={20} /> },
            { value: 'b', label: uz.game.black, icon: <PieceIcon type="K" color="b" size={20} /> },
          ]}
          value={botPlayerColor}
          onChange={setBotPlayerColor}
        />
        <button type="button" className="btn btn-primary btn-wide" onClick={() => requestLocalGame('bot')}>
          {uz.home.startBotGame}
        </button>
        {botTally && <p className="panel-text bot-tally">{botTally}</p>}
      </section>

      <section className="panel home-people">
        <h2 className="panel-title">{uz.home.playPeople}</h2>
        {!hasServer ? null : searchingOnline ? (
          <div className="searching" role="status">
            <span className="searching-mark" aria-hidden="true">
              <PieceIcon type="N" color="w" size={36} />
            </span>
            <span>{uz.home.searching}</span>
            <button type="button" className="btn btn-quiet" onClick={cancelOnlineQueue}>
              {uz.home.cancelSearch}
            </button>
          </div>
        ) : (
          <>
            <SegmentedControl
              label={uz.home.timeControl}
              options={TIME_CONTROLS.map((tc) => ({ value: tc, label: tc }))}
              value={timeControl}
              onChange={setTimeControl}
            />
            {reconnecting && <p className="info-strip">{uz.home.offline}</p>}
            <button type="button" className="choice" onClick={startOnlineQueue} disabled={reconnecting}>
              <strong>{uz.home.playOnline}</strong>
              <span>{uz.home.playOnlineDesc}</span>
            </button>
            <button
              type="button"
              className="choice"
              onClick={() => void createFriendGame()}
              disabled={reconnecting}
            >
              <strong>{uz.home.playFriend}</strong>
              <span>{uz.home.playFriendDesc}</span>
            </button>
          </>
        )}
        <button type="button" className="choice" onClick={() => requestLocalGame('local')}>
          <strong>{uz.home.passAndPlay}</strong>
          <span>{uz.home.passAndPlayDesc}</span>
        </button>
      </section>

      {!lessonDone && renderPuzzleOffer()}
    </div>
  );

  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <div className={activeMode || lessonOpen || puzzleDay !== null ? 'app-shell in-game' : 'app-shell'}>
          <main className="app-main">
            <m.div key={activeMode ? (reviewing ? 'review' : 'game') : lessonOpen ? 'lesson' : puzzleDay !== null ? 'puzzle' : tab} {...SCREEN_IN}>
              {activeMode && reviewing && positions ? (
                <ReviewScreen
                  state={state}
                  positions={positions}
                  playerColor={activeMode === 'bot' ? botPlayerColor : (onlineRoom?.myColor ?? null)}
                  startFlipped={flipped}
                  showCoords={settings.showCoords}
                  onInspectPiece={setInspectedPiece}
                  onAnalyse={analyseGame}
                  onExit={() => setReviewing(false)}
                />
              ) : activeMode ? (
                renderGameView()
              ) : lessonOpen ? (
                <LessonScreen
                  showCoords={settings.showCoords}
                  onSound={(kind) => playSound(settings.sound, kind)}
                  onInspectPiece={setInspectedPiece}
                  onDone={() => setLessonDone(true)}
                  onPlay={() => {
                    setLessonOpen(false);
                    setTab('home');
                    setBotDifficulty('easy');
                    requestLocalGame('bot');
                  }}
                  onExit={() => setLessonOpen(false)}
                />
              ) : puzzleDay !== null ? (
                <PuzzleScreen
                  puzzle={puzzleOf(puzzleDay)}
                  streak={streakOn(puzzleRecord, puzzleDay)}
                  showCoords={settings.showCoords}
                  onSound={(kind) => playSound(settings.sound, kind)}
                  onInspectPiece={setInspectedPiece}
                  onSolved={() => setPuzzleRecord((record) => solvedOn(record, puzzleDay))}
                  onExit={() => setPuzzleDay(null)}
                />
              ) : tab === 'home' ? (
                renderHome()
              ) : tab === 'leaderboard' ? (
                <LeaderboardScreen entries={leaderboard} loading={loadingLb} />
              ) : tab === 'rules' ? (
                <RulesScreen onInspectPiece={setInspectedPiece} onOpenLesson={() => setLessonOpen(true)} />
              ) : tab === 'profile' ? (
                <ProfileScreen user={user} games={userGames} />
              ) : (
                <SettingsScreen settings={settings} onChange={setSettings} />
              )}
            </m.div>
          </main>

          {!activeMode && !lessonOpen && puzzleDay === null && (
            <nav className="app-nav" aria-label="Asosiy menyu">
              {VISIBLE_NAV.map(({ id, icon, label }) => (
                <button
                  key={id}
                  type="button"
                  className={tab === id ? 'nav-item active' : 'nav-item'}
                  aria-current={tab === id ? 'page' : undefined}
                  onClick={() => setTab(id)}
                >
                  <Icon name={icon} />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          )}

          <AnimatePresence>
            {notice && (
              <m.div className="notice" role="alert" {...NOTICE_IN}>
                {notice}
              </m.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {picture && <ShareModal picture={picture} onClose={() => setPicture(null)} />}
          </AnimatePresence>

          <AnimatePresence>
            {confirmStart && (
              <ConfirmModal
                title={uz.home.replaceTitle}
                text={`${savedGameText ?? ''} ${uz.home.replaceText}`}
                onClose={() => setConfirmStart(null)}
              >
                <button type="button" className="btn btn-primary" onClick={continueSavedGame}>
                  {uz.home.continueGame}
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => startLocalGame(confirmStart)}>
                  {uz.game.newGame}
                </button>
              </ConfirmModal>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {inspectedPiece && (
              <PieceGuideModal
                pieceType={inspectedPiece.type}
                pawnKind={inspectedPiece.pawnKind}
                onClose={() => setInspectedPiece(null)}
              />
            )}
          </AnimatePresence>
        </div>
      </MotionConfig>
    </LazyMotion>
  );
};
