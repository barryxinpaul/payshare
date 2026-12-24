import type { SupabaseClient } from '@supabase/supabase-js';
import { wholeUnits } from './money';
import type { Activity, Expense, Group, Payment, Profile } from './types';

type Row = Record<string, any>;

function mapGroup(g: Row, myId: string): Group {
  const archived = !!(g.group_members ?? []).find((m: Row) => m.user_id === myId)?.archived_at;
  const members: Profile[] = (g.group_members ?? [])
    .map((m: Row) => m.profiles)
    .filter(Boolean)
    .sort((a: Profile, b: Profile) => a.full_name.localeCompare(b.full_name));
  const { group_members, group_invites, ...rest } = g;
  const invites: string[] = (group_invites ?? []).map((i: Row) => i.email).sort();
  return { ...(rest as Group), members, archived, invites };
}

const GROUP_SELECT = '*, group_members(user_id, archived_at, profiles(id, full_name, email, avatar_url, payment_handles)), group_invites(email)';
const EXPENSE_SELECT = '*, expense_splits(user_id, owed)';

function mapExpense(e: Row): Expense {
  const { expense_splits, ...rest } = e;
  return wholeUnits({
    ...(rest as Expense),
    amount: Number(e.amount),
    splits: (expense_splits ?? []).map((s: Row) => ({ user_id: s.user_id, owed: Number(s.owed) })),
  });
}

const mapPayment = (p: Row): Payment => ({ ...(p as Payment), amount: Number(p.amount) });

export async function getMyGroups(sb: SupabaseClient, myId: string): Promise<Group[]> {
  const { data, error } = await sb.from('groups').select(GROUP_SELECT).order('created_at', { ascending: false });
  if (error) throw error;
  // The database still shows a group to whoever created it after they leave
  return (data ?? []).map((g) => mapGroup(g, myId)).filter((g) => g.members.some((m) => m.id === myId));
}

export async function getGroup(sb: SupabaseClient, id: string, myId: string): Promise<Group | null> {
  const { data, error } = await sb.from('groups').select(GROUP_SELECT).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? mapGroup(data, myId) : null;
}

/** Supabase sends at most this many rows per request. Stopping there would make balances wrong. */
const PAGE = 1000;

async function everyRow(page: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: unknown }>): Promise<Row[]> {
  const out: Row[] = [];
  for (;;) {
    const { data, error } = await page(out.length, out.length + PAGE - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return out;
  }
}

/** Every expense and payment the user can see (all their groups), or one group's. */
export async function getLedger(sb: SupabaseClient, groupId?: string): Promise<{ expenses: Expense[]; payments: Payment[] }> {
  // id comes last in the order so rows can't shift between pages
  const expenses = (a: number, b: number) => {
    const q = sb.from('expenses').select(EXPENSE_SELECT).order('spent_on', { ascending: false }).order('created_at', { ascending: false }).order('id').range(a, b);
    return groupId ? q.eq('group_id', groupId) : q;
  };
  const payments = (a: number, b: number) => {
    const q = sb.from('payments').select('*').order('paid_on', { ascending: false }).order('created_at', { ascending: false }).order('id').range(a, b);
    return groupId ? q.eq('group_id', groupId) : q;
  };
  const [e, p] = await Promise.all([everyRow(expenses), everyRow(payments)]);
  return { expenses: e.map(mapExpense), payments: p.map(mapPayment) };
}

export async function getExpense(sb: SupabaseClient, id: string): Promise<Expense | null> {
  const { data, error } = await sb.from('expenses').select(EXPENSE_SELECT).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? mapExpense(data) : null;
}

export async function getActivity(sb: SupabaseClient, groupId?: string, limit = 60): Promise<Activity[]> {
  let q = sb.from('activity').select('*, profiles(full_name), groups(name, emoji)').order('created_at', { ascending: false }).limit(limit);
  if (groupId) q = q.eq('group_id', groupId);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map((a: Row) => ({
    ...(a as Activity),
    amount: a.amount == null ? null : Number(a.amount),
    actor_name: a.profiles?.full_name,
    group_name: a.groups?.name,
    group_emoji: a.groups?.emoji,
  }));
}

export async function getComments(sb: SupabaseClient, expenseId: string) {
  const { data, error } = await sb.from('comments').select('*, profiles(id, full_name, avatar_url, email)').eq('expense_id', expenseId).order('created_at');
  if (error) throw error;
  return (data ?? []) as { id: string; body: string; created_at: string; user_id: string; profiles: Profile }[];
}

/** Shrink a photo to max 1600px JPEG before upload so receipts stay small. */
export async function compressImage(file: File, max = 1600): Promise<Blob> {
  if (!file.type.startsWith('image/')) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((res) => canvas.toBlob((b) => res(b ?? file), 'image/jpeg', 0.82));
}

export async function uploadReceipt(sb: SupabaseClient, groupId: string, file: File): Promise<string> {
  const blob = await compressImage(file);
  const path = `${groupId}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from('receipts').upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}

export async function receiptUrl(sb: SupabaseClient, path: string): Promise<string | null> {
  const { data } = await sb.storage.from('receipts').createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

export const firstName = (p?: Pick<Profile, 'full_name'> | null) => (p?.full_name || 'Someone').split(' ')[0];

export function friendlyDate(iso: string) {
  const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
  return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
}

export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return friendlyDate(iso);
}

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Archive or unarchive a group for the signed-in user only. */
export async function setArchived(sb: SupabaseClient, groupId: string, archived: boolean) {
  const { error } = await sb.rpc('set_group_archived', { g: groupId, archived });
  if (error) throw error;
}

/** Add friends (by id) or anyone (by email) to a group. */
export async function addMembers(sb: SupabaseClient, groupId: string, picked: { userIds: string[]; emails: string[] }) {
  if (picked.userIds.length === 0 && picked.emails.length === 0) return;
  const { error } = await sb.rpc('add_members', { g: groupId, user_ids: picked.userIds, emails: picked.emails });
  if (error) throw error;
}

export async function cancelInvite(sb: SupabaseClient, groupId: string, email: string) {
  const { error } = await sb.from('group_invites').delete().eq('group_id', groupId).eq('email', email);
  if (error) throw error;
}

/** Delete a group for everyone, including its receipt photos. */
export async function deleteGroup(sb: SupabaseClient, groupId: string) {
  const { data: files } = await sb.storage.from('receipts').list(groupId, { limit: 1000 });
  if (files?.length) await sb.storage.from('receipts').remove(files.map((f: { name: string }) => `${groupId}/${f.name}`));
  const { data, error } = await sb.from('groups').delete().eq('id', groupId).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('Only the person who created this group can delete it');
}
