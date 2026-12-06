'use client';

import { useMemo, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { firstName, today } from '@/lib/data';
import { CURRENCIES, formatMoney, fromCents, toCents, type Debt } from '@/lib/money';
import { coverClass } from '@/lib/types';
import { useApp } from './app-context';
import { Avatar, Icon, Sheet, useToast } from './ui';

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
  const [amount, setAmount] = useState(initial ? String(fromCents(initial.amount)) : '');
  const [currency, setCurrency] = useState(initial?.currency ?? 'CAD');
  const [date, setDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function choose(d: Debt & { groupId: string }) {
    setPicked(d);
    setAmount(String(fromCents(d.amount)));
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
                      <p className={`text-[15px] ${mine ? 'font-semibold' : ''}`}>{name(d.from)} {d.from === me.id ? 'pay' : 'pays'} {name(d.to)}</p>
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
          <p className="caption px-1 mt-3">This records a payment made outside payshare, like an e-Transfer or cash. No money moves here.</p>
          {error && <p role="alert" className="mt-3 text-[14px] text-owe">{error}</p>}
          <button onClick={record} disabled={saving} className="btn-owed w-full h-12 mt-5">{saving ? 'Saving…' : 'Record payment'}</button>
          {!debt && <button onClick={() => setPicked(undefined)} className="w-full mt-3 text-[15px] text-ink/60">Back</button>}
        </div>
      )}
    </Sheet>
  );
}
