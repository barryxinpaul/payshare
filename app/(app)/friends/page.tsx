'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useApp } from '@/components/app-context';
import { Page, PageTitle } from '@/components/shell';
import { Avatar, Empty, Icon, Money } from '@/components/ui';
import { balancesWith, debtBetween, type Debt } from '@/lib/money';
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
          byGroup.push({ g, cur, v, debt: debtBetween(debts, p.id, me.id, cur) });
        }
      }
      return { p, total: [...total].filter(([, v]) => v !== 0), byGroup };
    });
    return rows.sort((a, b) => Number(b.total.length > 0) - Number(a.total.length > 0) || a.p.full_name.localeCompare(b.p.full_name));
  }, [people, groups, debtsByGroup, me.id]);

  return (
    <Page>
      <PageTitle title="Friends" />
        {friends.length === 0 ? (
          <Empty mood="hello" title="Just you and Penny" body="Anyone in a group with you shows up here, with where you stand across all of them." />
        ) : (
          <div className="list">
            {friends.map(({ p, total, byGroup }) => (
              <div key={p.id}>
                <button className="list-row w-full text-left" onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}>
                  <Avatar p={p} size={42} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[16px] font-semibold truncate">{p.full_name}</p>
                    {total.length === 0 ? <p className="caption">all square</p> : total.map(([c, v]) => (
                      <p key={c} className={`text-[14px] ${v > 0 ? '' : 'text-owe'}`}>
                        {v > 0 ? 'owes you' : 'you owe'} <Money cents={Math.abs(v)} currency={c} tone="plain" className="font-semibold" />
                      </p>
                    ))}
                  </div>
                  {byGroup.length > 0 && <Icon name="chevron" size={18} className={`text-sub transition-transform ${open === p.id ? 'rotate-90' : ''}`} />}
                </button>
                {open === p.id && byGroup.length > 0 && (
                  <div className="px-4 pb-3 space-y-1 animate-fade">
                    {byGroup.map((b, i) => (
                      <div key={i} className="flex items-center gap-3 py-1.5">
                        <span className={`w-8 h-8 rounded-[10px] ml-1 grid place-items-center text-[15px] shrink-0 ${coverClass[b.g.color]}`}>{b.g.emoji}</span>
                        <Link href={`/groups/${b.g.id}`} className="flex-1 min-w-0 min-h-[44px]">
                          <span className="block truncate text-[15px]">{b.g.name}</span>
                          <span className={`block text-[14px] ${b.v < 0 ? 'text-owe' : ''}`}>{b.v < 0 ? 'you owe' : 'owes you'} <Money cents={Math.abs(b.v)} currency={b.cur} tone="plain" className="font-semibold" /></span>
                        </Link>
                        {b.debt && <button onClick={() => openSettle({ groupId: b.g.id, debt: b.debt! })} className="pill bg-fill">Settle</button>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
    </Page>
  );
}
