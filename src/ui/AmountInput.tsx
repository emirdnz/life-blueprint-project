import { useLayoutEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { amountToInput, parseAmount, typeAmount } from '@/domain/money';
import { cn } from './cn';
import { Input } from './Field';

/**
 * The field for money: the thousands are grouped while typing (150000 reads 150.000), and what is
 * written in short ("3k", "2,5 bin") is written out on leaving. Every amount in the app is typed here.
 */
export function AmountInput({
  value,
  onChange,
  onBlur,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'inputMode'> & {
  value: string;
  onChange: (text: string) => void;
}) {
  const { i18n } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const soft = useRef(false);
  /** Where the cursor goes after the new text is drawn; a fresh object even if the text is the same. */
  const [cursor, setCursor] = useState<{ at: number } | null>(null);
  useLayoutEffect(() => {
    if (cursor && document.activeElement === input.current)
      input.current?.setSelectionRange(cursor.at, cursor.at);
  }, [cursor]);

  return (
    <Input
      ref={input}
      inputMode="decimal"
      autoComplete="off"
      placeholder="0"
      value={value}
      className={cn('amount', className)}
      onChange={(e) => {
        const raw = e.target.value;
        const caret = e.target.selectionStart ?? raw.length;
        const typed = typeAmount(raw, { text: value, soft: soft.current }, i18n.language);
        soft.current = typed.soft;
        // The cursor stays after the same digit, however many separators came or went before it.
        const decimal = i18n.language.startsWith('tr') ? ',' : '.';
        const counts = (key: string) => /[^.,\s]/.test(key) || key === decimal;
        let left = [...raw.slice(0, caret)].filter(counts).length;
        let at = 0;
        while (at < typed.text.length && left > 0) {
          if (counts(typed.text[at] ?? '')) left -= 1;
          at += 1;
        }
        setCursor({ at: caret === raw.length ? typed.text.length : at });
        onChange(typed.text);
      }}
      onBlur={(e) => {
        const amount = parseAmount(value);
        const whole = amount === null ? value : amountToInput(amount, i18n.language);
        const text = value.trim().startsWith('+') && amount !== null ? `+${whole}` : whole;
        if (text !== value) onChange(text);
        onBlur?.(e);
      }}
      {...props}
    />
  );
}
