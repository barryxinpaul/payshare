'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useApp } from '@/components/app-context';
import { Page, PageTitle } from '@/components/shell';
import { Icon, useToast } from '@/components/ui';
import { NOBODY, PeoplePicker, finalPick, pickedCount, type Picked } from '@/components/people-picker';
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
  const [picked, setPicked] = useState<Picked>(NOBODY);
  const [looks, setLooks] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const n = pickedCount(picked);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Give the group a name');
    setSaving(true);
    const { data, error } = await supabaseBrowser().from('groups')
      .insert({ name: name.trim(), emoji, color, default_currency: currency, created_by: me.id })
      .select('id').single();
    if (error) { setError(error.message); setSaving(false); return; }
    let addError = '';
    try { await addMembers(supabaseBrowser(), data.id, finalPick(picked)); } catch (e) { addError = (e as Error).message; }
    await refresh();
    toast(addError ? `Group made, but some people couldn’t be added: ${addError}` : 'Group made. Penny’s on it');
    router.push(n ? `/groups/${data.id}` : `/groups/${data.id}?invite=1`);
  }

  return (
    <Page>
      <PageTitle title="New group" back={{ href: '/home', label: 'Home' }} />
      <form onSubmit={create}>
        <div className="flex gap-3">
          <button type="button" onClick={() => setLooks((v) => !v)} aria-expanded={looks} aria-label="Change icon, cover and currency"
            className={`h-14 w-14 shrink-0 rounded-2xl grid place-items-center text-[28px] ${coverClass[color]}`}>{emoji}</button>
          <input autoFocus className="field h-14 text-[18px] font-semibold placeholder:font-normal" placeholder="Lake trip, Flat 3B…" maxLength={60}
            value={name} onChange={(e) => { setName(e.target.value); setError(''); }} aria-label="Group name" />
        </div>

        <h2 className="section-title">Who’s in?</h2>
        <PeoplePicker value={picked} onChange={setPicked} />

        {error && <p role="alert" className="mt-4 text-[15px] font-medium text-danger">{error}</p>}
        <button className="btn-main w-full h-[54px] mt-6 text-[17px]" disabled={saving}>{saving ? 'Creating…' : n ? `Create group with ${n} ${n === 1 ? 'friend' : 'friends'}` : 'Create group'}</button>

        <button type="button" onClick={() => setLooks((v) => !v)} aria-expanded={looks} className="mt-4 h-11 flex items-center gap-1.5 text-[15px] text-sub">
          Icon, cover and currency <Icon name="chevron" size={16} className={looks ? 'rotate-90' : ''} />
        </button>
        {looks && (
          <div className="animate-fade">
            <div className="grid grid-cols-8 gap-2 mt-2">
              {GROUP_EMOJI.map((em) => (
                <button key={em} type="button" onClick={() => setEmoji(em)} aria-pressed={emoji === em}
                  className={`aspect-square rounded-xl text-[22px] grid place-items-center bg-white ${emoji === em ? 'outline outline-[3px] outline-ink' : ''}`}>{em}</button>
              ))}
            </div>
            <div className="flex justify-between max-w-[360px] mt-5">
              {COVERS.map((c) => (
                <button key={c} type="button" onClick={() => setColor(c)} aria-label={c} aria-pressed={color === c}
                  className={`h-11 w-11 rounded-full ${coverClass[c]} ${color === c ? 'ring-[3px] ring-offset-2 ring-offset-canvas ring-ink' : ''}`} />
              ))}
            </div>
            <label className="flex items-center justify-between mt-5 bg-white rounded-2xl px-4 h-14">Main currency
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="bg-transparent outline-none h-11 font-semibold">
                {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <p className="caption px-1 mt-2">Any expense can use another currency. Each one gets its own balance.</p>
          </div>
        )}
      </form>
    </Page>
  );
}
