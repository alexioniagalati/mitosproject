import type {
  BuddyAccessoryCategory,
  BuddyColorPart,
  BuddyCustomization,
  BuddyPresetColor,
} from '../types/accessibility';

export interface BuddyAccessoryItem {
  id: string;
  category: BuddyAccessoryCategory;
  /** Short card label matching the mockup cards */
  shortLabel: string;
  /** Full descriptive label (Greek + accessible aria label) */
  greekLabel: string;
  /** Default representative HEX colour (used as initial dot in Your colours.) */
  defaultColor: string;
  /** Centered trimmed thumbnail for picker cards */
  thumbSrc: string;
  /** Shared-coordinate 420x420 transparent overlay aligned to base Buddy */
  overlaySrc: string;
}

export interface BuddyPresetOption {
  id: Exclude<BuddyPresetColor, 'custom'>;
  label: string;
  greekLabel: string;
  swatch: string;
  baseSrc: string;
}

export const BUDDY_PRESET_COLORS: BuddyPresetOption[] = [
  {
    id: 'lilac',
    label: 'Lilac',
    greekLabel: 'Λιλά',
    swatch: '#C5B8DF',
    baseSrc: '/assets/buddy-accessories/bases/lilac.png',
  },
  {
    id: 'sky',
    label: 'Sky',
    greekLabel: 'Γαλάζιο',
    swatch: '#A8C7DF',
    baseSrc: '/assets/buddy-accessories/bases/sky.png',
  },
  {
    id: 'sage',
    label: 'Sage',
    greekLabel: 'Φασκόμηλο',
    swatch: '#A9CFAF',
    baseSrc: '/assets/buddy-accessories/bases/sage.png',
  },
];

export const BUDDY_ACCESSORY_CATEGORIES: Array<{
  id: BuddyAccessoryCategory;
  label: string;
  greekLabel: string;
}> = [
  { id: 'headwear', label: 'Headwear', greekLabel: 'Καπέλα' },
  { id: 'eyewear', label: 'Eyewear', greekLabel: 'Γυαλιά' },
  { id: 'masks', label: 'Masks', greekLabel: 'Μάσκες' },
  { id: 'extras', label: 'Extras', greekLabel: 'Αξεσουάρ' },
];

function makeAccessory(
  id: string,
  category: BuddyAccessoryCategory,
  shortLabel: string,
  greekLabel: string,
  defaultColor: string
): BuddyAccessoryItem {
  return {
    id,
    category,
    shortLabel,
    greekLabel,
    defaultColor,
    thumbSrc: `/assets/buddy-accessories/thumbs/${id}.png`,
    overlaySrc: `/assets/buddy-accessories/overlays/${id}.png`,
  };
}

/**
 * Complete 30-accessory Buddy wardrobe extracted from the designer sheet.
 * Top items per category match the exact order shown in the UI mockups.
 */
export const BUDDY_ACCESSORIES: BuddyAccessoryItem[] = [
  // HEADWEAR (16 items — first 5 match Headwear mockup exactly)
  makeAccessory('lilac-beanie', 'headwear', 'Beanie', 'Σκουφάκι', '#C2B1DF'),
  makeAccessory('cowboy-hat', 'headwear', 'Cowboy', 'Καουμπόικο', '#C09362'),
  makeAccessory('mint-bucket-hat', 'headwear', 'Bucket hat', 'Καπέλο bucket', '#9FD4BC'),
  makeAccessory('sage-hijab', 'headwear', 'Sage hijab', 'Χιτζάμπ φασκόμηλο', '#A4C0A5'),
  makeAccessory('lilac-beret', 'headwear', 'Beret', 'Μπερές', '#B9A4DE'),
  makeAccessory('pompom-beanie', 'headwear', 'Pompom', 'Σκούφος με φούντα', '#9FC8E6'),
  makeAccessory('peach-cap', 'headwear', 'Cap', 'Τζόκεϊ ροδακινί', '#E8B19B'),
  makeAccessory('little-crown', 'headwear', 'Crown', 'Κορώνα', '#E4C36B'),
  makeAccessory('starlight-wizard', 'headwear', 'Wizard', 'Καπέλο μάγου', '#B89EE0'),
  makeAccessory('ribbon-sunhat', 'headwear', 'Sunhat', 'Ψάθινο καπέλο', '#E8D9B5'),
  makeAccessory('rose-hijab', 'headwear', 'Rose hijab', 'Ροζ χιτζάμπ', '#D9A4B6'),
  makeAccessory('sky-turban', 'headwear', 'Turban', 'Τουρμπάνι', '#9BC4E3'),
  makeAccessory('confetti-party-hat', 'headwear', 'Party hat', 'Καπέλο πάρτι', '#E9B99A'),
  makeAccessory('santa-hat', 'headwear', 'Santa hat', 'Αγιοβασιλιάτικο', '#DF7B78'),
  makeAccessory('bunny-ears', 'headwear', 'Bunny ears', 'Αυτάκια λαγού', '#EBDCC8'),
  makeAccessory('little-sprout', 'headwear', 'Sprout', 'Φυλλαράκι', '#9CC8A4'),

  // EYEWEAR (6 items — matches Eyewear mockup order)
  makeAccessory('lilac-round-glasses', 'eyewear', 'Round', 'Στρογγυλά γυαλιά', '#A58ABF'),
  makeAccessory('peach-frame-glasses', 'eyewear', 'Peach frames', 'Ροδακινί σκελετός', '#E2A68D'),
  makeAccessory('midnight-sunglasses', 'eyewear', 'Sunglasses', 'Γυαλιά ηλίου', '#4A5A70'),
  makeAccessory('rose-heart-glasses', 'eyewear', 'Heart', 'Γυαλιά καρδούλες', '#C484A0'),
  makeAccessory('golden-star-glasses', 'eyewear', 'Star', 'Γυαλιά αστέρια', '#DFB859'),
  makeAccessory('sky-aviator-goggles', 'eyewear', 'Goggles', 'Γυαλιά πιλότου', '#8DBCE0'),

  // MASKS (6 items — matches Masks mockup order)
  makeAccessory('dinosaur-mask', 'masks', 'Dinosaur', 'Μάσκα δεινόσαυρος', '#9ECBB6'),
  makeAccessory('spiderman-mask', 'masks', 'Spider-Man', 'Μάσκα ήρωα', '#C8444B'),
  makeAccessory('butterfly-mask', 'masks', 'Butterfly', 'Μάσκα πεταλούδα', '#B79AD8'),
  makeAccessory('fox-mask', 'masks', 'Fox', 'Μάσκα αλεπού', '#E4AE8F'),
  makeAccessory('frog-mask', 'masks', 'Frog', 'Μάσκα βάτραχος', '#9AC9B2'),
  makeAccessory('cloud-sleep-mask', 'masks', 'Sleep mask', 'Μάσκα ύπνου', '#E5D5B9'),

  // EXTRAS (2 items — matches Extras mockup order; pairs with headwear)
  makeAccessory('peach-bow', 'extras', 'Bow', 'Φιόγκος', '#E6B09A'),
  makeAccessory('daisy-clip', 'extras', 'Daisy', 'Μαργαρίτα', '#EBD38B'),
];

export const ACCESSORY_BY_ID: Record<string, BuddyAccessoryItem> = Object.fromEntries(
  BUDDY_ACCESSORIES.map((item) => [item.id, item])
);

export function getAccessoriesForCategory(category: BuddyAccessoryCategory): BuddyAccessoryItem[] {
  return BUDDY_ACCESSORIES.filter((item) => item.category === category);
}

export function getEquippedAccessoryId(
  custom: BuddyCustomization,
  category: BuddyAccessoryCategory
): string | null {
  switch (category) {
    case 'headwear':
      return custom.headwear;
    case 'eyewear':
      return custom.eyewear;
    case 'masks':
      return custom.mask;
    case 'extras':
      return custom.extra;
  }
}

export function countEquippedAccessories(custom: BuddyCustomization): number {
  let count = 0;
  if (custom.headwear) count += 1;
  if (custom.eyewear) count += 1;
  if (custom.mask) count += 1;
  if (custom.extra) count += 1;
  return count;
}

export function getBasePresetColorHex(custom: BuddyCustomization): string {
  if (custom.colorPreset === 'custom') {
    return normalizeHex(custom.customColors.buddy) || '#C5B8DF';
  }
  const found = BUDDY_PRESET_COLORS.find((p) => p.id === custom.colorPreset);
  return found?.swatch || '#C5B8DF';
}

export function getPartCurrentHex(custom: BuddyCustomization, part: BuddyColorPart): string {
  if (part === 'buddy') {
    return getBasePresetColorHex(custom);
  }
  const override = custom.customColors[part];
  if (override && normalizeHex(override)) {
    return normalizeHex(override)!;
  }
  const accId = getEquippedAccessoryId(custom, part);
  if (accId && ACCESSORY_BY_ID[accId]) {
    return ACCESSORY_BY_ID[accId].defaultColor;
  }
  return '#A58ABF';
}

// ---------------------------------------------------------------------------
// Color Math Utilities (HEX <-> RGB <-> HSV <-> HSL)
// ---------------------------------------------------------------------------

export function normalizeHex(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [r, g, b] = cleaned.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return null;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHex(hex) || '#C5B8DF';
  const n = parseInt(norm.slice(1), 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/** h: 0..360, s: 0..1, v: 0..1 */
export function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

export function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  const hh = ((h % 360) + 360) % 360;
  if (hh < 60) [rp, gp, bp] = [c, x, 0];
  else if (hh < 120) [rp, gp, bp] = [x, c, 0];
  else if (hh < 180) [rp, gp, bp] = [0, c, x];
  else if (hh < 240) [rp, gp, bp] = [0, x, c];
  else if (hh < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

export function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHsv(r, g, b);
}

export function hsvToHex(h: number, s: number, v: number): string {
  const { r, g, b } = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return { h, s, l };
}

export function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const hh = (((h % 360) + 360) % 360) / 360;
  if (s === 0) {
    const g = Math.round(l * 255);
    return { r: g, g, b: g };
  }
  const hue2rgb = (p: number, q: number, tInput: number) => {
    let t = tInput;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hue2rgb(p, q, hh + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hh) * 255),
    b: Math.round(hue2rgb(p, q, hh - 1 / 3) * 255),
  };
}

// ---------------------------------------------------------------------------
// Canvas Recoloring Engine (with in-memory cache)
// ---------------------------------------------------------------------------

const recolorCache = new Map<string, string>();
const imageLoadCache = new Map<string, Promise<HTMLImageElement>>();

function loadImageElement(src: string): Promise<HTMLImageElement> {
  const existing = imageLoadCache.get(src);
  if (existing) return existing;
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
  imageLoadCache.set(src, promise);
  return promise;
}

function setCachedResult(key: string, dataUrl: string) {
  if (recolorCache.size > 90) {
    const firstKey = recolorCache.keys().next().value;
    if (firstKey) recolorCache.delete(firstKey);
  }
  recolorCache.set(key, dataUrl);
}

/**
 * Checks whether pixel (x, y) on the aligned 420x420 Buddy base lies inside the
 * dark facial visor screen (eyes, rosy cheeks, smile) so those stay 100% crisp.
 * In 640x640 space the visor is x: 168..500, y: 228..482.
 * Scaled to 420x420 (* 0.65625): x: 110..328, y: 150..316.
 */
function isInsideVisorInterior(x: number, y: number, w: number, h: number): boolean {
  const nx = x / w;
  const ny = y / h;
  // Rounded-rect visor interior (with subtle 4px inset so the bright outline ring gently harmonizes)
  const left = 0.273;
  const right = 0.772;
  const top = 0.367;
  const bottom = 0.742;
  if (nx < left || nx > right || ny < top || ny > bottom) return false;

  // Rounded corner test (corner radius ~0.095)
  const rx = 0.095;
  const ry = 0.095;
  const dx = Math.max(left + rx - nx, 0, nx - (right - rx));
  const dy = Math.max(top + ry - ny, 0, ny - (bottom - ry));
  return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1.02;
}

/**
 * Recolors the aligned lilac Buddy base to any target HEX shade while preserving
 * soft 3D highlights, ear shadows, ground shadow harmony, and crisp dark face/eyes/cheeks.
 */
export async function renderRecoloredBuddy(targetHex: string): Promise<string> {
  const norm = normalizeHex(targetHex) || '#C5B8DF';
  const cacheKey = `buddy:${norm}`;
  const cached = recolorCache.get(cacheKey);
  if (cached) return cached;

  const img = await loadImageElement('/assets/buddy-accessories/bases/lilac.png');
  const w = img.naturalWidth || 420;
  const h = img.naturalHeight || 420;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '/assets/buddy-accessories/bases/lilac.png';

  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const targetRgb = hexToRgb(norm);
  const targetHsl = rgbToHsl(targetRgb.r, targetRgb.g, targetRgb.b);

  // Reference lilac body mid-lightness in lilac.png is ~0.76
  const refBodyL = 0.76;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 8) continue;

    const pxIdx = i >> 2;
    const x = pxIdx % w;
    const y = Math.floor(pxIdx / w);

    // Keep facial visor, white eyes, rosy cheeks, and smile intact
    if (isInsideVisorInterior(x, y, w, h)) continue;

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const srcHsl = rgbToHsl(r, g, b);

    // Ground shadow oval near the bottom (y > 85% of height)
    if (y > h * 0.85) {
      const shadowL = Math.max(0.16, Math.min(0.32, targetHsl.l * 0.34));
      const shadowS = Math.min(0.35, targetHsl.s * 0.5);
      const out = hslToRgb(targetHsl.h, shadowS, shadowL);
      data[i] = out.r;
      data[i + 1] = out.g;
      data[i + 2] = out.b;
      continue;
    }

    // Preserve gradient shading delta relative to base lilac body
    const deltaL = srcHsl.l - refBodyL;
    const nextL = Math.max(0.08, Math.min(0.97, targetHsl.l + deltaL * 0.92));

    // Preserve subtle darker saturation on ear rims, slightly lighter on highlights
    const satScale = srcHsl.l < 0.62 ? 1.04 : srcHsl.l > 0.86 ? 0.82 : 1.0;
    const nextS = Math.max(0, Math.min(1, targetHsl.s * satScale));

    const out = hslToRgb(targetHsl.h, nextS, nextL);
    data[i] = out.r;
    data[i + 1] = out.g;
    data[i + 2] = out.b;
  }

  ctx.putImageData(imageData, 0, 0);
  const url = canvas.toDataURL('image/png');
  setCachedResult(cacheKey, url);
  return url;
}

/**
 * Recolors a transparent accessory overlay PNG to any target HEX shade while preserving
 * knit textures, specular highlights, and soft shadows.
 */
export async function renderRecoloredAccessory(
  overlaySrc: string,
  targetHex: string
): Promise<string> {
  const norm = normalizeHex(targetHex);
  if (!norm) return overlaySrc;

  const cacheKey = `acc:${overlaySrc}:${norm}`;
  const cached = recolorCache.get(cacheKey);
  if (cached) return cached;

  const img = await loadImageElement(overlaySrc);
  const w = img.naturalWidth || 420;
  const h = img.naturalHeight || 420;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return overlaySrc;

  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // First pass: measure average lightness of visible pixels so shading delta stays faithful
  let sumL = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 40) continue;
    const { l } = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    sumL += l;
    count += 1;
  }
  const avgL = count > 0 ? sumL / count : 0.7;

  const targetRgb = hexToRgb(norm);
  const targetHsl = rgbToHsl(targetRgb.r, targetRgb.g, targetRgb.b);

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 8) continue;

    const srcHsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);

    // Preserve very bright white specular/eye details (e.g. Spider-Man eyes, gloss shine)
    if (srcHsl.l > 0.94 && srcHsl.s < 0.14) {
      continue;
    }

    const deltaL = srcHsl.l - avgL;
    const nextL = Math.max(0.08, Math.min(0.96, targetHsl.l + deltaL * 0.92));
    const nextS = Math.max(
      0,
      Math.min(1, targetHsl.s * (srcHsl.s < 0.08 ? 0.55 : 0.96))
    );

    const out = hslToRgb(targetHsl.h, nextS, nextL);
    data[i] = out.r;
    data[i + 1] = out.g;
    data[i + 2] = out.b;
  }

  ctx.putImageData(imageData, 0, 0);
  const url = canvas.toDataURL('image/png');
  setCachedResult(cacheKey, url);
  return url;
}
