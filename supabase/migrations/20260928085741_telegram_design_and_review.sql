alter table public.telegram_schedules
  add column if not exists output_mode text not null default 'quiz';

alter table public.telegram_schedules
  add constraint telegram_schedules_output_mode_check
  check (output_mode in ('quiz', 'template', 'auto'));

alter table public.telegram_user_connections
  add column if not exists nvidia_ready boolean not null default false;

alter table public.telegram_run_items
  add column if not exists delivery_claimed_at timestamptz;

alter table public.telegram_run_items
  add column if not exists output_mode text;

alter table public.telegram_run_items
  add column if not exists media_path text;

-- Prepared PNG/audio is accessible only to the server's service role.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('telegram-automation-media', 'telegram-automation-media', false, 9000000, array['image/png', 'audio/wav'])
on conflict (id) do nothing;

alter table public.telegram_run_items
  add constraint telegram_run_items_output_mode_check
  check (output_mode is null or output_mode in ('quiz', 'template'));

alter table public.telegram_schedule_runs
  add column if not exists scheduled_start_at timestamptz;

alter table public.telegram_schedules
  add column if not exists rotation_question_offset integer not null default 0;

alter table public.telegram_schedules
  add constraint telegram_schedules_rotation_question_offset_check
  check (rotation_question_offset between 0 and 10000);

alter table public.telegram_run_items
  drop constraint if exists telegram_run_items_status_check;
alter table public.telegram_run_items
  add constraint telegram_run_items_status_check
  check (status in ('generated', 'queued', 'sending', 'duplicate', 'published', 'failed'));
