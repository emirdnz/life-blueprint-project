# Life Blueprint Project

**English** · [Türkçe](README.tr.md)

**One calm notebook to plan your life, starting with your money.** It opens with a single answer: how much
you can spend today without running short before payday.

**[Open the live app](https://life-blueprint-project.onrender.com)** and sign in with `demo` / `demo`.

![The Today screen: 100 dollars are safe to spend today, a line shows the balance for the next 30 days, and below it are upcoming payments, recent activity and accounts.](docs/screenshots/today.png)

The app speaks English and Turkish and follows your browser's language. Everything in the pictures is
made-up demo data.

## Why

Most budgeting apps look back and sort what you have already spent. This one puts the past and the plan
on one line: the salary that is still coming, the rent due on the 1st, the fourth of six instalments.
From that it works out one honest number. Expected income is never counted before it arrives.

## Where it is going

This is a growing project. Everything below works today. Next come notes and planning for the rest of
life, the way a paper agenda keeps money, plans and ideas in one place.

## What it does today

### Write it down in one line

Type `groceries 35` or `card coffee 4.50 yesterday`, in any order, and press Enter. A leading `+` makes
it income. The parts under the line fill in as you type, and each can be picked by hand instead.

### See what happened next to what is coming

![The Activity screen in the dark theme: a line of days on top, what is done on the left and what is still to come on the right.](docs/screenshots/activity-dark.png)

Drag a planned payment onto the done list to pay it, onto a day to move it, or onto an account to change
how it was paid. Every drag can also be done with a click, and undone right after. Repeating payments
and instalments (4/6) are part of the same list.

### Know what is left for what

![The Budget screen: one box per envelope with the amount left in it, two of them marked as too small for what is planned, and two savings goals.](docs/screenshots/budget.png)

Each category has a monthly envelope with one number: what is left. Envelopes in trouble come first.
Savings goals work out the monthly amount and can plan the transfers for you.

### Look back when you want to

![The Report screen: money in and out, daily spending as bars, and where the money went by category.](docs/screenshots/reports.png)

Month and year reports, compared with the same days of the month before. Loans count down their
instalments, and money a friend owes you is kept apart from your own.

### Money, debts and pay, in plain words

The menu follows the questions a working person asks. **Wallet** holds cash, bank and savings;
**Debts** holds cards, loans and people, with what you owe written without a minus sign, and a loan's
instalments can be corrected later (amount, how many are left, the date, the paying account).
**Today** counts only cash and bank as money to spend: a card's debt leaves the bank on the card's
due day (or the month's end), so a card bill does not make today look short. Below it sit two plain
numbers, **My money** and **I owe**, instead of a single net worth.
**My pay** works out what the month has earned — monthly, daily or hourly pay, overtime, unpaid leave —
next to the pay and advances already received; **Work and leave** is a month calendar for hours,
overtime and days off. An advance comes off the next salary you expect, so you see what is still to
come. **Journal** keeps daily notes and plans for life and career.

### Any stretch of time

Reports open on this month, last month, the last 30, 60 or 90 days, this year or the last one, two or
three years, or any range you pick; any month or year is one click away, here and in Activity.

### On every device, with or without a connection

![Three phone screens: Today, Budget, and Activity in the dark theme.](docs/screenshots/phones.png)

- **The same ledger everywhere.** Sign in on a phone, a laptop and a desktop. Changes made offline go out
  when the connection returns; if two devices changed the same entry, the later change stays.
- **Installable.** Add it to the home screen; after the first visit it opens without a connection.
- **Private.** No tracking and no ads. One switch blurs every amount while you show your screen.
- **Yours.** The server is your own, and a backup of everything is one click away.

Also: a command palette (Ctrl K), light and dark themes, 11 currencies, your own
categories, and a “?” on every screen that lists everything it can do, with examples.

## Quick start

You need [Node.js](https://nodejs.org/) 22.18 or newer.

```bash
git clone https://github.com/emirdnz/life-blueprint-project.git
cd life-blueprint-project
npm ci        # installs the exact dependency versions
npm run dev   # starts the app at http://localhost:5180
```

Open http://localhost:5180 and sign in with `demo` / `demo`. The demo holds a year of data, lives only in
your browser and never talks to a server.

**For a ledger of your own,** start the server in a second terminal:

```bash
npm run dev:api
```

It needs no database installed ([PGlite](https://pglite.dev/) keeps one in `server/.data`). It prints a
setup link; open it once and pick your name and password.

| Command             | What it does                                                      |
| ------------------- | ----------------------------------------------------------------- |
| `npm test`          | Unit tests, including two devices syncing through the real server |
| `npm run e2e`       | Browser tests at desktop and phone size, in your installed Chrome |
| `npm run typecheck` | Type check                                                        |
| `npm run lint`      | Code rules                                                        |
| `npm run build`     | Builds the app into `dist/`, with the offline service worker      |
| `npm run preview`   | Serves that build at http://localhost:5181                        |

## Self-hosting

The app is a static site and the server is a small Node service with a Postgres database. The live app
runs on the free plans of [Render](https://render.com/) and [Neon](https://neon.com/).

**1. The server**

| Setting           | Value                                                         |
| ----------------- | ------------------------------------------------------------- |
| Build command     | `npm ci --omit=dev`                                           |
| Start command     | `npm run start:api`                                           |
| Health check path | `/api/health`                                                 |
| `DATABASE_URL`    | Postgres connection string; tables are created on first start |
| `APP_ORIGIN`      | The app's address, such as `https://ledger.example.com`       |
| `SETUP_CODE`      | A long random text                                            |

On your own machine, copy [`.env.example`](.env.example) to `.env` and run `npm run start:api`.

**2. The app**

| Setting           | Value                                                    |
| ----------------- | -------------------------------------------------------- |
| Build command     | `npm ci && npm run build`                                |
| Publish directory | `dist`                                                   |
| Rewrite rule      | `/*` → `/index.html`, because the app has its own routes |
| `VITE_API_URL`    | The server's address                                     |

Serve `sw.js` without long caching, so new releases reach installed copies.

**3. Your account**

Open `https://<your app>/#kur=<SETUP_CODE>` and pick a name and a password. There is no public sign-up.
If you forget the password, set a new `SETUP_CODE` and open the link again with the same name; every code
works once.

## How it is built

| Part      | With                                                                                     |
| --------- | ---------------------------------------------------------------------------------------- |
| App       | React 19, TypeScript, Vite 8, Tailwind CSS 4, TanStack Query, dnd-kit, Radix UI, i18next |
| On device | IndexedDB through Dexie, a hand-written service worker                                   |
| Server    | Hono and Postgres, in TypeScript that Node runs without a build                          |
| Tests     | Vitest, Playwright, PGlite                                                               |

- **Local first.** Screens read and write the device's own database and never wait for the network.
  Syncing happens behind them.
- **Exact money.** Amounts are whole numbers of cents, so nothing is ever rounded by floating point.
- **Rules without a framework.** Balances, the forecast, envelopes and one-line entry are plain
  TypeScript in `src/domain`, each with its own tests.

```
src/domain/    the rules, with their tests
src/data/      storage on the device, syncing, queries and actions
src/features/  the screens
src/ui/        small shared components
src/i18n/      English and Turkish texts
server/        sign-in, syncing and the database tables
pwa/sw.js      the service worker
```

The reasons behind the main decisions are in [docs/design.md](docs/design.md).

## License

[MIT](LICENSE)
