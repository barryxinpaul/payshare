'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useApp } from '@/components/app-context';
import { LargeTitle } from '@/components/shell';
import { Avatar, Empty, Icon, Money } from '@/components/ui';
import { balancesWith, type Debt } from '@/lib/money';
import { coverClass } from '@/lib/types';

export default function Friends() {
  const { me, groups, people, debtsByGroup, openSettle } = useApp();
  const [open, setOpen] = useState<string | null>(null);

  const friends = useMemo(() => {
    const rows = [...people.values()].filter((p) => p.id !== me.id).map((p) => {
      const total = new Map<string, number>();
      const byGroup: { g: (typeof groups)[number]; cur: string; v: number; debt?: Debt }[] = [];
      for (const g of groups) {
        if (!g.members.some((m) => m.id === p.id)) continue;
        const debts = debtsByGroup.get(g.id) ?? [];
        const withP = balancesWith(me.id, debts).get(p.id);
        for (const [cur, v] of withP ?? []) {
          if (!v) continue;
          total.set(cur, (total.get(cur) ?? 0) + v);
          byGroup.push({ g, cur, v, debt: debts.find((d) => (d.from === p.id && d.to === me.id) || (d.to === p.id && d.from === me.id)) });
        }
      }
      return { p, total: [...total].filter(([, v]) => v !== 0), byGroup };
    });
    return rows.sort((a, b) => Number(b.total.length > 0) - Number(a.total.length > 0) || a.p.full_name.localeCompare(b.p.full_name));
  }, [people, groups, debtsByGroup, me.id]);

  return (
    <>
      <LargeTitle title="Friends" />
      <div className="px-5 lg:px-10 mt-3 max-w-2xl">
        {friends.length === 0 ? (
          <div className="bg-white rounded-tile">
            <Empty emoji="👋" title="No friends here yet" body="Anyone who joins one of your groups shows up here with your balance across all groups." />
          </div>
        ) : (
          <div className="list">
            {friends.map(({ p, total, byGroup }) => (
              <div key={p.id}>
                <button className="list-row w-full text-left" onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}>
                  <Avatar p={p} size={42} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[16px] font-medium truncate">{p.full_name}</p>
                    {total.length === 0 ? <p className="caption">settled up</p> : total.map(([c, v]) => (
                      <p key={c} className={`text-[13px] ${v > 0 ? 'text-owed' : 'text-owe'}`}>
                        {v > 0 ? 'owes you' : 'you owe'} <Money cents={Math.abs(v)} currency={c} tone="plain" className="font-semibold" />
                      </p>
                    ))}
                  </div>
                  {byGroup.length > 0 && <Icon name="chevron" size={18} className={`text-sub transition-transform ${open === p.id ? 'rotate-90' : ''}`} />}
                </button>
                {open === p.id && byGroup.length > 0 && (
                  <div className="bg-fill/50 px-4 pb-3 pt-1 space-y-1 animate-fade">
                    {byGroup.map((b, i) => (
                      <div key={i} className="flex items-center gap-3 py-1.5">
                        <span className={`w-7 h-7 rounded-lg grid place-items-center text-[14px] ${coverClass[b.g.color]}`}>{b.g.emoji}</span>
                        <Link href={`/groups/${b.g.id}`} className="flex-1 truncate text-[14px]">{b.g.name}</Link>
                        <Money cents={b.v} currency={b.cur} className="text-[14px] font-semibold" />
                        {b.debt && <button onClick={() => openSettle({ groupId: b.g.id, debt: b.debt })} className="h-7 px-3 rounded-full bg-white text-[12px] font-semibold">Settle</button>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
