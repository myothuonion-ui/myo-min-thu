import express from 'express';
import cors from 'cors';
import path from 'path';
import { createHash } from 'crypto';
import { loadEnvFile } from 'node:process';
import { createServer as createViteServer } from 'vite';

// Local development only: load server-only secrets from .env.local.
// Production deployments should use the hosting platform's environment/secret settings.
if (process.env.NODE_ENV !== 'production') {
  try {
    loadEnvFile('.env.local');
  } catch {
    // .env.local is optional; the server can still use environment variables supplied by the host/OS.
  }
}

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
// Prefer the modern sb_secret_ key. Legacy service_role remains supported during migration.
const SUPABASE_SERVER_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const hasContentBankConfig = () => Boolean(SUPABASE_URL && SUPABASE_SERVER_KEY);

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
  explanation: 'explanation'
};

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

function deriveCorrectPosition(answer: unknown, options: any[]): number | null {
  if (answer === null || answer === undefined || answer === '') return null;
  if (typeof answer === 'number' && answer >= 1 && answer <= 4) return answer;

  const text = normalizeText(answer);
  const circled: Record<string, number> = { '①': 1, '②': 2, '③': 3, '④': 4 };
  if (circled[text[0]]) return circled[text[0]];

  if (/^[1-4]$/.test(text)) return Number(text);

  const exactIndex = options.findIndex((option) => normalizeText(option?.text) === text);
  return exactIndex >= 0 ? exactIndex + 1 : null;
}

async function supabaseRequest(endpoint: string, init: RequestInit = {}) {
  if (!hasContentBankConfig()) {
    throw new Error('Supabase content bank is not configured on the server.');
  }

  const authHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_SERVER_KEY
  };

  // Legacy service_role keys are JWTs and can be sent as Bearer tokens.
  // Modern sb_secret_ keys must stay in the apikey header only.
  if (!SUPABASE_SERVER_KEY.startsWith('sb_')) {
    authHeaders.Authorization = `Bearer ${SUPABASE_SERVER_KEY}`;
  }

  const extraHeaders = (init.headers || {}) as Record<string, string>;
  const response = await fetch(`${SUPABASE_URL}${endpoint}`, {
    ...init,
    headers: {
      ...authHeaders,
      ...extraHeaders
    }
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Supabase request failed (${response.status}): ${errorText}`);
  }

  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(cors());
  app.use(express.json({ limit: '50mb' }));

  // Content bank health/config endpoint. Never returns the server secret key.
  app.get('/api/content/status', (_req, res) => {
    res.json({
      configured: hasContentBankConfig(),
      supabaseUrlConfigured: Boolean(SUPABASE_URL),
      serviceRoleConfigured: Boolean(SUPABASE_SERVER_KEY),
      keyMode: SUPABASE_SERVER_KEY.startsWith('sb_secret_') ? 'secret' : SUPABASE_SERVER_KEY ? 'legacy_service_role' : 'missing'
    });
  });

  // Save a generated card/content object as a private draft in the EPS-TOPIK content bank.
  app.post('/api/content/save-draft', async (req, res) => {
    let createdQuestionId: string | null = null;
    try {
      if (!hasContentBankConfig()) {
        return res.status(503).json({
          error: 'Content bank is not configured. Set SUPABASE_URL and SUPABASE_SECRET_KEY (recommended) on the server.'
        });
      }

      const { content, chapterNumber, sourceInput } = req.body || {};
      if (!content || typeof content !== 'object' || !content.type) {
        return res.status(400).json({ error: 'Missing generated content.' });
      }

      const chapter = chapterNumber === null || chapterNumber === undefined || chapterNumber === ''
        ? null
        : Number(chapterNumber);
      if (chapter !== null && (!Number.isInteger(chapter) || chapter < 1 || chapter > 60)) {
        return res.status(400).json({ error: 'chapterNumber must be between 1 and 60.' });
      }

      const skill = skillMap[String(content.type)] || 'explanation';
      const questionText = deriveQuestionText(content);
      const normalizedForHash = `${skill}|${chapter ?? ''}|${questionText}`.toLowerCase();
      const exactHash = createHash('sha256').update(normalizedForHash).digest('hex');
      const safePayload = scrubLargeBinaryFields(content);
      const contentId = `GEN-${String(content.type).toUpperCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

      const questionRows = await supabaseRequest('/rest/v1/questions?select=id,content_id', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          content_id: contentId,
          chapter_number: chapter,
          skill,
          question_family: String(content.type),
          title: deriveTitle(content),
          passage: content.passage || content.korean_passage || null,
          question_text: questionText,
          speaker_mode: content.speaker_mode || null,
          generation_method: 'current_generator_manual_save',
          verification_status: 'generated',
          status: 'draft',
          exact_hash: exactHash,
          source_input: sourceInput ? String(sourceInput).slice(0, 100_000) : null,
          content_payload: safePayload
        })
      });

      const question = Array.isArray(questionRows) ? questionRows[0] : questionRows;
      if (!question?.id) throw new Error('Supabase did not return the saved draft ID.');
      createdQuestionId = question.id;

      const rawOptions = Array.isArray(content.options) ? content.options.slice(0, 4) : [];
      if (rawOptions.length > 0) {
        const optionRows = rawOptions.map((option: any, index: number) => ({
          question_id: question.id,
          position: index + 1,
          option_text: option?.text ? String(option.text) : String(option ?? ''),
          option_image_url: option?.image_url || null
        })).filter((option: any) => option.option_text || option.option_image_url);

        if (optionRows.length > 0) {
          await supabaseRequest('/rest/v1/question_options', {
            method: 'POST',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify(optionRows)
          });
        }
      }

      const correctAnswer = content.correct_answer ?? null;
      const explanationMm =
        content.explanation_mm ||
        content.why_correct_mm ||
        content.meaning_comparison_mm ||
        null;
      const transcriptKr = content.transcript_kr || null;
      const vocabulary = content.vocabulary || content.vocab_list || [];

      if (correctAnswer !== null || explanationMm || transcriptKr || (Array.isArray(vocabulary) && vocabulary.length > 0)) {
        await supabaseRequest('/rest/v1/question_solutions', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            question_id: question.id,
            correct_option_position: deriveCorrectPosition(correctAnswer, rawOptions),
            correct_answer: correctAnswer === null ? null : String(correctAnswer),
            explanation_mm: explanationMm,
            transcript_kr: transcriptKr,
            vocabulary
          })
        });
      }

      return res.json({
        success: true,
        questionId: question.id,
        contentId: question.content_id || contentId,
        status: 'draft'
      });
    } catch (e: any) {
      console.error('Content Bank Save Error:', e);
      if (createdQuestionId && hasContentBankConfig()) {
        try {
          await supabaseRequest(`/rest/v1/questions?id=eq.${encodeURIComponent(createdQuestionId)}`, {
            method: 'DELETE',
            headers: { Prefer: 'return=minimal' }
          });
        } catch (cleanupError) {
          console.error('Content Bank cleanup failed:', cleanupError);
        }
      }
      return res.status(500).json({ error: e?.message || 'Failed to save draft.' });
    }
  });

  // API endpoint for Cloudflare Image Generation
  app.post('/api/generate-image', async (req, res) => {
    try {
      const { prompt, accountId, apiToken, imageBase64 } = req.body;
      
      const targetAccountId = accountId || process.env.CLOUDFLARE_ACCOUNT_ID;
      const targetApiToken = apiToken || process.env.CLOUDFLARE_API_TOKEN;

      if (!targetAccountId || !targetApiToken) {
        return res.status(400).json({ error: 'Missing Cloudflare Account ID or API Token' });
      }

      if (!prompt) {
        return res.status(400).json({ error: 'Missing prompt' });
      }

      const form = new FormData();
      form.append("prompt", prompt);
      form.append("width", "1024");
      form.append("height", "1024");
      
      // If we are given an image (e.g. Image Remaster), pass it to input_image_0
      if (imageBase64) {
          // Convert base64 to Blob
          const buffer = Buffer.from(imageBase64, 'base64');
          const blob = new Blob([buffer], { type: 'image/png' });
          form.append("input_image_0", blob, "image.png");
      }

      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${targetAccountId}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${targetApiToken}`
          // Do not set Content-Type, let fetch generate the boundary
        },
        body: form
      });

      if (!response.ok) {
        const errorText = await response.text();
        return res.status(response.status).json({ error: `Cloudflare API failed: ${errorText}` });
      }

      const contentType = response.headers.get('content-type') || '';
      
      if (contentType.includes('application/json')) {
          const result = await response.json();
          if (result.success && result.result && result.result.image) {
              return res.json({ image: result.result.image });
          }
          return res.status(500).json({ error: 'Invalid JSON response from CF: ' + JSON.stringify(result) });
      } else {
          // It's likely a binary image buffer
          const arrayBuffer = await response.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const base64Image = buffer.toString('base64');
          return res.json({ image: base64Image });
      }
    } catch (e: any) {
      console.error('Cloudflare Error:', e);
      res.status(500).json({ error: e.message || 'Internal Server Error' });
    }
  });

  // API endpoint for Nvidia GLM API (CORS bypass)
  app.post('/api/glm-chat', async (req, res) => {
    try {
      const { apiKey, prompt } = req.body;
      const targetApiKey = apiKey || process.env.VITE_GLM_API_KEY;

      if (!targetApiKey) {
        return res.status(400).json({ error: 'Missing Nvidia API Key' });
      }

      const endpoint = "https://integrate.api.nvidia.com/v1/chat/completions";
      const response = await fetch(endpoint, {
          method: "POST",
          headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${targetApiKey}`
          },
          body: JSON.stringify({
              model: "z-ai/glm-5.2",
              messages: [{ role: "user", content: prompt }]
          })
      });

      if (!response.ok) {
          const txt = await response.text();
          return res.status(response.status).json({ error: "Nvidia API Failed: " + response.status + " " + txt });
      }
      
      const data = await response.json();
      res.json(data);
    } catch (e: any) {
      console.error('Nvidia GLM Error:', e);
      res.status(500).json({ error: e.message || 'Internal Server Error' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
