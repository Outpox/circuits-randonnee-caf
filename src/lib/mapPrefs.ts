/**
 * Layer choice of the maps (base map and overlays), kept in localStorage:
 * all maps of the site start with the last choice.
 */
export interface MapPrefs {
  base: string;
  overlays: string[];
}

export const MAP_PREFS_KEY = 'caf-map-layers';

/** Reads a stored value. Names that the maps no longer have are dropped. */
export function parsePrefs(raw: string | null, bases: string[], overlays: string[]): MapPrefs | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<MapPrefs>;
    if (typeof v.base !== 'string' || !bases.includes(v.base)) return null;
    const o = Array.isArray(v.overlays) ? v.overlays.filter((n): n is string => typeof n === 'string' && overlays.includes(n)) : [];
    return { base: v.base, overlays: [...new Set(o)] };
  } catch {
    return null;
  }
}

export function loadPrefs(bases: string[], overlays: string[]): MapPrefs | null {
  try {
    return parsePrefs(localStorage.getItem(MAP_PREFS_KEY), bases, overlays);
  } catch {
    return null; // storage blocked (private mode in some browsers)
  }
}

export function savePrefs(p: MapPrefs): void {
  try {
    localStorage.setItem(MAP_PREFS_KEY, JSON.stringify(p));
  } catch {
    // storage full or blocked: the choice is only for this map
  }
}

/**
 * Overlays that are on by default (such as the direction arrows) exist only on
 * some maps, so the list above cannot hold them. This second list keeps the
 * ones the visitor turned off.
 */
export const MAP_OFF_KEY = 'caf-map-off';

export function parseOff(raw: string | null): string[] {
  try {
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((n): n is string => typeof n === 'string') : [];
  } catch {
    return [];
  }
}

export function loadOff(): string[] {
  try {
    return parseOff(localStorage.getItem(MAP_OFF_KEY));
  } catch {
    return [];
  }
}

/** Sets the state of the overlays of this map, and keeps the stored state of the others. */
export function saveOff(names: string[], off: string[]): void {
  try {
    const kept = loadOff().filter((n) => !names.includes(n));
    localStorage.setItem(MAP_OFF_KEY, JSON.stringify([...kept, ...off]));
  } catch {
    // storage full or blocked
  }
}
