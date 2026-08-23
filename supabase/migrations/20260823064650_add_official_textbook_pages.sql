create table if not exists public.official_textbook_documents (
  id text primary key,
  book smallint not null unique check (book in (1, 2)),
  title text not null,
  edition_label text not null,
  revision_date date not null,
  publisher text not null default 'Human Resources Development Service of Korea',
  source_url text not null,
  source_sha256 text not null check (source_sha256 ~ '^[0-9a-f]{64}$'),
  page_count integer not null check (page_count > 0),
  license_label text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.official_textbook_documents is
  'Immutable provenance records for the official EPS-TOPIK NEW textbook source archives.';

create table if not exists public.chapter_textbook_pages (
  chapter_number smallint not null references public.chapters(chapter_number) on delete restrict,
  page_in_chapter smallint not null check (page_in_chapter between 1 and 10),
  document_id text not null references public.official_textbook_documents(id) on delete restrict,
  printed_page_number integer not null check (printed_page_number > 0),
  section_type text not null check (section_type in (
    'learning_objectives',
    'vocabulary_1',
    'grammar_1',
    'conversation_1',
    'vocabulary_2',
    'grammar_2',
    'conversation_2',
    'culture_information',
    'reading',
    'listening'
  )),
  content_text text not null check (length(btrim(content_text)) > 0),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  text_char_count integer not null check (text_char_count > 0),
  hangul_char_count integer not null check (hangul_char_count >= 0),
  is_generation_context boolean not null default true,
  extraction_method text not null check (extraction_method in (
    'official_pdf_text_layer',
    'baseline_text_layer_verified_against_current',
    'official_revision_notice'
  )),
  source_asset_url text not null,
  source_asset_sha256 text not null check (source_asset_sha256 ~ '^[0-9a-f]{64}$'),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (chapter_number, page_in_chapter)
);

comment on table public.chapter_textbook_pages is
  'Exact page-level text extracted from the official EPS-TOPIK NEW textbooks. Source text is immutable; generated questions are stored separately.';

create index if not exists chapter_textbook_pages_document_idx
  on public.chapter_textbook_pages (document_id, chapter_number, page_in_chapter);

alter table public.official_textbook_documents enable row level security;
alter table public.chapter_textbook_pages enable row level security;

-- These source tables are intentionally not directly exposed to browser roles.
-- The authenticated chapter-context Edge Function verifies the admin allowlist,
-- then reads through the server-side service role.
revoke all on table public.official_textbook_documents from anon, authenticated;
revoke all on table public.chapter_textbook_pages from anon, authenticated;
grant select on table public.official_textbook_documents to service_role;
grant select on table public.chapter_textbook_pages to service_role;

insert into public.official_textbook_documents (
  id,
  book,
  title,
  edition_label,
  revision_date,
  source_url,
  source_sha256,
  page_count,
  license_label,
  metadata
)
values
  (
    'eps-topik-new-2024-book-1',
    1,
    'EPS-TOPIK NEW 한국어 표준교재 1 (일상생활 한국어)',
    '2024 NEW edition, 2025-06 corrected file',
    date '2025-06-10',
    'https://epstopik.hrdkorea.or.kr/epstopik/eps_klt/EPS-TOPIK_textbook1.zip',
    '2f8f436c8a95cc32b98ee37cd86bad4f26d12bedaac47d7d47db92e6c355f6b0',
    388,
    'KOGL Type 3: attribution and no derivatives',
    jsonb_build_object(
      'official_download_page', 'https://epstopik.hrdkorea.or.kr/epstopik/book/std/standardBookList.do?lang=ko',
      'content_scope', 'chapters 1-30',
      'immutable_source', true
    )
  ),
  (
    'eps-topik-new-2024-book-2',
    2,
    'EPS-TOPIK NEW 한국어 표준교재 2 (직장생활 한국어)',
    '2024 NEW edition, 2026-06 corrected file',
    date '2026-06-22',
    'https://epstopik.hrdkorea.or.kr/epstopik/eps_klt/EPS-TOPIK_textbook2.zip',
    '198dd17271473a00d784b29313a40dec2662576560ccc7d1c6366f056d856303',
    356,
    'KOGL Type 3: attribution and no derivatives',
    jsonb_build_object(
      'official_download_page', 'https://epstopik.hrdkorea.or.kr/epstopik/book/std/standardBookList.do?lang=ko',
      'content_scope', 'chapters 31-60',
      'revision_note', 'Chapter 33 page 42 was intentionally blanked in the 2026-06 correction.',
      'immutable_source', true
    )
  )
on conflict (id) do update set
  title = excluded.title,
  edition_label = excluded.edition_label,
  revision_date = excluded.revision_date,
  source_url = excluded.source_url,
  source_sha256 = excluded.source_sha256,
  page_count = excluded.page_count,
  license_label = excluded.license_label,
  metadata = excluded.metadata,
  updated_at = now();
