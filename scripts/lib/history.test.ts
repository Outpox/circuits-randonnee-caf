import { describe, expect, it } from 'vitest';
import { boxHistory } from './history.ts';

const walk = '<h2>Itinéraire</h2>\n<ol><li>A</li></ol>\n<h2>À ne pas manquer</h2>\n<ul><li>x</li></ul>\n';

describe('boxHistory', () => {
  it('puts the sections after the walk in one box, with h3 headings', () => {
    const out = boxHistory(walk + '<h2>La cité</h2>\n<p>Texte 1</p>\n<h2>La mine</h2>\n<p>Texte 2</p>\n');
    expect(out.startsWith(walk)).toBe(true);
    const box = out.slice(walk.length);
    expect(box).toMatch(/^<section class="history" aria-labelledby="histoire"><h2 id="histoire"><svg[^]*<\/svg>Histoire et patrimoine<\/h2>/);
    expect(box).toContain('<h3>La cité</h3>\n<p>Texte 1</p>\n<h3>La mine</h3>\n<p>Texte 2</p>\n</section>');
    expect(box.match(/<h2/g)).toHaveLength(1);
  });

  it('also works without "À ne pas manquer"', () => {
    const out = boxHistory('<h2>Itinéraire</h2><ol><li>A</li></ol><h2>La cité</h2><p>T</p>');
    expect(out).toContain('<ol><li>A</li></ol><section class="history"');
    expect(out).toContain('<h3>La cité</h3><p>T</p>');
  });

  it('keeps the attributes of a heading', () => {
    expect(boxHistory('<h2 id="x">La cité</h2><p>T</p>')).toContain('<h3 id="x">La cité</h3>');
  });

  it('leaves a page without history unchanged', () => {
    expect(boxHistory(walk)).toBe(walk);
  });
});
