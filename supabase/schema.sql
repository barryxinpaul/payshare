-- payshare database schema
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run once on a fresh project.

create extension if not exists pgcrypto;

-- ───────────────────────── Profiles ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  avatar_url text,
  -- how friends can pay this person: { etransfer, venmo, zelle, paypal }
  payment_handles jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Create a profile automatically when someone signs up (Google or magic link)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    coalesce(new.email, ''),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── Groups ─────────────────────────
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  emoji text not null default '✨',
  color text not null default 'sand',
  default_currency text not null default 'CAD',
  simplify_debts boolean not null default true,
  invite_code text not null unique default left(replace(gen_random_uuid()::text, '-', ''), 12),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  archived_at timestamptz,   -- set when this member archives the group (hides it for them only)
  primary key (group_id, user_id)
);

-- Membership check used by every policy. security definer avoids RLS recursion.
create or replace function public.is_member(g uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = auth.uid());
$$;

-- Two people share at least one group (lets you see a friend's profile)
create or replace function public.shares_group(other uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from group_members a join group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;

-- True until someone joins. Lets the creator see a group in the moment before their own membership is added,
-- and tidy up one that everybody has left.
create or replace function public.is_empty_group(g uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select not exists (select 1 from group_members where group_id = g);
$$;

-- Creator becomes a member automatically
create or replace function public.add_creator_as_member()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into group_members (group_id, user_id) values (new.id, new.created_by);
  return new;
end $$;

create trigger on_group_created
  after insert on public.groups
  for each row execute function public.add_creator_as_member();

-- Join a group with an invite code
create or replace function public.join_group(code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select id into g from groups where invite_code = code;
  if g is null then raise exception 'Invite link is invalid or expired'; end if;
  insert into group_members (group_id, user_id) values (g, auth.uid())
  on conflict do nothing;
  return g;
end $$;

-- Preview a group from its invite code before joining (name + emoji only)
create or replace function public.preview_invite(code text)
returns table (id uuid, name text, emoji text, color text, member_count bigint)
language sql security definer stable set search_path = public as $$
  select g.id, g.name, g.emoji, g.color, (select count(*) from group_members m where m.group_id = g.id)
  from groups g where g.invite_code = code;
$$;

-- Swap the invite code (kills the old link)
create or replace function public.reset_invite(g uuid)
returns text language plpgsql security definer set search_path = public as $$
declare c text := left(replace(gen_random_uuid()::text, '-', ''), 12);
begin
  if not is_member(g) then raise exception 'Not a member'; end if;
  update groups set invite_code = c where id = g;
  return c;
end $$;

-- Archive or unarchive a group for the current user only
create or replace function public.set_group_archived(g uuid, archived boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update group_members set archived_at = case when archived then now() else null end
  where group_id = g and user_id = auth.uid();
  if not found then raise exception 'Not a member of this group'; end if;
end $$;

-- People added by email who haven't signed up yet. They join automatically on first sign-in.
create table public.group_invites (
  group_id uuid not null references public.groups(id) on delete cascade,
  email text not null check (email = lower(email) and position('@' in email) > 1),
  invited_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (group_id, email)
);

-- Add people to a group directly: friends you already share a group with, or anyone by email
create or replace function public.add_members(g uuid, user_ids uuid[] default '{}', emails text[] default '{}')
returns void language plpgsql security definer set search_path = public as $$
declare u uuid; e text; existing uuid;
begin
  if not is_member(g) then raise exception 'Not a member of this group'; end if;
  foreach u in array coalesce(user_ids, '{}') loop
    if not shares_group(u) then raise exception 'You can only add friends from your other groups by name. Use their email instead.'; end if;
    insert into group_members (group_id, user_id) values (g, u) on conflict do nothing;
  end loop;
  foreach e in array coalesce(emails, '{}') loop
    e := lower(trim(e));
    continue when e = '' or position('@' in e) < 2;
    select id into existing from profiles where lower(email) = e limit 1;
    if existing is not null then
      insert into group_members (group_id, user_id) values (g, existing) on conflict do nothing;
    else
      insert into group_invites (group_id, email, invited_by) values (g, e, auth.uid()) on conflict do nothing;
    end if;
  end loop;
end $$;

-- When someone signs up, put them in any groups they were added to by email
create or replace function public.claim_invites()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform set_config('payshare.claiming_invites', 'on', true);
  insert into group_members (group_id, user_id)
  select group_id, new.id from group_invites where email = lower(new.email)
  on conflict do nothing;
  delete from group_invites where email = lower(new.email);
  return new;
end $$;

create trigger on_profile_created
  after insert on public.profiles
  for each row execute function public.claim_invites();

-- ───────────────────────── Expenses ─────────────────────────
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  description text not null check (char_length(description) between 1 and 120),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'CAD',
  paid_by uuid not null references public.profiles(id),
  spent_on date not null default current_date,
  category text not null default 'general',
  split_type text not null default 'equal' check (split_type in ('equal','exact','percent','shares','itemized')),
  split_meta jsonb,          -- percentages, shares or receipt items, so the form can be reopened for editing
  receipt_path text,         -- path in the "receipts" storage bucket
  notes text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.expense_splits (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  owed numeric(12,2) not null check (owed >= 0),
  primary key (expense_id, user_id)
);

-- Settle-up payments: "from" paid "to"
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  from_user uuid not null references public.profiles(id),
  to_user uuid not null references public.profiles(id),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'CAD',
  paid_on date not null default current_date,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table public.activity (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  actor uuid references public.profiles(id),
  kind text not null,          -- expense_added | expense_edited | expense_deleted | payment | member_joined | comment
  expense_id uuid,             -- no FK so deleted expenses still show in the feed
  summary text not null,
  amount numeric(12,2),
  currency text,
  created_at timestamptz not null default now()
);

create index on public.expenses (group_id, spent_on desc);
create index on public.expense_splits (user_id);
create index on public.payments (group_id);
create index on public.comments (expense_id);
create index on public.activity (group_id, created_at desc);
create index on public.group_members (user_id);

-- In the group now, or named on one of its expenses or payments (someone who left can still be settled with)
create or replace function public.in_ledger(g uuid, u uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = u)
      or exists (select 1 from expenses where group_id = g and paid_by = u)
      or exists (select 1 from expense_splits s join expenses e on e.id = s.expense_id where e.group_id = g and s.user_id = u)
      or exists (select 1 from payments where group_id = g and u in (from_user, to_user));
$$;

-- Save an expense and its splits in one transaction (insert or update)
create or replace function public.save_expense(
  p_id uuid, p_group uuid, p_description text, p_amount numeric, p_currency text,
  p_paid_by uuid, p_spent_on date, p_category text, p_split_type text, p_split_meta jsonb,
  p_receipt_path text, p_notes text, p_splits jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  e uuid := p_id;
  total numeric;
  outsider boolean;
begin
  if not is_member(p_group) then raise exception 'Not a member of this group'; end if;
  -- Everyone named has to be in the group. When editing, people already on the expense can stay after leaving.
  if not exists (select 1 from group_members where group_id = p_group and user_id = p_paid_by)
     and not exists (select 1 from expenses where id = p_id and group_id = p_group and paid_by = p_paid_by) then
    raise exception 'Payer is not in this group';
  end if;
  select exists (
    select 1 from jsonb_array_elements(p_splits) s
    where not exists (select 1 from group_members where group_id = p_group and user_id = (s->>'user_id')::uuid)
      and not exists (select 1 from expense_splits x join expenses ex on ex.id = x.expense_id
                      where ex.id = p_id and ex.group_id = p_group and x.user_id = (s->>'user_id')::uuid)
  ) into outsider;
  if outsider then raise exception 'Someone in the split is not in this group'; end if;
  if exists (select 1 from jsonb_array_elements(p_splits) s where (s->>'owed')::numeric < 0 or s->>'owed' is null) then
    raise exception 'A share can''t be negative';
  end if;
  select coalesce(sum(round((s->>'owed')::numeric, 2)), 0) into total from jsonb_array_elements(p_splits) s;
  if total <> round(p_amount, 2) then
    raise exception 'Splits add up to % but the expense is %', total, p_amount;
  end if;

  if e is null then
    insert into expenses (group_id, description, amount, currency, paid_by, spent_on, category,
                          split_type, split_meta, receipt_path, notes, created_by)
    values (p_group, p_description, p_amount, p_currency, p_paid_by, p_spent_on, p_category,
            p_split_type, p_split_meta, p_receipt_path, p_notes, auth.uid())
    returning id into e;
    insert into activity (group_id, actor, kind, expense_id, summary, amount, currency)
    values (p_group, auth.uid(), 'expense_added', e, p_description, p_amount, p_currency);
    -- a new expense brings an archived group back for everyone
    update group_members set archived_at = null where group_id = p_group and archived_at is not null;
  else
    update expenses set description = p_description, amount = p_amount, currency = p_currency,
      paid_by = p_paid_by, spent_on = p_spent_on, category = p_category, split_type = p_split_type,
      split_meta = p_split_meta, receipt_path = p_receipt_path, notes = p_notes, updated_at = now()
    where id = e and group_id = p_group;
    if not found then raise exception 'Expense not found'; end if;
    delete from expense_splits where expense_id = e;
    insert into activity (group_id, actor, kind, expense_id, summary, amount, currency)
    values (p_group, auth.uid(), 'expense_edited', e, p_description, p_amount, p_currency);
  end if;

  insert into expense_splits (expense_id, user_id, owed)
  select e, (s->>'user_id')::uuid, (s->>'owed')::numeric
  from jsonb_array_elements(p_splits) s
  where (s->>'owed')::numeric > 0;

  return e;
end $$;

-- Log deletes, payments, joins and comments in the activity feed
create or replace function public.log_expense_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- the whole group is being deleted: nothing to log
  if not exists (select 1 from groups where id = old.group_id) then return old; end if;
  insert into activity (group_id, actor, kind, expense_id, summary, amount, currency)
  values (old.group_id, auth.uid(), 'expense_deleted', old.id, old.description, old.amount, old.currency);
  return old;
end $$;
create trigger on_expense_deleted after delete on public.expenses
  for each row execute function public.log_expense_delete();

create or replace function public.log_payment()
returns trigger language plpgsql security definer set search_path = public as $$
declare f text; t text;
begin
  select full_name into f from profiles where id = new.from_user;
  select full_name into t from profiles where id = new.to_user;
  insert into activity (group_id, actor, kind, summary, amount, currency)
  values (new.group_id, auth.uid(), 'payment', f || ' paid ' || t, new.amount, new.currency);
  return new;
end $$;
create trigger on_payment_added after insert on public.payments
  for each row execute function public.log_payment();

create or replace function public.log_member_join()
returns trigger language plpgsql security definer set search_path = public as $$
declare n text; a text; is_creator boolean;
begin
  select full_name into n from profiles where id = new.user_id;
  select created_by = new.user_id into is_creator from groups where id = new.group_id;
  if auth.uid() is not null and auth.uid() <> new.user_id
     and coalesce(current_setting('payshare.claiming_invites', true), '') <> 'on' then
    select full_name into a from profiles where id = auth.uid();
    insert into activity (group_id, actor, kind, summary)
    values (new.group_id, auth.uid(), 'member_joined', coalesce(a, 'Someone') || ' added ' || coalesce(n, 'someone'));
    return new;
  end if;
  insert into activity (group_id, actor, kind, summary)
  values (new.group_id, new.user_id, 'member_joined',
          coalesce(n, 'Someone') || case when is_creator then ' created the group' else ' joined the group' end);
  return new;
end $$;
create trigger on_member_joined after insert on public.group_members
  for each row execute function public.log_member_join();

create or replace function public.log_comment()
returns trigger language plpgsql security definer set search_path = public as $$
declare g uuid; d text;
begin
  select group_id, description into g, d from expenses where id = new.expense_id;
  insert into activity (group_id, actor, kind, expense_id, summary)
  values (g, new.user_id, 'comment', new.expense_id, d);
  return new;
end $$;
create trigger on_comment_added after insert on public.comments
  for each row execute function public.log_comment();

-- ───────────────────────── Row-level security ─────────────────────────
alter table public.profiles       enable row level security;
alter table public.groups         enable row level security;
alter table public.group_members  enable row level security;
alter table public.expenses       enable row level security;
alter table public.expense_splits enable row level security;
alter table public.payments       enable row level security;
alter table public.comments       enable row level security;
alter table public.activity       enable row level security;

create policy "see self and groupmates" on public.profiles for select
  using (id = auth.uid() or public.shares_group(id));
create policy "edit own profile" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

create policy "members see group" on public.groups for select
  using (public.is_member(id) or (created_by = auth.uid() and public.is_empty_group(id)));
create policy "anyone signed in creates group" on public.groups for insert
  with check (created_by = auth.uid());
create policy "members edit group" on public.groups for update
  using (public.is_member(id));
create policy "creator deletes group" on public.groups for delete
  using (created_by = auth.uid() and (public.is_member(id) or public.is_empty_group(id)));

create policy "members see members" on public.group_members for select
  using (public.is_member(group_id));
create policy "leave group" on public.group_members for delete
  using (user_id = auth.uid());

create policy "members see expenses" on public.expenses for select
  using (public.is_member(group_id));
create policy "members delete expenses" on public.expenses for delete
  using (public.is_member(group_id));
-- inserts and updates go through save_expense()

create policy "members see splits" on public.expense_splits for select
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.is_member(e.group_id)));

create policy "members see payments" on public.payments for select
  using (public.is_member(group_id));
create policy "members record payments" on public.payments for insert
  with check (public.is_member(group_id) and created_by = auth.uid()
              and public.in_ledger(group_id, from_user) and public.in_ledger(group_id, to_user));
create policy "members delete payments" on public.payments for delete
  using (public.is_member(group_id));

create policy "members see comments" on public.comments for select
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.is_member(e.group_id)));
create policy "members comment" on public.comments for insert
  with check (user_id = auth.uid() and exists (select 1 from public.expenses e where e.id = expense_id and public.is_member(e.group_id)));
create policy "delete own comment" on public.comments for delete
  using (user_id = auth.uid());

create policy "members see activity" on public.activity for select
  using (public.is_member(group_id));

alter table public.group_invites enable row level security;
create policy "members see invites" on public.group_invites for select
  using (public.is_member(group_id));
create policy "members cancel invites" on public.group_invites for delete
  using (public.is_member(group_id));

-- ───────────────────────── Receipt photos ─────────────────────────
-- Files are stored as  <group_id>/<random>.jpg  so the policy can check membership.
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

create policy "members read receipts" on storage.objects for select
  using (bucket_id = 'receipts' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "members upload receipts" on storage.objects for insert
  with check (bucket_id = 'receipts' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "members delete receipts" on storage.objects for delete
  using (bucket_id = 'receipts' and public.is_member(((storage.foldername(name))[1])::uuid));

-- ───────────────────────── Access grants ─────────────────────────

grant usage on schema public to anon, authenticated;

grant select                    on public.profiles       to authenticated;
grant select, insert, delete    on public.groups         to authenticated;
grant select, delete            on public.group_members  to authenticated;
grant select, delete            on public.expenses       to authenticated;
grant select                    on public.expense_splits to authenticated;
grant select, insert, delete    on public.payments       to authenticated;
grant select, insert, delete    on public.comments       to authenticated;
grant select                    on public.activity       to authenticated;

grant execute on function public.is_member(uuid)       to authenticated;
grant execute on function public.shares_group(uuid)    to authenticated;
grant execute on function public.join_group(text)      to authenticated;
grant execute on function public.reset_invite(uuid)    to authenticated;
grant execute on function public.preview_invite(text)  to anon, authenticated;
grant execute on function public.save_expense(uuid, uuid, text, numeric, text, uuid, date, text, text, jsonb, text, text, jsonb) to authenticated;
grant execute on function public.set_group_archived(uuid, boolean) to authenticated;
grant select, delete on public.group_invites to authenticated;
grant execute on function public.add_members(uuid, uuid[], text[]) to authenticated;
grant execute on function public.is_empty_group(uuid)  to authenticated;
grant execute on function public.in_ledger(uuid, uuid)  to authenticated;

-- Only these columns can be changed from the app. Letting people edit profiles.email would let them receive
-- group invites meant for someone else; groups.created_by would let any member take over a group and delete it.
revoke update on public.profiles from anon, authenticated;
revoke update on public.groups   from anon, authenticated;
grant update (full_name, avatar_url, payment_handles) on public.profiles to authenticated;
grant update (name, emoji, color, default_currency, simplify_debts) on public.groups to authenticated;
