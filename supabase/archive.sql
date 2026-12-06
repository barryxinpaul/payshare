-- Adds group archiving to an existing payshare database.
-- Run once in Supabase → SQL Editor. Safe to run again.

alter table public.group_members add column if not exists archived_at timestamptz;

-- Archive or unarchive a group for the current user only
create or replace function public.set_group_archived(g uuid, archived boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update group_members set archived_at = case when archived then now() else null end
  where group_id = g and user_id = auth.uid();
  if not found then raise exception 'Not a member of this group'; end if;
end $$;

grant execute on function public.set_group_archived(uuid, boolean) to authenticated;

-- save_expense now un-archives a group when someone adds a new expense to it
create or replace function public.save_expense(
  p_id uuid, p_group uuid, p_description text, p_amount numeric, p_currency text,
  p_paid_by uuid, p_spent_on date, p_category text, p_split_type text, p_split_meta jsonb,
  p_receipt_path text, p_notes text, p_splits jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  e uuid := p_id;
  total numeric;
begin
  if not is_member(p_group) then raise exception 'Not a member of this group'; end if;
  if not exists (select 1 from group_members where group_id = p_group and user_id = p_paid_by) then
    raise exception 'Payer is not in this group';
  end if;
  select coalesce(sum((s->>'owed')::numeric), 0) into total from jsonb_array_elements(p_splits) s;
  if abs(total - p_amount) > 0.01 then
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
