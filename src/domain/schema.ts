import { z } from 'zod';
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

const transaction = z.object({
  id,
  kind: z.enum(['income', 'expense', 'transfer']),
  amount: minor.refine((v) => v > 0),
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
