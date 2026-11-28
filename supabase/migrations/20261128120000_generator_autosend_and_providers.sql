alter table public.telegram_schedules
  add column if not exists include_textbook boolean not null default true,
  add column if not exists include_knowledge boolean not null default true;

alter table public.telegram_schedules drop constraint if exists telegram_schedules_source_check;
alter table public.telegram_schedules add constraint telegram_schedules_source_check check (include_textbook or include_knowledge);

alter table public.telegram_user_connections
  add column if not exists provider_ready boolean not null default false;

update public.telegram_user_connections
set provider_ready = (gemini_ready or nvidia_ready)
where provider_ready = false;

-- Support 0-minute back-to-back immediate auto-send runs while preserving spaced scheduled runs.
create or replace function public.claim_telegram_studio_item(p_item_id bigint, p_now timestamptz default now())
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_item public.telegram_run_items;
  v_schedule public.telegram_schedules;
  v_controls public.telegram_studio_controls;
  v_run public.telegram_schedule_runs;
  v_owner uuid;
  v_count integer;
  v_interval integer;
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
  v_interval := greatest(0, coalesce((v_run.result->>'publishIntervalMinutes')::integer, v_schedule.post_interval_minutes, 0));
  if v_run.trigger = 'schedule' and v_interval > 0 and v_item.publish_at < p_now - interval '15 minutes' then
    update public.telegram_run_items set status='held', error='Scheduled time was missed. Review and choose a new time.' where id=p_item_id;
    return jsonb_build_object('claimed',false,'reason','late');
  end if;
  if exists(select 1 from public.telegram_run_items where run_id=v_item.run_id and sequence_number<v_item.sequence_number and status in ('draft','held','editing','queued','sending','failed')) then
    return jsonb_build_object('claimed',false,'reason','earlier_post');
  end if;
  if v_interval > 0 and v_controls.last_claim_at is not null and v_controls.last_claim_at > p_now - make_interval(mins=>v_interval) then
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
