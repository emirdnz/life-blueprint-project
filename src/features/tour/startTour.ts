import type { TFunction } from 'i18next';
import { setPreferences, type TourScreen } from '@/app/preferences';

const load = () => import('./tour');

/** The screen whose tour should be on; cleared on leaving, so a slow download starts nothing. */
let wanted: TourScreen | null = null;
let stop: (() => void) | undefined;

/** Starts the tour of the screen that is open now. The tour code loads on first use. */
export function startTour(t: TFunction, screen: TourScreen) {
  wanted = screen;
  void load().then(({ runTour, stopTour }) => {
    stop = stopTour;
    if (wanted === screen) runTour(t, screen);
  });
}

export function endTour() {
  wanted = null;
  stop?.();
}

/** "Show me around again": every screen starts its own tour on the next visit, Today first. */
export function replayTour(goHome: () => void) {
  setPreferences({ toursSeen: [] });
  goHome();
}
