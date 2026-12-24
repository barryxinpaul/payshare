'use client';

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useApp } from '@/components/app-context';
import { ActivityList } from '@/components/activity-list';
import { Avatar, AvatarStack, ConfirmDialog, Empty, Icon, Money, Segmented, Sheet, Spinner, Toggle, useToast } from '@/components/ui';
import { addMembers, cancelInvite, deleteGroup, firstName, getActivity, setArchived } from '@/lib/data';
import { NOBODY, PeoplePicker, finalPick, pickedCount, type Picked } from '@/components/people-picker';
import { CURRENCIES, formatMoney, netBalances, toCents, type Debt } from '@/lib/money';
import { COVERS, GROUP_EMOJI, categoryEmoji, coverClass, type Activity, type Expense, type Group, type Payment } from '@/lib/types';

export default function GroupPage() {
  return <Suspense fallback={<Spinner />}><GroupView /></Suspense>;
}

type Tab = 'expenses' | 'balances' | 'activity';

/** Laptops have room for balances beside the list, so they don't need a tab there. */
function useWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const q = window.matchMedia('(min-width: 1024px)');
    const set = () => setWide(q.matches);
    set();
    q.addEventListener('change', set);
    return () => q.removeEventListener('change', set);
  }, []);
  return wide;
}

function GroupView() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const { me, groups, expenses, payments, debtsByGroup, loading, refresh } = useApp();
  const toast = useToast();
  const wide = useWide();
  const group = groups.find((g) => g.id === id);
  const [tab, setTab] = useState<Tab>('expenses');
  const [showInvite, setShowInvite] = useState(params.get('invite') === '1');
  const [showSettings, setShowSettings] = useState(false);

  const gExpenses = useMemo(() => expenses.filter((e) => e.group_id === id), [expenses, id]);
  const gPayments = useMemo(() => payments.filter((p) => p.group_id === id), [payments, id]);
  const debts = debtsByGroup.get(id) ?? [];

  if (loading) return <Spinner />;
  if (!group) {
    return <Empty mood="staring" title="No such group" body="It was deleted, or you left it."><Link href="/home" className="btn-soft">Back home</Link></Empty>;
  }

  const myDebts = debts.filter((d) => d.from === me.id || d.to === me.id).sort((a, b) => Number(b.from === me.id) - Number(a.from === me.id));
  const shownTab = tab === 'balances' && wide ? 'expenses' : tab;

  return (
    <div className="px-5 lg:px-10 max-w-[600px] lg:max-w-[1040px] mx-auto lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-12 lg:pt-12">
      <div className="min-w-0">
        <div className="flex items-center justify-between pt-3 lg:pt-0">
          <Link href="/home" className="lg:invisible inline-flex items-center h-11 -ml-1.5 text-[16px] text-sub"><Icon name="back" size={22} /> Home</Link>
          <div className="flex gap-1 -mr-2">
            <button onClick={() => setShowInvite(true)} className="h-11 px-3 rounded-full text-[15px] font-semibold flex items-center gap-1.5 hover:bg-fill"><Icon name="people" size={19} />Add people</button>
            <button onClick={() => setShowSettings(true)} aria-label="Group settings" className="h-11 w-11 rounded-full grid place-items-center hover:bg-fill"><Icon name="gear" size={20} /></button>
          </div>
        </div>
        {group.archived && (
          <div className="flex items-center gap-3 bg-fill rounded-2xl pl-4 pr-2 py-2 mt-2">
            <Icon name="archive" size={20} />
            <p className="flex-1 text-[15px]">You archived this group.</p>
            <button className="pill bg-white"
              onClick={async () => { try { await setArchived(supabaseBrowser(), group.id, false); await refresh(); toast('Group unarchived'); } catch (e) { toast((e as Error).message); } }}>
              Unarchive
            </button>
          </div>
        )}

        <div className="flex items-center gap-4 mt-3">
          <span className={`w-[72px] h-[72px] rounded-[22px] grid place-items-center text-[36px] shrink-0 ${coverClass[group.color]}`}>{group.emoji}</span>
          <div className="min-w-0">
            <h1 className="title text-[28px] lg:text-[32px] break-words">{group.name}</h1>
            <div className="mt-2 flex items-center gap-2">
              <AvatarStack people={group.members} max={5} size={26} />
              <span className="caption">
                {group.members.length} {group.members.length === 1 ? 'person' : 'people'}{group.invites.length > 0 && <>, {group.invites.length} invited</>}
              </span>
            </div>
          </div>
        </div>

        <MyDebts debts={myDebts} groupId={id} hasExpenses={gExpenses.length > 0} />

        <div className="mt-7">
          <Segmented label="View" value={shownTab} onChange={setTab}
            options={[{ value: 'expenses' as Tab, label: 'Expenses' }, ...(wide ? [] : [{ value: 'balances' as Tab, label: 'Balances' }]), { value: 'activity' as Tab, label: 'Activity' }]} />
          <div className="mt-4">
            {shownTab === 'expenses' && <Feed group={group} expenses={gExpenses} payments={gPayments} />}
            {shownTab === 'balances' && <Balances group={group} debts={debts} expenses={gExpenses} payments={gPayments} />}
            {shownTab === 'activity' && <GroupActivity id={id} />}
          </div>
        </div>
      </div>

      {wide && <aside className="pt-[60px]"><Balances group={group} debts={debts} expenses={gExpenses} payments={gPayments} /></aside>}

      <InviteSheet open={showInvite} onClose={() => setShowInvite(false)} group={group} />
      {showSettings && <SettingsSheet onClose={() => setShowSettings(false)} group={group} />}
    </div>
  );
}

/** What this group means for me, with the button to clear it. */
function MyDebts({ debts, groupId, hasExpenses }: { debts: Debt[]; groupId: string; hasExpenses: boolean }) {
  const { me, people, openSettle } = useApp();
  if (debts.length === 0) return hasExpenses ? <p className="mt-5 text-sub">You’re all square here.</p> : null;
  return (
    <ul className="mt-5 bg-white rounded-2xl px-4" aria-label="Your balance in this group">
      {debts.map((d, i) => {
        const pay = d.from === me.id;
        const other = people.get(pay ? d.to : d.from);
        const name = other ? firstName(other) : 'Former member';
        return (
          <li key={i} className={`flex items-center gap-3 min-h-[62px] ${i ? 'border-t border-hair' : ''}`}>
            <p className="flex-1 min-w-0">
              {pay ? `You owe ${name} ` : `${name} owes you `}
              <span className={`num font-semibold whitespace-nowrap ${pay ? 'text-owe' : ''}`}>{formatMoney(d.amount, d.currency)}</span>
            </p>
            <button onClick={() => openSettle({ groupId, debt: d })} aria-label={`${pay ? 'Pay' : 'Nudge'} ${name} ${formatMoney(d.amount, d.currency)}`}
              className={`pill w-[74px] -mr-1.5 ${pay ? 'bg-marmalade-soft text-marmalade-deep' : 'bg-fill'}`}>{pay ? 'Pay' : 'Nudge'}</button>
          </li>
        );
      })}
    </ul>
  );
}

type FeedItem = { kind: 'expense'; date: string; at: string; e: Expense } | { kind: 'payment'; date: string; at: string; p: Payment };

function Feed({ group, expenses, payments }: { group: Group; expenses: Expense[]; payments: Payment[] }) {
  const { me, people, openComposer, refresh } = useApp();
  const toast = useToast();
  const [removing, setRemoving] = useState<Payment | null>(null);
  const who = (id: string) => (id === me.id ? 'You' : people.has(id) ? firstName(people.get(id)) : 'Former member');
  const items: FeedItem[] = [
    ...expenses.map((e) => ({ kind: 'expense' as const, date: e.spent_on, at: e.created_at, e })),
    ...payments.map((p) => ({ kind: 'payment' as const, date: p.paid_on, at: p.created_at, p })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));

  if (items.length === 0) {
    return (
      <Empty mood="hello" title="Nothing on the tab" body="Add the first one. Everyone here sees it right away.">
        <button className="btn-ink" onClick={() => openComposer({ groupId: group.id })}>Add the first expense</button>
      </Empty>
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
          <h3 className="section-title pt-3">{month}</h3>
          <div className="list">
            {list.map((it) => it.kind === 'expense' ? (
              <ExpenseRow key={it.e.id} e={it.e} me={me.id} payerName={who(it.e.paid_by)} />
            ) : (
              <button key={it.p.id} className="list-row w-full text-left hover:bg-fill/50" onClick={() => setRemoving(it.p)}
                aria-label={`${who(it.p.from_user)} paid ${who(it.p.to_user)} ${formatMoney(toCents(it.p.amount), it.p.currency)}. Remove`}>
                <DateChip iso={it.p.paid_on} />
                <span className="flex-1 min-w-0 text-[15px] text-sub">
                  {who(it.p.from_user)} paid {who(it.p.to_user).replace(/^You$/, 'you')}
                </span>
                <span className="num text-[15px] text-sub">{formatMoney(toCents(it.p.amount), it.p.currency)}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      <ConfirmDialog open={removing !== null} title="Remove this payment?" confirmLabel="Remove"
        body={removing && <>{who(removing.from_user)} paid {who(removing.to_user).replace(/^You$/, 'you')} {formatMoney(toCents(removing.amount), removing.currency)}. If you take it off, the balance comes back for everyone.</>}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const { error } = await supabaseBrowser().from('payments').delete().eq('id', removing!.id);
          if (error) throw error;
          setRemoving(null);
          await refresh();
          toast('Payment removed');
        }} />
    </div>
  );
}

function DateChip({ iso }: { iso: string }) {
  const d = new Date(iso + 'T12:00:00');
  return (
    <span className="w-9 text-center leading-none shrink-0">
      <span className="block text-[12px] text-sub">{d.toLocaleDateString('en-CA', { month: 'short' })}</span>
      <span className="block num text-[18px] font-semibold mt-1">{d.getDate()}</span>
    </span>
  );
}

function ExpenseRow({ e, me, payerName }: { e: Expense; me: string; payerName: string }) {
  const total = toCents(e.amount);
  const mine = toCents(e.splits.find((s) => s.user_id === me)?.owed ?? 0);
  let label = 'not yours', cents = 0, tone = 'text-sub';
  if (e.paid_by === me) { cents = total - mine; label = cents > 0 ? 'you lent' : 'just you'; if (cents > 0) tone = ''; }
  else if (mine > 0) { cents = mine; label = 'your share'; tone = 'text-owe'; }

  return (
    <Link href={`/groups/${e.group_id}/expenses/${e.id}`} className="list-row hover:bg-fill/50">
      <DateChip iso={e.spent_on} />
      <span aria-hidden className="text-[22px] w-7 text-center shrink-0">{categoryEmoji(e.category)}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[16px] font-semibold truncate">{e.description}{e.receipt_path && <span className="ml-1.5 text-[13px]" role="img" aria-label="has receipt">📎</span>}</span>
        <span className="block caption truncate">{payerName} paid <span className="num">{formatMoney(total, e.currency)}</span></span>
      </span>
      <span className={`text-right shrink-0 ${tone}`}>
        <span className="block text-[13px]">{label}</span>
        {cents > 0 && <span className="block num text-[15px] font-semibold">{formatMoney(cents, e.currency)}</span>}
      </span>
    </Link>
  );
}

function Balances({ group, debts, expenses, payments }: { group: Group; debts: Debt[]; expenses: Expense[]; payments: Payment[] }) {
  const { me, openSettle } = useApp();
  const net = netBalances(expenses, payments);
  const person = (id: string) => group.members.find((m) => m.id === id);
  const name = (id: string) => (id === me.id ? 'You' : person(id) ? firstName(person(id)) : 'Former member');
  // People who left with money open still have to add up
  const left = [...new Set([...net.values()].flatMap((m) => [...m].filter(([, v]) => v !== 0).map(([id]) => id)))].filter((id) => !person(id));
  const rowsFor = [...group.members.map((m) => ({ id: m.id, p: m as typeof m | undefined, label: m.id === me.id ? 'You' : m.full_name })), ...left.map((id) => ({ id, p: undefined, label: 'Former member' }))];

  return (
    <div className="space-y-6">
      <section>
        <h3 className="section-title pt-0">Where everyone stands</h3>
        <div className="list">
          {rowsFor.map((m) => {
            const rows = [...net].map(([c, map]) => ({ c, v: map.get(m.id) ?? 0 })).filter((x) => x.v !== 0);
            return (
              <div key={m.id} className="list-row">
                <Avatar p={m.p} size={36} />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{m.label}</p>
                  {rows.length === 0 ? <p className="caption">all square</p> : rows.map((x) => (
                    <p key={x.c} className={`text-[14px] ${x.v > 0 ? '' : 'text-owe'}`}>
                      {x.v > 0 ? (m.id === me.id ? 'get back' : 'gets back') : m.id === me.id ? 'owe' : 'owes'} <Money cents={Math.abs(x.v)} currency={x.c} tone="plain" className="font-semibold" />
                    </p>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h3 className="section-title pt-0">{group.simplify_debts ? 'Fewest payments to clear it' : 'Who owes who'}</h3>
        {debts.length === 0 ? (
          <div className="list"><p className="list-row caption">Nobody owes anybody.</p></div>
        ) : (
          <div className="list">
            {debts.map((d, i) => {
              const mine = d.from === me.id || d.to === me.id;
              return (
                <div key={i} className="list-row">
                  <p className="flex-1 text-[15px]">
                    <span className={mine ? 'font-semibold' : ''}>{name(d.from)}</span> {d.from === me.id ? 'owe' : 'owes'} <span className={mine ? 'font-semibold' : ''}>{d.to === me.id ? 'you' : name(d.to)}</span>
                    <br /><span className={`num font-semibold ${d.from === me.id ? 'text-owe' : ''}`}>{formatMoney(d.amount, d.currency)}</span>
                  </p>
                  <button onClick={() => openSettle({ groupId: group.id, debt: d })} aria-label={`Settle ${name(d.from)} and ${name(d.to)}`} className="pill bg-fill -mr-1.5">Settle</button>
                </div>
              );
            })}
          </div>
        )}
        {group.simplify_debts && debts.length > 0 && <p className="caption px-1 mt-2">Penny did the maths. Turn this off in group settings to see who owes who instead.</p>}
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
  const [picked, setPicked] = useState<Picked>(NOBODY);
  const [adding, setAdding] = useState(false);
  useEffect(() => setOrigin(window.location.origin), []);
  const link = `${origin}/join/${group.invite_code}`;
  const n = pickedCount(picked);

  async function add() {
    setAdding(true);
    try {
      await addMembers(sb, group.id, finalPick(picked));
      await refresh();
      toast(n === 1 ? 'Added to the group' : `${n} people added`);
      setPicked(NOBODY);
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
    toast('New link made. The old one is dead');
  }

  return (
    <Sheet open={open} onClose={onClose} title="Add people">
      <div className="h-3" />
      <PeoplePicker value={picked} onChange={setPicked} exclude={group.members.map((m) => m.id)} excludeEmails={group.invites} />
      <button className="btn-main w-full h-12 mt-4" onClick={add} disabled={adding || n === 0}>
        {adding ? 'Adding…' : n === 0 ? 'Add to group' : `Add ${n} to ${group.name}`}
      </button>

      {group.invites.length > 0 && (
        <>
          <p className="section-title">Waiting to sign up</p>
          <div className="list">
            {group.invites.map((e) => (
              <div key={e} className="list-row">
                <span className="flex-1 min-w-0 truncate text-[15px]">{e}</span>
                <button className="h-11 px-2 -mr-2 text-[15px] font-semibold" aria-label={`Cancel invite for ${e}`} onClick={() => cancel(e)}>Cancel</button>
              </div>
            ))}
          </div>
          <p className="caption px-1 mt-2">They’ll join automatically the first time they sign in with that email.</p>
        </>
      )}

      <p className="section-title">Or drop a link in the group chat</p>
      <div className="flex items-center gap-2 bg-white rounded-2xl pl-4 pr-1.5 h-14">
        <span className="flex-1 truncate text-[15px] text-sub">{link.replace(/^https?:\/\//, '')}</span>
        <button className="pill bg-fill" onClick={share}>Share</button>
      </div>
      <button className="w-full h-11 mt-1 text-[14px] text-sub underline underline-offset-4" onClick={reset}>Make a new link and turn this one off</button>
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
    if (error) throw error;
    router.push('/home');
    await refresh();
    toast('You left the group');
  }
  async function remove() {
    await deleteGroup(sb, group.id);
    router.push('/home');
    await refresh();
    toast('Group deleted');
  }

  return (
    <Sheet open onClose={onClose} title="Group settings" footer={<button onClick={save} className="btn-main w-full h-12">Save</button>}>
      <input className="field h-14 mt-3 text-[18px] font-semibold" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Group name" />
      <p className="section-title">Icon</p>
      <div className="grid grid-cols-8 gap-2">
        {GROUP_EMOJI.map((em) => (
          <button key={em} type="button" onClick={() => setEmoji(em)} aria-pressed={emoji === em}
            className={`aspect-square rounded-xl text-[22px] grid place-items-center ${emoji === em ? 'bg-white outline outline-[3px] outline-ink' : 'bg-white'}`}>{em}</button>
        ))}
      </div>
      <p className="section-title">Cover</p>
      <div className="flex justify-between max-w-[360px]">
        {COVERS.map((c) => (
          <button key={c} type="button" onClick={() => setColor(c)} aria-label={c} aria-pressed={color === c}
            className={`h-11 w-11 rounded-full ${coverClass[c]} ${color === c ? 'ring-2 ring-offset-2 ring-offset-canvas ring-ink' : ''}`} />
        ))}
      </div>
      <p className="section-title">Options</p>
      <div className="list">
        <label className="list-row"><span className="flex-1">Main currency</span>
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="bg-transparent outline-none h-11 font-semibold">
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <div className="list-row">
          <div className="flex-1">
            <p>Simplify debts</p>
            <p className="caption">Settle with fewer payments. If Maya owes you and you owe Theo, Maya pays Theo.</p>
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
        <button className="list-row w-full text-danger" onClick={() => setConfirm('leave')}>Leave group</button>
        {group.created_by === me.id && <button className="list-row w-full text-danger" onClick={() => setConfirm('delete')}>Delete group</button>}
      </div>
      {group.created_by !== me.id && (
        <p className="caption px-1 mt-2">Only {group.members.some((m) => m.id === group.created_by) ? firstName(group.members.find((m) => m.id === group.created_by)) : 'the person who created it'} can delete this group.</p>
      )}
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === 'delete' ? `Delete ${group.name}?` : `Leave ${group.name}?`}
        body={confirm === 'delete'
          ? `This deletes it for all ${group.members.length} members, along with every expense, payment, comment and receipt photo. This can’t be undone.`
          : owesOrOwed ? 'You still have an open balance here. It stays on the books for everyone else.' : 'You can rejoin later if someone adds you or sends the invite link.'}
        confirmLabel={confirm === 'delete' ? 'Delete group' : 'Leave group'}
        onConfirm={confirm === 'delete' ? remove : leave}
        onCancel={() => setConfirm(null)}
      />
    </Sheet>
  );
}
