import sharp from 'sharp';
import { SHARE_IMAGE } from '../../src/lib/share.ts';
import type { LonLat } from '../../src/lib/types.ts';
import { CROSS, PAINT, type Mark, type Waymark } from '../../src/lib/waymark.ts';

const { width: W, height: H } = SHARE_IMAGE;
/** Some apps crop the image to the square in its centre: the trace and the waymark stay inside it. */
const SQUARE = { left: (W - H) / 2, right: (W + H) / 2 };
/** The box of the trace, centred. */
const BOX = 470;
const PLATE = 84;
const MARGIN = 28;

type XY = [number, number];

/** The trace in image pixels, in proportion, centred. */
export function fitTrace(line: LonLat[]): XY[] {
  const k = Math.cos((line[0][1] * Math.PI) / 180); // a degree of longitude is shorter than a degree of latitude
  const pts = line.map(([lon, lat]): XY => [lon * k, -lat]);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = BOX / Math.max(x1 - x0, y1 - y0, 1e-9);
  return pts.map(([x, y]) => [W / 2 + (x - (x0 + x1) / 2) * s, H / 2 + (y - (y0 + y1) / 2) * s]);
}

/** The corner of the centre square that is the farthest from the trace: the left and top of a plate of this width. */
export function plateCorner(trace: XY[], width: number): XY {
  const corners: XY[] = [SQUARE.left + MARGIN, SQUARE.right - MARGIN - width].flatMap((x) =>
    [MARGIN, H - MARGIN - PLATE].map((y): XY => [x, y]),
  );
  const room = ([x, y]: XY) => Math.min(...trace.map((p) => Math.hypot(p[0] - x - width / 2, p[1] - y - PLATE / 2)));
  return corners.reduce((best, c) => (room(c) > room(best) ? c : best));
}

/** One painted sign, in a 24 x 24 box: the same drawings as WaymarkIcon.tsx. */
function sign({ shape, color }: Mark): string {
  const c = PAINT[color];
  if (shape === 'anneau') return `<circle cx="12" cy="12" r="6.4" fill="none" stroke="${c}" stroke-width="3.4"/>`;
  if (shape === 'disque') return `<circle cx="12" cy="12" r="7.6" fill="${c}"/>`;
  if (shape === 'rectangle') return `<rect x="4" y="8.5" width="16" height="7" fill="${c}"/>`;
  return `<path d="${CROSS}" fill="${c}"${shape === 'chevalet' ? ' transform="rotate(45 12 12)"' : ''}/>`;
}

/** The drawing over the photo. No text: the fonts of the build machine would change it. */
export function shareOverlay(line: LonLat[], waymark: Waymark | null): string {
  const trace = fitTrace(line);
  const d = `M${trace.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}`;
  const [sx, sy] = trace[0];
  let plate = '';
  if (waymark) {
    const w = PLATE * waymark.marks.length;
    const [x, y] = plateCorner(trace, w);
    const signs = waymark.marks.map((m, i) => `<g transform="translate(${i * 24} 0)">${sign(m)}</g>`).join('');
    plate =
      `<rect x="${x}" y="${y}" width="${w}" height="${PLATE}" rx="14" fill="#fff"/>` +
      `<g transform="translate(${x} ${y}) scale(${PLATE / 24})">${signs}</g>`;
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">` +
    `<rect width="${W}" height="${H}" fill="#0c1a13" opacity="0.38"/>` +
    `<g fill="none" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="${d}" stroke="#0c1a13" stroke-opacity="0.45" stroke-width="18"/>` +
    `<path d="${d}" stroke="#fff" stroke-width="9"/></g>` +
    `<circle cx="${sx}" cy="${sy}" r="15" fill="#1f6f50" stroke="#fff" stroke-width="7"/>` +
    `${plate}</svg>`
  );
}

/** Writes a preview image: the photo (or a plain green), with the overlay if there is one. JPEG: some apps refuse WebP. */
export async function writeShareImage(photo: string | null, out: string, overlay?: string): Promise<void> {
  const img = photo
    ? sharp(photo).rotate().resize(W, H, { fit: 'cover' })
    : sharp({ create: { width: W, height: H, channels: 3, background: '#2d4a3a' } });
  if (overlay) img.composite([{ input: Buffer.from(overlay) }]);
  await img.jpeg({ quality: 76, mozjpeg: true }).toFile(out);
}
