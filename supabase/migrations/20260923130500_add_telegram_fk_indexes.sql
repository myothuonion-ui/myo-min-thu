create index if not exists telegram_schedule_runs_job_idx
  on public.telegram_schedule_runs (generation_job_id)
  where generation_job_id is not null;

create index if not exists telegram_run_items_question_idx
  on public.telegram_run_items (question_id)
  where question_id is not null;

create index if not exists telegram_run_items_chapter_idx
  on public.telegram_run_items (chapter_number);
