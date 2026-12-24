'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useApp } from '@/components/app-context';
import { Empty, Spinner, useToast } from '@/components/ui';
import { Penny } from '@/components/penny';
import { coverClass, type CoverColor } from '@/lib/types';

type Preview = { id: string; name: string; emoji: string; color: CoverColor; member_count: number };

export default function Join() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const toast = useToast();
  const { groups, refresh } = useApp();
  const [preview, setPreview] = useState<Preview | null | undefined>(undefined);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    supabaseBrowser().rpc('preview_invite', { code }).then(({ data }: { data: unknown }) => setPreview((data as Preview[] | null)?.[0] ?? null));
  }, [code]);

  if (preview === undefined) return <Spinner />;
  if (preview === null) return <Empty mood="staring" title="This link doesn’t work" body="It may have been replaced. Ask whoever sent it for the current one."><Link href="/home" className="btn-soft">Go home</Link></Empty>;

  const already = groups.some((g) => g.id === preview.id);

  async function join() {
    setJoining(true);
    const { data, error } = await supabaseBrowser().rpc('join_group', { code });
    if (error) { toast(error.message); setJoining(false); return; }
    await refresh();
    toast(`You joined ${preview!.name}`);
    router.replace(`/groups/${data}`);
  }

  return (
    <div className="px-5 pt-16 lg:pt-28 max-w-md mx-auto">
      <Penny mood="hello" className="w-44 mx-auto relative z-10 -mb-[29px]" />
      <div className="torn px-8 pt-12 pb-10 text-center">
        <span aria-hidden className={`inline-grid w-20 h-20 rounded-[24px] place-items-center text-[40px] ${coverClass[preview.color] ?? 'bg-cover-fog'}`}>{preview.emoji}</span>
        <h1 className="title mt-4">{preview.name}</h1>
        <p className="text-sub mt-2">{preview.member_count} {Number(preview.member_count) === 1 ? 'person' : 'people'} splitting costs here</p>
      </div>
      {already ? (
        <Link href={`/groups/${preview.id}`} className="btn-ink w-full h-12 mt-6">You’re already in. Open the group</Link>
      ) : (
        <button onClick={join} disabled={joining} className="btn-main w-full h-12 mt-6">{joining ? 'Joining…' : 'Join group'}</button>
      )}
    </div>
  );
}
