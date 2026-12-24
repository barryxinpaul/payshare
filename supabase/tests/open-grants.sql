-- Older Supabase projects hand every table and function in public to both API roles.
-- Row-level security has to hold up on its own there.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
