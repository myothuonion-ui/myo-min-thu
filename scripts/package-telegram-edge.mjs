// Management API deployments accept text files. Encode the same pinned font
// and WASM bytes with gzip so the bundle fits its 5 MB limit. CLI deployments
// continue to use config.toml's static_files without this packaging step.
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const root = path.resolve(import.meta.dirname, '../supabase/functions');
const assets = ['resvg_bg.wasm', 'NotoSansKR.ttf', 'NotoSansMyanmar.ttf', 'hb.wasm']
  .map((name) => gzipSync(fs.readFileSync(path.join(root, '_shared/fonts', name))).toString('base64'));
const packed = `const assets = ${JSON.stringify(assets)};
export async function loadCardAssets() {
  const bytes = await Promise.all(assets.map(async (base64) => {
    const gzip = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    return new Uint8Array(await new Response(new Blob([gzip]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  }));
  return { wasm: bytes[0], fonts: bytes.slice(1,3), harfbuzz: bytes[3] };
}
`;
const files = ['_shared/ai-providers.ts', '_shared/telegram-automation.ts', '_shared/telegram-card.ts', '_shared/studio-layout.ts', '_shared/telegram-connection.ts', '_shared/studio-text-shaping.ts', '_shared/gemini-models.ts',
  'telegram-automation/index.ts', 'telegram-scheduler/index.ts'].map((name) => ({ name, content: fs.readFileSync(path.join(root, name), 'utf8') }));
files.push({ name: '_shared/telegram-card-assets.ts', content: packed });
process.stdout.write(JSON.stringify(files));

