import { describe, expect, it } from 'vitest';
import { chevrons } from './arrows';

describe('chevrons', () => {
  it('puts one every spacing, from half a spacing, pointing along the line', () => {
    const c = chevrons([[0, 0], [250, 0]], 100);
    expect(c.length).toBe(3); // at 50, 150, 250
    expect(c[0]).toEqual([[46, 5], [54, 0], [46, -5]]);
    expect(c[2][1]).toEqual([254, 0]);
  });

  it('follows the line around a corner and skips repeated points', () => {
    const c = chevrons([[0, 0], [60, 0], [60, 0], [60, 100]], 100);
    expect(c.length).toBe(2); // at 50 (east), 150 (south, 90 px after the corner)
    expect(c[1][1]).toEqual([60, 94]); // tip points down the second leg
  });

  it('gives nothing for a line shorter than half a spacing', () => {
    expect(chevrons([[0, 0], [40, 0]], 100)).toEqual([]);
  });
});
