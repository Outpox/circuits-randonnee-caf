/**
 * Waymarks (balisage): the painted signs that a walker follows on a route.
 *
 * In index.md a waymark is written as in the club's list, for example
 * "anneau bleu", "croix verte" or "chevalet vert et disque vert" (two signs).
 */

export const SHAPES = ['anneau', 'disque', 'croix', 'chevalet', 'rectangle'] as const;
export const COLORS = ['bleu', 'jaune', 'vert', 'rouge'] as const;
export type Shape = (typeof SHAPES)[number];
export type Color = (typeof COLORS)[number];

/** One painted sign. */
export interface Mark {
  shape: Shape;
  color: Color;
}

/** All the signs of one waymark, and its text as written in index.md. */
export interface Waymark {
  marks: Mark[];
  label: string;
}

/** Paint colours. Close to the colours of the club's list, a bit darker for contrast on white. */
export const PAINT: Record<Color, string> = {
  bleu: '#2f55d4',
  jaune: '#f2c200',
  vert: '#3d8a1c',
  rouge: '#e0262b',
};

/** A cross with arms 4.6 wide and 16 long, centred on a plate of 24 x 24. */
export const CROSS = 'M9.7 4h4.6v5.7H20v4.6h-5.7V20H9.7v-5.7H4V9.7h5.7Z';

/** Colour words with their feminine form: "croix verte", "anneau vert". */
const COLOR_WORDS: Record<string, Color> = {
  bleu: 'bleu', bleue: 'bleu',
  jaune: 'jaune',
  vert: 'vert', verte: 'vert',
  rouge: 'rouge',
};

/**
 * Reads a waymark text. Throws an Error that names the wrong word.
 * Signs are separated by "et" or "+": "chevalet vert et disque vert".
 */
export function parseWaymark(text: string): Waymark {
  const label = text.trim().replace(/\s+/g, ' ');
  if (!label) throw new Error('waymark: required text, for example "anneau bleu"');
  const marks = label.split(/\s+(?:et|\+)\s+/i).map((part) => {
    const [shape, color, ...rest] = part.toLowerCase().split(' ');
    if (!(SHAPES as readonly string[]).includes(shape)) {
      throw new Error(`waymark: "${shape}" is not a known shape (use ${SHAPES.join(', ')})`);
    }
    const c = COLOR_WORDS[color ?? ''];
    if (!c || rest.length) throw new Error(`waymark: cannot read "${part}" (use a shape and a colour, for example "disque bleu")`);
    return { shape: shape as Shape, color: c };
  });
  return { marks, label };
}
