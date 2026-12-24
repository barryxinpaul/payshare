import { amountText, toCents } from './money';
import type { PaymentHandles } from './types';

export type Method = {
  key: keyof PaymentHandles;
  label: string;
  placeholder: string;
  hint: string;
  /** Link that opens the app with the amount filled in, where the service supports it */
  link?: (handle: string, amount: number, currency: string, note: string) => string | null;
};

const clean = (s: string) => s.trim().replace(/^@/, '');

export const METHODS: Method[] = [
  {
    key: 'etransfer', label: 'e-Transfer', placeholder: 'Email or phone number',
    hint: 'The email or phone number your bank uses for e-Transfers',
  },
  {
    key: 'venmo', label: 'Venmo', placeholder: '@username', hint: 'Your Venmo username',
    link: (h, amount, cur, note) => cur === 'USD'
      ? `https://venmo.com/?txn=pay&recipients=${encodeURIComponent(clean(h))}&amount=${amount.toFixed(2)}&note=${encodeURIComponent(note)}`
      : null,
  },
  {
    key: 'zelle', label: 'Zelle', placeholder: 'Email or phone number', hint: 'The email or phone number linked to Zelle',
  },
  {
    key: 'paypal', label: 'PayPal', placeholder: 'paypal.me username', hint: 'The name after paypal.me/',
    link: (h, amount, cur) => `https://paypal.me/${encodeURIComponent(clean(h).replace(/^https?:\/\/(www\.)?paypal\.me\//, ''))}/${amountText(toCents(amount), cur)}${cur}`,
  },
];

export function hasHandles(h?: PaymentHandles | null) {
  return !!h && METHODS.some((m) => h[m.key]?.trim());
}

/** Tidy what people type before saving */
export function normalizeHandles(h: PaymentHandles): PaymentHandles {
  const out: PaymentHandles = {};
  for (const m of METHODS) {
    let v = (h[m.key] ?? '').trim().slice(0, 80);
    if (m.key === 'venmo' && v) v = '@' + clean(v);
    if (m.key === 'paypal' && v) v = clean(v).replace(/^https?:\/\/(www\.)?paypal\.me\//, '').replace(/\/$/, '');
    if (v) out[m.key] = v;
  }
  return out;
}

export function displayHandle(key: keyof PaymentHandles, v: string) {
  return key === 'paypal' ? `paypal.me/${v}` : v;
}
