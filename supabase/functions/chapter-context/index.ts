import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') || '').replace(/\/$/, '');
const LEGACY_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

function getAdminKey(): string {
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS') || '';
  if (raw) {
    try {
      const keys = JSON.parse(raw) as Record<string, string>;
      return keys.generator_backend || keys.default || Object.values(keys)[0] || LEGACY_SERVICE_ROLE_KEY;
    } catch {}
  }
  return LEGACY_SERVICE_ROLE_KEY;
}

const ADMIN_KEY = getAdminKey();
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function normalizeText(value: unknown) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function decodeJwtPayload(token: string): Record<string, any> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const normalized = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

function adminHeaders() {
  const headers: Record<string, string> = { apikey: ADMIN_KEY, 'Content-Type': 'application/json' };
  if (ADMIN_KEY && !ADMIN_KEY.startsWith('sb_')) headers.Authorization = `Bearer ${ADMIN_KEY}`;
  return headers;
}

async function adminRest(path: string) {
  if (!SUPABASE_URL || !ADMIN_KEY) throw new Error('Supabase admin environment is unavailable.');
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: adminHeaders() });
  if (!response.ok) throw new Error(`Database request failed (${response.status}): ${await response.text()}`);
  return response.json();
}

async function requireAdmin(req: Request): Promise<{ email: string } | Response> {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const email = normalizeText(decodeJwtPayload(token)?.email).toLowerCase();
  if (!email) return json({ error: 'Admin login required.' }, 401);

  const admins = await adminRest(`content_admins?select=email&email=eq.${encodeURIComponent(email)}&is_active=eq.true&limit=1`);
  if (!Array.isArray(admins) || admins.length === 0) {
    return json({ error: 'This account is not authorized for the Content Bank.', email }, 403);
  }
  return { email };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'GET') return json({ error: 'Method not allowed.' }, 405);

  try {
    const admin = await requireAdmin(req);
    if (admin instanceof Response) return admin;

    const url = new URL(req.url);
    const chapter = Number(url.searchParams.get('chapter'));
    const skill = normalizeText(url.searchParams.get('skill') || 'reading');
    if (!Number.isInteger(chapter) || chapter < 1 || chapter > 60) {
      return json({ error: 'chapter must be between 1 and 60.' }, 400);
    }

    const chapterRows = await adminRest(`chapters?select=chapter_number,book,title_ko,title_mm,section_name&chapter_number=eq.${chapter}&limit=1`);
    const chapterRow = Array.isArray(chapterRows) ? chapterRows[0] : null;
    if (!chapterRow) return json({ error: 'Chapter not found.' }, 404);

    if (url.searchParams.get('view') === 'questions') {
      const databaseSkill = skill === 'vocab' ? 'vocabulary' : skill;
      const questionRows = await adminRest(
        `questions?select=id,content_id,chapter_number,skill,question_family,title,passage,question_text,verification_status,status,content_payload,created_at&chapter_number=eq.${chapter}&skill=eq.${encodeURIComponent(databaseSkill)}&order=created_at.desc&limit=100`
      );
      const rows = Array.isArray(questionRows) ? questionRows : [];
      const ids = rows.map((row: any) => normalizeText(row.id)).filter(Boolean);
      const idFilter = ids.length > 0 ? `in.(${ids.map(encodeURIComponent).join(',')})` : '';
      const optionRows = idFilter
        ? await adminRest(`question_options?select=question_id,position,option_text,option_image_url&question_id=${idFilter}&order=position.asc`)
        : [];
      const solutionRows = idFilter
        ? await adminRest(`question_solutions?select=question_id,correct_option_position,correct_answer,explanation_mm,transcript_kr,vocabulary&question_id=${idFilter}`)
        : [];

      const optionsByQuestion = (Array.isArray(optionRows) ? optionRows : []).reduce((acc: Record<string, any[]>, option: any) => {
        const id = normalizeText(option.question_id);
        if (!acc[id]) acc[id] = [];
        acc[id].push({ id: Number(option.position), text: normalizeText(option.option_text), image_url: option.option_image_url || null });
        return acc;
      }, {});
      const solutionByQuestion = (Array.isArray(solutionRows) ? solutionRows : []).reduce((acc: Record<string, any>, solution: any) => {
        acc[normalizeText(solution.question_id)] = solution;
        return acc;
      }, {});

      const questions = rows.map((row: any) => {
        const id = normalizeText(row.id);
        const options = optionsByQuestion[id] || [];
        const solution = solutionByQuestion[id] || {};
        const storedPayload = row.content_payload && typeof row.content_payload === 'object' ? row.content_payload : null;
        const fallbackType = ['blank', 'reading', 'listening'].includes(skill) ? skill : 'reading';
        const fallbackPayload: Record<string, any> = {
          type: fallbackType,
          title: normalizeText(row.title) || `Chapter ${chapter} ${skill}`,
          passage: normalizeText(row.passage) || undefined,
          question_text: normalizeText(row.question_text),
          options,
          correct_answer: normalizeText(solution.correct_answer) || (solution.correct_option_position ? String(solution.correct_option_position) : ''),
          explanation_mm: normalizeText(solution.explanation_mm),
        };
        if (fallbackType === 'listening') {
          fallbackPayload.listening_type = row.question_family || 'dialogue';
          fallbackPayload.speaker_mode = 'double';
          fallbackPayload.transcript_kr = normalizeText(solution.transcript_kr);
          fallbackPayload.vocabulary = Array.isArray(solution.vocabulary) ? solution.vocabulary : [];
        }
        return {
          id,
          contentId: normalizeText(row.content_id),
          chapterNumber: Number(row.chapter_number),
          skill: normalizeText(row.skill),
          questionFamily: row.question_family || null,
          title: row.title || null,
          questionText: normalizeText(row.question_text),
          verificationStatus: row.verification_status || null,
          status: row.status || null,
          createdAt: row.created_at || null,
          content: storedPayload?.type ? storedPayload : fallbackPayload,
        };
      });

      return json({ ok: true, authorized: true, chapter: chapterRow, skill, questions, count: questions.length });
    }

    // The official textbook text is stored separately from generated questions and
    // user-imported knowledge. Only pages explicitly approved for generation are
    // sent to the model (Chapter 33 contains one officially deleted page).
    const textbookPages = await adminRest(
      `chapter_textbook_pages?select=document_id,chapter_number,page_in_chapter,printed_page_number,section_type,content_text,text_char_count,hangul_char_count,extraction_method,source_asset_url,source_asset_sha256,metadata&chapter_number=eq.${chapter}&is_generation_context=eq.true&order=page_in_chapter.asc&limit=20`
    );

    // Verified/active compact atoms remain useful supplements to the full source.
    const items = await adminRest(
      `chapter_knowledge_items?select=id,knowledge_type,canonical_key,label_ko,label_mm,content_ko,content_mm,examples,attributes,tags,difficulty,priority,verification_status,status&chapter_number=eq.${chapter}&status=in.(verified,active)&order=priority.asc,knowledge_type.asc&limit=250`
    );

    const safePages = Array.isArray(textbookPages) ? textbookPages : [];
    const safeItems = Array.isArray(items) ? items : [];
    const typeCounts = safeItems.reduce((acc: Record<string, number>, item: any) => {
      const key = String(item.knowledge_type || 'other');
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    const contextLines = safeItems.map((item: any, index: number) => {
      const title = item.label_ko || item.canonical_key || item.knowledge_type;
      const body = item.content_ko || item.content_mm || '';
      const examples = Array.isArray(item.examples) && item.examples.length > 0 ? ` Examples: ${JSON.stringify(item.examples).slice(0, 1200)}` : '';
      return `${index + 1}. [${item.knowledge_type}] ${title}${body ? ` — ${body}` : ''}${examples}`;
    });

    const textbookSections = safePages.reduce((acc: Record<string, number>, page: any) => {
      const key = String(page.section_type || 'other');
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
    const textbookCharacterCount = safePages.reduce((total: number, page: any) => total + Number(page.text_char_count || 0), 0);
    const textbookLines = safePages.map((page: any) => [
      `--- OFFICIAL TEXTBOOK PAGE ${page.page_in_chapter}/10 | ${page.section_type} | printed p.${page.printed_page_number} ---`,
      String(page.content_text || ''),
    ].join('\n'));

    const generationContext = [
      `EPS-TOPIK OFFICIAL TEXTBOOK SOURCE`,
      `Chapter ${chapter}: ${chapterRow.title_ko}${chapterRow.title_mm ? ` / ${chapterRow.title_mm}` : ''}`,
      `Book: ${chapterRow.book}`,
      `Requested skill: ${skill}`,
      `Use the complete official chapter text below as the primary factual context. Create an original practice item; never reproduce a long textbook passage verbatim.`,
      ...textbookLines,
      `--- VERIFIED SUPPLEMENTARY KNOWLEDGE ---`,
      ...contextLines,
    ].join('\n');

    return json({
      ok: true,
      authorized: true,
      chapter: chapterRow,
      skill,
      textbookPageCount: safePages.length,
      textbookCharacterCount,
      textbookSections,
      textbookPages: safePages,
      hasFullText: safePages.length >= (chapter === 33 ? 9 : 10),
      knowledgeCount: safeItems.length,
      typeCounts,
      items: safeItems,
      generationContext,
      ready: safePages.length > 0 || safeItems.length > 0,
      warning: safePages.length === 0 && safeItems.length === 0 ? 'No official textbook text or verified knowledge is available for this chapter.' : null,
    });
  } catch (error: any) {
    console.error('chapter-context error', error);
    return json({ error: error?.message || 'Failed to load chapter context.' }, 500);
  }
});
