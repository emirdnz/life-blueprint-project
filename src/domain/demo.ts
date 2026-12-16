import { roundUp, suggestBudgets } from './budget';
import { seedCategories } from './categories';
import { addDaysIso, addMonthsIso, daysBetween, monthEnd, monthStart } from './dates';
import { shiftMonths } from './series';
import type {
  Account,
  Id,
  IsoDate,
  LedgerSnapshot,
  Minor,
  Transaction,
  TransactionKind,
} from './types';

/**
 * A believable ledger for the demo: a year of history and the plans ahead, all relative to today
 * so the demo never looks stale (the reports always have a last month and a whole year to show). Deterministic for a given day — screenshots and tests
 * see the same numbers. The money behaves like a real household's: cash is topped up at the ATM,
 * the card is paid off on the 25th, a loan is paid down every month, a phone is bought in
 * instalments, there is a raise mid-year, and the bank account runs low just before payday.
 */
type Locale = 'tr' | 'en';

const COPY = {
  tr: {
    currency: 'TRY',
    accounts: ['Nakit', 'Banka', 'Kredi kartı', 'Birikim', 'İhtiyaç kredisi', 'Mert'],
    goals: { holiday: 'Yaz tatili', laptop: 'Yeni bilgisayar' },
    scale: 1,
    notes: {
      salary: 'Maaş',
      rent: 'Ev kirası',
      netflix: 'Netflix',
      spotify: 'Spotify',
      internet: 'İnternet',
      phone: 'Telefon',
      power: 'Elektrik',
      gas: 'Doğalgaz',
      groceries: ['Migros', 'Pazar', 'Bakkal', 'Market'],
      dining: ['Kahve', 'Öğle yemeği', 'Döner', 'Akşam yemeği'],
      fuel: 'Benzin',
      metro: 'İstanbulkart dolum',
      pharmacy: 'Eczane',
      shopping: ['Kıyafet', 'Ayakkabı', 'Ev eşyası'],
      fun: ['Sinema', 'Konser', 'Bowling'],
      atm: "ATM'den para çekme",
      freelance: 'Logo tasarımı — serbest iş',
      savings: 'Birikime aktarım',
      card: 'Kart borcu ödemesi',
      insurance: 'Araç sigortası',
      gift: 'Doğum günü hediyesi',
      book: 'Kitap',
      loan: 'Kredi taksiti',
      phoneBuy: 'Yeni telefon',
      holiday: 'Tatil — otel',
      lend: 'Mert’e borç',
      payBack: 'Mert — geri ödeme',
      forLaptop: 'Bilgisayar için',
    },
  },
  en: {
    currency: 'USD',
    accounts: ['Cash', 'Checking', 'Credit card', 'Savings', 'Personal loan', 'Sam'],
    goals: { holiday: 'Summer trip', laptop: 'New laptop' },
    scale: 0.1,
    notes: {
      salary: 'Salary',
      rent: 'Rent',
      netflix: 'Netflix',
      spotify: 'Spotify',
      internet: 'Internet',
      phone: 'Phone',
      power: 'Electricity',
      gas: 'Heating',
      groceries: ['Whole Foods', 'Farmers market', 'Corner shop', 'Groceries'],
      dining: ['Coffee', 'Lunch', 'Tacos', 'Dinner out'],
      fuel: 'Fuel',
      metro: 'Metro card',
      pharmacy: 'Pharmacy',
      shopping: ['Clothes', 'Shoes', 'Home goods'],
      fun: ['Movies', 'Concert', 'Bowling'],
      atm: 'ATM withdrawal',
      freelance: 'Logo design — freelance',
      savings: 'Move to savings',
      card: 'Credit card payment',
      insurance: 'Car insurance',
      gift: 'Birthday gift',
      book: 'Book',
      loan: 'Loan payment',
      phoneBuy: 'New phone',
      holiday: 'Holiday — hotel',
      lend: 'Loan to Sam',
      payBack: 'Sam paid back',
      forLaptop: 'For the laptop',
    },
  },
} as const;

const CASH = 'acc-cash';
const BANK = 'acc-bank';
const CARD = 'acc-card';
const SAVINGS = 'acc-savings';
const LOAN = 'acc-loan';
const PERSON = 'acc-person';
const HOLIDAY = 'demo-goal-holiday';
const LAPTOP = 'demo-goal-laptop';
// Matches isSpendable in forecast.ts: the card's debt leaves the bank on its due day.
const SPENDABLE = new Set<Id>([CASH, BANK]);

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How a transaction changes one account's balance. */
function flowFor(tx: Transaction, accountId: Id): Minor {
  if (tx.kind === 'transfer') {
    return (
      (tx.toAccountId === accountId ? tx.amount : 0) - (tx.accountId === accountId ? tx.amount : 0)
    );
  }
  if (tx.accountId !== accountId) return 0;
  return tx.kind === 'income' ? tx.amount : -tx.amount;
}

/** Lowest end-of-day running balance of `accounts` between `from` and `to` (opening = 0). */
function lowestRunning(
  transactions: readonly Transaction[],
  accounts: ReadonlySet<Id>,
  start: IsoDate,
  from: IsoDate,
  to: IsoDate,
) {
  let balance = 0;
  let lowest = Number.POSITIVE_INFINITY;
  let i = 0;
  for (let date = start; date <= to; date = addDaysIso(date, 1)) {
    while (i < transactions.length && transactions[i]!.date <= date) {
      const tx = transactions[i]!;
      for (const id of accounts) balance += flowFor(tx, id);
      i += 1;
    }
    if (date >= from) lowest = Math.min(lowest, balance);
  }
  return lowest;
}

export function demoLedger(today: IsoDate, locale: Locale): LedgerSnapshot {
  const copy = COPY[locale];
  const rand = random(Number(today.replaceAll('-', '')));
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)] as T;
  /** Turkish lira amount → this locale's amount, rounded like a real price. */
  const money = (lira: number, cents = false): Minor => {
    const value = lira * copy.scale;
    return cents ? Math.round(value * 100) : Math.round(value) * 100;
  };
  const between = (min: number, max: number) => min + Math.round(rand() * (max - min));

  const start = addMonthsIso(monthStart(today), -12);
  const horizon = addDaysIso(today, 35);
  const stamp = `${start}T09:00:00.000Z`;
  const transactions: Transaction[] = [];
  let n = 0;
  const add = (
    date: IsoDate,
    kind: TransactionKind,
    amount: Minor,
    accountId: Id,
    note: string,
    categoryKey?: string,
    toAccountId?: Id,
    series?: Transaction['series'],
  ) => {
    if (date < start || (date > horizon && !series) || amount <= 0) return;
    n += 1;
    transactions.push({
      id: `demo-${n}`,
      kind,
      amount,
      accountId,
      toAccountId,
      categoryId: categoryKey ? `cat-${categoryKey}` : undefined,
      date,
      status: date > today ? 'planned' : 'done',
      note,
      series,
      createdAt: stamp,
      updatedAt: stamp,
    });
  };

  // Fixed monthly items. The card payment comes last: it pays whatever the card owes.
  const months = Array.from({ length: 14 }, (_, i) => addMonthsIso(monthStart(today), i - 12));
  const raise = addMonthsIso(monthStart(today), -5);
  const rentRise = addMonthsIso(monthStart(today), -8);
  for (const first of months) {
    const day = (d: number) => addDaysIso(first, d - 1);
    const winter = [11, 12, 1, 2, 3].includes(Number(first.slice(5, 7)));
    add(
      day(1),
      'expense',
      money(first < rentRise ? 15000 : 17500),
      BANK,
      copy.notes.rent,
      'housing',
    );
    add(day(3), 'expense', money(229.99, true), CARD, copy.notes.netflix, 'subscriptions');
    add(day(7), 'expense', money(99.99, true), CARD, copy.notes.spotify, 'subscriptions');
    add(day(10), 'income', money(first < raise ? 56000 : 62000), BANK, copy.notes.salary, 'salary');
    add(
      day(11),
      'transfer',
      money(first < raise ? 8500 : 12000),
      BANK,
      copy.notes.savings,
      undefined,
      SAVINGS,
    );
    add(day(15), 'expense', money(650), BANK, copy.notes.internet, 'bills');
    add(day(18), 'expense', money(between(880, 1350)), BANK, copy.notes.power, 'bills');
    add(day(20), 'expense', money(420), CARD, copy.notes.phone, 'bills');
    add(
      day(22),
      'expense',
      money(winter ? between(1600, 2600) : between(300, 600)),
      BANK,
      copy.notes.gas,
      'bills',
    );
  }

  // Everyday spending, only in the past. Cash is topped up at the ATM before it runs dry.
  const cashOpening = money(1200);
  let cash = cashOpening;
  const spend = (date: IsoDate, lira: number, accountId: Id, note: string, categoryKey: string) => {
    const amount = money(lira);
    if (accountId === CASH) {
      if (cash - amount < money(200)) {
        add(date, 'transfer', money(2500), BANK, copy.notes.atm, undefined, CASH);
        cash += money(2500);
      }
      cash -= amount;
    }
    add(date, 'expense', amount, accountId, note, categoryKey);
  };
  for (let date = start; date <= today; date = addDaysIso(date, 1)) {
    const weekday = new Date(`${date}T12:00:00`).getDay();
    const offset = daysBetween(start, date);
    if (weekday === 6 || weekday === 3)
      spend(
        date,
        between(550, 1600),
        pick([CARD, CARD, CASH]),
        pick(copy.notes.groceries),
        'groceries',
      );
    if (rand() < 0.45)
      spend(date, between(80, 560), pick([CASH, CARD]), pick(copy.notes.dining), 'dining');
    if (offset % 9 === 4) spend(date, between(1500, 2200), CARD, copy.notes.fuel, 'transport');
    if (weekday === 1 && rand() < 0.5) spend(date, 300, CASH, copy.notes.metro, 'transport');
    if (rand() < 0.04) spend(date, between(140, 680), CASH, copy.notes.pharmacy, 'health');
    if (offset % 19 === 7)
      spend(date, between(900, 3200), CARD, pick(copy.notes.shopping), 'shopping');
    if (weekday === 5 && rand() < 0.4)
      spend(date, between(350, 900), CARD, pick(copy.notes.fun), 'fun');
    if (date === addDaysIso(today, -16)) spend(date, 1250, CARD, copy.notes.gift, 'gifts');
    if (date === addDaysIso(today, -9)) spend(date, 385, CASH, copy.notes.book, 'education');
  }
  add(addDaysIso(today, -38), 'income', money(8500), BANK, copy.notes.freelance, 'side-income');
  add(addDaysIso(today, -151), 'income', money(6000), BANK, copy.notes.freelance, 'side-income');
  add(addDaysIso(today, -262), 'income', money(5000), BANK, copy.notes.freelance, 'side-income');

  // A loan paid down on the 12th: 24 instalments, half of them behind. The rest stay planned.
  const loanFirst = addDaysIso(start, 11);
  for (let i = 0; i < 24; i += 1) {
    const date = shiftMonths(loanFirst, i);
    add(date, 'transfer', money(3000), BANK, copy.notes.loan, undefined, LOAN, {
      id: 'demo-loan',
      index: i + 1,
      count: 24,
      mode: 'repeat',
    });
  }
  // Bought in instalments on the card: a phone (six) and a hotel (three).
  const phoneFirst = addDaysIso(addMonthsIso(monthStart(today), -3), 13);
  for (let i = 0; i < 6; i += 1) {
    add(
      shiftMonths(phoneFirst, i),
      'expense',
      money(4000),
      CARD,
      copy.notes.phoneBuy,
      'shopping',
      undefined,
      {
        id: 'demo-phone',
        index: i + 1,
        count: 6,
        mode: 'split',
      },
    );
  }
  const holidayFirst = addDaysIso(addMonthsIso(monthStart(today), -5), 16);
  for (let i = 0; i < 3; i += 1) {
    add(
      shiftMonths(holidayFirst, i),
      'expense',
      money(6000),
      CARD,
      copy.notes.holiday,
      'fun',
      undefined,
      {
        id: 'demo-holiday',
        index: i + 1,
        count: 3,
        mode: 'split',
      },
    );
  }
  // Money lent to a friend, partly paid back; and a first transfer toward a new laptop.
  add(addDaysIso(today, -20), 'transfer', money(3000), BANK, copy.notes.lend, undefined, PERSON);
  add(addDaysIso(today, -4), 'transfer', money(1000), PERSON, copy.notes.payBack, undefined, CASH);
  const before = transactions.length;
  add(
    addDaysIso(today, -13),
    'transfer',
    money(7500),
    BANK,
    copy.notes.forLaptop,
    undefined,
    SAVINGS,
  );
  if (transactions.length > before) transactions[before]!.goalId = LAPTOP;
  // The monthly savings of the last three months (and the next, planned) go toward the summer trip.
  const tripFrom = addMonthsIso(monthStart(today), -2);
  for (const tx of transactions) {
    if (tx.toAccountId === SAVINGS && tx.note === copy.notes.savings && tx.date >= tripFrom) {
      tx.goalId = HOLIDAY;
    }
  }
  add(addDaysIso(today, 5), 'income', money(4000), BANK, copy.notes.freelance, 'side-income');
  add(addDaysIso(today, 12), 'expense', money(7800), BANK, copy.notes.insurance, 'transport');

  // The card is paid off in full on the 25th — everything it owes by then, plans included.
  transactions.sort((a, b) => a.date.localeCompare(b.date));
  for (const first of months) {
    const due = addDaysIso(first, 24);
    const owed = -transactions
      .filter((tx) => tx.date <= due)
      .reduce((sum, tx) => sum + flowFor(tx, CARD), 0);
    add(due, 'transfer', owed, BANK, copy.notes.card, undefined, CARD);
    transactions.sort((a, b) => a.date.localeCompare(b.date));
  }

  // The bank starts where the spendable money bottoms out at a small cushion in the weeks around
  // today — like a real account the day before payday — and never below zero on its own.
  // Planned income other than the salary does not count until it arrives (see safeToSpend).
  const cushion = money(3000);
  const counted = transactions.filter(
    (tx) => !(tx.status === 'planned' && tx.kind === 'income' && tx.categoryId !== 'cat-salary'),
  );
  const lowestSpendable =
    lowestRunning(counted, SPENDABLE, start, addDaysIso(today, -35), horizon) + cashOpening;
  const lowestBank = lowestRunning(transactions, new Set([BANK]), start, start, horizon);
  const loanPaid = transactions
    .filter((tx) => tx.toAccountId === LOAN)
    .reduce((sum, tx) => sum + tx.amount, 0);
  const bankOpening = Math.max(cushion - lowestSpendable, money(500) - lowestBank);

  const openings: Record<Id, Minor> = {
    [CASH]: cashOpening,
    [BANK]: bankOpening,
    [CARD]: 0,
    [SAVINGS]: money(25000),
    [LOAN]: -loanPaid,
    [PERSON]: 0,
  };
  const kinds = {
    [CASH]: 'cash',
    [BANK]: 'bank',
    [CARD]: 'card',
    [SAVINGS]: 'savings',
    [LOAN]: 'loan',
    [PERSON]: 'person',
  } as const;
  const accounts: Account[] = [CASH, BANK, CARD, SAVINGS, LOAN, PERSON].map((id, i) => ({
    id,
    name: copy.accounts[i] ?? id,
    kind: kinds[id as keyof typeof kinds],
    openingBalance: openings[id] ?? 0,
    order: i,
    archived: false,
    createdAt: stamp,
    updatedAt: stamp,
  }));

  return {
    app: 'finans-defterim',
    version: 1,
    exportedAt: stamp,
    meta: {
      currency: copy.currency,
      createdAt: stamp,
      seededOn: today,
      // A budget built the way a new user would build one, with dining set a little too tight.
      budgets: suggestBudgets(transactions, today).map((b) =>
        b.categoryId === 'cat-dining' ? { ...b, amount: roundUp(b.amount * 0.7) } : b,
      ),
      goals: [
        {
          id: HOLIDAY,
          name: copy.goals.holiday,
          target: money(90000),
          due: monthEnd(addMonthsIso(monthStart(today), 7)),
          createdAt: stamp,
        },
        {
          id: LAPTOP,
          name: copy.goals.laptop,
          target: money(45000),
          due: monthEnd(addMonthsIso(monthStart(today), 4)),
          createdAt: stamp,
        },
      ],
    },
    accounts,
    categories: seedCategories(),
    transactions,
  };
}
