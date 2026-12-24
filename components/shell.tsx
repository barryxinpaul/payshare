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
  const groupId = path.startsWith('/groups/') && path !== '/groups/new' ? path.split('/')[2] : undefined;
  const active = (href: string) => path === href || (href === '/home' && path.startsWith('/groups'));

  return (
    <div className="lg:grid lg:grid-cols-[248px_1fr] min-h-dvh">
      <aside className="hidden lg:flex flex-col gap-7 sticky top-0 h-dvh px-5 py-7">
        <Link href="/home" className="px-1 self-start"><Logo small /></Link>
        <button onClick={() => openComposer({ groupId })} className="btn-main w-full h-12">
          <Icon name="plus" size={18} stroke={2.4} /> Add expense
        </button>
        <nav aria-label="Main" className="space-y-1">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={path === n.href ? 'page' : undefined}
              className={`flex items-center gap-3 h-11 px-3 rounded-xl text-[15px] ${active(n.href) && !groupId ? 'bg-white font-semibold' : 'hover:bg-white/70'}`}>
              <Icon name={n.icon} size={20} /> {n.label}
            </Link>
          ))}
        </nav>
        {groups.length > 0 && (
          <div className="min-h-0 flex flex-col">
            <p className="caption px-3 pb-1.5">Groups</p>
            <div className="overflow-y-auto space-y-1">
              {groups.filter((g) => !g.archived || g.id === groupId).map((g) => (
                <Link key={g.id} href={`/groups/${g.id}`} aria-current={groupId === g.id ? 'page' : undefined}
                  className={`flex items-center gap-3 h-11 px-2 rounded-xl text-[15px] ${groupId === g.id ? 'bg-white font-semibold' : 'hover:bg-white/70'}`}>
                  <span className={`w-8 h-8 rounded-[10px] grid place-items-center text-[16px] ${coverClass[g.color]}`}>{g.emoji}</span>
                  <span className="truncate">{g.name}</span>
                </Link>
              ))}
              {groups.some((g) => g.archived) && (
                <Link href="/home#archived" className="flex items-center gap-3 h-11 px-3 text-[14px] text-sub hover:text-ink">
                  <Icon name="archive" size={18} /> Archived ({groups.filter((g) => g.archived).length})
                </Link>
              )}
            </div>
          </div>
        )}
      </aside>

      <main className="min-w-0 pb-32 lg:pb-16">{children}</main>

      <nav aria-label="Main" className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-canvas/95 backdrop-blur border-t border-hair pb-safe">
        <div className="grid grid-cols-5 h-[68px] items-center">
          {NAV.slice(0, 2).map((n) => <Tab key={n.href} {...n} on={active(n.href)} />)}
          <div className="grid place-items-center">
            <button onClick={() => openComposer({ groupId })} aria-label="Add expense"
              className="h-[60px] w-[60px] -mt-7 rounded-full bg-marmalade grid place-items-center shadow-lift ring-[5px] ring-canvas active:scale-95 transition">
              <Icon name="plus" size={28} stroke={2.6} />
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
    <Link href={href} aria-current={on ? 'page' : undefined} className={`h-full flex flex-col items-center justify-center gap-1 text-[12px] ${on ? 'font-semibold' : 'text-sub'}`}>
      <Icon name={icon} size={23} stroke={on ? 2.3 : 1.8} />
      {label}
    </Link>
  );
}

export function PageTitle({ title, back }: { title: string; back?: { href: string; label: string } }) {
  return (
    <header className="pt-6 lg:pt-14 pb-4">
      {back && <Link href={back.href} className="inline-flex items-center h-11 -ml-1.5 text-[16px] text-sub"><Icon name="back" size={22} /> {back.label}</Link>}
      <h1 className="title">{title}</h1>
    </header>
  );
}

/** One column, so there is one thing to look at. */
export const Page = ({ children }: { children: React.ReactNode }) => <div className="px-5 max-w-[600px] mx-auto">{children}</div>;
