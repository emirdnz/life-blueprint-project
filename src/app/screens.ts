import { lazy } from 'react';

// Today opens first, so it ships in the main bundle; the other screens load on the side.
const loaders = {
  transactions: () =>
    import('@/features/transactions/TransactionsScreen').then((m) => ({
      default: m.TransactionsScreen,
    })),
  accounts: () =>
    import('@/features/accounts/AccountsScreen').then((m) => ({ default: m.AccountsScreen })),
  budget: () => import('@/features/budget/BudgetScreen').then((m) => ({ default: m.BudgetScreen })),
  reports: () =>
    import('@/features/reports/ReportsScreen').then((m) => ({ default: m.ReportsScreen })),
  settings: () =>
    import('@/features/settings/SettingsScreen').then((m) => ({ default: m.SettingsScreen })),
};

export const TransactionsScreen = lazy(loaders.transactions);
export const AccountsScreen = lazy(loaders.accounts);
export const ReportsScreen = lazy(loaders.reports);
export const BudgetScreen = lazy(loaders.budget);
export const SettingsScreen = lazy(loaders.settings);

/** Fetch the other screens once the browser is idle, so moving between them never waits. */
export function preloadScreens() {
  const load = () => Object.values(loaders).forEach((loader) => void loader());
  if ('requestIdleCallback' in window) window.requestIdleCallback(load, { timeout: 3000 });
  else setTimeout(load, 1500);
}
