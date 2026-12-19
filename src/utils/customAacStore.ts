import type { VisualTheme } from '../types/accessibility';

export interface CustomAacSymbol {
  id: string;
  keyword: string;
  filename: string;
  sanitizedSvg: string;
  createdAt: string;
}

export interface CustomSvgImportResult {
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  skippedReasons: string[];
}

const DB_NAME = 'mitos_custom_aac_db';
const DB_VERSION = 1;
const STORE_NAME = 'symbols';

export const MAX_SVG_FILE_BYTES = 512 * 1024; // 512 KB per SVG
export const MAX_SVG_BATCH_COUNT = 100;
export const MAX_SVG_STORE_COUNT = 500;

// Cross-language hint aliases so English Mulberry filenames (e.g. "water.svg", "break_time_1.svg", "read_book_,_to.svg")
// match Greek words automatically without manual renaming!
const ENGLISH_TO_GREEK_HINTS: Record<string, string[]> = {
  water: ['νερο', 'πινω'],
  drink: ['νερο', 'πινω'],
  break: ['διαλειμμα', 'παυση'],
  rest: ['διαλειμμα', 'ξεκουραση'],
  relax: ['χαλαρωση', 'διαλειμμα'],
  read: ['διαβαζω', 'διαβασμα', 'βιβλιο', 'μελετη'],
  study: ['μελετη', 'διαβαζω', 'διαβασμα', 'μαθημα'],
  book: ['βιβλιο', 'διαβαζω', 'μελετη'],
  start: ['ξεκινω', 'αρχιζω', 'εναρξη'],
  begin: ['ξεκινω', 'αρχιζω', 'εναρξη'],
  step: ['βημα', 'βηματα', 'καθοδηγηση'],
  clock: ['χρονος', 'ρολοι', 'ωρα'],
  timer: ['χρονομετρο', 'χρονος'],
  calendar: ['προγραμμα', 'ημερολογιο', 'προθεσμια'],
  list: ['λιστα', 'εργασιες', 'ελεγχος'],
  worksheet: ['λιστα', 'εργασια', 'ασκηση'],
  write: ['γραφω', 'σημειωσεις', 'ασκηση'],
  notebook: ['τετραδιο', 'σημειωσεις'],
  desk: ['γραφειο', 'παγκος'],
  tidy: ['τακτοποιω', 'καθαριζω'],
  clean: ['καθαριζω', 'τακτοποιω'],
  email: ['email', 'μηνυμα', 'γραμματεια'],
  phone: ['τηλεφωνο', 'κινητο'],
  computer: ['υπολογιστης', 'οθονη'],
  laptop: ['υπολογιστης', 'λαπτοπ'],
  food: ['φαγητο', 'τρωω'],
  eat: ['φαγητο', 'τρωω'],
  shop: ['ψωνια', 'σουπερ μαρκετ'],
  coffee: ['καφες'],
  sleep: ['υπνος'],
  help: ['βοηθεια'],
  finish: ['τελος', 'ολοκληρωση'],
  correct: ['σωστο', 'ελεγχος', 'ολοκληρωση'],
  music: ['μουσικη', 'ηχος'],
  headphones: ['ακουστικα', 'ηχος', 'μουσικη'],
  quiet: ['ησυχια'],
  walk: ['περπατημα', 'βολτα'],
  home: ['σπιτι'],
  house: ['σπιτι'],
  school: ['σχολειο', 'μαθημα'],
  maths: ['μαθηματικα'],
  science: ['χημεια', 'φυσικη', 'εργαστηριο'],
  medicine: ['φαρμακο'],
  doctor: ['γιατρος'],
  shower: ['ντους', 'μπανιο'],
};

let memoryCache: CustomAacSymbol[] = [];
let hasHydrated = false;
let hydratePromise: Promise<CustomAacSymbol[]> | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeCustomAacSymbols(listener: () => void): () => void {
  listeners.add(listener);
  if (!hasHydrated) {
    void loadCustomAacSymbols();
  }
  return () => {
    listeners.delete(listener);
  };
}

export function getCustomAacSymbolsSnapshot(): CustomAacSymbol[] {
  return memoryCache;
}

export function normalizeAacKeyword(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_\-,]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function deriveKeywordFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.svg$/i, '');
  // Clean Mulberry-style verb suffixes like ",_to" and trailing numeric variants "_1"
  const cleaned = withoutExt
    .replace(/,_to$/i, '')
    .replace(/_to$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+\d+[a-z]?$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || withoutExt || 'σύμβολο';
}

/**
 * Strictly sanitizes user-uploaded SVG markup to remove active scripts,
 * event handlers, foreignObject, and unsafe javascript: URLs.
 */
export function sanitizeUserSvg(rawSvg: string): string | null {
  if (!rawSvg || rawSvg.length > MAX_SVG_FILE_BYTES) return null;
  if (!/<svg\b/i.test(rawSvg) || !/<\/svg>/i.test(rawSvg)) return null;

  const cleaned = rawSvg
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<(?:iframe|object|embed|applet|audio|video)\b[\s\S]*?<\/(?:iframe|object|embed|applet|audio|video)>/gi, '')
    .replace(/<(?:script|iframe|object|embed|foreignObject)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:xlink:)?href\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '');

  if (!/<svg\b/i.test(cleaned)) return null;

  // Ensure xmlns is present so standalone Blob URLs render properly in <img>
  return cleaned.replace(/<svg\b([^>]*)>/i, (_match, attrs: string) => {
    const hasXmlns = /\bxmlns\s*=/i.test(attrs);
    return `<svg${hasXmlns ? attrs : `${attrs} xmlns="http://www.w3.org/2000/svg"`}>`;
  });
}

/**
 * Applies theme-aware CSS styling inside a sanitized SVG string so custom symbols
 * harmonize with Light, Calm (Low-Stimulation), Dark, and High-Contrast modes.
 */
export function applyThemeToCustomSvg(sanitizedSvg: string, theme: VisualTheme): string {
  let styleBlock = '';
  if (theme === 'calm') {
    styleBlock =
      '<style>svg{filter:saturate(0.35) contrast(0.92);} [stroke="#000"],[stroke="#000000"],[stroke="black"]{stroke:#2e3d34!important;} [fill="#000"],[fill="#000000"],[fill="black"]{fill:#2e3d34!important;}</style>';
  } else if (theme === 'dark') {
    styleBlock =
      '<style>[stroke="#000"],[stroke="#000000"],[stroke="black"]{stroke:#f0eaf8!important;} [fill="#000"],[fill="#000000"],[fill="black"]{fill:#f0eaf8!important;} [fill="#fff"],[fill="#ffffff"],[fill="white"],[fill="#FFF"],[fill="#FFFFFF"]{fill:#241c30!important;}</style>';
  } else if (theme === 'high-contrast') {
    styleBlock =
      '<style>*{vector-effect:non-scaling-stroke;} [stroke]:not([stroke="none"]){stroke:#ffe600!important;} [fill]:not([fill="none"]){fill:#000000!important;stroke:#ffe600!important;} [fill="#000"],[fill="#000000"],[fill="black"]{fill:#ffe600!important;}</style>';
  } else {
    styleBlock =
      '<style>[stroke="#000"],[stroke="#000000"],[stroke="black"]{stroke:#2d1a3e!important;}</style>';
  }
  return sanitizedSvg.replace(/(<svg\b[^>]*>)/i, `$1${styleBlock}`);
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadCustomAacSymbols(): Promise<CustomAacSymbol[]> {
  if (hasHydrated) return memoryCache;
  if (hydratePromise) return hydratePromise;

  hydratePromise = (async () => {
    const db = await openDb();
    if (!db) {
      hasHydrated = true;
      return memoryCache;
    }
    try {
      const items = await new Promise<CustomAacSymbol[]>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as CustomAacSymbol[]) || []);
        req.onerror = () => resolve([]);
      });
      memoryCache = items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      hasHydrated = true;
      notifyListeners();
      return memoryCache;
    } finally {
      db.close();
      hydratePromise = null;
    }
  })();

  return hydratePromise;
}

async function persistSymbolsToDb(symbols: CustomAacSymbol[]): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const sym of symbols) {
        store.put(sym);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // keep in-memory cache working even if storage quota is restricted
  } finally {
    db.close();
  }
}

export async function importCustomSvgFiles(files: FileList | File[]): Promise<CustomSvgImportResult> {
  await loadCustomAacSymbols();

  const fileArray = Array.from(files);
  const limitedFiles = fileArray.slice(0, MAX_SVG_BATCH_COUNT);
  let skippedCount = Math.max(0, fileArray.length - limitedFiles.length);
  const skippedReasons: string[] = [];

  if (fileArray.length > MAX_SVG_BATCH_COUNT) {
    skippedReasons.push(`Επιτρέπονται έως ${MAX_SVG_BATCH_COUNT} αρχεία .svg ανά παρτίδα.`);
  }

  let addedCount = 0;
  let updatedCount = 0;
  const toPersist: CustomAacSymbol[] = [];
  const nextMap = new Map<string, CustomAacSymbol>();
  for (const existing of memoryCache) {
    nextMap.set(existing.id, existing);
  }

  for (const file of limitedFiles) {
    const isSvg =
      file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
    if (!isSvg) {
      skippedCount++;
      if (skippedReasons.length < 3) {
        skippedReasons.push(`Το «${file.name}» δεν είναι αρχείο .svg.`);
      }
      continue;
    }
    if (file.size === 0 || file.size > MAX_SVG_FILE_BYTES) {
      skippedCount++;
      if (skippedReasons.length < 3) {
        skippedReasons.push(`Το «${file.name}» υπερβαίνει το όριο των 512 KB ή είναι κενό.`);
      }
      continue;
    }

    try {
      const rawText = await file.text();
      const sanitizedSvg = sanitizeUserSvg(rawText);
      if (!sanitizedSvg) {
        skippedCount++;
        if (skippedReasons.length < 3) {
          skippedReasons.push(`Το «${file.name}» δεν περιέχει έγκυρο SVG.`);
        }
        continue;
      }

      const keyword = deriveKeywordFromFilename(file.name);
      const normKeyword = normalizeAacKeyword(keyword);

      // Update existing symbol if same filename or normalized keyword already exists
      const existingMatch = Array.from(nextMap.values()).find(
        (item) =>
          item.filename.toLowerCase() === file.name.toLowerCase() ||
          normalizeAacKeyword(item.keyword) === normKeyword
      );

      if (!existingMatch && nextMap.size >= MAX_SVG_STORE_COUNT) {
        skippedCount++;
        if (skippedReasons.length < 3) {
          skippedReasons.push(`Συμπληρώθηκε το όριο των ${MAX_SVG_STORE_COUNT} τοπικών συμβόλων.`);
        }
        continue;
      }

      const record: CustomAacSymbol = {
        id: existingMatch?.id || `svg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        keyword: existingMatch?.keyword || keyword,
        filename: file.name,
        sanitizedSvg,
        createdAt: new Date().toISOString(),
      };

      nextMap.set(record.id, record);
      toPersist.push(record);
      if (existingMatch) {
        updatedCount++;
      } else {
        addedCount++;
      }
    } catch {
      skippedCount++;
    }
  }

  if (toPersist.length > 0) {
    memoryCache = Array.from(nextMap.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    await persistSymbolsToDb(toPersist);
    notifyListeners();
  }

  return { addedCount, updatedCount, skippedCount, skippedReasons };
}

export async function updateCustomAacKeyword(id: string, newKeyword: string): Promise<void> {
  const clean = newKeyword.trim().slice(0, 60);
  if (!clean) return;
  const idx = memoryCache.findIndex((s) => s.id === id);
  if (idx === -1) return;

  const updated: CustomAacSymbol = { ...memoryCache[idx], keyword: clean };
  memoryCache = [...memoryCache.slice(0, idx), updated, ...memoryCache.slice(idx + 1)];
  await persistSymbolsToDb([updated]);
  notifyListeners();
}

export async function deleteCustomAacSymbol(id: string): Promise<void> {
  memoryCache = memoryCache.filter((s) => s.id !== id);
  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  }
  notifyListeners();
}

export async function clearAllCustomAacSymbols(): Promise<void> {
  memoryCache = [];
  hasHydrated = true;
  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  }
  notifyListeners();
}

/**
 * Finds the best matching custom user SVG symbol for Greek or English text.
 * Supports accent-insensitive Greek matching and English-to-Greek alias matching.
 */
export function findCustomAacSymbol(
  inputText: string,
  fallbackConceptSlug?: string
): CustomAacSymbol | null {
  if (memoryCache.length === 0) return null;
  const normInput = normalizeAacKeyword(inputText);
  if (!normInput) return null;
  const inputTokens = normInput.split(' ').filter((t) => t.length >= 2);

  // 1. Exact keyword match
  for (const sym of memoryCache) {
    const normKey = normalizeAacKeyword(sym.keyword);
    if (normKey && normKey === normInput) return sym;
  }

  // 2. Substring / token match (Greek or English)
  for (const sym of memoryCache) {
    const normKey = normalizeAacKeyword(sym.keyword);
    if (!normKey) continue;
    const keyTokens = normKey.split(' ').filter((t) => t.length >= 3);
    if (normInput.includes(normKey) || (normKey.length >= 3 && inputTokens.some((t) => t.startsWith(normKey.slice(0, 4))))) {
      return sym;
    }
    if (keyTokens.some((kt) => inputTokens.some((it) => it.includes(kt) || kt.includes(it)))) {
      return sym;
    }

    // 3. Cross-language Mulberry filename match (e.g., uploaded "water.svg" matches Greek "νερό")
    for (const kt of keyTokens) {
      const greekHints = ENGLISH_TO_GREEK_HINTS[kt];
      if (greekHints && greekHints.some((hint) => normInput.includes(hint))) {
        return sym;
      }
      if (fallbackConceptSlug && (kt === fallbackConceptSlug || normKey.includes(fallbackConceptSlug))) {
        return sym;
      }
    }
  }

  return null;
}
