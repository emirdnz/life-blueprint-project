import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { newId, useLedger, useLedgerActions } from '@/data/queries';
import { parseAmount } from '@/domain/money';
import { nextMonthFor, postpone, takesInterest } from '@/domain/postpone';
import type { Transaction } from '@/domain/types';
import { AmountInput } from '@/ui/AmountInput';
import { Button } from '@/ui/Button';
import { Field, Input } from '@/ui/Field';
import { shortDate, useIntlLocale, useMoney, useTransactionTitle } from '@/ui/format';
import { Segmented } from '@/ui/Segmented';
import { Sheet, sheetActions } from '@/ui/Sheet';

/** "I won't pay this now": a later day, and what the bank asks for waiting. */
export function PostponeSheet({
  transaction,
  onClose,
}: {
  transaction?: Transaction;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const title = useTransactionTitle();
  return (
    <Sheet
      open={transaction !== undefined}
      onOpenChange={(next) => !next && onClose()}
      title={t('postpone.title')}
      description={transaction && title(transaction)}
    >
      {transaction && <PostponeForm transaction={transaction} onDone={onClose} />}
    </Sheet>
  );
}

function PostponeForm({ transaction, onDone }: { transaction: Transaction; onDone: () => void }) {
  const { t } = useTranslation();
  const { view } = useLedger();
  const actions = useLedgerActions();
  const money = useMoney();
  const locale = useIntlLocale();
  const title = useTransactionTitle();
  const [when, setWhen] = useState<'month' | 'day'>('month');
  const [day, setDay] = useState('');
  const [interestText, setInterestText] = useState('');
  const [touched, setTouched] = useState(false);
  if (!view) return null;

  const date = when === 'month' ? nextMonthFor(transaction.date, view.today) : day;
  const dateValid = date > view.today && date > transaction.date;
  const withInterest = takesInterest(transaction, view.accounts);
  const typed = withInterest && interestText.trim() ? parseAmount(interestText) : 0;
  const interestValid = typed !== null && typed >= 0;

  const save = async () => {
    setTouched(true);
    if (!dateValid || typed === null || typed < 0) return;
    // A card's expected payment is worked out, not stored: putting it off writes it down.
    const stored = view.transactions.some((tx) => tx.id === transaction.id);
    const stamp = new Date().toISOString();
    const next = postpone(
      stored ? transaction : { ...transaction, id: newId(), createdAt: stamp, updatedAt: stamp },
      date,
      typed,
    );
    await actions.saveTransaction(next);
    toast(t('postpone.done', { title: title(next), date: shortDate(date, locale) }), {
      action: {
        label: t('tx.undo'),
        onClick: () =>
          void (stored ? actions.saveTransaction(transaction) : actions.deleteTransaction(next.id)),
      },
    });
    onDone();
  };

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Segmented
        label={t('postpone.when')}
        value={when}
        onChange={setWhen}
        options={(['month', 'day'] as const).map((value) => ({
          value,
          label: t(`postpone.${value}`),
        }))}
        className="w-full"
      />
      {when === 'day' && (
        <Field
          label={t('tx.date')}
          error={touched && !dateValid ? t('postpone.dateInvalid') : undefined}
        >
          {(id) => (
            <Input id={id} type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          )}
        </Field>
      )}
      {withInterest && (
        <Field
          label={t('postpone.interest')}
          hint={t('postpone.interestHint')}
          error={touched && !interestValid ? t('tx.amountInvalid') : undefined}
        >
          {(id) => <AmountInput id={id} value={interestText} onChange={setInterestText} />}
        </Field>
      )}
      {dateValid && typed !== null && typed >= 0 && (
        <p className="amount rounded-xl bg-sunken px-4 py-3 text-[0.9375rem]">
          {t('postpone.result', {
            date: shortDate(date, locale),
            amount: money(transaction.amount + typed),
          })}
        </p>
      )}
      <div className={sheetActions}>
        <Button type="submit" variant="primary" className="ml-auto min-w-32">
          {t('postpone.action')}
        </Button>
      </div>
    </form>
  );
}
