import { useTranslation } from 'react-i18next';
import { daysLeft } from '@/domain/journal';
import type { IsoDate, Note } from '@/domain/types';

/** "Today", "5 days left" or "2 days late" for a plan's target day. Used by Journal and Today. */
export function useDueLabel() {
  const { t } = useTranslation();
  return (note: Note, today: IsoDate): { text: string; late: boolean } => {
    const days = daysLeft(note, today);
    if (days === 0) return { text: t('journal.dueToday'), late: false };
    return days > 0
      ? { text: t('journal.daysLeft', { count: days }), late: false }
      : { text: t('journal.daysLate', { count: -days }), late: true };
  };
}
