"""Do the five main jobs the way a person would, and count what it costs.

  NEXT_PUBLIC_FAKE_DATA=1 npm run dev -- -p 3102
  python3 scripts/measure.py --ui old|new --base http://localhost:3102 --shots docs/shots/after

Taps are presses on a control. Keys are characters typed, on the phone's keyboard or the app's keypad.
Scrolls are times the next control was off screen. Seconds are wall-clock time for the script at a fixed
pace (0.8 s before each tap, 0.25 s per character), so they compare two versions. They aren't user times.
"""
import argparse, json, pathlib, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--ui', choices=['old', 'new'], required=True)
ap.add_argument('--base', default='http://localhost:3102')
ap.add_argument('--shots')
ap.add_argument('--chrome', default='/usr/bin/google-chrome')
a = ap.parse_args()
TAP, KEY = 0.8, 0.25
SIZES = {'phone': dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True),
         'laptop': dict(viewport={'width': 1440, 'height': 900})}


class Person:
    def __init__(self, page, size, task):
        self.p, self.size, self.task = page, size, task
        self.taps = self.keys = self.scrolls = self.n = 0

    def shot(self, label):
        if a.shots:
            d = pathlib.Path(a.shots); d.mkdir(parents=True, exist_ok=True)
            self.p.wait_for_timeout(450)
            self.p.screenshot(path=str(d / f'{self.size}-{self.task}-{label}.png'))

    def tap(self, loc):
        loc = loc.first
        loc.wait_for()
        time.sleep(TAP)
        # Off screen, or behind something such as a sticky button
        if not loc.evaluate('''e => { const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
              if (r.top < 0 || r.bottom > innerHeight + 1) return false;
              const hit = document.elementFromPoint(x, y); return !!hit && (e.contains(hit) || hit.contains(e)); }'''):
            self.scrolls += 1
            loc.scroll_into_view_if_needed()
        loc.tap() if self.size == 'phone' else loc.click()
        self.taps += 1

    def b(self, name, exact=True, within=None):
        return (within or self.p).get_by_role('button', name=name, exact=exact)

    def type(self, text):
        self.p.keyboard.type(text, delay=KEY * 1000)
        self.keys += len(text)

    def keypad(self, text):
        """New UI on a phone: digits go through the app's own keypad."""
        if self.size == 'laptop':
            return self.type(text)
        for ch in text:
            time.sleep(KEY)
            self.p.get_by_role('button', name={'.': 'Decimal point'}.get(ch, ch), exact=True).tap()
            self.keys += 1


# ───────── before ─────────
def old_group(u):
    u.tap(u.p.get_by_role('link', name='Create a group'))
    u.p.get_by_label('Group name').wait_for(); u.p.wait_for_timeout(200)
    u.type('Lake trip')
    for e in ('maya@example.com', 'theo@example.com'):
        u.tap(u.p.get_by_label('Friend’s email')); u.type(e); u.tap(u.b('Add'))
    u.shot('filled')
    u.tap(u.b('Create group', exact=False))
    u.p.get_by_text('3 people').wait_for()

def old_open(u):
    u.tap(u.b('Add expense'))
    # The sheet steals focus from this field when it opens, so it takes a tap to start typing
    u.tap(u.p.get_by_placeholder('What was it for?'))

def old_equal(u):
    old_open(u); u.type('Dinner')
    u.tap(u.p.get_by_placeholder('0.00')); u.type('42.50')
    u.shot('filled')
    u.tap(u.b('Save')); u.p.get_by_text('Expense added').wait_for()

def old_items(u):
    old_open(u); u.type('Dinner')
    u.tap(u.p.get_by_placeholder('0.00')); u.type('84')
    u.tap(u.p.get_by_role('radio', name='Items'))
    d = u.p.get_by_role('dialog')
    rows = d.locator('div.bg-white.rounded-2xl.p-3')
    for i, (price, who) in enumerate([('20', ['You']), ('40', ['Maya']), ('10', ['Maya', 'Priya', 'Theo', 'You'])], 1):
        if i > 1: u.tap(u.b('Add item'))
        u.tap(u.p.get_by_label(f'Item {i} price')); u.type(price)
        for w in who: u.tap(rows.nth(i - 1).get_by_role('button', name=w))
    u.shot('filled')
    u.tap(u.b('Save')); u.p.get_by_text('Expense added').wait_for()

def old_owe(u):
    # Home shows the total. Who it's owed to is on Friends.
    u.p.get_by_text('You owe', exact=True).wait_for(); u.shot('home')
    u.tap(u.p.get_by_role('link', name='Friends').locator('visible=true'))
    u.p.get_by_text('you owe').first.wait_for()

def old_settle(u):
    u.tap(u.b('Settle up'))
    u.tap(u.b('You pay Maya', exact=False)); u.shot('confirm')
    u.tap(u.b('Record payment')); u.p.get_by_text('Payment recorded').wait_for()


# ───────── after ─────────
def new_group(u):
    u.tap(u.p.get_by_role('link', name='Start a group'))
    u.p.get_by_label('Group name').wait_for(); u.p.wait_for_timeout(200)
    u.type('Lake trip')
    u.tap(u.p.get_by_label('Friends’ emails')); u.type('maya@example.com theo@example.com')
    u.shot('filled')
    u.tap(u.b('Create group', exact=False))
    u.p.get_by_text('3 people').wait_for()

def new_open(u):
    u.tap(u.b('Add expense'))
    u.p.get_by_role('dialog').get_by_label('Amount', exact=True).wait_for(); u.p.wait_for_timeout(200)

def new_equal(u):
    new_open(u); u.keypad('42.50')
    u.tap(u.b('Dinner')); u.shot('filled')
    u.tap(u.b('Add it', exact=False)); u.p.get_by_text('On the tab').wait_for()

def new_items(u):
    new_open(u); u.keypad('84'); u.tap(u.b('Dinner'))
    u.tap(u.b('Split', exact=False)); u.tap(u.p.get_by_role('radio', name='Items'))
    for i, (price, who) in enumerate([('20', 'You'), ('40', 'Maya'), ('10', None)], 1):
        if i > 1: u.tap(u.b('Next item'))
        u.p.get_by_label(f'Item {i} price').wait_for(); u.p.wait_for_timeout(120)
        u.keypad(price)
        if who: u.tap(u.p.get_by_role('group', name=f'Who had item {i}').get_by_role('button', name=who))
    u.shot('filled')
    u.tap(u.b('Add it', exact=False)); u.p.get_by_text('On the tab').wait_for()

def new_owe(u):
    u.p.get_by_role('heading', name='You owe', exact=False).wait_for()
    u.p.get_by_role('button', name='Pay Maya', exact=False).first.wait_for(); u.shot('home')

def new_settle(u):
    u.tap(u.b('Pay Maya', exact=False)); u.p.get_by_role('dialog').wait_for(); u.shot('confirm')
    u.tap(u.b('I paid Maya', exact=False)); u.p.get_by_text('Squared up').wait_for()


TASKS = [('group', 'new'), ('equal', 'friends'), ('items', 'friends'), ('owe', 'friends'), ('settle', 'friends')]
out = {}
with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=a.chrome)
    for size, opts in SIZES.items():
        for task, seed in TASKS:
            ctx = br.new_context(**opts, locale='en-CA')
            ctx.add_init_script(f"if(!localStorage.getItem('payshare-fake-seed'))localStorage.setItem('payshare-fake-seed','{seed}');"
                                "document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='nextjs-portal{display:none}';document.head.append(s)})")
            page = ctx.new_page(); page.set_default_timeout(20000)
            for warm in ('/groups/new', '/friends', '/groups/g-cabin', '/home'):  # compile the routes first
                page.goto(a.base + warm); page.locator('main h1, main h2, main p').first.wait_for()
            u = Person(page, size, task)
            t = time.time()
            globals()[f'{a.ui}_{task}'](u)
            out[f'{size}/{task}'] = dict(taps=u.taps, keys=u.keys, scrolls=u.scrolls, seconds=round(time.time() - t, 1))
            u.shot('done')
            print(size, task, out[f'{size}/{task}'], flush=True)
            ctx.close()
    br.close()
if a.shots: pathlib.Path(a.shots, 'measure.json').write_text(json.dumps(out, indent=1))
