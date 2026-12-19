/** Headings that belong to the walk itself, not to the history box. */
const WALK = /^(Itinéraire|À ne pas manquer)$/i;

export const HISTORY_TITLE = 'Histoire et patrimoine';

/** A small monument (columns under a pediment), drawn with currentColor. */
const ICON =
  '<svg class="history-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M3 9.5 12 4l9 5.5H3Z"/><path d="M5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 20.5h18"/></svg>';

/**
 * Puts the history sections of a route page in one box.
 *
 * The box starts at the first <h2> that is not "Itinéraire" or "À ne pas
 * manquer" and goes to the end of the page. Its own heading is an <h2>, and
 * the section headings inside become <h3>.
 *
 * Returns the HTML unchanged if it has no such section.
 */
export function boxHistory(html: string): string {
  const re = /<h2([^>]*)>([\s\S]*?)<\/h2>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const text = m[2].replace(/<[^>]+>/g, '').trim();
    if (WALK.test(text)) continue;
    const body = html.slice(m.index).replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/g, '<h3$1>$2</h3>');
    return (
      html.slice(0, m.index) +
      `<section class="history" aria-labelledby="histoire"><h2 id="histoire">${ICON}${HISTORY_TITLE}</h2>\n` +
      body.trimEnd() +
      '\n</section>\n'
    );
  }
  return html;
}
