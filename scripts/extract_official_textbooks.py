#!/usr/bin/env python3
"""Extract and validate EPS-TOPIK NEW textbook Chapters 1-60.

The source PDFs are downloaded separately and remain outside version control.
This utility emits a page-level JSONL audit plus small, reviewable SQL batches.
It never writes credentials or connects to Supabase.
"""

from __future__ import annotations

import argparse
import functools
import hashlib
import json
import re
from collections import Counter, defaultdict
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Iterable

from pypdf import PdfReader


SECTION_TYPES = (
    "learning_objectives",
    "vocabulary_1",
    "grammar_1",
    "conversation_1",
    "vocabulary_2",
    "grammar_2",
    "conversation_2",
    "culture_information",
    "reading",
    "listening",
)

OFFICIAL_BOOK_1_ARCHIVE_SHA256 = "2f8f436c8a95cc32b98ee37cd86bad4f26d12bedaac47d7d47db92e6c355f6b0"
OFFICIAL_BOOK_2_ARCHIVE_SHA256 = "198dd17271473a00d784b29313a40dec2662576560ccc7d1c6366f056d856303"
OFFICIAL_BOOK_1_ARCHIVE_URL = "https://epstopik.hrdkorea.or.kr/epstopik/eps_klt/EPS-TOPIK_textbook1.zip"
OFFICIAL_BOOK_2_ARCHIVE_URL = "https://epstopik.hrdkorea.or.kr/epstopik/eps_klt/EPS-TOPIK_textbook2.zip"
BASELINE_BOOK_2_URL = "https://www.koreanexamhelp.com/wp-content/uploads/2025/01/EPS-TOPIK-New-Syllabus-Book-02-2.pdf"

CHAPTER_33_CORRECTION_NOTICE = (
    "※ 본 페이지는 교재 내용 정비를 위해 삭제(공란 처리)되었습니다.\n"
    "교재 이용에 참고하시기 바랍니다.('26. 6.)"
)


@dataclass(frozen=True)
class PageRecord:
    chapter_number: int
    page_in_chapter: int
    document_id: str
    printed_page_number: int
    section_type: str
    content_text: str
    content_hash: str
    text_char_count: int
    hangul_char_count: int
    is_generation_context: bool
    extraction_method: str
    source_asset_url: str
    source_asset_sha256: str
    metadata: dict[str, object]


@functools.lru_cache(maxsize=None)
def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def clean_extracted_text(value: str) -> str:
    # Preserve source wording and line breaks; remove only characters that cannot
    # be stored in PostgreSQL text and normalize platform line endings.
    return value.replace("\x00", "").replace("\r\n", "\n").replace("\r", "\n").strip()


def hangul_count(value: str) -> int:
    return len(re.findall(r"[가-힣]", value))


def sql_literal(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def json_sql(value: dict[str, object]) -> str:
    return sql_literal(json.dumps(value, ensure_ascii=False, separators=(",", ":"))) + "::jsonb"


def pick_section_2(source_dir: Path) -> Path:
    candidates = (source_dir / "section-2-good.pdf", source_dir / "section-2.pdf")
    for candidate in candidates:
        if not candidate.exists():
            continue
        try:
            reader = PdfReader(str(candidate))
            if len(reader.pages) == 80:
                return candidate
        except Exception:
            continue
    raise FileNotFoundError("A valid 80-page section-2 PDF was not found.")


def add_page(
    records: list[PageRecord],
    *,
    chapter: int,
    page_in_chapter: int,
    text: str,
    source_path: Path,
    source_url: str,
    source_pdf_page: int,
    extraction_method: str,
    generation_context: bool = True,
    extra_metadata: dict[str, object] | None = None,
) -> None:
    cleaned = clean_extracted_text(text)
    if not cleaned:
        raise ValueError(f"Chapter {chapter} page {page_in_chapter} extracted no text")

    book = 1 if chapter <= 30 else 2
    printed_page = (50 + (chapter - 1) * 10 + page_in_chapter - 1) if book == 1 else (
        16 + (chapter - 31) * 10 + page_in_chapter - 1
    )
    archive_sha = OFFICIAL_BOOK_1_ARCHIVE_SHA256 if book == 1 else OFFICIAL_BOOK_2_ARCHIVE_SHA256
    metadata: dict[str, object] = {
        "source_pdf_page": source_pdf_page,
        "official_archive_sha256": archive_sha,
        "publisher": "Human Resources Development Service of Korea",
        "immutable_source": True,
    }
    if extra_metadata:
        metadata.update(extra_metadata)

    records.append(PageRecord(
        chapter_number=chapter,
        page_in_chapter=page_in_chapter,
        document_id=f"eps-topik-new-2024-book-{book}",
        printed_page_number=printed_page,
        section_type=SECTION_TYPES[page_in_chapter - 1],
        content_text=cleaned,
        content_hash=hashlib.sha256(cleaned.encode("utf-8")).hexdigest(),
        text_char_count=len(cleaned),
        hangul_char_count=hangul_count(cleaned),
        is_generation_context=generation_context,
        extraction_method=extraction_method,
        source_asset_url=source_url,
        source_asset_sha256=sha256_file(source_path),
        metadata=metadata,
    ))


def extract_section_file(
    records: list[PageRecord],
    source_path: Path,
    source_url: str,
    first_chapter: int,
    last_chapter: int,
) -> None:
    reader = PdfReader(str(source_path))
    expected_pages = (last_chapter - first_chapter + 1) * 10
    if len(reader.pages) != expected_pages:
        raise ValueError(f"{source_path.name}: expected {expected_pages} pages, got {len(reader.pages)}")

    for chapter in range(first_chapter, last_chapter + 1):
        chapter_offset = (chapter - first_chapter) * 10
        for page_in_chapter in range(1, 11):
            source_page_index = chapter_offset + page_in_chapter - 1
            add_page(
                records,
                chapter=chapter,
                page_in_chapter=page_in_chapter,
                text=reader.pages[source_page_index].extract_text() or "",
                source_path=source_path,
                source_url=source_url,
                source_pdf_page=source_page_index + 1,
                extraction_method="official_pdf_text_layer",
            )


def extract_chapters_31_to_34(records: list[PageRecord], source_dir: Path) -> None:
    baseline_path = source_dir / "book2-baseline.pdf"
    corrected_path = source_dir / "book2.pdf"
    baseline = PdfReader(str(baseline_path))
    corrected = PdfReader(str(corrected_path))
    if len(baseline.pages) != 356 or len(corrected.pages) != 356:
        raise ValueError("Book 2 baseline and corrected PDFs must both contain 356 pages")

    corrected_sha = sha256_file(corrected_path)
    for chapter in range(31, 35):
        for page_in_chapter in range(1, 11):
            printed_page = 16 + (chapter - 31) * 10 + page_in_chapter - 1
            source_page_index = printed_page - 1
            is_removed_page = chapter == 33 and page_in_chapter == 7
            text = CHAPTER_33_CORRECTION_NOTICE if is_removed_page else (
                baseline.pages[source_page_index].extract_text() or ""
            )
            add_page(
                records,
                chapter=chapter,
                page_in_chapter=page_in_chapter,
                text=text,
                source_path=corrected_path if is_removed_page else baseline_path,
                source_url=OFFICIAL_BOOK_2_ARCHIVE_URL if is_removed_page else BASELINE_BOOK_2_URL,
                source_pdf_page=printed_page,
                extraction_method="official_revision_notice" if is_removed_page else "baseline_text_layer_verified_against_current",
                generation_context=not is_removed_page,
                extra_metadata={
                    "verified_against_official_corrected_archive": OFFICIAL_BOOK_2_ARCHIVE_URL,
                    "verified_against_official_corrected_pdf_sha256": corrected_sha,
                    "official_revision_date": "2026-06-22",
                    "correction": "Chapter 33 printed page 42 intentionally blanked" if is_removed_page else None,
                },
            )


def validate(records: list[PageRecord]) -> dict[str, object]:
    if len(records) != 600:
        raise ValueError(f"Expected 600 chapter pages, got {len(records)}")

    by_chapter: dict[int, list[PageRecord]] = defaultdict(list)
    for record in records:
        by_chapter[record.chapter_number].append(record)
    if set(by_chapter) != set(range(1, 61)):
        raise ValueError("Chapter coverage is not exactly 1-60")
    invalid_chapters = [chapter for chapter, pages in by_chapter.items() if len(pages) != 10]
    if invalid_chapters:
        raise ValueError(f"Chapters without exactly ten pages: {invalid_chapters}")

    low_text_pages = [
        f"{record.chapter_number}:{record.page_in_chapter}"
        for record in records
        if record.text_char_count < 100 and not (
            record.chapter_number == 33 and record.page_in_chapter == 7
        )
    ]
    low_hangul_pages = [
        f"{record.chapter_number}:{record.page_in_chapter}"
        for record in records
        if record.hangul_char_count < 20 and not (
            record.chapter_number == 33 and record.page_in_chapter == 7
        )
    ]
    if low_text_pages or low_hangul_pages:
        raise ValueError(
            f"Extraction coverage check failed; low text={low_text_pages}, low Hangul={low_hangul_pages}"
        )

    return {
        "chapters": len(by_chapter),
        "pages": len(records),
        "generation_context_pages": sum(record.is_generation_context for record in records),
        "total_characters": sum(record.text_char_count for record in records),
        "total_hangul_characters": sum(record.hangul_char_count for record in records),
        "minimum_page_characters": min(record.text_char_count for record in records),
        "minimum_page_hangul_characters": min(record.hangul_char_count for record in records),
        "pages_by_section": dict(sorted(Counter(record.section_type for record in records).items())),
        "pages_by_method": dict(sorted(Counter(record.extraction_method for record in records).items())),
        "book_1_pages": sum(record.chapter_number <= 30 for record in records),
        "book_2_pages": sum(record.chapter_number >= 31 for record in records),
    }


def sql_row(record: PageRecord) -> str:
    return "(" + ",".join((
        str(record.chapter_number),
        str(record.page_in_chapter),
        sql_literal(record.document_id),
        str(record.printed_page_number),
        sql_literal(record.section_type),
        sql_literal(record.content_text),
        sql_literal(record.content_hash),
        str(record.text_char_count),
        str(record.hangul_char_count),
        "true" if record.is_generation_context else "false",
        sql_literal(record.extraction_method),
        sql_literal(record.source_asset_url),
        sql_literal(record.source_asset_sha256),
        json_sql(record.metadata),
    )) + ")"


def write_sql_batches(records: list[PageRecord], output_dir: Path) -> list[str]:
    batch_names: list[str] = []
    for first_chapter in range(1, 61, 2):
        last_chapter = first_chapter + 1
        batch = [record for record in records if first_chapter <= record.chapter_number <= last_chapter]
        name = f"pages-{first_chapter:02d}-{last_chapter:02d}.sql"
        batch_names.append(name)
        sql = (
            "begin;\n"
            "insert into public.chapter_textbook_pages (\n"
            "  chapter_number,page_in_chapter,document_id,printed_page_number,section_type,content_text,content_hash,\n"
            "  text_char_count,hangul_char_count,is_generation_context,extraction_method,source_asset_url,source_asset_sha256,metadata\n"
            ") values\n  "
            + ",\n  ".join(sql_row(record) for record in batch)
            + "\non conflict (chapter_number,page_in_chapter) do update set\n"
            "  document_id=excluded.document_id, printed_page_number=excluded.printed_page_number,\n"
            "  section_type=excluded.section_type, content_text=excluded.content_text, content_hash=excluded.content_hash,\n"
            "  text_char_count=excluded.text_char_count, hangul_char_count=excluded.hangul_char_count,\n"
            "  is_generation_context=excluded.is_generation_context, extraction_method=excluded.extraction_method,\n"
            "  source_asset_url=excluded.source_asset_url, source_asset_sha256=excluded.source_asset_sha256,\n"
            "  metadata=excluded.metadata, updated_at=now();\ncommit;\n"
        )
        (output_dir / name).write_text(sql, encoding="utf-8")
    return batch_names


def require_files(paths: Iterable[Path]) -> None:
    missing = [str(path) for path in paths if not path.exists()]
    if missing:
        raise FileNotFoundError("Missing textbook source files: " + ", ".join(missing))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    args = parser.parse_args()
    source_dir = args.source_dir.resolve()
    output_dir = args.output_dir.resolve()
    output_dir.mkdir(parents=True, exist_ok=True)

    section_2 = pick_section_2(source_dir)
    sources = {
        2: section_2,
        **{section: source_dir / f"section-{section}.pdf" for section in range(3, 10)},
    }
    require_files([*sources.values(), source_dir / "book2-baseline.pdf", source_dir / "book2.pdf"])

    records: list[PageRecord] = []
    extract_section_file(records, sources[2], "https://www.hrdkorea.or.kr/download/epstopik/EPS-TOPIK-2.pdf", 1, 8)
    extract_section_file(records, sources[3], "https://www.hrdkorea.or.kr/download/epstopik/EPS-TOPIK-3.pdf", 9, 20)
    extract_section_file(records, sources[4], "https://www.hrdkorea.or.kr/download/epstopik/EPS-TOPIK-4.pdf", 21, 25)
    extract_section_file(records, sources[5], "https://www.hrdkorea.or.kr/download/epstopik/EPS-TOPIK-5.pdf", 26, 30)
    extract_chapters_31_to_34(records, source_dir)
    extract_section_file(records, sources[7], "https://www.hrdkorea.or.kr/download/epstopik/EPS-TOPIK-7.pdf", 35, 52)
    extract_section_file(records, sources[8], "https://www.hrdkorea.or.kr/download/epstopik/EPS-TOPIK-8.pdf", 53, 57)
    extract_section_file(records, sources[9], "https://www.hrdkorea.or.kr/download/epstopik/EPS-TOPIK-9.pdf", 58, 60)
    records.sort(key=lambda record: (record.chapter_number, record.page_in_chapter))

    audit = validate(records)
    jsonl_path = output_dir / "chapter-textbook-pages.jsonl"
    with jsonl_path.open("w", encoding="utf-8", newline="\n") as stream:
        for record in records:
            stream.write(json.dumps(asdict(record), ensure_ascii=False, separators=(",", ":")) + "\n")

    batches = write_sql_batches(records, output_dir)
    manifest = {
        "audit": audit,
        "sql_batches": batches,
        "source_files": {
            path.name: {"sha256": sha256_file(path), "bytes": path.stat().st_size}
            for path in sorted(set(sources.values()) | {source_dir / "book2-baseline.pdf", source_dir / "book2.pdf"})
        },
    }
    (output_dir / "import-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(json.dumps(manifest, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
