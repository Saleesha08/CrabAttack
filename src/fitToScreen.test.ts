import { describe, expect, it } from 'vitest';
import { fitScale } from './fitToScreen';

describe('fitScale', () => {
  it('leaves screens the desktop layout fits as they are', () => {
    expect(fitScale(1920, 1080)).toBe(1);
    expect(fitScale(1024, 640)).toBe(1);
  });

  it('scales small landscape screens down to a 1000 × 640 layout', () => {
    expect(fitScale(800, 450)).toBeCloseTo(0.7031, 4); // a lobby iframe
    expect(fitScale(960, 600)).toBe(0.9375);
    expect(fitScale(1024, 600)).toBe(0.9375);
    expect(fitScale(1280, 500)).toBeCloseTo(0.7813, 4); // wide but short
    expect(fitScale(844, 390)).toBeCloseTo(0.6094, 4); // a phone on its side
  });

  it('scales portrait tablets by their width', () => {
    expect(fitScale(768, 1024)).toBe(0.768);
  });

  it('keeps the mobile layout for phones held upright', () => {
    expect(fitScale(390, 844)).toBe(1);
    expect(fitScale(700, 900)).toBe(1);
  });
});
