// One deterministic layout is shared by the app preview and server renderer.
// Dimensions never depend on the viewport. Answers and listening transcripts
// belong to the editor/caption and are never rendered on a question image.
export const STUDIO_TYPES = ['vocab', 'grammar', 'blank', 'reading', 'listening'] as const;
export type StudioType = typeof STUDIO_TYPES[number];
export const STUDIO_THEMES = ['mint', 'exam', 'soft'] as const;
export type StudioTheme = typeof STUDIO_THEMES[number];
export const THEME_NAMES: Record<StudioTheme, string> = { mint: 'Mint Studio', exam: 'Exam Sheet', soft: 'Soft Panels' };
export const TYPE_NAMES: Record<StudioType, string> = { vocab: 'Vocabulary', grammar: 'Grammar', blank: 'Blank', reading: 'Reading', listening: 'Listening' };
export type StudioOutput = 'text' | 'template';
export interface StudioBranding {
  logo: string;
  logoText: string;
  footer: string;
  position: 'header' | 'footer' | 'watermark' | 'hidden';
  opacity: number;
}
export interface StudioSettings {
  version: 1;
  themes: Record<StudioType, StudioTheme>;
  outputs: Record<StudioType, StudioOutput>;
  branding: StudioBranding;
}
export interface StudioQuestion {
  type: StudioType;
  title: string;
  passage?: string;
  question_text: string;
  options: Array<{ id: number; text: string }>;
  correct_option?: number;
  correct_answer?: string;
  explanation_mm?: string;
  transcript_kr?: string;
  speaker_mode?: 'single' | 'double';
}

export function defaultStudioSettings(): StudioSettings {
  return {
    version: 1,
    themes: { vocab: 'mint', grammar: 'soft', blank: 'mint', reading: 'exam', listening: 'soft' },
    outputs: { vocab: 'template', grammar: 'template', blank: 'template', reading: 'template', listening: 'template' },
    branding: { logo: '', logoText: 'MT EPS TOPIK', footer: 'Korean practice · Myanmar learners', position: 'header', opacity: 1 },
  };
}

export function normalizeStudioSettings(value: any): StudioSettings {
  const defaults = defaultStudioSettings();
  for (const type of STUDIO_TYPES) {
    if (STUDIO_THEMES.includes(value?.themes?.[type])) defaults.themes[type] = value.themes[type];
    if (['text', 'template'].includes(value?.outputs?.[type])) defaults.outputs[type] = value.outputs[type];
  }
  const raw = value?.branding || {};
  const logo = String(raw.logo || '');
  // Raster data only: no remote fetches, external SVG, event handlers or URLs.
  if (logo && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo) || logo.length > 350_000)) {
    throw new Error('Choose a PNG, JPEG or WebP logo under 250 KB.');
  }
  for (const [key, max] of [['logoText', 80], ['footer', 100]] as const) {
    if (raw[key] != null && String(raw[key]).length > max) throw new Error(`${key} is too long (maximum ${max} characters).`);
  }
  defaults.branding = {
    logo,
    logoText: raw.logoText == null ? defaults.branding.logoText : String(raw.logoText).trim(),
    footer: raw.footer == null ? defaults.branding.footer : String(raw.footer).trim(),
    position: ['header', 'footer', 'watermark', 'hidden'].includes(raw.position) ? raw.position : 'header',
    opacity: Number.isFinite(Number(raw.opacity)) ? Math.max(0, Math.min(1, Number(raw.opacity))) : 1,
  };
  return defaults;
}

const palettes = {
  mint: { canvas: '#d9ece0', paper: '#ffffff', ink: '#173e34', muted: '#527568', accent: '#256b53', panel: '#f0f7f1', line: '#d5e5da', radius: 32 },
  exam: { canvas: '#eeede8', paper: '#fffefb', ink: '#242d35', muted: '#666e75', accent: '#2a3948', panel: '#f4f3ee', line: '#d9dad5', radius: 8 },
  soft: { canvas: '#e9e9f4', paper: '#ffffff', ink: '#343850', muted: '#73748b', accent: '#64678c', panel: '#f3f2fa', line: '#e2e1ee', radius: 38 },
};

export const CARD_WIDTH = 1200;
export const CARD_MAX_HEIGHT = 2400;
const CONTENT_WIDTH = 982;
const TOP = 282;
const BOTTOM = 150;
const PASSAGE_SIZE = 42;
const PASSAGE_LINE = 66;
const segmenter = new Intl.Segmenter('und', { granularity: 'grapheme' });
function lastIndexWhere(values: string[], predicate: (value: string) => boolean) {
  for (let i = values.length - 1; i >= 0; i--) if (predicate(values[i])) return i;
  return -1;
}

// Conservative advance widths. CJK syllables are em-wide. Combining marks
// stay attached; extra Myanmar margin accounts for shaped cluster advances.
// The visual QA pass checks the actual font-shaped PNG before it is queued.
export function textAdvance(text: string, size: number) {
  let units = 0;
  for (const ch of text) {
    if (/\p{Mark}|[\u200c\u200d]/u.test(ch)) continue;
    units += /[ilI.,:;'!| ]/.test(ch) ? 0.32 : /[MW@%]/.test(ch) ? 0.92 : /[\x00-\x7f]/.test(ch) ? 0.62 : /\p{Script=Myanmar}/u.test(ch) ? 0.93 : 1;
  }
  return units * size * 1.06;
}

export function wrapStudioText(text: string, width: number, size: number): string[] {
  const lines: string[] = [];
  const paragraphs = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) { lines.push(''); continue; }
    let remaining = Array.from(segmenter.segment(paragraph.trim()), (part) => part.segment);
    while (remaining.length) {
      let end = 0;
      let line = '';
      while (end < remaining.length && textAdvance(line + remaining[end], size) <= width) line += remaining[end++];
      if (!end) throw new Error('A text cluster is too wide for the card.');
      // Prefer a word boundary, while still allowing Korean/CJK wrapping.
      if (end < remaining.length) {
        const boundary = lastIndexWhere(remaining.slice(0, end), (ch) => /\s/u.test(ch));
        if (boundary > end * 0.5) end = boundary + 1;
      }
      lines.push(remaining.slice(0, end).join('').trimEnd());
      remaining = remaining.slice(end);
      while (remaining.length && /^\s+$/u.test(remaining[0])) remaining.shift();
    }
  }
  return lines;
}

function escapeXml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function textSvg(lines: string[], x: number, y: number, size: number, line: number, fill: string, weight = 500) {
  return lines.map((value, i) => {
    if (!value) return '';
    // Font fallback in the SVG renderer can split Myanmar clusters and give
    // marks the wrong advances. Select a font for each complete script run.
    const runs: Array<{ family: string; text: string }> = [];
    for (const part of segmenter.segment(value)) {
      const family = /\p{Script=Myanmar}/u.test(part.segment) ? 'Noto Sans Myanmar' : /\p{Script=Hangul}/u.test(part.segment) ? 'Noto Sans KR' : runs.at(-1)?.family || 'Noto Sans KR';
      if (runs.at(-1)?.family === family) runs[runs.length - 1].text += part.segment;
      else runs.push({ family, text: part.segment });
    }
    return `<text x="${x}" y="${y + i * line}" font-size="${size}" font-weight="${weight}" fill="${fill}">${runs.map((run) => `<tspan font-family="${run.family}">${escapeXml(run.text)}</tspan>`).join('')}</text>`;
  }).join('');
}

export interface StudioPage { svg: string; height: number; passageLines: string[]; questionPage: boolean; }

export function renderStudioPages(chapter: number, item: StudioQuestion, sequence: number, input?: StudioSettings): StudioPage[] {
  const settings = normalizeStudioSettings(input);
  if (!STUDIO_TYPES.includes(item.type)) throw new Error('Unsupported question type.');
  if (!item.question_text.trim() || item.options?.length !== 4 || item.options.some((o) => !o.text.trim())) throw new Error('A card requires a question and exactly four answer choices.');
  const p = palettes[settings.themes[item.type]];
  const brand = settings.branding;
  const brandLines = wrapStudioText(brand.logoText, brand.logo && brand.position === 'header' ? 760 : 880, 32);
  const footerLines = wrapStudioText(brand.footer, 810, 25);
  const titleLines = item.title ? wrapStudioText(item.title, CONTENT_WIDTH, 30) : [];
  const headerExtra = Math.max(0,brandLines.length - 2) * 44;
  const top = TOP + headerExtra + (titleLines.length ? titleLines.length * 43 + 20 : 0);
  const bottom = Math.max(BOTTOM,footerLines.length * 36 + 66);
  const question = wrapStudioText(item.question_text, CONTENT_WIDTH, 46);
  const choices = item.options.map((option) => wrapStudioText(option.text, CONTENT_WIDTH - 110, 40));
  const optionHeights = choices.map((lines) => Math.max(102, lines.length * 60 + 36));
  const questionHeight = question.length * 72 + 45 + optionHeights.reduce((a, b) => a + b + 20, 0) + (item.type === 'listening' ? 115 : 0);
  if (top + questionHeight + bottom > CARD_MAX_HEIGHT) throw new Error('Question and four options must fit together. Shorten these fields or use Text output.');
  const passage = item.type === 'listening' ? [] : item.passage ? wrapStudioText(item.passage, CONTENT_WIDTH - 46, PASSAGE_SIZE) : [];
  const passageHeight = passage.length ? passage.length * PASSAGE_LINE + 56 : 0;
  const pageSpecs: Array<{ lines: string[]; question: boolean }> = [];
  if (top + passageHeight + questionHeight + bottom <= CARD_MAX_HEIGHT) {
    pageSpecs.push({ lines: passage, question: true });
  } else {
    const maxLines = Math.floor((CARD_MAX_HEIGHT - top - bottom - 56) / PASSAGE_LINE);
    let remaining = [...passage];
    while (remaining.length) {
      let end = Math.min(maxLines, remaining.length);
      if (end < remaining.length) {
        const boundary = lastIndexWhere(remaining.slice(0, end), (line) => !line || /[.!?。။]["'”’)]?$/.test(line));
        if (boundary >= maxLines * 0.45) end = boundary + 1;
      }
      pageSpecs.push({ lines: remaining.slice(0, end), question: false });
      remaining = remaining.slice(end);
    }
    pageSpecs.push({ lines: [], question: true });
  }
  if (pageSpecs.length > 10) throw new Error('This question needs more than 10 album images. Use Text output or shorten the passage; no text was removed.');

  return pageSpecs.map((spec, pageIndex) => {
    const passageBlock = spec.lines.length ? spec.lines.length * PASSAGE_LINE + 56 : 0;
    const height = Math.max(1000, top + passageBlock + (spec.question ? questionHeight : 0) + bottom);
    const meta = `Chapter ${chapter} · ${TYPE_NAMES[item.type]} · Q${String(sequence).padStart(2, '0')}`;
    const logo = (x: number, y: number, size: number, opacity = brand.opacity) => brand.logo && brand.position !== 'hidden' ? `<image href="${brand.logo}" x="${x}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet" opacity="${opacity}"/>` : '';
    let body = '';
    let y = top;
    if (spec.lines.length) {
      body += `<rect x="86" y="${y - 22}" width="1028" height="${passageBlock - 12}" rx="${p.radius}" fill="${p.panel}"/>`;
      body += textSvg(spec.lines, 110, y + 32, PASSAGE_SIZE, PASSAGE_LINE, p.ink);
      y += passageBlock;
    }
    if (spec.question) {
      if (item.type === 'listening') {
        body += `<rect x="86" y="${y - 10}" width="1028" height="82" rx="${p.radius}" fill="${p.panel}"/>` + textSvg(['Listen to the attached audio'], 116, y + 42, 32, 42, p.accent);
        y += 115;
      }
      body += textSvg(question, 106, y + 46, 46, 72, p.ink, 700);
      y += question.length * 72 + 45;
      choices.forEach((lines, i) => {
        body += `<rect x="86" y="${y}" width="1028" height="${optionHeights[i]}" rx="${p.radius}" fill="${settings.themes[item.type] === 'exam' ? p.paper : p.panel}" stroke="${p.line}" stroke-width="2"/>`;
        body += `<rect x="108" y="${y + 22}" width="60" height="60" rx="${p.radius / 2}" fill="${p.accent}"/>`;
        body += textSvg([String(i + 1)], 127, y + 66, 32, 44, '#ffffff', 700);
        body += textSvg(lines, 195, y + 63, 40, 60, p.ink);
        y += optionHeights[i] + 20;
      });
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${height}" viewBox="0 0 ${CARD_WIDTH} ${height}">
      <rect width="1200" height="${height}" fill="${p.canvas}"/>
      <rect x="38" y="38" width="1124" height="${height - 76}" rx="${p.radius + 12}" fill="${p.paper}"/>
      ${brand.position === 'watermark' ? logo(360, Math.max(250, height / 2 - 240), 480, Math.min(0.15, brand.opacity)) : ''}
      ${brand.position === 'header' ? logo(90, 88, 82) : ''}
      ${textSvg(brandLines, brand.logo && brand.position === 'header' ? 194 : 92, 125, 32, 44, p.accent, 700)}
      ${textSvg([meta], 92, 218 + headerExtra, 30, 40, p.muted)}
      <line x1="86" x2="1114" y1="${248 + headerExtra}" y2="${248 + headerExtra}" stroke="${p.line}" stroke-width="2"/>
      ${textSvg(titleLines, 92, 292 + headerExtra, 30, 43, p.muted, 700)}
      ${body}
      ${brand.position === 'footer' ? logo(90, height - 121, 72) : ''}
      ${textSvg(footerLines, brand.logo && brand.position === 'footer' ? 182 : 92, height - bottom + 54, 25, 36, p.muted)}
      ${textSvg([`${pageIndex + 1} / ${pageSpecs.length}`], 1028, height - 79, 25, 36, p.muted)}
    </svg>`;
    return { svg, height, passageLines: spec.lines, questionPage: spec.question };
  });
}

export function studioTextParts(chapter: number, item: StudioQuestion, sequence: number, branding: StudioBranding): string[] {
  const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const segments = [branding.logoText, `Chapter ${chapter} · ${TYPE_NAMES[item.type]} · Q${sequence}`, item.type === 'listening' ? 'Listen to the attached audio.' : item.passage || '', item.question_text, ...item.options.map((o, i) => `${i + 1}. ${o.text}`)].filter(Boolean);
  const parts: string[] = [];
  let current = '';
  for (const segment of segments) {
    let rest = segment;
    while (rest) {
      const available = 3400 - current.length - (current ? 2 : 0);
      if (available < 200) { parts.push(escape(current)); current = ''; continue; }
      let end = Math.min(available, rest.length);
      if (end < rest.length) {
        const boundary = Math.max(rest.lastIndexOf('\n', end), rest.lastIndexOf(' ', end), rest.lastIndexOf('။', end), rest.lastIndexOf('.', end));
        if (boundary > end * 0.5) end = boundary + 1;
        if (/[\uD800-\uDBFF]/.test(rest[end - 1])) end--;
      }
      current += `${current ? '\n\n' : ''}${rest.slice(0,end)}`;
      rest = rest.slice(end);
      if (rest) { parts.push(escape(current)); current = ''; }
    }
  }
  if (current) parts.push(escape(current));
  const answer = `အဖြေမှန်: ${item.correct_option}. ${item.correct_answer}\n${item.explanation_mm || ''}`;
  if (answer.length > 3400) throw new Error('The answer explanation is too long for a text message.');
  const solution = `<tg-spoiler>${escape(answer)}</tg-spoiler>${branding.footer ? `\n\n${escape(branding.footer)}` : ''}`;
  const last = parts.at(-1) || '';
  if (last.length + solution.length + 2 <= 4000) parts[parts.length - 1] = `${last}\n\n${solution}`;
  else parts.push(solution);
  return parts;
}
