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

    // Only verified/active knowledge is trusted for automatic generation.
    const items = await adminRest(
      `chapter_knowledge_items?select=id,knowledge_type,canonical_key,label_ko,label_mm,content_ko,content_mm,examples,attributes,tags,difficulty,priority,verification_status,status&chapter_number=eq.${chapter}&status=in.(verified,active)&order=priority.asc,knowledge_type.asc&limit=250`
    );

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

    const generationContext = [
      `EPS-TOPIK DATABASE SOURCE`,
      `Chapter ${chapter}: ${chapterRow.title_ko}${chapterRow.title_mm ? ` / ${chapterRow.title_mm}` : ''}`,
      `Book: ${chapterRow.book}`,
      `Requested skill: ${skill}`,
      `Use ONLY the trusted knowledge atoms below as factual/source context. Create an original practice item; do not copy long source passages verbatim.`,
      ...contextLines,
    ].join('\n');

    return json({
      ok: true,
      authorized: true,
      chapter: chapterRow,
      skill,
      knowledgeCount: safeItems.length,
      typeCounts,
      items: safeItems,
      generationContext,
      ready: safeItems.length > 0,
      warning: safeItems.length === 0 ? 'No verified/active knowledge has been imported for this chapter yet.' : null,
    });
  } catch (error: any) {
    console.error('chapter-context error', error);
    return json({ error: error?.message || 'Failed to load chapter context.' }, 500);
  }
});
