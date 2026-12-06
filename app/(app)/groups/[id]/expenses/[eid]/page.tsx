'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useApp } from '@/components/app-context';
import { Avatar, Empty, Icon, Spinner, useToast } from '@/components/ui';
import { firstName, getComments, receiptUrl, timeAgo } from '@/lib/data';
import { formatMoney, toCents } from '@/lib/money';
import { categoryEmoji, coverClass, type Profile } from '@/lib/types';

const SPLIT_LABEL = { equal: 'Split equally', exact: 'Split by exact amounts', percent: 'Split by percentage', shares: 'Split by shares', itemized: 'Split by receipt items' };

export default function ExpensePage() {
  const { id, eid } = useParams<{ id: string; eid: string }>();
  const router = useRouter();
  const toast = useToast();
  const sb = supabaseBrowser();
  const { me, groups, expenses, people, loading, openComposer, refresh } = useApp();
  const e = expenses.find((x) => x.id === eid);
  const group = groups.find((g) => g.id === id);

  const [receipt, setReceipt] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  const [comments, setComments] = useState<{ id: string; body: string; created_at: string; user_id: string; profiles: Profile }[]>([]);
  const [draft, setDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (e?.receipt_path) receiptUrl(sb, e.receipt_path).then(setReceipt); else setReceipt(null);
  }, [e?.receipt_path, sb]);
  useEffect(() => { getComments(sb, eid).then(setComments).catch(() => {}); }, [eid, sb]);

  if (loading) return <Spinner />;
  if (!e || !group) return <Empty emoji="🧾" title="Expense not found" body="It may have been deleted."><Link href={`/groups/${id}`} className="btn-soft">Back to group</Link></Empty>;

  const name = (uid: string) => (uid === me.id ? 'You' : people.get(uid)?.full_name ?? 'Former member');

  async function post(ev: React.FormEvent) {
    ev.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    const { error } = await sb.from('comments').insert({ expense_id: eid, user_id: me.id, body });
    if (error) { toast(error.message); setDraft(body); return; }
    setComments(await getComments(sb, eid));
  }

  async function del() {
    const { error } = await sb.from('expenses').delete().eq('id', eid);
    if (error) return toast(error.message);
    if (e?.receipt_path) await sb.storage.from('receipts').remove([e.receipt_path]);
    await refresh();
    toast('Expense deleted');
    router.push(`/groups/${id}`);
  }

  return (
    <div className="max-w-2xl lg:px-10 lg:pt-8">
      <section className={`${coverClass[group.color]} lg:rounded-tile px-5 pt-5 pb-7`}>
        <div className="flex items-center justify-between">
          <Link href={`/groups/${id}`} className="inline-flex items-center -ml-1.5 text-[17px] text-ink/70"><Icon name="back" size={22} /> {group.name}</Link>
          <button onClick={() => openComposer({ groupId: id, expense: e })} className="h-9 px-4 rounded-full bg-white/70 text-[15px] font-medium">Edit</button>
        </div>
        <div className="mt-5 flex items-start gap-4">
          <span className="h-16 w-16 rounded-2xl bg-white/70 grid place-items-center text-[32px] shrink-0">{categoryEmoji(e.category)}</span>
          <div className="min-w-0">
            <h1 className="text-[24px] font-bold tracking-tight leading-tight">{e.description}</h1>
            <p className="num text-[38px] font-semibold leading-tight mt-1">{formatMoney(toCents(e.amount), e.currency)}</p>
            <p className="text-[14px] text-ink/60 mt-1">
              {new Date(e.spent_on + 'T12:00:00').toLocaleDateString('en-CA', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' })}
            </p>
          </div>
        </div>
      </section>

      <div className="px-5 lg:px-0">
        <p className="section-title px-1">{name(e.paid_by)} paid <span className="num">{formatMoney(toCents(e.amount), e.currency)}</span>. {SPLIT_LABEL[e.split_type]}.</p>
        <div className="list">
          {e.splits.map((s) => (
            <div key={s.user_id} className="list-row">
              <Avatar p={people.get(s.user_id)} size={34} />
              <span className="flex-1">{name(s.user_id)} {s.user_id === me.id ? 'owe' : 'owes'}</span>
              <span className="num font-semibold">{formatMoney(toCents(s.owed), e.currency)}</span>
            </div>
          ))}
        </div>

        {e.split_type === 'itemized' && e.split_meta?.items && (
          <>
            <p className="section-title px-1">Receipt items</p>
            <div className="list">
              {e.split_meta.items.filter((it) => Number(it.price) > 0).map((it, i) => (
                <div key={i} className="list-row">
                  <div className="flex-1 min-w-0">
                    <p className="truncate">{it.name || `Item ${i + 1}`}</p>
                    <p className="caption truncate">{it.user_ids.map((u) => u === me.id ? 'You' : firstName(people.get(u))).join(', ')}</p>
                  </div>
                  <span className="num">{formatMoney(toCents(it.price), e.currency)}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {e.notes && (<><p className="section-title px-1">Notes</p><div className="list"><p className="list-row whitespace-pre-wrap">{e.notes}</p></div></>)}

        {e.receipt_path && (
          <>
            <p className="section-title px-1">Receipt</p>
            {receipt ? (
              <button onClick={() => setZoom(true)} className="block w-full bg-white rounded-2xl p-2">
                <img src={receipt} alt={`Receipt for ${e.description}`} className="w-full max-h-80 object-cover rounded-xl" />
              </button>
            ) : <div className="bg-white rounded-2xl h-40 animate-pulse" />}
          </>
        )}

        <p className="section-title px-1">Comments</p>
        <div className="list">
          {comments.map((c) => (
            <div key={c.id} className="list-row items-start">
              <Avatar p={c.profiles} size={32} />
              <div className="flex-1 min-w-0">
                <p className="text-[14px]"><span className="font-semibold">{c.user_id === me.id ? 'You' : firstName(c.profiles)}</span> <span className="caption">{timeAgo(c.created_at)}</span></p>
                <p className="text-[15px] whitespace-pre-wrap break-words">{c.body}</p>
              </div>
            </div>
          ))}
          <form onSubmit={post} className="flex items-center gap-2 px-3 py-2">
            <input value={draft} onChange={(ev) => setDraft(ev.target.value)} placeholder="Add a comment" maxLength={1000}
              className="flex-1 h-10 bg-fill rounded-full px-4 outline-none text-[15px]" aria-label="Comment" />
            <button aria-label="Post comment" disabled={!draft.trim()} className="h-10 w-10 rounded-full bg-ink text-white grid place-items-center disabled:opacity-30"><Icon name="send" size={18} stroke={2.2} /></button>
          </form>
        </div>

        <p className="caption px-1 mt-6">Added by {name(e.created_by)} {timeAgo(e.created_at)}{e.updated_at !== e.created_at && `, last edited ${timeAgo(e.updated_at)}`}.</p>

        <div className="mt-4 mb-6">
          {confirmDelete ? (
            <div className="bg-white rounded-2xl p-4 animate-pop">
              <p className="font-semibold">Delete this expense?</p>
              <p className="caption mt-1">Balances update for everyone in the group.</p>
              <div className="flex gap-2 mt-3">
                <button className="btn-soft flex-1" onClick={() => setConfirmDelete(false)}>Cancel</button>
                <button className="btn flex-1 bg-owe text-white" onClick={del}>Delete</button>
              </div>
            </div>
          ) : (
            <button className="list w-full list-row text-owe justify-center" onClick={() => setConfirmDelete(true)}><Icon name="trash" size={18} />Delete expense</button>
          )}
        </div>
      </div>

      {zoom && receipt && (
        <div className="fixed inset-0 z-50 bg-black/90 grid place-items-center p-4 animate-fade" onClick={() => setZoom(false)} role="dialog" aria-label="Receipt">
          <img src={receipt} alt="" className="max-h-full max-w-full rounded-lg" />
        </div>
      )}
    </div>
  );
}
