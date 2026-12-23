import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TamerlaneGame, generateLegalMoves } from '@temur/engine';
import { BoardView } from '../src/components/BoardView';
import { PieceGuideModal } from '../src/components/PieceGuideModal';

describe('Mini App Board & Piece Guide UI', () => {
  it('renders 110 main squares + 2 citadels and plays a move by tapping source and target', () => {
    const game = new TamerlaneGame();
    let moved = false;

    render(
      React.createElement(BoardView, {
        state: game.getState(),
        legalMoves: generateLegalMoves(game.getState()),
        flipped: false,
        showCoords: true,
        interactive: true,
        onMove: (m) => {
          game.makeMove(m);
          moved = true;
        },
        onInspectPiece: () => {},
      }),
    );

    const cells = screen.getAllByRole('button');
    expect(cells).toHaveLength(112);

    const src = screen.getByRole('button', { name: 'f3' });
    fireEvent.click(src);
    const dst = screen.getByRole('button', { name: 'f4' });
    fireEvent.click(dst);

    expect(moved).toBe(true);
    expect(game.getState().board.has('f4')).toBe(true);
    expect(game.getState().turn).toBe('b');
  });

  it('renders PieceGuideModal with movement diagram for Giraffe', () => {
    render(
      React.createElement(PieceGuideModal, {
        pieceType: 'Z',
        onClose: () => {},
      }),
    );
    expect(screen.getByText('Jirafa')).toBeTruthy();
    expect(screen.getByText('Zurāfa')).toBeTruthy();
    const diagram = screen.getByLabelText('Yurish sxemasi');
    expect(diagram.querySelectorAll('.dot').length).toBeGreaterThan(0);
  });
});
