// Who can read and write what, checked against real Postgres. Start it with supabase/tests/run.sh.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

if (!process.env.PGHOST?.startsWith('/tmp/')) throw new Error('Run this through supabase/tests/run.sh, which makes its own database');
const env = { PATH: process.env.PATH, PGHOST: process.env.PGHOST, PGUSER: 'postgres' } as unknown as NodeJS.ProcessEnv;
const file = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
/** schema.sql as it was on main before hardening.sql existed */
const original = () => execFileSync('git', ['show', '6847b9f:supabase/schema.sql'], { encoding: 'utf8' });

const VARIANTS: Record<string, () => string[]> = process.env.VARIANTS === 'before'
  ? { 'before hardening': () => [file('stub.sql'), original()] }
  : {
      'new project': () => [file('stub.sql'), file('../schema.sql')],
      'new project, older Supabase defaults': () => [file('stub.sql'), file('open-grants.sql'), file('../schema.sql')],
      'existing database, hardening.sql run twice': () => [file('stub.sql'), file('open-grants.sql'), original(), file('../hardening.sql'), file('../hardening.sql')],
    };

for (const [variant, scripts] of Object.entries(VARIANTS)) describe(variant, () => {
  const db = `t_${randomUUID().slice(0, 8)}`;
  const psql = (input: string, d = db) => {
    const r = spawnSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', d], { input, env, encoding: 'utf8' });
    return { ok: r.status === 0, out: r.stdout.trim(), err: r.stderr.trim() };
  };
  const admin = (sql: string) => { const r = psql(sql); assert.ok(r.ok, r.err); return r.out; };
  /** Run SQL the way the API does: as the API's role, with this person's id in the token. */
  const as = (who: string | null, sql: string) => {
    const r = psql(`begin; set local role ${who ? 'authenticated' : 'anon'}; set local request.jwt.claims = '${JSON.stringify(who ? { sub: who } : {})}'; ${sql}; commit;`);
    return r;
  };
  const can = (who: string | null, sql: string) => { const r = as(who, sql); assert.ok(r.ok, r.err); return r.out; };
  /** Refused outright, or the row is simply not there to touch. */
  const cannot = (who: string | null, sql: string, why: string) => { const r = as(who, sql); assert.doesNotMatch(r.err, /syntax error|does not exist|invalid input|not-null/, why); assert.ok(!r.ok || r.out === '' || r.out === '0', `${why}: got "${r.out}"`); };

  // ana made the group, ben is in it, cat is a stranger with her own group, dee joined and left
  const [ana, ben, cat, dee] = Array.from({ length: 4 }, () => randomUUID());
  const G = randomUUID(), H = randomUUID();
  let E = '', old = '';
  const save = (o: { id?: string; group?: string; amount?: number; payer?: string; splits: [string, number][] }) =>
    `select save_expense(${o.id ? `'${o.id}'` : 'null'}, '${o.group ?? G}', 'Dinner', ${o.amount ?? 30}, 'CAD', '${o.payer ?? ana}', current_date, 'food', 'exact', '{}', null, null, '${JSON.stringify(o.splits.map(([user_id, owed]) => ({ user_id, owed })))}')`;

  // Built once, up front, so a broken script fails loudly
  psql(`create database ${db}`, 'postgres');
  for (const s of scripts()) admin(s);
  admin([['ana', ana], ['ben', ben], ['cat', cat], ['dee', dee]].map(([n, id]) => `insert into auth.users (id, email, raw_user_meta_data) values ('${id}', '${n}@example.com', '{"full_name":"${n}"}')`).join(';'));
  can(ana, `insert into groups (id, name, created_by) values ('${G}', 'Cabin', '${ana}') returning id`);
  can(cat, `insert into groups (id, name, created_by) values ('${H}', 'Other', '${cat}') returning id`);
  old = can(ana, `select invite_code from groups where id = '${G}'`);
  for (const u of [ben, dee]) can(u, `select join_group('${old}')`);
  E = can(ana, save({ splits: [[ana, 10], [ben, 10], [dee, 10]] }));
  can(ben, `insert into comments (expense_id, user_id, body) values ('${E}', '${ben}', 'hello')`);
  can(ana, `insert into payments (group_id, from_user, to_user, amount, created_by) values ('${G}', '${ben}', '${ana}', 5, '${ana}')`);
  can(ana, `select add_members('${G}', '{}', '{new@example.com}')`);
  can(ana, `update profiles set payment_handles = '{"etransfer":"ana@example.com"}' where id = '${ana}'`);
  can(ana, `insert into storage.objects (bucket_id, name) values ('receipts', '${G}/r.jpg')`);
  can(dee, `delete from group_members where group_id = '${G}' and user_id = '${dee}'`);

  const READS: [string, string][] = [
    ['groups', `select count(*) from groups where id = '${G}'`],
    ['members', `select count(*) from group_members where group_id = '${G}'`],
    ['expenses', `select count(*) from expenses where group_id = '${G}'`],
    ['shares', `select count(*) from expense_splits where expense_id = '${E}'`],
    ['payments', `select count(*) from payments where group_id = '${G}'`],
    ['comments', `select count(*) from comments where expense_id = '${E}'`],
    ['activity', `select count(*) from activity where group_id = '${G}'`],
    ['email invites', `select count(*) from group_invites where group_id = '${G}'`],
    ['receipt photos', `select count(*) from storage.objects where name = '${G}/r.jpg'`],
    ['payment handles', `select count(*) from profiles where id = '${ana}' and payment_handles <> '{}'`],
  ];
  for (const [what, sql] of READS) {
    test(`${what}: members can read, strangers, people who left and signed-out visitors can't`, () => {
      assert.ok(Number(can(ben, sql)) > 0, 'a member sees it');
      for (const [n, u] of [['a stranger', cat], ['someone who left', dee], ['a signed-out visitor', null]] as const) cannot(u, sql, `${n} reads ${what}`);
    });
  }

  const WRITES: [string, (me: string) => string][] = [
    ['rename the group', () => `with x as (update groups set name = 'mine' where id = '${G}' returning 1) select count(*) from x`],
    ['delete the group', () => `with x as (delete from groups where id = '${G}' returning 1) select count(*) from x`],
    ['add themselves as a member', (me) => `insert into group_members (group_id, user_id) values ('${G}', '${me}') returning 1`],
    ['add an expense', (me) => save({ payer: ana, splits: [[me, 30]] })],
    ['change an expense', (me) => save({ id: E, payer: ana, splits: [[me, 30]] })],
    ['pull an expense into their own group', (me) => save({ id: E, group: H, payer: me, splits: [[me, 30]] })],
    ['insert an expense directly', (me) => `insert into expenses (group_id, description, amount, paid_by, created_by) values ('${G}', 'x', 1, '${me}', '${me}') returning 1`],
    ['insert a share directly', (me) => `insert into expense_splits values ('${E}', '${me}', 5) returning 1`],
    ['change a share directly', () => `with x as (update expense_splits set owed = 0 where expense_id = '${E}' returning 1) select count(*) from x`],
    ['delete an expense', () => `with x as (delete from expenses where id = '${E}' returning 1) select count(*) from x`],
    ['record a payment', (me) => `insert into payments (group_id, from_user, to_user, amount, created_by) values ('${G}', '${ana}', '${ben}', 5, '${me}') returning 1`],
    ['delete a payment', () => `with x as (delete from payments where group_id = '${G}' returning 1) select count(*) from x`],
    ['comment', (me) => `insert into comments (expense_id, user_id, body) values ('${E}', '${me}', 'x') returning 1`],
    ['write activity', (me) => `insert into activity (group_id, actor, kind, summary) values ('${G}', '${me}', 'comment', 'x') returning 1`],
    ['invite by email', () => `select add_members('${G}', '{}', '{x@example.com}'); select 1`],
    ['cancel an email invite', () => `with x as (delete from group_invites where group_id = '${G}' returning 1) select count(*) from x`],
    ['replace the invite link', () => `select reset_invite('${G}')`],
    ['archive it', () => `select set_group_archived('${G}', true); select 1`],
    ['upload a receipt', () => `insert into storage.objects (bucket_id, name) values ('receipts', '${G}/x.jpg') returning 1`],
    ['delete a receipt', () => `with x as (delete from storage.objects where name = '${G}/r.jpg' returning 1) select count(*) from x`],
    ['change someone’s payment handles', () => `with x as (update profiles set payment_handles = '{"etransfer":"thief@example.com"}' where id = '${ana}' returning 1) select count(*) from x`],
  ];
  for (const [what, sql] of WRITES) {
    test(`strangers, people who left and signed-out visitors can't ${what}`, () => {
      cannot(cat, sql(cat), `a stranger can ${what}`);
      cannot(dee, sql(dee), `someone who left can ${what}`);
      cannot(null, sql(ana), `a signed-out visitor can ${what}`);
    });
  }

  test('nothing above changed anything', () => {
    assert.equal(admin(`select name from groups where id = '${G}'`), 'Cabin');
    assert.equal(admin(`select count(*) || ',' || sum(owed) from expense_splits where expense_id = '${E}'`), '3,30.00');
    assert.equal(admin(`select count(*) from payments where group_id = '${G}'`), '1');
  });

  test('an old invite link stops working once it is replaced', () => {
    const fresh = can(ben, `select reset_invite('${G}')`);
    assert.notEqual(fresh, old);
    assert.equal(can(null, `select count(*) from preview_invite('${old}')`), '0');
    const r = as(cat, `select join_group('${old}')`);
    assert.ok(!r.ok && /invalid or expired/.test(r.err));
    assert.equal(can(null, `select name from preview_invite('${fresh}')`), 'Cabin');
    assert.equal(can(null, `select count(*) from preview_invite('')`), '0');
    cannot(null, `select join_group('${fresh}')`, 'a signed-out visitor joins');
  });

  test('comments are signed by whoever wrote them, and only they can delete one', () => {
    cannot(ben, `insert into comments (expense_id, user_id, body) values ('${E}', '${ana}', 'forged') returning 1`, 'ben comments as ana');
    cannot(ana, `with x as (delete from comments where user_id = '${ben}' returning 1) select count(*) from x`, 'ana deletes ben’s comment');
  });

  // ───────── what hardening.sql fixes ─────────
  test('a member can’t make themselves the owner, or choose the invite code', (t) => {
    t.after(() => admin(`update groups set created_by = '${ana}' where id = '${G}'`));
    cannot(ben, `update groups set created_by = '${ben}' where id = '${G}' returning 1`, 'ben takes over the group');
    cannot(ben, `update groups set invite_code = 'guessme' where id = '${G}' returning 1`, 'ben picks the invite code');
    assert.equal(can(ben, `update groups set name = 'Cabin', simplify_debts = false where id = '${G}' returning 1`), '1', 'settings still save');
  });

  test('nobody can take over someone else’s email address, which is how people get added', () => {
    cannot(cat, `update profiles set email = 'new@example.com' where id = '${cat}' returning 1`, 'cat changes her email to one she doesn’t own');
    assert.equal(can(cat, `update profiles set full_name = 'Cat', payment_handles = '{}' where id = '${cat}' returning 1`), '1', 'name and handles still save');
  });

  test('shares must add up to the cent, and none can be negative', () => {
    cannot(ana, save({ amount: 30, splits: [[ana, 15], [ben, 14.99]] }), 'a cent goes missing');
    cannot(ana, save({ amount: 30, splits: [[ana, 50], [ben, -20]] }), 'a negative share');
    cannot(ana, save({ amount: 30, splits: [] }), 'no shares');
    assert.match(can(ana, save({ amount: 10, splits: [[ana, 3.34], [ben, 6.66]] })), /^[0-9a-f-]{36}$/);
  });

  test('expenses and payments can’t name people outside the group', () => {
    cannot(ana, save({ splits: [[ana, 15], [cat, 15]] }), 'a stranger is given a share');
    cannot(ana, `insert into payments (group_id, from_user, to_user, amount, created_by) values ('${G}', '${cat}', '${ana}', 5, '${ana}') returning 1`, 'a stranger is recorded as paying');
    assert.equal(admin(`select count(*) from activity where summary like '%cat%' and group_id = '${G}'`), '0', 'and the feed doesn’t reveal their name');
  });

  test('people who left can still be settled with, and their old expenses still edited', () => {
    assert.equal(can(ana, `insert into payments (group_id, from_user, to_user, amount, created_by) values ('${G}', '${dee}', '${ana}', 10, '${ana}') returning 1`), '1');
    assert.equal(can(ana, save({ id: E, splits: [[ana, 5], [ben, 15], [dee, 10]] })), E);
    admin(`update expenses set paid_by = '${dee}' where id = '${E}'`);
    assert.equal(can(ana, save({ id: E, payer: dee, splits: [[ana, 5], [ben, 15], [dee, 10]] })), E);
    cannot(ana, save({ payer: dee, splits: [[ana, 30]] }), 'a new expense paid by someone who left');
  });

  test('someone signing up with an invited email lands in the group', () => {
    const eve = randomUUID();
    admin(`insert into auth.users (id, email) values ('${eve}', 'New@Example.com')`);
    assert.equal(can(eve, `select count(*) from groups where id = '${G}'`), '1');
  });

  test('whoever made a group loses it when they leave, and can’t delete it from outside', () => {
    can(ana, `delete from group_members where group_id = '${G}' and user_id = '${ana}'`);
    cannot(ana, `select count(*) from groups where id = '${G}'`, 'ana still reads the group and its invite code');
    cannot(ana, `with x as (delete from groups where id = '${G}' returning 1) select count(*) from x`, 'ana deletes it for everyone');
  });
  test('a member who made the group can delete it, expenses and all', () => {
    can(cat, save({ group: H, payer: cat, splits: [[cat, 30]] }));
    assert.equal(can(cat, `delete from groups where id = '${H}' returning 1`), '1');
    assert.equal(admin(`select count(*) from expenses where group_id = '${H}'`), '0');
  });
});
