'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { firstName, friendlyDate, today } from '@/lib/data';
import { CURRENCIES, amountCents, amountText, amountWidth, formatMoney, fromCents, toCents, typedAmount, type Debt } from '@/lib/money';
import { METHODS, displayHandle, hasHandles } from '@/lib/payments';
import type { Profile } from '@/lib/types';
import { useApp } from './app-context';
import { Icon, Sheet, useToast } from './ui';

export function SettleComposer() {
  const { settle, closeSettle } = useApp();
  if (!settle) return null;
  return <SettleUp key={`${settle.groupId}-${settle.debt.from}-${settle.debt.to}-${settle.debt.currency}`} groupId={settle.groupId} debt={settle.debt} onClose={closeSettle} />;
}

/** One screen: how to pay (or ask), and one button that clears it. */
function SettleUp({ groupId, debt, onClose }: { groupId: string; debt: Debt; onClose: () => void }) {
  const { me, groups, people, refresh } = useApp();
  const toast = useToast();
  // Penny is already on Home. There's only one of her.
  const onHome = usePathname() === '/home';
  const [amount, setAmount] = useState(amountText(debt.amount, debt.currency));
  const [currency, setCurrency] = useState(debt.currency);
  const [date, setDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const cents = amountCents(amount, currency);
  const paying = debt.from === me.id, asking = debt.to === me.id;
  const name = (id: string) => (people.has(id) ? firstName(people.get(id)) : 'Former member');
  const group = groups.find((g) => g.id === groupId);

  async function record() {
    if (!(cents > 0)) return setError('How much was it?');
    setSaving(true);
    setError('');
    const sb = supabaseBrowser();
    const { data, error } = await sb.from('payments').insert({
      group_id: groupId, from_user: debt.from, to_user: debt.to,
      amount: fromCents(cents), currency, paid_on: date, created_by: me.id,
    }).select('id').single();
    setSaving(false);
    if (error) return setError(error.message);
    await refresh();
    toast(cents === debt.amount && currency === debt.currency ? 'Squared up' : 'Payment recorded', {
      label: 'Undo',
      run: async () => {
        const { error } = await sb.from('payments').delete().eq('id', data.id);
        if (!error) await refresh();
        toast(error ? error.message : 'Payment removed');
      },
    });
    onClose();
  }

  return (
    <Sheet open onClose={onClose} perch={onHome ? undefined : paying ? 'staring' : 'pleased'}
      title={paying ? `Pay ${name(debt.to)}` : asking ? `${name(debt.from)} owes you` : `${name(debt.from)} pays ${name(debt.to)}`}
      footer={
        <>
          {error && <p role="alert" className="mb-2 text-center text-[15px] font-medium text-danger">{error}</p>}
          <button onClick={record} disabled={saving} className="btn-main w-full h-[54px] text-[17px]">
            {saving ? 'Saving…' : paying ? `I paid ${name(debt.to)}` : asking ? `${name(debt.from)} paid me` : `${name(debt.from)} paid ${name(debt.to)}`}
          </button>
        </>
      }>
      <div className="flex items-center justify-center gap-2 pt-1">
        <select aria-label="Currency" value={currency} onChange={(e) => { setCurrency(e.target.value); setAmount(typedAmount(amount, e.target.value)); }}
          className="h-11 rounded-full bg-fill px-3 text-[14px] font-semibold outline-none appearance-none text-center">
          {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <input inputMode="decimal" aria-label="Amount" value={amount} onChange={(e) => { setAmount(typedAmount(e.target.value, currency)); setError(''); }}
          className="big num h-[68px] min-w-0 text-[52px] font-bold outline-none bg-transparent caret-marmalade border-b-[3px] border-transparent focus:border-marmalade rounded-none"
          style={{ width: `${amountWidth(amount || '0')}em`, fontSize: amount.length > 9 ? 34 : amount.length > 7 ? 42 : 52 }} />
      </div>
      <p className="flex items-center justify-center gap-1 caption">
        <span className="truncate">{group?.emoji} {group?.name}</span>
        <label className="relative h-11 px-2 inline-flex items-center gap-1.5 font-semibold text-ink">
          <Icon name="calendar" size={15} />{date === today() ? 'Today' : friendlyDate(date)}
          <input type="date" aria-label="Date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)}
            onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* the native control still opens */ } }}
            className="absolute inset-0 opacity-0 w-full h-full cursor-pointer" />
        </label>
      </p>

      {paying && <PayThem them={people.get(debt.to)} name={name(debt.to)} cents={cents} currency={currency} groupName={group?.name ?? ''} />}
      {asking && <AskThem me={me} name={name(debt.from)} cents={cents} currency={currency} groupName={group?.name ?? ''} onClose={onClose} />}
      <p className="caption mt-3 text-center">payshare keeps the tab. The money moves in your own app.</p>
    </Sheet>
  );
}

/** I owe them: their details, ready to copy or open. */
function PayThem({ them, name, cents, currency, groupName }: { them?: Profile; name: string; cents: number; currency: string; groupName: string }) {
  const toast = useToast();
  const copy = async (text: string, what: string) => { await navigator.clipboard.writeText(text); toast(`${what} copied`); };
  const h = them?.payment_handles ?? {};
  if (!hasHandles(h)) {
    return (
      <div className="mt-2 bg-white rounded-2xl p-5 text-center">
        <p className="font-semibold">{name} hasn’t said how to pay them</p>
        <p className="caption mt-1">They can add e-Transfer, Venmo and others on their Account page.</p>
      </div>
    );
  }
  return (
    <div className="list mt-2">
      {METHODS.filter((m) => h[m.key]).map((m) => {
        const v = h[m.key]!;
        const link = cents > 0 ? m.link?.(v, fromCents(cents), currency, `payshare: ${groupName}`) : null;
        return (
          <div key={m.key} className="list-row pr-2.5">
            <div className="flex-1 min-w-0">
              <p className="caption">{m.label}</p>
              <p className="font-semibold truncate">{displayHandle(m.key, v)}</p>
            </div>
            {link && <a href={link} target="_blank" rel="noopener noreferrer" aria-label={`Open ${m.label}`} className="pill bg-ink text-white">Open</a>}
            <button className="pill bg-fill" aria-label={`Copy ${m.label}`} onClick={() => copy(m.key === 'paypal' ? `https://paypal.me/${v}` : v, m.label)}>Copy</button>
          </div>
        );
      })}
      <div className="list-row pr-2.5">
        <div className="flex-1"><p className="caption">Amount</p><p className="num font-semibold">{formatMoney(cents, currency)}</p></div>
        <button className="pill bg-fill" aria-label="Copy amount" onClick={() => copy(amountText(cents, currency), 'Amount')}>Copy</button>
      </div>
    </div>
  );
}

/** They owe me: a message with my details, ready to send. */
function AskThem({ me, name, cents, currency, groupName, onClose }: { me: Profile; name: string; cents: number; currency: string; groupName: string; onClose: () => void }) {
  const toast = useToast();
  const mine = me.payment_handles ?? {};
  if (!hasHandles(mine)) {
    return (
      <div className="mt-2 bg-white rounded-2xl p-5 text-center">
        <p className="font-semibold">Tell {name} how to pay you</p>
        <p className="caption mt-1">Add e-Transfer, Venmo or another option once and it shows up for everyone who owes you.</p>
        <Link href="/account" onClick={onClose} className="btn-soft mt-4">Add payment details</Link>
      </div>
    );
  }
  const lines = METHODS.filter((m) => mine[m.key]).map((m) => `${m.label}: ${displayHandle(m.key, mine[m.key]!)}`);
  const message = `Hey ${name}, you owe me ${formatMoney(cents, currency)}${groupName ? ` for ${groupName}` : ''} on payshare. You can pay me by\n${lines.join('\n')}`;
  async function send() {
    if (navigator.share) {
      try { await navigator.share({ text: message }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    await navigator.clipboard.writeText(message);
    toast('Message copied');
  }
  return (
    <div className="mt-2 bg-white rounded-2xl p-4">
      <p className="text-[15px] whitespace-pre-line">{message}</p>
      <button className="btn-ink w-full mt-4" onClick={send}>Send a nudge</button>
    </div>
  );
}
