'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useApp } from '@/components/app-context';
import { LargeTitle } from '@/components/shell';
import { Avatar, useToast } from '@/components/ui';
import { METHODS, normalizeHandles } from '@/lib/payments';
import type { PaymentHandles } from '@/lib/types';

export default function Account() {
  const { me, refresh } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(me.full_name);
  const [handles, setHandles] = useState<PaymentHandles>(me.payment_handles ?? {});
  const [savingPay, setSavingPay] = useState(false);

  const original = JSON.stringify(normalizeHandles(me.payment_handles ?? {}));
  const changed = JSON.stringify(normalizeHandles(handles)) !== original;

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabaseBrowser().from('profiles').update({ full_name: name.trim() || me.full_name }).eq('id', me.id);
    if (error) return toast(error.message);
    await refresh();
    toast('Name saved');
  }
  async function savePay(e: React.FormEvent) {
    e.preventDefault();
    setSavingPay(true);
    const clean = normalizeHandles(handles);
    const { error } = await supabaseBrowser().from('profiles').update({ payment_handles: clean }).eq('id', me.id);
    setSavingPay(false);
    if (error) return toast(error.message);
    setHandles(clean);
    await refresh();
    toast('Payment details saved');
  }
  async function signOut() {
    await supabaseBrowser().auth.signOut();
    router.replace('/');
    router.refresh();
  }

  return (
    <>
      <LargeTitle title="Account" />
      <div className="px-5 lg:px-10 mt-3 max-w-xl">
        <div className="bg-white rounded-tile p-6 flex flex-col items-center text-center">
          <Avatar p={me} size={84} />
          <p className="mt-3 text-[20px] font-semibold">{me.full_name}</p>
          <p className="caption">{me.email}</p>
        </div>

        <form onSubmit={saveName}>
          <p className="section-title px-1">Name your friends see</p>
          <div className="flex gap-2">
            <input className="field bg-white flex-1" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Display name" />
            <button className="btn-ink h-12" disabled={name.trim() === me.full_name}>Save</button>
          </div>
        </form>

        <form onSubmit={savePay}>
          <p className="section-title px-1">How friends can pay you</p>
          <div className="list">
            {METHODS.map((m) => (
              <label key={m.key} className="list-row">
                <span className="w-[118px] shrink-0 text-[15px]">{m.label}</span>
                <input className="flex-1 min-w-0 bg-transparent outline-none text-[15px] placeholder:text-sub text-right"
                  placeholder={m.placeholder} value={handles[m.key] ?? ''} aria-label={m.hint}
                  autoCapitalize="off" autoCorrect="off" spellCheck={false}
                  onChange={(e) => setHandles({ ...handles, [m.key]: e.target.value })} />
              </label>
            ))}
          </div>
          <p className="caption px-1 mt-2">Fill in any you use. Only people in your groups see these, when they settle up with you.</p>
          <button className="btn-ink w-full h-12 mt-4" disabled={!changed || savingPay}>{savingPay ? 'Saving…' : 'Save payment details'}</button>
        </form>

        <div className="list mt-8">
          <button onClick={signOut} className="list-row w-full text-owe">Sign out</button>
        </div>
        <p className="caption text-center mt-8">payshare</p>
      </div>
    </>
  );
}
