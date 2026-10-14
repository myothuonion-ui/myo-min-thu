export async function loadCardAssets() {
  const [wasm, ...fonts] = await Promise.all(['resvg_bg.wasm', 'NotoSansKR.ttf', 'NotoSansMyanmar.ttf']
    .map((name) => Deno.readFile(new URL(`./fonts/${name}`, import.meta.url))));
  const harfbuzz = await Deno.readFile(new URL('./fonts/hb.wasm', import.meta.url));
  return { wasm, fonts, harfbuzz };
}

