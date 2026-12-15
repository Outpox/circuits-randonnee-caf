import { describe, expect, it } from 'vitest';
import { parseOff, parsePrefs } from './mapPrefs';

const bases = ['Plan IGN', 'Carte IGN (topo)'];
const overlays = ['Courbes de niveau', 'Relief (estompage)'];

describe('parsePrefs', () => {
  it('reads a stored choice', () => {
    const raw = JSON.stringify({ base: 'Carte IGN (topo)', overlays: ['Relief (estompage)'] });
    expect(parsePrefs(raw, bases, overlays)).toEqual({ base: 'Carte IGN (topo)', overlays: ['Relief (estompage)'] });
  });

  it('drops overlays that no longer exist, and doubles', () => {
    const raw = JSON.stringify({ base: 'Plan IGN', overlays: ['Old', 'Courbes de niveau', 'Courbes de niveau', 3] });
    expect(parsePrefs(raw, bases, overlays)).toEqual({ base: 'Plan IGN', overlays: ['Courbes de niveau'] });
  });

  it('gives nothing for no value, bad JSON or an unknown base map', () => {
    expect(parsePrefs(null, bases, overlays)).toBeNull();
    expect(parsePrefs('{oops', bases, overlays)).toBeNull();
    expect(parsePrefs(JSON.stringify({ base: 'Old map', overlays: [] }), bases, overlays)).toBeNull();
  });
});

describe('parseOff', () => {
  it('reads the list of overlays turned off, and ignores bad values', () => {
    expect(parseOff(JSON.stringify(['Sens de parcours', 3]))).toEqual(['Sens de parcours']);
    expect(parseOff(null)).toEqual([]);
    expect(parseOff('{oops')).toEqual([]);
    expect(parseOff('{"a":1}')).toEqual([]);
  });
});
