'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useApp } from '@/components/app-context';
import { LargeTitle } from '@/components/shell';
import { useToast } from '@/components/ui';
import { PeoplePicker, pickedCount, type Picked } from '@/components/people-picker';
import { addMembers } from '@/lib/data';
import { CURRENCIES } from '@/lib/money';
import { COVERS, GROUP_EMOJI, coverClass, type CoverColor } from '@/lib/types';

export default function NewGroup() {
  const { me, refresh } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('✨');
  const [color, setColor] = useState<CoverColor>('tide');
  const [currency, setCurrency] = useState('CAD');
  const [picked, setPicked] = useState<Picked>({ userIds: [], emails: [] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Give the group a name');
    setSaving(true);
    const { data, error } = await supabaseBrowser().from('groups')
      .insert({ name: name.trim(), emoji, color, default_currency: currency, created_by: me.id })
      .select('id').single();
    if (error) { setError(error.message); setSaving(false); return; }
    let addError = '';
    try { await addMembers(supabaseBrowser(), data.id, picked); } catch (e) { addError = (e as Error).message; }
    await refresh();
    toast(addError ? `Group created, but some people couldn’t be added: ${addError}` : 'Group created');
    router.push(pickedCount(picked) ? `/groups/${data.id}` : `/groups/${data.id}?invite=1`);
  }

  return (
    <>
      <LargeTitle title="New group" back={{ href: '/home', label: 'Home' }} />
      <form onSubmit={create} className="px-5 lg:px-10 max-w-xl">
        {/* Live cover preview */}
        <div className={`mt-4 rounded-tile h-40 grid place-items-center text-[64px] transition-colors ${coverClass[color]}`}>{emoji}</div>

        <input autoFocus className="field mt-4 h-14 text-[20px] font-semibold bg-white" placeholder="Group name" maxLength={60}
          value={name} onChange={(e) => setName(e.target.value)} aria-label="Group name" />

        <p className="section-title px-1">Icon</p>
        <div className="grid grid-cols-8 gap-2">
          {GROUP_EMOJI.map((em) => (
            <button key={em} type="button" onClick={() => setEmoji(em)} aria-pressed={emoji === em}
              className={`aspect-square rounded-xl text-[22px] grid place-items-center ${emoji === em ? 'bg-ink' : 'bg-white'}`}>{em}</button>
          ))}
        </div>

        <p className="section-title px-1">Cover</p>
        <div className="flex gap-3">
          {COVERS.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)} aria-label={c} aria-pressed={color === c}
              className={`h-10 w-10 rounded-full ${coverClass[c]} ${color === c ? 'ring-2 ring-offset-2 ring-offset-canvas ring-ink' : ''}`} />
          ))}
        </div>

        <p className="section-title px-1">Add friends</p>
        <PeoplePicker value={picked} onChange={setPicked} />

        <p className="section-title px-1">Main currency</p>
        <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="field bg-white" aria-label="Main currency">
          {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <p className="caption px-1 mt-2">You can still add expenses in other currencies. Balances are kept separately for each one.</p>

        {error && <p role="alert" className="mt-4 text-[14px] text-owe">{error}</p>}
        <button className="btn-ink w-full h-12 mt-6" disabled={saving}>{saving ? 'Creating…' : pickedCount(picked) ? `Create group with ${pickedCount(picked)} ${pickedCount(picked) === 1 ? 'friend' : 'friends'}` : 'Create group'}</button>
      </form>
    </>
  );
}
