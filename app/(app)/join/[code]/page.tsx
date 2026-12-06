'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useApp } from '@/components/app-context';
import { Empty, Spinner, useToast } from '@/components/ui';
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
  if (preview === null) return <Empty emoji="🔗" title="This invite link doesn’t work" body="It may have been replaced with a new one. Ask whoever sent it for the current link."><Link href="/home" className="btn-soft">Go home</Link></Empty>;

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
    <div className="px-5 pt-10 lg:pt-20 max-w-md mx-auto">
      <div className={`rounded-tile ${coverClass[preview.color] ?? 'bg-cover-fog'} p-8 text-center animate-pop`}>
        <div className="text-[64px] leading-none">{preview.emoji}</div>
        <h1 className="mt-4 text-[26px] font-bold tracking-tight">{preview.name}</h1>
        <p className="text-[15px] text-ink/60 mt-1">{preview.member_count} {Number(preview.member_count) === 1 ? 'person' : 'people'} splitting costs here</p>
      </div>
      {already ? (
        <Link href={`/groups/${preview.id}`} className="btn-ink w-full h-12 mt-6">You’re already in. Open the group</Link>
      ) : (
        <button onClick={join} disabled={joining} className="btn-ink w-full h-12 mt-6">{joining ? 'Joining…' : 'Join group'}</button>
      )}
    </div>
  );
}
