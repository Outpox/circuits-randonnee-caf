import { describe, expect, it } from 'vitest';
import { numberSteps } from './steps.ts';

const page = '<h2>Itinéraire</h2>\n<ol>\n<li><p>Un</p>\n</li>\n<li><p>Deux</p>\n</li>\n</ol>\n<h2>Autre</h2>\n<ol>\n<li>x</li>\n</ol>';

describe('numberSteps', () => {
  it('puts a number button at the start of each step that is on the map', () => {
    const r = numberSteps(page, new Set([1, 2]));
    expect(r.count).toBe(2);
    expect(r.html).toContain('<ol class="steps">');
    expect(r.html).toContain('<li id="etape-1" data-step="1"><button type="button" class="step-num" data-step="1" aria-label="Étape 1 : voir sur la carte">1</button><p>Un</p>');
    expect(r.html).toContain('<li id="etape-2" data-step="2"><button');
  });

  it('shows a plain number for a step without a waypoint', () => {
    expect(numberSteps(page, new Set([1])).html).toContain('<li id="etape-2" data-step="2"><span class="step-num" aria-hidden="true">2</span>');
  });

  it('changes only the list under "Itinéraire"', () => {
    expect(numberSteps(page, new Set([1, 2])).html).toMatch(/<h2>Autre<\/h2>\n<ol>\n<li>x<\/li>/);
  });

  it('keeps the HTML without an itinerary list', () => {
    expect(numberSteps('<p>Rien</p>', new Set([1]))).toEqual({ html: '<p>Rien</p>', count: 0 });
  });
});
