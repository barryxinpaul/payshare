-- Closes gaps in who can change what on an existing payshare database.
-- Run once in Supabase → SQL Editor, after any other files here. Safe to run again. It changes no saved data.
--
-- Before this, any member could take over a group and delete it, anyone could set their profile email to
-- someone else's and receive their invites, an expense could be saved with shares a cent off or with a
-- negative share, expenses and payments could name people outside the group, and whoever made a group could
-- still see its invite code and delete it after leaving.

begin;

-- True until someone joins. Lets the creator see a group in the moment before their own membership is added,
-- and tidy up one that everybody has left.
create or replace function public.is_empty_group(g uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select not exists (select 1 from group_members where group_id = g);
$$;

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


drop policy if exists "members see group" on public.groups;
create policy "members see group" on public.groups for select
  using (public.is_member(id) or (created_by = auth.uid() and public.is_empty_group(id)));

drop policy if exists "creator deletes group" on public.groups;
create policy "creator deletes group" on public.groups for delete
  using (created_by = auth.uid() and (public.is_member(id) or public.is_empty_group(id)));

drop policy if exists "members record payments" on public.payments;
create policy "members record payments" on public.payments for insert
  with check (public.is_member(group_id) and created_by = auth.uid()
              and public.in_ledger(group_id, from_user) and public.in_ledger(group_id, to_user));

grant execute on function public.is_empty_group(uuid)  to authenticated;
grant execute on function public.in_ledger(uuid, uuid)  to authenticated;

-- Only these columns can be changed from the app. Letting people edit profiles.email would let them receive
-- group invites meant for someone else; groups.created_by would let any member take over a group and delete it.
revoke update on public.profiles from anon, authenticated;
revoke update on public.groups   from anon, authenticated;
grant update (full_name, avatar_url, payment_handles) on public.profiles to authenticated;
grant update (name, emoji, color, default_currency, simplify_debts) on public.groups to authenticated;

commit;
