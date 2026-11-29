import type { InspectedColor } from '../types/accessibility';

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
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
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }

  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function relativeLuminance(r: number, g: number, b: number): number {
  const linearize = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

export function getContrastRatio(
  rgb1: [number, number, number],
  rgb2: [number, number, number]
): number {
  const l1 = relativeLuminance(rgb1[0], rgb1[1], rgb1[2]);
  const l2 = relativeLuminance(rgb2[0], rgb2[1], rgb2[2]);
  const brightest = Math.max(l1, l2);
  const darkest = Math.min(l1, l2);
  return Math.round(((brightest + 0.05) / (darkest + 0.05)) * 10) / 10;
}

export function getGreekColorName(r: number, g: number, b: number): string {
  const [h, s, l] = rgbToHsl(r, g, b);

  if (l <= 9) return 'Μαύρο';
  if (l >= 94 && s <= 15) return 'Λευκό';
  if (s <= 11) {
    if (l < 30) return 'Σκούρο Γκρι / Ανθρακί';
    if (l < 65) return 'Μεσαίο Γκρι';
    return 'Ανοιχτό Γκρι';
  }

  const lightnessPrefix = l < 32 ? 'Σκούρο ' : l > 72 ? 'Ανοιχτό ' : s > 75 ? 'Έντονο ' : '';

  let hueName = 'Χρώμα';
  if (h < 14 || h >= 346) {
    hueName = l > 68 ? 'Ροζ' : 'Κόκκινο';
  } else if (h < 38) {
    hueName = l < 42 ? 'Καφέ' : 'Πορτοκαλί';
  } else if (h < 62) {
    hueName = l < 42 ? 'Λαδί' : 'Κίτρινο';
  } else if (h < 85) {
    hueName = 'Κιτρινοπράσινο';
  } else if (h < 155) {
    hueName = 'Πράσινο';
  } else if (h < 192) {
    hueName = 'Πετρόλ / Τυρκουάζ';
  } else if (h < 225) {
    hueName = 'Γαλάζιο';
  } else if (h < 258) {
    hueName = 'Μπλε';
  } else if (h < 292) {
    hueName = 'Μωβ';
  } else if (h < 346) {
    hueName = 'Φούξια / Ματζέντα';
  }

  return `${lightnessPrefix}${hueName}`;
}

// Okabe-Ito colorblind-safe palette suggestions
export function getSafeAlternativePalette(greekName: string): Array<{ hex: string; label: string }> {
  const lower = greekName.toLowerCase();
  if (lower.includes('κόκκινο') || lower.includes('πράσινο')) {
    return [
      { hex: '#0072B2', label: 'Ασφαλές Μπλε (Θετικό / Ενεργό)' },
      { hex: '#D55E00', label: 'Έντονο Πορτοκαλί (Προειδοποίηση / Κλειστό)' },
      { hex: '#CC79A7', label: 'Ροζ-Μωβ (Αναμονή / Δευτερεύον)' },
    ];
  }
  return [
    { hex: '#0072B2', label: 'Υψηλής διάκρισης Μπλε' },
    { hex: '#E69F00', label: 'Κεχριμπαρί Πορτοκαλί' },
    { hex: '#009E73', label: 'Σμαραγδί Πράσινο' },
  ];
}

export function buildInspectedColor(
  r: number,
  g: number,
  b: number,
  xPercent: number,
  yPercent: number
): InspectedColor {
  const hex = rgbToHex(r, g, b);
  const greekName = getGreekColorName(r, g, b);
  return {
    hex,
    r,
    g,
    b,
    greekName,
    contrastWithWhite: getContrastRatio([r, g, b], [255, 255, 255]),
    contrastWithBlack: getContrastRatio([r, g, b], [0, 0, 0]),
    xPercent: Math.round(xPercent),
    yPercent: Math.round(yPercent),
    safeAlternatives: getSafeAlternativePalette(greekName),
  };
}
