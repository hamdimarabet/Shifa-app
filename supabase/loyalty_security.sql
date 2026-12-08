-- Run once in Supabase: Dashboard > SQL Editor > paste > Run.
-- Makes loyalty points safe:
--   1. The app can no longer write points itself; only these functions can.
--   2. Daily points (check-in, quiz, 15 min in the app) are given at most
--      once per day each, whatever the app sends.
--   3. Purchase points are added when an order is marked delivered,
--      and taken back if a delivered order is later cancelled/returned.
--   4. Points spent on a reward are deducted when the order is created
--      (refused if the balance is too low) and refunded if it is cancelled.
--   5. Every change adds in one step, so two at the same moment can't
--      overwrite each other.

-- ---------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------
create or replace function public.loyalty_order_points_per_item()
returns int language sql immutable as $$ select 100 $$;

-- ---------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------
alter table public.loyalty alter column points set default 0;

-- ---------------------------------------------------------------
-- Columns on orders
-- ---------------------------------------------------------------
alter table public.orders add column if not exists points_spent int not null default 0;
alter table public.orders add column if not exists points_earned int not null default 0;

-- ---------------------------------------------------------------
-- One row per user, reason and day for daily points
-- ---------------------------------------------------------------
create table if not exists public.loyalty_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null,
  day date not null,
  points int not null,
  created_at timestamptz not null default now(),
  primary key (user_id, reason, day)
);
alter table public.loyalty_daily enable row level security;
drop policy if exists "read own daily points" on public.loyalty_daily;
create policy "read own daily points" on public.loyalty_daily
  for select using (user_id = auth.uid());
revoke insert, update, delete on public.loyalty_daily from anon, authenticated;

-- ---------------------------------------------------------------
-- Internal: add (or remove) points in one step, never below 0
-- ---------------------------------------------------------------
create or replace function public._loyalty_add(p_user uuid, p_points int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  new_total int;
begin
  insert into public.loyalty (id, points)
  values (p_user, greatest(p_points, 0))
  on conflict (id) do update
    set points = greatest(public.loyalty.points + p_points, 0)
  returning points into new_total;
  return new_total;
end;
$$;
revoke all on function public._loyalty_add(uuid, int) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- Called by the app: daily points. Returns points given (0 if already
-- given today).
-- ---------------------------------------------------------------
create or replace function public.earn_daily_points(p_reason text)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  pts int;
  today date := (now() at time zone 'Africa/Tunis')::date;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;

  pts := case p_reason
    when 'checkin' then 2
    when 'quiz' then 2
    when 'app_time' then 5
    else null
  end;
  if pts is null then
    raise exception 'Unknown reason %', p_reason;
  end if;

  insert into public.loyalty_daily (user_id, reason, day, points)
  values (uid, p_reason, today, pts)
  on conflict do nothing;

  if not found then
    return 0;
  end if;

  perform public._loyalty_add(uid, pts);
  return pts;
end;
$$;
revoke all on function public.earn_daily_points(text) from public, anon;
grant execute on function public.earn_daily_points(text) to authenticated;

-- ---------------------------------------------------------------
-- Orders: spend points when the order is created
-- ---------------------------------------------------------------
create or replace function public.orders_spend_points()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  remaining int;
begin
  new.points_earned := 0;  -- only the delivery trigger sets this
  new.points_spent := coalesce(new.points_spent, 0);

  if new.points_spent = 0 then
    return new;
  end if;

  if new.points_spent not in (200, 500, 1000, 2000) then
    raise exception 'Invalid reward';
  end if;

  update public.loyalty
     set points = points - new.points_spent
   where id = new.user_id
     and points >= new.points_spent
  returning points into remaining;

  if not found then
    raise exception 'NOT_ENOUGH_POINTS';
  end if;

  return new;
end;
$$;

drop trigger if exists orders_spend_points on public.orders;
create trigger orders_spend_points
  before insert on public.orders
  for each row execute function public.orders_spend_points();

-- ---------------------------------------------------------------
-- Orders: earn points on delivery, undo on cancel/return
-- ---------------------------------------------------------------
create or replace function public.orders_status_points()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_status text := lower(coalesce(new.status, ''));
  old_status text := lower(coalesce(old.status, ''));
  is_done boolean;
  was_done boolean;
  is_cancel boolean;
  was_cancel boolean;
  items_count int;
begin
  if new.user_id is null or new_status = old_status then
    return new;
  end if;

  is_done   := new_status in ('delivered', 'livrée', 'livree', 'livré', 'livre', 'completed', 'done');
  was_done  := old_status in ('delivered', 'livrée', 'livree', 'livré', 'livre', 'completed', 'done');
  is_cancel := new_status in ('cancelled', 'canceled', 'annulée', 'annulee', 'refused', 'returned', 'rejected');
  was_cancel := old_status in ('cancelled', 'canceled', 'annulée', 'annulee', 'refused', 'returned', 'rejected');

  -- Delivered: give purchase points once. An order paid with reward
  -- points earns no new points.
  if is_done and new.points_earned = 0 and coalesce(new.points_spent, 0) = 0 then
    select coalesce(sum(greatest(coalesce((item->>'qty')::int, 1), 0)), 0)
      into items_count
      from jsonb_array_elements(coalesce(new.items::jsonb, '[]'::jsonb)) as item;

    new.points_earned := items_count * public.loyalty_order_points_per_item();
    if new.points_earned > 0 then
      perform public._loyalty_add(new.user_id, new.points_earned);
    end if;
  end if;

  -- Cancelled / returned: refund spent points, take back earned points.
  if is_cancel and not was_cancel then
    if new.points_spent > 0 then
      perform public._loyalty_add(new.user_id, new.points_spent);
    end if;
    if new.points_earned > 0 then
      perform public._loyalty_add(new.user_id, -new.points_earned);
      new.points_earned := 0;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists orders_status_points on public.orders;
create trigger orders_status_points
  before update of status on public.orders
  for each row execute function public.orders_status_points();

-- ---------------------------------------------------------------
-- Lock the points column: the app may create its row and save badges,
-- but never change points directly.
-- ---------------------------------------------------------------
revoke insert, update, delete on public.loyalty from anon, authenticated;
grant insert (id, badges) on public.loyalty to authenticated;
grant update (badges) on public.loyalty to authenticated;

-- The app must not mark its own orders delivered or change point columns.
revoke update on public.orders from anon, authenticated;
