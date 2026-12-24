// Local stand-in for Supabase, so the app can run without a project.
// Only reachable from `next dev` with NEXT_PUBLIC_FAKE_DATA=1. See lib/supabase/client.ts:
// the NODE_ENV check is compiled out of production builds, and scripts/check-no-fake.mjs proves it.
// It copies the handful of database rules the screens depend on. It is not a security test:
// that lives in supabase/tests, against real Postgres.

import { seedNamed } from './seed';

type Row = Record<string, any>;
export type Db = Record<string, Row[]>;

const KEY = 'payshare-fake-db';
const SEED_KEY = 'payshare-fake-seed';
export const FAKE_MARKER = 'PAYSHARE_FAKE_DATA_LAYER';
/** Supabase returns at most this many rows per request unless the project says otherwise. */
const MAX_ROWS = 1000;

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

let db: Db | null = null;
function load(): Db {
  if (db) return db;
  const saved = localStorage.getItem(KEY);
  db = saved ? (JSON.parse(saved) as Db) : seedNamed(localStorage.getItem(SEED_KEY) ?? 'friends');
  save();
  return db!;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* too big for storage: keep it in memory */ }
}

const me = () => load().session[0]?.user_id as string | undefined;
const isMember = (g: string, u = me()) => load().group_members.some((m) => m.group_id === g && m.user_id === u);
const profile = (id: string) => load().profiles.find((p) => p.id === id) ?? null;
const err = (message: string) => ({ data: null, error: { message } });

function log(row: Row) {
  const d = load();
  d.activity.push({ id: d.activity.length + 1, actor: me(), expense_id: null, amount: null, currency: null, created_at: now(), ...row });
}

const DEFAULTS: Record<string, () => Row> = {
  groups: () => ({ id: uid(), created_at: now(), invite_code: uid().replace(/-/g, '').slice(0, 12), simplify_debts: true }),
  payments: () => ({ id: uid(), created_at: now() }),
  comments: () => ({ id: uid(), created_at: now() }),
};

function visible(table: string, r: Row): boolean {
  const d = load();
  if (table === 'groups') return isMember(r.id) || r.created_by === me();
  if (table === 'comments') return d.expenses.some((e) => e.id === r.expense_id && isMember(e.group_id));
  if (table === 'profiles') return r.id === me() || d.group_members.some((m) => m.user_id === r.id && isMember(m.group_id));
  return isMember(r.group_id);
}

/** The joins the app asks for, by table. */
function embed(table: string, r: Row): Row {
  const d = load();
  if (table === 'groups') {
    return {
      ...r,
      group_members: d.group_members.filter((m) => m.group_id === r.id && isMember(r.id)).map((m) => ({ ...m, profiles: profile(m.user_id) })),
      group_invites: d.group_invites.filter((i) => i.group_id === r.id),
    };
  }
  if (table === 'expenses') return { ...r, expense_splits: d.expense_splits.filter((s) => s.expense_id === r.id) };
  if (table === 'activity') return { ...r, profiles: profile(r.actor), groups: d.groups.find((g) => g.id === r.group_id) ?? null };
  if (table === 'comments') return { ...r, profiles: profile(r.user_id) };
  return { ...r };
}

class Query implements PromiseLike<any> {
  private filters: ((r: Row) => boolean)[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private from = 0;
  private to = Infinity;
  private one: 'single' | 'maybe' | null = null;
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: Row = {};
  constructor(private table: string) {}

  select(_cols?: string) { return this; }
  insert(row: Row) { this.op = 'insert'; this.payload = row; return this; }
  update(row: Row) { this.op = 'update'; this.payload = row; return this; }
  delete() { this.op = 'delete'; return this; }
  eq(col: string, v: unknown) { this.filters.push((r) => r[col] === v); return this; }
  order(col: string, o: { ascending?: boolean } = {}) { this.orders.push({ col, asc: o.ascending !== false }); return this; }
  limit(n: number) { this.to = this.from + n - 1; return this; }
  range(a: number, b: number) { this.from = a; this.to = b; return this; }
  single() { this.one = 'single'; return this; }
  maybeSingle() { this.one = 'maybe'; return this; }

  then<A, B>(ok?: ((v: any) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return new Promise((r) => setTimeout(r, 15)).then(() => this.run()).then(ok, bad);
  }

  private run(): any {
    const d = load();
    const t = d[this.table];
    if (!me()) return err('Not signed in');
    if (this.op === 'insert') {
      const row: Row = { ...DEFAULTS[this.table]?.(), ...this.payload };
      if (this.table === 'payments' && !isMember(row.group_id)) return err('new row violates row-level security policy');
      t.push(row);
      if (this.table === 'groups') {
        d.group_members.push({ group_id: row.id, user_id: row.created_by, archived_at: null });
        log({ group_id: row.id, kind: 'member_joined', summary: `${profile(row.created_by)!.full_name} created the group` });
      }
      if (this.table === 'payments') {
        log({ group_id: row.group_id, kind: 'payment', amount: row.amount, currency: row.currency, summary: `${profile(row.from_user)?.full_name} paid ${profile(row.to_user)?.full_name}` });
      }
      if (this.table === 'comments') {
        const e = d.expenses.find((x) => x.id === row.expense_id)!;
        log({ group_id: e.group_id, kind: 'comment', expense_id: e.id, summary: e.description });
      }
      save();
      return { data: this.one ? row : [row], error: null };
    }
    let rows = t.filter((r) => visible(this.table, r) && this.filters.every((f) => f(r)));
    if (this.op === 'update') {
      rows.forEach((r) => Object.assign(r, this.payload));
      save();
      return { data: rows, error: null };
    }
    if (this.op === 'delete') {
      d[this.table] = t.filter((r) => !rows.includes(r));
      if (this.table === 'groups') {
        const gone = new Set(rows.map((r) => r.id));
        for (const k of ['group_members', 'group_invites', 'expenses', 'payments', 'activity']) d[k] = d[k].filter((r) => !gone.has(r.group_id));
      }
      if (this.table === 'expenses') rows.forEach((e) => log({ group_id: e.group_id, kind: 'expense_deleted', expense_id: e.id, summary: e.description, amount: e.amount, currency: e.currency }));
      save();
      return { data: rows, error: null };
    }
    rows = [...rows].sort((a, b) => {
      for (const { col, asc } of this.orders) {
        const c = a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0;
        if (c) return asc ? c : -c;
      }
      return 0;
    });
    rows = rows.slice(this.from, Math.min(this.to + 1, this.from + MAX_ROWS));
    const out = rows.map((r) => embed(this.table, r));
    if (this.one) return out.length ? { data: out[0], error: null } : { data: null, error: this.one === 'single' ? { message: 'No rows' } : null };
    return { data: out, error: null };
  }
}

const RPC: Record<string, (a: any) => any> = {
  save_expense(a) {
    const d = load();
    if (!isMember(a.p_group)) throw new Error('Not a member of this group');
    const total = a.p_splits.reduce((s: number, x: Row) => s + Math.round(x.owed * 100), 0);
    if (total !== Math.round(a.p_amount * 100)) throw new Error(`Splits add up to ${total / 100} but the expense is ${a.p_amount}`);
    const fields = {
      group_id: a.p_group, description: a.p_description, amount: a.p_amount, currency: a.p_currency, paid_by: a.p_paid_by,
      spent_on: a.p_spent_on, category: a.p_category, split_type: a.p_split_type, split_meta: a.p_split_meta,
      receipt_path: a.p_receipt_path, notes: a.p_notes, updated_at: now(),
    };
    let id = a.p_id;
    if (id) {
      Object.assign(d.expenses.find((e) => e.id === id)!, fields);
      d.expense_splits = d.expense_splits.filter((s) => s.expense_id !== id);
    } else {
      id = uid();
      d.expenses.push({ id, ...fields, created_by: me(), created_at: fields.updated_at });
      d.group_members.filter((m) => m.group_id === a.p_group).forEach((m) => { m.archived_at = null; });
    }
    a.p_splits.filter((s: Row) => s.owed > 0).forEach((s: Row) => d.expense_splits.push({ expense_id: id, ...s }));
    log({ group_id: a.p_group, kind: a.p_id ? 'expense_edited' : 'expense_added', expense_id: id, summary: a.p_description, amount: a.p_amount, currency: a.p_currency });
    return id;
  },
  add_members(a) {
    const d = load();
    const add = (u: string) => {
      if (isMember(a.g, u)) return;
      d.group_members.push({ group_id: a.g, user_id: u, archived_at: null });
      log({ group_id: a.g, kind: 'member_joined', summary: `${profile(me()!)!.full_name} added ${profile(u)!.full_name}` });
    };
    a.user_ids.forEach(add);
    for (const e of a.emails) {
      const p = d.profiles.find((x) => x.email.toLowerCase() === e.toLowerCase());
      if (p) add(p.id); else d.group_invites.push({ group_id: a.g, email: e, invited_by: me() });
    }
  },
  set_group_archived(a) { load().group_members.find((m) => m.group_id === a.g && m.user_id === me())!.archived_at = a.archived ? now() : null; },
  reset_invite(a) { return (load().groups.find((g) => g.id === a.g)!.invite_code = uid().replace(/-/g, '').slice(0, 12)); },
  preview_invite(a) {
    const d = load();
    return d.groups.filter((g) => g.invite_code === a.code).map((g) => ({ ...g, member_count: d.group_members.filter((m) => m.group_id === g.id).length }));
  },
  join_group(a) {
    const g = load().groups.find((x) => x.invite_code === a.code);
    if (!g) throw new Error('Invite link is invalid or expired');
    if (!isMember(g.id)) load().group_members.push({ group_id: g.id, user_id: me(), archived_at: null });
    return g.id;
  },
};

const files = new Map<string, string>();

export function fakeClient(): any {
  if (typeof window !== 'undefined') (window as any).__payshareFake = FAKE_MARKER;
  return {
    auth: {
      async getUser() {
        const p = profile(me() ?? '');
        return { data: { user: p ? { id: p.id, email: p.email, user_metadata: {} } : null }, error: null };
      },
      async signOut() { load().session = []; save(); return { error: null }; },
      async signInWithOtp() { return { error: null }; },
      async signInWithOAuth() { return { error: { message: 'Google sign-in needs a real Supabase project' } }; },
    },
    from: (t: string) => new Query(t),
    async rpc(name: string, args: Row) {
      await new Promise((r) => setTimeout(r, 15));
      try { const data = RPC[name](args) ?? null; save(); return { data, error: null }; } catch (e) { return err((e as Error).message); }
    },
    storage: {
      from: () => ({
        async upload(path: string, blob: Blob) { files.set(path, URL.createObjectURL(blob)); return { error: null }; },
        async createSignedUrl(path: string) { return { data: files.has(path) ? { signedUrl: files.get(path) } : null }; },
        async list() { return { data: [] }; },
        async remove() { return { error: null }; },
      }),
    },
  };
}
