"""Walks every feature the README lists, on a phone and a laptop, and checks each screen with axe.

  NEXT_PUBLIC_FAKE_DATA=1 npm run dev -- -p 3102
  python3 scripts/features.py [--axe path/to/axe.min.js]
"""
import argparse, base64, os, re, sys, tempfile
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--base', default='http://localhost:3102')
ap.add_argument('--chrome', default='/usr/bin/google-chrome')
ap.add_argument('--axe')
a = ap.parse_args()
axe = open(a.axe).read() if a.axe else None
bad = []
photo = os.path.join(tempfile.mkdtemp(), 'receipt.png')
open(photo, 'wb').write(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='))

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=a.chrome)
    for size, o in {'phone': dict(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True), 'laptop': dict(viewport={'width': 1280, 'height': 860})}.items():
        ctx = br.new_context(**o, locale='en-CA', permissions=['clipboard-read', 'clipboard-write'])
        p = ctx.new_page(); p.set_default_timeout(10000)
        p.on('pageerror', lambda e: bad.append(f'{size}: {e}'))
        phone = size == 'phone'

        def btn(name, exact=False): return p.get_by_role('button', name=name, exact=exact).locator('visible=true').first
        def go(path): p.goto(a.base + path); p.locator('main h1, main p').first.wait_for()
        def closed(): p.get_by_role('dialog').wait_for(state='detached')
        def check(what):
            if not axe: return
            p.wait_for_timeout(350); p.evaluate(axe)
            for v in p.evaluate("async () => (await axe.run(document, {runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']})).violations.map(v => v.id + ': ' + v.nodes.map(n => n.html.slice(0, 160) + ' ' + (n.any[0]?.message ?? '')).slice(0, 3).join(' | '))"):
                bad.append(f'{size} {what}: {v}')
        def digits(s):
            if not phone: return p.keyboard.type(s)
            for c in s: p.get_by_role('button', name={'.': 'Decimal point'}.get(c, c), exact=True).tap()
        def add(name, amount, mode, fill):
            go('/groups/g-cabin'); btn('Add expense', True).click(); p.wait_for_timeout(350); digits(amount)
            p.get_by_label('What was it for?').fill(name)
            btn('Split').click(); p.get_by_role('radio', name=mode).click(); p.wait_for_timeout(150); fill(); check(f'split {mode}')
            btn('Add it').click(); closed()
        def shares(name, want):
            go('/groups/g-cabin'); p.get_by_role('link', name=re.compile(name)).click(); p.get_by_role('heading', name=name).wait_for()
            for w in want: assert p.locator('main').get_by_text(w, exact=True).count(), f'{size} {name}: no {w}'
        def done(what): print('ok', size, what, flush=True)

        go('/'); check('sign in'); p.get_by_label('Email', exact=True).fill('nora@example.com'); btn('Send link').click(); p.get_by_text('Check your email').wait_for(); done('sign-in link')
        go('/home'); check('home')

        add('Some of us', '30', 'Equal', lambda: p.get_by_role('checkbox', name='Include Theo Banks').click()); shares('Some of us', ['$10.00'])
        def ex():
            for who, v in (('Nora Quill', '10'), ('Maya Orr', '15.50'), ('Priya Lund', '4.50')): p.get_by_label(f'{who} owes').click(); digits(v)
        add('Exact one', '30', 'Exact', ex); shares('Exact one', ['$10.00', '$15.50', '$4.50'])
        def pc():
            for who, v in (('Nora Quill', '60'), ('Maya Orr', '40')): p.get_by_label(f'{who} percent').click(); digits(v)
        add('Percent one', '50', '%', pc); shares('Percent one', ['$30.00', '$20.00'])
        def sh():
            p.get_by_label('More shares for Maya Orr').click()
            for w in ('Priya Lund', 'Theo Banks'): p.get_by_label(f'Fewer shares for {w}').click()
        add('Shares one', '90', 'Shares', sh); shares('Shares one', ['$30.00', '$60.00'])
        def it():
            digits('20'); p.get_by_role('group', name='Who had item 1').get_by_role('button', name='You').click()
            btn('Next item').click(); p.wait_for_timeout(150); digits('40'); p.get_by_role('group', name='Who had item 2').get_by_role('button', name='Maya').click()
        add('Items one', '72', 'Items', it); shares('Items one', ['$24.00', '$48.00', 'Item 1']); done('five ways to split')

        go('/groups/g-cabin'); btn('Add expense', True).click(); p.wait_for_timeout(350); check('add expense'); digits('5000')
        d = p.get_by_role('dialog')
        d.get_by_label('Currency').select_option('ISK'); d.get_by_label('Date').fill('2026-12-01'); d.get_by_label('Add receipt photo').set_input_files(photo)
        btn('Note', True).click(); d.get_by_label('Notes').fill('hot springs'); d.get_by_label('What was it for?').fill('Lagoon')
        btn('Paid by').click(); check('payer'); btn('Maya Orr').click(); btn('Add it').click(); closed()
        p.get_by_role('link', name=re.compile('Lagoon')).click(); p.get_by_text('hot springs').wait_for(); p.get_by_alt_text('Receipt for Lagoon').wait_for()
        assert 'ISK' in p.locator('main').inner_text() and 'December 1' in p.locator('main').inner_text(); p.get_by_text('Maya Orr paid').wait_for()
        p.get_by_label('Comment', exact=True).fill('see you there'); btn('Post comment').click(); p.get_by_text('see you there').wait_for(); check('expense'); done('currency, date, receipt, note, payer, comment')
        btn('Edit', True).click(); p.wait_for_timeout(300); p.get_by_label('What was it for?').fill('Blue lagoon'); btn('Save changes').click(); p.get_by_role('heading', name='Blue lagoon').wait_for()
        btn('Delete expense').click(); btn('Delete', True).click(); p.get_by_text('Expense deleted').wait_for(); done('edit and delete')

        go('/groups/g-cabin'); btn('Pay Theo').click(); check('settle'); p.get_by_role('dialog').get_by_label('Amount', exact=True).fill('10'); btn('I paid Theo').click(); closed()
        btn('You paid Theo').click(); check('confirm'); btn('Remove', True).click(); p.get_by_text('Payment removed').wait_for(); done('part payment, then remove it')
        if phone: p.get_by_role('radio', name='Balances').click()
        btn('Settle Priya').click(); btn('Priya paid').click(); p.get_by_text('Squared up').wait_for(); check('balances'); done('record a payment between two others')
        go('/groups/g-flat'); btn('Nudge Priya').click(); btn('Send a nudge').click(); p.get_by_text('Message copied').wait_for(); assert 'you owe me $155.00' in p.evaluate('navigator.clipboard.readText()'); done('reminder')

        btn('Close', True).click(); btn('Add people').click(); check('add people'); btn('Maya', True).click(); p.get_by_label('Friends’ emails').fill('zoe@example.com')
        btn('Add 2 to').click(); p.get_by_text('Waiting to sign up').wait_for(); btn('Cancel invite for zoe').click(); p.get_by_text('Invite cancelled').wait_for()
        old = p.get_by_text('/join/').inner_text(); btn('Make a new link').click(); p.wait_for_timeout(500); assert p.get_by_text('/join/').inner_text() != old
        go(old[old.index('/join/'):]); p.get_by_text('This link doesn’t work').wait_for(); done('add people, invites, new link')

        go('/groups/g-flat'); btn('Group settings').click(); check('settings'); p.get_by_label('Group name').fill('Flat 4C'); btn('lilac').click(); btn('🍕').click(); p.get_by_label('Main currency').select_option('USD'); p.get_by_role('switch').click(); btn('Save', True).click()
        p.get_by_role('heading', name='Flat 4C').wait_for(); closed(); btn('Group settings').click(); assert p.get_by_role('switch').get_attribute('aria-checked') == 'false'
        btn('Archive group').click(); p.wait_for_url('**/home'); btn('Archived (1)').click(); p.locator('main').get_by_role('link', name='Flat 4C').click(); btn('Unarchive', True).click(); p.get_by_text('Group unarchived').wait_for()
        btn('Group settings').click(); btn('Delete group').click(); p.get_by_role('alertdialog').get_by_role('button', name='Delete group').click(); p.wait_for_url('**/home')
        go('/groups/g-soup'); btn('Group settings').click(); btn('Leave group').click(); p.get_by_role('alertdialog').get_by_role('button', name='Leave group').click(); p.wait_for_url('**/home'); p.wait_for_timeout(300); assert not p.locator('main').get_by_text('Soup club').count(); done('settings, archive, delete, leave')

        go('/friends'); btn('Maya Orr').click(); check('friends'); go('/activity'); p.get_by_text('Fondue night').wait_for(); check('activity')
        go('/account'); check('account'); p.get_by_label('Display name').fill('Nora Q'); btn('Save', True).click(); p.get_by_text('Name saved').wait_for(); p.locator('label', has_text='Venmo').locator('input').fill('nora-q'); btn('Save payment details').click(); p.get_by_text('Payment details saved').wait_for()
        btn('Sign out').click(); p.get_by_role('heading', name='Penny keeps').wait_for(); done('friends, activity, account, sign out')
        ctx.close()
    br.close()
print('\n'.join(['', 'Problems:'] + sorted(set(bad))) if bad else '\nNo page errors' + (', no axe violations' if axe else ''))
sys.exit(1 if bad else 0)
