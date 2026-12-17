/** Every screen that has a "?", and what works on all of them. */
export const HELP_SCREENS = [
  'today',
  'transactions',
  'wallet',
  'debts',
  'salary',
  'work',
  'budget',
  'reports',
  'journal',
  'settings',
  'everywhere',
] as const;
export type HelpScreen = (typeof HELP_SCREENS)[number];

export interface HelpItem {
  title: string;
  text: string;
  /** Real examples, shown as they are typed or filled in. */
  examples?: readonly string[];
}

export interface HelpContent {
  screens: Record<HelpScreen, readonly HelpItem[]>;
  /** What changed lately; shown once after an update. */
  news: readonly HelpItem[];
}

/** The date of the last change to `news`. Raising it shows the list once more on every device. */
export const NEWS_VERSION = '2026-12-17.1';
