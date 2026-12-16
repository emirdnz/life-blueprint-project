import { describe, expect, it } from 'vitest';
import { account, categories } from './fixtures';
import { parseQuickEntry } from './quickEntry';

const accounts = [
  account({ id: 'cash', name: 'Nakit', kind: 'cash', order: 0 }),
  account({ id: 'bank', name: 'Ziraat', kind: 'bank', order: 1 }),
  account({ id: 'card', name: 'Kredi kartı', kind: 'card', order: 2 }),
];
const labels: Record<string, string> = { groceries: 'Market', salary: 'Maaş', dining: 'Yeme içme' };
// 5 Dec 2026 is a Saturday.
const ctx = {
  today: '2026-12-05',
  categories,
  accounts,
  categoryLabel: (c: { key?: string }) => labels[c.key ?? ''] ?? '',
};
const parse = (text: string) => parseQuickEntry(text, ctx);

describe('parseQuickEntry', () => {
  it('reads the simplest entry', () => {
    expect(parse('market 350')).toEqual({
      amount: 35000,
      kind: 'expense',
      categoryId: 'cat-groceries',
      accountId: undefined,
      date: '2026-12-05',
      status: 'done',
      note: '',
    });
  });

  it('keeps a meaningful note and finds the account', () => {
    const r = parse('Netflix 229,99 kartla');
    expect(r).toMatchObject({
      amount: 22999,
      categoryId: 'cat-subscriptions',
      accountId: 'card',
      note: 'Netflix',
    });
  });

  it('knows "kk", and keeps the words of an account name out of the note', () => {
    expect(parse('kk market 350')).toMatchObject({
      accountId: 'card',
      categoryId: 'cat-groceries',
      amount: 35000,
      note: '',
    });
    expect(parse('market 350 kredi kartı')).toMatchObject({ accountId: 'card', note: '' });
    expect(parse('migros 350 kredi kartıyla dün')).toMatchObject({
      accountId: 'card',
      note: 'Migros',
      date: '2026-12-04',
      dateGiven: true,
    });
    expect(parse('havale kira 14.000')).toMatchObject({ accountId: 'bank', amount: 1400000 });
    expect(parse('market 350').dateGiven).toBeUndefined();
  });

  it('understands the everyday ways of naming a day', () => {
    // 5 Dec 2026 is a Saturday.
    const dated: Array<[string, string]> = [
      ['elektrik 850 ayın 15i', '2026-12-15'],
      ["ayın 15'inde kira 14000", '2026-12-15'],
      ["6'sında kira 14000", '2026-12-06'],
      ['ayın 20 kira 14000', '2026-12-20'],
      ['haftaya kira 14000', '2026-12-12'],
      ['haftaya cuma kira 14000', '2026-12-11'],
      ['haftaya pazar günü kira 14000', '2026-12-13'],
      ['geçen pazar günü kira 14000', '2026-11-29'],
      ['haftaya sunum 500', '2026-12-12'],
      ['haftaya satranç 200', '2026-12-12'],
      ['ay sonu kira 14000', '2026-12-31'],
      ['2 gün önce market 200', '2026-12-03'],
      ['3 gün sonra fatura 500', '2026-12-08'],
      ['12/12 sigorta 7800', '2026-12-12'],
    ];
    for (const [text, date] of dated) expect(parse(text), text).toMatchObject({ date });
    expect(parse('ayın 15inde kira 14000')).toMatchObject({ amount: 1400000, note: 'Kira' });
    expect(parse('2 gün önce market 200')).toMatchObject({ amount: 20000, note: '' });
    expect(parseQuickEntry("kira ayın 31'i 5000", { ...ctx, today: '2026-11-10' })).toMatchObject({
      date: '2026-11-30',
      status: 'planned',
    });
    // Late in the month "ayın 5'i" means the one ahead; a day that does not exist is not a date.
    const late = { ...ctx, today: '2026-12-28' };
    expect(parseQuickEntry("kira 900 ayın 5'i", late)).toMatchObject({ date: '2027-01-05' });
    for (const text of ["ayın 45'i market 20", '45 aralık market 20', '31/02 market 20'])
      expect(parse(text).dateGiven, text).toBeUndefined();
  });

  it('understands relative days and plans the future', () => {
    expect(parse('dün kahve 85,50')).toMatchObject({
      date: '2026-12-04',
      categoryId: 'cat-dining',
      status: 'done',
    });
    expect(parse('yarın kira 14.000')).toMatchObject({
      amount: 1400000,
      date: '2026-12-06',
      categoryId: 'cat-housing',
      status: 'planned',
    });
  });

  it('lets the longer keyword decide', () => {
    expect(parse('getir 500')).toMatchObject({ kind: 'expense', categoryId: 'cat-groceries' });
    expect(parse('getiri 500')).toMatchObject({ kind: 'income' });
  });

  it('reads income from the category or a plus sign', () => {
    expect(parse('maaş 42000')).toMatchObject({
      kind: 'income',
      categoryId: 'cat-salary',
      amount: 4200000,
    });
    expect(parse('+1500 harçlık')).toMatchObject({ kind: 'income', amount: 150000 });
  });

  it('reads day-month dates in both languages', () => {
    expect(parse('15 aralık elektrik 1.280')).toMatchObject({
      date: '2026-12-15',
      categoryId: 'cat-bills',
      amount: 128000,
      status: 'planned',
    });
    expect(parse('dec 1 rent 900')).toMatchObject({
      date: '2026-12-01',
      categoryId: 'cat-housing',
      amount: 90000,
    });
    expect(parse('28 ara 300')).toMatchObject({ date: '2026-12-28' });
  });

  it('treats "15.12" as a date only when another number is the amount', () => {
    expect(parse('kahve 15.12')).toMatchObject({ amount: 1512, date: '2026-12-05' });
    expect(parse('15.12 elektrik 640')).toMatchObject({ amount: 64000, date: '2026-12-15' });
  });

  it('handles weekdays, Turkish suffixes and the bazaar', () => {
    expect(parse('cuma benzin 1500')).toMatchObject({
      date: '2026-12-04',
      categoryId: 'cat-transport',
    });
    expect(parse('gelecek pazartesi fatura 400')).toMatchObject({
      date: '2026-12-07',
      status: 'planned',
    });
    expect(parse('pazar 450')).toMatchObject({ date: '2026-12-05', categoryId: 'cat-groceries' });
    expect(parse('markete 200')).toMatchObject({ categoryId: 'cat-groceries' });
  });

  it('picks the price over a count, and multipliers', () => {
    expect(parse('2 kahve 90')).toMatchObject({ amount: 9000, note: '2 kahve' });
    expect(parse('2,5 bin market')).toMatchObject({ amount: 250000 });
  });

  it('works in English', () => {
    expect(parse('coffee 4.50 yesterday')).toMatchObject({
      amount: 450,
      date: '2026-12-04',
      categoryId: 'cat-dining',
      note: 'Coffee',
    });
    expect(parse('salary 3000 to bank')).toMatchObject({ kind: 'income', accountId: 'bank' });
  });

  it('matches account names', () => {
    expect(parse('ziraat 120 eczane')).toMatchObject({
      accountId: 'bank',
      categoryId: 'cat-health',
    });
  });

  it('returns no amount when there is none', () => {
    expect(parse('market').amount).toBeNull();
  });

  it('tells the kinds of income apart', () => {
    expect(parse('avans 5000')).toMatchObject({ kind: 'income', categoryId: 'cat-advance' });
    expect(parse('mesai 1500')).toMatchObject({ kind: 'income', categoryId: 'cat-overtime' });
    expect(parse('ikramiye 10 bin')).toMatchObject({ categoryId: 'cat-bonus' });
    expect(parse('iade 350')).toMatchObject({ kind: 'income', categoryId: 'cat-refund' });
    expect(parse('ek iş 4000')).toMatchObject({ categoryId: 'cat-side-income' });
    // A present is bought, unless the amount says it came in.
    expect(parse('hediye 500')).toMatchObject({ kind: 'expense', categoryId: 'cat-gifts' });
    expect(parse('hediye +500')).toMatchObject({
      kind: 'income',
      categoryId: 'cat-gift-income',
    });
  });
});
