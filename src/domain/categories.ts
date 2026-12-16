import type { Category, CategoryKind } from './types';

export interface DefaultCategory {
  key: string;
  kind: CategoryKind;
  icon: string;
  /** Words that point to this category in a one-line entry. Short words (≤3) must match exactly. */
  keywords: { tr: readonly string[]; en: readonly string[] };
}

export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  {
    key: 'groceries',
    kind: 'expense',
    icon: 'shopping-basket',
    keywords: {
      tr: [
        'market',
        'bakkal',
        'manav',
        'kasap',
        'pazar',
        'migros',
        'a101',
        'bim',
        'şok',
        'carrefour',
        'ekmek',
        'getir',
        'sigara',
      ],
      en: ['grocery', 'groceries', 'supermarket', 'market', 'bread'],
    },
  },
  {
    key: 'dining',
    kind: 'expense',
    icon: 'utensils',
    keywords: {
      tr: [
        'yemek',
        'restoran',
        'lokanta',
        'kahve',
        'kafe',
        'cafe',
        'çay',
        'döner',
        'pide',
        'pizza',
        'burger',
        'kahvaltı',
        'simit',
      ],
      en: [
        'restaurant',
        'lunch',
        'dinner',
        'coffee',
        'cafe',
        'breakfast',
        'takeout',
        'pizza',
        'burger',
      ],
    },
  },
  {
    key: 'transport',
    kind: 'expense',
    icon: 'bus',
    keywords: {
      tr: [
        'benzin',
        'akaryakıt',
        'mazot',
        'motorin',
        'otobüs',
        'metro',
        'taksi',
        'dolmuş',
        'ulaşım',
        'otopark',
        'köprü',
        'otoyol',
        'istanbulkart',
        'akbil',
        'kasko',
        'lastik',
        'araç',
        'bilet',
      ],
      en: [
        'fuel',
        'gas',
        'petrol',
        'bus',
        'metro',
        'subway',
        'taxi',
        'uber',
        'parking',
        'train',
        'ticket',
        'transport',
      ],
    },
  },
  {
    key: 'housing',
    kind: 'expense',
    icon: 'house',
    keywords: { tr: ['kira', 'aidat', 'ev'], en: ['rent', 'mortgage'] },
  },
  {
    key: 'bills',
    kind: 'expense',
    icon: 'receipt',
    keywords: {
      tr: [
        'fatura',
        'elektrik',
        'su',
        'doğalgaz',
        'internet',
        'telefon',
        'turkcell',
        'vodafone',
        'türk telekom',
        'sigorta',
      ],
      en: ['bill', 'bills', 'electricity', 'water', 'internet', 'phone', 'utilities'],
    },
  },
  {
    key: 'subscriptions',
    kind: 'expense',
    icon: 'repeat',
    keywords: {
      tr: [
        'abonelik',
        'netflix',
        'spotify',
        'youtube',
        'disney',
        'icloud',
        'exxen',
        'claude',
        'chatgpt',
        'amazon prime',
      ],
      en: ['subscription', 'netflix', 'spotify', 'youtube', 'disney', 'icloud', 'amazon prime'],
    },
  },
  {
    key: 'health',
    kind: 'expense',
    icon: 'heart-pulse',
    keywords: {
      tr: ['eczane', 'ilaç', 'doktor', 'hastane', 'muayene', 'diş'],
      en: ['pharmacy', 'medicine', 'doctor', 'hospital', 'dentist'],
    },
  },
  {
    key: 'shopping',
    kind: 'expense',
    icon: 'shopping-bag',
    keywords: {
      tr: [
        'giyim',
        'kıyafet',
        'ayakkabı',
        'spor ayakkabı',
        'alışveriş',
        'trendyol',
        'hepsiburada',
        'amazon',
      ],
      en: ['clothes', 'clothing', 'shoes', 'shopping', 'amazon'],
    },
  },
  {
    key: 'education',
    kind: 'expense',
    icon: 'graduation-cap',
    keywords: {
      tr: ['kurs', 'okul', 'kitap', 'eğitim', 'kırtasiye'],
      en: ['course', 'school', 'book', 'books', 'tuition', 'education'],
    },
  },
  {
    key: 'fun',
    kind: 'expense',
    icon: 'ticket',
    keywords: {
      tr: ['sinema', 'konser', 'tiyatro', 'oyun', 'eğlence', 'tatil', 'spor'],
      en: ['cinema', 'movie', 'concert', 'theatre', 'game', 'games', 'holiday', 'vacation'],
    },
  },
  {
    key: 'gifts',
    kind: 'expense',
    icon: 'gift',
    keywords: { tr: ['hediye', 'bağış'], en: ['gift', 'present', 'donation'] },
  },
  { key: 'other-expense', kind: 'expense', icon: 'circle-dashed', keywords: { tr: [], en: [] } },
  {
    key: 'salary',
    kind: 'income',
    icon: 'briefcase',
    keywords: { tr: ['maaş', 'maas'], en: ['salary', 'paycheck', 'payroll', 'wage'] },
  },
  {
    key: 'advance',
    kind: 'income',
    icon: 'banknote',
    keywords: { tr: ['avans'], en: ['advance'] },
  },
  {
    key: 'overtime',
    kind: 'income',
    icon: 'clock',
    keywords: { tr: ['mesai'], en: ['overtime'] },
  },
  {
    key: 'bonus',
    kind: 'income',
    icon: 'award',
    keywords: { tr: ['prim', 'ikramiye'], en: ['bonus'] },
  },
  {
    key: 'side-income',
    kind: 'income',
    icon: 'sparkles',
    keywords: {
      tr: ['ek iş', 'freelance', 'kira geliri'],
      en: ['freelance', 'side gig', 'side job'],
    },
  },
  {
    key: 'sale',
    kind: 'income',
    icon: 'tag',
    keywords: { tr: ['satış', 'sattım'], en: ['sale', 'sold'] },
  },
  {
    key: 'refund',
    kind: 'income',
    icon: 'undo',
    keywords: { tr: ['iade'], en: ['refund', 'cashback'] },
  },
  {
    // The same words as the expense: a "+" before the amount says it came in.
    key: 'gift-income',
    kind: 'income',
    icon: 'gift',
    keywords: { tr: ['hediye'], en: ['gift', 'present'] },
  },
  {
    key: 'other-income',
    kind: 'income',
    icon: 'circle-plus',
    keywords: { tr: ['gelir', 'getiri'], en: ['income'] },
  },
];

export const defaultCategoryByKey = new Map(DEFAULT_CATEGORIES.map((c) => [c.key, c]));

/** The built-in set as storable categories. Ids are stable so demo and imports line up. */
export function seedCategories(): Category[] {
  return DEFAULT_CATEGORIES.map((c, index) => ({
    id: `cat-${c.key}`,
    kind: c.kind,
    key: c.key,
    icon: c.icon,
    order: index,
    archived: false,
  }));
}

/** The icon of a category the person added. */
export const OWN_CATEGORY_ICON = 'star';

/**
 * The stored categories with the built-in ones that came later, so a ledger started with an older
 * version offers them too. In the app's own order; the person's own ones before "other".
 */
export function withBuiltIns(stored: readonly Category[]): Category[] {
  const known = new Map(stored.map((c) => [c.key ?? c.id, c]));
  const builtIn = seedCategories().map((c) => ({
    ...(known.get(c.key ?? c.id) ?? c),
    order: c.order,
  }));
  const own = stored.filter((c) => !c.key || !defaultCategoryByKey.has(c.key));
  const isOther = (c: Category) => c.key === 'other-expense' || c.key === 'other-income';
  return [...builtIn.filter((c) => !isOther(c)), ...own, ...builtIn.filter(isOther)];
}

export const FALLBACK_CATEGORY_ID: Record<CategoryKind, string> = {
  expense: 'cat-other-expense',
  income: 'cat-other-income',
};
