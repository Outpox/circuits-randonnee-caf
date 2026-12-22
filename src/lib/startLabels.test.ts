import { describe, expect, it } from 'vitest';
import { shortName, startLabels } from './startLabels';

const at = (slug: string, lat: number, lon: number) => ({ slug, title: `Circuit ${slug.toUpperCase()}`, start: { lat, lon, label: '' } });

describe('shortName', () => {
  it('keeps the letter of a circuit, else the first letter', () => {
    expect(shortName('Circuit D1')).toBe('D1');
    expect(shortName('Tour de la forêt')).toBe('T');
  });
});

describe('startLabels', () => {
  it('centres one label on its start', () => {
    expect(startLabels([at('a', 48.6, 6.1)])).toEqual([{ slug: 'a', text: 'A', offset: 0 }]);
  });

  it('puts the routes of one start in a row around it', () => {
    const l = startLabels([at('d1', 48.6354, 6.04627), at('e', 48.65595, 6.03342), at('d2', 48.6359, 6.04597), at('f2', 48.63509, 6.04481)]);
    expect(l.map((x) => [x.slug, x.offset])).toEqual([['d1', -1], ['d2', 0], ['f2', 1], ['e', 0]]);
  });
});
