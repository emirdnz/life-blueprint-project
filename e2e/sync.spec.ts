/// <reference lib="dom" />
import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * One account on two devices, against the real server with an empty database in memory. The second
 * device is a phone-sized window, so this runs once, in the desktop project, from top to bottom.
 */
test.skip(({ isMobile }) => isMobile, 'The phone is the second device of the same test.');

const PREFS = JSON.stringify({
  locale: 'en',
  theme: 'light',
  toursSeen: ['today', 'transactions', 'budget', 'reports', 'accounts', 'settings'],
  newsSeen: '9999',
});

async function newDevice(browser: Browser, width = 1280, height = 800): Promise<Page> {
  const context = await browser.newContext({
    baseURL: 'http://localhost:5181',
    viewport: { width, height },
  });
  await context.addInitScript((prefs) => {
    if (!localStorage.getItem('fd.prefs')) localStorage.setItem('fd.prefs', prefs);
  }, PREFS);
  return context.newPage();
}

const signIn = async (page: Page, name: string, password: string) => {
  await page.getByLabel('Username').fill(name);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
};
const inside = (page: Page) => expect(page.getByRole('link', { name: 'Activity' })).toBeVisible();
/** Coming back to the app asks the server for news; a reload is the strongest form of that. */
const comeBack = async (page: Page, path = '/transactions') => {
  await page.goto(path);
  await inside(page);
};
const quick = async (page: Page, text: string) => {
  await page.getByRole('textbox', { name: 'Quick entry' }).fill(text);
  await page.getByRole('textbox', { name: 'Quick entry' }).press('Enter');
  await expect(page.getByText(/^Saved: /).first()).toBeVisible();
};

/** A ledger as the version before the server left it on a device. */
const leaveOldLedger = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        localStorage.setItem(
          'fd.users',
          JSON.stringify([{ name: 'kiwi', ledger: 'user:kiwi', salt: 's', hash: 'h' }]),
        );
        const open = indexedDB.open('finans-defterim-kiwi', 10);
        open.onerror = () => reject(open.error);
        open.onupgradeneeded = () => {
          const db = open.result;
          const stamp = new Date().toISOString();
          db.createObjectStore('meta', { keyPath: 'key' }).put({
            key: 'ledger',
            value: { currency: 'USD', createdAt: stamp },
          });
          for (const name of ['accounts', 'categories']) {
            db.createObjectStore(name, { keyPath: 'id' }).createIndex('order', 'order');
          }
          open.transaction!.objectStore('accounts').put({
            id: 'old-cash',
            name: 'Cash',
            kind: 'cash',
            openingBalance: 12300,
            order: 0,
            archived: false,
            createdAt: stamp,
            updatedAt: stamp,
          });
          const transactions = db.createObjectStore('transactions', { keyPath: 'id' });
          for (const index of ['date', 'accountId', 'status']) {
            transactions.createIndex(index, index);
          }
          const now = new Date();
          const two = (value: number) => String(value).padStart(2, '0');
          transactions.put({
            id: 'old-entry',
            kind: 'expense',
            amount: 300,
            accountId: 'old-cash',
            date: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
            status: 'done',
            note: 'oldbread',
            createdAt: stamp,
            updatedAt: stamp,
          });
        };
        open.onsuccess = () => {
          open.result.close();
          resolve();
        };
      }),
  );

test('one account, two devices, the same ledger', async ({ browser }) => {
  test.setTimeout(120_000);
  const laptop = await newDevice(browser);
  const phone = await newDevice(browser, 360, 780);
  const name = laptop.getByLabel('Username');
  const password = laptop.getByLabel('Password', { exact: true });
  const again = laptop.getByLabel('Password, once more');

  // Nobody gets in, and nobody signs up, from the front door.
  await laptop.goto('/');
  await leaveOldLedger(laptop);
  await signIn(laptop, 'Kiwi', 'green-apple-1');
  await expect(laptop.getByText(/Wrong username or password/)).toBeVisible();
  await expect(laptop.getByRole('button', { name: /sign up|open my ledger/i })).toHaveCount(0);

  // The setup link, opened in the same tab.
  await laptop.goto('/#kur=wrong');
  const create = laptop.getByRole('button', { name: 'Open my ledger' });
  await name.fill('');
  await create.click();
  await expect(laptop.getByText('Type a username.')).toBeVisible();
  await name.fill('Kiwi');
  await password.fill('abc');
  await create.click();
  await expect(laptop.getByText('Use at least 4 characters.')).toBeVisible();
  await password.fill('green-apple-1');
  await again.fill('green-apple-2');
  await create.click();
  await expect(laptop.getByText('The two passwords are not the same.')).toBeVisible();
  await again.fill('green-apple-1');
  await create.click();
  await expect(laptop.getByText(/setup link is not valid/)).toBeVisible();
  await laptop.goto('/#kur=e2e-code');
  await create.click();

  // The ledger that was on this device moves into the account.
  await expect(laptop.getByText('kiwi · 1 entry')).toBeVisible();
  await laptop.getByRole('button', { name: 'Continue with it' }).click();
  await inside(laptop);
  expect(new URL(laptop.url()).hash).toBe('');
  expect(await laptop.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain(
    'green-apple-1',
  );
  await quick(laptop, 'kiwi 4.50');
  await comeBack(laptop, '/settings');
  await expect(laptop.getByText(/^The same on all your devices/)).toBeVisible();

  // The phone never sees the question of how to start: the ledger comes.
  await phone.goto('/');
  await signIn(phone, 'KIWI', 'green-apple-1');
  await inside(phone);
  await comeBack(phone);
  await expect(phone.locator('main').getByText('oldbread').first()).toBeVisible();
  await expect(
    phone
      .locator('main')
      .getByText(/^kiwi$/i)
      .first(),
  ).toBeVisible();

  // Without a connection the phone keeps working, says so, and catches up later.
  await phone.context().setOffline(true);
  await phone.getByRole('navigation').getByRole('button', { name: 'Add' }).click();
  await quick(phone, 'mango 7');
  await expect(phone.getByRole('button', { name: '1 change waiting to be sent' })).toBeVisible();
  const wide = await phone.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(wide).toBeLessThanOrEqual(0);
  await comeBack(laptop);
  await expect(laptop.locator('main').getByText(/^mango$/i)).toHaveCount(0);
  await phone.context().setOffline(false);
  await expect(phone.getByRole('button', { name: /waiting to be sent/ })).toHaveCount(0);
  await comeBack(laptop);
  await expect(
    laptop
      .locator('main')
      .getByText(/^mango$/i)
      .first(),
  ).toBeVisible();

  // A new password on the laptop signs the phone out; its records are there when it returns.
  await comeBack(laptop, '/settings');
  await laptop.getByRole('button', { name: 'Change password' }).click();
  const sheet = laptop.getByRole('dialog', { name: 'Change password' });
  await sheet.getByLabel('Current password').fill('nope');
  await sheet.getByLabel('New password').fill('yellow-mango-2');
  await sheet.getByLabel('Password, once more').fill('yellow-mango-2');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(sheet.getByText('The current password is wrong.')).toBeVisible();
  await sheet.getByLabel('Current password').fill('green-apple-1');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(laptop.getByText('Password changed')).toBeVisible();
  await phone.reload();
  await expect(phone.getByText(/^Your session ended/)).toBeVisible();
  await signIn(phone, 'kiwi', 'green-apple-1');
  await expect(phone.getByText(/Wrong username or password/)).toBeVisible();
  await signIn(phone, 'kiwi', 'yellow-mango-2');
  await inside(phone);

  // Signing out leaves nothing of the last person on the sign-in screen.
  await laptop.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
  await expect(laptop.getByLabel('Username')).toBeVisible();
  await expect(laptop.getByText('Password changed')).toHaveCount(0);
  await laptop.reload();
  await expect(laptop.getByLabel('Username')).toBeVisible();

  // A used setup link opens nothing.
  await laptop.goto('/#kur=e2e-code');
  await name.fill('kiwi');
  await password.fill('stolen-fruit-3');
  await again.fill('stolen-fruit-3');
  await create.click();
  await expect(laptop.getByText(/setup link is not valid/)).toBeVisible();
});
