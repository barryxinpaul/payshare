export type PaymentHandles = { etransfer?: string; venmo?: string; zelle?: string; paypal?: string };
export type Profile = { id: string; full_name: string; email: string; avatar_url: string | null; payment_handles?: PaymentHandles };

export type Group = {
  id: string;
  name: string;
  emoji: string;
  color: CoverColor;
  default_currency: string;
  simplify_debts: boolean;
  invite_code: string;
  created_by: string;
  created_at: string;
  members: Profile[];
  /** Archived by the current user (hidden from their Home and sidebar) */
  archived: boolean;
  /** Emails added who haven't signed up yet */
  invites: string[];
};

export type Split = { user_id: string; owed: number };

export type SplitMeta = {
  participants?: string[];
  exact?: Record<string, string>;
  percent?: Record<string, string>;
  shares?: Record<string, string>;
  items?: { name: string; price: string; user_ids: string[] }[];
};

export type Expense = {
  id: string;
  group_id: string;
  description: string;
  amount: number;
  currency: string;
  paid_by: string;
  spent_on: string;
  category: string;
  split_type: 'equal' | 'exact' | 'percent' | 'shares' | 'itemized';
  split_meta: SplitMeta | null;
  receipt_path: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  splits: Split[];
};

export type Payment = {
  id: string;
  group_id: string;
  from_user: string;
  to_user: string;
  amount: number;
  currency: string;
  paid_on: string;
  created_at: string;
};

export type Activity = {
  id: number;
  group_id: string;
  actor: string | null;
  kind: 'expense_added' | 'expense_edited' | 'expense_deleted' | 'payment' | 'member_joined' | 'comment';
  expense_id: string | null;
  summary: string;
  amount: number | null;
  currency: string | null;
  created_at: string;
  actor_name?: string;
  group_name?: string;
  group_emoji?: string;
};

export type CoverColor = 'tide' | 'moss' | 'peach' | 'lilac' | 'sand' | 'rose' | 'fog';
export const COVERS: CoverColor[] = ['tide', 'moss', 'peach', 'lilac', 'sand', 'rose', 'fog'];
export const coverClass: Record<CoverColor, string> = {
  tide: 'bg-cover-tide', moss: 'bg-cover-moss', peach: 'bg-cover-peach', lilac: 'bg-cover-lilac',
  sand: 'bg-cover-sand', rose: 'bg-cover-rose', fog: 'bg-cover-fog',
};

export const CATEGORIES: { id: string; emoji: string; label: string }[] = [
  { id: 'general', emoji: '🧾', label: 'General' },
  { id: 'food', emoji: '🍽️', label: 'Food' },
  { id: 'groceries', emoji: '🛒', label: 'Groceries' },
  { id: 'drinks', emoji: '🍻', label: 'Drinks' },
  { id: 'transport', emoji: '🚕', label: 'Transport' },
  { id: 'gas', emoji: '⛽️', label: 'Gas' },
  { id: 'stay', emoji: '🛏️', label: 'Stay' },
  { id: 'flights', emoji: '✈️', label: 'Flights' },
  { id: 'rent', emoji: '🏠', label: 'Rent' },
  { id: 'utilities', emoji: '💡', label: 'Utilities' },
  { id: 'fun', emoji: '🎟️', label: 'Fun' },
  { id: 'gifts', emoji: '🎁', label: 'Gifts' },
];
/** One tap names the expense and files it. */
export const QUICK: { label: string; category: string }[] = [
  { label: 'Dinner', category: 'food' }, { label: 'Groceries', category: 'groceries' }, { label: 'Drinks', category: 'drinks' },
  { label: 'Taxi', category: 'transport' }, { label: 'Gas', category: 'gas' }, { label: 'Tickets', category: 'fun' },
  { label: 'Rent', category: 'rent' }, { label: 'Utilities', category: 'utilities' }, { label: 'Hotel', category: 'stay' },
  { label: 'Flights', category: 'flights' }, { label: 'Gift', category: 'gifts' }, { label: 'Something else', category: 'general' },
];
export const categoryEmoji = (id: string) => CATEGORIES.find((c) => c.id === id)?.emoji ?? '🧾';

export const GROUP_EMOJI = ['✨', '🧊', '🏠', '🍜', '✈️', '🏖️', '🎿', '🎉', '🍕', '🚗', '⛺️', '🎓', '🏙️', '🍣', '🎂', '💼'];
