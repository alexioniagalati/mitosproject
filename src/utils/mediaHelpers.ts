export interface EncodedMedia {
  base64: string;
  mimeType: string;
  previewUrl: string;
  name: string;
}

export type ImageCompressionPreset = 'document' | 'scene';

const MAX_PHOTO_DIMENSION = 1280;
const PHOTO_JPEG_QUALITY = 0.8;

const PRESET_CONFIG: Record<ImageCompressionPreset, { maxDim: number; quality: number }> = {
  // Resize every outgoing photo to max 1280px and compress to JPEG quality 0.8 via canvas
  document: { maxDim: MAX_PHOTO_DIMENSION, quality: PHOTO_JPEG_QUALITY },
  scene: { maxDim: MAX_PHOTO_DIMENSION, quality: PHOTO_JPEG_QUALITY },
};

const SUPPORTED_AI_RASTER_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/heic',
  'image/heif',
]);

function isSvgFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  return mime === 'image/svg+xml' || name.endsWith('.svg');
}

function sanitizeSvgMarkupForRaster(rawSvg: string): string {
  return rawSvg
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<(?:iframe|object|embed)\b[\s\S]*?<\/(?:iframe|object|embed)>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:xlink:)?href\s*=\s*["']\s*javascript:[^"']*["']/gi, '');
}

function parseSvgIntrinsicDimensions(svgText: string, maxDim: number): { width: number; height: number } {
  const openTagMatch = svgText.match(/<svg\b[^>]*>/i);
  const openTag = openTagMatch?.[0] || '';

  let rawW = 0;
  let rawH = 0;

  const viewBoxMatch = openTag.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  if (viewBoxMatch) {
    const nums = viewBoxMatch[1]
      .trim()
      .split(/[\s,]+/)
      .map((n) => Number.parseFloat(n));
    if (nums.length === 4 && Number.isFinite(nums[2]) && Number.isFinite(nums[3]) && nums[2] > 0 && nums[3] > 0) {
      rawW = nums[2];
      rawH = nums[3];
    }
  }

  if (!rawW || !rawH) {
    const wMatch = openTag.match(/\bwidth\s*=\s*["']([0-9.]+)(?:px)?["']/i);
    const hMatch = openTag.match(/\bheight\s*=\s*["']([0-9.]+)(?:px)?["']/i);
    if (wMatch && hMatch) {
      const pw = Number.parseFloat(wMatch[1]);
      const ph = Number.parseFloat(hMatch[1]);
      if (Number.isFinite(pw) && Number.isFinite(ph) && pw > 0 && ph > 0) {
        rawW = pw;
        rawH = ph;
      }
    }
  }

  if (!rawW || !rawH) {
    rawW = maxDim;
    rawH = maxDim;
  }

  const scale = Math.min(maxDim / Math.max(rawW, rawH), 2);
  const width = Math.max(64, Math.min(maxDim, Math.round(rawW * scale)));
  const height = Math.max(64, Math.min(maxDim, Math.round(rawH * scale)));
  return { width, height };
}

function ensureExplicitSvgDimensions(svgText: string, width: number, height: number): string {
  return svgText.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    let nextAttrs = attrs;
    if (!/\bxmlns\s*=/i.test(nextAttrs)) {
      nextAttrs += ' xmlns="http://www.w3.org/2000/svg"';
    }
    // Replace or inject explicit pixel width/height so browser Image() never collapses to 0x0
    nextAttrs = nextAttrs.replace(/\b(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
    return `<svg${nextAttrs} width="${width}" height="${height}">`;
  });
}

async function rasterizeSvgFileToPng(file: File, maxDim: number): Promise<EncodedMedia> {
  const rawText = await file.text();
  if (!rawText || !/<svg\b/i.test(rawText)) {
    throw new Error('Το αρχείο SVG δεν είναι έγκυρο ή είναι κενό.');
  }

  const sanitized = sanitizeSvgMarkupForRaster(rawText);
  const { width, height } = parseSvgIntrinsicDimensions(sanitized, maxDim);
  const normalizedSvg = ensureExplicitSvgDimensions(sanitized, width, height);

  const svgBlob = new Blob([normalizedSvg], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    const pngDataUrl = await new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Αδυναμία μετατροπής του αρχείου SVG σε εικόνα PNG.'));
          return;
        }
        // White backing prevents transparent black-line SVGs from becoming black squares
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const out = canvas.toDataURL('image/png');
        if (!out.startsWith('data:image/png;base64,') || out.length < 40) {
          reject(new Error('Αδυναμία ανάγνωσης της εικόνας SVG.'));
          return;
        }
        resolve(out);
      };
      img.onerror = () => reject(new Error('Δεν ήταν δυνατή η μετατροπή του αρχείου SVG σε PNG.'));
      img.src = blobUrl;
    });

    const base64 = pngDataUrl.split(',')[1] || '';
    if (!base64) {
      throw new Error('Το αρχείο SVG παρήγαγε κενή εικόνα.');
    }

    return {
      base64,
      mimeType: 'image/png',
      previewUrl: pngDataUrl,
      name: file.name,
    };
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

/**
 * Reads an image, SVG, or PDF file into Gemini-compatible base64.
 * SVGs are safely rasterized onto a white background PNG (since Gemini API rejects image/svg+xml).
 * Raster images are scaled down to keep payload sizes & Vision token usage low.
 */
export async function fileToEncodedMedia(
  file: File,
  preset: ImageCompressionPreset = 'document'
): Promise<EncodedMedia> {
  if (!file || file.size === 0) {
    throw new Error('Το επιλεγμένο αρχείο είναι κενό.');
  }

  const { maxDim, quality } = PRESET_CONFIG[preset];

  if (isSvgFile(file)) {
    return rasterizeSvgFileToPng(file, maxDim);
  }

  if (file.type.startsWith('image/')) {
    const dataUrl = await readAsDataUrl(file);
    const compressed = await downscaleImageDataUrl(dataUrl, maxDim, quality);
    const detectedMime = compressed.match(/^data:([^;]+);base64,/)?.[1] || file.type;
    const base64 = compressed.split(',')[1] || '';

    if (!base64 || !SUPPORTED_AI_RASTER_MIMES.has(detectedMime.toLowerCase())) {
      throw new Error(
        'Η μορφή εικόνας δεν υποστηρίζεται. Δοκίμασε PNG, JPG, WEBP ή έγκυρο SVG.'
      );
    }

    return {
      base64,
      mimeType: detectedMime.toLowerCase(),
      previewUrl: compressed,
      name: file.name,
    };
  }

  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    const dataUrl = await readAsDataUrl(file);
    const base64 = dataUrl.split(',')[1] || '';
    if (!base64) {
      throw new Error('Δεν ήταν δυνατή η ανάγνωση του αρχείου PDF.');
    }
    return {
      base64,
      mimeType: 'application/pdf',
      previewUrl: dataUrl,
      name: file.name,
    };
  }

  throw new Error(
    'Μη υποστηριζόμενος τύπος αρχείου. Επιτρέπονται εικόνες (PNG, JPG, WEBP, SVG) ή έγγραφα PDF.'
  );
}

/**
 * Loads a local demo image URL into EncodedMedia so Gemini Vision can analyze it directly.
 */
export async function urlToEncodedImage(
  url: string,
  name: string,
  preset: ImageCompressionPreset = 'document'
): Promise<EncodedMedia> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Δεν ήταν δυνατή η φόρτωση της εικόνας παραδείγματος.');
  }
  const blob = await res.blob();
  const dataUrl = await readAsDataUrl(blob);
  const { maxDim, quality } = PRESET_CONFIG[preset];
  const compressed = await downscaleImageDataUrl(dataUrl, maxDim, quality);
  return {
    base64: compressed.split(',')[1] || '',
    mimeType: 'image/jpeg',
    previewUrl: compressed,
    name,
  };
}

/**
 * Captures a frame from a live <video> element (camera or screen share) at optimized
 * dimensions and JPEG quality to minimize Gemini Vision token usage.
 */
export function captureVideoFrameToMedia(
  video: HTMLVideoElement,
  name: string,
  preset: ImageCompressionPreset = 'scene'
): EncodedMedia | null {
  if (!video.videoWidth || !video.videoHeight) return null;
  const { maxDim, quality } = PRESET_CONFIG[preset];
  const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.max(1, Math.round(video.videoWidth * scale));
  const height = Math.max(1, Math.round(video.videoHeight * scale));

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = width;
  tempCanvas.height = height;
  const ctx = tempCanvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, width, height);
  const dataUrl = tempCanvas.toDataURL('image/jpeg', quality);
  return {
    base64: dataUrl.split(',')[1] || '',
    mimeType: 'image/jpeg',
    previewUrl: dataUrl,
    name,
  };
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Αποτυχία ανάγνωσης αρχείου.'));
    reader.readAsDataURL(blob);
  });
}

function downscaleImageDataUrl(dataUrl: string, maxDim: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;
      if (!width || !height) {
        reject(new Error('Η εικόνα δεν έχει έγκυρες διαστάσεις.'));
        return;
      }
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(dataUrl);
      // Paint white background so transparent PNGs never turn dark in JPEG
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('Αδυναμία φόρτωσης της εικόνας.'));
    img.src = dataUrl;
  });
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const dataUrl = await readAsDataUrl(blob);
  return dataUrl.split(',')[1] || '';
}
