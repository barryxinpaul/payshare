'use client';

import { useEffect, useRef, useState, createContext, useContext, useCallback } from 'react';
import { createPortal } from 'react-dom';
import type { Profile } from '@/lib/types';
import { formatMoney, type Cents } from '@/lib/money';

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <img src="/icon.svg" alt="" className={small ? 'w-7 h-7' : 'w-9 h-9'} />
      <span className={`${small ? 'text-[17px]' : 'text-[20px]'} font-bold tracking-tight`}>payshare</span>
    </div>
  );
}

const AVATAR_TINTS = ['bg-cover-tide', 'bg-cover-moss', 'bg-cover-peach', 'bg-cover-lilac', 'bg-cover-sand', 'bg-cover-rose'];
function tint(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_TINTS[h % AVATAR_TINTS.length];
}

export function Avatar({ p, size = 36, ring = false }: { p?: Pick<Profile, 'id' | 'full_name' | 'avatar_url'> | null; size?: number; ring?: boolean }) {
  const initials = (p?.full_name || '?').split(' ').map((s) => s[0]).slice(0, 2).join('').toUpperCase();
  const cls = `shrink-0 rounded-full overflow-hidden grid place-items-center font-semibold text-ink/70 ${ring ? 'ring-2 ring-white' : ''}`;
  const style = { width: size, height: size, fontSize: size * 0.38 };
  if (p?.avatar_url) return <img src={p.avatar_url} alt="" referrerPolicy="no-referrer" className={cls} style={style} />;
  return <span aria-hidden className={`${cls} ${tint(p?.id ?? '?')}`} style={style}>{initials}</span>;
}

export function AvatarStack({ people, max = 4, size = 26 }: { people: Profile[]; max?: number; size?: number }) {
  const shown = people.slice(0, max);
  return (
    <div className="flex items-center">
      {shown.map((p, i) => (
        <span key={p.id} style={{ marginLeft: i ? -size * 0.18 : 0 }}><Avatar p={p} size={size} ring /></span>
      ))}
      {people.length > max && <span className="ml-1.5 caption">+{people.length - max}</span>}
    </div>
  );
}

/** Colored amount: green when you're owed, orange when you owe. */
export function Money({ cents, currency, className = '', tone = 'auto' }: { cents: Cents; currency: string; className?: string; tone?: 'auto' | 'plain' }) {
  const color = tone === 'plain' ? '' : cents > 0 ? 'text-owed' : cents < 0 ? 'text-owe' : 'text-sub';
  return <span className={`num ${color} ${className}`}>{formatMoney(cents, currency)}</span>;
}

/** Bottom sheet on phones, centered card on larger screens. */
export function Sheet({ open, onClose, title, children, action }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; action?: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Leave the cursor alone if a field inside already has it
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal aria-label={title}>
      <div className="absolute inset-0 bg-black/25 animate-fade" onClick={onClose} />
      <div ref={panel} tabIndex={-1}
        className="relative w-full sm:max-w-lg max-h-[92dvh] flex flex-col bg-canvas rounded-t-sheet sm:rounded-sheet shadow-sheet animate-rise sm:animate-pop outline-none">
        <div className="sm:hidden mx-auto mt-2 h-1.5 w-10 rounded-full bg-black/15" />
        <header className="grid grid-cols-[1fr_auto_1fr] items-center px-4 pt-3 pb-2">
          <button onClick={onClose} className="justify-self-start text-[17px] text-ink/70 px-1">Cancel</button>
          <h2 className="text-[17px] font-semibold">{title}</h2>
          <div className="justify-self-end">{action}</div>
        </header>
        <div className="overflow-y-auto px-4 pb-6 pb-safe">{children}</div>
      </div>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex p-1 rounded-xl bg-fill">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`flex-1 h-8 rounded-[9px] text-[13px] font-medium transition ${value === o.value ? 'bg-white shadow-sm text-ink' : 'text-ink/60'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ emoji, title, body, children }: { emoji: string; title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="text-center py-16 px-6">
      <div className="text-[44px]">{emoji}</div>
      <p className="mt-3 text-[17px] font-semibold">{title}</p>
      <p className="caption mt-1 max-w-xs mx-auto">{body}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

export function Spinner() {
  return <div className="py-20 grid place-items-center"><span className="h-6 w-6 rounded-full border-2 border-hair border-t-ink animate-spin" /></div>;
}

/* ───── Toast ───── */
const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((m: string) => {
    setMsg(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 2400);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div aria-live="polite" className="fixed z-[60] left-0 right-0 bottom-24 lg:bottom-8 flex justify-center pointer-events-none">
        {msg && <div className="animate-pop rounded-full bg-ink text-white text-[15px] font-medium px-5 py-3 shadow-lift">{msg}</div>}
      </div>
    </ToastCtx.Provider>
  );
}

/* ───── Icons (SF Symbols-ish, 1.8 stroke) ───── */
const paths: Record<string, string> = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  groups: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  friends: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4-6.3',
  activity: 'M3 12h4l3-8 4 16 3-8h4',
  account: 'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM3.5 21a8.5 8.5 0 0 1 17 0',
  plus: 'M12 5v14M5 12h14',
  chevron: 'm9 6 6 6-6 6',
  back: 'm15 6-6 6 6 6',
  link: 'M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L12 5.6M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  camera: 'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  x: 'M6 6l12 12M18 6 6 18',
  send: 'M5 12h14M13 6l6 6-6 6',
  archive: 'M3 4h18v4H3zM5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4',
};
export function Icon({ name, size = 22, className = '', stroke = 1.8 }: { name: keyof typeof paths | string; size?: number; className?: string; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={paths[name]} />
    </svg>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${on ? 'bg-owed' : 'bg-hair'}`}>
      <span className={`absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-[2px]'}`} />
    </button>
  );
}

/** Centered confirmation dialog that sits above sheets. */
export function ConfirmDialog({ open, title, body, confirmLabel, destructive = true, onConfirm, onCancel }: {
  open: boolean; title: string; body: React.ReactNode; confirmLabel: string; destructive?: boolean;
  onConfirm: () => Promise<void>; onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (open) { setBusy(false); setError(''); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onCancel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);
  if (!open) return null;
  async function go() {
    setBusy(true);
    setError('');
    try { await onConfirm(); } catch (e) { setError((e as Error).message || 'Something went wrong. Try again.'); setBusy(false); }
  }
  return createPortal(
    <div className="fixed inset-0 z-[70] grid place-items-center px-6" role="alertdialog" aria-modal aria-label={title}>
      <div className="absolute inset-0 bg-black/40 animate-fade" onClick={() => !busy && onCancel()} />
      <div className="relative w-full max-w-sm bg-white rounded-sheet p-6 text-center shadow-sheet animate-pop">
        <p className="text-[19px] font-semibold">{title}</p>
        <div className="caption mt-2 text-[14px]">{body}</div>
        {error && <p role="alert" className="mt-3 text-[14px] text-owe">{error}</p>}
        <div className="flex gap-2 mt-5">
          <button className="btn-soft flex-1" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className={`btn flex-1 text-white ${destructive ? 'bg-owe' : 'bg-ink'}`} onClick={go} disabled={busy}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
