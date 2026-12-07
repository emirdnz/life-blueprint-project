import { driver, type Driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import type { TFunction } from 'i18next';
import { readPreferences, setPreferences, type TourScreen } from '@/app/preferences';
import '@/styles/tour.css';

const visible = (name: string): Element | undefined =>
  [...document.querySelectorAll(`[data-tour~="${name}"]`)].find(
    (el) => el.getClientRects().length > 0,
  );

/** What each screen's tour points at, in order. The texts live under `tour.<screen>.<step>`. */
const STEPS = {
  today: ['hero', 'ribbon', 'quick', 'upcoming', 'hide'],
  transactions: ['days', 'done', 'planned', 'filter'],
  budget: ['left', 'envelopes', 'goals'],
  reports: ['period', 'kpis', 'chart', 'where'],
  accounts: ['total', 'list', 'add'],
  settings: ['look', 'backup', 'leave'],
} as const satisfies Record<TourScreen, readonly string[]>;

let running: Driver | undefined;

/** A few short steps for one screen. Each one points at the real thing; what is not there is skipped. */
export function runTour(t: TFunction, screen: TourScreen) {
  if (running) return;
  const steps = STEPS[screen]
    .map((step) => {
      const key = `tour.${screen}.${step}`;
      return {
        // On a phone the one-line entry opens from the add button.
        element: visible(step) ?? (step === 'quick' ? visible('add-entry') : undefined),
        popover: {
          title: t(`${key}.title` as 'tour.today.hero.title'),
          description: t(`${key}.text` as 'tour.today.hero.text'),
        },
      };
    })
    .filter((step) => step.element);
  if (!steps.length) return;

  const dark = document.documentElement.dataset.theme === 'dark';
  running = driver({
    steps,
    showProgress: steps.length > 1,
    progressText: t('tour.progress', { current: '{{current}}', total: '{{total}}' }),
    nextBtnText: t('tour.next'),
    prevBtnText: t('tour.prev'),
    doneBtnText: t('tour.done'),
    popoverClass: 'fd-tour',
    // On the dark theme the page is already near-black: dim with black, and lift the spotlit part.
    overlayColor: dark ? '#000' : 'rgb(14 19 34)',
    overlayOpacity: dark ? 0.6 : 0.45,
    stagePadding: 10,
    stageRadius: 18,
    smoothScroll: true,
    onDestroyed: () => {
      running = undefined;
      const { toursSeen } = readPreferences();
      if (!toursSeen.includes(screen)) setPreferences({ toursSeen: [...toursSeen, screen] });
    },
  });
  running.drive();
}

/** Leaving the screen ends its tour. */
export const stopTour = () => running?.destroy();
