-- Table and function access for signed-in users.
-- Newer Supabase projects don't grant these by default.
-- Row-level security policies still decide which rows each person can see or change.

grant usage on schema public to anon, authenticated;

-- Invite codes no longer depend on the pgcrypto extension
alter table public.groups alter column invite_code set default left(replace(gen_random_uuid()::text, '-', ''), 12);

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

-- Only these columns can be changed from the app. Letting people edit profiles.email would let them receive
-- group invites meant for someone else; groups.created_by would let any member take over a group and delete it.
revoke update on public.profiles from anon, authenticated;
revoke update on public.groups   from anon, authenticated;
grant update (full_name, avatar_url, payment_handles) on public.profiles to authenticated;
grant update (name, emoji, color, default_currency, simplify_debts) on public.groups to authenticated;
