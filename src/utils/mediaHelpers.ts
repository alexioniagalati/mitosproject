export interface EncodedMedia {
  base64: string;
  mimeType: string;
  previewUrl: string;
  name: string;
}

const MAX_IMAGE_DIM = 1400;

/**
 * Reads an image or PDF file into base64. Images are safely scaled down
 * to keep payload sizes responsive while maintaining text/OCR sharpness.
 */
export async function fileToEncodedMedia(file: File): Promise<EncodedMedia> {
  if (file.type.startsWith('image/')) {
    const dataUrl = await readAsDataUrl(file);
    const compressed = await downscaleImageDataUrl(dataUrl, MAX_IMAGE_DIM);
    return {
      base64: compressed.split(',')[1] || '',
      mimeType: 'image/jpeg',
      previewUrl: compressed,
      name: file.name,
    };
  }

  const dataUrl = await readAsDataUrl(file);
  const base64 = dataUrl.split(',')[1] || '';
  return {
    base64,
    mimeType: file.type || 'application/octet-stream',
    previewUrl: dataUrl,
    name: file.name,
  };
}

/**
 * Loads a local demo image URL into EncodedMedia so Gemini Vision can analyze it directly.
 */
export async function urlToEncodedImage(url: string, name: string): Promise<EncodedMedia> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Δεν ήταν δυνατή η φόρτωση της εικόνας παραδείγματος.');
  }
  const blob = await res.blob();
  const dataUrl = await readAsDataUrl(blob);
  const compressed = await downscaleImageDataUrl(dataUrl, MAX_IMAGE_DIM);
  return {
    base64: compressed.split(',')[1] || '',
    mimeType: 'image/jpeg',
    previewUrl: compressed,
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

function downscaleImageDataUrl(dataUrl: string, maxDim: number): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width <= maxDim && height <= maxDim) {
        // Still re-encode cleanly to jpeg if huge or non-standard
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(dataUrl);
        ctx.drawImage(img, 0, 0, width, height);
        return resolve(canvas.toDataURL('image/jpeg', 0.86));
      }
      const scale = maxDim / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(dataUrl);
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const dataUrl = await readAsDataUrl(blob);
  return dataUrl.split(',')[1] || '';
}
