-- Telegram ownership is independent of the connected Content Bank account.
-- Content Bank tables, auth.users, Auth settings and bank credentials are untouched.
create table public.telegram_automation_owners (
  owner_id uuid primary key default gen_random_uuid(),
  bot_id bigint unique,
  token_hash text unique check (token_hash is null or token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
alter table public.telegram_automation_owners enable row level security;
revoke all on public.telegram_automation_owners from public, anon, authenticated;
grant all on public.telegram_automation_owners to service_role;

insert into public.telegram_automation_owners(owner_id)
select owner_id from public.telegram_schedules where owner_id is not null
union select owner_id from public.telegram_user_connections
union select owner_id from public.telegram_studio_controls;

-- Preserve existing connection IDs and plans when upgrading a connected client.
with legacy as (
 select c.owner_id, split_part(d.decrypted_secret::jsonb->>'telegramToken',':',1)::bigint as bot_id,
 encode(extensions.digest(d.decrypted_secret::jsonb->>'telegramToken','sha256'),'hex') as token_hash,
 row_number() over (partition by split_part(d.decrypted_secret::jsonb->>'telegramToken',':',1) order by c.updated_at,c.owner_id) as position
 from public.telegram_user_connections c join vault.decrypted_secrets d on d.id=c.secret_id
 where (d.decrypted_secret::jsonb->>'telegramToken') ~ '^[0-9]{5,15}:[A-Za-z0-9_-]{20,120}$'
)
update public.telegram_automation_owners o set bot_id=l.bot_id,token_hash=l.token_hash
from legacy l where l.owner_id=o.owner_id and l.position=1;

alter table public.telegram_schedules drop constraint telegram_schedules_owner_id_fkey;
alter table public.telegram_schedules add constraint telegram_schedules_owner_id_fkey foreign key(owner_id) references public.telegram_automation_owners(owner_id) on delete cascade;
alter table public.telegram_user_connections drop constraint telegram_user_connections_owner_id_fkey;
alter table public.telegram_user_connections add constraint telegram_user_connections_owner_id_fkey foreign key(owner_id) references public.telegram_automation_owners(owner_id) on delete cascade;
alter table public.telegram_studio_controls drop constraint telegram_studio_controls_owner_id_fkey;
alter table public.telegram_studio_controls add constraint telegram_studio_controls_owner_id_fkey foreign key(owner_id) references public.telegram_automation_owners(owner_id) on delete cascade;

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
  if p_owner_id is null or not exists (select 1 from public.telegram_automation_owners where owner_id = p_owner_id) then
    raise exception 'Unknown Telegram connection.';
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
      length(coalesce((p_secret_payload::jsonb)->>'geminiKey','')) >= 20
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
        gemini_ready = length(coalesce((p_secret_payload::jsonb)->>'geminiKey','')) >= 20,
        updated_at = now()
    where owner_id = p_owner_id;
  end if;
end;
$$;

create or replace function public.telegram_connect_bot(
 p_bot_id bigint,p_token_hash text,p_secret_payload text,p_bot_username text,
 p_destination_label text,p_channel_title text,p_legacy_owner_id uuid default null
) returns uuid language plpgsql security invoker set search_path='' as $$
declare v_owner uuid; v_payload jsonb := p_secret_payload::jsonb;
begin
 if p_bot_id <= 0 or split_part(v_payload->>'telegramToken',':',1) <> p_bot_id::text
    or p_token_hash is distinct from encode(extensions.digest(v_payload->>'telegramToken','sha256'),'hex') then
   raise exception 'Invalid Telegram connection proof.';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_bot_id::text,1221));
 select owner_id into v_owner from public.telegram_automation_owners where bot_id=p_bot_id for update;
 if v_owner is null then
   if p_legacy_owner_id is not null and exists(select 1 from public.telegram_automation_owners where owner_id=p_legacy_owner_id and bot_id is null) then
     v_owner:=p_legacy_owner_id;
     update public.telegram_automation_owners set bot_id=p_bot_id where owner_id=v_owner;
   else
     insert into public.telegram_automation_owners(bot_id) values(p_bot_id) returning owner_id into v_owner;
   end if;
 end if;
 perform public.telegram_store_user_connection(v_owner,p_secret_payload,
  coalesce(nullif(p_channel_title,''),'My EPS Channel'),p_bot_username,p_destination_label,p_channel_title);
 update public.telegram_user_connections set nvidia_ready=length(coalesce(v_payload->>'nvidiaKey','')) >= 20 where owner_id=v_owner;
 update public.telegram_automation_owners set token_hash=p_token_hash where owner_id=v_owner;
 return v_owner;
end; $$;
revoke all on function public.telegram_connect_bot(bigint,text,text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.telegram_connect_bot(bigint,text,text,text,text,text,uuid) to service_role;
