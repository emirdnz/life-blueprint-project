import { z } from 'zod';
import { MAX_STEPS } from './journal';
import type { LedgerSnapshot } from './types';

const minor = z.number().int().refine(Number.isSafeInteger);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const id = z.string().min(1).max(100);

const account = z.object({
  id,
  name: z.string().trim().min(1).max(80),
  kind: z.enum(['cash', 'bank', 'card', 'savings', 'loan', 'person']),
  openingBalance: minor,
  dueDay: z.number().int().min(1).max(31).optional(),
  order: z.number().int(),
  archived: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const category = z.object({
  id,
  kind: z.enum(['income', 'expense']),
  key: z.string().optional(),
  name: z.string().max(60).optional(),
  icon: z.string(),
  order: z.number().int(),
  archived: z.boolean(),
});

const transactionFields = z.object({
  id,
  kind: z.enum(['income', 'expense', 'transfer']),
  amount: minor.refine((v) => v >= 0),
  accountId: id,
  toAccountId: id.optional(),
  categoryId: id.optional(),
  date: isoDate,
  status: z.enum(['done', 'planned']),
  note: z.string().max(200),
  series: z
    .object({
      id,
      index: z.number().int().min(1),
      count: z.number().int().min(1).max(1000),
      mode: z.enum(['repeat', 'split']),
    })
    .optional(),
  goalId: id.optional(),
  advance: z
    .object({ amount: minor.refine((v) => v > 0), until: isoDate, over: minor.optional() })
    .optional(),
  postponed: z.object({ interest: minor.refine((v) => v >= 0) }).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
/** Nothing is left of a salary that was all taken in advance; every other amount is above zero. */
const transaction = transactionFields.refine((t) => t.amount > 0 || t.advance !== undefined);

const hours = z.number().min(0);
const salary = z.object({
  basis: z.enum(['monthly', 'daily', 'hourly']),
  rate: minor.refine((v) => v > 0),
  payday: z.number().int().min(1).max(31),
  dailyHours: z.number().positive(),
  overtimeRate: z.number().positive(),
  updatedAt: z.string(),
});
const workDay = z.object({
  date: isoDate,
  kind: z.enum(['work', 'leave', 'sick', 'unpaid', 'holiday']),
  hours,
  overtime: hours,
  note: z.string().optional(),
  updatedAt: z.string(),
});
const note = z.object({
  id,
  kind: z.enum(['diary', 'plan']),
  date: isoDate,
  text: z.string(),
  done: z.boolean().optional(),
  tags: z.array(z.string().max(30)).max(10).optional(),
  steps: z
    .array(z.object({ id, text: z.string().max(200), done: z.boolean().optional() }))
    .max(MAX_STEPS)
    .optional(),
  goalId: id.optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const snapshotSchema = z
  .object({
    app: z.literal('finans-defterim'),
    version: z.literal(1),
    exportedAt: z.string(),
    meta: z.object({
      currency: z.string().length(3),
      createdAt: z.string(),
      seededOn: isoDate.optional(),
      budgets: z
        // Zero is a real limit: moving all of an envelope's money to another one leaves it at zero.
        .array(z.object({ categoryId: id, amount: minor.refine((v) => v >= 0) }))
        .max(200)
        .optional(),
      goals: z
        .array(
          z.object({
            id,
            name: z.string().trim().min(1).max(60),
            target: minor.refine((v) => v > 0),
            due: isoDate.optional(),
            createdAt: z.string(),
          }),
        )
        .max(100)
        .optional(),
      salary: salary.optional(),
      workDays: z.array(workDay).optional(),
      notes: z.array(note).optional(),
    }),
    accounts: z.array(account),
    categories: z.array(category),
    transactions: z.array(transaction),
  })
  .superRefine((s, ctx) => {
    const accountIds = new Set(s.accounts.map((a) => a.id));
    const categoryIds = new Set(s.categories.map((c) => c.id));
    s.transactions.forEach((t, i) => {
      const broken =
        !accountIds.has(t.accountId) ||
        (t.kind === 'transfer' && (!t.toAccountId || !accountIds.has(t.toAccountId))) ||
        (t.categoryId !== undefined && !categoryIds.has(t.categoryId));
      if (broken)
        ctx.addIssue({ code: 'custom', path: ['transactions', i], message: 'broken reference' });
    });
  });

/** Reads a backup file. Throws with a short reason when the file is not a valid ledger. */
export function parseSnapshot(json: string): LedgerSnapshot {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('not-json');
  }
  const result = snapshotSchema.safeParse(data);
  if (!result.success) throw new Error('not-a-ledger');
  return result.data as LedgerSnapshot;
}
