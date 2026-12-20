import { describe, expect, it } from 'vitest';
import { tooltipShift } from './Tooltip.js';

describe('tooltipShift', () => {
  it('leaves a hint that fits where it is', () => {
    expect(tooltipShift(100, 300, 1440)).toBe(0);
  });

  it('moves a hint cut off on the left back inside, 8 px from the edge', () => {
    expect(tooltipShift(-55, 142, 390)).toBe(63);
  });

  it('moves a hint cut off on the right back inside', () => {
    expect(tooltipShift(300, 400, 390)).toBe(-18);
  });

  it('starts a hint wider than the window at its left edge', () => {
    expect(tooltipShift(-20, 400, 390)).toBe(28);
  });
});
