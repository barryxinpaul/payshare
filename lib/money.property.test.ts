// Thousands of random splits and ledgers. A failure prints the seed and case that broke it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CURRENCIES, formatMoney, fromCents, groupDebts, myTotals, netBalances, pairwiseDebts, simplifyDebts, splitEqual, splitExact,
  splitItemized, splitPercent, splitShares, toCents, type Debt, type ExpenseRow, type PaymentRow, type Split,
} from './money.ts';

const RUNS = 5000;
const zero = (c: string) => c === 'JPY' || c === 'ISK';

function rng(seed: number) { // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type R = () => number;
const int = (r: R, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T,>(r: R, xs: readonly T[]) => xs[int(r, 0, xs.length - 1)];
const people = (n: number) => Array.from({ length: n }, (_, i) => `u${i}`);
/** Mostly everyday amounts, sometimes tiny, sometimes the largest numeric(12,2) holds. */
function amount(r: R, cur: string) {
  const c = r() < 0.1 ? int(r, 1, 9) : r() < 0.05 ? int(r, 1e11, 999999999999) : int(r, 1, 500000);
  return zero(cur) ? Math.max(1, Math.round(c / 100)) * 100 : c;
}

function check(splits: Split[], total: number, cur: string, note: string) {
  assert.equal(splits.reduce((a, s) => a + s.owed, 0), total, `${note}: shares must add up to the total`);
  assert.equal(new Set(splits.map((s) => s.user_id)).size, splits.length, `${note}: one share per person`);
  for (const s of splits) {
    assert.ok(Number.isSafeInteger(s.owed) && s.owed >= 0, `${note}: ${s.owed} is not a whole, non-negative amount`);
    assert.equal(toCents(fromCents(s.owed)), s.owed, `${note}: survives the trip to the database`);
    if (zero(cur)) assert.equal(s.owed % 100, 0, `${note}: ${cur} has no coins smaller than 1, got ${s.owed / 100}`);
  }
}

/** A valid random split of `total` using one of the five types. */
function randomSplit(r: R, type: string, total: number, ids: string[], cur: string): Split[] {
  const step = zero(cur) ? 100 : 1;
  if (type === 'equal') return splitEqual(total, ids, cur);
  if (type === 'shares') {
    const w = Object.fromEntries(ids.map((u) => [u, r() < 0.2 ? 0 : r() < 0.2 ? int(r, 1, 9) / 2 : int(r, 1, 6)]));
    w[ids[0]] ||= 1;
    return splitShares(total, w, cur);
  }
  if (type === 'percent') { // two-decimal percentages that add up to 100, as people type them
    let left = 10000;
    const p: Record<string, number> = {};
    ids.forEach((u, i) => { const x = i === ids.length - 1 ? left : int(r, 0, left); left -= x; p[u] = x / 100; });
    return splitPercent(total, p, cur);
  }
  if (type === 'exact') {
    let left = total / step;
    const p: Record<string, number> = {};
    ids.forEach((u, i) => { const x = i === ids.length - 1 ? left : int(r, 0, left); left -= x; p[u] = x * step; });
    return splitExact(total, p);
  }
  let left = Math.floor(total / step); // items, leaving something for tax and tip most of the time
  const items = Array.from({ length: int(r, 1, 6) }, (_, i) => {
    const price = i === 0 ? Math.max(1, int(r, 1, left)) : int(r, 0, left);
    left -= price;
    const who = ids.filter(() => r() < 0.5);
    return { name: `item ${i}`, price: price * step, user_ids: who.length ? who : [pick(r, ids)] };
  });
  return splitItemized(total, items, cur);
}

const TYPES = ['equal', 'exact', 'percent', 'shares', 'itemized'];
for (const type of TYPES) {
  test(`${type}: ${RUNS} random splits add up exactly, in every currency`, () => {
    for (let seed = 1; seed <= RUNS; seed++) {
      const r = rng(seed), cur = CURRENCIES[seed % CURRENCIES.length], ids = people(int(r, 1, 12)), total = amount(r, cur);
      check(randomSplit(r, type, total, ids, cur), total, cur, `${type} seed ${seed} ${cur} ${total}`);
    }
  });
}

test('equal shares differ by at most one coin', () => {
  for (let seed = 1; seed <= RUNS; seed++) {
    const r = rng(seed), cur = pick(r, CURRENCIES), owed = splitEqual(amount(r, cur), people(int(r, 1, 12)), cur).map((s) => s.owed);
    assert.ok(Math.max(...owed) - Math.min(...owed) <= (zero(cur) ? 100 : 1), `seed ${seed} ${cur}`);
  }
});

test('tax and tip follow what each person ordered, within a coin', () => {
  for (let seed = 1; seed <= RUNS; seed++) {
    const r = rng(seed), a = int(r, 1, 20000), b = int(r, 1, 20000), extra = int(r, 0, 10000);
    const s = splitItemized(a + b + extra, [{ name: '', price: a, user_ids: ['a'] }, { name: '', price: b, user_ids: ['b'] }], 'CAD');
    const fair = a + (extra * a) / (a + b);
    assert.ok(Math.abs(s.find((x) => x.user_id === 'a')!.owed - fair) <= 1, `seed ${seed}`);
  }
});

test('bad input is refused, never saved as NaN', () => {
  assert.throws(() => splitEqual(NaN, ['a', 'b'], 'CAD'));
  assert.throws(() => splitShares(1000, { a: NaN, b: 1 }, 'CAD'));
  assert.throws(() => splitPercent(1000, { a: NaN, b: 100 }, 'CAD'));
  assert.throws(() => splitExact(1000, { a: 1500, b: -500 }));
  assert.throws(() => splitItemized(NaN, [{ name: 'x', price: 100, user_ids: ['a'] }], 'CAD'));
});

// ───────── ledgers ─────────
function ledger(r: R): { expenses: ExpenseRow[]; payments: PaymentRow[]; ids: string[] } {
  const ids = people(int(r, 2, 9)), curs = [pick(r, CURRENCIES), pick(r, CURRENCIES), 'JPY'];
  const expenses = Array.from({ length: int(r, 0, 14) }, () => {
    const currency = pick(r, curs), total = Math.min(amount(r, currency), 1e9), who = ids.filter(() => r() < 0.7);
    const splits = randomSplit(r, pick(r, TYPES), total, who.length ? who : [ids[0]], currency);
    return { paid_by: pick(r, ids), amount: fromCents(total), currency, splits: splits.map((s) => ({ user_id: s.user_id, owed: fromCents(s.owed) })) };
  });
  const payments = Array.from({ length: int(r, 0, 5) }, () => {
    const from = pick(r, ids), currency = pick(r, curs);
    return { from_user: from, to_user: pick(r, ids.filter((u) => u !== from)), amount: fromCents(Math.min(amount(r, currency), 1e9)), currency };
  });
  return { expenses, payments, ids };
}
/** Everyone's position once the listed debts are paid. */
function after(net: Map<string, Map<string, number>>, debts: Debt[]) {
  const m = new Map([...net].map(([c, x]) => [c, new Map(x)]));
  for (const d of debts) {
    m.get(d.currency)!.set(d.from, (m.get(d.currency)!.get(d.from) ?? 0) + d.amount);
    m.get(d.currency)!.set(d.to, (m.get(d.currency)!.get(d.to) ?? 0) - d.amount);
  }
  return m;
}

test(`${RUNS} random ledgers: balances cancel out, and paying the listed debts clears everyone`, () => {
  for (let seed = 1; seed <= RUNS; seed++) {
    const { expenses, payments, ids } = ledger(rng(seed));
    const net = netBalances(expenses, payments);
    for (const [cur, m] of net) assert.equal([...m.values()].reduce((a, b) => a + b, 0), 0, `seed ${seed} ${cur}`);
    for (const simplify of [true, false]) {
      const debts = groupDebts(expenses, payments, simplify);
      for (const d of debts) {
        assert.ok(Number.isSafeInteger(d.amount) && d.amount > 0 && d.from !== d.to, `seed ${seed}: bad debt ${JSON.stringify(d)}`);
      }
      for (const [cur, m] of after(net, debts)) for (const [u, v] of m) assert.equal(v, 0, `seed ${seed} ${u} ${cur} simplify=${simplify}`);
      for (const u of ids) for (const [cur, t] of myTotals(u, debts)) {
        assert.equal(t.owed - t.owe, net.get(cur)?.get(u) ?? 0, `seed ${seed}: ${u}'s totals match their balance`);
      }
    }
  }
});

test('simplify never needs more payments than paying pair by pair, or than people minus one', () => {
  for (let seed = 1; seed <= RUNS; seed++) {
    const { expenses, payments } = ledger(rng(seed));
    const net = netBalances(expenses, payments), s = simplifyDebts(net), p = pairwiseDebts(expenses, payments);
    for (const [cur, m] of net) {
      const n = s.filter((d) => d.currency === cur).length, open = [...m.values()].filter(Boolean).length;
      assert.ok(n <= Math.max(0, open - 1), `seed ${seed} ${cur}`);
      assert.ok(n <= p.filter((d) => d.currency === cur).length, `seed ${seed} ${cur}: ${n} payments when pair by pair takes fewer`);
    }
  }
});

test('simplify finds the fewest payments, as the app says it does', () => {
  // a+d and b+c+e each cancel out alone: 3 payments. Matching largest with largest takes 4.
  const net = new Map([['CAD', new Map([['a', 700], ['b', 600], ['c', 300], ['d', -700], ['e', -900]])]]);
  assert.equal(simplifyDebts(net).length, 3);
  const trap = new Map([['CAD', new Map([['a', 600], ['b', 500], ['c', 400], ['d', -900], ['e', -600]])]]);
  assert.equal(simplifyDebts(trap).length, 3);
});

test('a group of 40 still simplifies quickly', () => {
  const r = rng(7), m = new Map<string, number>();
  let sum = 0;
  for (const u of people(39)) { const v = int(r, -9999, 9999); m.set(u, v); sum += v; }
  m.set('last', -sum);
  const t = performance.now(), d = simplifyDebts(new Map([['CAD', m]]));
  assert.ok(d.length <= 39 && performance.now() - t < 200);
});

test('zero-decimal shares show the total they were split from', () => {
  const s = splitEqual(100_00, ['a', 'b', 'c'], 'JPY');
  const shown = s.map((x) => Number(formatMoney(x.owed, 'JPY').replace(/[^0-9]/g, '')));
  assert.equal(shown.reduce((a, b) => a + b, 0), 100);
});
