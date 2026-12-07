# Design notes

Why Life Blueprint works the way it does: one decision per section, with the reason behind it. The
code is the reference for the details; this page is for the choices that the code does not explain.

## One question per screen

| Screen   | The question it answers                         |
| -------- | ----------------------------------------------- |
| Today    | How much can I spend today, and what is coming? |
| Activity | What happened, and what is still to come?       |
| Budget   | How much is left for what?                      |
| Reports  | How did the month or the year go?               |
| Accounts | Where is my money, and who owes whom?           |

**One glance.** On a desktop every screen fits a 1280 × 720 window without scrolling the page; long
lists scroll inside their own card. On a phone, down to 360 px wide, nothing scrolls sideways. The
end-to-end tests check both on every screen.

## Local first, the server second

The ledger lives in the browser's IndexedDB (through Dexie). The screens never talk to Dexie or to the
server: they go through `LedgerRepository` in `src/data/repository.ts` (load, put, remove, export a
snapshot, replace with a snapshot). The server keeps the devices in step behind it, so a free server
that sleeps, or no connection at all, never makes a screen wait.

- **Outbox.** Every write also notes, in the same transaction, which record changed. A sync sends the
  current state of those records and takes in what the device has not seen.
- **One number orders everything.** Each accepted sync raises the ledger's revision; a device asks for
  what came after the last one it saw.
- **Two changes to one record.** A change is kept when the device had seen the record's latest state, or
  when it was made later. Device clocks decide only between changes made apart, and a clock that runs
  ahead counts as now.
- **Deletions are kept** as empty records, so they reach the other devices.
- **Small records.** Each envelope and goal is a record of its own on the server, so changing one on the
  phone and another on the laptop keeps both.
- **An account deleted on one device, an entry added to it on another.** The entry is left out of the
  ledger, not deleted; it returns if the account does.
- **No timer.** The app syncs on opening, when it comes to the front or is used after a minute's pause,
  when the connection returns and after every change. Asking on a timer would keep the server awake.
- **A lost or restored database.** A device that knows more than the server offers everything it has,
  dated by its last change, so the devices fill the server again.
- **Starting, restoring or resetting a whole ledger needs the server.** Done without its latest state,
  another device's entries would be mixed into the new ledger.
- The server does not look inside records, so a new field in the app needs no change there.

### Accounts

- There is no sign-up button. The setup link (`/#kur=<code>`) opens the first account, or gives it a new
  password; every code works once. The part after `#` stays in the browser and out of server logs.
- Passwords have at least 4 characters and are stored as a salted scrypt hash. A device keeps a random
  token instead of the password; the server keeps only the token's hash. Ten wrong tries close the
  door to that visitor for an hour, so someone else's guesses do not lock the owner out. A
  new password signs the other devices out.
- A device that has signed in waits for the ledger before it offers to start one; otherwise the second
  device would start a second ledger.
- Signing out leaves the records on the device, unencrypted, so changes that could not be sent yet are
  not lost. Do not sign in on a computer you do not trust.
- A ledger from before the server is only read: on an empty account it can become the account's ledger,
  otherwise it can be downloaded in Settings.

### Around it

- A backup is a JSON snapshot of the whole ledger; Zod checks it before anything is replaced.
- The demo is a separate ledger, so exploring it never touches your own records.
- Language, theme and private mode are device settings in `localStorage`, not ledger data.

## Money

Amounts are whole numbers of the smallest unit (cents, kuruş): `12.50` is stored as `1250`. Nothing
is ever rounded by floating-point arithmetic, and sums are exact. A ledger has one currency. Amounts
are shown in the language's own format (`1.234,56` in Turkish, `1,234.56` in English); typing accepts
either style, and short forms such as `3k` or `2,5 bin`.

## Planned and done on one line

Every transaction is either **done** or **planned**. The past and the plan are the same kind of
record, so the calendar, the list, the forecast and the reports all read one source.

- A planned item whose day has passed is still expected: it counts as due today until it is marked
  done, moved or deleted. Nothing quietly drops out of the forecast.
- Repeats and instalments are stored as ordinary planned transactions that share a series (its id,
  the position and the count — shown as 4/6), so each one can be moved or marked done on its own.
- Part of a planned item can be marked done: that part is dated today, the rest keeps the plan.
  Edits made in the same dialog apply to both parts.

## One-line entry

The text is read in any order; what it does not say is filled in (today, the first everyday account).
The five parts under it show the result before it is saved, and a part picked by hand wins over the
text until the same thing is typed again: the last word counts. Picking a part without an amount leads
straight to the amount, the only thing an entry cannot do without.

A day on its own ("ayın 15'i") is this month's, or next month's once it is three weeks behind.

## Dragging

Every drag does something a click can also do, so nothing depends on it. One set of rules everywhere:
a mouse picks up after 6 px, a finger after a quarter of a second (a swipe stays a scroll); targets
show themselves only while something is held; what a drop changed can be undone from the notification
(a transfer between accounts opens its form first, with the amount filled in when it is known).

- A plan dropped on a past day happened on that day; anything dropped on a later day becomes a plan.
- Something done that is dropped on "to come" is planned again, today at the earliest.

## Safe to spend

> money in everyday accounts − payments planned before payday, divided by the days until payday

- **Everyday accounts** are cash, bank and card. Savings, loans, people and archived accounts are not
  money you spend day to day.
- **Payday** is the next planned salary into an everyday account; with none planned, the end of the
  month.
- **Planned income is never counted before it arrives**, and only a salary ends the period: a small
  expected payment must not make the daily amount look bigger than it is.
- A transfer into savings leaves everyday money; a transfer between everyday accounts changes nothing.

## Envelopes

**One limit per category, the same every month.** Most people's limits do not change from month to
month, and a table of monthly limits is work that adds little. The cost: moving money from one
envelope to another changes both limits for every month, and the move dialog says so. A move can
take an envelope down to zero; it stays, with a zero limit.

**One number.** A box shows what is left, and a word only when something is wrong; envelopes in trouble
come first. The spending, the plans and the entries behind it open with a click.

**Status.** An envelope is _over_ when the spending passes the limit, _short_ when what is left does not
cover what is still planned, _running fast_ when the spending is ahead of where it usually is by today,
and _on track_ otherwise. Trouble always comes with an icon and a word, never colour alone.

- "Where it should be by today" is the larger of two shares: the part of the month that has passed,
  and the part of this category the user usually spends by this day (from the three months before).
  Without the second, rent paid on the 1st would read as running fast all month.
- A little room before the warning: running fast starts above `limit × min(1, share × 1.15 + 0.05)`.
- In a short envelope the plans show as a paler part that fills the rest of the bar.
- Dropping an envelope on a goal makes a transfer into savings and lowers the envelope's limit by the
  same amount; money already promised to a plan is not offered as spare.

**This month's plan** splits the income (received plus still expected) into envelopes, loans and
savings (transfers from everyday accounts into loan and savings accounts) and what is left
unassigned. When the plan is larger than the income, it says by how much.

**Suggested limits** are the average of the last three months, rounded up to a round number. The step
grows with the amount (5, 10, 50 and 100 units), so suggestions look right in lira and in dollars.

## Goals

A goal is a name, a target and an optional date.

- Progress counts only done transfers marked with the goal that move money into savings; money taken
  back out of savings counts against it, and a transfer that touches no savings account counts for
  nothing. Planned transfers dated today or later show as what is still to come.
- The monthly need is what is left split evenly over the months until the date: whole units, no
  cents, the last month taking the rest, so the plan adds up to the target exactly. A goal is on
  track when its planned transfers cover what is left.
- "Set aside every month" creates ordinary planned transfers in those amounts, marked with the goal;
  a goal due within a month gets a single transfer on its due day. Deleting the goal deletes its
  planned transfers too (not the done ones), and both can be undone.

## People

A person is an account of its own kind. A positive balance means they owe you; a negative one means
you owe them. Lending is a transfer from your account to theirs and being paid back is a transfer the
other way, so neither counts as spending or income in the reports, and a person's balance is never
counted as money you can spend.

## Visual language

- **Type.** Newsreader for headings and the big numbers, IBM Plex Sans for everything else.
- **Colour carries meaning.** Blue for actions and the balance line, red for spending, green for
  income, amber for a warning. Chart colours are checked for colour-vision deficiency in both themes;
  the dark theme has its own steps instead of an inverted light theme.
- **Private mode.** Every amount on screen carries the `amount` class, and one attribute on the page
  blurs them all — for showing your screen to someone.
- **Undo instead of "Are you sure?".** A delete happens at once and the notification offers to undo
  it; dialogs that only ask for confirmation are avoided. An undo reverses only its own change: an
  envelope or a goal edited after it keeps the later edit.

## Offline

The service worker is one small hand-written file, `pwa/sw.js`, instead of a plugin and its generated
code. The build fills in the release's file list and a version taken from the content of every file
it saves, so even a changed icon is a new release.

- On install every file of the release is saved under that release's name; old releases are removed
  once the new worker takes over.
- Pages come from the network first, so a new release shows up as soon as you are online; offline,
  the saved page is used. Every other file comes from the cache when it is there.
- Saved files are matched by address only (`ignoreVary`). The browser asks for a module script with
  an `Origin` header that the install request did not send; a server that answers with
  `Vary: Origin` would otherwise make every offline lookup miss and leave a blank page.
- A tab left open across a release may ask for a screen file that no longer exists. A missing file
  under `/assets/` gets a real 404 instead of the page, and the app reloads once to pick up the new
  release.

## Testing

- The rules in `src/domain` — balances, the forecast, safe to spend, repeats, envelopes, goals,
  reports and one-line entry — have unit tests (Vitest). The demo ledger is checked against the same
  schema that checks backups.
- `server/sync.test.ts` runs devices and the real server code together, on a Postgres in memory: changes
  made apart, lost and late answers, a new database, and who gets in.
- The end-to-end tests (`e2e/app.spec.ts`, Playwright with the system Chrome) run against the
  production build at a desktop and a phone size: signing in, one-line entry and undo, marking a
  payment done, picking an entry together, every kind of drop, the tours, private mode on every screen,
  the one-glance rule and opening without a connection. `e2e/sync.spec.ts` follows one account on two
  devices.
