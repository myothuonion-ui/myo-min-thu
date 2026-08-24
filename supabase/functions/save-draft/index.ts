import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') || '').replace(/\/$/, '');
const LEGACY_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const LISTENING_AUDIO_BUCKET = 'listening-audio';

function getAdminKey(): string {
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS') || '';
  if (raw) {
    try {
      const keys = JSON.parse(raw) as Record<string, string>;
      return keys.generator_backend || keys.default || Object.values(keys)[0] || LEGACY_SERVICE_ROLE_KEY;
    } catch {
      // Fall back to the legacy service role key below.
    }
  }
  return LEGACY_SERVICE_ROLE_KEY;
}

const ADMIN_KEY = getAdminKey();

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const skillMap: Record<string, string> = {
  vocab: 'vocabulary',
  multi_meaning: 'multi_meaning',
  grammar: 'grammar',
  grammar_comparison: 'grammar_comparison',
  blank: 'blank',
  reading: 'reading',
  listening: 'listening',
  line: 'line',
  simple_line: 'simple_line',
  explain_line: 'explain_line',
  traditional: 'traditional',
  quiz_word: 'visual_word_quiz',
  image_enhance: 'image_enhance',
  motivation: 'motivation',
  explanation: 'explanation',
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function normalizeText(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function scrubLargeBinaryFields(value: any): any {
  if (Array.isArray(value)) return value.map(scrubLargeBinaryFields);
  if (!value || typeof value !== 'object') {
    if (typeof value === 'string' && value.length > 200_000) {
      return `[large value omitted: ${value.length} chars]`;
    }
    return value;
  }

  const output: Record<string, any> = {};
  for (const [key, child] of Object.entries(value)) {
    if ((key === 'image' || key === 'logo' || key === 'audio_base64') && typeof child === 'string' && child.length > 1_000) {
      output[key] = `[binary omitted: ${child.length} chars]`;
      continue;
    }
    output[key] = scrubLargeBinaryFields(child);
  }
  return output;
}

function deriveQuestionText(content: any): string {
  return normalizeText(
    content?.question_text ||
    content?.question_title ||
    content?.instruction ||
    content?.korean_word ||
    content?.pattern ||
    content?.title ||
    content?.korean_quote ||
    content?.description ||
    content?.target_word ||
    `${content?.type || 'generated'} content`
  );
}

function deriveTitle(content: any): string | null {
  const value =
    content?.title ||
    content?.pattern ||
    content?.korean_word ||
    content?.question_title ||
    content?.instruction ||
    content?.grammar1 ||
    null;
  return value ? normalizeText(value) : null;
}

function optionText(option: any): string {
  if (typeof option === 'string' || typeof option === 'number') return normalizeText(option);
  return normalizeText(option?.text ?? option?.option_text ?? '');
}

function deriveCorrectPosition(answer: unknown, options: any[]): number | null {
  if (answer === null || answer === undefined || answer === '') return null;
  if (typeof answer === 'number' && answer >= 1 && answer <= 4) return answer;

  const text = normalizeText(answer);
  const circled: Record<string, number> = { '①': 1, '②': 2, '③': 3, '④': 4 };
  if (circled[text[0]]) return circled[text[0]];
  if (/^[1-4]$/.test(text)) return Number(text);

  const exactIndex = options.findIndex((option) => optionText(option) === text);
  return exactIndex >= 0 ? exactIndex + 1 : null;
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

function decodeBase64(base64: string): Uint8Array {
  const normalized = String(base64 || '').replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function adminHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: ADMIN_KEY,
    ...extra,
  };
  if (ADMIN_KEY && !ADMIN_KEY.startsWith('sb_')) {
    headers.Authorization = `Bearer ${ADMIN_KEY}`;
  }
  return headers;
}

async function adminRest(path: string, init: RequestInit = {}) {
  if (!SUPABASE_URL || !ADMIN_KEY) throw new Error('Supabase admin environment is unavailable.');
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: adminHeaders((init.headers || {}) as Record<string, string>),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Database request failed (${response.status}): ${text}`);
  }

  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function storageHeaders(mimeType = 'application/json'): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: ADMIN_KEY,
    'Content-Type': mimeType,
  };
  const bearerKey = LEGACY_SERVICE_ROLE_KEY || (!ADMIN_KEY.startsWith('sb_') ? ADMIN_KEY : '');
  if (bearerKey) headers.Authorization = `Bearer ${bearerKey}`;
  return headers;
}

async function uploadListeningAudio(storageKey: string, base64: string, mimeType: string) {
  if (!SUPABASE_URL || !ADMIN_KEY) throw new Error('Supabase Storage environment is unavailable.');
  const bytes = decodeBase64(base64);
  if (bytes.byteLength > 10 * 1024 * 1024) throw new Error('Listening audio exceeds the 10 MB draft limit.');

  const response = await fetch(`${SUPABASE_URL}/storage/v1/object/${LISTENING_AUDIO_BUCKET}/${storageKey}`, {
    method: 'POST',
    headers: {
      ...storageHeaders(mimeType || 'audio/wav'),
      'x-upsert': 'false',
    },
    body: bytes,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Audio upload failed (${response.status}): ${text}`);
  }

  return { size: bytes.byteLength };
}

async function deleteListeningAudio(storageKey: string) {
  if (!storageKey) return;
  const response = await fetch(`${SUPABASE_URL}/storage/v1/object/${LISTENING_AUDIO_BUCKET}`, {
    method: 'DELETE',
    headers: storageHeaders('application/json'),
    body: JSON.stringify({ prefixes: [storageKey] }),
  });
  if (!response.ok) console.error('Audio cleanup failed:', await response.text());
}

async function requireContentAdmin(req: Request): Promise<{ email: string } | Response> {
  const auth = req.headers.get('Authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  const claims = decodeJwtPayload(token);
  const email = normalizeText(claims?.email).toLowerCase();

  if (!email) return json({ error: 'Authenticated admin email is missing.' }, 401);

  const rows = await adminRest(`content_admins?select=email&email=eq.${encodeURIComponent(email)}&is_active=eq.true&limit=1`, {
    method: 'GET',
  });

  if (!Array.isArray(rows) || rows.length === 0) {
    return json({ error: 'This account is not allowed to save Content Bank drafts.', email }, 403);
  }

  return { email };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  let createdQuestionId: string | null = null;
  let uploadedAudioKey: string | null = null;

  try {
    const admin = await requireContentAdmin(req);
    if (admin instanceof Response) return admin;

    if (req.method === 'GET') {
      return json({ ok: true, mode: 'edge_function', authorized: true, email: admin.email, audioStorage: LISTENING_AUDIO_BUCKET });
    }

    if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

    const body = await req.json().catch(() => null);
    const { content, chapterNumber, sourceInput } = body || {};
    const quality = ['draft', 'reviewed', 'approved'].includes(String(body?.quality)) ? String(body.quality) : 'draft';
    const qualityState = quality === 'approved'
      ? { status: 'verified', verificationStatus: 'human_approved' }
      : quality === 'reviewed'
        ? { status: 'review', verificationStatus: 'generated' }
        : { status: 'draft', verificationStatus: 'generated' };

    if (!content || typeof content !== 'object' || !content.type) {
      return json({ error: 'Missing generated content.' }, 400);
    }

    const chapter = chapterNumber === null || chapterNumber === undefined || chapterNumber === ''
      ? null
      : Number(chapterNumber);

    if (chapter !== null && (!Number.isInteger(chapter) || chapter < 1 || chapter > 60)) {
      return json({ error: 'chapterNumber must be between 1 and 60.' }, 400);
    }

    const skill = skillMap[String(content.type)] || 'explanation';
    const questionText = deriveQuestionText(content);
    const normalizedForHash = `${skill}|${chapter ?? ''}|${questionText}`.toLowerCase();
    const exactHash = await sha256Hex(normalizedForHash);
    const safePayload = { ...scrubLargeBinaryFields(content), review_quality: quality };
    const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 5).toUpperCase();
    const contentId = `GEN-${String(content.type).toUpperCase()}-${Date.now()}-${suffix}`;

    const questionRows = await adminRest('questions?select=id,content_id', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        content_id: contentId,
        chapter_number: chapter,
        skill,
        question_family: String(content.listening_type || content.type),
        title: deriveTitle(content),
        passage: content.passage || content.korean_passage || null,
        question_text: questionText,
        speaker_mode: content.speaker_mode || null,
        generation_method: 'current_generator_edge_save',
        verification_status: qualityState.verificationStatus,
        status: qualityState.status,
        exact_hash: exactHash,
        source_input: sourceInput ? String(sourceInput).slice(0, 100_000) : null,
        content_payload: safePayload,
      }),
    });

    const question = Array.isArray(questionRows) ? questionRows[0] : questionRows;
    if (!question?.id) throw new Error('Database did not return the saved draft ID.');
    createdQuestionId = question.id;

    const rawOptions = Array.isArray(content.options) ? content.options.slice(0, 4) : [];
    if (rawOptions.length > 0) {
      const optionRows = rawOptions.map((option: any, index: number) => ({
        question_id: question.id,
        position: index + 1,
        option_text: optionText(option) || null,
        option_image_url: typeof option === 'object' ? (option?.image_url || null) : null,
      })).filter((option: any) => option.option_text || option.option_image_url);

      if (optionRows.length > 0) {
        await adminRest('question_options', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify(optionRows),
        });
      }
    }

    const correctAnswer = content.correct_answer ?? null;
    const explanationMm = content.explanation_mm || content.why_correct_mm || content.meaning_comparison_mm || null;
    const transcriptKr = content.transcript_kr || null;
    const vocabulary = content.vocabulary || content.vocab_list || [];

    if (correctAnswer !== null || explanationMm || transcriptKr || (Array.isArray(vocabulary) && vocabulary.length > 0)) {
      await adminRest('question_solutions', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          question_id: question.id,
          correct_option_position: deriveCorrectPosition(correctAnswer, rawOptions),
          correct_answer: correctAnswer === null ? null : String(correctAnswer),
          explanation_mm: explanationMm,
          transcript_kr: transcriptKr,
          vocabulary,
          solution_metadata: content.type === 'listening' ? {
            listening_type: content.listening_type || null,
            tts_model: content.tts_model || null,
            tts_voice: content.tts_voice || null,
          } : {},
        }),
      });
    }

    if (content.type === 'listening' && typeof content.audio_base64 === 'string' && content.audio_base64.length > 0) {
      const mimeType = normalizeText(content.audio_mime_type) || 'audio/wav';
      const extension = mimeType === 'audio/wav' ? 'wav' : 'bin';
      const storageKey = `questions/${question.id}/${contentId}.${extension}`;
      const upload = await uploadListeningAudio(storageKey, content.audio_base64, mimeType);
      uploadedAudioKey = storageKey;

      await adminRest('question_assets', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          question_id: question.id,
          asset_type: 'audio',
          storage_provider: 'supabase',
          storage_key: storageKey,
          mime_type: mimeType,
          metadata: {
            bucket: LISTENING_AUDIO_BUCKET,
            private: true,
            size_bytes: upload.size,
            tts_model: content.tts_model || null,
            tts_voice: content.tts_voice || null,
          },
        }),
      });
    }

    return json({
      success: true,
      questionId: question.id,
      contentId: question.content_id || contentId,
      status: qualityState.status,
      quality,
      audioStored: Boolean(uploadedAudioKey),
    });
  } catch (error: any) {
    console.error('save-draft error', error);

    if (uploadedAudioKey) {
      try {
        await deleteListeningAudio(uploadedAudioKey);
      } catch (cleanupError) {
        console.error('Audio cleanup error', cleanupError);
      }
    }

    if (createdQuestionId) {
      try {
        await adminRest(`questions?id=eq.${encodeURIComponent(createdQuestionId)}`, {
          method: 'DELETE',
          headers: { Prefer: 'return=minimal' },
        });
      } catch (cleanupError) {
        console.error('save-draft cleanup error:', cleanupError);
      }
    }

    return json({ error: error?.message || 'Failed to save draft.' }, 500);
  }
});
