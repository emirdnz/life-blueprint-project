import type { HelpContent } from './types';

const en: HelpContent = {
  news: [
    {
      title: 'Tags in the diary',
      text: 'Pick Work, Health, Family, Money or Study as you write; filter the list by tag.',
    },
    {
      title: 'Steps and savings for a goal',
      text: 'In Plans, open a goal with its arrow: add steps, change its date, link a savings goal from Budget.',
      examples: ['Open my own shop · 3/5 steps · savings 40%'],
    },
    {
      title: 'A week page, a reminder on Today',
      text: 'Week shows that week’s notes and goals day by day. A goal 14 days from its date shows on Today.',
    },
    {
      title: 'New spending on a postponed card',
      text: 'After you postpone a card payment, what you spend on the card is expected on the postponed payment’s day.',
    },
    {
      title: 'Card and person debts in instalments',
      text: 'Open the debt, turn on “Paid in instalments” and write how many. Leave the monthly amount empty and the debt is divided for you.',
      examples: ['Card 600 · 6 instalments → 100 a month'],
    },
    {
      title: '“Pay” settles the next instalment',
      text: 'Pay or Collect in Debts marks the planned instalment as paid; one fewer is left.',
    },
    {
      title: 'Everything can be undone',
      text: 'After a change to an account, an entry, the journal, your pay or a work day, the message has an Undo.',
    },
    {
      title: 'Menu on a phone',
      text: 'Menu, on the right of the bottom bar, opens every screen.',
    },
    {
      title: 'Postpone a payment',
      text: 'Not paying this month? Press “Postpone”: pick the day and write the interest the bank asks for. It is in Debts and on every planned payment.',
      examples: ['Card 1,000 + 90 interest → 1,090 next month'],
    },
    {
      title: 'Amounts group themselves',
      text: 'Every money field separates the thousands as you type.',
      examples: ['150000 → 150,000'],
    },
    {
      title: 'Advances come off the salary',
      text: 'Write the whole salary you expect. Advances you took are subtracted and the rest is shown.',
      examples: ['Salary 4,800, advance 1,800 → 3,000 to come'],
    },
    {
      title: 'More kinds of income',
      text: 'Advance, overtime pay, bonus, sale, refund and gift are there. Add your own with “Add category”.',
    },
    {
      title: 'Borrowed, Paid back to me',
      text: 'Neither counts as income. Pick the person; the debt is added to Debts or taken off there.',
    },
    {
      title: 'No minus for debts',
      text: 'Write what you owe on a card, on a loan or to a person as a plain number.',
    },
    {
      title: 'A question mark on every screen',
      text: 'It lists everything you can do there, with examples.',
    },
  ],
  screens: {
    today: [
      {
        title: 'How much can I spend today?',
        text: 'Cash and bank money, minus the payments due before payday, shared over the days left.',
      },
      {
        title: 'Save in one line',
        text: 'Type in the line on top and press Enter. The order does not matter: amount, place, account and day are understood.',
        examples: ['groceries 35', 'card fuel 60 yesterday', 'advance 500'],
      },
      {
        title: 'Pick instead of typing',
        text: 'Click the line and five parts open under it: in or out, amount, place, account, day.',
      },
      {
        title: 'Write ahead',
        text: 'An entry on a later day is a plan: it stays out of your balance and shows in Coming up and on the 30-day line.',
        examples: ['tomorrow rent 900', 'next friday bill 80'],
      },
      {
        title: 'Tick it when paid',
        text: 'The tick in Coming up means it happened. Dropping the entry on Recent does the same.',
      },
      {
        title: 'The next 30 days',
        text: 'Point at a day to see your money and payments then. Drop an entry on a day to move it there.',
      },
      {
        title: 'Change how it was paid',
        text: 'Pick up an entry and your accounts line up at the bottom. Drop it on one.',
      },
      {
        title: 'Salary and advances',
        text: 'Write the whole salary you expect; what is left shrinks as you take advances.',
        examples: ['28 january salary 4800', 'advance 500'],
      },
    ],
    transactions: [
      {
        title: 'Done and To come',
        text: 'What happened is on the left, what is expected on the right. Tick a plan or drop it on Done; the other way works too.',
      },
      {
        title: 'Look at one day',
        text: 'Click a day in the strip to keep only that day. Click it again for the whole month.',
      },
      { title: 'Drag to another day', text: 'Pick up an entry and drop it on a day in the strip.' },
      {
        title: 'Search and filter',
        text: 'Search looks at notes, categories and account names. The box beside it keeps spending, income, transfers or one account.',
      },
      {
        title: 'Go to another month',
        text: 'Use the arrows or click the month’s name. The calendar icon opens the big calendar.',
      },
      {
        title: 'Correct or delete',
        text: 'Click an entry to change its amount, date, category, account or note.',
      },
      {
        title: 'Repeat it',
        text: 'In Add, choose weekly, monthly or yearly under “Repeat”, and how many times.',
        examples: ['Rent 900 · every month · 12 times'],
      },
      {
        title: 'Split into instalments',
        text: 'The same box splits an amount, each part in its own month.',
        examples: ['Phone 1,200 · 6 payments → 200 a month'],
      },
      {
        title: 'Apply to the later ones',
        text: 'Open a repeating entry to change or delete the later ones as well.',
      },
      {
        title: 'Part of it happened',
        text: 'Open a plan and write the part that came in or was paid. The rest stays planned.',
        examples: ['800 of a 2,000 salary came in → 1,200 to come'],
      },
      {
        title: 'Your own categories',
        text: '“Add category” at the end of the list adds one for spending or income. Remove it in Settings.',
        examples: ['Scholarship', 'Football'],
      },
      {
        title: 'Borrowed, Paid back to me',
        text: 'They sit among the income categories but are not income: pick the person, and Debts keeps track.',
      },
    ],
    wallet: [
      {
        title: 'Add an account',
        text: 'Cash, bank and savings live here. Write what is in it today.',
        examples: ['Salary account · Bank · 1,250'],
      },
      {
        title: 'Move money between accounts',
        text: 'Drop one account on another; the transfer opens filled in.',
      },
      {
        title: 'Change the order',
        text: 'Drag by the dots on the left. The top account is the first choice for a quick entry.',
      },
      {
        title: 'Savings stay apart',
        text: 'Money in savings is not part of what you can spend today.',
      },
      {
        title: 'Archive it',
        text: 'Open an account you no longer use and archive it: its records stay, the account leaves the lists.',
      },
    ],
    debts: [
      {
        title: 'Postpone a payment',
        text: '“Postpone”: to next month or a day you pick. Write the interest as an amount; it is added to the payment and counts as spending. For a loan only the next instalment moves.',
        examples: ['Card 1,000 + 90 interest → 1,090 next month'],
      },
      {
        title: 'Card debt',
        text: 'Write it as a plain number. With a payment day, the forecast takes it from your bank on that day.',
        examples: ['Card · 1,875 · the 15th'],
      },
      {
        title: 'A card or a person, in instalments',
        text: 'Open the debt, turn on “Paid in instalments” and write how many. Leave the monthly amount empty and the debt is divided equally. On a card, what is not in the instalments is paid on the due day.',
        examples: ['Card 600 · 6 instalments → 100 a month'],
      },
      {
        title: 'Loans',
        text: 'Choose the loan kind, then write the monthly payment and how many are left. The debt and the plan follow.',
        examples: ['425 a month · 18 left → 7,650 owed'],
      },
      {
        title: 'Correct the instalments',
        text: 'Click the debt to change the payment, how many are left, the date or the paying account. Paid ones stay.',
      },
      {
        title: 'Debts with a person',
        text: 'Choose the person kind and say who owes: I owe, or they owe me.',
      },
      {
        title: 'Pay, Collect',
        text: 'The button on the row opens the next payment filled in; saving it marks that instalment paid. The row shows when the next one falls and how many are left.',
      },
    ],
    salary: [
      {
        title: 'Describe your pay once',
        text: 'By the month, day or hour; payday, hours a day, and how many times overtime pays.',
        examples: ['Monthly 4,800 · the 28th · 7.5 hours · overtime 1.5×'],
      },
      {
        title: 'Earned',
        text: 'Worked out from the days in your work log: overtime is added, unpaid leave taken off.',
      },
      {
        title: 'Received and left',
        text: 'Salary, advances and overtime pay you wrote are added up; what is still owed to you stands beside them.',
      },
      {
        title: 'How do advances come off?',
        text: 'Advances taken since the last salary come off the next one expected. What does not fit moves to the one after.',
        examples: ['advance 500', 'Salary 4,800 → 4,300 to come'],
      },
      {
        title: 'Earlier months',
        text: 'Use the arrows on top, or click the month’s name to pick one.',
      },
    ],
    work: [
      {
        title: 'Mark a day',
        text: 'Click a day: worked, paid leave, sick, unpaid leave, public holiday.',
      },
      {
        title: 'Hours and overtime',
        text: 'Write the normal hours and the overtime apart, with a note if you like.',
        examples: ['8 hours, 3 overtime · “Shipment went out”'],
      },
      {
        title: 'Fill many days',
        text: 'One button marks the month’s empty weekdays up to today as worked.',
      },
      {
        title: 'Tied to your pay',
        text: 'Every day here changes what the pay screen says you have earned.',
      },
    ],
    budget: [
      {
        title: 'What is an envelope?',
        text: 'A monthly limit for one category. It empties as you spend; the ones in trouble come first.',
        examples: ['Groceries · 400 a month'],
      },
      {
        title: 'A ready budget',
        text: 'One button opens envelopes from your last three months; change them as you like.',
      },
      {
        title: 'Envelope to envelope',
        text: 'Drop an envelope with money left on another. Both limits change.',
      },
      {
        title: 'Set a goal',
        text: 'Write the amount and, if you like, a date; it shows what to put aside each month.',
        examples: ['Holiday · 2,000 · July'],
      },
      {
        title: 'Save for it every month',
        text: 'Turn on the monthly transfer in the goal: the payments are planned and show in Coming up.',
      },
      {
        title: 'Send what is left to a goal',
        text: 'Drop an envelope on a goal: the money moves to savings.',
      },
      {
        title: 'Where does my income go?',
        text: 'The button on the right opens how it is shared between envelopes, loans and savings, and what is free.',
      },
    ],
    reports: [
      { title: 'Month or year', text: 'Choose on top, and go back with the arrows.' },
      {
        title: 'Any dates',
        text: 'Click the period’s name for ready ranges, or a first and a last day.',
        examples: ['Last 90 days', '1 September – 15 October'],
      },
      {
        title: 'Compared',
        text: 'Under in, out and kept stands the difference from the same days of the period before.',
      },
      {
        title: 'Spending day by day',
        text: 'Point at a bar for that day’s amount. A year shows months.',
      },
      {
        title: 'Where did the money go?',
        text: 'Categories from the biggest to the smallest; loan payments are listed apart.',
      },
      {
        title: 'What is left out?',
        text: 'Transfers between your accounts, money you borrow and money paid back to you are neither income nor spending.',
      },
    ],
    journal: [
      {
        title: 'Diary',
        text: 'Write about the day and pick a tag if you like. Change the date to write about an earlier one; filter with the tags above.',
        examples: ['First day at the new job · Work'],
      },
      {
        title: 'Plans',
        text: 'Write a goal and its date; the nearest stands first. Its arrow opens the steps, the date and the linked savings.',
        examples: ['Driving licence · March · 2/4 steps'],
      },
      {
        title: 'Link savings',
        text: 'If you have a savings goal in Budget, link it to the plan; what you have saved shows under it.',
      },
      {
        title: 'Week',
        text: 'A week’s notes and the goals due that week, day by day. The arrows move to the week before or after.',
      },
      {
        title: 'Reminder',
        text: 'A goal 14 days from its date, or past it, shows on Today.',
      },
      { title: 'Done', text: 'Tick the box in front of a plan; it moves down to Done.' },
    ],
    settings: [
      { title: 'Language and theme', text: 'Turkish or English; light, dark or like the device.' },
      {
        title: 'Your categories',
        text: 'The ones you added are listed here and removed here. Old entries keep their name.',
      },
      {
        title: 'Backup and restore',
        text: 'A backup is the whole ledger: accounts, entries, budget, pay, work log and journal. Drop the file on this screen to bring it back.',
      },
      { title: 'Change your password', text: 'The new one works on all your devices.' },
      { title: 'Show the tour again', text: 'The step-by-step tour of every screen starts over.' },
    ],
    everywhere: [
      {
        title: 'Commands: Ctrl K',
        text: 'Go to any screen, open a new entry, hide amounts. Type an entry there and Enter saves it.',
        examples: ['Ctrl K › coffee 4.50'],
      },
      { title: 'The slash key: /', text: 'Opens the one-line entry wherever you are.' },
      {
        title: 'Write amounts short',
        text: 'Thousands and millions can be shortened.',
        examples: ['3k → 3,000', '1.5 million → 1,500,000'],
      },
      {
        title: 'Hide amounts',
        text: 'The eye blurs every amount, for when someone else sees your screen.',
      },
      {
        title: 'Undo',
        text: 'The message after a change to an entry, an account, the journal, your pay or a work day, and after deleting or dragging, has an Undo.',
      },
      {
        title: 'On a phone',
        text: 'The + in the middle adds an entry. Menu on the right shows every screen and signing out.',
      },
      {
        title: 'The same on every device',
        text: 'Sign in with the same account and your ledger is there. What you write offline waits and is sent later.',
      },
    ],
  },
};

export default en;
