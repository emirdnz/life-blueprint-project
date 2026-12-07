import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from './cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'sm' | 'icon';

const variants: Record<Variant, string> = {
  primary: 'bg-pen text-pen-ink hover:brightness-110 active:brightness-95',
  secondary: 'bg-sunken text-ink hover:bg-rule',
  ghost: 'text-ink-2 hover:bg-sunken hover:text-ink',
  danger: 'text-loss hover:bg-loss-soft',
};
const sizes: Record<Size, string> = {
  md: 'h-11 px-4 text-[0.9375rem] gap-2 rounded-xl',
  sm: 'h-9 px-3 text-sm gap-1.5 rounded-lg',
  icon: 'size-10 rounded-xl',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', className, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-[background-color,filter,color] disabled:opacity-45 [&_svg]:size-[1.15em] [&_svg]:shrink-0',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
});
