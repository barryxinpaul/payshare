'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { getLedger, getMyGroups } from '@/lib/data';
import { groupDebts, type Debt } from '@/lib/money';
import type { Expense, Group, Payment, Profile } from '@/lib/types';

type Composer = { groupId?: string; expense?: Expense } | null;
type Settle = { groupId?: string; debt?: Debt } | null;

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
  openSettle: (s?: { groupId?: string; debt?: Debt }) => void;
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

  const refresh = useCallback(async () => {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { router.replace('/'); return; }
    const [{ data: profile }, gs, ledger] = await Promise.all([
      sb.from('profiles').select('id, full_name, email, avatar_url').eq('id', user.id).single(),
      getMyGroups(sb),
      getLedger(sb),
    ]);
    setMe(profile ?? { id: user.id, full_name: user.email ?? 'You', email: user.email ?? '', avatar_url: null });
    setGroups(gs);
    setExpenses(ledger.expenses);
    setPayments(ledger.payments);
    setLoading(false);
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

  if (!me) {
    return <div className="min-h-dvh grid place-items-center"><span className="h-6 w-6 rounded-full border-2 border-hair border-t-ink animate-spin" /></div>;
  }

  return (
    <AppCtx.Provider value={{
      me, groups, expenses, payments, debtsByGroup, people, loading, refresh,
      composer, openComposer: (c) => setComposer(c ?? {}), closeComposer: () => setComposer(null),
      settle, openSettle: (s) => setSettle(s ?? {}), closeSettle: () => setSettle(null),
    }}>
      {children}
    </AppCtx.Provider>
  );
}
