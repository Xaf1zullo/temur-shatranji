import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LazyMotion, domAnimation } from 'motion/react';
import uz from '../src/locales/uz.json';
import { RulesScreen } from '../src/components/Screens';
import { playSound } from '../src/sound';

describe('Rules screen', () => {
  it('shows the opening position, every rule section and a guide for each of the 13 pieces', () => {
    const inspect = vi.fn();
    const { container } = render(
      <LazyMotion features={domAnimation}>
        <RulesScreen onInspectPiece={inspect} onOpenLesson={() => {}} />
      </LazyMotion>,
    );
    expect(container.querySelectorAll('.board-piece')).toHaveLength(56);
    expect(container.querySelectorAll('.piece-catalog-item')).toHaveLength(13);
    for (const section of uz.rules.sections) {
      expect(screen.getByRole('heading', { name: section.title })).toBeTruthy();
    }
    fireEvent.click(screen.getByText(uz.pieces.Z.name));
    expect(inspect).toHaveBeenCalledWith(expect.objectContaining({ type: 'Z' }));
  });
});

describe('Sound', () => {
  it('never throws where the browser has no audio', () => {
    expect(() => playSound(true, 'win')).not.toThrow();
  });
});
