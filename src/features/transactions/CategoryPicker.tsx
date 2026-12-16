import { Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useLedger, useLedgerActions } from '@/data/queries';
import { normalize } from '@/domain/quickEntry';
import type { CategoryKind, Id } from '@/domain/types';
import { Button } from '@/ui/Button';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { cn } from '@/ui/cn';
import { controlClass } from '@/ui/Field';
import { useCategoryLabel } from '@/ui/format';
import { DEBT_CHOICES, debtChoiceId } from './debtChoices';

/**
 * The categories of one direction, the two debts that bring money in, and "+" for one of the
 * person's own. `compact` is the size under the one-line entry.
 */
export function CategoryPicker({
  kind,
  value,
  onPick,
  compact = false,
}: {
  kind: CategoryKind;
  value?: Id;
  onPick: (id: Id) => void;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { view } = useLedger();
  const actions = useLedgerActions();
  const categoryLabel = useCategoryLabel();
  const [name, setName] = useState<string | null>(null);
  if (!view) return null;
  const own = view.categories.filter((c) => c.kind === kind);
  const isOther = (key?: string) => key === 'other-income' || key === 'other-expense';
  const shown = own.filter((c) => !c.archived);

  const add = async () => {
    const wanted = name?.trim();
    if (!wanted) return setName(null);
    setName(null);
    // The same name twice would split one thing into two lines of the report.
    const same = own.find((c) => normalize(categoryLabel(c)) === normalize(wanted));
    if (same) {
      if (same.archived) await actions.saveCategory({ ...same, archived: false });
      onPick(same.id);
      return;
    }
    const added = await actions.addCategory(kind, wanted);
    onPick(added.id);
    toast(t('tx.categoryAdded', { name: wanted }));
  };

  const pill = (id: Id, icon: string, label: ReactNode) => {
    const active = id === value;
    return (
      <button
        key={id}
        type="button"
        aria-pressed={active}
        onClick={() => onPick(id)}
        className={cn(
          'flex h-10 items-center gap-1.5 rounded-full border pr-3 pl-1 transition-colors sm:h-9',
          compact ? 'text-[0.8125rem]' : 'text-sm',
          active ? 'border-pen bg-pen-soft text-ink' : 'border-rule text-ink-2 hover:border-ink-3',
        )}
      >
        <CategoryIcon
          icon={icon}
          income={kind === 'income'}
          className={compact ? 'size-6 [&_svg]:size-3.5' : 'size-7 [&_svg]:size-4'}
        />
        {label}
      </button>
    );
  };

  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.filter((c) => !isOther(c.key)).map((c) => pill(c.id, c.icon, categoryLabel(c)))}
      {kind === 'income' &&
        DEBT_CHOICES.map((choice) => pill(debtChoiceId(choice), 'debt', t(`tx.debts.${choice}`)))}
      {shown.filter((c) => isOther(c.key)).map((c) => pill(c.id, c.icon, categoryLabel(c)))}
      {name === null ? (
        <button
          type="button"
          onClick={() => setName('')}
          className={cn(
            'flex h-10 items-center gap-1 rounded-full border border-dashed border-rule px-3 text-pen transition-colors hover:border-pen sm:h-9',
            compact ? 'text-[0.8125rem]' : 'text-sm',
          )}
        >
          <Plus className="size-4" />
          {t('tx.addCategory')}
        </button>
      ) : (
        <span className="flex items-center gap-1.5">
          <input
            autoFocus
            aria-label={t('tx.newCategory')}
            placeholder={t('tx.newCategory')}
            value={name}
            maxLength={30}
            enterKeyHint="done"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              // Enter adds the category and Escape leaves it; neither is meant for the entry itself.
              if (e.key !== 'Enter' && e.key !== 'Escape') return;
              e.preventDefault();
              e.stopPropagation();
              if (e.key === 'Enter') void add();
              else setName(null);
            }}
            className={cn(controlClass, 'h-10 w-44 rounded-full text-sm sm:h-9')}
          />
          <Button size="sm" disabled={!name.trim()} onClick={() => void add()}>
            {t('nav.add')}
          </Button>
        </span>
      )}
    </div>
  );
}
