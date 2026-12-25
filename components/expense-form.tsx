'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { firstName, friendlyDate, today, uploadReceipt } from '@/lib/data';
import {
  CURRENCIES, amountCents, amountText, amountWidth, formatMoney, fromCents, isZeroDecimal, splitEqual, splitExact, splitItemized, splitPercent, splitShares,
  toCents, typedAmount, type Split,
} from '@/lib/money';
import { QUICK, categoryEmoji, coverClass, type Expense, type Group, type SplitMeta } from '@/lib/types';
import { useApp } from './app-context';
import { Avatar, Icon, Segmented, Sheet, useToast } from './ui';
import { Keypad, useTouch } from './keypad';

type Mode = 'equal' | 'exact' | 'percent' | 'shares' | 'itemized';
type Item = { name: string; price: string; user_ids: string[] };
type View = 'main' | 'split' | 'payer' | 'group';

const MODES: { value: Mode; label: string }[] = [
  { value: 'equal', label: 'Equal' },
  { value: 'exact', label: 'Exact' },
  { value: 'percent', label: '%' },
  { value: 'shares', label: 'Shares' },
  { value: 'itemized', label: 'Items' },
];
const UNNAMED = 'Mystery expense';
const blank = (): Item => ({ name: '', price: '', user_ids: [] });

export function ExpenseComposer() {
  const { composer, closeComposer } = useApp();
  if (!composer) return null;
  return <ExpenseForm key={composer.expense?.id ?? composer.groupId ?? 'new'} initialGroupId={composer.groupId} editing={composer.expense} onClose={closeComposer} />;
}

function ExpenseForm({ initialGroupId, editing, onClose }: { initialGroupId?: string; editing?: Expense; onClose: () => void }) {
  const { me, groups, expenses, people, refresh } = useApp();
  const router = useRouter();
  const toast = useToast();
  const touch = useTouch();
  const sb = supabaseBrowser();

  const [groupId, setGroupId] = useState(() => {
    if (editing) return editing.group_id;
    if (initialGroupId && groups.some((g) => g.id === initialGroupId)) return initialGroupId;
    // Wherever something was last added is the best guess for what comes next
    const open = groups.filter((g) => !g.archived);
    const latest = [...expenses].sort((a, b) => b.created_at.localeCompare(a.created_at)).find((e) => open.some((g) => g.id === e.group_id));
    return latest?.group_id ?? open[0]?.id ?? groups[0]?.id ?? '';
  });
  const group: Group | undefined = groups.find((g) => g.id === groupId);
  // You come first. Editing keeps anyone who has since left, so their share isn't quietly handed to someone else.
  const members = useMemo(() => {
    const list = [...(group?.members ?? [])].sort((a, b) => Number(b.id === me.id) - Number(a.id === me.id));
    if (!editing) return list;
    const ids = new Set([editing.paid_by, ...editing.splits.map((s) => s.user_id)]);
    list.forEach((m) => ids.delete(m.id));
    return [...list, ...[...ids].map((id) => people.get(id) ?? { id, full_name: 'Former member', email: '', avatar_url: null })];
  }, [group, editing, people, me.id]);
  const everyone = members.map((m) => m.id);
  const meta: SplitMeta = editing?.split_meta ?? {};

  const [view, setView] = useState<View>('main');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [amount, setAmount] = useState(editing ? amountText(toCents(editing.amount), editing.currency) : '');
  const [currency, setCurrency] = useState(editing?.currency ?? group?.default_currency ?? 'CAD');
  const [paidBy, setPaidBy] = useState(editing?.paid_by ?? me.id);
  const [date, setDate] = useState(editing?.spent_on ?? today());
  const [category, setCategory] = useState(editing?.category ?? 'general');
  const [mode, setMode] = useState<Mode>(editing?.split_type ?? 'equal');
  const [participants, setParticipants] = useState<string[]>(meta.participants ?? editing?.splits.map((s) => s.user_id) ?? everyone);
  const [exact, setExact] = useState<Record<string, string>>(meta.exact ?? {});
  const [percent, setPercent] = useState<Record<string, string>>(meta.percent ?? {});
  const [shares, setShares] = useState<Record<string, string>>(meta.shares ?? {});
  /** One each to start with. But someone who joined after a by-shares expense was added had no part in it. */
  const sharesOf = (id: string) => Number(shares[id] ?? (editing?.split_type === 'shares' && !editing.splits.some((s) => s.user_id === id) ? 0 : 1));
  const [items, setItems] = useState<Item[]>(meta.items?.length ? meta.items : [blank()]);
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [showNotes, setShowNotes] = useState(!!editing?.notes);
  const [file, setFile] = useState<File | null>(null);
  const [keepReceipt, setKeepReceipt] = useState(!!editing?.receipt_path);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function pickGroup(g: Group) {
    setGroupId(g.id);
    setParticipants(g.members.map((m) => m.id));
    setPaidBy(me.id);
    setCurrency(g.default_currency);
    setItems(items.map((it) => ({ ...it, user_ids: [] })));
    setExact({}); setPercent({}); setShares({});
    setView('main');
  }

  // ───────── number pad: which field it types into ─────────
  const [pad, setPad] = useState<string | null>('amount');
  const lastPad = useRef('amount');
  const read = (key: string): string => {
    const [k, id] = key.split('/');
    return k === 'amount' ? amount : k === 'exact' ? exact[id] ?? '' : k === 'percent' ? percent[id] ?? '' : items[Number(id)]?.price ?? '';
  };
  const write = (key: string, raw: string) => {
    const [k, id] = key.split('/');
    const v = typedAmount(raw, k === 'percent' ? '' : currency).slice(0, 13);
    setError('');
    if (k === 'amount') setAmount(v);
    else if (k === 'exact') setExact((x) => ({ ...x, [id]: v }));
    else if (k === 'percent') setPercent((x) => ({ ...x, [id]: v }));
    else setItems((xs) => xs.map((x, i) => (i === Number(id) ? { ...x, price: v } : x)));
  };
  const field = (key: string) => ({
    value: read(key),
    inputMode: touch ? ('none' as const) : ('decimal' as const),
    autoComplete: 'off',
    'data-pad': key,
    onFocus: () => { setPad(key); lastPad.current = key; },
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => write(key, e.target.value),
  });
  const press = (k: string) => {
    const key = pad ?? lastPad.current;
    write(key, k === 'erase' ? read(key).slice(0, -1) : read(key) + k);
  };
  /** Text fields use the phone's own keyboard, so the number pad gets out of the way. */
  const text = { onFocus: () => setPad(null), onBlur: () => setPad(view === 'main' ? 'amount' : lastPad.current) };
  const focusPad = (key: string) => requestAnimationFrame(() => {
    const el = document.querySelector<HTMLInputElement>(`[data-pad="${key}"]`);
    el?.focus({ preventScroll: true });
    el?.closest('[data-item]')?.scrollIntoView({ block: 'nearest' });
  });

  // ───────── the split ─────────
  const cents = (v: string | undefined) => amountCents(v || 0, currency);
  const total = cents(amount);
  const itemsSum = items.reduce((a, it) => a + cents(it.price), 0);
  const exactSum = members.reduce((a, m) => a + cents(exact[m.id]), 0);
  const pctSum = members.reduce((a, m) => a + Number(percent[m.id] || 0), 0);
  /** An item nobody is picked for was shared by everyone */
  const eaters = (it: Item) => (it.user_ids.length ? it.user_ids : everyone);

  const result = useMemo((): { splits?: Split[]; error?: string } => {
    if (!group) return { error: 'Pick a group first' };
    if (!(total > 0)) return { error: 'How much was it?' };
    try {
      if (mode === 'equal') return { splits: splitEqual(total, everyone.filter((id) => participants.includes(id)), currency) };
      if (mode === 'exact') return { splits: splitExact(total, Object.fromEntries(everyone.map((id) => [id, cents(exact[id])]))) };
      if (mode === 'percent') return { splits: splitPercent(total, Object.fromEntries(everyone.map((id) => [id, Number(percent[id] || 0)])), currency) };
      if (mode === 'shares') return { splits: splitShares(total, Object.fromEntries(everyone.map((id) => [id, sharesOf(id)])), currency) };
      return { splits: splitItemized(total, items.map((it) => ({ name: it.name, price: cents(it.price), user_ids: eaters(it) })), currency) };
    } catch (e) {
      return { error: (e as Error).message };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, total, mode, members, participants, exact, percent, shares, items, currency]);
  const shareOf = (id: string) => result.splits?.find((s) => s.user_id === id)?.owed ?? 0;
  const nameOf = (id: string) => (id === me.id ? 'You' : firstName(members.find((m) => m.id === id)));

  const included = everyone.filter((id) => participants.includes(id));
  const splitLabel = mode === 'equal'
    ? included.length === everyone.length ? (everyone.length === 1 ? 'just you' : `equally, all ${everyone.length}`)
      : included.length === 1 ? `just ${nameOf(included[0]).replace('You', 'you')}` : `equally, ${included.length} of ${everyone.length}`
    : { exact: 'by exact amounts', percent: 'by percent', shares: 'by shares', itemized: 'by item' }[mode];

  async function save() {
    setError('');
    if (result.error || !result.splits) return setError(result.error ?? 'Check the split');
    setSaving(true);
    try {
      let receipt_path: string | null = keepReceipt ? editing?.receipt_path ?? null : null;
      if (file) receipt_path = await uploadReceipt(sb, groupId, file);
      const split_meta: SplitMeta = mode === 'equal' ? { participants: included }
        : mode === 'exact' ? { exact } : mode === 'percent' ? { percent }
        : mode === 'shares' ? { shares: Object.fromEntries(everyone.map((id) => [id, String(sharesOf(id))])) } : { items: items.filter((it) => cents(it.price) > 0).map((it) => ({ ...it, user_ids: eaters(it) })) };
      const { error } = await sb.rpc('save_expense', {
        p_id: editing?.id ?? null,
        p_group: groupId,
        p_description: description.trim() || UNNAMED,
        p_amount: fromCents(total),
        p_currency: currency,
        p_paid_by: paidBy,
        p_spent_on: date,
        p_category: category,
        p_split_type: mode,
        p_split_meta: split_meta,
        p_receipt_path: receipt_path,
        p_notes: notes.trim() || null,
        p_splits: result.splits.map((s) => ({ user_id: s.user_id, owed: fromCents(s.owed) })),
      });
      if (error) throw error;
      await refresh();
      toast(editing ? 'Changes saved' : 'On the tab');
      onClose();
      if (!editing && !initialGroupId) router.push(`/groups/${groupId}`);
      else if (editing) router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // Keep the total on screen and the cursor in the right field when moving between views
  const opened = useRef(false);
  useEffect(() => {
    if (!opened.current) { opened.current = true; return; }
    if (view === 'main') focusPad('amount');
    if (view === 'split') {
      const first = { equal: '', shares: '', exact: `exact/${everyone[0]}`, percent: `percent/${everyone[0]}`, itemized: `item/${Math.max(0, items.findIndex((it) => !it.price))}` }[mode];
      if (first) focusPad(first); else setPad(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, mode]);

  if (groups.length === 0) {
    return (
      <Sheet open onClose={onClose} title="Add expense" perch="hello">
        <div className="text-center py-10">
          <p className="font-display text-[24px] font-bold">Start with a group</p>
          <p className="text-sub mt-2 max-w-[30ch] mx-auto">Expenses live in a group, even if it’s only you and one friend.</p>
          <button className="btn-main h-12 mt-6" onClick={() => { onClose(); router.push('/groups/new'); }}>Start a group</button>
        </div>
      </Sheet>
    );
  }

  const zero = isZeroDecimal(currency);
  const shown = error || (total > 0 && view === 'split' && result.error) || '';
  const yours = shareOf(me.id);
  const saveLabel = saving ? 'Saving…' : editing ? 'Save changes' : 'Add it';
  const footer = view === 'payer' || view === 'group' ? undefined : (
    <>
      {view === 'split' && mode === 'itemized' && (
        <button type="button" className="btn-soft w-full mb-1" onPointerDown={(e) => e.preventDefault()}
          onClick={() => { setItems([...items, blank()]); focusPad(`item/${items.length}`); }}>
          <Icon name="plus" size={17} stroke={2.3} /> Next item
        </button>
      )}
      {touch && pad && <Keypad onKey={press} decimals={!zero || pad.startsWith('percent')} />}
      <button onClick={save} disabled={saving} className="btn-main w-full h-[54px] mt-2 text-[17px]">
        {saveLabel}
        {!saving && total > 0 && yours > 0 && !result.error && <span className="num font-normal">your share {formatMoney(yours, currency)}</span>}
      </button>
    </>
  );
  const row = 'flex items-center gap-3 w-full min-h-[52px] text-left';

  return (
    <Sheet open onClose={onClose} full={touch} footer={footer} back={view === 'main' ? undefined : () => setView('main')}
      title={view === 'payer' ? 'Who paid?' : view === 'group' ? 'Which group?' : view === 'split' ? (
        <>{description || 'Total'} <span className="num">{formatMoney(total, currency)}</span></>
      ) : editing ? 'Edit expense' : (
        <button type="button" onClick={() => setView('group')} aria-label={`Group: ${group?.name}. Change`} className="inline-flex items-center gap-2 h-11 px-3 max-w-full">
          <span className={`w-7 h-7 rounded-[9px] grid place-items-center text-[14px] shrink-0 ${group ? coverClass[group.color] : ''}`}>{group?.emoji}</span>
          <span className="truncate">{group?.name}</span><Icon name="chevron" size={15} className="rotate-90 shrink-0" stroke={2.4} />
        </button>
      )}>

      {view === 'group' && (
        <div className="list mt-3">
          {groups.filter((g) => !g.archived || g.id === groupId).map((g) => (
            <button key={g.id} type="button" onClick={() => pickGroup(g)} aria-pressed={g.id === groupId} className="list-row w-full text-left">
              <span className={`w-10 h-10 rounded-xl grid place-items-center text-[20px] ${coverClass[g.color]}`}>{g.emoji}</span>
              <span className="flex-1 truncate font-semibold">{g.name}</span>
              {g.id === groupId && <Icon name="check" size={20} stroke={2.6} />}
            </button>
          ))}
        </div>
      )}

      {view === 'payer' && (
        <div className="list mt-3">
          {members.map((m) => (
            <button key={m.id} type="button" onClick={() => { setPaidBy(m.id); setView('main'); }} aria-pressed={m.id === paidBy} className="list-row w-full text-left">
              <Avatar p={m} size={40} /><span className="flex-1 truncate font-semibold">{m.id === me.id ? 'You' : m.full_name}</span>
              {m.id === paidBy && <Icon name="check" size={20} stroke={2.6} />}
            </button>
          ))}
        </div>
      )}

      {view === 'main' && (
        <>
          <div className="flex items-center justify-center gap-2 pt-3 sm:pt-5">
            <select aria-label="Currency" value={currency} onChange={(e) => { setCurrency(e.target.value); setAmount(typedAmount(amount, e.target.value)); }}
              className="h-11 rounded-full bg-fill px-3 text-[14px] font-semibold outline-none appearance-none text-center shrink-0">
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <input autoFocus aria-label="Amount" placeholder={zero ? '0' : '0.00'} {...field('amount')}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('what')?.focus(); } }}
              className="big num min-w-0 h-[76px] text-[60px] font-bold bg-transparent outline-none placeholder:text-[#B9B6AB] caret-marmalade border-b-[3px] border-transparent focus:border-marmalade rounded-none"
              style={{ width: `${amountWidth(amount || (zero ? '0' : '0.00'))}em`, fontSize: amount.length > 9 ? 34 : amount.length > 7 ? 44 : 60 }} />
          </div>

          <div className="flex items-center bg-white rounded-2xl mt-2 border border-hair focus-within:border-ink">
            <span aria-hidden className="pl-4 text-[20px]">{categoryEmoji(category)}</span>
            <input id="what" aria-label="What was it for?" placeholder="What for?" maxLength={120} value={description} {...text} enterKeyHint="done"
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (touch) e.currentTarget.blur(); else save(); } }}
              className="flex-1 min-w-0 h-12 px-3 bg-transparent outline-none text-[17px] font-medium placeholder:text-sub placeholder:font-normal" />
          </div>
          <div role="group" aria-label="Quick names and categories" className="flex sm:flex-wrap gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 mt-2.5 pb-1">
            {QUICK.map((q) => (
              <button key={q.label} type="button" aria-label={q.label} aria-pressed={category === q.category}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  // Replace a name that came from here, never one they typed
                  if (!description.trim() || QUICK.some((x) => x.label === description)) setDescription(q.category === 'general' ? '' : q.label);
                  setCategory(q.category);
                }}
                className={`pill px-3.5 gap-1.5 ${category === q.category && category !== 'general' ? 'bg-ink text-white' : 'bg-white'}`}>
                <span aria-hidden>{categoryEmoji(q.category)}</span>{q.label}
              </button>
            ))}
          </div>

          <div className="mt-3 divide-y divide-hair">
            <button type="button" className={row} onClick={() => setView('payer')}>
              <span className="text-sub flex-1">Paid by</span>
              <Avatar p={members.find((m) => m.id === paidBy)} size={26} /><span className="font-semibold">{nameOf(paidBy)}</span>
              <Icon name="chevron" size={16} className="text-sub" />
            </button>
            <button type="button" className={row} onClick={() => setView('split')}>
              <span className="text-sub flex-1">Split</span>
              <span className="font-semibold">{splitLabel}</span>
              <Icon name="chevron" size={16} className="text-sub" />
            </button>
            <div className="flex items-center gap-2 min-h-[56px] overflow-x-auto no-scrollbar">
              <label className="pill bg-fill gap-1.5 relative">
                <Icon name="calendar" size={16} />{date === today() ? 'Today' : friendlyDate(date)}
                <input type="date" aria-label="Date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)}
                  onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* the native control still opens */ } }}
                  className="absolute inset-0 opacity-0 w-full h-full cursor-pointer" />
              </label>
              <label className={`pill gap-1.5 cursor-pointer focus-within:outline focus-within:outline-[3px] ${file || keepReceipt ? 'bg-ink text-white' : 'bg-fill'}`}>
                <Icon name="camera" size={17} />{file || keepReceipt ? 'Receipt added' : 'Receipt'}
                <input type="file" accept="image/*" aria-label="Add receipt photo" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </label>
              {(file || keepReceipt) && <button type="button" aria-label="Remove receipt" className="pill bg-fill w-11 px-0" onClick={() => { setFile(null); setKeepReceipt(false); }}><Icon name="x" size={16} /></button>}
              {!showNotes && <button type="button" className="pill bg-fill gap-1.5" onClick={() => setShowNotes(true)}><Icon name="note" size={16} />Note</button>}
            </div>
          </div>
          {showNotes && (
            <textarea rows={2} autoFocus={!editing} aria-label="Notes" placeholder="Anything worth remembering" value={notes} {...text}
              onChange={(e) => setNotes(e.target.value)} className="field h-auto py-3 mt-1 resize-none" />
          )}
        </>
      )}

      {view === 'split' && (
        <>
          <div className="sticky top-0 z-10 bg-canvas pt-1 pb-3"><Segmented label="Split method" value={mode} options={MODES} onChange={setMode} /></div>

          {mode === 'itemized' ? (
            <div className="space-y-2">
              {items.map((it, i) => (
                <div key={i} data-item className="bg-white rounded-2xl p-3">
                  <div className="flex items-center gap-1">
                    <input aria-label={`Item ${i + 1} name`} placeholder={`Item ${i + 1}`} value={it.name} {...text}
                      onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                      className="flex-1 min-w-0 h-11 px-1 bg-transparent outline-none text-[16px] font-medium placeholder:text-sub" />
                    <NumBox label={`Item ${i + 1} price`} on={pad === `item/${i}`} {...field(`item/${i}`)} />
                    <button type="button" aria-label={`Remove item ${i + 1}`} className="h-11 w-9 grid place-items-center text-sub" onClick={() => setItems(items.length === 1 ? [blank()] : items.filter((_, j) => j !== i))}><Icon name="x" size={17} /></button>
                  </div>
                  <div role="group" aria-label={`Who had item ${i + 1}`} className="flex flex-wrap gap-1.5 mt-1.5">
                    {members.map((m) => {
                      const on = it.user_ids.includes(m.id), shared = it.user_ids.length === 0;
                      return (
                        <button key={m.id} type="button" aria-pressed={on} onPointerDown={(e) => e.preventDefault()}
                          onClick={() => setItems(items.map((x, j) => (j === i ? { ...x, user_ids: on ? x.user_ids.filter((u) => u !== m.id) : [...x.user_ids, m.id] } : x)))}
                          className={`h-11 px-3.5 rounded-full text-[14px] font-semibold ${on ? 'bg-ink text-white' : shared ? 'bg-marmalade-soft' : 'bg-fill text-sub'}`}>
                          {nameOf(m.id)}
                        </button>
                      );
                    })}
                  </div>
                  {it.user_ids.length === 0 && <p className="caption mt-1.5 px-1">Shared by everyone. Tap names to narrow it down.</p>}
                </div>
              ))}
              <p className="caption px-1 pt-1">
                {itemsSum <= total
                  ? <><span className="num font-semibold text-ink">{formatMoney(total - itemsSum, currency)}</span> tax and tip, shared by what each person had.</>
                  : <><span className="num">{formatMoney(itemsSum - total, currency)}</span> more than the total.</>}
              </p>
              {result.splits && itemsSum > 0 && (
                <p className="caption px-1 num">{result.splits.map((s) => `${nameOf(s.user_id)} ${formatMoney(s.owed, currency)}`).join(' · ')}</p>
              )}
            </div>
          ) : (
            <div className="list">
              {members.map((m) => {
                const on = participants.includes(m.id);
                const who = <><Avatar p={m} size={36} /><span className="flex-1 min-w-0 truncate font-medium">{m.id === me.id ? 'You' : m.full_name}</span></>;
                if (mode === 'equal') return (
                  <button key={m.id} type="button" role="checkbox" aria-checked={on} aria-label={`Include ${m.id === me.id ? 'yourself' : m.full_name}`}
                    onClick={() => setParticipants((p) => (on ? p.filter((x) => x !== m.id) : [...p, m.id]))} className={`list-row w-full text-left ${on ? '' : 'text-sub'}`}>
                    {who}<span className="num text-[15px]">{on && total > 0 ? formatMoney(shareOf(m.id), currency) : ''}</span>
                    <span className={`h-7 w-7 rounded-full grid place-items-center border-2 ${on ? 'bg-ink border-ink text-white' : 'border-[#8D8A80]'}`}>{on && <Icon name="check" size={16} stroke={2.8} />}</span>
                  </button>
                );
                return (
                  <div key={m.id} className="list-row">
                    {who}
                    {mode !== 'exact' && <span className="num caption">{total > 0 && shareOf(m.id) ? formatMoney(shareOf(m.id), currency) : ''}</span>}
                    {mode === 'exact' && <NumBox label={`${m.full_name} owes`} on={pad === `exact/${m.id}`} {...field(`exact/${m.id}`)} />}
                    {mode === 'percent' && <NumBox label={`${m.full_name} percent`} suffix="%" on={pad === `percent/${m.id}`} {...field(`percent/${m.id}`)} />}
                    {mode === 'shares' && <Stepper name={m.full_name} value={sharesOf(m.id)} onChange={(v) => setShares({ ...shares, [m.id]: String(v) })} />}
                  </div>
                );
              })}
            </div>
          )}
          {mode === 'exact' && total > 0 && exactSum !== total && (
            <p className="caption px-1 mt-3"><span className="num font-semibold text-ink">{formatMoney(Math.abs(total - exactSum), currency)}</span> {exactSum < total ? 'left to give out' : 'too much'}</p>
          )}
          {mode === 'percent' && Math.abs(pctSum - 100) > 0.001 && (
            <p className="caption px-1 mt-3"><span className="num font-semibold text-ink">{Math.round(Math.abs(100 - pctSum) * 100) / 100}%</span> {pctSum < 100 ? 'left to give out' : 'too much'}</p>
          )}
        </>
      )}

      {shown && (error || mode === 'equal' || mode === 'shares') && <p role="alert" className="mt-3 text-center text-[15px] font-medium text-danger">{shown}</p>}
    </Sheet>
  );
}

function NumBox({ label, suffix, on, ...input }: { label: string; suffix?: string; on?: boolean } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <span className={`flex items-center h-11 w-[104px] rounded-xl px-3 border ${on ? 'border-ink bg-white' : 'border-transparent bg-fill'}`}>
      <input aria-label={label} placeholder="0" {...input} className="num w-full min-w-0 bg-transparent outline-none text-right text-[17px] font-semibold placeholder:text-sub placeholder:font-normal caret-marmalade" />
      {suffix && <span className="caption ml-0.5">{suffix}</span>}
    </span>
  );
}

function Stepper({ name, value, onChange }: { name: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center h-11 rounded-full bg-fill">
      <button type="button" aria-label={`Fewer shares for ${name}`} className="w-11 h-11 text-[20px]" onClick={() => onChange(Math.max(0, value - 1))}>−</button>
      <span className="num min-w-6 text-center font-semibold" aria-live="polite">{value}</span>
      <button type="button" aria-label={`More shares for ${name}`} className="w-11 h-11 text-[20px]" onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}
