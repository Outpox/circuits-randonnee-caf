/**
 * Difficulty of a route, as in the club's list (column "Difficulté"):
 * one level out of three. In index.md: `difficulty: facile`, `modérée` or `difficile`.
 */

export const DIFFICULTIES = ['facile', 'moderee', 'difficile'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  facile: 'Facile',
  moderee: 'Modérée',
  difficile: 'Difficile',
};

/** 1 to 3: the number of filled bars of the badge. */
export const difficultyRank = (d: Difficulty) => DIFFICULTIES.indexOf(d) + 1;

/** Reads "Facile", "Modérée" (also "modéré", "moderee") or "Difficile". Throws an Error for another word. */
export function parseDifficulty(text: string): Difficulty {
  const key = text.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  if (key === 'facile') return 'facile';
  if (key === 'moderee' || key === 'modere') return 'moderee';
  if (key === 'difficile') return 'difficile';
  throw new Error(`difficulty: "${text}" is not a level (use facile, modérée or difficile)`);
}
