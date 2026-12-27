import { describe, expect, it } from 'vitest';
import { formatProjectCount } from '@/ui/enhance';
import { parseCssLength, parseCssTime, revealDelay } from '@/ui/motion';

describe('motion UI — token e reveal', () => {
  it('converte tempi CSS in millisecondi con fallback sicuro', () => {
    expect(parseCssTime('460ms', 100)).toBe(460);
    expect(parseCssTime('0.46s', 100)).toBeCloseTo(460, 5);
    expect(parseCssTime(' 60MS ', 100)).toBe(60);
    expect(parseCssTime('0ms', 100)).toBe(0);
    expect(parseCssTime('', 100)).toBe(100);
    expect(parseCssTime(null, 100)).toBe(100);
    expect(parseCssTime('var(--duration-reveal)', 100)).toBe(100);
    expect(parseCssTime('-5ms', 100)).toBe(100);
    expect(parseCssTime('fast', 100)).toBe(100);
  });

  it('converte lunghezze CSS in pixel (px/rem/em) con fallback sicuro', () => {
    expect(parseCssLength('1.25rem', 16, 20)).toBe(20);
    expect(parseCssLength('1.25rem', 20, 20)).toBe(25);
    expect(parseCssLength('24px', 16, 20)).toBe(24);
    expect(parseCssLength('1.5em', 10, 20)).toBe(15);
    expect(parseCssLength('', 16, 20)).toBe(20);
    expect(parseCssLength('2vw', 16, 20)).toBe(20);
    expect(parseCssLength('1rem', Number.NaN, 20)).toBe(16);
    expect(parseCssLength('1rem', 0, 20)).toBe(16);
  });

  it('cala lo stagger con tetto di passi e ignora valori non finiti', () => {
    expect(revealDelay(0, 60)).toBe(0);
    expect(revealDelay(1, 60)).toBe(60);
    expect(revealDelay(4, 60)).toBe(240);
    expect(revealDelay(9, 60, 4)).toBe(240);
    expect(revealDelay(-3, 60)).toBe(0);
    expect(revealDelay(2, -10)).toBe(0);
    expect(revealDelay(Number.NaN, 60)).toBe(0);
    expect(revealDelay(2, Number.POSITIVE_INFINITY)).toBe(0);
    expect(revealDelay(2, 50, 2)).toBe(100);
    expect(revealDelay(2.9, 50)).toBe(100);
  });
});

describe('filtri progetti — contatore accessibile', () => {
  const base = { total: 4, defaultText: '4 progetti personali · 2 in evidenza' };

  it('mantiene il testo di default solo su Tutti con tutte le card visibili', () => {
    expect(formatProjectCount({ ...base, value: 'all', visible: 4, label: 'Tutti' })).toBe(
      base.defaultText,
    );
    expect(formatProjectCount({ ...base, value: 'all', visible: 2, label: 'Tutti' })).toBe(
      '2 di 4 progetti · Tutti',
    );
  });

  it('descrive filtri attivi e stato vuoto senza gergo', () => {
    expect(formatProjectCount({ ...base, value: 'tool', visible: 1, label: 'Strumento' })).toBe(
      '1 di 4 progetti · Strumento',
    );
    expect(formatProjectCount({ ...base, value: 'app', visible: 0, label: 'App' })).toBe(
      '0 di 4 progetti · App',
    );
    expect(formatProjectCount({ ...base, value: 'tool', visible: 1, label: '' })).toBe(
      '1 di 4 progetti',
    );
  });
});
