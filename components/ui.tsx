'use client';

import { useEffect, useRef, useState, createContext, useContext, useCallback } from 'react';
import { createPortal } from 'react-dom';
import type { Profile } from '@/lib/types';
import { formatMoney, type Cents } from '@/lib/money';
import { Penny, type Mood } from './penny';

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <img src="/icon.svg" alt="" className={small ? 'w-8 h-8 rounded-[10px]' : 'w-9 h-9 rounded-[11px]'} />
      <span className={`${small ? 'text-[19px]' : 'text-[22px]'} font-display font-bold tracking-tight`}>payshare</span>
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

/** An amount. What you owe is in the accent, everything else is ink. */
export function Money({ cents, currency, className = '', tone = 'auto' }: { cents: Cents; currency: string; className?: string; tone?: 'auto' | 'plain' }) {
  const color = tone === 'plain' ? '' : cents < 0 ? 'text-owe' : cents === 0 ? 'text-sub' : '';
  return <span className={`num ${color} ${className}`}>{formatMoney(cents, currency)}</span>;
}

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select, textarea';

/** Bottom sheet on phones, centered card on larger screens. The footer stays put while the rest scrolls. */
export function Sheet({ open, onClose, title, children, footer, back, full = false, perch }: {
  open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode;
  back?: () => void; full?: boolean; perch?: Mood;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = back ?? onClose;
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role=alertdialog]')) return;
      if (e.key === 'Escape') return close.current();
      if (e.key !== 'Tab' || !panel.current) return;
      const all = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent);
      const [first, last] = [all[0], all[all.length - 1]];
      if (e.shiftKey ? document.activeElement === first : document.activeElement === last) { e.preventDefault(); (e.shiftKey ? last : first)?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Leave the cursor alone if a field inside already has it
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; before?.focus?.(); };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal aria-label={typeof title === 'string' ? title : 'Add expense'}>
      <div className="absolute inset-0 bg-ink/35 animate-fade" onClick={onClose} />
      <div ref={panel} tabIndex={-1}
        className={`relative w-full sm:max-w-[460px] flex flex-col bg-canvas rounded-t-sheet sm:rounded-sheet shadow-sheet animate-rise sm:animate-pop outline-none ${full ? 'h-[calc(100dvh-10px)] sm:h-auto sm:max-h-[92dvh]' : 'max-h-[88dvh]'}`}>
        {perch && <Penny mood={perch} className="absolute w-[132px] right-6 bottom-full mb-[-14px] pointer-events-none" />}
        <header className="flex items-center gap-2 px-2 pt-2 shrink-0">
          <button onClick={back ?? onClose} aria-label={back ? 'Back' : 'Close'} className="h-11 w-11 rounded-full grid place-items-center hover:bg-fill shrink-0"><Icon name={back ? 'back' : 'x'} size={22} stroke={2.2} /></button>
          <div className="flex-1 min-w-0 pr-[52px] text-center text-[16px] font-semibold truncate">{title}</div>
        </header>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
        {footer && <div className="shrink-0 px-4 pt-2 pb-4"><div className="pb-safe">{footer}</div></div>}
      </div>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex p-1 rounded-full bg-fill">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`flex-1 h-10 rounded-full text-[14px] font-semibold transition ${value === o.value ? 'bg-ink text-white' : 'text-sub'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ mood = 'hello', title, body, children }: { mood?: Mood; title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="text-center py-12 px-6">
      <Penny mood={mood} ground className="w-44 mx-auto" />
      <p className="mt-6 font-display text-[24px] font-bold leading-tight">{title}</p>
      <p className="mt-2 max-w-[30ch] mx-auto text-sub">{body}</p>
      {children && <div className="mt-6">{children}</div>}
    </div>
  );
}

export function Spinner() {
  return <div className="py-24 grid place-items-center" role="status" aria-label="Loading"><Penny mood="asleep" ground className="w-28 opacity-60" /></div>;
}

/* ───── Toast ───── */
type ToastAction = { label: string; run: () => void };
const ToastCtx = createContext<(msg: string, action?: ToastAction) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<{ msg: string; action?: ToastAction } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((msg: string, action?: ToastAction) => {
    setToast({ msg, action });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), action ? 7000 : 2600);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div aria-live="polite" className="fixed z-[60] left-4 right-4 bottom-[104px] lg:bottom-8 flex justify-center pointer-events-none">
        {toast && (
          <div className="animate-pop rounded-full bg-ink text-white text-[15px] font-medium pl-5 pr-5 min-h-[48px] flex items-center gap-4 shadow-lift pointer-events-auto">
            {toast.msg}
            {toast.action && <button className="h-11 -mr-2 px-2 font-semibold text-marmalade" onClick={() => { toast.action!.run(); setToast(null); }}>{toast.action.label}</button>}
          </div>
        )}
      </div>
    </ToastCtx.Provider>
  );
}

/* ───── Icons ───── */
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
  erase: 'M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7zM12 9.5l5 5M17 9.5l-5 5',
  calendar: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4',
  note: 'M5 4h14v12l-4 4H5zM9 9h6M9 13h4',
  people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M19 8v6M16 11h6',
  archive: 'M3 4h18v4H3zM5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4',
};
export function Icon({ name, size = 22, className = '', stroke = 1.9 }: { name: keyof typeof paths | string; size?: number; className?: string; stroke?: number }) {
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
      className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${on ? 'bg-ink' : 'bg-[#8D8A80]'}`}>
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
      <div className="absolute inset-0 bg-ink/45 animate-fade" onClick={() => !busy && onCancel()} />
      <div className="relative w-full max-w-sm bg-white rounded-sheet p-6 text-center shadow-sheet animate-pop">
        <p className="font-display text-[24px] font-bold leading-tight">{title}</p>
        <div className="caption mt-2 text-[14px]">{body}</div>
        {error && <p role="alert" className="mt-3 text-[14px] text-danger">{error}</p>}
        <div className="flex gap-2 mt-5">
          <button autoFocus className="btn-soft flex-1" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className={`btn flex-1 text-white ${destructive ? 'bg-danger' : 'bg-ink'}`} onClick={go} disabled={busy}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
