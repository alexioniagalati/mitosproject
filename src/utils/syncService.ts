import type { AccessibilityProfile } from '../types/accessibility';
import { MITOS_MODES } from './mitosModes';

const ACCOUNTS_STORAGE_KEY = 'mitos_accounts_v2';
const PAIR_REGISTRY_STORAGE_KEY = 'mitos_pair_codes_v2';
const SYNC_QUEUE_STORAGE_KEY = 'mitos_sync_queue_v2';

export interface StoredLocalAccount {
  username: string;
  email?: string;
  displayName?: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  profileSnapshot?: AccessibilityProfile;
}

export interface PairedProfilePayload {
  pairCode: string;
  caregiverUsername: string;
  updatedAt: string;
  profile: AccessibilityProfile;
}

export interface SyncAdapter {
  readonly providerName: 'local' | 'firebase' | 'supabase';
  pushProfile(accountKey: string, profile: AccessibilityProfile): Promise<{ ok: boolean; syncedAt: string }>;
  pullProfile(accountKey: string): Promise<AccessibilityProfile | null>;
  publishPairCode(pairCode: string, payload: PairedProfilePayload): Promise<void>;
  fetchPairCode(pairCode: string): Promise<PairedProfilePayload | null>;
}

/** Cryptographic salted SHA-256 hash using Web Crypto API (never plaintext passwords/PINs). */
export async function hashSecretWithSalt(secret: string, salt: string): Promise<string> {
  const input = new TextEncoder().encode(`${salt}::${secret}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', input);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback for restricted non-HTTPS contexts
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input[i];
    h = Math.imul(h, 16777619);
  }
  return `fallback_${(h >>> 0).toString(16)}`;
}

export function generateSalt(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function generateSixDigitPairCode(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function hashPin(pin4: string): Promise<string> {
  return hashSecretWithSalt(pin4.trim(), 'mitos_pin_v2_salt');
}

export async function verifyPin(pin4: string, expectedHash: string | null): Promise<boolean> {
  if (!expectedHash) return true;
  const computed = await hashPin(pin4);
  return computed === expectedHash;
}

function readAccountsMap(): Record<string, StoredLocalAccount> {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, StoredLocalAccount>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAccountsMap(map: Record<string, StoredLocalAccount>): void {
  try {
    window.localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function readPairRegistry(): Record<string, PairedProfilePayload> {
  try {
    const raw = window.localStorage.getItem(PAIR_REGISTRY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, PairedProfilePayload>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePairRegistry(map: Record<string, PairedProfilePayload>): void {
  try {
    window.localStorage.setItem(PAIR_REGISTRY_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

class LocalStorageSyncAdapter implements SyncAdapter {
  readonly providerName = 'local' as const;

  async pushProfile(accountKey: string, profile: AccessibilityProfile): Promise<{ ok: boolean; syncedAt: string }> {
    const syncedAt = new Date().toISOString();
    const accounts = readAccountsMap();
    const norm = accountKey.trim().toLowerCase();
    if (accounts[norm]) {
      accounts[norm] = { ...accounts[norm], profileSnapshot: profile };
      writeAccountsMap(accounts);
    }
    if (profile.caregiver?.pairCode) {
      await this.publishPairCode(profile.caregiver.pairCode, {
        pairCode: profile.caregiver.pairCode,
        caregiverUsername: profile.account?.identifier || 'caregiver',
        updatedAt: syncedAt,
        profile,
      });
    }
    try {
      window.localStorage.setItem(
        SYNC_QUEUE_STORAGE_KEY,
        JSON.stringify({ lastSyncedAt: syncedAt, provider: 'local', accountKey: norm })
      );
    } catch {
      // ignore
    }
    return { ok: true, syncedAt };
  }

  async pullProfile(accountKey: string): Promise<AccessibilityProfile | null> {
    const accounts = readAccountsMap();
    const norm = accountKey.trim().toLowerCase();
    return accounts[norm]?.profileSnapshot ?? null;
  }

  async publishPairCode(pairCode: string, payload: PairedProfilePayload): Promise<void> {
    const cleanCode = pairCode.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) return;
    const registry = readPairRegistry();
    registry[cleanCode] = payload;
    writePairRegistry(registry);
  }

  async fetchPairCode(pairCode: string): Promise<PairedProfilePayload | null> {
    const cleanCode = pairCode.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) return null;
    const registry = readPairRegistry();
    return registry[cleanCode] ?? null;
  }
}

/** Modular Firebase Firestore sync adapter stub — drop in Firestore SDK calls when connected. */
export class FirebaseSyncAdapterStub implements SyncAdapter {
  readonly providerName = 'firebase' as const;
  private readonly fallback = new LocalStorageSyncAdapter();

  async pushProfile(accountKey: string, profile: AccessibilityProfile) {
    return this.fallback.pushProfile(accountKey, profile);
  }
  async pullProfile(accountKey: string) {
    return this.fallback.pullProfile(accountKey);
  }
  async publishPairCode(pairCode: string, payload: PairedProfilePayload) {
    return this.fallback.publishPairCode(pairCode, payload);
  }
  async fetchPairCode(pairCode: string) {
    return this.fallback.fetchPairCode(pairCode);
  }
}

/** Modular Supabase sync adapter stub — drop in Supabase client calls when connected. */
export class SupabaseSyncAdapterStub implements SyncAdapter {
  readonly providerName = 'supabase' as const;
  private readonly fallback = new LocalStorageSyncAdapter();

  async pushProfile(accountKey: string, profile: AccessibilityProfile) {
    return this.fallback.pushProfile(accountKey, profile);
  }
  async pullProfile(accountKey: string) {
    return this.fallback.pullProfile(accountKey);
  }
  async publishPairCode(pairCode: string, payload: PairedProfilePayload) {
    return this.fallback.publishPairCode(pairCode, payload);
  }
  async fetchPairCode(pairCode: string) {
    return this.fallback.fetchPairCode(pairCode);
  }
}

export const syncService: SyncAdapter = new LocalStorageSyncAdapter();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signUpLocalAccount(
  email: string,
  displayName: string,
  password: string,
  initialProfile: AccessibilityProfile
): Promise<{ ok: true; email: string; displayName: string } | { ok: false; error: string }> {
  const cleanName = displayName.trim();
  const cleanEmail = email.trim().toLowerCase();
  if (cleanName.length < 2) {
    return { ok: false, error: 'Το όνομα χρήστη χρειάζεται τουλάχιστον 2 χαρακτήρες.' };
  }
  if (!EMAIL_REGEX.test(cleanEmail)) {
    return { ok: false, error: 'Παρακαλώ βάλε μια έγκυρη διεύθυνση email (π.χ. maria@example.com).' };
  }
  if (password.length < 4) {
    return { ok: false, error: 'Ο κωδικός πρόσβασης χρειάζεται τουλάχιστον 4 χαρακτήρες.' };
  }
  const accounts = readAccountsMap();
  if (accounts[cleanEmail]) {
    return { ok: false, error: 'Υπάρχει ήδη προφίλ με αυτό το email. Δοκίμασε σύνδεση.' };
  }
  const salt = generateSalt();
  const passwordHash = await hashSecretWithSalt(password, salt);
  accounts[cleanEmail] = {
    username: cleanName,
    email: cleanEmail,
    displayName: cleanName,
    passwordSalt: salt,
    passwordHash,
    createdAt: new Date().toISOString(),
    profileSnapshot: initialProfile,
  };
  writeAccountsMap(accounts);
  return { ok: true, email: cleanEmail, displayName: cleanName };
}

export async function signInLocalAccount(
  email: string,
  password: string
): Promise<
  | { ok: true; email: string; displayName: string; profile: AccessibilityProfile | null }
  | { ok: false; error: string }
> {
  const cleanEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(cleanEmail)) {
    return { ok: false, error: 'Παρακαλώ βάλε μια έγκυρη διεύθυνση email.' };
  }
  const accounts = readAccountsMap();
  const record = accounts[cleanEmail];
  if (!record) {
    return { ok: false, error: 'Δεν βρέθηκε προφίλ με αυτό το email.' };
  }
  const computed = await hashSecretWithSalt(password, record.passwordSalt);
  if (computed !== record.passwordHash) {
    return { ok: false, error: 'Λάθος κωδικός πρόσβασης. Δοκίμασε ξανά.' };
  }
  const resolvedEmail = record.email || cleanEmail;
  const resolvedName =
    record.displayName ||
    (record.username && !record.username.includes('@')
      ? record.username
      : resolvedEmail.split('@')[0]);
  return {
    ok: true,
    email: resolvedEmail,
    displayName: resolvedName,
    profile: record.profileSnapshot ?? null,
  };
}

export async function loadProfileByPairCode(
  rawCode: string
): Promise<{ ok: true; payload: PairedProfilePayload } | { ok: false; error: string }> {
  const cleanCode = rawCode.replace(/\D/g, '').slice(0, 6);
  if (cleanCode.length !== 6) {
    return { ok: false, error: 'Ο κωδικός σύζευξης πρέπει να έχει ακριβώς 6 ψηφία.' };
  }
  const found = await syncService.fetchPairCode(cleanCode);
  if (!found) {
    return {
      ok: false,
      error: 'Δεν βρέθηκε προφίλ με αυτόν τον 6-ψήφιο κωδικό σε αυτή τη συσκευή. Ζήτησε από τον φροντιστή να δημιουργήσει ή να συγχρονίσει τον κωδικό.',
    };
  }
  return { ok: true, payload: found };
}

/** Deterministic 21x21 QR-style matrix for offline visual pairing codes (no external image hosts). */
export function buildPairingQrMatrix(code: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = border || inner;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let seed = 0x811c9dc5;
  for (let i = 0; i < code.length; i++) {
    seed ^= code.charCodeAt(i);
    seed = Math.imul(seed, 0x01000193);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;
      seed ^= (r * 31 + c * 17 + iMix(code, r + c)) & 0xff;
      seed = Math.imul(seed, 0x01000193);
      grid[r][c] = ((seed >>> 24) & 1) === 1;
    }
  }
  return grid;
}

function iMix(str: string, idx: number): number {
  if (!str.length) return idx;
  return str.charCodeAt(idx % str.length);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates a clean 1-page A4 printable HTML document (schedule + CRITICAL meds + home photos)
 * and opens the browser's print / Save-as-PDF dialog without calling window.open (iframe-safe).
 */
export function exportScheduleToA4Pdf(profile: AccessibilityProfile): void {
  const modeLabel = MITOS_MODES[profile.mode]?.label || 'Καθημερινότητα';
  const todayStr = new Date().toLocaleDateString('el-GR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const medsHtml =
    profile.medications.length > 0
      ? profile.medications
          .map(
            (m) => `
          <div class="item critical">
            ${m.photoDataUrl ? `<img src="${m.photoDataUrl}" class="thumb" alt="${escapeHtml(m.name)}" />` : ''}
            <div>
              <strong>${escapeHtml(m.name)}</strong> <span class="badge">ΚΡΙΣΙΜΟ</span><br/>
              <small>${escapeHtml(m.timeOrContext || 'Καθημερινά')}</small>
            </div>
          </div>`
          )
          .join('')
      : '<p class="muted">Δεν έχουν καταχωρηθεί φάρμακα.</p>';

  const activeTasks = profile.dailyTasks.filter((t) => t.status !== 'tomorrow');
  const tasksHtml =
    activeTasks.length > 0
      ? activeTasks
          .map(
            (t) => `
          <div class="item">
            <span class="checkbox">${t.status === 'done' ? '✓' : '☐'}</span>
            ${t.photoDataUrl ? `<img src="${t.photoDataUrl}" class="thumb" alt="${escapeHtml(t.title)}" />` : ''}
            <div>
              <strong>${escapeHtml(t.title)}</strong>
              ${t.timeSlot ? `<small> · ${escapeHtml(t.timeSlot)}</small>` : ''}
              <small> · ${t.estimatedMinutes} λεπτά</small>
            </div>
          </div>`
          )
          .join('')
      : '<p class="muted">Δεν υπάρχουν προγραμματισμένες εργασίες σήμερα.</p>';

  const photosHtml =
    profile.homePhotos.length > 0
      ? profile.homePhotos
          .slice(0, 6)
          .map(
            (p) => `
          <div class="photo-card">
            <img src="${p.dataUrl}" alt="${escapeHtml(p.label)}" />
            <span>${escapeHtml(p.label)}</span>
          </div>`
          )
          .join('')
      : '';

  const html = `<!doctype html>
<html lang="el">
<head>
<meta charset="utf-8" />
<title>Μίτος — Ημερήσιο Πρόγραμμα A4</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: 'IBM Plex Sans', system-ui, sans-serif; color: #1f1b24; text-align: left; line-height: 1.5; margin: 0; }
  h1 { font-size: 22px; margin: 0 0 4px; color: #3a0b6d; }
  .sub { font-size: 12px; color: #524763; margin-bottom: 14px; }
  h2 { font-size: 14px; margin: 14px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #d4b9d1; color: #2d233c; }
  .item { display: flex; align-items: center; gap: 10px; padding: 6px 8px; margin-bottom: 6px; border: 1px solid #e3d9ee; border-radius: 8px; }
  .item.critical { border-color: #b91c1c; background: #fef2f2; }
  .badge { font-size: 10px; font-weight: 700; color: #b91c1c; margin-left: 6px; }
  .checkbox { font-size: 16px; width: 18px; text-align: center; }
  .thumb { width: 42px; height: 42px; object-fit: cover; border-radius: 6px; border: 1px solid #ddd; }
  .photo-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 6px; }
  .photo-card { border: 1px solid #e3d9ee; border-radius: 8px; padding: 6px; text-align: left; }
  .photo-card img { width: 100%; height: 70px; object-fit: cover; border-radius: 6px; }
  .photo-card span { display: block; font-size: 11px; font-weight: 700; margin-top: 4px; }
  .muted { font-size: 12px; color: #666; }
</style>
</head>
<body>
  <h1>mitos. — Πρόγραμμα Ημέρας</h1>
  <div class="sub">${escapeHtml(modeLabel)} · ${escapeHtml(todayStr)}${profile.account?.identifier ? ` · ${escapeHtml(profile.account.identifier)}` : ''}</div>
  <h2>Φάρμακα (Κρίσιμη Προτεραιότητα)</h2>
  ${medsHtml}
  <h2>Πρόγραμμα & Εργασίες</h2>
  ${tasksHtml}
  ${photosHtml ? `<h2>Φωτογραφίες Σπιτιού</h2><div class="photo-grid">${photosHtml}</div>` : ''}
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 250);
}
