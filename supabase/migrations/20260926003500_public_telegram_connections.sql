create extension if not exists supabase_vault with schema vault;

create table if not exists public.telegram_user_connections (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  secret_id uuid not null unique,
  name text not null default 'My EPS Channel',
  bot_username text,
  destination_label text,
  channel_title text,
  gemini_ready boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint telegram_user_connections_name_check check (char_length(name) between 1 and 60)
);

alter table public.telegram_schedules
  add column if not exists owner_id uuid,
  add column if not exists chapter_strategy text not null default 'sequential',
  add column if not exists chapters_per_run smallint not null default 2,
  add column if not exists rotation_cursor smallint not null default 0;

update public.telegram_schedules as schedule
set owner_id = app_user.id
from auth.users as app_user
where schedule.owner_id is null
  and lower(app_user.email) = lower(schedule.owner_email);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'telegram_schedules_owner_id_fkey'
      and conrelid = 'public.telegram_schedules'::regclass
  ) then
    alter table public.telegram_schedules
      add constraint telegram_schedules_owner_id_fkey
      foreign key (owner_id) references auth.users(id) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'telegram_schedules_chapter_strategy_check'
      and conrelid = 'public.telegram_schedules'::regclass
  ) then
    alter table public.telegram_schedules
      add constraint telegram_schedules_chapter_strategy_check
      check (chapter_strategy in ('all', 'sequential', 'random'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'telegram_schedules_chapters_per_run_check'
      and conrelid = 'public.telegram_schedules'::regclass
  ) then
    alter table public.telegram_schedules
      add constraint telegram_schedules_chapters_per_run_check
      check (chapters_per_run between 1 and 60);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'telegram_schedules_rotation_cursor_check'
      and conrelid = 'public.telegram_schedules'::regclass
  ) then
    alter table public.telegram_schedules
      add constraint telegram_schedules_rotation_cursor_check
      check (rotation_cursor between 0 and 59);
  end if;
end;
$$;

do $$
begin
  if not exists (select 1 from public.telegram_schedules where owner_id is null) then
    alter table public.telegram_schedules alter column owner_id set not null;
  end if;
end;
$$;

create index if not exists telegram_schedules_owner_id_idx
  on public.telegram_schedules (owner_id, updated_at desc);

drop trigger if exists telegram_user_connections_touch_updated_at on public.telegram_user_connections;
create trigger telegram_user_connections_touch_updated_at
before update on public.telegram_user_connections
for each row execute function public.touch_telegram_schedule_updated_at();

alter table public.telegram_user_connections enable row level security;
revoke all on public.telegram_user_connections from public, anon, authenticated;
grant all on public.telegram_user_connections to service_role;

create or replace function public.telegram_store_user_connection(
  p_owner_id uuid,
  p_secret_payload text,
  p_name text,
  p_bot_username text,
  p_destination_label text,
  p_channel_title text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret_id uuid;
begin
  if p_owner_id is null or not exists (select 1 from auth.users where id = p_owner_id) then
    raise exception 'Unknown account.';
  end if;
  if p_secret_payload is null or char_length(p_secret_payload) < 20 or char_length(p_secret_payload) > 12000 then
    raise exception 'Invalid encrypted connection payload.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner_id::text, 0));

  select secret_id
  into v_secret_id
  from public.telegram_user_connections
  where owner_id = p_owner_id
  for update;

  if v_secret_id is null then
    v_secret_id := vault.create_secret(
      p_secret_payload,
      'telegram-user-' || p_owner_id::text,
      'MT EPS TOPIK per-user Telegram and Gemini automation credentials'
    );
    insert into public.telegram_user_connections (
      owner_id, secret_id, name, bot_username, destination_label, channel_title, gemini_ready
    ) values (
      p_owner_id,
      v_secret_id,
      left(coalesce(nullif(trim(p_name), ''), 'My EPS Channel'), 60),
      nullif(left(coalesce(p_bot_username, ''), 80), ''),
      nullif(left(coalesce(p_destination_label, ''), 128), ''),
      nullif(left(coalesce(p_channel_title, ''), 160), ''),
      true
    );
  else
    perform vault.update_secret(
      v_secret_id,
      p_secret_payload,
      null,
      'MT EPS TOPIK per-user Telegram and Gemini automation credentials'
    );
    update public.telegram_user_connections
    set name = left(coalesce(nullif(trim(p_name), ''), name), 60),
        bot_username = nullif(left(coalesce(p_bot_username, ''), 80), ''),
        destination_label = nullif(left(coalesce(p_destination_label, ''), 128), ''),
        channel_title = nullif(left(coalesce(p_channel_title, ''), 160), ''),
        gemini_ready = true,
        updated_at = now()
    where owner_id = p_owner_id;
  end if;
end;
$$;

create or replace function public.telegram_get_user_connection_secret(p_owner_id uuid)
returns text
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  v_secret text;
begin
  select decrypted.decrypted_secret
  into v_secret
  from public.telegram_user_connections as connection
  join vault.decrypted_secrets as decrypted on decrypted.id = connection.secret_id
  where connection.owner_id = p_owner_id;
  return v_secret;
end;
$$;

create or replace function public.telegram_delete_user_connection(p_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner_id::text, 0));
  select secret_id
  into v_secret_id
  from public.telegram_user_connections
  where owner_id = p_owner_id
  for update;

  if v_secret_id is null then
    return;
  end if;

  update public.telegram_schedules
  set enabled = false,
      updated_at = now()
  where owner_id = p_owner_id;

  delete from public.telegram_user_connections where owner_id = p_owner_id;
  delete from vault.secrets where id = v_secret_id;
end;
$$;

revoke all on function public.telegram_store_user_connection(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.telegram_get_user_connection_secret(uuid) from public, anon, authenticated;
revoke all on function public.telegram_delete_user_connection(uuid) from public, anon, authenticated;
grant execute on function public.telegram_store_user_connection(uuid, text, text, text, text, text) to service_role;
grant execute on function public.telegram_get_user_connection_secret(uuid) to service_role;
grant execute on function public.telegram_delete_user_connection(uuid) to service_role;
