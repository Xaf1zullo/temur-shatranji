import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { BLACK_CITADEL_ID, WHITE_CITADEL_ID, squareIdToCoord, type GameState, type SquareId } from '@temur/engine';
import { PieceIcon } from './components/PieceIcon';

const WIDTH = 1080;
const HEIGHT = 1350;
const SQUARE = 80;
/** Eleven files and a citadel column, 0.8 of a square wide, on each side */
const BOARD_WIDTH = 12.6 * SQUARE;
const BOARD_HEIGHT = 10 * SQUARE;
const BOARD_TOP = 330;

const COLORS = { page: '#15224a', frame: '#1f3c88', light: '#e4eeec', dark: '#74b2b5', gold: '#f2c14e' };
const TITLE_FONT = "'El Messiri Variable'";
const TEXT_FONT = "'Onest Variable'";

/** Left and top of a square on the picture */
function place(sq: SquareId, flipped: boolean) {
  const { file, rank } = squareIdToCoord(sq);
  const col = flipped ? 10 - file : file;
  const x = col < 0 ? -0.1 : col > 10 ? 11.7 : 0.8 + col;
  return { x: x * SQUARE, y: (flipped ? rank : 9 - rank) * SQUARE };
}

const BoardPicture: React.FC<{ state: GameState; flipped: boolean }> = ({ state, flipped }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={BOARD_WIDTH} height={BOARD_HEIGHT}>
    {[BLACK_CITADEL_ID, WHITE_CITADEL_ID].map((sq) => {
      const { x, y } = place(sq, flipped);
      const left = x < 0 ? 0 : 11.8 * SQUARE;
      return (
        <g key={sq}>
          <rect x={left} y={y} width={0.8 * SQUARE} height={SQUARE} rx="10" fill={COLORS.frame} />
          <path
            transform={`translate(${left + 0.4 * SQUARE - 20} ${y + SQUARE / 2 - 28}) scale(2)`}
            d="M1 27V9L10 1l9 8v18h-4V15c0-2.6-3-4-5-6.5C8 11 5 12.4 5 15v12z"
            fill={COLORS.gold}
          />
        </g>
      );
    })}
    {Array.from({ length: 110 }, (_, i) => {
      const [col, row] = [i % 11, Math.floor(i / 11)];
      return (
        <rect
          key={i}
          x={(0.8 + col) * SQUARE}
          y={row * SQUARE}
          width={SQUARE}
          height={SQUARE}
          // Turning the board by 180 degrees changes the colour of every square: 10 + 9 is odd
          fill={(col + row) % 2 === (flipped ? 0 : 1) ? COLORS.dark : COLORS.light}
        />
      );
    })}
    {[...state.board].map(([sq, piece]) => {
      const { x, y } = place(sq, flipped);
      return (
        <svg key={sq} x={x + 4} y={y + 4} width={SQUARE - 8} height={SQUARE - 8}>
          <PieceIcon
            type={piece.type}
            color={piece.color}
            pawnKind={piece.pawnKind}
            restingAtEnd={piece.restingAtEnd}
            size={SQUARE - 8}
          />
        </svg>
      );
    })}
  </svg>
);

async function loadBoard(state: GameState, flipped: boolean): Promise<HTMLImageElement> {
  const host = document.createElement('div');
  const root = createRoot(host);
  flushSync(() => root.render(<BoardPicture state={state} flipped={flipped} />));
  const svg = new XMLSerializer().serializeToString(host.firstElementChild!);
  root.unmount();
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  return image;
}

export interface CardText {
  game: string;
  title: string;
  reason: string;
  address: string;
}

/** A picture of the final position with the result, ready to be sent to someone */
export async function drawResultCard(state: GameState, flipped: boolean, text: CardText): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;
  const all = Object.values(text).join('');
  const [board] = await Promise.all([
    loadBoard(state, flipped),
    document.fonts.load(`700 60px ${TITLE_FONT}`, all),
    document.fonts.load(`700 60px ${TEXT_FONT}`, all),
    document.fonts.load(`400 60px ${TEXT_FONT}`, all),
  ]);

  ctx.fillStyle = COLORS.page;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.textAlign = 'center';
  const write = (line: string, y: number, size: number, weight: number, family: string, color: string) => {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${family}, sans-serif`;
    ctx.fillText(line, WIDTH / 2, y, WIDTH - 80);
  };
  write(text.game, 120, 62, 700, TITLE_FONT, COLORS.gold);
  write(text.title, 240, 78, 700, TEXT_FONT, '#ffffff');
  ctx.drawImage(board, (WIDTH - BOARD_WIDTH) / 2, BOARD_TOP);
  ctx.strokeStyle = COLORS.frame;
  ctx.lineWidth = 8;
  ctx.strokeRect((WIDTH - BOARD_WIDTH) / 2 + 0.8 * SQUARE - 4, BOARD_TOP - 4, 11 * SQUARE + 8, BOARD_HEIGHT + 8);
  write(text.reason, 1212, 38, 400, TEXT_FONT, '#ffffff');
  write(text.address, 1290, 38, 700, TEXT_FONT, COLORS.gold);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be made'))), 'image/png'),
  );
}
