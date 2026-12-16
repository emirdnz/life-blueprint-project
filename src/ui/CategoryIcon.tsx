import {
  ArrowLeftRight,
  Award,
  Banknote,
  Briefcase,
  Bus,
  CircleDashed,
  CirclePlus,
  Clock,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  Receipt,
  Repeat,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Star,
  Tag,
  Ticket,
  Undo2,
  Utensils,
  type LucideIcon,
  HandCoins,
} from 'lucide-react';
import { cn } from './cn';

const ICONS: Record<string, LucideIcon> = {
  'shopping-basket': ShoppingBasket,
  utensils: Utensils,
  bus: Bus,
  house: House,
  receipt: Receipt,
  repeat: Repeat,
  'heart-pulse': HeartPulse,
  'shopping-bag': ShoppingBag,
  'graduation-cap': GraduationCap,
  ticket: Ticket,
  gift: Gift,
  'circle-dashed': CircleDashed,
  briefcase: Briefcase,
  banknote: Banknote,
  clock: Clock,
  award: Award,
  sparkles: Sparkles,
  tag: Tag,
  undo: Undo2,
  star: Star,
  'circle-plus': CirclePlus,
  transfer: ArrowLeftRight,
  debt: HandCoins,
};

export function CategoryIcon({
  icon,
  income = false,
  className,
}: {
  icon?: string;
  income?: boolean;
  className?: string;
}) {
  const Icon = ICONS[icon ?? ''] ?? CircleDashed;
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-full',
        income ? 'bg-gain-soft text-gain' : 'bg-sunken text-ink-2',
        className,
      )}
    >
      <Icon className="size-[1.15rem]" strokeWidth={1.75} />
    </span>
  );
}
