-- Applied Dec 31, 2026, 8:45 PM Central.
-- People: two roles on `members`, who added whom, and dunkin_me() so the app knows whether to show Settings > People.
-- Additive only: nothing is dropped and no row is deleted. Everyone who is a member today becomes an owner, so nobody loses anything.
-- role is exactly 'owner' or 'member':
--   owner  = sees every store, manages people and emails
--   member = sees every store
-- The edge function `admin-users` is the only thing that writes here (with the service role). The app never writes this table.

alter table public.members add column if not exists role text not null default 'member' check (role in ('owner', 'member'));
alter table public.members add column if not exists added_at timestamptz default now(); -- was already there; kept so a fresh database gets it too
alter table public.members add column if not exists added_by uuid;
-- For later and unused today: the stores a person may see, null meaning every store. No data function reads it yet,
-- so the app does not offer it. See the note at the bottom for what turning it on would take.
alter table public.members add column if not exists stores text[];

comment on column public.members.role is 'owner (sees every store, manages people and emails) or member (sees every store)';
comment on column public.members.added_by is 'The owner who added this person. Null for the people who were here before roles.';
comment on column public.members.stores is 'Not used yet. Null means every store. Nothing enforces it today.';

-- The people on the list today become owners. It only runs while there is no owner at all, so running this file twice changes nobody.
update public.members set role = 'owner' where not exists (select 1 from public.members o where o.role = 'owner');

-- What the app asks once after sign-in: am I on the list, and as what.
create or replace function public.dunkin_me() returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(
    (select jsonb_build_object('allowed', true, 'role', m.role) from members m where m.user_id = auth.uid()),
    jsonb_build_object('allowed', false, 'role', null));
$$;
revoke all on function public.dunkin_me() from public, anon;
grant execute on function public.dunkin_me() to authenticated;

-- A safety net under the admin-users function: the list can never be left without an owner,
-- even when two changes land at the same moment or somebody edits the table by hand.
create or replace function public.members_keep_an_owner() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role is distinct from 'owner') then
    perform pg_advisory_xact_lock(hashtext('public.members_keep_an_owner'));
    if not exists (select 1 from members m where m.role = 'owner' and m.user_id <> old.user_id) then
      raise exception 'There has to be at least one owner.';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke all on function public.members_keep_an_owner() from public, anon, authenticated;
create or replace trigger members_keep_an_owner before update or delete on public.members
  for each row execute function public.members_keep_an_owner();

-- Not done here, on purpose: per-store access. To make `stores` real, every member-gated read (dunkin_history, dunkin_tab,
-- dunkin_more, dunkin_extra, dunkin_orc, dunkin_donuts, dunkin_sellthrough, dunkin_donut_grid, dunkin_donut_prices, dunkin_items,
-- dunkin_hours, dunkin_stock, dunkin_orders, dunkin_years, dunkin_schedule_*) would have to filter its rows to the caller's stores
-- in the database, not only in the app. Until then a role that looks like a limit would not be one.
