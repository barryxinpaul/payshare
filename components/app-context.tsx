'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { getLedger, getMyGroups } from '@/lib/data';
import { groupDebts, type Debt } from '@/lib/money';
import type { Expense, Group, Payment, Profile } from '@/lib/types';
import { Penny } from './penny';

type Composer = { groupId?: string; expense?: Expense } | null;
type Settle = { groupId: string; debt: Debt } | null;

type Ctx = {
  me: Profile;
  groups: Group[];
  expenses: Expense[];
  payments: Payment[];
  /** Current debts per group (simplified when the group has that switched on) */
  debtsByGroup: Map<string, Debt[]>;
  people: Map<string, Profile>;
  loading: boolean;
  refresh: () => Promise<void>;
  composer: Composer;
  openComposer: (c?: { groupId?: string; expense?: Expense }) => void;
  closeComposer: () => void;
  settle: Settle;
  openSettle: (s: { groupId: string; debt: Debt }) => void;
  closeSettle: () => void;
};

const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside provider');
  return c;
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const sb = supabaseBrowser();
  const [me, setMe] = useState<Profile | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [composer, setComposer] = useState<Composer>(null);
  const [settle, setSettle] = useState<Settle>(null);

  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const { data: { user }, error: authError } = await sb.auth.getUser();
      if (authError || !user) { router.replace('/'); return; }
      const [{ data: profile }, gs, ledger] = await Promise.all([
        sb.from('profiles').select('id, full_name, email, avatar_url, payment_handles').eq('id', user.id).maybeSingle(),
        getMyGroups(sb, user.id),
        getLedger(sb),
      ]);
      setMe(profile ?? { id: user.id, full_name: user.user_metadata?.full_name ?? user.email ?? 'You', email: user.email ?? '', avatar_url: null });
      setGroups(gs);
      setExpenses(ledger.expenses);
      setPayments(ledger.payments);
      setLoadError(null);
    } catch (e) {
      const err = e as { message?: string; code?: string; hint?: string };
      console.error('payshare load failed', e);
      setLoadError([err.message ?? String(e), err.code && `(code ${err.code})`, err.hint].filter(Boolean).join(' '));
    } finally {
      setLoading(false);
    }
  }, [sb, router]);

  useEffect(() => {
    refresh();
    const onFocus = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onFocus);
    return () => document.removeEventListener('visibilitychange', onFocus);
  }, [refresh]);

  const debtsByGroup = useMemo(() => {
    const m = new Map<string, Debt[]>();
    for (const g of groups) {
      m.set(g.id, groupDebts(
        expenses.filter((e) => e.group_id === g.id),
        payments.filter((p) => p.group_id === g.id),
        g.simplify_debts,
      ));
    }
    return m;
  }, [groups, expenses, payments]);

  const people = useMemo(() => {
    const m = new Map<string, Profile>();
    groups.forEach((g) => g.members.forEach((p) => m.set(p.id, p)));
    if (me) m.set(me.id, me);
    return m;
  }, [groups, me]);

  if (!me && loadError) {
    const missingTables = /does not exist|schema cache|PGRST20|42P01/i.test(loadError);
    return (
      <div className="min-h-dvh grid place-items-center px-6">
        <div className="max-w-md text-center">
          <Penny mood="staring" ground className="w-40 mx-auto" />
          <p className="mt-6 font-display text-[24px] font-bold">payshare couldn’t load your data</p>
          <p className="caption mt-2">
            {missingTables
              ? 'The database tables are missing. Run supabase/schema.sql in the Supabase SQL Editor, then try again.'
              : 'Check that the Supabase URL and key in Vercel are correct and the Supabase project isn’t paused.'}
          </p>
          <pre className="mt-4 text-left text-[12px] bg-white rounded-xl p-3 whitespace-pre-wrap break-words text-danger">{loadError}</pre>
          <div className="mt-5 flex gap-2 justify-center">
            <button className="btn-ink" onClick={() => { setLoading(true); refresh(); }}>Try again</button>
            <button className="btn-soft" onClick={async () => { await sb.auth.signOut(); router.replace('/'); }}>Sign out</button>
          </div>
        </div>
      </div>
    );
  }

  if (!me) {
    return <div className="min-h-dvh grid place-items-center" role="status" aria-label="Loading"><Penny mood="asleep" ground className="w-28 opacity-60" /></div>;
  }

  return (
    <AppCtx.Provider value={{
      me, groups, expenses, payments, debtsByGroup, people, loading, refresh,
      composer, openComposer: (c) => setComposer(c ?? {}), closeComposer: () => setComposer(null),
      settle, openSettle: setSettle, closeSettle: () => setSettle(null),
    }}>
      {children}
    </AppCtx.Provider>
  );
}
