import { describe, expect, it } from 'vitest';
import { parseWaymark } from './waymark';

describe('parseWaymark', () => {
  it('reads one sign, with a feminine colour word', () => {
    expect(parseWaymark('anneau bleu')).toEqual({ marks: [{ shape: 'anneau', color: 'bleu' }], label: 'anneau bleu' });
    expect(parseWaymark('croix verte').marks).toEqual([{ shape: 'croix', color: 'vert' }]);
  });

  it('reads two signs joined by "et"', () => {
    expect(parseWaymark('Chevalet vert  et disque vert')).toEqual({
      marks: [
        { shape: 'chevalet', color: 'vert' },
        { shape: 'disque', color: 'vert' },
      ],
      label: 'Chevalet vert et disque vert',
    });
  });

  it('refuses an unknown shape or colour', () => {
    expect(() => parseWaymark('triangle bleu')).toThrow(/"triangle"/);
    expect(() => parseWaymark('disque violet')).toThrow(/"disque violet"/);
    expect(() => parseWaymark('disque')).toThrow(/"disque"/);
    expect(() => parseWaymark(' ')).toThrow(/required/);
  });
});
