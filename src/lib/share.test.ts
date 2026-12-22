import { describe, expect, it } from 'vitest';
import { shareDescription, shareTitle } from './share';

const h = { title: 'Circuit H', commune: 'Liverdun', summary: 'Boucle dans le bois.', distanceKm: 10.1, gain: 173, duration: 180, difficulty: 'moderee' as const };

describe('link preview texts', () => {
  it('names the circuit and its start', () => {
    expect(shareTitle(h)).toBe('Circuit H, Liverdun');
  });

  it('gives the figures, then the summary', () => {
    expect(shareDescription(h)).toBe('10,1 km · D+ 173 m · 3 h · Modérée. Boucle dans le bois.');
    expect(shareDescription({ ...h, difficulty: null })).toBe('10,1 km · D+ 173 m · 3 h. Boucle dans le bois.');
  });
});
