# Status

Branches: `fixes` (tests, bug fixes, database rules) and `redesign` (built on top of it). Neither is merged.

## Done
- `fixes`: money property tests, access tests on real Postgres, browser regressions, `supabase/hardening.sql`.
- `redesign`: new look and flows are written and pass the type check.

## Next
- Measure the redesign with `scripts/measure.py --ui new`, look at every screen on phone and laptop, fix what's off.
- Update `scripts/regressions.py` for the new screens. Write `docs/redesign.md`. Replace the README screenshots.
