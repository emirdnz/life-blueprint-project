import { describe, expect, it } from 'vitest';
import { account, categories } from '@/domain/fixtures';
import { parseQuickEntry } from '@/domain/quickEntry';
import en from './content.en';
import tr from './content.tr';
import { HELP_SCREENS } from './types';

const parse = (text: string) =>
  parseQuickEntry(text, {
    today: '2026-12-16',
    categories,
    accounts: [account({ id: 'bank' }), account({ id: 'card', name: 'Kart', kind: 'card' })],
  });

describe('help', () => {
  it('says the same in both languages', () => {
    for (const screen of HELP_SCREENS)
      expect([screen, en.screens[screen].length]).toEqual([screen, tr.screens[screen].length]);
    expect(en.news.length).toBe(tr.news.length);
  });

  it('gives one-line examples that really work', () => {
    const lines = [tr, en].flatMap((content) =>
      content.screens.today.flatMap((item) => item.examples ?? []),
    );
    for (const line of lines) expect([line, parse(line).amount]).not.toEqual([line, null]);
    expect(parse('kk benzin 1.200 dün')).toMatchObject({ amount: 120_000, date: '2026-12-15' });
    for (const ahead of [
      'yarın kira 14.000',
      'haftaya fatura 800',
      'ay sonu aidat 600',
      '28 ocak maaş 48.000',
      'tomorrow rent 900',
      'next friday bill 80',
      '28 january salary 4800',
    ])
      expect([ahead, parse(ahead).status]).toEqual([ahead, 'planned']);
  });
});
