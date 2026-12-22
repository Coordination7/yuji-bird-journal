import type { BirdSpecies } from '../data/species';
import { formatDateDot, formatFileSize, formatTime } from './format';
import type { SightingRecord } from './types';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('照片加载失败，无法生成分享卡片'));
    img.src = src;
  });
}

async function waitForFonts(): Promise<void> {
  if (!document.fonts) return;
  try {
    await Promise.allSettled([
      document.fonts.load('500 34px Manrope'),
      document.fonts.load('italic 500 38px "Cormorant Garamond"'),
      document.fonts.load('500 22px "DM Mono"'),
    ]);
    await document.fonts.ready;
  } catch {
    // System fonts (Songti / PingFang / SimSun) still draw fine without the webfonts.
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  focusX: number,
  focusY: number,
  radius: number,
): void {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = x - (dw - w) * focusX;
  const dy = y - (dh - h) * focusY;
  ctx.save();
  roundRect(ctx, x, y, w, h, radius);
  ctx.clip();
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (!text) return text;
  if (ctx.measureText(text).width <= maxWidth) return text;
  let output = text;
  while (output.length > 1 && ctx.measureText(`${output}…`).width > maxWidth) {
    output = output.slice(0, -1);
  }
  return `${output}…`;
}

function projectCrop(cropPosition?: string): [number, number] {
  if (!cropPosition) return [0.5, 0.5];
  const m = cropPosition.match(/(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%/);
  if (!m) return [0.5, 0.5];
  return [Number(m[1]) / 100, Number(m[2]) / 100];
}

function taxonLabel(species: BirdSpecies): string {
  if (species.order && species.order !== '—') return species.order;
  if (species.family && species.family !== '—') return species.family;
  return '—';
}

/**
 * Warm editorial share card (the approved "field journal" art direction):
 * cream paper, ink, pine, terracotta — with the plain 2026-12 copy deck:
 * no poem, no English slogan, taxon tag uses `species.order`, and the only
 * sign-off is the quiet 羽迹 · 私人观鸟图鉴.
 */
export async function buildShareCard(
  record: SightingRecord,
  species: BirdSpecies,
  photoUrl: string,
): Promise<Blob> {
  const [img] = await Promise.all([loadImage(photoUrl), waitForFonts()]);
  const W = 1200;
  const H = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建分享卡片画布');

  const paper = '#f4efe5';
  const ink = '#172a24';
  const pine = '#183a31';
  const accent = '#d86543';
  const cream = '#f5efdf';
  const muted = '#6e756a';
  const sans = '"Manrope", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
  const serif = '"Songti SC", "STSong", "SimSun", "Noto Serif CJK SC", "Microsoft YaHei", serif';

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);

  // Quiet print-inspired frame.
  ctx.strokeStyle = 'rgba(23, 42, 36, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, W - 56, H - 56);

  // Brand top-left: serif wordmark + terracotta dot + plain Chinese sublabel.
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = ink;
  ctx.font = `900 42px ${serif}`;
  ctx.fillText('羽迹', 68, 96);
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(174, 82, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = muted;
  ctx.font = `600 17px ${sans}`;
  ctx.letterSpacing = '2.5px';
  ctx.fillText('观鸟图鉴', 198, 92);
  ctx.letterSpacing = '0px';

  ctx.textAlign = 'right';
  ctx.fillStyle = ink;
  ctx.font = '500 22px "DM Mono", Consolas, monospace';
  ctx.fillText(`No. ${record.catalogNo}  /  ${formatDateDot(record.date)}`, W - 68, 92);
  ctx.textAlign = 'left';

  // Photo.
  const [fx, fy] = projectCrop(record.cropPosition);
  drawCover(ctx, img, 60, 136, 1080, 752, fx, fy, 20);

  // Terracotta taxon tab over the photo — order first, family fallback, never group.
  ctx.fillStyle = accent;
  roundRect(ctx, 60, 136, 128, 38, 0);
  ctx.fill();
  ctx.fillStyle = cream;
  ctx.font = '600 17px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
  ctx.fillText(fitText(ctx, taxonLabel(species), 86), 82, 162);

  // Species heading.
  ctx.fillStyle = ink;
  ctx.font = `900 68px ${serif}`;
  const cn = fitText(ctx, species.name, 590);
  ctx.fillText(cn, 68, 978);
  const cnWidth = ctx.measureText(cn).width;

  ctx.fillStyle = muted;
  ctx.font = 'italic 500 33px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(fitText(ctx, species.englishName || '', 430), Math.max(68, 68 + cnWidth + 22), 972);
  ctx.font = '500 21px "Cormorant Garamond", Georgia, serif';
  ctx.fillStyle = '#516159';
  ctx.fillText(fitText(ctx, species.latinName || '', 480), Math.max(68, 68 + cnWidth + 23), 1004);

  // Shooting date and time — photography metadata is the caption.
  ctx.fillStyle = ink;
  ctx.font = `700 32px ${serif}`;
  ctx.fillText(`${formatDateDot(record.date)}  ${formatTime(record.date)}`, 68, 1062);

  // Location.
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(78, 1114, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3d5148';
  ctx.font = '500 24px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
  const loc = `${
    record.location.province === record.location.city
      ? record.location.city
      : `${record.location.province} · ${record.location.city}`
  }  /  ${record.location.site}`;
  ctx.fillText(fitText(ctx, loc, 1020), 98, 1122);

  // Deep-pine exposure strip — the one strong colour block in the warm design.
  roundRect(ctx, 60, 1160, 1080, 152, 22);
  ctx.fillStyle = pine;
  ctx.fill();
  const exif = record.exif;
  const cells: Array<[string, string]> = [
    ['快门', exif.shutter ?? '—'],
    ['光圈', exif.aperture ?? '—'],
    ['ISO', exif.iso != null && String(exif.iso).trim() !== '' ? String(exif.iso) : '—'],
    ['焦距', exif.focalLength ?? '—'],
  ];
  const colW = 1080 / 4;
  cells.forEach(([label, value], i) => {
    const cx = 60 + colW * i + 36;
    if (i > 0) {
      ctx.strokeStyle = 'rgba(245, 239, 223, 0.16)';
      ctx.beginPath();
      ctx.moveTo(60 + colW * i, 1194);
      ctx.lineTo(60 + colW * i, 1278);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(245, 239, 223, 0.56)';
    ctx.font = '600 14px Manrope, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(label, cx, 1213);
    ctx.fillStyle = cream;
    ctx.font = '500 40px Manrope, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(fitText(ctx, value, colW - 56), cx, 1275);
  });

  // Gear line.
  ctx.fillStyle = muted;
  ctx.font = '500 20px Manrope, "PingFang SC", "Microsoft YaHei", sans-serif';
  const gearLine = [
    exif.camera,
    exif.lens,
    exif.pixelWidth && exif.pixelHeight ? `${exif.pixelWidth} × ${exif.pixelHeight}` : '',
    exif.fileSize ? formatFileSize(exif.fileSize) : '',
  ]
    .filter(Boolean)
    .join('   ·   ');
  ctx.fillText(fitText(ctx, gearLine, 1055), 68, 1365);

  // Footer: hairline + plain brand sign-off (the old poem / English slogan are gone).
  ctx.strokeStyle = 'rgba(23, 42, 36, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(68, 1402);
  ctx.lineTo(W - 68, 1402);
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.font = `700 24px ${serif}`;
  ctx.fillText('羽迹', 68, 1444);
  const brandWidth = ctx.measureText('羽迹').width;
  ctx.fillStyle = accent;
  ctx.font = `700 24px ${sans}`;
  ctx.fillText('·', 68 + brandWidth + 12, 1444);
  ctx.fillStyle = muted;
  ctx.font = `500 17px ${sans}`;
  ctx.letterSpacing = '1.5px';
  ctx.fillText('私人观鸟图鉴', 68 + brandWidth + 34, 1442);
  ctx.letterSpacing = '0px';

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('分享卡片导出失败'));
    }, 'image/png');
  });
}

export function shareCardFilename(record: SightingRecord, species: BirdSpecies): string {
  return `羽迹-${record.catalogNo}-${species.name}-${formatDateDot(record.date)}.png`;
}

/** Trigger a browser download for an existing PNG blob (only on an explicit user action). */
export function triggerShareCardDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Kept for callers that want the old one-step download; the detail preview uses buildShareCard. */
export async function downloadShareCard(
  record: SightingRecord,
  species: BirdSpecies,
  photoUrl: string,
): Promise<void> {
  const blob = await buildShareCard(record, species, photoUrl);
  triggerShareCardDownload(blob, shareCardFilename(record, species));
}
