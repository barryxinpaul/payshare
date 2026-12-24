'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { firstName, today, uploadReceipt } from '@/lib/data';
import {
  CURRENCIES, amountCents, amountText, formatMoney, fromCents, isZeroDecimal, splitEqual, splitExact, splitItemized, splitPercent, splitShares,
  toCents, typedAmount,
  type Split,
} from '@/lib/money';
import { CATEGORIES, categoryEmoji, coverClass, type Expense, type Group, type SplitMeta } from '@/lib/types';
import { useApp } from './app-context';
import { Avatar, Icon, Segmented, Sheet, useToast } from './ui';

type Mode = 'equal' | 'exact' | 'percent' | 'shares' | 'itemized';
type Item = { name: string; price: string; user_ids: string[] };

const MODES: { value: Mode; label: string }[] = [
  { value: 'equal', label: 'Equally' },
  { value: 'exact', label: 'Amounts' },
  { value: 'percent', label: '%' },
  { value: 'shares', label: 'Shares' },
  { value: 'itemized', label: 'Items' },
];

export function ExpenseComposer() {
  const { composer, closeComposer } = useApp();
  if (!composer) return null;
  return <ExpenseForm key={composer.expense?.id ?? composer.groupId ?? 'new'} initialGroupId={composer.groupId} editing={composer.expense} onClose={closeComposer} />;
}

function ExpenseForm({ initialGroupId, editing, onClose }: { initialGroupId?: string; editing?: Expense; onClose: () => void }) {
  const { me, groups, people, refresh } = useApp();
  const router = useRouter();
  const toast = useToast();
  const sb = supabaseBrowser();

  const [groupId, setGroupId] = useState(editing?.group_id ?? initialGroupId ?? groups.find((g) => !g.archived)?.id ?? groups[0]?.id ?? '');
  const group: Group | undefined = groups.find((g) => g.id === groupId);
  // Editing keeps anyone who has since left the group, so their share isn't quietly handed to someone else
  const members = useMemo(() => {
    const list = group?.members ?? [];
    if (!editing) return list;
    const ids = new Set([editing.paid_by, ...editing.splits.map((s) => s.user_id)]);
    list.forEach((m) => ids.delete(m.id));
    return [...list, ...[...ids].map((id) => people.get(id) ?? { id, full_name: 'Former member', email: '', avatar_url: null })];
  }, [group, editing, people]);
  const meta: SplitMeta = editing?.split_meta ?? {};

  const [description, setDescription] = useState(editing?.description ?? '');
  const [amount, setAmount] = useState(editing ? amountText(toCents(editing.amount), editing.currency) : '');
  const [currency, setCurrency] = useState(editing?.currency ?? group?.default_currency ?? 'CAD');
  const [paidBy, setPaidBy] = useState(editing?.paid_by ?? me.id);
  const [date, setDate] = useState(editing?.spent_on ?? today());
  const [category, setCategory] = useState(editing?.category ?? 'general');
  const [showCats, setShowCats] = useState(false);
  const [mode, setMode] = useState<Mode>(editing ? (editing.split_type as Mode) : 'equal');
  const [participants, setParticipants] = useState<string[]>(meta.participants ?? editing?.splits.map((s) => s.user_id) ?? members.map((m) => m.id));
  const [exact, setExact] = useState<Record<string, string>>(meta.exact ?? {});
  const [percent, setPercent] = useState<Record<string, string>>(meta.percent ?? {});
  const [shares, setShares] = useState<Record<string, string>>(meta.shares ?? {});
  const [items, setItems] = useState<Item[]>(meta.items ?? [{ name: '', price: '', user_ids: [] }]);
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [keepReceipt, setKeepReceipt] = useState(!!editing?.receipt_path);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Switching group resets who's involved
  useEffect(() => {
    if (editing) return;
    setParticipants(members.map((m) => m.id));
    setPaidBy(me.id);
    if (group) setCurrency(group.default_currency);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);

  const cents = (v: string | undefined) => amountCents(v || 0, currency);
  const total = cents(amount);

  const result = useMemo((): { splits?: Split[]; error?: string } => {
    if (!group) return { error: 'Pick a group first' };
    if (total <= 0) return { error: 'Enter an amount' };
    try {
      if (mode === 'equal') return { splits: splitEqual(total, members.map((m) => m.id).filter((id) => participants.includes(id)), currency) };
      if (mode === 'exact') return { splits: splitExact(total, Object.fromEntries(members.map((m) => [m.id, cents(exact[m.id])]))) };
      if (mode === 'percent') return { splits: splitPercent(total, Object.fromEntries(members.map((m) => [m.id, Number(percent[m.id] || 0)])), currency) };
      if (mode === 'shares') return { splits: splitShares(total, Object.fromEntries(members.map((m) => [m.id, Number(shares[m.id] ?? 1)])), currency) };
      return { splits: splitItemized(total, items.map((it) => ({ name: it.name, price: cents(it.price), user_ids: it.user_ids })), currency) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [group, total, mode, members, participants, exact, percent, shares, items, currency]);

  const shareOf = (id: string) => result.splits?.find((s) => s.user_id === id)?.owed ?? 0;

  const itemsSum = items.reduce((a, it) => a + cents(it.price), 0);
  const exactSum = members.reduce((a, m) => a + cents(exact[m.id]), 0);
  const pctSum = members.reduce((a, m) => a + Number(percent[m.id] || 0), 0);

  async function save() {
    setError('');
    if (!description.trim()) return setError('Add a description');
    if (result.error || !result.splits) return setError(result.error ?? 'Check the split');
    setSaving(true);
    try {
      let receipt_path: string | null = keepReceipt ? editing?.receipt_path ?? null : null;
      if (file) receipt_path = await uploadReceipt(sb, groupId, file);
      const split_meta: SplitMeta = mode === 'equal' ? { participants }
        : mode === 'exact' ? { exact } : mode === 'percent' ? { percent }
        : mode === 'shares' ? { shares } : { items };
      const { data, error } = await sb.rpc('save_expense', {
        p_id: editing?.id ?? null,
        p_group: groupId,
        p_description: description.trim(),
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
      toast(editing ? 'Expense updated' : 'Expense added');
      onClose();
      if (!editing && !initialGroupId) router.push(`/groups/${groupId}`);
      else if (editing) router.refresh();
      void data;
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (groups.length === 0) {
    return (
      <Sheet open onClose={onClose} title="Add expense">
        <div className="text-center py-10">
          <p className="text-[17px] font-semibold">Start with a group</p>
          <p className="caption mt-1">Expenses live inside a group, even if it’s just you and one friend.</p>
          <button className="btn-ink mt-5" onClick={() => { onClose(); router.push('/groups/new'); }}>Create a group</button>
        </div>
      </Sheet>
    );
  }

  const zero = isZeroDecimal(currency);

  return (
    <Sheet open onClose={onClose} title={editing ? 'Edit expense' : 'Add expense'}
      action={<button onClick={save} disabled={saving} className="text-[17px] font-semibold disabled:opacity-40">{saving ? 'Saving…' : 'Save'}</button>}>

      {/* Group picker */}
      <div className="flex items-center gap-2 py-2">
        <span className="caption">In</span>
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {(editing ? groups.filter((g) => g.id === groupId) : groups.filter((g) => !g.archived || g.id === groupId)).map((g) => (
            <button key={g.id} type="button" onClick={() => setGroupId(g.id)}
              className={`shrink-0 flex items-center gap-1.5 h-8 pl-1 pr-3 rounded-full text-[14px] font-medium border transition ${g.id === groupId ? 'bg-white border-ink/15 shadow-sm' : 'border-transparent text-ink/60'}`}>
              <span className={`w-6 h-6 rounded-full grid place-items-center text-[12px] ${coverClass[g.color]}`}>{g.emoji}</span>{g.name}
            </button>
          ))}
        </div>
      </div>

      {/* Description + amount, Splitwise-style */}
      <div className="bg-white rounded-2xl p-4 mt-2 space-y-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setShowCats((v) => !v)} aria-label="Category"
            className="h-12 w-12 shrink-0 rounded-xl bg-fill text-[24px] grid place-items-center">{categoryEmoji(category)}</button>
          <input autoFocus={!editing} className="flex-1 min-w-0 text-[19px] font-medium outline-none placeholder:text-sub border-b border-hair focus:border-ink h-12"
            placeholder="What was it for?" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={120} />
        </div>
        {showCats && (
          <div className="grid grid-cols-4 gap-2 animate-fade">
            {CATEGORIES.map((c) => (
              <button key={c.id} type="button" onClick={() => { setCategory(c.id); setShowCats(false); }}
                className={`rounded-xl py-2 text-[12px] flex flex-col items-center gap-0.5 ${category === c.id ? 'bg-ink text-white' : 'bg-fill'}`}>
                <span className="text-[20px]">{c.emoji}</span>{c.label}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-3">
          <select aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)}
            className="h-12 w-12 shrink-0 rounded-xl bg-fill text-[13px] font-semibold text-center appearance-none outline-none">
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <input inputMode="decimal" className="num flex-1 min-w-0 text-[34px] font-semibold outline-none placeholder:text-hair border-b border-hair focus:border-ink h-14"
            placeholder={zero ? '0' : '0.00'} value={amount} onChange={(e) => setAmount(typedAmount(e.target.value, currency))} />
        </div>
      </div>

      {/* Paid by */}
      <p className="section-title">Paid by</p>
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {members.map((m) => (
          <button key={m.id} type="button" onClick={() => setPaidBy(m.id)}
            className={`shrink-0 flex items-center gap-2 h-10 pl-1 pr-3.5 rounded-full text-[14px] font-medium transition ${paidBy === m.id ? 'bg-ink text-white' : 'bg-white'}`}>
            <Avatar p={m} size={32} /> {m.id === me.id ? 'You' : firstName(m)}
          </button>
        ))}
      </div>

      {/* Split */}
      <p className="section-title">Split</p>
      <Segmented label="Split method" value={mode} options={MODES} onChange={setMode} />

      {mode !== 'itemized' ? (
        <div className="list mt-3">
          {members.map((m) => {
            const on = participants.includes(m.id);
            return (
              <div key={m.id} className="list-row">
                <Avatar p={m} size={34} />
                <span className="flex-1 min-w-0 truncate text-[16px]">{m.id === me.id ? 'You' : m.full_name}</span>
                {mode === 'equal' && (
                  <>
                    <span className={`num text-[15px] ${on ? '' : 'text-sub'}`}>{on && total > 0 ? formatMoney(shareOf(m.id), currency) : ''}</span>
                    <button type="button" role="checkbox" aria-checked={on} aria-label={`Include ${m.full_name}`}
                      onClick={() => setParticipants((p) => on ? p.filter((x) => x !== m.id) : [...p, m.id])}
                      className={`h-7 w-7 rounded-full grid place-items-center border-2 transition ${on ? 'bg-ink border-ink text-white' : 'border-hair'}`}>
                      {on && <Icon name="check" size={16} stroke={2.6} />}
                    </button>
                  </>
                )}
                {mode === 'exact' && (
                  <NumIn value={exact[m.id] ?? ''} onChange={(v) => setExact({ ...exact, [m.id]: v })} prefix={currency} label={`${m.full_name} owes`} />
                )}
                {mode === 'percent' && (
                  <>
                    <span className="num caption w-16 text-right">{total > 0 && shareOf(m.id) ? formatMoney(shareOf(m.id), currency) : ''}</span>
                    <NumIn value={percent[m.id] ?? ''} onChange={(v) => setPercent({ ...percent, [m.id]: v })} suffix="%" label={`${m.full_name} percent`} />
                  </>
                )}
                {mode === 'shares' && (
                  <>
                    <span className="num caption w-16 text-right">{total > 0 && shareOf(m.id) ? formatMoney(shareOf(m.id), currency) : ''}</span>
                    <Stepper value={Number(shares[m.id] ?? 1)} onChange={(v) => setShares({ ...shares, [m.id]: String(v) })} />
                  </>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {items.map((it, i) => (
            <div key={i} className="bg-white rounded-2xl p-3">
              <div className="flex gap-2">
                <input className="field h-10 flex-1" placeholder={`Item ${i + 1}`} value={it.name}
                  onChange={(e) => setItems(items.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
                <NumIn value={it.price} onChange={(v) => setItems(items.map((x, j) => j === i ? { ...x, price: v } : x))} prefix={currency} label={`Item ${i + 1} price`} />
                <button type="button" aria-label="Remove item" className="text-sub px-1" onClick={() => setItems(items.filter((_, j) => j !== i))}><Icon name="x" size={18} /></button>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {members.map((m) => {
                  const on = it.user_ids.includes(m.id);
                  return (
                    <button key={m.id} type="button"
                      onClick={() => setItems(items.map((x, j) => j === i ? { ...x, user_ids: on ? x.user_ids.filter((u) => u !== m.id) : [...x.user_ids, m.id] } : x))}
                      className={`h-8 pl-0.5 pr-3 rounded-full flex items-center gap-1.5 text-[13px] font-medium ${on ? 'bg-ink text-white' : 'bg-fill text-ink/70'}`}>
                      <Avatar p={m} size={28} />{m.id === me.id ? 'You' : firstName(m)}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <button type="button" className="btn-soft w-full" onClick={() => setItems([...items, { name: '', price: '', user_ids: [] }])}>
            <Icon name="plus" size={18} /> Add item
          </button>
          <p className="caption px-1">
            Items <span className="num">{formatMoney(itemsSum, currency)}</span>. Tax and tip <span className="num">{formatMoney(Math.max(total - itemsSum, 0), currency)}</span>, shared in proportion to what each person ordered.
          </p>
          {result.splits && (
            <div className="list">
              {result.splits.map((s) => (
                <div key={s.user_id} className="list-row min-h-[48px]">
                  <Avatar p={members.find((m) => m.id === s.user_id)} size={28} />
                  <span className="flex-1">{s.user_id === me.id ? 'You' : firstName(members.find((m) => m.id === s.user_id))}</span>
                  <span className="num font-semibold">{formatMoney(s.owed, currency)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {mode === 'exact' && total > 0 && (
        <p className={`caption px-1 mt-2 ${exactSum === total ? '' : 'text-owe'}`}>
          <span className="num">{formatMoney(exactSum, currency)}</span> of <span className="num">{formatMoney(total, currency)}</span>
          {exactSum !== total && <>, <span className="num">{formatMoney(Math.abs(total - exactSum), currency)}</span> {exactSum < total ? 'left' : 'over'}</>}
        </p>
      )}
      {mode === 'percent' && (
        <p className={`caption px-1 mt-2 ${Math.abs(pctSum - 100) < 0.001 ? '' : 'text-owe'}`}><span className="num">{Math.round(pctSum * 100) / 100}%</span> of 100%</p>
      )}

      {/* Details */}
      <p className="section-title">Details</p>
      <div className="list">
        <label className="list-row">
          <span className="flex-1">Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="bg-transparent text-right outline-none text-ink/80" />
        </label>
        <label className="list-row cursor-pointer">
          <Icon name="camera" size={20} className="text-sub" />
          <span className="flex-1">{file ? file.name : keepReceipt ? 'Receipt attached' : 'Add receipt photo'}</span>
          {(file || keepReceipt) ? (
            <button type="button" className="text-[15px] text-owe" onClick={(e) => { e.preventDefault(); setFile(null); setKeepReceipt(false); }}>Remove</button>
          ) : <Icon name="chevron" size={18} className="text-sub" />}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <div className="px-4 py-3">
          <textarea rows={2} placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)}
            className="w-full resize-none outline-none placeholder:text-sub bg-transparent" />
        </div>
      </div>

      {(error || (result.error && total > 0)) && <p role="alert" className="mt-4 px-1 text-[14px] text-owe">{error || result.error}</p>}
      <button onClick={save} disabled={saving} className="btn-ink w-full h-12 mt-5">{saving ? 'Saving…' : editing ? 'Save changes' : 'Add expense'}</button>
    </Sheet>
  );
}

function NumIn({ value, onChange, prefix, suffix, label }: { value: string; onChange: (v: string) => void; prefix?: string; suffix?: string; label: string }) {
  return (
    <div className="flex items-center h-10 rounded-xl bg-fill px-2.5 w-[112px] focus-within:bg-white focus-within:ring-2 focus-within:ring-ink/10">
      {prefix && <span className="text-[11px] font-semibold text-sub mr-1">{prefix}</span>}
      <input aria-label={label} inputMode="decimal" className="num w-full bg-transparent outline-none text-right text-[16px]" placeholder="0"
        value={value} onChange={(e) => onChange(typedAmount(e.target.value))} />
      {suffix && <span className="text-[13px] text-sub ml-0.5">{suffix}</span>}
    </div>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center h-9 rounded-xl bg-fill">
      <button type="button" aria-label="Fewer shares" className="w-9 h-9 text-[20px] text-ink/70" onClick={() => onChange(Math.max(0, value - 1))}>−</button>
      <span className="num w-6 text-center font-semibold">{value}</span>
      <button type="button" aria-label="More shares" className="w-9 h-9 text-[20px] text-ink/70" onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}
