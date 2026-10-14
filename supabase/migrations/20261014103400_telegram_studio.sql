alter table public.telegram_schedules
  add column if not exists paused boolean not null default false,
  add column if not exists studio_settings jsonb not null default '{}'::jsonb;
alter table public.telegram_schedules drop constraint if exists telegram_schedules_output_mode_check;
alter table public.telegram_schedules add constraint telegram_schedules_output_mode_check check (output_mode in ('quiz','template','auto','text'));

alter table public.telegram_schedule_runs
  add column if not exists schedule_snapshot jsonb;
alter table public.telegram_schedule_runs drop constraint if exists telegram_schedule_runs_trigger_check;
alter table public.telegram_schedule_runs add constraint telegram_schedule_runs_trigger_check check (trigger in ('schedule','manual','preview'));

alter table public.telegram_run_items
  add column if not exists content_override jsonb,
  add column if not exists studio_settings jsonb,
  add column if not exists media_paths jsonb not null default '[]'::jsonb,
  add column if not exists audio_path text,
  add column if not exists qa_status text not null default 'approved',
  add column if not exists revision integer not null default 0,
  add column if not exists published_at timestamptz;
alter table public.telegram_run_items drop constraint if exists telegram_run_items_status_check;
alter table public.telegram_run_items add constraint telegram_run_items_status_check check (status in ('generated','draft','held','editing','queued','sending','duplicate','published','failed'));
alter table public.telegram_run_items drop constraint if exists telegram_run_items_output_mode_check;
alter table public.telegram_run_items add constraint telegram_run_items_output_mode_check check (output_mode is null or output_mode in ('quiz','template','text'));

create table if not exists public.telegram_studio_controls (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  paused boolean not null default false,
  daily_limit integer not null default 5 check (daily_limit between 1 and 10000),
  timezone text not null default 'Asia/Seoul' check (timezone in ('Asia/Seoul','Asia/Yangon','UTC')),
  last_claim_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.telegram_studio_controls enable row level security;
revoke all on public.telegram_studio_controls from public, anon, authenticated;
grant all on public.telegram_studio_controls to service_role;
create index if not exists telegram_run_items_published_at_idx on public.telegram_run_items(published_at) where published_at is not null;

-- Service-only transaction. The owner row serializes delivery reservations
-- across every schedule and every worker. One album reserves ONE slot.
create or replace function public.claim_telegram_studio_item(p_item_id bigint, p_now timestamptz default now())
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_item public.telegram_run_items;
  v_schedule public.telegram_schedules;
  v_controls public.telegram_studio_controls;
  v_run public.telegram_schedule_runs;
  v_owner uuid;
  v_count integer;
begin
  select s.owner_id into v_owner from public.telegram_run_items i
    join public.telegram_schedule_runs r on r.id=i.run_id join public.telegram_schedules s on s.id=r.schedule_id
    where i.id=p_item_id;
  if v_owner is null then return jsonb_build_object('claimed',false,'reason','missing'); end if;
  insert into public.telegram_studio_controls(owner_id) values(v_owner) on conflict do nothing;
  select * into v_controls from public.telegram_studio_controls where owner_id=v_owner for update;
  select * into v_item from public.telegram_run_items where id=p_item_id for update;
  if v_item.status <> 'queued' or v_item.publish_at > p_now or v_item.qa_status <> 'approved' then
    return jsonb_build_object('claimed',false,'reason','not_ready');
  end if;
  select * into v_run from public.telegram_schedule_runs where id=v_item.run_id;
  select * into v_schedule from public.telegram_schedules where id=v_run.schedule_id for update;
  if v_run.trigger='preview' or v_controls.paused or v_schedule.paused or (v_run.trigger='schedule' and not v_schedule.enabled) then
    return jsonb_build_object('claimed',false,'reason','paused');
  end if;
  if v_item.publish_at < p_now - interval '15 minutes' then
    update public.telegram_run_items set status='held', error='Scheduled time was missed. Review and choose a new time.' where id=p_item_id;
    return jsonb_build_object('claimed',false,'reason','late');
  end if;
  if exists(select 1 from public.telegram_run_items where run_id=v_item.run_id and sequence_number<v_item.sequence_number and status in ('draft','held','editing','queued','sending','failed')) then
    return jsonb_build_object('claimed',false,'reason','earlier_post');
  end if;
  if v_controls.last_claim_at is not null and v_controls.last_claim_at > p_now - make_interval(mins=>greatest(1,coalesce((v_run.result->>'publishIntervalMinutes')::integer,v_schedule.post_interval_minutes))) then
    return jsonb_build_object('claimed',false,'reason','spacing');
  end if;
  select count(*) into v_count from public.telegram_run_items i
    join public.telegram_schedule_runs r on r.id=i.run_id join public.telegram_schedules s on s.id=r.schedule_id
    where s.owner_id=v_owner and (
      (i.status='published' and (coalesce(i.published_at,i.created_at) at time zone v_controls.timezone)::date=(p_now at time zone v_controls.timezone)::date)
      or (i.status in ('sending','failed') and i.delivery_claimed_at is not null and (i.delivery_claimed_at at time zone v_controls.timezone)::date=(p_now at time zone v_controls.timezone)::date)
    );
  if v_count >= v_controls.daily_limit then
    update public.telegram_run_items set status='held',error='Daily question limit reached. Review and choose a new time.' where id=p_item_id;
    return jsonb_build_object('claimed',false,'reason','daily_limit');
  end if;
  update public.telegram_studio_controls set last_claim_at=p_now where owner_id=v_owner;
  update public.telegram_run_items set status='sending',delivery_claimed_at=p_now where id=p_item_id returning * into v_item;
  return jsonb_build_object('claimed',true,'item',to_jsonb(v_item));
end $$;
revoke all on function public.claim_telegram_studio_item(bigint,timestamptz) from public,anon,authenticated;
grant execute on function public.claim_telegram_studio_item(bigint,timestamptz) to service_role;

-- Reviewable publication is an atomic transition, never a preview side effect.
create or replace function public.queue_telegram_studio_run(p_run_id uuid,p_owner_id uuid,p_start_at timestamptz,p_interval integer)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare v_run public.telegram_schedule_runs; v_schedule public.telegram_schedules; v_count integer;
begin
  if p_start_at < now()+interval '1 minute' or p_start_at > now()+interval '90 days' then raise exception 'Choose a start time at least one minute ahead, within 90 days.'; end if;
  if p_interval < 1 or p_interval > 1440 then raise exception 'Choose an interval from 1 to 1440 minutes.'; end if;
  insert into public.telegram_studio_controls(owner_id) values(p_owner_id) on conflict do nothing;
  perform 1 from public.telegram_studio_controls where owner_id=p_owner_id for update;
  select * into v_run from public.telegram_schedule_runs where id=p_run_id for update;
  select * into v_schedule from public.telegram_schedules where id=v_run.schedule_id and owner_id=p_owner_id for update;
  if v_schedule.id is null then raise exception 'Run not found.'; end if;
  if v_schedule.paused or exists(select 1 from public.telegram_studio_controls where owner_id=p_owner_id and paused) then raise exception 'Resume Studio and this plan before queuing.'; end if;
  if exists(select 1 from public.telegram_generation_tasks where run_id=p_run_id and (status in ('queued','running','failed') or failed_count>0)) then raise exception 'Wait for generation and resolve failed questions before queuing this run.'; end if;
  if exists(select 1 from public.telegram_run_items where run_id=p_run_id and status in ('editing','sending')) then raise exception 'A question is being edited or sent. Refresh before queuing.'; end if;
  if exists(select 1 from public.telegram_run_items where run_id=p_run_id and status in ('draft','held','queued') and qa_status<>'approved') then raise exception 'Every edited question needs AI QA before publication.'; end if;
  with ordered as (
    select id,row_number() over(order by sequence_number,id)-1 as position from public.telegram_run_items
      where run_id=p_run_id and status in ('draft','held','queued') and delivery_claimed_at is null
  ) update public.telegram_run_items i set status='queued',publish_at=p_start_at+make_interval(mins=>(o.position*p_interval)::integer),error=null
    from ordered o where i.id=o.id;
  get diagnostics v_count = row_count;
  if v_count=0 then raise exception 'There are no unsent draft or held questions to queue.'; end if;
  if v_run.trigger='preview' then
    update public.telegram_schedules set
      rotation_cursor=coalesce((v_run.result->>'nextCursor')::smallint,rotation_cursor),
      rotation_question_offset=coalesce((v_run.result->>'nextOffset')::integer,rotation_question_offset)
      where id=v_schedule.id;
  end if;
  update public.telegram_schedule_runs set trigger=case when trigger='preview' then 'manual' else trigger end,status='queued',scheduled_start_at=p_start_at,result=coalesce(result,'{}'::jsonb)||jsonb_build_object('publishIntervalMinutes',p_interval) where id=p_run_id;
  return jsonb_build_object('queued',v_count);
end $$;
revoke all on function public.queue_telegram_studio_run(uuid,uuid,timestamptz,integer) from public,anon,authenticated;
grant execute on function public.queue_telegram_studio_run(uuid,uuid,timestamptz,integer) to service_role;
