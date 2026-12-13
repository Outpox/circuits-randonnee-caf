import { describe, expect, it } from 'vitest';
import { pickSrc, widthsFor } from './photos.ts';

describe('photo widths', () => {
  it('never makes a photo larger than its original', () => {
    expect(widthsFor(1280)).toEqual([480, 960, 1280]);
    expect(widthsFor(400)).toEqual([400]);
    expect(widthsFor(960)).toEqual([480, 960]);
  });
  it('stops at 1600 for large originals', () => {
    expect(widthsFor(4000)).toEqual([480, 960, 1600]);
  });
  it('uses the width closest to 960 as src', () => {
    expect(pickSrc([480, 960, 1600])).toBe(960);
    expect(pickSrc([400])).toBe(400);
    expect(pickSrc([480, 1280])).toBe(1280);
  });
});
