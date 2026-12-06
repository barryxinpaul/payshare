'use client';

import Link from 'next/link';
import { useApp } from './app-context';
import { Avatar, Empty } from './ui';
import { timeAgo } from '@/lib/data';
import { formatMoney, toCents } from '@/lib/money';
import type { Activity } from '@/lib/types';

const VERB: Record<Activity['kind'], string> = {
  expense_added: 'added',
  expense_edited: 'updated',
  expense_deleted: 'deleted',
  payment: '',
  member_joined: '',
  comment: 'commented on',
};

export function ActivityList({ items, showGroup = true }: { items: Activity[]; showGroup?: boolean }) {
  const { me, people } = useApp();
  if (items.length === 0) return <div className="bg-white rounded-tile"><Empty emoji="🌱" title="Nothing here yet" body="New expenses, payments and comments show up here." /></div>;

  return (
    <div className="list">
      {items.map((a) => {
        const who = a.actor === me.id ? 'You' : a.actor_name ?? 'Someone';
        const p = a.actor ? people.get(a.actor) ?? { id: a.actor, full_name: a.actor_name ?? '?', avatar_url: null } : null;
        const linkable = a.expense_id && a.kind !== 'expense_deleted';
        const body = (
          <>
            <Avatar p={p} size={38} />
            <div className="flex-1 min-w-0">
              <p className="text-[15px] leading-snug">
                {a.kind === 'payment' || a.kind === 'member_joined' ? (
                  <span>{youify(a.summary, me.full_name)}</span>
                ) : (
                  <>
                    <span className="font-semibold">{who}</span> {VERB[a.kind]} <span className={`font-medium ${a.kind === 'expense_deleted' ? 'line-through text-sub' : ''}`}>“{a.summary}”</span>
                  </>
                )}
                {showGroup && a.group_name && <span className="text-sub"> in {a.group_emoji} {a.group_name}</span>}
              </p>
              <p className="caption mt-0.5">
                {a.amount != null && a.currency && <span className="num font-medium text-ink/70">{formatMoney(toCents(a.amount), a.currency)}  </span>}
                {timeAgo(a.created_at)}
              </p>
            </div>
          </>
        );
        return linkable ? (
          <Link key={a.id} href={`/groups/${a.group_id}/expenses/${a.expense_id}`} className="list-row items-start hover:bg-fill/40">{body}</Link>
        ) : (
          <div key={a.id} className="list-row items-start">{body}</div>
        );
      })}
    </div>
  );
}

function youify(text: string, myName: string) {
  if (!myName) return text;
  const re = new RegExp(escape(myName), 'g');
  return text.replace(re, (_m, offset: number) => (offset === 0 ? 'You' : 'you'));
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
