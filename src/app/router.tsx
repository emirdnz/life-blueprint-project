import { createBrowserRouter, Navigate } from 'react-router';
import { AppShell } from '@/features/shell/AppShell';
import { TodayScreen } from '@/features/today/TodayScreen';
import {
  AccountsScreen,
  BudgetScreen,
  JournalScreen,
  ReportsScreen,
  SalaryScreen,
  SettingsScreen,
  TransactionsScreen,
  WorkScreen,
} from './screens';

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { index: true, element: <TodayScreen /> },
      { path: 'transactions', element: <TransactionsScreen /> },
      { path: 'salary', element: <SalaryScreen /> },
      { path: 'work', element: <WorkScreen /> },
      { path: 'budget', element: <BudgetScreen /> },
      { path: 'reports', element: <ReportsScreen /> },
      { path: 'wallet', element: <AccountsScreen group="wallet" /> },
      { path: 'debts', element: <AccountsScreen group="debts" /> },
      { path: 'accounts', element: <Navigate to="/wallet" replace /> },
      { path: 'journal', element: <JournalScreen /> },
      { path: 'settings', element: <SettingsScreen /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
