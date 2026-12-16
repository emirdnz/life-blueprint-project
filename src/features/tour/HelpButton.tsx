import { CircleQuestionMark } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePreferences, type TourScreen } from '@/app/preferences';
import { Button } from '@/ui/Button';
import { HelpSheet } from '../help/HelpSheet';
import { NEWS_VERSION, type HelpScreen } from '../help/types';
import { endTour, startTour } from './startTour';

/**
 * The "?" beside a screen's title: everything this screen can do. A screen with a tour runs it by
 * itself on the first visit, and offers it again from the list.
 */
export function HelpButton({ screen, tour }: { screen: HelpScreen; tour?: TourScreen }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { toursSeen, newsSeen } = usePreferences();
  // "What is new" comes first; the two would lie over each other.
  const waiting = tour && !toursSeen.includes(tour) && newsSeen >= NEWS_VERSION ? tour : undefined;

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => startTour(t, waiting), 700);
    return () => clearTimeout(timer);
  }, [waiting, t]);
  // Leaving the screen ends its tour.
  useEffect(() => {
    return endTour;
  }, []);

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="text-ink-3"
        aria-label={t('tour.help')}
        title={t('tour.help')}
        onClick={() => setOpen(true)}
      >
        <CircleQuestionMark strokeWidth={1.75} />
      </Button>
      <HelpSheet
        open={open}
        onClose={() => setOpen(false)}
        screen={screen}
        // The list has to be gone before the tour measures the screen.
        onTour={tour && (() => void setTimeout(() => startTour(t, tour), 250))}
      />
    </>
  );
}
