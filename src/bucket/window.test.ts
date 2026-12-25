import { describe, expect, it } from 'vitest';
import { gridShape, stepFrom, visibleRange } from './window';

describe('drawing only what is on screen', () => {
  it('draws a few dozen of 5,000 files, wherever the list is scrolled', () => {
    const shape = gridShape(900, 'grid', false);
    for (const top of [0, 40_000, 1e7]) {
      const { from, to, total } = visibleRange(5000, shape, top, 700);
      expect(to - from).toBeLessThan(90);
      expect(to).toBeGreaterThan(from);
      expect(total).toBe(Math.ceil(5000 / shape.columns) * shape.rowHeight);
    }
  });

  it('copes with an empty list', () => {
    expect(visibleRange(0, gridShape(900, 'list', false), 0, 700)).toMatchObject({ from: 0, to: 0, total: 0 });
  });

  it('moves with the arrow keys and stops at the edges', () => {
    expect(stepFrom(0, 'ArrowLeft', 4, 10)).toBe(0);
    expect(stepFrom(1, 'ArrowDown', 4, 10)).toBe(5);
    expect(stepFrom(8, 'ArrowDown', 4, 10)).toBe(8);
    expect(stepFrom(5, 'ArrowUp', 4, 10)).toBe(1);
    expect(stepFrom(5, 'End', 4, 10)).toBe(9);
  });
});
