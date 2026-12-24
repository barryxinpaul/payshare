// All money math happens in integer cents to avoid floating-point drift.

export type Cents = number;

export const toCents = (v: number | string): Cents => Math.round(Number(v) * 100);
export const fromCents = (c: Cents): number => Math.round(c) / 100;

export const CURRENCIES = ['CAD', 'USD', 'EUR', 'GBP', 'ISK', 'CNY', 'SGD', 'JPY', 'MXN', 'AUD'] as const;

/** Yen and krónur have no cents. Amounts in them are still held as "cents", always in whole hundreds. */
export const isZeroDecimal = (currency: string) => currency === 'ISK' || currency === 'JPY';
/** The smallest coin, in cents. */
const coin = (currency?: string) => (currency && isZeroDecimal(currency) ? 100 : 1);

/** Typed text to cents, rounded to a coin that exists. */
export const amountCents = (text: number | string, currency: string): Cents =>
  Math.round((Number(text || 0) * 100) / coin(currency)) * coin(currency);

/** How wide typed digits are in the display font, in em, so a big amount can sit centered beside its currency. */
export const amountWidth = (text: string) => [...text].reduce((w, c) => w + (c === '.' ? 0.27 : 0.56), 0.12);

/** Cents to the text an amount field shows. */
export const amountText = (cents: Cents, currency: string) => fromCents(cents).toFixed(isZeroDecimal(currency) ? 0 : 2);

/**
 * Tidies an amount while it's being typed. Handles a comma as the decimal point ("12,50", which is what
 * French and most European phone keyboards type) and pasted thousands ("1,250.00").
 * The result only ever has digits and at most one dot.
 */
export function typedAmount(raw: string, currency = ''): string {
  const s = raw.replace(/[^0-9.,]/g, '').replace(/^0+(?=[0-9])/, '');
  const seps = s.replace(/[0-9]/g, '');
  if (!seps) return s;
  const digits = (x: string) => x.replace(/[^0-9]/g, '');
  const mixed = seps.includes('.') && seps.includes(',');
  const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  const tail = s.slice(last + 1);
  const grouped = !mixed && tail.length === 3 && last > 0 && (seps.length > 1 || seps === ',' || isZeroDecimal(currency));
  if (grouped) return digits(s);
  // A second dot is a slip: keep the first one as the decimal point
  const at = mixed ? last : s.search(/[.,]/);
  const whole = digits(s.slice(0, at));
  return isZeroDecimal(currency) ? whole : `${whole}.${digits(s.slice(at)).slice(0, 2)}`;
}

export function formatMoney(cents: Cents, currency: string, opts: { sign?: boolean } = {}): string {
  const zeroDecimals = isZeroDecimal(currency);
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
 * With a currency that has no cents, shares come out in whole units.
 */
export function allocate(totalCents: Cents, weights: number[], currency?: string): Cents[] {
  if (weights.length === 0) return [];
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!Number.isSafeInteger(totalCents)) throw new Error('Enter an amount');
  if (!Number.isFinite(sum) || weights.some((w) => w < 0)) throw new Error('Check the numbers in the split');
  if (sum <= 0) throw new Error('Weights must add up to more than zero');
  const step = totalCents % coin(currency) === 0 ? coin(currency) : 1;
  const total = totalCents / step;
  const raw = weights.map((w) => (total * w) / sum);
  const floors = raw.map(Math.floor);
  let left = total - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .filter(({ i }) => weights[i] > 0)
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) floors[order[k].i] += 1;
  return floors.map((f) => f * step);
}

export type Split = { user_id: string; owed: Cents };

export function splitEqual(total: Cents, userIds: string[], currency?: string): Split[] {
  if (userIds.length === 0) throw new Error('Pick at least one person');
  return allocate(total, userIds.map(() => 1), currency).map((owed, i) => ({ user_id: userIds[i], owed }));
}

export function splitExact(total: Cents, amounts: Record<string, Cents>): Split[] {
  if (Object.values(amounts).some((c) => !(c >= 0))) throw new Error('Amounts can’t be negative');
  const splits = Object.entries(amounts).filter(([, c]) => c > 0).map(([user_id, owed]) => ({ user_id, owed }));
  const sum = splits.reduce((a, s) => a + s.owed, 0);
  if (sum !== total) throw new Error(`Amounts add up to ${fromCents(sum).toFixed(2)}, not ${fromCents(total).toFixed(2)}`);
  return splits;
}

export function splitPercent(total: Cents, percents: Record<string, number>, currency?: string): Split[] {
  if (Object.values(percents).some(Number.isNaN)) throw new Error('Check the percentages');
  const entries = Object.entries(percents).filter(([, p]) => p > 0);
  const sum = entries.reduce((a, [, p]) => a + p, 0);
  if (Math.abs(sum - 100) > 0.001) throw new Error(`Percentages add up to ${round2(sum)}%, not 100%`);
  return allocate(total, entries.map(([, p]) => p), currency).map((owed, i) => ({ user_id: entries[i][0], owed }));
}

export function splitShares(total: Cents, shares: Record<string, number>, currency?: string): Split[] {
  if (Object.values(shares).some(Number.isNaN)) throw new Error('Check the shares');
  const entries = Object.entries(shares).filter(([, s]) => s > 0);
  if (entries.length === 0) throw new Error('Give at least one person a share');
  return allocate(total, entries.map(([, s]) => s), currency).map((owed, i) => ({ user_id: entries[i][0], owed }));
}

export type ReceiptItem = { name: string; price: Cents; user_ids: string[] };

/**
 * Itemized receipt: each item is split equally among the people who had it.
 * Tax and tip (total − items) are spread in proportion to each person's subtotal.
 */
export function splitItemized(total: Cents, items: ReceiptItem[], currency?: string): Split[] {
  const subtotals = new Map<string, Cents>();
  let itemsSum = 0;
  for (const it of items) {
    if (it.price <= 0) continue;
    if (it.user_ids.length === 0) throw new Error(`Assign "${it.name || 'an item'}" to someone`);
    itemsSum += it.price;
    splitEqual(it.price, it.user_ids, currency).forEach((s) => subtotals.set(s.user_id, (subtotals.get(s.user_id) ?? 0) + s.owed));
  }
  if (itemsSum === 0) throw new Error('Add at least one item');
  const extra = total - itemsSum;
  if (extra < 0) throw new Error('Items cost more than the total');
  const users = [...subtotals.keys()];
  const extras = allocate(extra, users.map((u) => subtotals.get(u)!), currency);
  return users.map((u, i) => ({ user_id: u, owed: subtotals.get(u)! + extras[i] }));
}

/**
 * Expenses saved before shares were whole units can hold ¥33.33. Read them back as whole units that
 * still add up, so nobody is left owing a ¥0 that can't be paid.
 */
export function wholeUnits<T extends { amount: number; currency: string; splits: { user_id: string; owed: number }[] }>(e: T): T {
  if (!isZeroDecimal(e.currency) || (Number.isInteger(e.amount) && e.splits.every((s) => Number.isInteger(s.owed)))) return e;
  const amount = Math.max(1, Math.round(e.amount));
  const splits = [...e.splits].sort((a, b) => (a.user_id < b.user_id ? -1 : 1));
  if (!splits.some((s) => s.owed > 0)) return { ...e, amount };
  const owed = allocate(amount * 100, splits.map((s) => toCents(s.owed)), e.currency);
  return { ...e, amount, splits: splits.map((s, i) => ({ ...s, owed: owed[i] / 100 })) };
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

type Net = { u: string; c: Cents };

/** Largest debtor pays largest creditor until everyone is at zero. At most one payment fewer than people. */
function settleLargestFirst(people: Net[], currency: string): Debt[] {
  const by = (a: Net, b: Net) => b.c - a.c;
  const creditors = people.filter((p) => p.c > 0).map((p) => ({ ...p })).sort(by);
  const debtors = people.filter((p) => p.c < 0).map((p) => ({ u: p.u, c: -p.c })).sort(by);
  const debts: Debt[] = [];
  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].c, creditors[j].c);
    if (pay > 0) debts.push({ from: debtors[i].u, to: creditors[j].u, amount: pay, currency });
    debtors[i].c -= pay;
    creditors[j].c -= pay;
    if (debtors[i].c === 0) i++;
    if (creditors[j].c === 0) j++;
  }
  return debts;
}

/** Up to this many people with open balances, the fewest payments are found exactly (2^12 subsets). */
const EXACT_LIMIT = 12;

/**
 * Break people into as many circles as possible that each cancel out on their own.
 * A circle of n settles in n − 1 payments, so more circles means fewer payments.
 */
function circles(people: Net[]): Net[][] {
  const n = people.length, full = (1 << n) - 1;
  const sum = new Array<number>(full + 1).fill(0);
  const best = new Int8Array(full + 1), via = new Int8Array(full + 1);
  for (let mask = 1; mask <= full; mask++) {
    const low = 31 - Math.clz32(mask & -mask);
    sum[mask] = sum[mask & (mask - 1)] + people[low].c;
    best[mask] = -1;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i) && best[mask ^ (1 << i)] > best[mask]) { best[mask] = best[mask ^ (1 << i)]; via[mask] = i; }
    }
    if (sum[mask] === 0) best[mask]++;
  }
  const out: Net[][] = [];
  for (let mask = full, cur: Net[] = []; mask; ) {
    cur.push(people[via[mask]]);
    mask ^= 1 << via[mask];
    if (sum[mask] === 0) { out.push(cur); cur = []; }
  }
  return out;
}

/** Fewest payments that settle everyone, per currency. */
export function simplifyDebts(net: Map<string, Map<string, Cents>>): Debt[] {
  const debts: Debt[] = [];
  for (const [currency, m] of net) {
    const open = [...m].filter(([, c]) => c !== 0).map(([u, c]) => ({ u, c }));
    const quick = settleLargestFirst(open, currency);
    if (open.length < 4 || open.length > EXACT_LIMIT) { debts.push(...quick); continue; }
    const exact = circles(open).flatMap((c) => settleLargestFirst(c, currency));
    debts.push(...(exact.length < quick.length ? exact : quick));
  }
  return debts.sort((x, y) => y.amount - x.amount);
}

export function groupDebts(expenses: ExpenseRow[], payments: PaymentRow[], simplify: boolean): Debt[] {
  return simplify ? simplifyDebts(netBalances(expenses, payments)) : pairwiseDebts(expenses, payments);
}

/** The debt between two people in one currency, whichever way it runs. */
export const debtBetween = (debts: Debt[], a: string, b: string, currency: string) =>
  debts.find((d) => d.currency === currency && ((d.from === a && d.to === b) || (d.from === b && d.to === a)));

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
