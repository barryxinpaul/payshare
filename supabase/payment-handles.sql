-- Adds payment details (e-Transfer, Venmo, Zelle, PayPal) to profiles.
-- Run once in Supabase → SQL Editor. Safe to run again.
-- Only people who share a group with you can see these, through the existing profile rules.

alter table public.profiles add column if not exists payment_handles jsonb not null default '{}'::jsonb;
