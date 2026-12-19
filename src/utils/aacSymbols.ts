import type { VisualTheme } from '../types/accessibility';

export interface AacConceptMatch {
  /** Greek search keyword optimized for ARASAAC Greek dictionary */
  arasaacQuery: string;
  /** Verified Mulberry Symbols allowlisted slug */
  mulberrySlug: string;
  /** Short human-readable Greek caption */
  label: string;
}

interface ConceptRule {
  patterns: RegExp[];
  arasaacQuery: string;
  mulberrySlug: string;
  label: string;
}

const GREEK_CONCEPT_RULES: ConceptRule[] = [
  // Core user-mentioned keywords first: διαβάζω, ξεκινώ, διάλειμμα, νερό
  {
    patterns: [/\b(νερ[οό]|υδ[αά]τ|ενυδ[αά]τ|π[ιί]ν|ποτ[ηή]ρ)/i],
    arasaacQuery: 'νερό',
    mulberrySlug: 'water',
    label: 'νερό',
  },
  {
    patterns: [/\b(δι[αά]λειμμ|αν[αά]σ[αε]|ξεκο[υύ]ρασ|χαλαρ[ωώ]|πα[υύ]σ)/i],
    arasaacQuery: 'διάλειμμα',
    mulberrySlug: 'break',
    label: 'διάλειμμα',
  },
  {
    patterns: [/\b(διαβ[αά]ζ|δι[αά]βασμ|μελετ|βιβλ[ιί]|σημει[ωώ]σ|κ[αά]ρτ|κεφ[αά]λαι)/i],
    arasaacQuery: 'διαβάζω',
    mulberrySlug: 'read',
    label: 'διαβάζω',
  },
  {
    patterns: [/\b(ξεκιν|αρχ[ιί]ζ|[εέ]ναρξ|πρ[ωώ]το\s+β[ηή]μα)/i],
    arasaacQuery: 'ξεκινώ',
    mulberrySlug: 'start',
    label: 'ξεκινώ',
  },
  // Study, writing & academic tasks
  {
    patterns: [/\b(γρ[αά]φ|γραψ|τετρ[αά]δι|στυλ[οό]|μολ[υύ]β|[αά]σκησ|εργασ[ιί]α)/i],
    arasaacQuery: 'γράφω',
    mulberrySlug: 'write',
    label: 'γράφω',
  },
  {
    patterns: [/\b(μαθηματικ|εξ[ιί]σωσ|αριθμ|υπολογισμ)/i],
    arasaacQuery: 'μαθηματικά',
    mulberrySlug: 'maths',
    label: 'μαθηματικά',
  },
  {
    patterns: [/\b(εργαστ[ηή]ρι|χημε[ιί]|φυσικ|βιολογ|πε[ιί]ραμ)/i],
    arasaacQuery: 'εργαστήριο',
    mulberrySlug: 'lab',
    label: 'εργαστήριο',
  },
  {
    patterns: [/\b(εξετ[αά]σ|τεστ|διαγ[ωώ]νισμ|βαθμ|δ[ηή]λωσ.*μαθημ)/i],
    arasaacQuery: 'εξέταση',
    mulberrySlug: 'exam',
    label: 'εξέταση',
  },
  {
    patterns: [/\b(σχολ|πανεπιστ|μ[αά]θημ|τ[αά]ξ|σπουδ)/i],
    arasaacQuery: 'μελετώ',
    mulberrySlug: 'study',
    label: 'μελέτη',
  },
  // Digital, email & communication
  {
    patterns: [/\b(email|e-mail|μ[ηή]νυμ|αλληλογραφ|γραμματε[ιί]α|στ[εέ]ιλ)/i],
    arasaacQuery: 'ηλεκτρονικό ταχυδρομείο',
    mulberrySlug: 'email',
    label: 'email',
  },
  {
    patterns: [/\b(τηλ[εέ]φων|κλ[ηή]σ|κινητ|π[αά]ρε\s+τηλ)/i],
    arasaacQuery: 'τηλέφωνο',
    mulberrySlug: 'phone',
    label: 'τηλέφωνο',
  },
  {
    patterns: [/\b(υπολογιστ|λ[αά]πτοπ|laptop|οθ[οό]ν|πλατφ[οό]ρμ|e-?class)/i],
    arasaacQuery: 'υπολογιστής',
    mulberrySlug: 'laptop',
    label: 'υπολογιστής',
  },
  {
    patterns: [/\b(αρχε[ιί]|φ[αά]κελ|pdf|[εέ]γγραφ|χαρτ[ιί]|εκφ[ωώ]νησ)/i],
    arasaacQuery: 'έγγραφο',
    mulberrySlug: 'file',
    label: 'έγγραφο',
  },
  // Time, calendar, lists & steps
  {
    patterns: [/\b(προθεσμ|ημερολ[οό]γ|εβδομ[αά]δ|ημ[εέ]ρ|ραντεβο[υύ]|πρ[οό]γραμμ)/i],
    arasaacQuery: 'ημερολόγιο',
    mulberrySlug: 'calendar',
    label: 'πρόγραμμα',
  },
  {
    patterns: [/\b(χρον[οό]μετρ|χρ[οό]ν|ρολ[οό]ι|[ωώ]ρα|λεπτ[αά])/i],
    arasaacQuery: 'ρολόι',
    mulberrySlug: 'clock',
    label: 'χρόνος',
  },
  {
    patterns: [/\b(λ[ιί]στ|[εέ]λεγχ|τσεκ|ολοκλ[ηή]ρωσ|τ[εέ]λος|[εέ]τοιμ)/i],
    arasaacQuery: 'λίστα',
    mulberrySlug: 'list',
    label: 'λίστα',
  },
  {
    patterns: [/\b(β[ηή]μα|καθοδ[ηή]γ|σειρ[αά])/i],
    arasaacQuery: 'βήμα',
    mulberrySlug: 'steps',
    label: 'βήματα',
  },
  // Tidying, desk & household
  {
    patterns: [/\b(γραφε[ιί]|π[αά]γκ|τραπ[εέ]ζ)/i],
    arasaacQuery: 'γραφείο',
    mulberrySlug: 'desk',
    label: 'γραφείο',
  },
  {
    patterns: [/\b(πλ[εέ]ν.*π[ιί][αά]τ|π[ιί][αά]τ|νεροχ[υύ]τ|κο[υύ]πα)/i],
    arasaacQuery: 'πλένω πιάτα',
    mulberrySlug: 'dishes',
    label: 'πιάτα',
  },
  {
    patterns: [/\b(πλυντ[ηή]ρι|ρο[υύ]χ|μπουγ[αά]δ)/i],
    arasaacQuery: 'ρούχα',
    mulberrySlug: 'laundry',
    label: 'ρούχα',
  },
  {
    patterns: [/\b(σκουπ[ιί]δ|κ[αά]δ|π[εέ]τα)/i],
    arasaacQuery: 'σκουπίδια',
    mulberrySlug: 'trash',
    label: 'σκουπίδια',
  },
  {
    patterns: [/\b(τακτοπ|μαζ[εέ]ψ|καθαρ[ιί]|δωμ[αά]τι|σπ[ιί]τ)/i],
    arasaacQuery: 'τακτοποιώ',
    mulberrySlug: 'tidy',
    label: 'τακτοποιώ',
  },
  // Food, shopping & daily care
  {
    patterns: [/\b(σο[υύ]περ\s*μ[αά]ρκετ|ψ[ωώ]νι|αγορ|κατ[αά]στημ)/i],
    arasaacQuery: 'ψώνια',
    mulberrySlug: 'shop',
    label: 'ψώνια',
  },
  {
    patterns: [/\b(μαγειρ|κουζ[ιί]ν)/i],
    arasaacQuery: 'μαγειρεύω',
    mulberrySlug: 'cook',
    label: 'μαγειρεύω',
  },
  {
    patterns: [/\b(φαγητ|τρω|γευμ|πρωιν|μεσημεριαν|βραδιν)/i],
    arasaacQuery: 'φαγητό',
    mulberrySlug: 'food',
    label: 'φαγητό',
  },
  {
    patterns: [/\b(καφ[εέ]|τσ[αά]ι|ροφ[ηή]μ)/i],
    arasaacQuery: 'καφές',
    mulberrySlug: 'coffee',
    label: 'καφές',
  },
  {
    patterns: [/\b(ντους|μπ[αά]νι|πλ[υύ]ν.*χ[εέ]ρι)/i],
    arasaacQuery: 'ντους',
    mulberrySlug: 'shower',
    label: 'ντους',
  },
  {
    patterns: [/\b([υύ]πν|κοιμ|κρεβ[αά]τ)/i],
    arasaacQuery: 'ύπνος',
    mulberrySlug: 'sleep',
    label: 'ύπνος',
  },
  {
    patterns: [/\b(φ[αά]ρμακ|χ[αά]π|βιταμ[ιί]ν)/i],
    arasaacQuery: 'φάρμακο',
    mulberrySlug: 'medicine',
    label: 'φάρμακο',
  },
  {
    patterns: [/\b(γιατρ|νοσοκομ|εξ[εέ]ταση\s+υγε)/i],
    arasaacQuery: 'γιατρός',
    mulberrySlug: 'doctor',
    label: 'γιατρός',
  },
  {
    patterns: [/\b(περπατ|β[οό]λτ|γυμναστ|τρ[εέ]ξ)/i],
    arasaacQuery: 'περπατώ',
    mulberrySlug: 'walk',
    label: 'περπάτημα',
  },
  {
    patterns: [/\b(μουσικ|ακουστικ|[ηή]χ|ησυχ[ιί]|θ[οό]ρυβ)/i],
    arasaacQuery: 'μουσική',
    mulberrySlug: 'headphones',
    label: 'ήχος',
  },
  {
    patterns: [/\b(λογαριασμ|πληρω|τρ[αά]πεζ|χρ[ηή]ματ)/i],
    arasaacQuery: 'χρήματα',
    mulberrySlug: 'money',
    label: 'πληρωμή',
  },
  {
    patterns: [/\b(βο[ηή]θ|υποστ[ηή]ριξ)/i],
    arasaacQuery: 'βοήθεια',
    mulberrySlug: 'help',
    label: 'βοήθεια',
  },
  {
    patterns: [/\b(σκ[εέ]φτ|ιδ[εέ]α|εξ[ηή]γ|καταν[οό])/i],
    arasaacQuery: 'σκέφτομαι',
    mulberrySlug: 'think',
    label: 'σκέψη',
  },
  {
    patterns: [/\b([αά]νοιξ|π[οό]ρτ|κλειδ)/i],
    arasaacQuery: 'ανοίγω',
    mulberrySlug: 'open',
    label: 'άνοιγμα',
  },
];

const GREEK_STOPWORDS = new Set([
  'το', 'τα', 'τη', 'την', 'τις', 'του', 'της', 'των', 'τον', 'τους', 'ο', 'η', 'οι',
  'ένα', 'ενα', 'μια', 'μία', 'ένας', 'ενας', 'και', 'με', 'σε', 'στο', 'στη', 'στην',
  'στον', 'στα', 'στις', 'στους', 'από', 'απο', 'για', 'να', 'θα', 'που', 'πως', 'πώς',
  'δεν', 'μην', 'ότι', 'οτι', 'μου', 'σου', 'του', 'μας', 'σας', 'είναι', 'ειναι',
  'έχω', 'εχω', 'έχει', 'εχει', 'μόνο', 'μονο', 'πολύ', 'πολυ', 'λίγο', 'λιγο', 'τώρα', 'τωρα',
  'πιο', 'αυτό', 'αυτο', 'αυτή', 'αυτη', 'κάνε', 'κανε', 'κάνω', 'κανω', 'πρέπει', 'πρεπει',
]);

/**
 * Matches free-form Greek text (or an explicit Greek keyword) to the best
 * ARASAAC Greek dictionary query and verified Mulberry SVG slug.
 */
export function resolveGreekAacConcept(
  inputText: string,
  fallbackSlug = 'steps',
  fallbackQuery = 'βήμα'
): AacConceptMatch {
  const clean = (inputText || '').trim();
  if (!clean) {
    return { arasaacQuery: fallbackQuery, mulberrySlug: fallbackSlug, label: fallbackQuery };
  }

  for (const rule of GREEK_CONCEPT_RULES) {
    if (rule.patterns.some((re) => re.test(clean))) {
      return {
        arasaacQuery: rule.arasaacQuery,
        mulberrySlug: rule.mulberrySlug,
        label: rule.label,
      };
    }
  }

  // If the user typed a short direct Greek keyword (1-2 words, e.g. in live AAC search),
  // pass it directly to ARASAAC's Greek dictionary while keeping a clean Mulberry fallback!
  const words = clean
    .replace(/[^\p{L}\s-]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !GREEK_STOPWORDS.has(w.toLowerCase()));

  if (words.length > 0) {
    const firstMeaningful = words[0].toLowerCase();
    return {
      arasaacQuery: firstMeaningful,
      mulberrySlug: fallbackSlug,
      label: firstMeaningful,
    };
  }

  return { arasaacQuery: fallbackQuery, mulberrySlug: fallbackSlug, label: fallbackQuery };
}

export function getMulberrySymbolUrl(slug: string, theme: VisualTheme): string {
  return `/api/aac/mulberry/${encodeURIComponent(slug)}?theme=${encodeURIComponent(theme)}`;
}

// Client-side memory + localStorage cache for ARASAAC Greek keyword -> imageUrl
const ARASAAC_CACHE_KEY = 'mitos_aac_arasaac_v1';
const arasaacMemoryCache = new Map<string, { imageUrl: string | null; keyword: string }>();
const inFlightSearches = new Map<string, Promise<{ imageUrl: string | null; keyword: string }>>();

let loadedFromStorage = false;

function ensureCacheLoaded() {
  if (loadedFromStorage || typeof window === 'undefined') return;
  loadedFromStorage = true;
  try {
    const raw = window.localStorage.getItem(ARASAAC_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, { imageUrl: string | null; keyword: string }>;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.keyword === 'string') {
        arasaacMemoryCache.set(k, v);
      }
    }
  } catch {
    // ignore corrupted cache
  }
}

function persistCache() {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(arasaacMemoryCache.entries()).slice(-120);
    window.localStorage.setItem(ARASAAC_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore quota errors
  }
}

export function clearAacSymbolCache() {
  arasaacMemoryCache.clear();
  try {
    window.localStorage.removeItem(ARASAAC_CACHE_KEY);
  } catch {
    // ignore
  }
}

export async function fetchArasaacSymbol(
  greekKeyword: string,
  localOnlyMode = false
): Promise<{ imageUrl: string | null; keyword: string }> {
  const key = greekKeyword.trim().toLowerCase();
  if (!key || localOnlyMode) {
    return { imageUrl: null, keyword: greekKeyword };
  }

  ensureCacheLoaded();
  const cached = arasaacMemoryCache.get(key);
  if (cached) return cached;

  const existing = inFlightSearches.get(key);
  if (existing) return existing;

  const req = (async () => {
    try {
      const res = await fetch(`/api/aac/arasaac/search?q=${encodeURIComponent(key)}`);
      if (!res.ok) {
        return { imageUrl: null, keyword: greekKeyword };
      }
      const data = (await res.json()) as {
        id: number | null;
        keyword?: string;
        imageUrl: string | null;
      };
      const result = {
        imageUrl: data.imageUrl || null,
        keyword: data.keyword || greekKeyword,
      };
      arasaacMemoryCache.set(key, result);
      persistCache();
      return result;
    } catch {
      return { imageUrl: null, keyword: greekKeyword };
    } finally {
      inFlightSearches.delete(key);
    }
  })();

  inFlightSearches.set(key, req);
  return req;
}

export const QUICK_AAC_PREVIEW_WORDS: Array<{ word: string; slug: string }> = [
  { word: 'διαβάζω', slug: 'read' },
  { word: 'ξεκινώ', slug: 'start' },
  { word: 'διάλειμμα', slug: 'break' },
  { word: 'νερό', slug: 'water' },
  { word: 'τακτοποιώ', slug: 'tidy' },
  { word: 'χρόνος', slug: 'clock' },
];
