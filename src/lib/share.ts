import { DIFFICULTY_LABEL } from './difficulty.ts';
import { formatDuration, formatKm, formatMeters } from './format.ts';
import type { RouteSummary } from './types';

/** Size of the preview images (scripts/lib/shareImage.ts), the format that WhatsApp, Facebook and the others expect. */
export const SHARE_IMAGE = { width: 1200, height: 630 };

type Shared = Pick<RouteSummary, 'title' | 'commune' | 'summary' | 'distanceKm' | 'gain' | 'duration' | 'difficulty'>;

export const shareTitle = (r: Shared) => `${r.title}, ${r.commune}`;

/** The figures first: the apps cut a long text. */
export function shareDescription(r: Shared): string {
  const facts = [formatKm(r.distanceKm), `D+ ${formatMeters(r.gain)}`, formatDuration(r.duration), r.difficulty && DIFFICULTY_LABEL[r.difficulty]];
  return `${facts.filter(Boolean).join(' · ')}. ${r.summary}`;
}
