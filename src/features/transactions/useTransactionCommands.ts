import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { newId, useLedgerActions } from '@/data/queries';
import { splitPlanned } from '@/domain/series';
import type { Account, Transaction } from '@/domain/types';
import { shortDate, useIntlLocale, useMoney, useTransactionTitle } from '@/ui/format';

/** Save, delete and "mark as done" — each one confirmed by a toast that can take it back. */
export function useTransactionCommands() {
  const { t } = useTranslation();
  const actions = useLedgerActions();
  const title = useTransactionTitle();
  const money = useMoney();
  const locale = useIntlLocale();

  const label = useCallback(
    (tx: Transaction) => {
      const sign =
        tx.kind === 'income' ? tx.amount : tx.kind === 'expense' ? -tx.amount : tx.amount;
      return `${title(tx)} ${money(sign, { signDisplay: tx.kind === 'transfer' ? 'auto' : 'exceptZero' })}`;
    },
    [money, title],
  );

  const create = useCallback(
    async (tx: Transaction) => {
      await actions.saveTransaction(tx);
      toast(t(tx.status === 'planned' ? 'quick.planned' : 'quick.saved', { title: label(tx) }), {
        action: { label: t('tx.undo'), onClick: () => void actions.deleteTransaction(tx.id) },
      });
    },
    [actions, label, t],
  );

  /**
   * Money borrowed from, or paid back by, someone who was not in the ledger: their account and the
   * entries are saved together, and one undo takes both back (`before` is the entry this replaced).
   */
  const createWithPerson = useCallback(
    async (person: Account, list: Transaction[], before?: Transaction) => {
      const [first] = list;
      if (!first) return;
      await actions.saveAccount(person);
      await actions.saveTransactions(list);
      toast(
        t(first.status === 'planned' ? 'quick.planned' : 'quick.saved', { title: label(first) }),
        {
          description: t('tx.personAdded', { name: person.name }),
          action: {
            label: t('tx.undo'),
            onClick: () => {
              void (async () => {
                await actions.deleteAccount(person.id);
                if (before) await actions.saveTransaction(before);
              })();
            },
          },
        },
      );
    },
    [actions, label, t],
  );

  const remove = useCallback(
    async (tx: Transaction) => {
      const removed = await actions.deleteTransaction(tx.id);
      if (!removed) return;
      toast(t('tx.deleted'), {
        description: label(removed),
        action: { label: t('tx.undo'), onClick: () => void actions.restoreTransactions([removed]) },
      });
    },
    [actions, label, t],
  );

  const markDone = useCallback(
    async (tx: Transaction, today: string) => {
      const done: Transaction = { ...tx, status: 'done', date: tx.date > today ? today : tx.date };
      await actions.saveTransaction(done);
      toast(t('quick.saved', { title: label(done) }), {
        action: { label: t('tx.undo'), onClick: () => void actions.saveTransaction(tx) },
      });
    },
    [actions, label, t],
  );

  /** A repeat or an instalment plan: one toast, one undo for the whole series. */
  const createSeries = useCallback(
    async (list: Transaction[]) => {
      const [first] = list;
      if (!first) return;
      await actions.saveTransactions(list);
      toast(t('quick.seriesSaved', { count: list.length, title: label(first) }), {
        action: {
          label: t('tx.undo'),
          onClick: () => void actions.deleteTransactions(list.map((tx) => tx.id)),
        },
      });
    },
    [actions, label, t],
  );

  const removeMany = useCallback(
    async (list: Transaction[]) => {
      const removed = await actions.deleteTransactions(list.map((tx) => tx.id));
      if (!removed.length) return;
      toast(t('quick.deletedMany', { count: removed.length }), {
        action: { label: t('tx.undo'), onClick: () => void actions.restoreTransactions(removed) },
      });
    },
    [actions, t],
  );

  const updateMany = useCallback(
    async (next: Transaction[], before: Transaction[]) => {
      await actions.saveTransactions(next);
      toast(t('quick.seriesUpdated', { count: next.length }), {
        action: { label: t('tx.undo'), onClick: () => void actions.saveTransactions(before) },
      });
    },
    [actions, t],
  );

  /**
   * Part of a plan happened: that part is recorded as done today, the rest stays planned. `original`
   * is what undo brings back when `tx` carries edits that were not saved yet.
   */
  const realizePart = useCallback(
    async (tx: Transaction, part: number, today: string, original: Transaction = tx) => {
      const { done, rest } = splitPlanned(tx, part, today, newId);
      await actions.saveTransactions(rest ? [done, rest] : [done]);
      toast(
        rest
          ? t('tx.partialDone', { done: money(done.amount), rest: money(rest.amount) })
          : t('quick.saved', { title: label(done) }),
        {
          action: {
            label: t('tx.undo'),
            onClick: () => {
              void (async () => {
                if (rest) await actions.deleteTransactions([done.id]);
                await actions.saveTransaction(original);
              })();
            },
          },
        },
      );
    },
    [actions, label, money, t],
  );

  /** Saves a changed entry and says what changed, with a way back. */
  const change = useCallback(
    async (next: Transaction, before: Transaction, message: string) => {
      await actions.saveTransaction(next);
      toast(message, {
        action: { label: t('tx.undo'), onClick: () => void actions.saveTransaction(before) },
      });
    },
    [actions, t],
  );

  /** Dragged onto another day: a later day makes it a plan, and a plan put on a past day happened then. */
  const move = useCallback(
    async (tx: Transaction, date: string, today: string) => {
      if (tx.date === date) return;
      const status = date > today ? 'planned' : date < today ? 'done' : tx.status;
      await change(
        { ...tx, date, status },
        tx,
        t('tx.moved', { title: title(tx), date: shortDate(date, locale) }),
      );
    },
    [change, locale, t, title],
  );

  /** It did not happen after all: back among the plans, today at the earliest. */
  const planAgain = useCallback(
    (tx: Transaction, today: string) =>
      change(
        { ...tx, status: 'planned', date: tx.date < today ? today : tx.date },
        tx,
        t('quick.planned', { title: label(tx) }),
      ),
    [change, label, t],
  );

  /** Paid another way: cash, card or bank. */
  const payFrom = useCallback(
    (tx: Transaction, account: Account) =>
      change(
        { ...tx, accountId: account.id },
        tx,
        t('tx.paidFrom', { title: title(tx), account: account.name }),
      ),
    [change, t, title],
  );

  return {
    create,
    createSeries,
    createWithPerson,
    remove,
    removeMany,
    markDone,
    move,
    planAgain,
    payFrom,
    realizePart,
    update: actions.saveTransaction,
    updateMany,
  };
}
