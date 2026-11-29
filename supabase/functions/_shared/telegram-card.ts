import { loadCardAssets } from './telegram-card-assets.ts';
import { renderStudioPages, type StudioQuestion, type StudioSettings } from './studio-layout.ts';
import { createStudioTextShaper } from './studio-text-shaping.ts';

// Server-side version of the built-in four-choice Question card: green canvas,
// white rounded sheet, dark EPS badge, and four numbered answer tiles.
// The renderer uses the same question fields as CardQuestion, never an AI-drawn
// approximation of Korean/Myanmar letters.
export interface CardQuestion {
  type: string;
  title: string;
  passage?: string;
  question_text: string;
  options: Array<{ id: number; text: string }>;
}

const WIDTH = 1200;
const MIN_HEIGHT = 1500;

function escapeXml(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function measure(text: string) {
  return [...text].reduce((sum, ch) => sum + (/\p{Script=Latin}|[\d .,!?-]/u.test(ch) ? 0.56 : 1), 0);
}

function wrap(text: string, maxUnits: number, maxLines: number): string[] {
  const input = text.replace(/\s+/g, ' ').trim();
  const units = Array.from(new Intl.Segmenter('und', { granularity: 'grapheme' }).segment(input), (part) => part.segment);
  const lines: string[] = [];
  let line = '';
  for (const unit of units) {
    if (measure(line + unit) > maxUnits && line) {
      lines.push(line.trim());
      line = unit.trimStart();
    } else line += unit;
  }
  if (line.trim()) lines.push(line.trim());
  if (!lines.length || lines.length > maxLines) throw new Error('The question does not fit the built-in card. Shorten it or choose Telegram quiz.');
  return lines;
}

function textLines(lines: string[], x: number, y: number, size: number, lineHeight: number, color: string, weight = 600) {
  return lines.map((line, index) => `<text x="${x}" y="${y + index * lineHeight}" fill="${color}" font-size="${size}" font-weight="${weight}" font-family="Noto Sans KR, Noto Sans Myanmar, sans-serif">${escapeXml(line)}</text>`).join('');
}

export function renderQuestionCardSvg(chapter: number, item: CardQuestion, sequence: number) {
  if (!Array.isArray(item.options) || item.options.length !== 4 || item.options.some((option) => !option.text)) {
    throw new Error('A template card requires exactly four answer choices.');
  }
  const passage = item.passage ? wrap(item.passage, 53, 6) : [];
  const question = wrap(item.question_text, 30, passage.length ? 3 : 5);
  const choices = item.options.map((option) => wrap(option.text, 34, 2));
  const title = escapeXml(`Chapter ${chapter} · ${item.type.toUpperCase()} · Q${String(sequence).padStart(2, '0')}`);
  const passageY = 285;
  const questionY = passage.length ? passageY + passage.length * 58 + 40 : 350;
  const optionY = Math.max(625, questionY + question.length * 76 + 60);
  const optionGap = 180;
  const height = Math.max(MIN_HEIGHT, optionY + optionGap * 3 + 240);
  if (height > 2200) throw new Error('The passage or question overflows the four-choice card.');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}">
    <rect width="1200" height="${height}" fill="#cceac1"/>
    <rect x="43" y="40" width="1114" height="${height - 85}" rx="54" fill="#cbd5e1"/>
    <rect x="43" y="40" width="1114" height="${height - 105}" rx="54" fill="#fff"/>
    <rect x="76" y="75" width="650" height="92" rx="22" fill="#0f172a"/>
    ${textLines(['EPS Topik Myanmar'], 108, 135, 40, 48, '#fff', 700)}
    ${textLines([title], 93, 230, 30, 40, '#475569', 700)}
    ${passage.length ? `<rect x="78" y="255" width="1040" height="${passage.length * 58 + 34}" rx="22" fill="#f1f5f9"/>${textLines(passage, 105, passageY + 12, 37, 58, '#334155')}` : ''}
    ${textLines(question, 92, questionY, 48, 76, '#0f172a', 700)}
    ${choices.map((lines, index) => {
      const y = optionY + optionGap * index;
      return `<rect x="77" y="${y + 8}" width="1044" height="142" rx="30" fill="#cbd5e1"/>
        <rect x="77" y="${y}" width="1044" height="142" rx="30" fill="#fff" stroke="#e2e8f0" stroke-width="4"/>
        <rect x="99" y="${y + 26}" width="86" height="86" rx="20" fill="#1e293b"/>
        ${textLines([String(index + 1)], 127, y + 86, 42, 50, '#fff', 700)}
        ${textLines(lines, 218, y + (lines.length === 1 ? 88 : 66), 39, 54, '#1e293b', 700)}`;
    }).join('')}
    <rect x="77" y="${height - 122}" width="490" height="62" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="3"/>
    <circle cx="114" cy="${height - 91}" r="18" fill="#2563eb"/>
    ${textLines(['f'], 108, height - 82, 24, 28, '#fff', 700)}
    ${textLines(['EPS မေးခွန်းဟောင်းများ'], 146, height - 82, 25, 28, '#1e293b', 700)}
    <rect x="595" y="${height - 122}" width="526" height="62" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="3"/>
    <circle cx="632" cy="${height - 91}" r="18" fill="#0ea5e9"/>
    ${textLines(['@epstopikmyanmarubtexam'], 662, height - 82, 25, 28, '#1e293b', 700)}
  </svg>`;
}

let renderPromise: Promise<(svg: string) => Uint8Array> | null = null;

async function getRenderer() {
  if (!renderPromise) renderPromise = (async () => {
    const { initWasm, Resvg } = await import('npm:@resvg/resvg-wasm@2.6.2');
    const { wasm, fonts, harfbuzz } = await loadCardAssets();
    const { default: hbModule } = await import('npm:harfbuzzjs@0.4.13/hb.js');
    const { default: hbjs } = await import('npm:harfbuzzjs@0.4.13/hbjs.js');
    const shapeText = createStudioTextShaper(hbjs(await hbModule({ wasmBinary: harfbuzz })), fonts);
    await initWasm(wasm);
    return (svg: string) => {
      const renderer = new Resvg(shapeText(svg), { font: { fontBuffers: fonts, defaultFontFamily: 'Noto Sans KR' }, fitTo: { mode: 'width', value: WIDTH } });
      try {
        const image = renderer.render();
        try { return image.asPng(); } finally { image.free(); }
      } finally { renderer.free(); }
    };
  })().catch((error) => { renderPromise = null; throw error; });
  return renderPromise;
}

export async function renderQuestionCardPng(chapter: number, item: CardQuestion, sequence: number) {
  const svg = renderQuestionCardSvg(chapter, item, sequence);
  const png = (await getRenderer())(svg);
  if (png.length < 1024 || png.length > 9_000_000) throw new Error('Template PNG has an invalid size.');
  return png;
}

export async function renderStudioCardPngs(chapter: number, item: StudioQuestion, sequence: number, settings: StudioSettings) {
  const pages = renderStudioPages(chapter, item, sequence, settings);
  const render = await getRenderer();
  return pages.map((page) => {
    const png = render(page.svg);
    if (png.length < 1024 || png.length > 9_000_000) throw new Error('Studio PNG has an invalid size.');
    return png;
  });
}

