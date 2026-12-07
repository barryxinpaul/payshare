'use client';

import { useMemo, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { firstName, today } from '@/lib/data';
import { CURRENCIES, formatMoney, fromCents, toCents, type Debt } from '@/lib/money';
import { coverClass } from '@/lib/types';
import { useApp } from './app-context';
import { Avatar, Icon, Sheet, useToast } from './ui';
import Link from 'next/link';
import { METHODS, displayHandle, hasHandles } from '@/lib/payments';
import type { Profile } from '@/lib/types';

export function SettleComposer() {
  const { settle, closeSettle } = useApp();
  if (!settle) return null;
  return <SettleUp key={`${settle.groupId}-${settle.debt?.from}-${settle.debt?.to}`} groupId={settle.groupId} debt={settle.debt} onClose={closeSettle} />;
}

function SettleUp({ groupId, debt, onClose }: { groupId?: string; debt?: Debt; onClose: () => void }) {
  const { me, groups, debtsByGroup, people, refresh } = useApp();
  const toast = useToast();

  // Debts that involve me, across the chosen group or all groups
  const options = useMemo(() => {
    const list: (Debt & { groupId: string })[] = [];
    for (const g of groups) {
      if (groupId && g.id !== groupId) continue;
      for (const d of debtsByGroup.get(g.id) ?? []) list.push({ ...d, groupId: g.id });
    }
    return list.sort((a, b) => Number(b.from === me.id || b.to === me.id) - Number(a.from === me.id || a.to === me.id));
  }, [groups, debtsByGroup, groupId, me.id]);

  const initial = debt ? { ...debt, groupId: groupId! } : undefined;
  const [picked, setPicked] = useState<(Debt & { groupId: string }) | undefined>(initial);
  const [amount, setAmount] = useState(initial ? amountText(initial.amount, initial.currency) : '');
  const [currency, setCurrency] = useState(initial?.currency ?? 'CAD');
  const [date, setDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function choose(d: Debt & { groupId: string }) {
    setPicked(d);
    setAmount(amountText(d.amount, d.currency));
    setCurrency(d.currency);
  }

  async function record() {
    if (!picked) return;
    const cents = toCents(amount || 0);
    if (cents <= 0) return setError('Enter an amount');
    setSaving(true);
    setError('');
    const { error } = await supabaseBrowser().from('payments').insert({
      group_id: picked.groupId, from_user: picked.from, to_user: picked.to,
      amount: fromCents(cents), currency, paid_on: date, created_by: me.id,
    });
    setSaving(false);
    if (error) return setError(error.message);
    await refresh();
    toast('Payment recorded');
    onClose();
  }

  const name = (id: string) => (id === me.id ? 'You' : firstName(people.get(id)));
  const g = picked ? groups.find((x) => x.id === picked.groupId) : undefined;

  return (
    <Sheet open onClose={onClose} title="Settle up"
      action={picked ? <button onClick={record} disabled={saving} className="text-[17px] font-semibold disabled:opacity-40">Save</button> : undefined}>
      {!picked ? (
        options.length === 0 ? (
          <div className="text-center py-12">
            <div className="text-[44px]">🙌</div>
            <p className="mt-3 text-[17px] font-semibold">Everyone’s even</p>
            <p className="caption mt-1">Nothing to settle {groupId ? 'in this group' : 'right now'}.</p>
          </div>
        ) : (
          <>
            <p className="section-title">Choose a payment to record</p>
            <div className="list">
              {options.map((d, i) => {
                const grp = groups.find((x) => x.id === d.groupId)!;
                const mine = d.from === me.id || d.to === me.id;
                return (
                  <button key={i} onClick={() => choose(d)} className="list-row w-full text-left hover:bg-fill/50">
                    <div className="flex -space-x-2"><Avatar p={people.get(d.from)} size={34} ring /><Avatar p={people.get(d.to)} size={34} ring /></div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-[15px] ${mine ? 'font-semibold' : ''}`}>{name(d.from)} {d.from === me.id ? 'pay' : 'pays'} {d.to === me.id ? 'you' : name(d.to)}</p>
                      {!groupId && <p className="caption truncate">{grp.emoji} {grp.name}</p>}
                    </div>
                    <span className={`num font-semibold ${d.to === me.id ? 'text-owed' : d.from === me.id ? 'text-owe' : ''}`}>{formatMoney(d.amount, d.currency)}</span>
                    <Icon name="chevron" size={18} className="text-sub" />
                  </button>
                );
              })}
            </div>
          </>
        )
      ) : (
        <div className="pt-4">
          <div className="flex items-center justify-center gap-4">
            <div className="text-center"><Avatar p={people.get(picked.from)} size={64} /><p className="mt-2 text-[15px] font-medium">{name(picked.from)}</p></div>
            <Icon name="send" size={28} className="text-sub -mt-6" />
            <div className="text-center"><Avatar p={people.get(picked.to)} size={64} /><p className="mt-2 text-[15px] font-medium">{name(picked.to)}</p></div>
          </div>
          <p className="text-center caption mt-4">{name(picked.from)} paid {picked.to === me.id ? 'you' : name(picked.to)}</p>
          <div className="flex items-center justify-center gap-2 mt-2">
            <select aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)}
              className="h-10 rounded-xl bg-fill px-2 text-[13px] font-semibold outline-none">
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <input inputMode="decimal" aria-label="Amount" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
              className="num w-44 text-center text-[40px] font-semibold outline-none bg-transparent border-b border-hair focus:border-ink" />
          </div>
          <div className="list mt-6">
            {g && <div className="list-row"><span className={`w-7 h-7 rounded-lg grid place-items-center ${coverClass[g.color]}`}>{g.emoji}</span><span className="flex-1">{g.name}</span></div>}
            <label className="list-row"><span className="flex-1">Date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="bg-transparent text-right outline-none text-ink/80" />
            </label>
          </div>
          {picked.from === me.id && (
            <PayThem them={people.get(picked.to)} amount={fromCents(toCents(amount || 0))} currency={currency} groupName={g?.name ?? ''} />
          )}
          {picked.to === me.id && (
            <AskThem me={me} them={people.get(picked.from)} amount={fromCents(toCents(amount || 0))} currency={currency} groupName={g?.name ?? ''} onClose={onClose} />
          )}
          <p className="caption px-1 mt-3">
            {picked.from === me.id ? 'Once you’ve paid, tap Record payment so the balance clears for everyone. ' : ''}
            payshare only records the payment. No money moves through the app.
          </p>
          {error && <p role="alert" className="mt-3 text-[14px] text-owe">{error}</p>}
          <button onClick={record} disabled={saving} className="btn-owed w-full h-12 mt-5">{saving ? 'Saving…' : 'Record payment'}</button>
          {!debt && <button onClick={() => setPicked(undefined)} className="w-full mt-3 text-[15px] text-ink/60">Back</button>}
        </div>
      )}
    </Sheet>
  );
}

/** Shown when I owe someone: their payment details, ready to copy or open. */
function PayThem({ them, amount, currency, groupName }: { them?: Profile; amount: number; currency: string; groupName: string }) {
  const toast = useToast();
  const name = firstName(them);
  const copy = async (text: string, what: string) => { await navigator.clipboard.writeText(text); toast(`${what} copied`); };
  const h = them?.payment_handles ?? {};

  if (!hasHandles(h)) {
    return (
      <div className="mt-6 bg-white rounded-2xl p-4 text-center">
        <p className="text-[15px] font-medium">{name} hasn’t added payment details yet</p>
        <p className="caption mt-1">Ask them to add their e-Transfer, Venmo or another option on their Account page.</p>
      </div>
    );
  }
  const amt = amount.toFixed(currency === 'ISK' || currency === 'JPY' ? 0 : 2);
  return (
    <>
      <p className="section-title px-1">Pay {name}</p>
      <div className="list">
        <div className="list-row">
          <span className="flex-1 text-[15px]">Amount</span>
          <span className="num font-semibold">{formatMoney(toCents(amount), currency)}</span>
          <button className="h-8 px-3.5 rounded-full bg-fill text-[13px] font-semibold" onClick={() => copy(amt, 'Amount')}>Copy</button>
        </div>
        {METHODS.filter((m) => h[m.key]).map((m) => {
          const v = h[m.key]!;
          const link = amount > 0 ? m.link?.(v, amount, currency, `payshare: ${groupName}`) : null;
          return (
            <div key={m.key} className="list-row">
              <div className="flex-1 min-w-0">
                <p className="caption">{m.label}</p>
                <p className="text-[15px] font-medium truncate">{displayHandle(m.key, v)}</p>
              </div>
              {link && <a href={link} target="_blank" rel="noopener noreferrer" className="h-8 px-3.5 rounded-full bg-ink text-white text-[13px] font-semibold grid place-items-center">Open</a>}
              <button className="h-8 px-3.5 rounded-full bg-fill text-[13px] font-semibold" onClick={() => copy(m.key === 'paypal' ? `https://paypal.me/${v}` : v, m.label)}>Copy</button>
            </div>
          );
        })}
      </div>
    </>
  );
}

/** Shown when someone owes me: a ready-to-send message with my payment details. */
function AskThem({ me, them, amount, currency, groupName, onClose }: { me: Profile; them?: Profile; amount: number; currency: string; groupName: string; onClose: () => void }) {
  const toast = useToast();
  const mine = me.payment_handles ?? {};
  if (!hasHandles(mine)) {
    return (
      <div className="mt-6 bg-white rounded-2xl p-4 text-center">
        <p className="text-[15px] font-medium">Make it easy for {firstName(them)} to pay you</p>
        <p className="caption mt-1">Add your e-Transfer, Venmo or another option and it shows up when friends settle up with you.</p>
        <Link href="/account" onClick={onClose} className="btn-soft mt-3 h-9 text-[14px]">Add payment details</Link>
      </div>
    );
  }
  const lines = METHODS.filter((m) => mine[m.key]).map((m) => `${m.label}: ${displayHandle(m.key, mine[m.key]!)}`);
  const message = `Hey ${firstName(them)}, you owe me ${formatMoney(toCents(amount), currency)}${groupName ? ` for ${groupName}` : ''} on payshare. You can pay me by\n${lines.join('\n')}`;
  async function send() {
    if (navigator.share) {
      try { await navigator.share({ text: message }); return; } catch { /* cancelled */ }
    }
    await navigator.clipboard.writeText(message);
    toast('Message copied');
  }
  return (
    <>
      <p className="section-title px-1">Ask {firstName(them)} to pay</p>
      <div className="bg-white rounded-2xl p-4">
        <p className="text-[14px] text-ink/80 whitespace-pre-line">{message}</p>
        <button className="btn-soft w-full mt-3 h-10 text-[14px]" onClick={send}>Send reminder</button>
      </div>
    </>
  );
}

const amountText = (cents: number, currency: string) => fromCents(cents).toFixed(currency === 'ISK' || currency === 'JPY' ? 0 : 2);
