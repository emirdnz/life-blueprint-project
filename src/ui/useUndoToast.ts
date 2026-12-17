import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

/** Says what happened, with the button that takes it back. Every change a person makes ends in one. */
export function useUndoToast() {
  const { t } = useTranslation();
  return useCallback(
    (message: string, undo: () => Promise<unknown>) =>
      toast(message, { action: { label: t('tx.undo'), onClick: () => void undo() } }),
    [t],
  );
}
