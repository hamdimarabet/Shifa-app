-- Run once in Supabase: Dashboard > SQL Editor > paste > Run.
-- Lets a signed-in user delete their own account from the app
-- (Profile > Delete account). Required by Apple and Google.
--
-- What it does for the calling user only:
--   - deletes their rows in the app's personal tables
--   - keeps their orders for the shop's records, but removes the link
--     to the account and the personal details (name, phone, address)
--   - deletes the login itself (auth.users)

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  t text;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;

  -- Tables keyed by user_id.
  foreach t in array array['health_journal', 'quiz_answers', 'community_posts'] loop
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = t and column_name = 'user_id') then
      execute format('delete from public.%I where user_id = $1', t) using uid;
    end if;
  end loop;

  -- Tables keyed by the user's id.
  foreach t in array array['loyalty', 'user_profiles'] loop
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = t and column_name = 'id') then
      execute format('delete from public.%I where id = $1', t) using uid;
    end if;
  end loop;

  -- Orders: keep the sale, drop the personal details.
  update public.orders
     set user_id = null,
         customer_name = 'Deleted user',
         phone = '',
         address = '',
         notes = null
   where user_id = uid;

  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
