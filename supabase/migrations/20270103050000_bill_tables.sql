-- Buying > Prices > To claim: every vendor bill checked, what looks wrong kept in one list, and what people did about it. Additive: six tables and two indexes.
--   bill_numbers       which vendor order or invoice number each Crunchtime bill carries (taken once from its lines, so no check has to read 2M lines again)
--   bill_flags         one row a finding. id is the finding itself (the kind and the bill), so a check run again finds the same row. Never deleted: gone_on says the day it stopped being true.
--   bill_marks         what a member did with it: asked, credited, right, refused. One row a finding, every change kept in bill_mark_changes.
--   bill_rules         "It's right, and so are all like it": what the checks leave alone from then on. Taken back, never deleted.
--   bill_runs          each time the checks ran: how many bills each one read and what it found.
-- Nothing here contacts a vendor or changes anything in Crunchtime, Supplyit or National DCP.
create table if not exists public.bill_numbers (order_id text primary key, location_code text not null, vendor_code text not null, day date not null, no text, kept_at timestamptz not null default now());
create index if not exists bill_numbers_no on public.bill_numbers (location_code, vendor_code, no);
create table if not exists public.bill_flags (
  id text primary key, kind text not null, side text not null check (side in ('claim', 'owe', 'books')), grp text not null, code text not null, vendor text not null,
  bill text, bill_day date not null, says numeric, should numeric, amount numeric not null check (amount > 0), sure numeric not null check (sure > 0 and sure <= 1),
  facts jsonb not null default '{}', rows jsonb, first_seen timestamptz not null default now(), last_seen timestamptz not null default now(), gone_on date, quiet_by bigint);
create index if not exists bill_flags_kind on public.bill_flags (kind, code);
create table if not exists public.bill_rules (id bigint generated always as identity primary key, kind text not null, code text, reason text not null, added_at timestamptz not null default now(), added_by uuid, added_name text, undone_at timestamptz, undone_by uuid, undone_name text);
create table if not exists public.bill_marks (
  flag_id text primary key references public.bill_flags (id), state text not null check (state in ('new', 'asked', 'credited', 'right', 'refused')),
  asked_on date, asked_amount numeric, got_on date, got_amount numeric check (got_amount > 0), reason text, rule_id bigint references public.bill_rules (id),
  by uuid, by_name text, updated_at timestamptz not null default now());
create table if not exists public.bill_mark_changes (id bigint generated always as identity primary key, flag_id text not null references public.bill_flags (id), at timestamptz not null default now(), by uuid, by_name text, what text not null, was jsonb, became jsonb);
create index if not exists bill_mark_changes_flag on public.bill_mark_changes (flag_id);
create table if not exists public.bill_runs (id bigint generated always as identity primary key, at timestamptz not null default now(), from_day date, took_ms int, checks jsonb not null);
do $$ declare t text; begin
  foreach t in array array['bill_numbers', 'bill_flags', 'bill_rules', 'bill_marks', 'bill_mark_changes', 'bill_runs'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on table public.%I from public, anon, authenticated', t);
  end loop; end $$;
