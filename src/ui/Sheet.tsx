import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { Drawer } from 'vaul';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from './cn';
import { usePhone } from './useMediaQuery';

/** The last row of a form in a sheet: stays in view while the rest scrolls. */
export const sheetActions =
  'sticky bottom-[calc(-1*var(--sheet-pad))] z-10 -mx-5 mb-[calc(-1*var(--sheet-pad))] flex flex-wrap items-center gap-3 border-t border-rule bg-surface px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-7 sm:px-7 sm:pb-3';

/**
 * One way to open a task: a centred dialog on wide screens, a bottom sheet on phones.
 * (No side panels — the centre is where attention already is.)
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const phone = usePhone();
  const { t } = useTranslation();

  if (phone) {
    return (
      <Drawer.Root open={open} onOpenChange={onOpenChange} repositionInputs={false}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-40 bg-ink/30 dark:bg-black/55" />
          <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-3xl border-t border-rule bg-surface outline-none">
            <Drawer.Handle className="mt-2.5 mb-1 !h-1.5 !w-10 !bg-rule" />
            <div className="overflow-y-auto px-5 pt-2 pb-[var(--sheet-pad)] [--sheet-pad:max(1.25rem,env(safe-area-inset-bottom))]">
              <Drawer.Title className="font-display text-2xl font-medium">{title}</Drawer.Title>
              <Drawer.Description
                className={cn(description ? 'mt-1 text-sm text-ink-3' : 'sr-only')}
              >
                {description ?? title}
              </Drawer.Description>
              <div className="mt-5">{children}</div>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/25 backdrop-blur-[2px] dark:bg-black/55" />
        <Dialog.Content
          className={cn(
            'fixed top-1/2 left-1/2 z-50 max-h-[94dvh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-rule bg-surface p-7 shadow-lift outline-none [--sheet-pad:1.75rem]',
            wide ? 'max-w-2xl' : 'max-w-lg',
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="font-display text-2xl font-medium">{title}</Dialog.Title>
              <Dialog.Description
                className={cn(description ? 'mt-1 text-sm text-ink-3' : 'sr-only')}
              >
                {description ?? title}
              </Dialog.Description>
            </div>
            <Dialog.Close
              className="-mt-1 -mr-2 rounded-lg p-2 text-ink-3 hover:bg-sunken hover:text-ink"
              aria-label={t('common.close')}
            >
              <X className="size-5" />
            </Dialog.Close>
          </div>
          <div className="mt-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
