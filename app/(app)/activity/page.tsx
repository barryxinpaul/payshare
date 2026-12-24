'use client';

import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useApp } from '@/components/app-context';
import { ActivityList } from '@/components/activity-list';
import { Page, PageTitle } from '@/components/shell';
import { Spinner } from '@/components/ui';
import { getActivity } from '@/lib/data';
import type { Activity } from '@/lib/types';

export default function ActivityPage() {
  const { expenses, payments } = useApp();
  const [items, setItems] = useState<Activity[] | null>(null);
  useEffect(() => { getActivity(supabaseBrowser(), undefined, 100).then(setItems).catch(() => setItems([])); }, [expenses, payments]);
  return (
    <Page>
      <PageTitle title="Activity" />
      {items ? <ActivityList items={items} /> : <Spinner />}
    </Page>
  );
}
