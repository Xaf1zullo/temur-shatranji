import React from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import uz from '../src/locales/uz.json';
import { SettingsScreen } from '../src/components/Screens';

function collectStrings(obj: unknown, path = ''): Array<{ path: string; value: string }> {
  if (typeof obj === 'string') return [{ path, value: obj }];
  if (Array.isArray(obj)) {
    return obj.flatMap((item, idx) => collectStrings(item, `${path}[${idx}]`));
  }
  if (obj && typeof obj === 'object') {
    return Object.entries(obj).flatMap(([k, v]) => collectStrings(v, path ? `${path}.${k}` : k));
  }
  return [];
}

describe('Uzbek Latin i18n & Orthography', () => {
  it('contains zero ASCII apostrophes or backticks in user-facing Uzbek strings', () => {
    const entries = collectStrings(uz);
    expect(entries.length).toBeGreaterThan(40);
    for (const { path, value } of entries) {
      expect(value, `Plain apostrophe at ${path}`).not.toContain("'");
      expect(value, `Backtick at ${path}`).not.toContain('`');
    }
  });

  it('uses U+02BB (ʻ) for oʻ and gʻ throughout uz.json', () => {
    const raw = JSON.stringify(uz);
    expect(raw).toContain('o\u02BB');
    expect(raw).toContain('g\u02BB');
    expect(raw).toContain('O\u02BB');
  });

  it('renders every Uzbek Latin alphabet letter cleanly in the DOM', () => {
    const alphabet =
      'A a B b D d E e F f G g H h I i J j K k L l M m N n O o P p Q q R r S s T t U u V v X x Y y Z z O\u02BB o\u02BB G\u02BB g\u02BB Sh sh Ch ch Ng ng \u02BC';
    expect(uz.settings.alphabetTest).toContain('O\u02BB o\u02BB G\u02BB g\u02BB');

    const { container } = render(
      React.createElement(
        'div',
        null,
        React.createElement(SettingsScreen, {
          settings: { sound: true, haptics: true, showCoords: true, tips: true },
          onChange: () => {},
        }),
        React.createElement('p', { 'data-testid': 'uz-alpha' }, alphabet),
      ),
    );
    const el = container.querySelector('[data-testid="uz-alpha"]');
    expect(el?.textContent).toBe(alphabet);
  });
});
