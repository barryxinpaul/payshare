'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/app-context';
import { Page } from '@/components/shell';
import { Penny, type Mood } from '@/components/penny';
import { Avatar, Icon, Money } from '@/components/ui';
import { formatMoney, myTotals, type Debt } from '@/lib/money';
import { coverClass, type Group } from '@/lib/types';
import { firstName } from '@/lib/data';

type Row = Debt & { group: Group };

export default function Home() {
  const { me, groups, expenses, debtsByGroup } = useApp();

  const mine = useMemo(() => {
    const rows: Row[] = groups.flatMap((g) => (debtsByGroup.get(g.id) ?? []).map((d) => ({ ...d, group: g })));
    return rows.sort((a, b) => b.amount - a.amount);
  }, [groups, debtsByGroup]);
  const owe = mine.filter((d) => d.from === me.id);
  const owed = mine.filter((d) => d.to === me.id);
  const totals = [...myTotals(me.id, mine)];
  const oweTotals = totals.filter(([, t]) => t.owe).map(([c, t]) => ({ c, v: t.owe }));
  const owedTotals = totals.filter(([, t]) => t.owed).map(([c, t]) => ({ c, v: t.owed }));

  const active = groups.filter((g) => !g.archived);
  const archived = groups.filter((g) => g.archived);
  const [showArchived, setShowArchived] = useState(groups.length > 0 && active.length === 0);
  useEffect(() => {
    if (window.location.hash === '#archived') {
      setShowArchived(true);
      setTimeout(() => document.getElementById('archived')?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  }, []);

  if (groups.length === 0) return <Welcome />;

  const [mood, line]: [Mood, string] =
    owe.length ? ['staring', 'Penny remembers. Penny always remembers.']
    : owed.length ? ['pleased', 'Penny likes these odds.']
    : expenses.length ? ['asleep', 'Nobody owes anybody. Penny can sleep.']
    : ['hello', 'Nothing on the tab yet. Penny is ready when you are.'];

  return (
    <Page>
      <div className="pt-3 lg:pt-12 flex justify-end pr-3">
        <Penny mood={mood} className="w-[168px] lg:w-[200px] relative z-10 -mb-[27px] lg:-mb-[33px]" />
      </div>
      <section className="torn px-5 lg:px-7 pt-8">
        {owe.length > 0 ? (
          <>
            <h1><span className="text-[17px]">You owe </span><Big rows={oweTotals} /></h1>
            <p className="mt-3 text-sub">{line}</p>
            <Rows rows={owe} label="People you owe" />
            {owed.length > 0 && (
              <div className="perforated mt-2 pt-5">
                <h2 className="text-[17px] font-semibold">You’re owed <span className="num">{owedTotals.map((x) => formatMoney(x.v, x.c)).join(' and ')}</span></h2>
                <Rows rows={owed} label="People who owe you" />
              </div>
            )}
          </>
        ) : owed.length > 0 ? (
          <>
            <h1><span className="text-[17px]">You’re owed </span><Big rows={owedTotals} /></h1>
            <p className="mt-3 text-sub">{line}</p>
            <Rows rows={owed} label="People who owe you" />
          </>
        ) : (
          <div className="pb-6">
            <h1 className="big text-[52px] font-bold">{expenses.length ? 'All square.' : 'A clean tab.'}</h1>
            <p className="mt-3 text-sub">{line}</p>
          </div>
        )}
      </section>

      <section className="mt-9">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[22px] font-bold">Groups</h2>
          <Link href="/groups/new" className="h-11 -mr-2 px-2 text-[15px] font-semibold flex items-center gap-1"><Icon name="plus" size={17} stroke={2.3} /> New group</Link>
        </div>
        {active.length > 0
          ? <GroupList groups={active} me={me.id} debts={debtsByGroup} />
          : <p className="text-sub mt-1">They’re all archived. Start a new one, or open an old one below.</p>}
      </section>

      {archived.length > 0 && (
        <section id="archived" className="mt-6 scroll-mt-6">
          <button onClick={() => setShowArchived((v) => !v)} aria-expanded={showArchived} className="flex items-center gap-2 h-11 text-[15px] text-sub hover:text-ink">
            <Icon name="archive" size={18} />
            Archived ({archived.length})
            <Icon name="chevron" size={16} className={`transition-transform ${showArchived ? 'rotate-90' : ''}`} />
          </button>
          {showArchived && (
            <>
              <p className="caption mb-3">Only hidden for you. Balances here still count in your totals.</p>
              <GroupList groups={archived} me={me.id} debts={debtsByGroup} />
            </>
          )}
        </section>
      )}
    </Page>
  );
}

function Welcome() {
  return (
    <Page>
      <div className="pt-20 lg:pt-32 text-center">
        <Penny mood="hello" className="w-56 mx-auto relative z-10 -mb-[37px]" />
        <div className="torn px-6 pt-16 pb-10">
          <h1 className="title text-[38px]">Who are we<br />splitting with?</h1>
          <p className="mt-3 text-sub max-w-[30ch] mx-auto">A trip, a flat, a dinner club. Start a group and Penny keeps the tab from there.</p>
          <Link href="/groups/new" className="btn-main h-[52px] px-7 mt-7 mb-3">Start a group</Link>
        </div>
      </div>
    </Page>
  );
}

function Big({ rows }: { rows: { c: string; v: number }[] }) {
  return (
    <>
      {rows.map((x) => (
        <span key={x.c} className={`big num block font-bold mt-1 ${rows.length > 1 ? 'text-[40px]' : 'text-[60px]'}`}>{formatMoney(x.v, x.c)}</span>
      ))}
    </>
  );
}

function Rows({ rows, label }: { rows: Row[]; label: string }) {
  const { me, people, openSettle } = useApp();
  const [all, setAll] = useState(false);
  const shown = all || rows.length <= 4 ? rows : rows.slice(0, 3);
  return (
    <ul aria-label={label} className="mt-3 pb-2">
      {shown.map((d, i) => {
        const mineToPay = d.from === me.id;
        const other = people.get(mineToPay ? d.to : d.from);
        const name = other ? firstName(other) : 'Former member';
        return (
          <li key={i} className="flex items-center gap-3 min-h-[64px]">
            <Avatar p={other} size={40} />
            <div className="flex-1 min-w-0">
              <p className="font-semibold truncate">{name}</p>
              <p className="caption truncate">{d.group.name}</p>
            </div>
            <span className="num font-semibold">{formatMoney(d.amount, d.currency)}</span>
            <button onClick={() => openSettle({ groupId: d.group.id, debt: d })}
              aria-label={`${mineToPay ? 'Pay' : 'Nudge'} ${name} ${formatMoney(d.amount, d.currency)}`}
              className={`pill w-[74px] ${mineToPay ? 'bg-marmalade-soft text-marmalade-deep' : 'bg-fill'}`}>
              {mineToPay ? 'Pay' : 'Nudge'}
            </button>
          </li>
        );
      })}
      {shown.length < rows.length && <li><button className="h-11 text-[15px] font-semibold" onClick={() => setAll(true)}>{rows.length - shown.length} more</button></li>}
    </ul>
  );
}

function GroupList({ groups, me, debts }: { groups: Group[]; me: string; debts: Map<string, Debt[]> }) {
  return (
    <ul className="mt-1">
      {groups.map((g) => {
        const net = [...myTotals(me, debts.get(g.id) ?? [])].map(([c, t]) => ({ c, net: t.owed - t.owe })).filter((x) => x.net !== 0);
        return (
          <li key={g.id}>
            <Link href={`/groups/${g.id}`} className="flex items-center gap-4 py-2.5 -mx-2 px-2 rounded-2xl hover:bg-white/70">
              <span className={`w-14 h-14 rounded-2xl grid place-items-center text-[26px] shrink-0 ${coverClass[g.color]}`}>{g.emoji}</span>
              <span className="flex-1 min-w-0">
                <span className="block font-semibold text-[16px] truncate">{g.name}</span>
                <span className="block caption truncate">
                  {net.length === 0 ? 'all square' : net.map((x, i) => (
                    <span key={x.c}>{i > 0 && ', '}{x.net > 0 ? 'you’re owed' : 'you owe'} <Money cents={Math.abs(x.net)} currency={x.c} tone="plain" className={`font-semibold ${x.net < 0 ? 'text-owe' : 'text-ink'}`} /></span>
                  ))}
                </span>
              </span>
              <Icon name="chevron" size={18} className="text-sub" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
