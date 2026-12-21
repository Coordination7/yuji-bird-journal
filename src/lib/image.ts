export interface ProcessedImage {
  full: Blob;
  thumb: Blob;
  width: number;
  height: number;
  thumbWidth: number;
  thumbHeight: number;
  originalWidth: number;
  originalHeight: number;
}

type Drawable = ImageBitmap | HTMLImageElement;

function loadWithImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('无法解码这张图片，请尝试转换为 JPG、PNG 或 WebP 格式'));
    };
    img.src = url;
  });
}

async function decodeImage(file: File): Promise<Drawable> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      try {
        return await createImageBitmap(file);
      } catch {
        // fall through to the <img> decoder
      }
    }
  }
  return loadWithImageElement(file);
}

function drawScaled(source: Drawable, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器无法创建图像画布');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    let settled = false;
    canvas.toBlob(
      (blob) => {
        if (settled) return;
        settled = true;
        if (blob) resolve(blob);
        else reject(new Error('图片压缩失败，请换一张照片再试'));
      },
      'image/webp',
      quality,
    );
  });
}

/**
 * Decode an uploaded photo, honour its orientation, and build two web-friendly
 * renditions: a 2200px display image and a 720px thumbnail. Both stay local.
 */
export async function processImageFile(file: File): Promise<ProcessedImage> {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|avif|heic|heif)$/i.test(file.name)) {
    throw new Error('请选择一张图片文件（JPG、PNG、WebP 等）');
  }
  let source: Drawable;
  try {
    source = await decodeImage(file);
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : '无法解码这张图片');
  }
  const originalWidth = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const originalHeight = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (!originalWidth || !originalHeight) {
    throw new Error('无法读取图片尺寸');
  }

  const fullMax = 2200;
  const thumbMax = 720;
  const fullScale = Math.min(1, fullMax / Math.max(originalWidth, originalHeight));
  const thumbScale = Math.min(1, thumbMax / Math.max(originalWidth, originalHeight));
  const fw = Math.max(1, Math.round(originalWidth * fullScale));
  const fh = Math.max(1, Math.round(originalHeight * fullScale));
  const tw = Math.max(1, Math.round(originalWidth * thumbScale));
  const th = Math.max(1, Math.round(originalHeight * thumbScale));

  try {
    const fullBlob = await canvasToBlob(drawScaled(source, fw, fh), 0.86);
    const thumbBlob = await canvasToBlob(drawScaled(source, tw, th), 0.82);
    return {
      full: fullBlob,
      thumb: thumbBlob,
      width: fw,
      height: fh,
      thumbWidth: tw,
      thumbHeight: th,
      originalWidth,
      originalHeight,
    };
  } finally {
    if ('close' in source && typeof source.close === 'function') source.close();
  }
}

export function bytesToLabel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
