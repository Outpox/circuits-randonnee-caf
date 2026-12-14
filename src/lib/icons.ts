/**
 * The site icons: one SVG file per icon in src/icons/ (24 x 24 grid, lines
 * in the text colour). Vite puts their text in the bundle, so an icon needs
 * no extra request and takes the colour of the text around it.
 *
 * Exception: layers.svg has its own grey fills (it copies the look of the
 * classic map layer button, always on a white button).
 *
 * To add an icon: put `<name>.svg` in src/icons/ and add the name below.
 */
const files = import.meta.glob<string>('../icons/*.svg', { query: '?raw', import: 'default', eager: true });

export type IconName =
  | 'arrow-left'
  | 'arrow-right'
  | 'ascent'
  | 'check'
  | 'chevron-left'
  | 'chevron-right'
  | 'clock'
  | 'close'
  | 'external'
  | 'fullscreen'
  | 'fullscreen-exit'
  | 'layers'
  | 'minus'
  | 'plus'
  | 'reset-view';

/** The SVG markup of an icon, hidden from screen readers (the control around it has the label). */
export function iconSvg(name: IconName): string {
  const svg = files[`../icons/${name}.svg`];
  if (!svg) throw new Error(`Missing icon file: src/icons/${name}.svg`);
  return svg.replace('<svg ', '<svg aria-hidden="true" focusable="false" ');
}
