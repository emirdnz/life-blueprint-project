import { useSyncExternalStore } from 'react';

export type Theme = 'system' | 'light' | 'dark';

export const TOUR_SCREENS = [
  'today',
  'transactions',
  'budget',
  'reports',
  'accounts',
  'settings',
] as const;
export type TourScreen = (typeof TOUR_SCREENS)[number];

export interface Preferences {
  locale: 'tr' | 'en';
  theme: Theme;
  hideAmounts: boolean;
  /** Screens whose short tour has been shown; each one starts by itself once. */
  toursSeen: readonly TourScreen[];
  /** The date of the last “what is new” list this device has shown (see `help/types.ts`). */
  newsSeen: string;
  /** Activity shows the big month calendar instead of the day strip. */
  calendar: boolean;
}

/** Before every screen had its own tour there was one, on Today, kept as `tourSeen`. */
type Stored = Partial<Preferences> & { tourSeen?: boolean };

const KEY = 'fd.prefs';
const listeners = new Set<() => void>();
let cache: Preferences | undefined;

const detectLocale = (): Preferences['locale'] =>
  globalThis.navigator?.language?.toLowerCase().startsWith('tr') ? 'tr' : 'en';

/** Device-level choices (language, theme…). Ledger data lives in IndexedDB, not here. */
export function readPreferences(): Preferences {
  if (cache) return cache;
  let stored: Stored = {};
  try {
    stored = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') as Stored;
  } catch (error) {
    console.warn('Preferences could not be read; defaults are used.', error);
  }
  cache = {
    locale: stored.locale === 'tr' || stored.locale === 'en' ? stored.locale : detectLocale(),
    theme: stored.theme === 'light' || stored.theme === 'dark' ? stored.theme : 'system',
    hideAmounts: stored.hideAmounts === true,
    toursSeen: Array.isArray(stored.toursSeen)
      ? TOUR_SCREENS.filter((screen) => stored.toursSeen?.includes(screen))
      : stored.tourSeen === true
        ? ['today']
        : [],
    newsSeen: typeof stored.newsSeen === 'string' ? stored.newsSeen : '',
    calendar: stored.calendar === true,
  };
  return cache;
}

export function setPreferences(patch: Partial<Preferences>): void {
  cache = { ...readPreferences(), ...patch };
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(cache));
  } catch (error) {
    console.warn('Preferences could not be saved.', error);
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const usePreferences = (): Preferences =>
  useSyncExternalStore(subscribe, readPreferences, readPreferences);

export const nextTheme = (theme: Theme): Theme =>
  theme === 'system' ? 'light' : theme === 'light' ? 'dark' : 'system';
