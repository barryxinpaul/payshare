import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  allocate, splitEqual, splitExact, splitPercent, splitShares, splitItemized,
  netBalances, pairwiseDebts, simplifyDebts, groupDebts, balancesWith, myTotals,
} from './money.ts';

const sum = (xs: { owed: number }[]) => xs.reduce((a, b) => a + b.owed, 0);

test('allocate always adds up', () => {
  for (const total of [1, 99, 100, 1001, 12345]) {
    for (const w of [[1, 1, 1], [3, 1], [1, 1, 1, 1, 1, 1, 1], [33.3, 33.3, 33.4]]) {
      assert.equal(allocate(total, w).reduce((a, b) => a + b, 0), total);
    }
  }
});

test('equal split $100 / 3', () => {
  const s = splitEqual(10000, ['a', 'b', 'c']);
  assert.deepEqual(s.map((x) => x.owed), [3334, 3333, 3333]);
});

test('exact split rejects wrong totals', () => {
  assert.throws(() => splitExact(1000, { a: 500, b: 400 }));
  assert.equal(sum(splitExact(1000, { a: 600, b: 400 })), 1000);
});

test('percent split', () => {
  const s = splitPercent(10000, { a: 60, b: 40 });
  assert.deepEqual(s.map((x) => x.owed), [6000, 4000]);
  assert.throws(() => splitPercent(10000, { a: 60, b: 30 }));
});

test('shares split 2:1', () => {
  const s = splitShares(9000, { a: 2, b: 1 });
  assert.deepEqual(s.map((x) => x.owed), [6000, 3000]);
});

test('itemized with tax and tip', () => {
  // pasta 20 (a), steak 40 (b), fries 10 (a+b) ; total 84 → 14 tax+tip
  const s = splitItemized(8400, [
    { name: 'pasta', price: 2000, user_ids: ['a'] },
    { name: 'steak', price: 4000, user_ids: ['b'] },
    { name: 'fries', price: 1000, user_ids: ['a', 'b'] },
  ]);
  const m = Object.fromEntries(s.map((x) => [x.user_id, x.owed]));
  assert.equal(m.a + m.b, 8400);
  assert.equal(m.a, 3000);   // subtotal 25 + 25/70*14 = 30
  assert.equal(m.b, 5400);   // subtotal 45 + 45/70*14 = 54
});

test('itemized rejects items over total', () => {
  assert.throws(() => splitItemized(1000, [{ name: 'x', price: 2000, user_ids: ['a'] }]));
});

const trip = [
  // a paid 90 for a,b,c
  { paid_by: 'a', amount: 90, currency: 'CAD', splits: [{ user_id: 'a', owed: 30 }, { user_id: 'b', owed: 30 }, { user_id: 'c', owed: 30 }] },
  // b paid 60 for b,c
  { paid_by: 'b', amount: 60, currency: 'CAD', splits: [{ user_id: 'b', owed: 30 }, { user_id: 'c', owed: 30 }] },
  // c paid 1000 ISK for a
  { paid_by: 'c', amount: 1000, currency: 'ISK', splits: [{ user_id: 'a', owed: 1000 }] },
];

test('net balances sum to zero per currency', () => {
  const n = netBalances(trip, []);
  for (const [, m] of n) assert.equal([...m.values()].reduce((a, b) => a + b, 0), 0);
  assert.equal(n.get('CAD')!.get('a'), 6000);
  assert.equal(n.get('CAD')!.get('c'), -6000);
});

test('pairwise vs simplified', () => {
  const pw = pairwiseDebts(trip, []).filter((d) => d.currency === 'CAD');
  assert.equal(pw.length, 3); // b→a 30, c→a 30, c→b 30
  const simp = simplifyDebts(netBalances(trip, [])).filter((d) => d.currency === 'CAD');
  assert.deepEqual(simp, [{ from: 'c', to: 'a', amount: 6000, currency: 'CAD' }]);
});

test('payments clear debts', () => {
  const debts = groupDebts(trip, [
    { from_user: 'c', to_user: 'a', amount: 60, currency: 'CAD' },
    { from_user: 'a', to_user: 'c', amount: 1000, currency: 'ISK' },
  ], true);
  assert.equal(debts.length, 0);
});

test('balancesWith and myTotals', () => {
  const debts = groupDebts(trip, [], false);
  const withA = balancesWith('a', debts);
  assert.equal(withA.get('b')!.get('CAD'), 3000);
  assert.equal(withA.get('c')!.get('ISK'), -100000);
  const t = myTotals('a', debts);
  assert.deepEqual(t.get('CAD'), { owed: 6000, owe: 0 });
  assert.deepEqual(t.get('ISK'), { owed: 0, owe: 100000 });
});
