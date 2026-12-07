import { useTranslation } from 'react-i18next';
import { Sheet } from '@/ui/Sheet';
import { QuickEntry } from './QuickEntry';
import type { Draft } from './TransactionSheet';

export function QuickSheet({
  open,
  onClose,
  onDetailed,
}: {
  open: boolean;
  onClose: () => void;
  onDetailed: (draft: Partial<Draft>) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={t('quick.label')}
      description={t('quick.example')}
    >
      <QuickEntry
        autoFocus
        inline
        onSaved={onClose}
        onDetailed={(draft) => onDetailed(draft)}
        className="shadow-none"
      />
    </Sheet>
  );
}
