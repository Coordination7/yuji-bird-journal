// Download subsetted, locally hosted fonts so the site never depends on a CDN at runtime.
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const outDir = join(root, 'public', 'fonts');
await mkdir(outDir, { recursive: true });
// Remove stale generated font binaries before rebuilding the subset.
for (const old of await readdir(outDir)) {
  if (old.endsWith('.woff2')) await rm(join(outDir, old));
}

async function walk(dir, exts) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full, exts)));
    else if (exts.includes(extname(entry.name))) files.push(full);
  }
  return files;
}

// Collect every character that might be rendered, so the Chinese subset has no gaps.
const chars = new Set();
const samples = [
  ...(await walk(join(root, 'src'), ['.ts', '.tsx', '.css'])),
  ...(await walk(join(root, 'public'), ['.html'])),
  join(root, 'index.html'),
];
for (const file of samples) {
  let text = '';
  try {
    text = await readFile(file, 'utf8');
  } catch {
    continue;
  }
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x20 && cp !== 0x7f) chars.add(ch);
  }
}
for (const ch of '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz·—–…“”‘’《》〈〉「」『』、。，；：？！（）【】％℃°±×÷→←↑↓↗↘•') {
  chars.add(ch);
}
// Keep only writing-system characters for the Chinese fonts; Latin faces cover code-like symbols.
const cjkChars = Array.from(chars).filter((ch) => {
  const cp = ch.codePointAt(0);
  return (
    (cp >= 0x20 && cp <= 0x7e) ||
    (cp >= 0x3000 && cp <= 0x303f) ||
    (cp >= 0x3400 && cp <= 0x9fff) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xff00 && cp <= 0xffef) ||
    '·—–…“”‘’《》〈〉「」『』、。，；：？！（）【】％℃°±×÷→←↑↓↗↘•'.includes(ch)
  );
});
const cjkText = cjkChars.join('');
const latinText = Array.from(
  new Set(
    Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') +
      '—–·×°±→←↑↓•“”‘’…©®−≤≥',
  ),
).join('');
console.log('unique glyph candidates:', chars.size);

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const fontRules = [];

function parseBlocks(css) {
  return [...css.matchAll(/@font-face\s*\{([^}]+)\}/g)].map((m) => {
    const body = m[1];
    const get = (name) => body.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim();
    return {
      family: get('font-family')?.replace(/['"]/g, ''),
      style: get('font-style') || 'normal',
      weight: get('font-weight') || '400',
      url: body.match(/url\(([^)]+)\)/)?.[1],
    };
  });
}

function unicodeRangeFor(text) {
  const cps = [...new Set(Array.from(text).map((c) => c.codePointAt(0)))].sort((a, b) => a - b);
  const parts = [];
  let start = cps[0];
  let prev = cps[0];
  for (let i = 1; i <= cps.length; i++) {
    const cur = cps[i];
    if (cur === prev + 1) {
      prev = cur;
      continue;
    }
    parts.push(start === prev ? `U+${start.toString(16)}` : `U+${start.toString(16)}-${prev.toString(16)}`);
    start = cur;
    prev = cur;
  }
  return parts.join(',');
}

async function addFont({ family, query, prefix, text, chunkSize = 0 }) {
  const allChars = Array.from(text);
  const chunks = [];
  if (chunkSize > 0) {
    for (let i = 0; i < allChars.length; i += chunkSize) chunks.push(allChars.slice(i, i + chunkSize).join(''));
  } else {
    chunks.push(text);
  }
  for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
    const chunk = chunks[chunkIndex];
    const api = `https://fonts.googleapis.com/css2?family=${query}&display=swap&text=${encodeURIComponent(chunk)}`;
    const res = await fetch(api, { headers: { 'user-agent': UA } });
    if (!res.ok) throw new Error(`Font CSS ${res.status} for ${family} chunk ${chunkIndex}`);
    const css = await res.text();
    const blocks = parseBlocks(css).filter((b) => b.url);
    if (!blocks.length) throw new Error(`No font-face blocks for ${family}: ${css.slice(0, 200)}`);
    for (const b of blocks) {
      const cleanWeight = b.weight.replace(/\s+/g, '-');
      const suffix = chunks.length > 1 ? `-${chunkIndex + 1}` : '';
      const fname = `${prefix}-${b.style === 'italic' ? 'italic-' : ''}${cleanWeight}${suffix}.woff2`;
      const fontRes = await fetch(b.url, { headers: { 'user-agent': UA } });
      if (!fontRes.ok) throw new Error(`Font download ${fontRes.status} ${b.url}`);
      const buf = Buffer.from(await fontRes.arrayBuffer());
      await writeFile(join(outDir, fname), buf);
      console.log('font', fname, buf.length, 'bytes', 'weight', b.weight, b.style);
      fontRules.push({
        family,
        style: b.style,
        weight: b.weight,
        file: fname,
        unicodeRange: chunks.length > 1 ? unicodeRangeFor(chunk) : '',
      });
    }
  }
}

// Elegant display serif (Latin) — normal and italic, variable weight range.
await addFont({
  family: 'Cormorant Garamond',
  query: 'Cormorant+Garamond:ital,wght@0,400..700;1,400..700',
  prefix: 'cormorant-garamond',
  text: latinText,
});
// Clean sans-serif for English labels, numbers and captions.
await addFont({
  family: 'Manrope',
  query: 'Manrope:wght@400..800',
  prefix: 'manrope',
  text: latinText,
});
// Technical monospace, used sparingly for EXIF readouts.
await addFont({
  family: 'DM Mono',
  query: 'DM+Mono:wght@400;500',
  prefix: 'dm-mono',
  text: latinText,
});
// Chinese display serif (Noto Serif SC) and reading face (Noto Sans SC).
await addFont({
  family: 'Noto Serif SC',
  query: 'Noto+Serif+SC:wght@500;700;900',
  prefix: 'noto-serif-sc',
  text: cjkText,
  chunkSize: 170,
});
await addFont({
  family: 'Noto Sans SC',
  query: 'Noto+Sans+SC:wght@400;500;600',
  prefix: 'noto-sans-sc',
  text: cjkText,
  chunkSize: 170,
});

const cssOut = [
  '/* Generated by scripts/prepare-fonts.mjs. All fonts are hosted locally. */',
  ...fontRules.map(
    (r) =>
      `@font-face{font-family:'${r.family}';font-style:${r.style};font-weight:${r.weight};font-display:swap;src:url('./${r.file}') format('woff2');${r.unicodeRange ? `unicode-range:${r.unicodeRange};` : ''}}`,
  ),
  '',
].join('\n');
await writeFile(join(outDir, 'fonts.css'), cssOut);
console.log('wrote', relative(root, join(outDir, 'fonts.css')), fontRules.length, 'faces');
