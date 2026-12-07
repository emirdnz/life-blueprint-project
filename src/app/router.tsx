import { createBrowserRouter, Navigate } from 'react-router';
import { AppShell } from '@/features/shell/AppShell';
import { TodayScreen } from '@/features/today/TodayScreen';
import {
  AccountsScreen,
  BudgetScreen,
  ReportsScreen,
  SettingsScreen,
  TransactionsScreen,
} from './screens';

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { index: true, element: <TodayScreen /> },
      { path: 'transactions', element: <TransactionsScreen /> },
      { path: 'budget', element: <BudgetScreen /> },
      { path: 'reports', element: <ReportsScreen /> },
      { path: 'accounts', element: <AccountsScreen /> },
      { path: 'settings', element: <SettingsScreen /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
