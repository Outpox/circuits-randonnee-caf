import { describe, expect, it } from 'vitest';
import { chevrons, oppositeNear } from './arrows';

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

describe('two-way sections', () => {
  // Out east on y = 0, back west on y = 4.
  const outAndBack: [number, number][] = [[0, 0], [300, 0], [300, 4], [0, 4]];

  it('finds a segment that goes the other way close by', () => {
    expect(oppositeNear(outAndBack, 100, 0, 1, 0, 10)).toBe(true);
    expect(oppositeNear(outAndBack, 100, 0, 1, 0, 3)).toBe(false); // too far
    expect(oppositeNear([[0, 0], [300, 0]], 100, 0, 1, 0, 10)).toBe(false); // one way only
  });

  it('puts one double arrow for both ways, and no arrow of the way back near it', () => {
    const c = chevrons(outAndBack, 100, 4, 5, { near: 10, reach: 10, half: 9 });
    // Out: doubles at x = 50, 150, 250 (3 polylines each). Back: all near a double, so none.
    expect(c.length).toBe(9);
    expect(c[1]).toEqual([[41, 0], [59, 0]]); // shaft of the first double
    expect(c[0][1]).toEqual([59, 0]); // head that points east
    expect(c[2][1]).toEqual([41, 0]); // head that points west
  });

  it('keeps one-way arrows on the line', () => {
    expect(chevrons([[0, 0], [250, 0]], 100, 4, 5, { near: 10, reach: 10, half: 9 })[0][1]).toEqual([54, 0]);
  });
});

describe('crossings', () => {
  it('keeps the arrow on the line where the trace crosses itself', () => {
    // East on y = 0, then a return that crosses it at x = 150, at 63° from the reverse direction.
    const line: [number, number][] = [[0, 0], [300, 0], [180, 60], [150, 0], [120, -60]];
    const c = chevrons(line, 300, 4, 5, { near: 10, reach: 10, half: 9 }); // one arrow, at x = 150
    expect(c[0][1]).toEqual([154, 0]);
  });
});
