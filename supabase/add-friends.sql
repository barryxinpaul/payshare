-- Adds direct adding of friends and fixes group deletion on an existing payshare database.
-- Run once in Supabase → SQL Editor.

-- Fix: deleting a group with expenses failed
create or replace function public.log_expense_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- the whole group is being deleted: nothing to log
  if not exists (select 1 from groups where id = old.group_id) then return old; end if;
  insert into activity (group_id, actor, kind, expense_id, summary, amount, currency)
  values (old.group_id, auth.uid(), 'expense_deleted', old.id, old.description, old.amount, old.currency);
  return old;
end $$;

-- Activity says "Barry added Chloe" when someone is added directly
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

-- People added by email who haven't signed up yet. They join automatically on first sign-in.
create table if not exists public.group_invites (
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

drop trigger if exists on_profile_created on public.profiles;
create trigger on_profile_created
  after insert on public.profiles
  for each row execute function public.claim_invites();

alter table public.group_invites enable row level security;
drop policy if exists "members see invites" on public.group_invites;
create policy "members see invites" on public.group_invites for select
  using (public.is_member(group_id));
drop policy if exists "members cancel invites" on public.group_invites;
create policy "members cancel invites" on public.group_invites for delete
  using (public.is_member(group_id));

grant select, delete on public.group_invites to authenticated;
grant execute on function public.add_members(uuid, uuid[], text[]) to authenticated;
