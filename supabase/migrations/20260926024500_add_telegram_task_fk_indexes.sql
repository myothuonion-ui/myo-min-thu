create index if not exists telegram_generation_tasks_schedule_idx
  on public.telegram_generation_tasks (schedule_id);

create index if not exists telegram_generation_tasks_chapter_idx
  on public.telegram_generation_tasks (chapter_number);
