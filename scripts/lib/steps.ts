/**
 * Numbers the steps of the "Itinéraire" list in the route's HTML.
 *
 * Each item of the first <ol> after the "Itinéraire" heading starts with its
 * number. For a step with a waypoint on the map (`onMap`), the number is a
 * button: a tap shows the step on the map. The list gets the class "steps",
 * which hides the browser's own numbers (see App.css).
 *
 * Returns the HTML unchanged if it has no such list.
 */
export function numberSteps(html: string, onMap: Set<number>): { html: string; count: number } {
  const head = /<h2[^>]*>\s*Itinéraire\s*<\/h2>\s*/i.exec(html);
  if (!head) return { html, count: 0 };
  const from = head.index + head[0].length;
  const open = /^<ol(?:\s+start="(\d+)")?>/.exec(html.slice(from));
  if (!open) return { html, count: 0 };
  const end = html.indexOf('</ol>', from);
  let n = open[1] ? Number(open[1]) - 1 : 0;
  const list = html.slice(from + open[0].length, end).replace(/<li>/g, () => {
    n++;
    const num = onMap.has(n)
      ? `<button type="button" class="step-num" data-step="${n}" aria-label="Étape ${n} : voir sur la carte">${n}</button>`
      : `<span class="step-num" aria-hidden="true">${n}</span>`;
    return `<li id="etape-${n}" data-step="${n}">${num}`;
  });
  const ol = open[1] ? `<ol class="steps" start="${open[1]}">` : '<ol class="steps">';
  return { html: html.slice(0, from) + ol + list + html.slice(end), count: n - (open[1] ? Number(open[1]) - 1 : 0) };
}
