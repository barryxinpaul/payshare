"""Bugs that only show up in the running app. Each check failed before its fix.

  NEXT_PUBLIC_FAKE_DATA=1 npm run dev -- -p 3102
  python3 scripts/regressions.py --base http://localhost:3102
"""
import argparse, sys
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--base', default='http://localhost:3102')
ap.add_argument('--chrome', default='/usr/bin/google-chrome')
a = ap.parse_args()


def open_add(p):
    p.get_by_role('button', name='Add expense', exact=True).first.click()
    p.get_by_role('dialog').wait_for(); p.wait_for_timeout(500)

def typing_starts(p):
    """Opening Add expense puts the cursor in the first field, so typing works straight away."""
    open_add(p); p.keyboard.type('12')
    values = p.get_by_role('dialog').locator('input:not([type=date]):not([type=file])').evaluate_all('els => els.map(e => e.value)')
    assert '12' in values, f'typed text went nowhere: {values}'

def comma_decimal(p):
    """12,50 is twelve fifty, not one thousand two hundred and fifty."""
    open_add(p)
    f = p.get_by_role('dialog').locator('input[inputmode=decimal], input[inputmode=none]').first
    f.click(); p.keyboard.type('12,50')
    assert f.input_value() == '12.50', f'got {f.input_value()}'

def big_ledger(p):
    """1,200 expenses at $1 owed each. Supabase sends 1,000 rows at a time."""
    p.get_by_text('$1,200.00').first.wait_for(timeout=4000)

def right_currency(p):
    """Settle on the dollar row settles dollars, though the same friend is also owed yen."""
    p.goto(a.base + '/friends'); p.get_by_role('button', name='Maya Orr').click()
    row = p.locator('div', has=p.get_by_role('button', name='Settle')).filter(has_text='$').last
    row.get_by_role('button', name='Settle').click()
    d = p.get_by_role('dialog'); d.wait_for()
    cur = d.get_by_label('Currency').input_value()
    assert cur == 'CAD', f'opened {cur}'

def no_ghost_yen(p):
    """Old yen expenses saved as ¥33.33 can still be settled to nothing."""
    p.goto(a.base + '/groups/g-1')
    for _ in range(6):
        b = p.locator('aside').last.get_by_role('button', name='Settle')
        p.wait_for_timeout(400)
        if not b.count(): break
        b.first.click(); p.get_by_role('dialog').locator('.btn-main').click()
        p.get_by_role('dialog').wait_for(state='detached')
    else:
        raise AssertionError('six payments later there is still something to settle: ' + p.locator('aside').last.inner_text()[-120:])

def left_group(p):
    """A group you left is gone from Home, even if you made it."""
    p.get_by_text('Soup club').first.wait_for()
    assert not p.locator('main').get_by_text('Cabin weekend').count(), 'the group is still listed'


def email_in_the_box(p):
    """An email typed but not confirmed still gets added when the group is created."""
    p.goto(a.base + '/groups/new'); p.get_by_label('Group name').fill('Lake trip')
    p.get_by_label('Friends’ emails').press_sequentially('zoe@example.com')
    p.get_by_role('button', name='Create group').click()
    p.get_by_text('1 invited').wait_for()

def undo_payment(p):
    """A payment recorded by mistake can be taken back."""
    p.get_by_role('button', name='Pay Maya').click(); p.get_by_role('button', name='I paid Maya').click()
    p.get_by_role('button', name='Pay Maya').wait_for(state='detached')
    p.get_by_role('button', name='Undo').click(); p.get_by_role('button', name='Pay Maya').wait_for()


def late_joiner_owes_nothing(p):
    """Fixing a typo in an old by-shares expense doesn't charge someone who joined the group later."""
    p.evaluate("""() => {
      const d = JSON.parse(localStorage.getItem('payshare-fake-db'));
      const e = d.expenses.find((x) => x.description === 'Internet'); e.split_type = 'shares'; e.split_meta = { shares: {} };
      d.group_members.push({ group_id: e.group_id, user_id: 'u-theo', archived_at: null });
      localStorage.setItem('payshare-fake-db', JSON.stringify(d));
    }""")
    p.goto(a.base + '/groups/g-flat/expenses/e-6'); p.get_by_role('button', name='Edit').click()
    d = p.get_by_role('dialog'); d.get_by_label('What was it for?').fill('Internet, May'); d.get_by_role('button', name='Save changes').click(); d.wait_for(state='detached')
    owed = p.evaluate("() => JSON.parse(localStorage.getItem('payshare-fake-db')).expense_splits.filter((s) => s.expense_id === 'e-6').map((s) => [s.user_id, s.owed]).sort()")
    assert owed == [['u-nora', 35], ['u-priya', 35]], f'the split became {owed}'


CASES = [(late_joiner_owes_nothing, 'friends'), (email_in_the_box, 'friends'), (undo_payment, 'friends'), (typing_starts, 'friends'), (comma_decimal, 'friends'), (big_ledger, 'busy'), (right_currency, 'currencies'), (no_ghost_yen, 'currencies'), (left_group, 'left')]
failed = 0
with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=a.chrome)
    for fn, seed in CASES:
        ctx = br.new_context(viewport={'width': 1280, 'height': 860}, locale='en-CA')
        ctx.add_init_script(f"if(!localStorage.getItem('payshare-fake-seed'))localStorage.setItem('payshare-fake-seed','{seed}')")
        p = ctx.new_page(); p.set_default_timeout(8000)
        errors = []; p.on('pageerror', lambda e: errors.append(str(e)))
        try:
            p.goto(a.base + '/home'); p.locator('main h1').first.wait_for(); p.wait_for_timeout(400)
            fn(p); assert not errors, errors[0]
            print('ok     ', fn.__name__)
        except Exception as e:
            failed += 1; print('NOT OK ', fn.__name__, '-', str(e).split('\n')[0][:200])
        ctx.close()
    br.close()
sys.exit(1 if failed else 0)
