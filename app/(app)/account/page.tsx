'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useApp } from '@/components/app-context';
import { LargeTitle } from '@/components/shell';
import { Avatar, useToast } from '@/components/ui';

export default function Account() {
  const { me, refresh } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(me.full_name);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabaseBrowser().from('profiles').update({ full_name: name.trim() || me.full_name }).eq('id', me.id);
    if (error) return toast(error.message);
    await refresh();
    toast('Name saved');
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
        <form onSubmit={save}>
          <p className="section-title px-1">Name your friends see</p>
          <div className="flex gap-2">
            <input className="field bg-white flex-1" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Display name" />
            <button className="btn-ink h-12" disabled={name.trim() === me.full_name}>Save</button>
          </div>
        </form>
        <div className="list mt-8">
          <button onClick={signOut} className="list-row w-full text-owe">Sign out</button>
        </div>
        <p className="caption text-center mt-8">payshare</p>
      </div>
    </>
  );
}
