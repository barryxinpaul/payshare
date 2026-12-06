'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useApp } from './app-context';
import { Icon, Logo } from './ui';
import { coverClass } from '@/lib/types';

const NAV = [
  { href: '/home', label: 'Home', icon: 'home' },
  { href: '/friends', label: 'Friends', icon: 'friends' },
  { href: '/activity', label: 'Activity', icon: 'activity' },
  { href: '/account', label: 'Account', icon: 'account' },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { groups, openComposer } = useApp();
  const groupId = path.startsWith('/groups/') ? path.split('/')[2] : undefined;
  const active = (href: string) => path === href || (href === '/home' && path.startsWith('/groups'));

  return (
    <div className="lg:grid lg:grid-cols-[260px_1fr] min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col gap-6 sticky top-0 h-dvh px-4 py-6 border-r border-hair bg-canvas">
        <Link href="/home" className="px-2"><Logo small /></Link>
        <button onClick={() => openComposer({ groupId })} className="btn-ink w-full">
          <Icon name="plus" size={18} stroke={2.2} /> Add expense
        </button>
        <nav className="space-y-0.5">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href}
              className={`flex items-center gap-3 h-10 px-3 rounded-xl text-[15px] ${active(n.href) && !groupId ? 'bg-white font-semibold shadow-sm' : 'text-ink/75 hover:bg-white/60'}`}>
              <Icon name={n.icon} size={20} /> {n.label}
            </Link>
          ))}
        </nav>
        <div className="min-h-0 flex flex-col">
          <div className="flex items-center justify-between px-3 pb-1.5">
            <span className="caption">Groups</span>
            <Link href="/groups/new" aria-label="New group" className="text-sub hover:text-ink"><Icon name="plus" size={18} /></Link>
          </div>
          <div className="overflow-y-auto space-y-0.5">
            {groups.filter((g) => !g.archived || g.id === groupId).map((g) => (
              <Link key={g.id} href={`/groups/${g.id}`}
                className={`flex items-center gap-3 h-10 px-2 rounded-xl text-[15px] ${groupId === g.id ? 'bg-white font-semibold shadow-sm' : 'text-ink/80 hover:bg-white/60'}`}>
                <span className={`w-7 h-7 rounded-lg grid place-items-center text-[15px] ${coverClass[g.color]}`}>{g.emoji}</span>
                <span className="truncate">{g.name}</span>
              </Link>
            ))}
            {groups.length === 0 && <p className="caption px-3">No groups yet.</p>}
            {groups.some((g) => g.archived) && (
              <Link href="/home#archived" className="flex items-center gap-3 h-9 px-3 text-[14px] text-sub hover:text-ink">
                <Icon name="archive" size={18} /> Archived ({groups.filter((g) => g.archived).length})
              </Link>
            )}
          </div>
        </div>
      </aside>

      <main className="min-w-0 pb-28 lg:pb-10">{children}</main>

      {/* Mobile tab bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-canvas/85 backdrop-blur-xl border-t border-hair pb-safe">
        <div className="grid grid-cols-5 h-[58px] items-center">
          {NAV.slice(0, 2).map((n) => <Tab key={n.href} {...n} on={active(n.href)} />)}
          <div className="grid place-items-center">
            <button onClick={() => openComposer({ groupId })} aria-label="Add expense"
              className="h-12 w-12 rounded-full bg-ink text-white grid place-items-center shadow-lift active:scale-95 transition">
              <Icon name="plus" size={24} stroke={2.2} />
            </button>
          </div>
          {NAV.slice(2).map((n) => <Tab key={n.href} {...n} on={active(n.href)} />)}
        </div>
      </nav>
    </div>
  );
}

function Tab({ href, label, icon, on }: { href: string; label: string; icon: string; on: boolean }) {
  return (
    <Link href={href} className={`flex flex-col items-center gap-0.5 text-[10px] font-medium ${on ? 'text-ink' : 'text-sub'}`}>
      <Icon name={icon} size={24} stroke={on ? 2.1 : 1.7} />
      {label}
    </Link>
  );
}

/** iOS-style large title header */
export function LargeTitle({ title, right, back }: { title: string; right?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="px-5 lg:px-10 pt-6 lg:pt-10 pb-2">
      {back && (
        <Link href={back.href} className="inline-flex items-center -ml-1.5 mb-1 text-[17px] text-ink/70">
          <Icon name="back" size={22} /> {back.label}
        </Link>
      )}
      <div className="flex items-end justify-between gap-4">
        <h1 className="text-[34px] leading-tight font-bold tracking-tight">{title}</h1>
        {right}
      </div>
    </header>
  );
}
