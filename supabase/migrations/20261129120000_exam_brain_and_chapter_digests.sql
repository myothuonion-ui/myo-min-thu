-- Chapter Digest Cache for Context Harness + Original Library Card Style & Brain Level

create table if not exists public.chapter_digests (
  chapter_number integer primary key check (chapter_number between 1 and 60),
  source_hash text not null,
  digest jsonb not null,
  char_count integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.chapter_digests enable row level security;
revoke all on public.chapter_digests from public, anon, authenticated;
grant all on public.chapter_digests to service_role;

alter table public.telegram_schedules
  add column if not exists card_style text not null default 'library';

alter table public.telegram_schedules drop constraint if exists telegram_schedules_card_style_check;
alter table public.telegram_schedules
  add constraint telegram_schedules_card_style_check check (card_style in ('library', 'studio'));

alter table public.telegram_schedules drop constraint if exists telegram_schedules_difficulty_check;
alter table public.telegram_schedules
  add constraint telegram_schedules_difficulty_check check (difficulty in ('normal', 'easy', 'medium', 'hard', 'mixed'));
