-- Files attached to tickets, outside the plan: they are heavy and only needed when a ticket is opened.
-- Run once in the Supabase SQL editor of the El Boceto project (after area_plans.sql and mcp_access.sql).

create table if not exists public.dev_files (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null,
  files jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

alter table public.dev_files enable row level security;

-- The app only reads its own. Nobody writes the table directly: the Mac goes through the function below, with its token.
drop policy if exists "dev_files_select_own" on public.dev_files;
create policy "dev_files_select_own" on public.dev_files
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- With p_item null it only checks the token: the Mac uses that to know this file has been run.
create or replace function public.mcp_files_set(p_token text, p_item text, p_files jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  select user_id into v_user from public.mcp_tokens
  where token_hash = encode(sha256(convert_to(p_token, 'utf8')), 'hex') and revoked_at is null;
  if v_user is null then
    raise exception 'invalid token' using errcode = '28000';
  end if;
  if p_item is null then
    return true;
  end if;
  if jsonb_typeof(p_files) is distinct from 'array' or octet_length(p_files::text) > 3000000 or length(p_item) > 100 then
    raise exception 'not a file list' using errcode = '22023';
  end if;
  insert into public.dev_files (user_id, item_id, files) values (v_user, p_item, p_files)
  on conflict (user_id, item_id) do update set files = excluded.files, updated_at = now();
  return true;
end;
$$;

revoke all on function public.mcp_files_set(text, text, jsonb) from public;
grant execute on function public.mcp_files_set(text, text, jsonb) to anon, authenticated;

-- Also stops the endless retries of a save that arrived late (the same function as in mcp_access.sql).
create or replace function public.mcp_plan_set(p_token text, p_plan jsonb, p_expected timestamptz)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_stamp timestamptz;
begin
  select user_id into v_user from public.mcp_tokens
  where token_hash = encode(sha256(convert_to(p_token, 'utf8')), 'hex') and revoked_at is null;
  if v_user is null then
    raise exception 'invalid token' using errcode = '28000';
  end if;
  if jsonb_typeof(p_plan -> 'areas') is distinct from 'array' or jsonb_typeof(p_plan -> 'items') is distinct from 'array' then
    raise exception 'not a plan' using errcode = '22023';
  end if;
  update public.area_plans set plan = p_plan
  where user_id = v_user and updated_at = p_expected
  returning updated_at into v_stamp;
  if v_stamp is null then
    -- Not 40001: that code means "run me again", and the API did so forever, logging an error every second.
    raise exception 'conflict' using errcode = 'PT409';
  end if;
  return v_stamp;
end;
$$;
