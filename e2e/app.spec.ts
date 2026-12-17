/// <reference lib="dom" />
import { expect, test, type Locator, type Page } from '@playwright/test';

/** The main screens, in the order of the navigation. */
const SCREENS = [
  '/',
  '/transactions',
  '/budget',
  '/reports',
  '/wallet',
  '/debts',
  '/salary',
  '/work',
  '/journal',
  '/settings',
];
const TOURS = ['today', 'transactions', 'budget', 'reports', 'accounts', 'settings'];

/** Opens the demo ledger in English with every tour already seen. */
async function openDemo(
  page: Page,
  prefs: {
    hideAmounts?: boolean;
    toursSeen?: string[];
    newsSeen?: string;
    calendar?: boolean;
  } = {},
) {
  await page.goto('/');
  await page.evaluate(
    (stored) => {
      localStorage.clear();
      localStorage.setItem('fd.prefs', stored);
    },
    JSON.stringify({
      locale: 'en',
      theme: 'light',
      toursSeen: TOURS,
      newsSeen: '9999',
      hideAmounts: false,
      ...prefs,
    }),
  );
  await page.reload();
  await page.getByLabel('Username').fill('demo');
  await page.getByLabel('Password').fill('demo');
  await page.getByRole('button', { name: 'Sign in' }).click();
  // The sign-in page itself shows a preview of Today: wait for the app's own navigation instead.
  await expect(page.getByRole('link', { name: 'Activity' })).toBeVisible();
}

/** Opens a screen of the signed-in app and waits until it is drawn with its own fonts. */
async function visit(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole('link', { name: 'Activity' })).toBeVisible();
  await expect(page.locator('main h1').first()).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

/** Presses Undo on one message; stacked messages slide under the pointer, so the click is sent to it. */
const undo = (page: Page, message: string | RegExp) =>
  page
    .locator('[data-sonner-toast]', { hasText: message })
    .getByRole('button', { name: 'Undo' })
    .dispatchEvent('click');

const middle = async (target: Locator) => {
  const box = await target.boundingBox();
  if (!box) throw new Error(`${target} is not on screen.`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Picks something up with the mouse and lets it go on a target, which may appear only while dragging. */
async function drag(page: Page, from: Locator, to: Locator) {
  const start = await middle(from);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 12, start.y + 12, { steps: 4 });
  await expect(to).toBeVisible();
  const end = await middle(to);
  await page.mouse.move(end.x, end.y, { steps: 12 });
  await page.mouse.up();
}

test('a wrong password keeps the ledger closed', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Username').fill('demo');
  await page.getByLabel('Password').fill('nope');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(/Wrong username or password/)).toBeVisible();
});

test('every screen fits the window: no page scroll on a desktop, no sideways scroll on a phone', async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  await openDemo(page);
  const overflow = () =>
    page.evaluate(() => ({
      tall: document.documentElement.scrollHeight - window.innerHeight,
      wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
  for (const path of SCREENS) {
    await visit(page, path);
    await expect
      .poll(async () => (await overflow()).wide, { message: `${path} scrolls sideways` })
      .toBeLessThanOrEqual(0);
    if (!isMobile) {
      await expect
        .poll(async () => (await overflow()).tall, { message: `${path} is taller than the window` })
        .toBeLessThanOrEqual(0);
    }
  }
});

test('private mode blurs every amount on every screen', async ({ page }) => {
  await openDemo(page, { hideAmounts: true });
  // The year report always has enough data for its "more categories" line; a month may not.
  for (const path of [...SCREENS, '/reports?span=year']) {
    await visit(page, path);
    const exposed = await page.evaluate(() => {
      const money = /[$₺€£]\s?\d/;
      return (
        [...document.querySelectorAll('main *')]
          .filter((el) => el.children.length === 0 && money.test(el.textContent ?? ''))
          // Tables kept for screen readers (`.sr-only`) are not on screen, so they need no blur.
          .filter((el) => !el.closest('.amount, .sr-only'))
          .map((el) => el.textContent?.trim())
      );
    });
    expect(exposed, `${path} shows amounts in private mode`).toEqual([]);
  }
});

test('an account turned into a loan owes what its plan adds up to', async ({ page }) => {
  // Bug of 9 Dec: the edit form kept the old opening balance ("0"), so the debt was saved as 0.
  await openDemo(page);
  await visit(page, '/wallet');
  const row = page.getByRole('button', { name: /^Cash|^Wallet/ }).first();
  const name = ((await row.locator('span.truncate.font-medium').textContent()) ?? '').trim();
  await row.click();
  const sheet = page.getByRole('dialog', { name: 'Edit account' });
  await sheet.getByRole('radio', { name: 'Loan / debt' }).click();
  await sheet.getByLabel('Monthly payment').fill('850');
  await sheet.getByLabel('Payments left').fill('6');
  await expect(sheet.getByText(/^Debt left .*5,100/)).toBeVisible();
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(sheet).toHaveCount(0);
  await visit(page, '/debts');
  await expect(
    page
      .getByRole('button', { name: new RegExp(`^${name}`) })
      .first()
      .getByText(/5,100/),
  ).toBeVisible();
});

test('a card debt is typed without a minus, with its thousands grouped', async ({ page }) => {
  await openDemo(page);
  await visit(page, '/debts');
  await page.getByRole('button', { name: 'Add account' }).click();
  const sheet = page.getByRole('dialog', { name: 'New account' });
  await sheet.getByLabel('Name').fill('Second card');
  const owed = sheet.getByLabel('What you owe now');
  await owed.pressSequentially('150000');
  await expect(owed).toHaveValue('150,000');
  // A digit put in the middle keeps the cursor where the next one belongs.
  await owed.press('Home');
  await owed.press('ArrowRight');
  await owed.pressSequentially('23');
  await expect(owed).toHaveValue('12,350,000');
  await owed.fill('1500');
  await expect(owed).toHaveValue('1,500');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: /^Second card.*−\$1,500$/ })).toBeVisible();
});

test('a card payment is put off with interest, then paid, and the debt is gone', async ({
  page,
}) => {
  await openDemo(page);
  await visit(page, '/debts');
  await page.getByRole('button', { name: 'Add account' }).click();
  const form = page.getByRole('dialog', { name: 'New account' });
  await form.getByLabel('Name').fill('Late card');
  await form.getByLabel('What you owe now').fill('1400');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toHaveCount(0);

  await page.getByRole('button', { name: 'Postpone: Late card' }).click();
  const sheet = page.getByRole('dialog', { name: 'Postpone the payment' });
  await sheet.getByLabel('Interest').fill('140');
  await expect(sheet.getByText(/You will pay .*1,540 on/)).toBeVisible();
  await sheet.getByRole('button', { name: 'Postpone' }).click();
  await expect(page.getByText(/postponed to/)).toBeVisible();

  await page.getByRole('button', { name: 'Pay: Late card' }).click();
  const pay = page.getByRole('dialog', { name: 'Edit entry' });
  await expect(pay.getByLabel('Amount')).toHaveValue('1,540');
  await pay.getByRole('button', { name: 'Save' }).click();
  await expect(pay).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Late card.*\$0$/ })).toBeVisible();
});

test('a card debt in instalments is paid one at a time, and each payment can be undone', async ({
  page,
}) => {
  await openDemo(page);
  await visit(page, '/debts');
  await page.getByRole('button', { name: 'Add account' }).click();
  const form = page.getByRole('dialog', { name: 'New account' });
  await form.getByLabel('Name').fill('Split card');
  await form.getByLabel('What you owe now').fill('600');
  await form.getByRole('switch').click();
  await form.getByLabel('Payments left').fill('6');
  // Without a monthly amount the debt is divided.
  await expect(form.getByText(/^6 × \$100.* = \$600/)).toBeVisible();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toHaveCount(0);
  const row = page.locator('main li').filter({ hasText: 'Split card' });
  await expect(row).toContainText('6 payments left');

  // Paying is the next instalment happening, not a second payment beside it.
  await page.getByRole('button', { name: 'Pay: Split card' }).click();
  const pay = page.getByRole('dialog', { name: 'Edit entry' });
  await expect(pay.getByLabel('Amount')).toHaveValue('100');
  await pay.getByRole('button', { name: 'Save' }).click();
  await expect(row).toContainText('5 payments left');
  await expect(row).toContainText('−$500');
  await undo(page, /^Saved: /);
  await expect(row).toContainText('6 payments left');
  await expect(row).toContainText('−$600');
});

test('a deleted journal note comes back with Undo', async ({ page }) => {
  await openDemo(page);
  await visit(page, '/journal');
  await page.getByPlaceholder('What happened today?').fill('First day at the new job');
  await page.locator('main form button[type=submit]').click();
  const note = page.locator('main li li', { hasText: 'First day at the new job' });
  await expect(note).toBeVisible();
  await note.getByRole('button', { name: 'Delete' }).click();
  await expect(note).toHaveCount(0);
  await undo(page, 'Note deleted');
  await expect(note).toBeVisible();
});

/** A day counted from today on this computer, as the app writes it. */
const dayFromToday = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-');
};

test('a diary note keeps its tags, the list filters by them and the week shows it', async ({
  page,
}) => {
  await openDemo(page);
  await visit(page, '/journal');
  await page.getByPlaceholder('What happened today?').fill('Long day at the shop');
  await page.getByRole('button', { name: 'Work', exact: true }).click();
  await page.locator('main form button[type=submit]').click();
  const note = page.locator('main li li', { hasText: 'Long day at the shop' });
  await expect(note).toContainText('Work');
  await page.getByRole('radio', { name: 'Health' }).click();
  await expect(page.getByText('No notes with this tag.')).toBeVisible();
  await page.getByRole('radio', { name: 'Work' }).click();
  await expect(note).toBeVisible();
  await page.getByRole('radio', { name: 'All' }).click();
  await expect(note).toBeVisible();
  await page.getByRole('radio', { name: 'Week' }).click();
  await expect(page.locator('main ol > li', { hasText: 'Long day at the shop' })).toBeVisible();
});

test('a goal gets steps and savings, and shows on Today; each change can be undone', async ({
  page,
  isMobile,
}) => {
  await openDemo(page);
  await visit(page, '/journal?tab=plan');
  const form = page.locator('main form').first();
  await form.getByPlaceholder(/Write a goal/).fill('Driving licence');
  await form.getByLabel('Target date').fill(dayFromToday(5));
  await form.getByLabel('Savings').selectOption({ label: 'Summer trip' });
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  const row = page.locator('main ul > li', { hasText: 'Driving licence' });
  await expect(row).toContainText('5 days left');
  await expect(row).toContainText('Savings:');

  await row.getByRole('button', { name: 'Details' }).click();
  await row.getByRole('textbox', { name: 'Add step' }).fill('Sign up for lessons');
  await row.getByRole('button', { name: 'Add step' }).click();
  await expect(row).toContainText('0/1 steps');
  await row.getByRole('button', { name: 'Sign up for lessons' }).click();
  await expect(row).toContainText('1/1 steps');
  await undo(page, 'Step done');
  await expect(row).toContainText('0/1 steps');

  await row.getByLabel('Savings').selectOption({ label: 'Not linked' });
  await expect(row).not.toContainText('Savings:');
  await undo(page, 'Savings unlinked');
  await expect(row).toContainText('Savings:');
  await expect(row).toContainText('0/1 steps');

  await visit(page, '/');
  const soon = page.getByRole('link', { name: /Goals coming up/ });
  await expect(soon).toContainText('Driving licence');
  await expect(soon).toContainText('5 days left');
  // The line for the goal still leaves Today without a page scroll on a laptop.
  const tall = () =>
    page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  if (!isMobile) await expect.poll(tall).toBeLessThanOrEqual(0);
});

test('“What is new” shows once to someone who used the app before', async ({ page }) => {
  await openDemo(page);
  await page.evaluate(() => {
    const prefs = JSON.parse(localStorage.getItem('fd.prefs') ?? '{}') as object;
    localStorage.setItem('fd.prefs', JSON.stringify({ ...prefs, newsSeen: '' }));
  });
  await page.reload();
  const news = page.getByRole('dialog', { name: 'What is new' });
  await expect(news).toContainText('Advances come off the salary');
  await news.getByRole('button', { name: 'Got it' }).click();
  await expect(news).toHaveCount(0);
  await visit(page, '/budget');
  await expect(news).toHaveCount(0);
});

test.describe('on a desktop', () => {
  test.skip(
    ({ isMobile }) => isMobile,
    'The one-line entry and mouse dragging are desktop features.',
  );

  test('a one-line entry is saved and can be undone', async ({ page }) => {
    await openDemo(page);
    await page.getByLabel('Quick entry').fill('kiwi 4.50');
    await page.getByLabel('Quick entry').press('Enter');
    await expect(page.getByText(/^Saved: kiwi/i)).toBeVisible();
    await expect(page.locator('main').getByText(/^kiwi$/i)).toBeVisible();
    await page.getByRole('button', { name: 'Undo' }).dispatchEvent('click');
    await expect(page.locator('main').getByText(/^kiwi$/i)).toHaveCount(0);
  });

  test('a planned payment can be marked done from Today', async ({ page }) => {
    await openDemo(page);
    const done = page.getByRole('button', { name: /^Done: / }).first();
    const title = ((await done.getAttribute('aria-label')) ?? '').replace(/^Done: /, '');
    await done.click();
    await expect(page.getByText(`Saved: ${title}`, { exact: false })).toBeVisible();
  });

  test('dropping one envelope on another moves money between their limits', async ({ page }) => {
    await openDemo(page);
    await visit(page, '/budget');
    // The meter sits inside the envelope's button, which hides it from the accessibility tree.
    const limitOf = async (name: string) =>
      Number(
        await page.locator(`[role=meter][aria-label="${name}"]`).getAttribute('aria-valuemax'),
      );
    const before = { from: await limitOf('Groceries'), to: await limitOf('Transport') };

    await drag(
      page,
      page.getByRole('button', { name: 'Groceries' }),
      page.getByRole('button', { name: 'Transport' }),
    );

    const dialog = page.getByRole('dialog', { name: 'Move between envelopes' });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Amount').fill('50');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('$50 moved: Groceries → Transport')).toBeVisible();
    expect(await limitOf('Groceries')).toBe(before.from - 5000);
    expect(await limitOf('Transport')).toBe(before.to + 5000);
  });

  test('dropping an envelope on a goal sends its spare money there, and undo brings it back', async ({
    page,
  }) => {
    await openDemo(page);
    await visit(page, '/budget');
    const limit = page.locator('[role=meter][aria-label="Groceries"]');
    const before = Number(await limit.getAttribute('aria-valuemax'));
    await drag(
      page,
      page.getByRole('button', { name: 'Groceries' }),
      page.locator('[data-tour=goals] li').first(),
    );
    const dialog = page.getByRole('dialog', { name: /^Send to / });
    await dialog.getByLabel('Amount').fill('20');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(/^\$20 moved: Groceries/)).toBeVisible();
    await expect(limit).toHaveAttribute('aria-valuemax', String(before - 2000));
    await page.getByRole('button', { name: 'Undo' }).dispatchEvent('click');
    await expect(limit).toHaveAttribute('aria-valuemax', String(before));
  });

  test('a goal is offered what this month can spare, whichever month is open', async ({ page }) => {
    await openDemo(page);
    await visit(page, '/budget');
    const offered = async () => {
      await drag(
        page,
        page.getByRole('button', { name: 'Groceries' }),
        page.locator('[data-tour=goals] li').first(),
      );
      const dialog = page.getByRole('dialog', { name: /^Send to / });
      const amount = await dialog.getByLabel('Amount').inputValue();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      return amount;
    };
    const now = await offered();
    await page.getByRole('button', { name: 'Next month' }).click();
    await expect(page.getByRole('button', { name: 'This month' })).toBeVisible();
    expect(await offered()).toBe(now);
  });

  test('an entry can be picked together from the parts under the one-line entry', async ({
    page,
  }) => {
    await openDemo(page);
    await page.getByLabel('Quick entry').click();
    const parts = page.getByRole('group', { name: 'Parts of the entry' });
    await parts.getByRole('button', { name: 'Where?' }).click();
    await page.locator('form').getByRole('button', { name: 'Transport' }).click();
    // Without an amount yet, the amount is asked for next.
    await page.locator('form').getByRole('textbox', { name: 'Amount' }).fill('7.25');
    await parts.getByRole('button', { name: 'Cash' }).click();
    await page.locator('form').getByRole('button', { name: 'Credit card' }).click();
    await expect(parts).toContainText('$7.25');
    await expect(parts).toContainText('Credit card');
    await page.keyboard.press('Enter');
    await expect(page.getByText(/^Saved: Transport .\$7\.25/)).toBeVisible();
  });

  test('an advance comes off the salary to come, and the tick brings in the rest', async ({
    page,
  }) => {
    // Between two paydays of the demo, so the next salary is still a plan.
    await page.clock.setFixedTime(new Date(2026, 11, 16, 12));
    await openDemo(page);
    await page.getByLabel('Quick entry').fill('advance 500');
    await page.getByLabel('Quick entry').press('Enter');
    await expect(page.getByText(/^Saved: Advance .\$500/)).toBeVisible();
    await visit(page, '/transactions');
    await page.getByRole('button', { name: 'Next month' }).click();
    const row = page
      .getByRole('region', { name: 'To come' })
      .getByRole('listitem')
      .filter({ hasText: '−$500 advance' });
    await expect(row).toHaveCount(1);
    const left = Number(
      ((await row.textContent()) ?? '').replace(/.*\+\$([\d,]+).*/, '$1').replace(/,/g, ''),
    );
    await row.getByRole('button').first().click();
    const sheet = page.getByRole('dialog', { name: 'Edit entry' });
    // The form holds the whole salary; saving it again changes nothing.
    await expect(sheet.getByLabel('Amount')).toHaveValue((left + 500).toLocaleString('en-US'));
    await sheet.getByRole('button', { name: 'Save' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(row).toContainText(`+$${left.toLocaleString('en-US')}`);
    await row.getByRole('button', { name: /^Done: / }).click();
    await expect(page.getByText(`+$${left.toLocaleString('en-US')}`).first()).toBeVisible();
    await page.getByRole('button', { name: 'Undo' }).first().click();
    await expect(row).toContainText(`+$${left.toLocaleString('en-US')}`);
  });

  test('an own category is added from the entry and removed in Settings', async ({ page }) => {
    await openDemo(page);
    await page.getByLabel('Quick entry').fill('45');
    await page.getByRole('button', { name: 'Where?' }).click();
    await page.getByRole('button', { name: 'Add category' }).click();
    await page.getByLabel('Name of the category').fill('Football');
    await page.getByLabel('Name of the category').press('Enter');
    await expect(page.getByRole('group', { name: 'Parts of the entry' })).toContainText('Football');
    await page.keyboard.press('Enter');
    await expect(page.getByText(/^Saved: Football .\$45/)).toBeVisible();
    await visit(page, '/settings');
    await page.getByRole('button', { name: 'Remove category: Football' }).click();
    await expect(page.getByText('Category removed: Football')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove category: Football' })).toHaveCount(0);
    await visit(page, '/');
    await expect(page.locator('main').getByText('Football')).toBeVisible();
  });

  test('borrowed money is kept as a debt to that person, not as income', async ({ page }) => {
    await openDemo(page);
    const income = page.locator('dt', { hasText: 'In this month' }).locator('xpath=../dd');
    const before = await income.textContent();
    await page.getByLabel('Quick entry').fill('+300');
    await page.getByRole('button', { name: 'Where?' }).click();
    await page.getByRole('button', { name: 'Borrowed' }).click();
    const sheet = page.getByRole('dialog', { name: 'New entry' });
    await expect(sheet.getByLabel('Amount')).toHaveValue('300');
    await sheet.getByLabel('From whom?').selectOption('+ New person');
    await sheet.getByRole('button', { name: 'Save' }).click();
    await expect(sheet.getByText('Write their name.')).toBeVisible();
    await sheet.getByLabel('Their name').fill('Robin');
    await sheet.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Added to Debts: Robin')).toBeVisible();
    await expect(income).toHaveText(before ?? '');
    await visit(page, '/debts');
    await expect(page.getByRole('button', { name: /^Robin.*−\$300$/ })).toBeVisible();
  });

  test('a plan is paid, moved and charged elsewhere by dropping it', async ({ page }) => {
    await openDemo(page);
    await visit(page, '/transactions');
    const toCome = page.getByRole('region', { name: 'To come' });
    const done = page.getByRole('region', { name: 'Done' });
    const first = toCome.getByRole('listitem').first().getByRole('button').first();
    const name = ((await first.getAttribute('title')) ?? '').replace(/ \(.*\)$/, '');
    await drag(page, first, done);
    await expect(page.getByText(`Saved: ${name}`, { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Undo' }).first().click();

    // What already happened goes to another account, and another entry to a later day.
    const spent = done.getByRole('listitem').filter({ hasText: 'Cash' }).first();
    const row = spent.getByRole('button').first();
    await drag(page, row, page.locator('.fixed span', { hasText: 'Credit card' }).last());
    await expect(page.getByText(/^Now under Credit card: /)).toBeVisible();
    await drag(
      page,
      done.getByRole('listitem').nth(1).getByRole('button').first(),
      page.locator('[data-tour=days] button').nth(27),
    );
    await expect(page.getByText(/^Moved to /)).toBeVisible();
  });

  test('dropping one account on another opens a transfer between them', async ({ page }) => {
    // Cards and loans live under Debts now; the wallet carries money between its own accounts.
    await openDemo(page);
    await visit(page, '/wallet');
    await drag(
      page,
      page.getByRole('button', { name: /^Bank|^Checking/ }).first(),
      page.getByRole('button', { name: /^Cash|^Wallet/ }).first(),
    );
    const dialog = page.getByRole('dialog', { name: 'New entry' });
    await expect(dialog.getByLabel('To', { exact: true })).toHaveValue('acc-cash');
    await expect(dialog.getByLabel('From', { exact: true })).toHaveValue('acc-bank');
  });

  test('every screen shows itself around once, and again from its "?"', async ({ page }) => {
    await openDemo(page, { toursSeen: ['today'] });
    const tour = page.locator('.driver-popover');
    await visit(page, '/budget');
    await expect(tour).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tour).toHaveCount(0);
    await visit(page, '/budget');
    await page.getByRole('button', { name: 'What can I do on this screen?' }).click();
    const help = page.getByRole('dialog', { name: 'What can you do?' });
    await expect(help).toContainText('What is an envelope?');
    await help.getByRole('button', { name: 'Everywhere' }).click();
    await expect(help).toContainText('Commands: Ctrl K');
    await help.getByRole('button', { name: 'Budget', exact: true }).click();
    await help.getByRole('button', { name: 'Show me on the screen' }).click();
    await expect(tour).toContainText('What is left in the envelopes');
  });

  test('after the first visit the app opens without a connection', async ({ page, context }) => {
    await openDemo(page);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);
    await context.setOffline(true);
    await visit(page, '/budget');
    await expect(page.locator('main h1').first()).toHaveText('Budget');
    await context.setOffline(false);
  });
});
