import { describe, expect, it } from 'vitest';
import type { LonLat } from '../../src/lib/types.ts';
import { parseWaymark } from '../../src/lib/waymark.ts';
import { fitTrace, plateCorner, shareOverlay } from './shareImage.ts';

const line: LonLat[] = [[6, 48], [6.1, 48], [6.1, 48.02], [6, 48]];

describe('fitTrace', () => {
  it('centres the trace inside the square that every app shows, north up', () => {
    const t = fitTrace(line);
    const xs = t.map((p) => p[0]);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(600);
    expect(Math.min(...xs)).toBeGreaterThan(285);
    expect(Math.max(...xs)).toBeLessThan(915);
    expect(t[2][1]).toBeLessThan(t[1][1]);
  });
});

describe('plateCorner', () => {
  it('takes the corner far from the trace', () => {
    expect(plateCorner([[320, 40], [320, 600], [880, 40]], 84)).toEqual([803, 518]);
  });
});

describe('shareOverlay', () => {
  it('draws each sign of the waymark, and no text', () => {
    const svg = shareOverlay(line, parseWaymark('chevalet vert et disque vert'));
    expect(svg).toContain('rotate(45 12 12)');
    expect(svg).toContain('r="7.6"');
    expect(svg).not.toContain('<text');
  });
});
