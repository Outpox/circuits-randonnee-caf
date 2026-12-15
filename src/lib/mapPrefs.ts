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
 * Overlays of some maps only (direction arrows, steps): the list above cannot
 * hold them. Each has a default (on or off); this keeps the visitor's own
 * choice for each, by name: true = on, false = off.
 */
export const MAP_EXTRA_KEY = 'caf-map-extra';

export function parseExtra(raw: string | null): Record<string, boolean> {
  try {
    const v = raw ? JSON.parse(raw) : {};
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter((e): e is [string, boolean] => typeof e[1] === 'boolean'));
  } catch {
    return {};
  }
}

export function loadExtra(): Record<string, boolean> {
  try {
    return parseExtra(localStorage.getItem(MAP_EXTRA_KEY));
  } catch {
    return {};
  }
}

/** Keeps the state of the overlays of this map, and the stored state of the others. */
export function saveExtra(state: Record<string, boolean>): void {
  try {
    localStorage.setItem(MAP_EXTRA_KEY, JSON.stringify({ ...loadExtra(), ...state }));
  } catch {
    // storage full or blocked
  }
}
