alter table public.telegram_schedules drop constraint if exists telegram_schedules_difficulty_check;
alter table public.telegram_schedules
  add constraint telegram_schedules_difficulty_check
  check (difficulty in ('normal', 'easy', 'medium', 'hard', 'extra_hard', 'mixed'));
