'use client';

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useApp } from '@/components/app-context';
import { ActivityList } from '@/components/activity-list';
import { Avatar, AvatarStack, Empty, Icon, Money, Segmented, Sheet, Spinner, Toggle, useToast } from '@/components/ui';
import { addMembers, cancelInvite, deleteGroup, firstName, getActivity, setArchived } from '@/lib/data';
import { PeoplePicker, pickedCount, type Picked } from '@/components/people-picker';
import { CURRENCIES, formatMoney, netBalances, toCents, type Debt } from '@/lib/money';
import { COVERS, GROUP_EMOJI, categoryEmoji, coverClass, type Activity, type Expense, type Group, type Payment } from '@/lib/types';

export default function GroupPage() {
  return <Suspense fallback={<Spinner />}><GroupView /></Suspense>;
}

type Tab = 'expenses' | 'balances' | 'activity';

function GroupView() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const { me, groups, expenses, payments, debtsByGroup, loading, openComposer, openSettle, refresh } = useApp();
  const toast = useToast();
  const group = groups.find((g) => g.id === id);
  const [tab, setTab] = useState<Tab>('expenses');
  const [showInvite, setShowInvite] = useState(params.get('invite') === '1');
  const [showSettings, setShowSettings] = useState(false);

  const gExpenses = useMemo(() => expenses.filter((e) => e.group_id === id), [expenses, id]);
  const gPayments = useMemo(() => payments.filter((p) => p.group_id === id), [payments, id]);
  const debts = debtsByGroup.get(id) ?? [];

  if (loading) return <Spinner />;
  if (!group) {
    return <Empty emoji="🔍" title="Group not found" body="It may have been deleted, or you left it."><Link href="/home" className="btn-soft">Back to home</Link></Empty>;
  }

  const myDebts = debts.filter((d) => d.from === me.id || d.to === me.id);

  return (
    <div className="lg:grid lg:grid-cols-[1fr_320px] lg:gap-8 lg:px-10 lg:pt-8">
      <div className="min-w-0">
        {group.archived && (
          <div className="flex items-center gap-3 bg-ink text-white px-5 py-3 lg:rounded-2xl lg:mb-3">
            <Icon name="archive" size={20} />
            <p className="flex-1 text-[14px]">You archived this group.</p>
            <button className="h-8 px-3.5 rounded-full bg-white text-ink text-[13px] font-semibold shrink-0"
              onClick={async () => { try { await setArchived(supabaseBrowser(), group.id, false); await refresh(); toast('Group unarchived'); } catch (e) { toast((e as Error).message); } }}>
              Unarchive
            </button>
          </div>
        )}
        {/* Cover */}
        <section className={`${coverClass[group.color]} lg:rounded-tile px-5 lg:px-8 pt-5 pb-6`}>
          <div className="flex items-center justify-between">
            <Link href="/home" className="lg:invisible inline-flex items-center -ml-1.5 text-[17px] text-ink/70"><Icon name="back" size={22} /> Home</Link>
            <div className="flex gap-2">
              <button onClick={() => setShowInvite(true)} aria-label="Add people" className="h-9 px-3.5 rounded-full bg-white/70 backdrop-blur text-[14px] font-medium flex items-center gap-1.5"><Icon name="plus" size={17} />Add people</button>
              <button onClick={() => setShowSettings(true)} aria-label="Group settings" className="h-9 w-9 rounded-full bg-white/70 backdrop-blur grid place-items-center"><Icon name="gear" size={19} /></button>
            </div>
          </div>
          <div className="text-[56px] mt-3 leading-none">{group.emoji}</div>
          <h1 className="mt-3 text-[30px] lg:text-[34px] font-bold tracking-tight leading-tight">{group.name}</h1>
          <div className="mt-2 flex items-center gap-3">
            <AvatarStack people={group.members} max={6} size={32} />
            <span className="text-[14px] text-ink/60">
              {group.members.length} {group.members.length === 1 ? 'person' : 'people'}
              {group.invites.length > 0 && <>, {group.invites.length} invited</>}
            </span>
          </div>
          <MyLine me={me.id} debts={myDebts} people={group.members} />
          <div className="mt-5 flex gap-2">
            <button className="btn-ink" onClick={() => openComposer({ groupId: id })}><Icon name="plus" size={18} stroke={2.2} />Add expense</button>
            <button className="btn bg-white/80 text-ink" onClick={() => openSettle({ groupId: id })}>Settle up</button>
          </div>
        </section>

        <div className="px-5 lg:px-0 mt-5">
          <div className="lg:hidden">
            <Segmented label="View" value={tab} onChange={setTab}
              options={[{ value: 'expenses', label: 'Expenses' }, { value: 'balances', label: 'Balances' }, { value: 'activity', label: 'Activity' }]} />
          </div>
          <div className="hidden lg:block w-72">
            <Segmented label="View" value={tab === 'balances' ? 'expenses' : tab} onChange={(v) => setTab(v as Tab)}
              options={[{ value: 'expenses', label: 'Expenses' }, { value: 'activity', label: 'Activity' }]} />
          </div>

          <div className="mt-4">
            {tab === 'expenses' && <Feed group={group} expenses={gExpenses} payments={gPayments} />}
            {tab === 'balances' && <div className="lg:hidden"><Balances group={group} debts={debts} expenses={gExpenses} payments={gPayments} /></div>}
            {tab === 'activity' && <GroupActivity id={id} />}
          </div>
        </div>
      </div>

      {/* Desktop right column, like Splitwise */}
      <aside className="hidden lg:block">
        <div className="sticky top-8">
          <Balances group={group} debts={debts} expenses={gExpenses} payments={gPayments} />
        </div>
      </aside>

      <InviteSheet open={showInvite} onClose={() => setShowInvite(false)} group={group} />
      {showSettings && <SettingsSheet onClose={() => setShowSettings(false)} group={group} />}
    </div>
  );
}

function MyLine({ me, debts, people }: { me: string; debts: Debt[]; people: Group['members'] }) {
  if (debts.length === 0) return <p className="mt-3 text-[15px] text-ink/70">You’re settled up in this group.</p>;
  return (
    <div className="mt-3 space-y-0.5">
      {debts.slice(0, 3).map((d, i) => {
        const other = people.find((p) => p.id === (d.from === me ? d.to : d.from));
        return (
          <p key={i} className={`text-[15px] ${d.to === me ? 'text-owed' : 'text-owe'}`}>
            {d.to === me ? <>{firstName(other)} owes you </> : <>You owe {firstName(other)} </>}
            <span className="num font-semibold">{formatMoney(d.amount, d.currency)}</span>
          </p>
        );
      })}
      {debts.length > 3 && <p className="caption">and {debts.length - 3} more</p>}
    </div>
  );
}

type FeedItem = { kind: 'expense'; date: string; at: string; e: Expense } | { kind: 'payment'; date: string; at: string; p: Payment };

function Feed({ group, expenses, payments }: { group: Group; expenses: Expense[]; payments: Payment[] }) {
  const { me, people, openComposer } = useApp();
  const items: FeedItem[] = [
    ...expenses.map((e) => ({ kind: 'expense' as const, date: e.spent_on, at: e.created_at, e })),
    ...payments.map((p) => ({ kind: 'payment' as const, date: p.paid_on, at: p.created_at, p })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));

  if (items.length === 0) {
    return (
      <div className="bg-white rounded-tile">
        <Empty emoji="🧾" title="No expenses yet" body="Add the first one. Everyone in the group sees it right away.">
          <button className="btn-ink" onClick={() => openComposer({ groupId: group.id })}>Add expense</button>
        </Empty>
      </div>
    );
  }

  const months = new Map<string, FeedItem[]>();
  for (const it of items) {
    const key = new Date(it.date + 'T12:00:00').toLocaleDateString('en-CA', { month: 'long', year: 'numeric' });
    if (!months.has(key)) months.set(key, []);
    months.get(key)!.push(it);
  }

  return (
    <div className="space-y-2">
      {[...months].map(([month, list]) => (
        <section key={month}>
          <h3 className="section-title px-1 pt-3">{month}</h3>
          <div className="list">
            {list.map((it) => it.kind === 'expense' ? (
              <ExpenseRow key={it.e.id} e={it.e} me={me.id} payerName={it.e.paid_by === me.id ? 'You' : firstName(people.get(it.e.paid_by))} />
            ) : (
              <div key={it.p.id} className="list-row">
                <DateChip iso={it.p.paid_on} />
                <span className="h-10 w-10 rounded-xl bg-cover-moss grid place-items-center text-[20px]">💸</span>
                <p className="flex-1 min-w-0 text-[15px]">
                  {it.p.from_user === me.id ? 'You' : firstName(people.get(it.p.from_user))} paid {it.p.to_user === me.id ? 'you' : firstName(people.get(it.p.to_user))}{' '}
                  <span className="num font-semibold">{formatMoney(toCents(it.p.amount), it.p.currency)}</span>
                </p>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function DateChip({ iso }: { iso: string }) {
  const d = new Date(iso + 'T12:00:00');
  return (
    <div className="w-9 text-center leading-none shrink-0">
      <p className="text-[11px] text-sub">{d.toLocaleDateString('en-CA', { month: 'short' })}</p>
      <p className="num text-[18px] font-semibold mt-0.5">{d.getDate()}</p>
    </div>
  );
}

function ExpenseRow({ e, me, payerName }: { e: Expense; me: string; payerName: string }) {
  const total = toCents(e.amount);
  const mine = toCents(e.splits.find((s) => s.user_id === me)?.owed ?? 0);
  let label = 'not involved', cents = 0, tone = 'text-sub';
  if (e.paid_by === me) { cents = total - mine; label = cents > 0 ? 'you lent' : 'you paid for yourself'; tone = cents > 0 ? 'text-owed' : 'text-sub'; }
  else if (mine > 0) { cents = mine; label = 'you borrowed'; tone = 'text-owe'; }

  return (
    <Link href={`/groups/${e.group_id}/expenses/${e.id}`} className="list-row hover:bg-fill/40">
      <DateChip iso={e.spent_on} />
      <span className="h-10 w-10 rounded-xl bg-fill grid place-items-center text-[20px] shrink-0">{categoryEmoji(e.category)}</span>
      <div className="flex-1 min-w-0">
        <p className="text-[16px] font-medium truncate">{e.description}{e.receipt_path && <span className="ml-1.5 text-sub text-[13px]" aria-label="has receipt">📎</span>}</p>
        <p className="caption truncate">{payerName} paid <span className="num">{formatMoney(total, e.currency)}</span></p>
      </div>
      <div className={`text-right shrink-0 ${tone}`}>
        <p className="text-[12px]">{label}</p>
        {cents > 0 && <p className="num text-[15px] font-semibold">{formatMoney(cents, e.currency)}</p>}
      </div>
    </Link>
  );
}

function Balances({ group, debts, expenses, payments }: { group: Group; debts: Debt[]; expenses: Expense[]; payments: Payment[] }) {
  const { me, openSettle } = useApp();
  const net = netBalances(expenses, payments);
  const person = (id: string) => group.members.find((m) => m.id === id);
  const name = (id: string) => (id === me.id ? 'You' : firstName(person(id)));

  return (
    <div className="space-y-6">
      <section>
        <h3 className="section-title px-1 pt-0">Group balances</h3>
        <div className="list">
          {group.members.map((m) => {
            const rows = [...net].map(([c, map]) => ({ c, v: map.get(m.id) ?? 0 })).filter((x) => x.v !== 0);
            return (
              <div key={m.id} className="list-row">
                <Avatar p={m} size={34} />
                <div className="flex-1 min-w-0">
                  <p className="text-[15px] font-medium truncate">{m.id === me.id ? 'You' : m.full_name}</p>
                  {rows.length === 0 ? <p className="caption">settled up</p> : rows.map((x) => (
                    <p key={x.c} className={`text-[13px] ${x.v > 0 ? 'text-owed' : 'text-owe'}`}>
                      {x.v > 0 ? 'gets back' : 'owes'} <Money cents={Math.abs(x.v)} currency={x.c} tone="plain" className="font-semibold" />
                    </p>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h3 className="section-title px-1 pt-0">{group.simplify_debts ? 'Suggested payments' : 'Who owes whom'}</h3>
        {debts.length === 0 ? (
          <div className="list"><p className="list-row caption">Nobody owes anything. 🙌</p></div>
        ) : (
          <div className="list">
            {debts.map((d, i) => {
              const mine = d.from === me.id || d.to === me.id;
              return (
                <div key={i} className="list-row">
                  <p className="flex-1 text-[15px]">
                    <span className={mine ? 'font-semibold' : ''}>{name(d.from)}</span> {d.from === me.id ? 'owe' : 'owes'} <span className={mine ? 'font-semibold' : ''}>{d.to === me.id ? 'you' : name(d.to)}</span>
                    <br /><span className={`num font-semibold ${d.to === me.id ? 'text-owed' : d.from === me.id ? 'text-owe' : ''}`}>{formatMoney(d.amount, d.currency)}</span>
                  </p>
                  <button onClick={() => openSettle({ groupId: group.id, debt: d })} className="h-8 px-3.5 rounded-full bg-fill text-[13px] font-semibold">Settle</button>
                </div>
              );
            })}
          </div>
        )}
        {group.simplify_debts && debts.length > 0 && <p className="caption px-1 mt-2">Debts are simplified so the group settles in as few payments as possible.</p>}
      </section>
    </div>
  );
}

function GroupActivity({ id }: { id: string }) {
  const [items, setItems] = useState<Activity[] | null>(null);
  const { expenses } = useApp();
  useEffect(() => { getActivity(supabaseBrowser(), id).then(setItems).catch(() => setItems([])); }, [id, expenses]);
  if (!items) return <Spinner />;
  return <ActivityList items={items} showGroup={false} />;
}

function InviteSheet({ open, onClose, group }: { open: boolean; onClose: () => void; group: Group }) {
  const toast = useToast();
  const { refresh } = useApp();
  const sb = supabaseBrowser();
  const [origin, setOrigin] = useState('');
  const [picked, setPicked] = useState<Picked>({ userIds: [], emails: [] });
  const [adding, setAdding] = useState(false);
  useEffect(() => setOrigin(window.location.origin), []);
  const link = `${origin}/join/${group.invite_code}`;
  const n = pickedCount(picked);

  async function add() {
    setAdding(true);
    try {
      await addMembers(sb, group.id, picked);
      await refresh();
      toast(n === 1 ? 'Added to the group' : `${n} people added`);
      setPicked({ userIds: [], emails: [] });
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setAdding(false);
    }
  }
  async function cancel(email: string) {
    try { await cancelInvite(sb, group.id, email); await refresh(); toast('Invite cancelled'); } catch (e) { toast((e as Error).message); }
  }
  async function share() {
    if (navigator.share) {
      try { await navigator.share({ title: `Join ${group.name} on payshare`, url: link }); return; } catch { /* cancelled */ }
    }
    await navigator.clipboard.writeText(link);
    toast('Link copied');
  }
  async function reset() {
    const { error } = await sb.rpc('reset_invite', { g: group.id });
    if (error) return toast(error.message);
    await refresh();
    toast('New link created. The old one no longer works');
  }

  return (
    <Sheet open={open} onClose={onClose} title="Add people">
      <p className="section-title px-1 pt-3">Add friends or emails</p>
      <PeoplePicker value={picked} onChange={setPicked} exclude={group.members.map((m) => m.id)} excludeEmails={group.invites} />
      <button className="btn-ink w-full h-12 mt-4" onClick={add} disabled={adding || n === 0}>
        {adding ? 'Adding…' : n === 0 ? 'Add to group' : `Add ${n} to ${group.name}`}
      </button>

      {group.invites.length > 0 && (
        <>
          <p className="section-title px-1">Waiting to sign up</p>
          <div className="list">
            {group.invites.map((e) => (
              <div key={e} className="list-row">
                <span className="h-9 w-9 rounded-full bg-fill grid place-items-center text-[15px]">✉️</span>
                <span className="flex-1 min-w-0 truncate text-[15px]">{e}</span>
                <button className="text-[14px] text-owe" onClick={() => cancel(e)}>Cancel</button>
              </div>
            ))}
          </div>
          <p className="caption px-1 mt-2">They’ll join automatically the first time they sign in with that email.</p>
        </>
      )}

      <p className="section-title px-1">Or share a link</p>
      <div className="flex items-center gap-2 bg-white rounded-xl pl-4 pr-1.5 h-12">
        <span className="flex-1 truncate text-[15px] text-ink/70">{link.replace(/^https?:\/\//, '')}</span>
        <button className="h-9 px-4 rounded-full bg-fill text-[14px] font-semibold" onClick={share}>Share</button>
      </div>
      <button className="w-full mt-3 text-[14px] text-ink/50" onClick={reset}>Create a new link and turn off this one</button>
    </Sheet>
  );
}

function SettingsSheet({ onClose, group }: { onClose: () => void; group: Group }) {
  const { me, refresh, debtsByGroup } = useApp();
  const router = useRouter();
  const toast = useToast();
  const sb = supabaseBrowser();
  const [name, setName] = useState(group.name);
  const [emoji, setEmoji] = useState(group.emoji);
  const [color, setColor] = useState(group.color);
  const [currency, setCurrency] = useState(group.default_currency);
  const [simplify, setSimplify] = useState(group.simplify_debts);
  const [confirm, setConfirm] = useState<'leave' | 'delete' | null>(null);

  async function save() {
    const { error } = await sb.from('groups').update({ name: name.trim() || group.name, emoji, color, default_currency: currency, simplify_debts: simplify }).eq('id', group.id);
    if (error) return toast(error.message);
    await refresh();
    toast('Group saved');
    onClose();
  }
  const owesOrOwed = (debtsByGroup.get(group.id) ?? []).some((d) => d.from === me.id || d.to === me.id);

  async function toggleArchive() {
    try {
      await setArchived(sb, group.id, !group.archived);
      await refresh();
      toast(group.archived ? 'Group unarchived' : 'Group archived');
      onClose();
      if (!group.archived) router.push('/home');
    } catch (e) {
      toast((e as Error).message);
    }
  }

  async function leave() {
    const { error } = await sb.from('group_members').delete().eq('group_id', group.id).eq('user_id', me.id);
    if (error) return toast(error.message);
    await refresh();
    router.push('/home');
    toast('You left the group');
  }
  async function remove() {
    try {
      await deleteGroup(sb, group.id);
      router.push('/home');
      await refresh();
      toast('Group deleted');
    } catch (e) {
      toast((e as Error).message);
    }
  }

  return (
    <Sheet open onClose={onClose} title="Group settings" action={<button onClick={save} className="text-[17px] font-semibold">Save</button>}>
      <input className="field bg-white h-12 mt-2 text-[17px] font-semibold" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Group name" />
      <p className="section-title px-1">Icon</p>
      <div className="grid grid-cols-8 gap-2">
        {GROUP_EMOJI.map((em) => (
          <button key={em} type="button" onClick={() => setEmoji(em)} aria-pressed={emoji === em}
            className={`aspect-square rounded-xl text-[20px] grid place-items-center ${emoji === em ? 'bg-ink' : 'bg-white'}`}>{em}</button>
        ))}
      </div>
      <p className="section-title px-1">Cover</p>
      <div className="flex gap-3">
        {COVERS.map((c) => (
          <button key={c} type="button" onClick={() => setColor(c)} aria-label={c} aria-pressed={color === c}
            className={`h-9 w-9 rounded-full ${coverClass[c]} ${color === c ? 'ring-2 ring-offset-2 ring-offset-canvas ring-ink' : ''}`} />
        ))}
      </div>
      <p className="section-title px-1">Options</p>
      <div className="list">
        <label className="list-row"><span className="flex-1">Main currency</span>
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="bg-transparent outline-none text-ink/70">
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <div className="list-row">
          <div className="flex-1">
            <p>Simplify debts</p>
            <p className="caption">Settle with fewer payments. A might pay C directly instead of going through B.</p>
          </div>
          <Toggle on={simplify} onChange={setSimplify} label="Simplify debts" />
        </div>
      </div>

      <div className="list mt-6">
        <button className="list-row w-full" onClick={toggleArchive}>
          <Icon name="archive" size={20} className="text-sub" />
          <span className="flex-1 text-left">{group.archived ? 'Unarchive group' : 'Archive group'}</span>
        </button>
      </div>
      <p className="caption px-1 mt-2">
        {group.archived
          ? 'Puts this group back on your Home.'
          : owesOrOwed
            ? 'Hides this group from your Home. You still have an open balance here, and it keeps counting in your totals.'
            : 'Hides this group from your Home, just for you. It comes back if someone adds a new expense.'}
      </p>

      <div className="list mt-6">
        <button className="list-row w-full text-owe" onClick={() => setConfirm('leave')}>Leave group</button>
        {group.created_by === me.id && <button className="list-row w-full text-owe" onClick={() => setConfirm('delete')}>Delete group</button>}
      </div>
      {group.created_by !== me.id && (
        <p className="caption px-1 mt-2">Only {group.members.some((m) => m.id === group.created_by) ? firstName(group.members.find((m) => m.id === group.created_by)) : 'the person who created it'} can delete this group.</p>
      )}
      {confirm && (
        <div className="mt-4 bg-white rounded-2xl p-4 animate-pop">
          <p className="font-semibold">{confirm === 'leave' ? 'Leave this group?' : 'Delete this group for everyone?'}</p>
          <p className="caption mt-1">
            {confirm === 'leave'
              ? owesOrOwed ? 'You still have an open balance here. It stays on the books for everyone else.' : 'You can rejoin later with the invite link.'
              : `Deletes it for all ${group.members.length} members, along with every expense, payment, comment and receipt photo. This can’t be undone.`}
          </p>
          <div className="flex gap-2 mt-3">
            <button className="btn-soft flex-1" onClick={() => setConfirm(null)}>Cancel</button>
            <button className="btn flex-1 bg-owe text-white" onClick={confirm === 'leave' ? leave : remove}>{confirm === 'leave' ? 'Leave' : 'Delete'}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
