// Shape complete Myanmar runs before SVG rasterization. Environment imports
// stay in the renderer, so local visual QA uses this exact same shaper.
export function createStudioTextShaper(hb: any, bytes: Uint8Array[]) {
  const faces = bytes.map((fontBytes) => {
    const blob = hb.createBlob(fontBytes.buffer.slice(fontBytes.byteOffset, fontBytes.byteOffset + fontBytes.byteLength));
    const face = hb.createFace(blob, 0);
    const font = hb.createFont(face);
    font.setScale(face.upem, face.upem);
    return { blob, face, font, upem: face.upem };
  });
  const unescape = (text: string) => text.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
  const get = (attributes: string, key: string) => new RegExp(`(?:^|\\s)${key}="([^"]*)"`).exec(attributes)?.[1] || '';
  return (svg: string) => svg.replace(/<text\s+([^>]*)>([\s\S]*?)<\/text>/g, (original, attrs: string, body: string) => {
    if (!/\p{Script=Myanmar}/u.test(unescape(body.replace(/<[^>]+>/g,'')))) return original;
    const x = Number(get(attrs,'x'));
    const y = Number(get(attrs,'y'));
    const size = Number(get(attrs,'font-size'));
    const fill = get(attrs,'fill');
    if (!Number.isFinite(x + y + size) || size <= 0 || !/^#[0-9a-f]{3,8}$/i.test(fill)) throw new Error('Invalid text shaping attributes.');
    const explicit = [...body.matchAll(/<tspan\s+font-family="([^"]+)">([\s\S]*?)<\/tspan>/g)];
    const runs = explicit.length ? explicit.map((match) => ({ family: match[1], text: unescape(match[2]) })) : [{ family: 'Noto Sans Myanmar', text: unescape(body) }];
    let cursor = x;
    const paths: string[] = [];
    for (const run of runs) {
      const { font, upem } = faces[run.family.includes('Myanmar') ? 1 : 0];
      const buffer = hb.createBuffer();
      try {
        buffer.addText(run.text);
        buffer.guessSegmentProperties();
        hb.shape(font,buffer);
        for (const glyph of buffer.json()) {
          const scale = size / upem;
          const path = font.glyphToPath(glyph.g);
          if (path) paths.push(`<path d="${path}" fill="${fill}" transform="translate(${cursor + glyph.dx * scale} ${y - glyph.dy * scale}) scale(${scale} ${-scale})"/>`);
          cursor += glyph.ax * scale;
        }
      } finally { buffer.destroy(); }
    }
    return `<g data-shaped-script="myanmar">${paths.join('')}</g>`;
  });
}
