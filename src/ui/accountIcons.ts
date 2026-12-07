import {
  CreditCard,
  HandCoins,
  Landmark,
  PiggyBank,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { AccountKind } from '@/domain/types';

export const KIND_ICONS: Record<AccountKind, LucideIcon> = {
  cash: Wallet,
  bank: Landmark,
  card: CreditCard,
  savings: PiggyBank,
  loan: HandCoins,
  person: UserRound,
};
