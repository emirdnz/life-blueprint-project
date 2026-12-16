/**
 * Two kinds of money coming in that are not income: a loan from someone, and one they pay back. They
 * are offered beside the income categories but saved as a transfer from that person's account, so
 * the debt is kept and the reports do not call it earnings.
 */
export const DEBT_CHOICES = ['borrowed', 'collected'] as const;
export type DebtChoice = (typeof DEBT_CHOICES)[number];

export const debtChoiceId = (choice: DebtChoice) => `debt:${choice}`;
export const debtChoiceOf = (categoryId: string | undefined): DebtChoice | undefined =>
  DEBT_CHOICES.find((choice) => debtChoiceId(choice) === categoryId);
