import { Trans } from 'react-i18next';
import type { Minor } from '@/domain/types';
import { cn } from '@/ui/cn';
import { useMoney } from '@/ui/format';

type Key =
  | 'budget.incomeLine'
  | 'budget.over'
  | 'budget.leftAll'
  | 'budget.overAll'
  | 'budget.freeLine'
  | 'budget.shortBy'
  | 'budget.spentNoEnvelope'
  | 'budget.detail'
  | 'budget.detailPlanned'
  | 'budget.detailUsual'
  | 'budget.usual'
  | 'budget.moveAvailable'
  | 'budget.goalMonthly';

/** A sentence with an amount in it; the amount blurs in private mode like every other one. */
export function MoneyText({
  k,
  amount,
  name,
  strong = false,
}: {
  k: Key;
  amount: Minor;
  name?: string;
  strong?: boolean;
}) {
  const money = useMoney();
  return (
    <Trans
      i18nKey={k}
      values={{ amount: money(amount), name }}
      components={{ a: <span className={cn('amount', strong && 'font-medium text-ink')} /> }}
    />
  );
}
