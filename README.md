# payshare

Split costs with friends, while a cat called Penny keeps the tab. A Splitwise-style web app built with Next.js and Supabase, hosted on Vercel.

You make a group for a trip, an apartment or a dinner club, and share the invite link in your group chat. Whoever pays adds the expense and picks who it was for, and payshare keeps a running tab of who owes whom. When someone pays a friend back, they record it and the balance clears.

<p>
  <img src="docs/desktop.png" alt="Home on a laptop: Penny the cat lying on a receipt that says you owe $231.67, with who to pay" width="100%">
</p>
<p>
  <img src="docs/mobile.png" alt="Home on a phone" width="32%">
  <img src="docs/add-expense.png" alt="Adding an expense on a phone, with the built-in number pad" width="32%">
</p>

<sub>Screenshots use sample data.</sub>

## What it does

**Groups.** Each group has a name, an emoji and a cover colour. Add friends when you create a group, either picking from people in your other groups or typing an email. Anyone who doesn't have payshare yet is added automatically the first time they sign in with that email. You can also share an invite link, and replace it at any time to turn the old one off. When a trip is over, archive the group to tuck it away. Archiving only hides it for you, and it comes back if anyone adds a new expense.

**Expenses.** Add what you paid, who paid it, and the date. You can split it five ways:

- **Equally** among everyone in the group, or only the people involved
- **Exact amounts** for each person
- **Percentages**, such as 60/40
- **Shares**, such as 2 for one person and 1 for another
- **Receipt items**: assign each dish to the people who had it, and tax and tip are split in proportion to what each person ordered

Expenses can include a receipt photo, notes and comments from anyone in the group.

**Balances.** Every group shows what each person is owed or owes, worked out from the expenses themselves so the numbers never drift. With **Simplify debts** on, payshare suggests the fewest payments that settle the whole group. If Maya owes you and you owe Jon, it may suggest Maya pay Jon directly.

**Settling up.** Everyone can add how they like to be paid (e-Transfer, Venmo, Zelle or PayPal). When you owe someone, settle up shows their details with copy buttons, and opens Venmo or PayPal with the amount filled in. When someone owes you, it writes a ready-to-send reminder with your details. Once the money's sent, record the payment and the balance clears. If you record one by mistake, undo it. No money moves through payshare itself.

**Currencies.** Each expense keeps the currency it was paid in. Balances are tracked separately for each currency, so a trip might show "you owe ISK 4,600" and "you are owed $60" side by side. Nothing gets converted, so nobody argues about exchange rates.

**Across all your groups.** Home shows what you owe and who to, then every group. Friends shows where you stand with each person across every group you share. Activity shows who added, changed or commented on what.

**Sign-in.** Friends sign in with Google or with a link sent to their email. There are no passwords.

**On your phone.** payshare is designed phone-first and can be added to your home screen like an app.

## Privacy

People only see groups they belong to, and only the names of people in those groups. Receipt photos are stored privately and can only be opened by members of the group they belong to.

## Built with

Next.js, Supabase (database, sign-in and photo storage) and Tailwind CSS, hosted on Vercel.

## Working on it

- `npm run dev:sample` runs the app on made-up data, with no Supabase project. Production builds leave that code out, and `node scripts/check-no-fake.mjs` checks a build for it.
- `npm test` runs the money maths, including thousands of random splits in every currency.
- `npm run test:db` checks who can read and write what, on a throwaway Postgres 16. It never touches a Supabase project.
- `python3 scripts/features.py` walks every feature above on a phone and a laptop.
- `python3 scripts/regressions.py` drives the running sample app through bugs that have been fixed (needs Playwright).

`supabase/hardening.sql` tightens database access rules. Run it once in the Supabase SQL Editor on an existing database. `schema.sql` already includes it.
