import { defaultCategoryByKey } from './categories';
import {
  addDaysIso,
  addMonthsIso,
  daysBetween,
  fromIso,
  isValidIso,
  monthEnd,
  toIso,
} from './dates';
import { parseAmount } from './money';
import type {
  Account,
  AccountKind,
  Category,
  Id,
  IsoDate,
  Minor,
  TransactionStatus,
} from './types';

/**
 * One-line entry: "market 350", "dün kahve 85,50", "yarın kira 14.000", "+42000 maaş",
 * "netflix 229,99 kartla", "coffee 4.50 yesterday". Turkish and English both work.
 */
export interface QuickEntryContext {
  today: IsoDate;
  categories: readonly Category[];
  accounts: readonly Account[];
  /** Display name of a category in the current language; a note equal to it is dropped. */
  categoryLabel?: (category: Category) => string;
}

export interface QuickEntry {
  amount: Minor | null;
  kind: 'income' | 'expense';
  categoryId?: Id;
  accountId?: Id;
  date: IsoDate;
  status: TransactionStatus;
  note: string;
  /** The text itself names a day; otherwise the date is just today. */
  dateGiven?: true;
}

/** Lowercase, Turkish-aware, without diacritics: "Akaryakıt" → "akaryakit", "INCOME" → "income". */
export function normalize(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/[âà]/g, 'a')
    .replace(/[îì]/g, 'i')
    .replace(/[ûù]/g, 'u')
    .replace(/[’']/g, '');
}

const matchesWord = (token: string, keyword: string) =>
  keyword.length <= 3 ? token === keyword : token.startsWith(keyword);

const RELATIVE_DAYS: Record<string, number> = {
  bugun: 0,
  today: 0,
  dun: -1,
  yesterday: -1,
  yarin: 1,
  tomorrow: 1,
};
const TWO_WORD_DAYS: Record<string, number> = {
  'evvelsi gun': -2,
  'onceki gun': -2,
  'obur gun': 2,
  'ertesi gun': 2,
};
/** Longest names first so "cumartesi" is not read as "cuma". Plain "pazar" means the bazaar. */
const WEEKDAYS: ReadonlyArray<readonly [string, number]> = [
  ['pazartesi', 1],
  ['cumartesi', 6],
  ['carsamba', 3],
  ['persembe', 4],
  ['cuma', 5],
  ['sali', 2],
  ['monday', 1],
  ['tuesday', 2],
  ['wednesday', 3],
  ['thursday', 4],
  ['friday', 5],
  ['saturday', 6],
  ['sunday', 0],
  ['tues', 2],
  ['thurs', 4],
  ['mon', 1],
  ['tue', 2],
  ['wed', 3],
  ['thu', 4],
  ['fri', 5],
  ['sat', 6],
  ['sun', 0],
];
/** The weekday named at this word and how many words name it ("pazar günü" is two). */
function weekdayAt(norm: readonly string[], i: number): { day: number; words: number } | undefined {
  const token = norm[i] ?? '';
  if (token === 'pazar' && norm[i + 1]?.startsWith('gun')) return { day: 0, words: 2 };
  const found = WEEKDAYS.find(([name]) =>
    name.length <= 4 && !['cuma', 'sali'].includes(name) ? token === name : token.startsWith(name),
  );
  return found && { day: found[1], words: 1 };
}
const NEXT_WORDS = new Set(['gelecek', 'onumuzdeki', 'next']);
const LAST_WORDS = new Set(['gecen', 'last']);
const MONTHS: ReadonlyArray<readonly [string, number]> = [
  ['ocak', 1],
  ['subat', 2],
  ['mart', 3],
  ['nisan', 4],
  ['mayis', 5],
  ['haziran', 6],
  ['temmuz', 7],
  ['agustos', 8],
  ['eylul', 9],
  ['ekim', 10],
  ['kasim', 11],
  ['aralik', 12],
  ['january', 1],
  ['february', 2],
  ['march', 3],
  ['april', 4],
  ['may', 5],
  ['june', 6],
  ['july', 7],
  ['august', 8],
  ['september', 9],
  ['october', 10],
  ['november', 11],
  ['december', 12],
];
const MULTIPLIER_WORDS = new Set(['bin', 'k', 'milyon', 'million']);
const CURRENCY_WORDS = new Set([
  'tl',
  'try',
  'lira',
  '₺',
  'usd',
  'dolar',
  'dollar',
  'dollars',
  '$',
  'eur',
  'euro',
  '€',
  'gbp',
  '£',
]);
const ACCOUNT_WORDS: ReadonlyArray<readonly [string, AccountKind]> = [
  ['kart', 'card'],
  ['kk', 'card'],
  ['kredi', 'card'],
  ['card', 'card'],
  ['credit', 'card'],
  ['nakit', 'cash'],
  ['cash', 'cash'],
  ['elden', 'cash'],
  ['banka', 'bank'],
  ['havale', 'bank'],
  ['eft', 'bank'],
  ['bank', 'bank'],
  ['debit', 'bank'],
  ['birikim', 'savings'],
  ['savings', 'savings'],
];
const INCOME_WORDS = ['kazandim', 'yatti', 'tahsil', 'earned', 'received'];
const PLANNED_WORDS = ['planla', 'planli', 'odenecek', 'odeyecegim', 'planned', 'due'];
const FILLER_WORDS = new Set(['ile', 'with', 'by']);

function monthOf(token: string): number | undefined {
  if (token.length < 3) return undefined;
  for (const [name, month] of MONTHS) {
    if (token.startsWith(name.slice(0, 3)) && (name.startsWith(token) || token.startsWith(name)))
      return month;
  }
  return undefined;
}

/**
 * Day and month without a year. A ledger is mostly written after the fact, so it is the latest
 * past occurrence — unless the next one is under two months away ("5 ocak kira" in December).
 */
function nearestDate(
  today: IsoDate,
  day: number,
  month: number,
  year?: number,
): IsoDate | undefined {
  const thisYear = Number(today.slice(0, 4));
  const build = (y: number) => {
    const iso = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return isValidIso(iso) ? iso : undefined;
  };
  if (year !== undefined) return build(year);
  const candidate = build(thisYear);
  if (!candidate) return undefined;
  const offset = daysBetween(today, candidate);
  if (offset > 62) return build(thisYear - 1);
  if (offset < 0) {
    const next = build(thisYear + 1);
    if (next && daysBetween(today, next) <= 62) return next;
  }
  return candidate;
}

/** "ayın 15'i", "15'inde", "6'sında" — after `normalize`, so without the apostrophe. */
const DAY_OF_MONTH = /^(\d{1,2})(?:s?[iu](?:nd[ae])?)$/;

/**
 * A day of the month on its own: this month, or the next once it is three weeks behind. "ayın 31'i"
 * in a shorter month is its last day.
 */
function dayOfMonth(today: IsoDate, day: number): IsoDate | undefined {
  if (day < 1 || day > 31) return undefined;
  const build = (month: IsoDate) => {
    const iso = `${month.slice(0, 8)}${String(day).padStart(2, '0')}`;
    return isValidIso(iso) ? iso : monthEnd(month);
  };
  const here = build(today);
  return daysBetween(today, here) < -20 ? build(addMonthsIso(today, 1)) : here;
}

function weekdayDate(
  today: IsoDate,
  weekday: number,
  mode: 'recent' | 'next' | 'last' | 'nextWeek',
): IsoDate {
  const current = fromIso(today).getDay();
  // "haftaya cuma": that day in the week after this one; weeks start on Monday.
  if (mode === 'nextWeek') return addDaysIso(today, 7 - ((current + 6) % 7) + ((weekday + 6) % 7));
  if (mode === 'next') return addDaysIso(today, (weekday - current + 7) % 7 || 7);
  const back = (current - weekday + 7) % 7;
  return addDaysIso(today, mode === 'last' ? -(back || 7) : -back);
}

export function parseQuickEntry(text: string, ctx: QuickEntryContext): QuickEntry {
  const raw = text.trim().split(/\s+/).filter(Boolean);
  const norm = raw.map(normalize);
  const used = new Set<number>();
  const take = (...indexes: number[]) => indexes.forEach((i) => used.add(i));

  // ── date ──────────────────────────────────────────────
  let date: IsoDate | undefined;
  for (let i = 0; i < norm.length && !date; i += 1) {
    const token = norm[i] ?? '';
    const pair = `${token} ${norm[i + 1] ?? ''}`;
    if (pair in TWO_WORD_DAYS) {
      date = addDaysIso(ctx.today, TWO_WORD_DAYS[pair] ?? 0);
      take(i, i + 1);
    } else if (token in RELATIVE_DAYS) {
      date = addDaysIso(ctx.today, RELATIVE_DAYS[token] ?? 0);
      take(i);
    } else {
      const weekday = weekdayAt(norm, i);
      if (weekday) {
        const prev = norm[i - 1] ?? '';
        const mode =
          prev === 'haftaya'
            ? 'nextWeek'
            : NEXT_WORDS.has(prev)
              ? 'next'
              : LAST_WORDS.has(prev)
                ? 'last'
                : 'recent';
        date = weekdayDate(ctx.today, weekday.day, mode);
        take(i, i + weekday.words - 1);
        if (mode !== 'recent') take(i - 1);
        continue;
      }
      const next = norm[i + 1] ?? '';
      // "haftaya kira": a week from now, unless a weekday follows and says it better.
      if (token === 'haftaya' && !weekdayAt(norm, i + 1)) {
        date = addDaysIso(ctx.today, 7);
        take(i);
        continue;
      }
      if (token === 'ay' && next.startsWith('sonu')) {
        date = monthEnd(ctx.today);
        take(i, i + 1);
        continue;
      }
      // "2 gün önce", "3 gün sonra"
      const away = norm[i + 2] ?? '';
      if (/^\d{1,3}$/.test(token) && next === 'gun' && /^(once|sonra)/.test(away)) {
        date = addDaysIso(ctx.today, away.startsWith('once') ? -Number(token) : Number(token));
        take(i, i + 1, i + 2);
        continue;
      }
      const ofMonth = DAY_OF_MONTH.exec(token);
      const afterAyin = norm[i - 1] === 'ayin' && /^\d{1,2}$/.test(token);
      if (ofMonth || afterAyin) {
        date = dayOfMonth(ctx.today, Number(ofMonth?.[1] ?? token));
        if (date) take(...(norm[i - 1] === 'ayin' ? [i - 1, i] : [i]));
        continue;
      }
      // "12/12" cannot be an amount; "15.12" can, and is settled below.
      const slashed = /^(\d{1,2})\/(\d{1,2})$/.exec(token);
      if (slashed) {
        date = nearestDate(ctx.today, Number(slashed[1]), Number(slashed[2]));
        if (date) take(i);
        continue;
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(token) && isValidIso(token)) {
        date = token;
        take(i);
        continue;
      }
      const full = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(token);
      if (full) {
        date = nearestDate(ctx.today, Number(full[1]), Number(full[2]), Number(full[3]));
        if (date) take(i);
        continue;
      }
      if (/^\d{1,2}$/.test(token)) {
        const after = monthOf(norm[i + 1] ?? '');
        const before = monthOf(norm[i - 1] ?? '');
        const month = after ?? before;
        if (month !== undefined) {
          const yearIndex = after !== undefined ? i + 2 : i + 1;
          const yearToken = norm[yearIndex] ?? '';
          const year = /^20\d{2}$/.test(yearToken) ? Number(yearToken) : undefined;
          date = nearestDate(ctx.today, Number(token), month, year);
          if (date) {
            take(i, after !== undefined ? i + 1 : i - 1);
            if (year !== undefined) take(yearIndex);
          }
        }
      }
    }
  }

  // ── amount ────────────────────────────────────────────
  interface Candidate {
    value: Minor;
    indexes: number[];
    marked: boolean;
    sign: 0 | 1 | -1;
  }
  const candidates: Candidate[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    if (used.has(i)) continue;
    const token = raw[i] ?? '';
    if (/^\d{1,2}[./]\d{1,2}$/.test(token)) {
      // "15.12" is a date only when another number is the amount.
      const asAmount = parseAmount(token);
      if (asAmount !== null)
        candidates.push({ value: asAmount, indexes: [i], marked: false, sign: 0 });
      continue;
    }
    const indexes = [i];
    let text = token;
    let marked = /[₺$€£]|tl$/i.test(token) || /^[+\-−]/.test(token);
    const next = norm[i + 1] ?? '';
    if (MULTIPLIER_WORDS.has(next) && /\d$/.test(token)) {
      text += next;
      indexes.push(i + 1);
      marked = true;
    }
    const value = parseAmount(text);
    if (value === null || value === 0) continue;
    const following = norm[indexes.at(-1)! + 1] ?? '';
    if (CURRENCY_WORDS.has(following)) {
      indexes.push(indexes.at(-1)! + 1);
      marked = true;
    }
    const sign = token.startsWith('+') ? 1 : /^[-−]/.test(token) ? -1 : 0;
    candidates.push({ value: Math.abs(value), indexes, marked, sign });
  }
  const dateLike = candidates.filter((c) =>
    /^\d{1,2}[./]\d{1,2}$/.test(raw[c.indexes[0] ?? -1] ?? ''),
  );
  if (!date && dateLike.length > 0 && candidates.length > 1) {
    for (const c of dateLike) {
      const [d, m] = (raw[c.indexes[0] ?? -1] ?? '').split(/[./]/).map(Number);
      const asDate = d !== undefined && m !== undefined ? nearestDate(ctx.today, d, m) : undefined;
      if (asDate) {
        date = asDate;
        take(...c.indexes);
        candidates.splice(candidates.indexOf(c), 1);
        break;
      }
    }
  }
  const chosen =
    candidates.find((c) => c.marked) ?? [...candidates].sort((a, b) => b.value - a.value)[0];
  if (chosen) take(...chosen.indexes);

  // ── account ───────────────────────────────────────────
  const activeAccounts = ctx.accounts.filter((a) => !a.archived).sort((a, b) => a.order - b.order);
  let accountId: Id | undefined;
  for (let i = 0; i < norm.length && !accountId; i += 1) {
    if (used.has(i)) continue;
    const token = norm[i] ?? '';
    const byName = activeAccounts.find((a) => {
      const first = normalize(a.name).split(/\s+/)[0] ?? '';
      return first.length >= 3 && token.startsWith(first);
    });
    const word = ACCOUNT_WORDS.find(([w]) => matchesWord(token, w));
    const account = byName ?? (word && activeAccounts.find((a) => a.kind === word[1]));
    if (!account) continue;
    accountId = account.id;
    take(i);
    // "kredi kartı", "Ziraat bankası": the rest of the name belongs to the account, not to the note.
    const rest = normalize(account.name).split(/\s+/).slice(1);
    for (let j = i + 1; j < norm.length && !used.has(j); j += 1) {
      const next = norm[j] ?? '';
      const same =
        rest.some((w) => w.length >= 3 && next.startsWith(w)) ||
        ACCOUNT_WORDS.some(([w, kind]) => kind === account.kind && matchesWord(next, w));
      if (!same) break;
      take(j);
    }
  }

  // ── category ──────────────────────────────────────────
  const remainingText = ` ${norm.filter((_, i) => !used.has(i)).join(' ')} `;
  // "+hediye 500" is a gift that came in, "hediye 500" one that was bought.
  const signed = chosen?.sign ? (chosen.sign === 1 ? 'income' : 'expense') : undefined;
  const activeCategories = ctx.categories.filter(
    (c) => !c.archived && (!signed || c.kind === signed),
  );
  const keywordsOf = (c: Category): string[] => {
    const builtIn = c.key ? defaultCategoryByKey.get(c.key) : undefined;
    const words = builtIn ? [...builtIn.keywords.tr, ...builtIn.keywords.en] : [];
    if (c.name) words.unshift(c.name);
    return words.map(normalize);
  };
  let category: Category | undefined;
  // Several-word keywords first ("kira geliri" is income, "kira" alone is rent).
  category = activeCategories.find((c) =>
    keywordsOf(c).some((k) => k.includes(' ') && remainingText.includes(` ${k}`)),
  );
  if (!category) {
    for (let i = 0; i < norm.length && !category; i += 1) {
      if (used.has(i)) continue;
      // The longest keyword says most: "getiri" is income, "getir" the grocery app.
      let longest = 0;
      for (const c of activeCategories) {
        for (const k of keywordsOf(c)) {
          if (k.length <= longest || k.includes(' ') || !matchesWord(norm[i] ?? '', k)) continue;
          category = c;
          longest = k.length;
        }
      }
    }
  }

  // ── kind and status ───────────────────────────────────
  const words = norm.filter((_, i) => !used.has(i));
  let kind: 'income' | 'expense' = 'expense';
  if (
    chosen?.sign === 1 ||
    category?.kind === 'income' ||
    words.some((w) => INCOME_WORDS.some((k) => w.startsWith(k)))
  ) {
    kind = 'income';
  }
  if (chosen?.sign === -1) kind = 'expense';
  if (category && category.kind !== kind) category = undefined;

  const finalDate = date ?? ctx.today;
  const plannedWord = words.findIndex((w) => PLANNED_WORDS.some((k) => w.startsWith(k)));
  if (plannedWord >= 0) take(norm.indexOf(words[plannedWord] ?? ''));
  const status: TransactionStatus = finalDate > ctx.today || plannedWord >= 0 ? 'planned' : 'done';

  // ── note: whatever is left, as typed ──────────────────
  let note = raw
    .filter(
      (_, i) =>
        !used.has(i) && !FILLER_WORDS.has(norm[i] ?? '') && !CURRENCY_WORDS.has(norm[i] ?? ''),
    )
    .join(' ')
    .trim();
  if (
    note &&
    category &&
    ctx.categoryLabel &&
    normalize(note) === normalize(ctx.categoryLabel(category))
  ) {
    note = '';
  }
  if (note) note = note.charAt(0).toLocaleUpperCase('tr-TR') + note.slice(1);

  return {
    amount: chosen ? chosen.value : null,
    kind,
    categoryId: category?.id,
    accountId,
    date: finalDate,
    status,
    note,
    dateGiven: date ? true : undefined,
  };
}

/** For tests and previews: the same date in a readable form. */
export const describeDate = (iso: IsoDate): string => toIso(fromIso(iso));
