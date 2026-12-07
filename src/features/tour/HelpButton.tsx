import { CircleQuestionMark } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { usePreferences, type TourScreen } from '@/app/preferences';
import { Button } from '@/ui/Button';
import { endTour, startTour } from './startTour';

/** The "?" beside a screen's title: shows what is on this screen. Runs by itself on the first visit. */
export function HelpButton({ screen }: { screen: TourScreen }) {
  const { t } = useTranslation();
  const seen = usePreferences().toursSeen.includes(screen);

  useEffect(() => {
    if (seen) return;
    const timer = setTimeout(() => startTour(t, screen), 700);
    return () => clearTimeout(timer);
  }, [seen, screen, t]);
  // Leaving the screen ends its tour.
  useEffect(() => {
    return endTour;
  }, []);

  return (
    <Button
      variant="ghost"
      size="icon"
      className="text-ink-3"
      aria-label={t('tour.help')}
      title={t('tour.help')}
      onClick={() => startTour(t, screen)}
    >
      <CircleQuestionMark strokeWidth={1.75} />
    </Button>
  );
}
