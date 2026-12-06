// All money math happens in integer cents to avoid floating-point drift.

export type Cents = number;

export const toCents = (v: number | string): Cents => Math.round(Number(v) * 100);
export const fromCents = (c: Cents): number => Math.round(c) / 100;

export const CURRENCIES = ['CAD', 'USD', 'EUR', 'GBP', 'ISK', 'CNY', 'SGD', 'JPY', 'MXN', 'AUD'] as const;

export function formatMoney(cents: Cents, currency: string, opts: { sign?: boolean } = {}): string {
  const zeroDecimals = currency === 'ISK' || currency === 'JPY';
  const s = new Intl.NumberFormat('en-CA', {
    style: 'currency',
    currency,
    currencyDisplay: 'symbol',
    minimumFractionDigits: zeroDecimals ? 0 : 2,
    maximumFractionDigits: zeroDecimals ? 0 : 2,
  }).format(Math.abs(cents) / 100);
  if (opts.sign && cents < 0) return `−${s}`;
  return s;
}

/**
 * Split totalCents across weights using the largest-remainder method,
 * so the parts always add up to the exact total.
 * Ties for leftover pennies go to earlier entries.
 */
export function allocate(totalCents: Cents, weights: number[]): Cents[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (weights.length === 0) return [];
  if (sum <= 0) throw new Error('Weights must add up to more than zero');
  const raw = weights.map((w) => (totalCents * w) / sum);
  const floors = raw.map(Math.floor);
  let left = totalCents - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) floors[order[k].i] += 1;
  return floors;
}

export type Split = { user_id: string; owed: Cents };

export function splitEqual(total: Cents, userIds: string[]): Split[] {
  if (userIds.length === 0) throw new Error('Pick at least one person');
  return allocate(total, userIds.map(() => 1)).map((owed, i) => ({ user_id: userIds[i], owed }));
}

export function splitExact(total: Cents, amounts: Record<string, Cents>): Split[] {
  const splits = Object.entries(amounts).filter(([, c]) => c > 0).map(([user_id, owed]) => ({ user_id, owed }));
  const sum = splits.reduce((a, s) => a + s.owed, 0);
  if (sum !== total) throw new Error(`Amounts add up to ${fromCents(sum).toFixed(2)}, not ${fromCents(total).toFixed(2)}`);
  return splits;
}

export function splitPercent(total: Cents, percents: Record<string, number>): Split[] {
  const entries = Object.entries(percents).filter(([, p]) => p > 0);
  const sum = entries.reduce((a, [, p]) => a + p, 0);
  if (Math.abs(sum - 100) > 0.001) throw new Error(`Percentages add up to ${round2(sum)}%, not 100%`);
  return allocate(total, entries.map(([, p]) => p)).map((owed, i) => ({ user_id: entries[i][0], owed }));
}

export function splitShares(total: Cents, shares: Record<string, number>): Split[] {
  const entries = Object.entries(shares).filter(([, s]) => s > 0);
  if (entries.length === 0) throw new Error('Give at least one person a share');
  return allocate(total, entries.map(([, s]) => s)).map((owed, i) => ({ user_id: entries[i][0], owed }));
}

export type ReceiptItem = { name: string; price: Cents; user_ids: string[] };

/**
 * Itemized receipt: each item is split equally among the people who had it.
 * Tax and tip (total − items) are spread in proportion to each person's subtotal.
 */
export function splitItemized(total: Cents, items: ReceiptItem[]): Split[] {
  const subtotals = new Map<string, Cents>();
  let itemsSum = 0;
  for (const it of items) {
    if (it.price <= 0) continue;
    if (it.user_ids.length === 0) throw new Error(`Assign "${it.name || 'an item'}" to someone`);
    itemsSum += it.price;
    splitEqual(it.price, it.user_ids).forEach((s) => subtotals.set(s.user_id, (subtotals.get(s.user_id) ?? 0) + s.owed));
  }
  if (itemsSum === 0) throw new Error('Add at least one item');
  const extra = total - itemsSum;
  if (extra < 0) throw new Error('Items cost more than the total');
  const users = [...subtotals.keys()];
  const extras = allocate(extra, users.map((u) => subtotals.get(u)!));
  return users.map((u, i) => ({ user_id: u, owed: subtotals.get(u)! + extras[i] }));
}

const round2 = (n: number) => Math.round(n * 100) / 100;

// ───────────────────────── Balances ─────────────────────────

export type ExpenseRow = { paid_by: string; amount: number | string; currency: string; splits: { user_id: string; owed: number | string }[] };
export type PaymentRow = { from_user: string; to_user: string; amount: number | string; currency: string };
export type Debt = { from: string; to: string; amount: Cents; currency: string };

/** Net position per currency per user. Positive = is owed money, negative = owes. */
export function netBalances(expenses: ExpenseRow[], payments: PaymentRow[]): Map<string, Map<string, Cents>> {
  const out = new Map<string, Map<string, Cents>>();
  const add = (cur: string, user: string, c: Cents) => {
    if (!out.has(cur)) out.set(cur, new Map());
    const m = out.get(cur)!;
    m.set(user, (m.get(user) ?? 0) + c);
  };
  for (const e of expenses) {
    add(e.currency, e.paid_by, toCents(e.amount));
    for (const s of e.splits) add(e.currency, s.user_id, -toCents(s.owed));
  }
  for (const p of payments) {
    add(p.currency, p.from_user, toCents(p.amount));
    add(p.currency, p.to_user, -toCents(p.amount));
  }
  return out;
}

/** Who owes whom, pair by pair, without simplifying across people. */
export function pairwiseDebts(expenses: ExpenseRow[], payments: PaymentRow[]): Debt[] {
  // key "cur|a|b" with a<b ; value positive means a owes b
  const ledger = new Map<string, Cents>();
  const owe = (cur: string, debtor: string, creditor: string, c: Cents) => {
    if (debtor === creditor || c === 0) return;
    const [a, b, sign] = debtor < creditor ? [debtor, creditor, 1] : [creditor, debtor, -1];
    const k = `${cur}|${a}|${b}`;
    ledger.set(k, (ledger.get(k) ?? 0) + sign * c);
  };
  for (const e of expenses) for (const s of e.splits) owe(e.currency, s.user_id, e.paid_by, toCents(s.owed));
  for (const p of payments) owe(p.currency, p.to_user, p.from_user, toCents(p.amount));
  const debts: Debt[] = [];
  for (const [k, v] of ledger) {
    if (v === 0) continue;
    const [currency, a, b] = k.split('|');
    debts.push(v > 0 ? { from: a, to: b, amount: v, currency } : { from: b, to: a, amount: -v, currency });
  }
  return debts.sort((x, y) => y.amount - x.amount);
}

/** Fewest payments that settle everyone, per currency (greedy largest-first). */
export function simplifyDebts(net: Map<string, Map<string, Cents>>): Debt[] {
  const debts: Debt[] = [];
  for (const [currency, m] of net) {
    const creditors = [...m].filter(([, c]) => c > 0).map(([u, c]) => ({ u, c }));
    const debtors = [...m].filter(([, c]) => c < 0).map(([u, c]) => ({ u, c: -c }));
    creditors.sort((a, b) => b.c - a.c);
    debtors.sort((a, b) => b.c - a.c);
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      const pay = Math.min(debtors[i].c, creditors[j].c);
      if (pay > 0) debts.push({ from: debtors[i].u, to: creditors[j].u, amount: pay, currency });
      debtors[i].c -= pay;
      creditors[j].c -= pay;
      if (debtors[i].c === 0) i++;
      if (creditors[j].c === 0) j++;
    }
  }
  return debts.sort((x, y) => y.amount - x.amount);
}

export function groupDebts(expenses: ExpenseRow[], payments: PaymentRow[], simplify: boolean): Debt[] {
  return simplify ? simplifyDebts(netBalances(expenses, payments)) : pairwiseDebts(expenses, payments);
}

/** From a list of debts, how each other person stands with `me`. Positive = they owe me. */
export function balancesWith(me: string, debts: Debt[]): Map<string, Map<string, Cents>> {
  const out = new Map<string, Map<string, Cents>>(); // friend -> currency -> cents
  const add = (friend: string, cur: string, c: Cents) => {
    if (!out.has(friend)) out.set(friend, new Map());
    const m = out.get(friend)!;
    m.set(cur, (m.get(cur) ?? 0) + c);
  };
  for (const d of debts) {
    if (d.to === me) add(d.from, d.currency, d.amount);
    else if (d.from === me) add(d.to, d.currency, -d.amount);
  }
  return out;
}

/** Totals for `me` per currency: what I'm owed and what I owe. */
export function myTotals(me: string, debts: Debt[]): Map<string, { owed: Cents; owe: Cents }> {
  const out = new Map<string, { owed: Cents; owe: Cents }>();
  for (const d of debts) {
    if (d.to !== me && d.from !== me) continue;
    const t = out.get(d.currency) ?? { owed: 0, owe: 0 };
    if (d.to === me) t.owed += d.amount;
    else t.owe += d.amount;
    out.set(d.currency, t);
  }
  return out;
}
