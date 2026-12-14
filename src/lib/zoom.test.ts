import { describe, expect, it } from 'vitest';
import { clampPan, NO_ZOOM, zoomAt } from './zoom';

const box = { w: 400, h: 800 };
const photo = { w: 400, h: 300 }; // a landscape photo on a phone: full width, bands above and below

describe('zoomAt', () => {
  it('keeps the point under the fingers in place', () => {
    const z = zoomAt(NO_ZOOM, 2, { x: 100, y: 50 });
    expect(z).toEqual({ s: 2, x: -100, y: -50 });
    // The photo point (100, 50) is still at (100, 50) on screen.
    expect(100 * z.s + z.x).toBe(100);
  });

  it('follows the fingers when they move', () => {
    const z = zoomAt(NO_ZOOM, 2, { x: 0, y: 0 }, { x: 30, y: -10 });
    expect(z).toEqual({ s: 2, x: 30, y: -10 });
  });

  it('stays between 1x and the maximum', () => {
    expect(zoomAt(NO_ZOOM, 0.5, { x: 10, y: 10 }).s).toBe(1);
    expect(zoomAt(NO_ZOOM, 9, { x: 0, y: 0 }).s).toBe(4);
  });

  it('zooms back from an already zoomed photo', () => {
    const z1 = zoomAt(NO_ZOOM, 2, { x: 100, y: 0 });
    const z2 = zoomAt(z1, 1, { x: 100, y: 0 });
    expect(z2).toEqual(NO_ZOOM);
  });
});

describe('clampPan', () => {
  it('lets the photo move only as far as its edge', () => {
    // 2x: 800 x 600. Width: 200 px each side. Height: 600 < 800, so it stays centred.
    expect(clampPan({ s: 2, x: 500, y: 90 }, photo, box)).toEqual({ s: 2, x: 200, y: 0 });
    expect(clampPan({ s: 2, x: -500, y: -90 }, photo, box)).toEqual({ s: 2, x: -200, y: 0 });
  });

  it('allows a vertical move once the photo is taller than the box', () => {
    expect(clampPan({ s: 4, x: 0, y: 300 }, photo, box)).toEqual({ s: 4, x: 0, y: 200 });
  });

  it('keeps a photo at 1x centred', () => {
    expect(clampPan({ s: 1, x: 40, y: 40 }, photo, box)).toEqual(NO_ZOOM);
  });
});
