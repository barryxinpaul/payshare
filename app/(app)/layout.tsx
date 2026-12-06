'use client';

import { AppProvider } from '@/components/app-context';
import { Shell } from '@/components/shell';
import { ToastProvider } from '@/components/ui';
import { ExpenseComposer } from '@/components/expense-form';
import { SettleComposer } from '@/components/settle-sheet';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <AppProvider>
        <Shell>{children}</Shell>
        <ExpenseComposer />
        <SettleComposer />
      </AppProvider>
    </ToastProvider>
  );
}
