import type { Minor } from '@/domain/types';
import { cn } from './cn';
import { useMoney } from './format';

type Tone = 'auto' | 'plain' | 'gain' | 'spend' | 'loss' | 'muted';

/**
 * Every amount on screen goes through here: tabular figures, the ledger's currency, and the
 * blur of private mode. Money in is green, money out a soft rose (`spend`); the strong red
 * (`loss`) is kept for danger — a shortfall, an overdrawn account. `auto` picks by sign.
 */
export function Amount({
  value,
  tone = 'plain',
  signed = false,
  compact = false,
  className,
}: {
  value: Minor;
  tone?: Tone;
  signed?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const money = useMoney();
  const colour =
    tone === 'gain' || (tone === 'auto' && value > 0)
      ? 'text-gain'
      : tone === 'spend' || (tone === 'auto' && value < 0)
        ? 'text-spend'
        : tone === 'loss'
          ? 'text-loss'
          : tone === 'muted'
            ? 'text-ink-3'
            : '';
  return (
    <span className={cn('amount', colour, className)}>
      {money(value, { signDisplay: signed ? 'exceptZero' : 'auto', compact })}
    </span>
  );
}
