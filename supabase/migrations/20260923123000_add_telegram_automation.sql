create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create table if not exists public.telegram_schedules (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null,
  name text not null,
  enabled boolean not null default true,
  timezone text not null default 'Asia/Seoul',
  local_time time without time zone not null default '20:00',
  days_of_week smallint[] not null default array[0,1,2,3,4,5,6]::smallint[],
  difficulty text not null default 'mixed',
  caption_style text not null default 'mixed',
  chapter_plans jsonb not null default '[]'::jsonb,
  last_run_at timestamptz,
  last_run_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint telegram_schedules_name_check check (char_length(name) between 1 and 80),
  constraint telegram_schedules_timezone_check check (timezone in ('Asia/Seoul', 'Asia/Yangon', 'UTC')),
  constraint telegram_schedules_days_check check (
    cardinality(days_of_week) between 1 and 7
    and days_of_week <@ array[0,1,2,3,4,5,6]::smallint[]
  ),
  constraint telegram_schedules_difficulty_check check (difficulty in ('easy', 'medium', 'hard', 'mixed')),
  constraint telegram_schedules_caption_style_check check (caption_style in ('mixed', 'friendly', 'exam', 'challenge')),
  constraint telegram_schedules_chapter_plans_check check (
    jsonb_typeof(chapter_plans) = 'array'
    and jsonb_array_length(chapter_plans) between 1 and 60
  ),
  constraint telegram_schedules_last_run_status_check check (
    last_run_status is null or last_run_status in ('queued', 'running', 'completed', 'partial', 'failed', 'skipped')
  )
);

create table if not exists public.telegram_schedule_runs (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.telegram_schedules(id) on delete cascade,
  generation_job_id uuid references public.generation_jobs(id) on delete set null,
  run_key text not null,
  trigger text not null default 'schedule',
  status text not null default 'queued',
  requested_count integer not null default 0,
  generated_count integer not null default 0,
  published_count integer not null default 0,
  duplicate_count integer not null default 0,
  failed_count integer not null default 0,
  result jsonb not null default '{}'::jsonb,
  error text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint telegram_schedule_runs_key_unique unique (schedule_id, run_key),
  constraint telegram_schedule_runs_trigger_check check (trigger in ('schedule', 'manual')),
  constraint telegram_schedule_runs_status_check check (status in ('queued', 'running', 'completed', 'partial', 'failed', 'skipped')),
  constraint telegram_schedule_runs_counts_check check (
    requested_count >= 0 and generated_count >= 0 and published_count >= 0
    and duplicate_count >= 0 and failed_count >= 0
  )
);

create table if not exists public.telegram_run_items (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.telegram_schedule_runs(id) on delete cascade,
  question_id uuid references public.questions(id) on delete set null,
  chapter_number smallint not null references public.chapters(chapter_number) on delete restrict,
  question_type text not null,
  status text not null default 'generated',
  telegram_message_id text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint telegram_run_items_question_type_check check (question_type in ('vocab', 'grammar', 'blank', 'reading', 'listening')),
  constraint telegram_run_items_status_check check (status in ('generated', 'duplicate', 'published', 'failed')),
  constraint telegram_run_items_run_question_unique unique (run_id, question_id)
);

-- Kept behind RLS and grants so the minute scheduler can authenticate without
-- exposing its generated secret to browsers or application users.
create table if not exists public.automation_private_config (
  key text primary key,
  secret_value text not null,
  updated_at timestamptz not null default now()
);

insert into public.automation_private_config (key, secret_value)
values ('telegram_scheduler_secret', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (key) do nothing;

create or replace function public.touch_telegram_schedule_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists telegram_schedules_touch_updated_at on public.telegram_schedules;
create trigger telegram_schedules_touch_updated_at
before update on public.telegram_schedules
for each row execute function public.touch_telegram_schedule_updated_at();

drop trigger if exists telegram_run_items_touch_updated_at on public.telegram_run_items;
create trigger telegram_run_items_touch_updated_at
before update on public.telegram_run_items
for each row execute function public.touch_telegram_schedule_updated_at();

create index if not exists telegram_schedules_enabled_idx
  on public.telegram_schedules (enabled, local_time)
  where enabled = true;
create index if not exists telegram_schedules_owner_idx
  on public.telegram_schedules (owner_email, updated_at desc);
create index if not exists telegram_schedule_runs_schedule_idx
  on public.telegram_schedule_runs (schedule_id, created_at desc);
create index if not exists telegram_schedule_runs_status_idx
  on public.telegram_schedule_runs (status, created_at)
  where status in ('queued', 'running');
create index if not exists telegram_schedule_runs_job_idx
  on public.telegram_schedule_runs (generation_job_id)
  where generation_job_id is not null;
create index if not exists telegram_run_items_run_idx
  on public.telegram_run_items (run_id, created_at);
create index if not exists telegram_run_items_question_idx
  on public.telegram_run_items (question_id)
  where question_id is not null;
create index if not exists telegram_run_items_chapter_idx
  on public.telegram_run_items (chapter_number);

alter table public.telegram_schedules enable row level security;
alter table public.telegram_schedule_runs enable row level security;
alter table public.telegram_run_items enable row level security;
alter table public.automation_private_config enable row level security;

revoke all on public.telegram_schedules from anon, authenticated;
revoke all on public.telegram_schedule_runs from anon, authenticated;
revoke all on public.telegram_run_items from anon, authenticated;
revoke all on public.automation_private_config from anon, authenticated;
grant all on public.telegram_schedules to service_role;
grant all on public.telegram_schedule_runs to service_role;
grant all on public.telegram_run_items to service_role;
grant all on public.automation_private_config to service_role;
grant usage, select on sequence public.telegram_run_items_id_seq to service_role;

do $$
declare
  existing_job bigint;
begin
  for existing_job in select jobid from cron.job where jobname = 'mt_eps_telegram_scheduler'
  loop
    perform cron.unschedule(existing_job);
  end loop;
end;
$$;

select cron.schedule(
  'mt_eps_telegram_scheduler',
  '* * * * *',
  $cron$
  select net.http_post(
    url := 'https://kxsqnwxvxodidwumdlkd.supabase.co/functions/v1/telegram-scheduler',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-scheduler-secret', (
        select secret_value
        from public.automation_private_config
        where key = 'telegram_scheduler_secret'
      )
    ),
    body := jsonb_build_object('source', 'pg_cron', 'requested_at', now()),
    timeout_milliseconds := 300000
  );
  $cron$
);
