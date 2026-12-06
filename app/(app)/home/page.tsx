'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useApp } from '@/components/app-context';
import { LargeTitle } from '@/components/shell';
import { Empty, Icon, Money } from '@/components/ui';
import { formatMoney, myTotals, type Debt } from '@/lib/money';
import { coverClass, type Group } from '@/lib/types';
import { firstName } from '@/lib/data';

export default function Home() {
  const { me, groups, debtsByGroup, openSettle } = useApp();

  const allDebts = useMemo(() => [...debtsByGroup.values()].flat(), [debtsByGroup]);
  const totals = useMemo(() => [...myTotals(me.id, allDebts)].filter(([, t]) => t.owed || t.owe), [me.id, allDebts]);

  return (
    <>
      <LargeTitle title={`Hi, ${firstName(me)}`} />

      {/* Balance summary */}
      <section className="px-5 lg:px-10 mt-3">
        <div className="bg-white rounded-tile p-5 lg:p-6 flex flex-col sm:flex-row sm:items-center gap-5">
          {totals.length === 0 ? (
            <div className="flex-1">
              <p className="caption">Your balance</p>
              <p className="num text-[34px] font-semibold mt-0.5">All settled up</p>
            </div>
          ) : (
            <div className="flex-1 grid grid-cols-2 gap-x-6 gap-y-3">
              <div>
                <p className="caption">You are owed</p>
                {totals.some(([, t]) => t.owed) ? totals.filter(([, t]) => t.owed).map(([c, t]) => (
                  <p key={c} className="num text-[30px] lg:text-[36px] font-semibold text-owed leading-tight">{formatMoney(t.owed, c)}</p>
                )) : <p className="num text-[30px] lg:text-[36px] font-semibold text-sub leading-tight">{formatMoney(0, totals[0][0])}</p>}
              </div>
              <div>
                <p className="caption">You owe</p>
                {totals.some(([, t]) => t.owe) ? totals.filter(([, t]) => t.owe).map(([c, t]) => (
                  <p key={c} className="num text-[30px] lg:text-[36px] font-semibold text-owe leading-tight">{formatMoney(t.owe, c)}</p>
                )) : <p className="num text-[30px] lg:text-[36px] font-semibold text-sub leading-tight">{formatMoney(0, totals[0][0])}</p>}
              </div>
            </div>
          )}
          <button className="btn-owed self-start sm:self-center" onClick={() => openSettle()}>Settle up</button>
        </div>
      </section>

      {/* Groups */}
      <section className="px-5 lg:px-10 mt-8">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[22px] font-bold tracking-tight">Groups</h2>
          <Link href="/groups/new" className="text-[15px] font-medium text-ink/70 flex items-center gap-1"><Icon name="plus" size={18} /> New group</Link>
        </div>
        {groups.length === 0 ? (
          <div className="bg-white rounded-tile">
            <Empty emoji="🧊" title="Make your first group" body="A trip, your apartment, a dinner club. Then share the invite link in your group chat.">
              <Link href="/groups/new" className="btn-ink">Create a group</Link>
            </Empty>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 lg:gap-4">
            {groups.map((g) => <GroupTile key={g.id} g={g} me={me.id} debts={debtsByGroup.get(g.id) ?? []} />)}
            <Link href="/groups/new" className="rounded-tile border-2 border-dashed border-hair grid place-items-center min-h-[170px] text-sub hover:text-ink hover:border-ink/20 transition">
              <span className="flex flex-col items-center gap-1 text-[15px] font-medium"><Icon name="plus" size={26} />New group</span>
            </Link>
          </div>
        )}
      </section>
    </>
  );
}

function GroupTile({ g, me, debts }: { g: Group; me: string; debts: Debt[] }) {
  const mine = [...myTotals(me, debts)].map(([c, t]) => ({ c, net: t.owed - t.owe })).filter((x) => x.net !== 0);
  return (
    <Link href={`/groups/${g.id}`} className="group block rounded-tile bg-white p-2 hover:shadow-lift transition-shadow">
      <div className={`aspect-[4/3] rounded-[16px] grid place-items-center text-[44px] ${coverClass[g.color]}`}>
        <span className="group-hover:scale-110 transition-transform">{g.emoji}</span>
      </div>
      <div className="px-1.5 pt-2.5 pb-1.5">
        <p className="text-[15px] font-semibold truncate">{g.name}</p>
        {mine.length === 0 ? (
          <p className="text-[13px] text-sub">settled up</p>
        ) : mine.slice(0, 2).map((x) => (
          <p key={x.c} className={`text-[13px] ${x.net > 0 ? 'text-owed' : 'text-owe'}`}>
            {x.net > 0 ? 'you are owed' : 'you owe'} <Money cents={Math.abs(x.net)} currency={x.c} tone="plain" className="font-semibold" />
          </p>
        ))}
      </div>
    </Link>
  );
}
