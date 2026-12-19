import { describe, expect, it } from 'vitest';
import { difficultyRank, parseDifficulty } from './difficulty';

describe('parseDifficulty', () => {
  it('reads the words of the club list, with or without accents and case', () => {
    expect(parseDifficulty('Facile')).toBe('facile');
    expect(parseDifficulty('Modérée')).toBe('moderee');
    expect(parseDifficulty(' modere ')).toBe('moderee');
    expect(parseDifficulty('DIFFICILE')).toBe('difficile');
  });

  it('refuses another word', () => {
    expect(() => parseDifficulty('très difficile')).toThrow('"très difficile"');
  });
});

describe('difficultyRank', () => {
  it('goes from 1 to 3', () => {
    expect(['facile', 'moderee', 'difficile'].map((d) => difficultyRank(d as 'facile'))).toEqual([1, 2, 3]);
  });
});
