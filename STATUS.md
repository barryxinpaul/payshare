# Status

`redesign` is ready for review. It includes everything on `fixes`, which can also be merged by itself first.

## Before merging
1. In Supabase → SQL Editor, run `supabase/hardening.sql` once. It tightens database access rules, changes no saved data, and works with the version that is live now, so it can go first.
2. Try it on a real phone. It has only run in Chrome at phone size.

## Checked
- Clean `npm ci`, type check and production build. No sample-data code in the build (`node scripts/check-no-fake.mjs`).
- `npm test`: 27 of 27, including 5,000 random splits for each of the five ways to split and 5,000 random ledgers.
- `npm run test:db`: 126 of 126 (reported by Node, counting subtests across three database setups) on local Postgres 16.
- `scripts/regressions.py`: 8 of 8. `scripts/features.py`: every README feature on phone and laptop, no page errors, no axe violations (WCAG A and AA).
- `scripts/measure.py`: every main task takes fewer taps than before. See `docs/redesign.md`.

## Bugs fixed
- Yen and krónur were split into fractions that can't be paid. Old ones are read back as whole amounts.
- "12,50" typed on a comma keyboard became 1250.
- Totals went wrong past 1,000 expenses.
- Simplify debts didn't always find the fewest payments.
- Opening Add expense lost the cursor.
- Settle on Friends could open the wrong currency.
- A group you made stayed on Home after you left it.
- An email typed but not confirmed was dropped when creating a group.

## Not checked
- Real Google or email sign-in, photo storage and live data. The database tests use a small stand-in for Supabase's sign-in and storage tables, so they show what the SQL rules do, not how the hosted service, its storage API or the project's settings behave.
- A real iPhone or Android phone.

## Decisions
- Anyone can add a person to a group by email without that person agreeing first, and people in a group see each other's payment details. Kept as it was.
- The old version had no dark mode, so neither does this one.
