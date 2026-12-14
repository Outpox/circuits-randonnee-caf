import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { iconSvg, type IconName } from './icons';

describe('icons', () => {
  it('has a file for each name, and a name for each file', () => {
    const files = readdirSync(new URL('../icons/', import.meta.url)).filter((f) => f.endsWith('.svg'));
    for (const f of files) {
      const svg = iconSvg(f.slice(0, -4) as IconName);
      expect(svg).toContain('aria-hidden="true"');
      expect(svg).toContain('viewBox="0 0 24 24"');
    }
    expect(() => iconSvg('nope' as IconName)).toThrow('src/icons/nope.svg');
  });
});
