alter table public.telegram_schedules
  add column if not exists post_times time without time zone[] not null default array['20:00'::time],
  add column if not exists post_interval_minutes smallint not null default 5,
  add column if not exists max_posts_per_run integer;

update public.telegram_schedules
set post_times = array[local_time]
where post_times is null or cardinality(post_times) = 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'telegram_schedules_post_times_check'
      and conrelid = 'public.telegram_schedules'::regclass
  ) then
    alter table public.telegram_schedules
      add constraint telegram_schedules_post_times_check
      check (cardinality(post_times) between 1 and 96);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'telegram_schedules_post_interval_check'
      and conrelid = 'public.telegram_schedules'::regclass
  ) then
    alter table public.telegram_schedules
      add constraint telegram_schedules_post_interval_check
      check (post_interval_minutes between 0 and 1440);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'telegram_schedules_max_posts_check'
      and conrelid = 'public.telegram_schedules'::regclass
  ) then
    alter table public.telegram_schedules
      add constraint telegram_schedules_max_posts_check
      check (max_posts_per_run is null or max_posts_per_run between 1 and 10000);
  end if;
end;
$$;

alter table public.telegram_run_items
  add column if not exists sequence_number integer,
  add column if not exists publish_at timestamptz;

alter table public.telegram_run_items
  drop constraint if exists telegram_run_items_status_check;

alter table public.telegram_run_items
  add constraint telegram_run_items_status_check
  check (status in ('generated', 'queued', 'duplicate', 'published', 'failed'));

create table if not exists public.telegram_generation_tasks (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.telegram_schedule_runs(id) on delete cascade,
  schedule_id uuid not null references public.telegram_schedules(id) on delete cascade,
  chapter_number smallint not null references public.chapters(chapter_number) on delete restrict,
  position smallint not null,
  sequence_start integer not null,
  expected_count integer not null,
  plan jsonb not null,
  status text not null default 'queued',
  attempts smallint not null default 0,
  generated_count integer not null default 0,
  duplicate_count integer not null default 0,
  failed_count integer not null default 0,
  error text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint telegram_generation_tasks_run_position_unique unique (run_id, position),
  constraint telegram_generation_tasks_status_check check (status in ('queued', 'running', 'completed', 'failed')),
  constraint telegram_generation_tasks_counts_check check (
    sequence_start >= 1 and expected_count >= 1 and attempts >= 0
    and generated_count >= 0 and duplicate_count >= 0 and failed_count >= 0
  )
);

alter table public.telegram_generation_tasks enable row level security;
revoke all on public.telegram_generation_tasks from public, anon, authenticated;
grant all on public.telegram_generation_tasks to service_role;
grant usage, select on sequence public.telegram_generation_tasks_id_seq to service_role;

create index if not exists telegram_generation_tasks_queue_idx
  on public.telegram_generation_tasks (status, created_at, position)
  where status in ('queued', 'running');

create index if not exists telegram_run_items_delivery_idx
  on public.telegram_run_items (status, publish_at, id)
  where status = 'queued';

create unique index if not exists telegram_run_items_run_sequence_idx
  on public.telegram_run_items (run_id, sequence_number)
  where sequence_number is not null;
