-- SUPERSTAR STORES, part 1: the tables. Additive: nothing that exists is changed. See docs/products/superstar.md.
-- Five areas a store (labor, sales, reviews, ordering, waste), what to do in each, who was given it, what they said, and whether the number moved.
--   star_marks     what half the stores reached on one day, kept still: if the line moved with the stores, half of them would always be under it and 100% could never happen
--   star_settings  one row: how long before a reminder and before it goes up, quiet hours. sending is off and the table itself refuses to hold anything else
--   star_weeks     every store's five states, once a week. Never written over
--   star_actions   one row for each thing to do at a store, with its words as they stood, the number it started from and what came after
--                  given_at: when somebody was really told. Being on the plan is not being told. waits_from: when the wait for an answer began, and begins again when a number hasn't moved
--   star_log       every step: who, when, from where (page, text, email), what, and a note
--   star_outbox    messages that would be due. Everything is held. Nothing in this database or the app can send one
-- No phone number, no email address and no person's name is kept anywhere here: a job ("manager", "district") stands for who it is for.
create table if not exists public.star_marks (k text not null check (k in ('stars', 'donuts', 'munchkins')), made_on date not null, value numeric not null, stores int not null, how text not null, primary key (k, made_on));
create table if not exists public.star_settings (
  id int primary key default 1 check (id = 1), sending boolean not null default false constraint star_sending_stays_off check (not sending),
  remind_days int not null default 3 check (remind_days between 1 and 30), up_days int not null default 7 check (up_days between 2 and 60), owner_days int not null default 14 check (owner_days between 3 and 90),
  quiet_from time not null default '20:00', quiet_to time not null default '08:00', week_cap int not null default 2 check (week_cap between 1 and 5),
  updated_at timestamptz not null default now(), updated_by uuid, check (remind_days < up_days and up_days < owner_days), check (quiet_to < quiet_from));
comment on column public.star_settings.sending is 'The sending switch. It can be read and nothing else: the check on it allows only off. Turning it on is a decision for the owner and takes a migration of its own.';
insert into public.star_settings (id) values (1) on conflict (id) do nothing;
create table if not exists public.star_settings_log (id bigint generated always as identity primary key, at timestamptz not null default clock_timestamp(), by uuid, was jsonb, became jsonb);
create table if not exists public.star_weeks (week date not null check (extract(isodow from week) = 1), code text not null, area text not null check (area in ('labor', 'sales', 'reviews', 'ordering', 'waste')), state text not null check (state in ('ok', 'one', 'work', 'cant')),
  things int not null default 0, num numeric, mark numeric, taken_on date not null, primary key (week, code, area));
create table if not exists public.star_actions (
  id bigint generated always as identity primary key, key text not null, code text not null, area text not null check (area in ('labor', 'sales', 'reviews', 'ordering', 'waste')), kind text not null,
  title text not null check (length(title) <= 160), line text, steps jsonb not null default '[]', why text, dont text, dollars text, sure text, sure_why text, usd numeric, usd_high numeric, role text not null check (role in ('manager', 'scheduler', 'district', 'owner')),
  measure text, x jsonb not null default '{}', num0 numeric, goal numeric, num0_from date, num0_to date,
  state text not null default 'open' check (state in ('open', 'on', 'done', 'cant', 'over')), reason text check (length(reason) <= 300), due date not null,
  made_on date not null, given_at timestamptz, given_to text check (given_to in ('manager', 'scheduler', 'district', 'owner')), given_how text check (given_how in ('page', 'text', 'email')), seen_at timestamptz, answered_at timestamptz, done_at timestamptz,
  waits_from timestamptz, again int not null default 0, question text check (length(question) <= 600), question_at timestamptz, two jsonb, four jsonb, counts boolean not null default true, size numeric not null default 0, updated_at timestamptz not null default now(), ended_at timestamptz, ended_why text, check (state <> 'cant' or reason is not null), check (given_at is null or given_to is not null));
create unique index if not exists star_actions_open on public.star_actions (key) where ended_at is null;
create index if not exists star_actions_code on public.star_actions (code, ended_at);
create table if not exists public.star_log (id bigint generated always as identity primary key, action_id bigint not null references public.star_actions (id), at timestamptz not null default clock_timestamp(), by uuid, by_role text, via text check (via in ('page', 'text', 'email', 'flattop')), what text not null, note text check (length(note) <= 600), num numeric);
create index if not exists star_log_action on public.star_log (action_id, id);
create table if not exists public.star_outbox (
  id bigint generated always as identity primary key, kind text not null check (kind in ('daily', 'weekly', 'monthly', 'reminder', 'escalation')), day date not null, code text, to_role text not null check (to_role in ('manager', 'scheduler', 'district', 'owner')),
  body text not null check (length(body) <= 300), actions bigint[] not null default '{}', because text not null, due_at timestamptz not null, tz text not null, state text not null default 'waiting' check (state in ('waiting', 'held', 'sent', 'answered')), via text check (via in ('text', 'email')),
  made_at timestamptz not null default now(), sent_at timestamptz, answered_at timestamptz, check ((state in ('sent', 'answered')) = (sent_at is not null)));
create unique index if not exists star_outbox_one on public.star_outbox (kind, day, coalesce(code, ''), to_role);
-- While the switch is off a message is held, whatever it was asked to be, and one that is marked sent is refused. A late one never goes out either: two days after it was due it is too old to send
create or replace function public.star_outbox_guard() returns trigger language plpgsql set search_path to 'public' as $$
declare v_on boolean := coalesce((select s.sending from star_settings s where s.id = 1), false);
begin
  if new.sent_at is not null or new.state in ('sent', 'answered') then
    if not v_on then raise exception 'Sending is off: nothing can be marked sent' using errcode = 'check_violation'; end if;
    if tg_op = 'INSERT' or old.sent_at is null then
      if now() < new.due_at then raise exception 'Not due yet' using errcode = 'check_violation'; end if;
      if now() > new.due_at + interval '2 days' then raise exception 'Too old to send' using errcode = 'check_violation'; end if;
    end if;
  elsif not v_on then new.state := 'held'; end if;
  return new;
end $$;
revoke all on function public.star_outbox_guard() from public, anon, authenticated;

create or replace trigger star_outbox_guard before insert or update on public.star_outbox for each row execute function public.star_outbox_guard();
do $$ declare t text; begin foreach t in array array['star_marks', 'star_settings', 'star_settings_log', 'star_weeks', 'star_actions', 'star_log', 'star_outbox'] loop execute format('alter table public.%I enable row level security; revoke all on public.%I from public, anon, authenticated', t, t); end loop; end $$;
