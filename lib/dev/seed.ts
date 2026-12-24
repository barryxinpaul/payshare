// Sample data for local development and screenshots. Every person here is made up.
import type { Db } from './fake-supabase';

type Row = Record<string, any>;
const P: Row[] = [
  { id: 'u-nora', full_name: 'Nora Quill', email: 'nora@example.com', avatar_url: null, payment_handles: { etransfer: 'nora@example.com', paypal: 'noraquill' } },
  { id: 'u-maya', full_name: 'Maya Orr', email: 'maya@example.com', avatar_url: null, payment_handles: { etransfer: 'maya@example.com', venmo: '@maya-orr' } },
  { id: 'u-theo', full_name: 'Theo Banks', email: 'theo@example.com', avatar_url: null, payment_handles: {} },
  { id: 'u-priya', full_name: 'Priya Lund', email: 'priya@example.com', avatar_url: null, payment_handles: { etransfer: '555-0100' } },
];

const empty = (): Db => ({
  session: [{ user_id: 'u-nora' }], profiles: structuredClone(P), groups: [], group_members: [], group_invites: [],
  expenses: [], expense_splits: [], payments: [], comments: [], activity: [],
});

const day = (back: number) => new Date(Date.now() - back * 864e5).toISOString();

function friends(): Db {
  const d = empty();
  const group = (id: string, name: string, emoji: string, color: string, members: string[], back: number) => {
    d.groups.push({ id, name, emoji, color, default_currency: 'CAD', simplify_debts: true, invite_code: `code${id}`, created_by: members[0], created_at: day(back) });
    members.forEach((u) => d.group_members.push({ group_id: id, user_id: u, archived_at: null }));
  };
  let n = 0;
  const spend = (g: string, what: string, category: string, cents: number, payer: string, who: string[], back: number, currency = 'CAD', extra: Row = {}) => {
    const id = `e-${++n}`;
    const step = currency === 'JPY' || currency === 'ISK' ? 100 : 1;
    const each = Math.floor(cents / step / who.length) * step;
    let left = cents - each * who.length;
    d.expenses.push({
      id, group_id: g, description: what, amount: cents / 100, currency, paid_by: payer, spent_on: day(back).slice(0, 10), category,
      split_type: 'equal', split_meta: { participants: who }, receipt_path: null, notes: null, created_by: payer, created_at: day(back), updated_at: day(back), ...extra,
    });
    who.forEach((u) => { const odd = left > 0 ? step : 0; left -= odd; d.expense_splits.push({ expense_id: id, user_id: u, owed: (each + odd) / 100 }); });
    d.activity.push({ id: n, group_id: g, actor: payer, kind: 'expense_added', expense_id: id, summary: what, amount: cents / 100, currency, created_at: day(back) });
  };
  const all = ['u-nora', 'u-maya', 'u-theo', 'u-priya'];
  group('g-cabin', 'Cabin weekend', '🎿', 'tide', all, 20);
  group('g-flat', 'Flat 3B', '🏠', 'moss', ['u-nora', 'u-priya'], 90);
  group('g-soup', 'Soup club', '🍜', 'peach', ['u-nora', 'u-maya', 'u-theo'], 60);
  spend('g-cabin', 'Cabin, two nights', 'stay', 48000, 'u-maya', all, 6);
  spend('g-cabin', 'Lift tickets', 'fun', 31200, 'u-nora', all, 5);
  spend('g-cabin', 'Groceries', 'groceries', 13765, 'u-theo', all, 5);
  spend('g-cabin', 'Gas', 'gas', 6240, 'u-nora', all, 4);
  spend('g-cabin', 'Fondue night', 'food', 18420, 'u-maya', all, 4);
  spend('g-flat', 'Internet', 'utilities', 7000, 'u-nora', ['u-nora', 'u-priya'], 12);
  spend('g-flat', 'Rent top-up', 'rent', 24000, 'u-nora', ['u-nora', 'u-priya'], 9);
  spend('g-soup', 'Ramen', 'food', 6300, 'u-theo', ['u-nora', 'u-maya', 'u-theo'], 15);
  d.payments.push({ id: 'p-1', group_id: 'g-soup', from_user: 'u-nora', to_user: 'u-theo', amount: 21, currency: 'CAD', paid_on: day(10).slice(0, 10), created_by: 'u-nora', created_at: day(10) });
  d.comments.push({ id: 'c-1', expense_id: 'e-5', user_id: 'u-theo', body: 'worth it for the cheese alone', created_at: day(3) });
  return d;
}

/** One group where Maya and Nora owe each other in different currencies. */
function currencies(): Db {
  const d = empty();
  d.groups.push({ id: 'g-1', name: 'Tokyo', emoji: '🍣', color: 'rose', default_currency: 'JPY', simplify_debts: true, invite_code: 'codeg1', created_by: 'u-nora', created_at: day(9) });
  for (const u of ['u-nora', 'u-maya', 'u-theo']) d.group_members.push({ group_id: 'g-1', user_id: u, archived_at: null });
  const add = (id: string, cur: string, amount: number, payer: string, splits: [string, number][]) => {
    d.expenses.push({ id, group_id: 'g-1', description: id, amount, currency: cur, paid_by: payer, spent_on: day(3).slice(0, 10), category: 'food', split_type: 'equal', split_meta: null, receipt_path: null, notes: null, created_by: payer, created_at: day(3), updated_at: day(3) });
    splits.forEach(([user_id, owed]) => d.expense_splits.push({ expense_id: id, user_id, owed }));
  };
  add('Museum', 'CAD', 90, 'u-nora', [['u-maya', 90]]);
  add('Sushi', 'JPY', 6000, 'u-maya', [['u-nora', 6000]]);
  // Saved the way the app used to: a third of ¥100, to two decimals
  add('Vending machine', 'JPY', 100, 'u-theo', [['u-nora', 33.34], ['u-maya', 33.33], ['u-theo', 33.33]]);
  return d;
}

/** More expenses than one Supabase response holds. */
function busy(): Db {
  const d = empty();
  d.groups.push({ id: 'g-1', name: 'Long haul', emoji: '✨', color: 'fog', default_currency: 'CAD', simplify_debts: true, invite_code: 'codeg1', created_by: 'u-nora', created_at: day(900) });
  for (const u of ['u-nora', 'u-maya']) d.group_members.push({ group_id: 'g-1', user_id: u, archived_at: null });
  for (let i = 0; i < 1200; i++) {
    d.expenses.push({ id: `e-${i}`, group_id: 'g-1', description: `Coffee ${i}`, amount: 2, currency: 'CAD', paid_by: 'u-nora', spent_on: '2026-01-01', category: 'food', split_type: 'equal', split_meta: null, receipt_path: null, notes: null, created_by: 'u-nora', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' });
    d.expense_splits.push({ expense_id: `e-${i}`, user_id: 'u-nora', owed: 1 }, { expense_id: `e-${i}`, user_id: 'u-maya', owed: 1 });
  }
  return d;
}

/** Nora made the group, then left it. */
function left(): Db {
  const d = friends();
  d.groups.find((g) => g.id === 'g-cabin')!.created_by = 'u-nora';
  d.group_members = d.group_members.filter((m) => !(m.group_id === 'g-cabin' && m.user_id === 'u-nora'));
  return d;
}

export function seedNamed(name: string): Db {
  return ({ new: empty, friends, currencies, busy, left } as Record<string, () => Db>)[name]?.() ?? friends();
}
