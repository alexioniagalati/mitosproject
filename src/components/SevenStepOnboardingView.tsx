import { useState, useRef } from 'react';
import {
  ArrowUp,
  ArrowDown,
  GripVertical,
  Plus,
  Trash2,
  Camera,
  Check,
  Shield,
  Users,
  User,
  Pill,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Image as ImageIcon,
} from 'lucide-react';
import type {
  AccessibilityProfile,
  HomePhotoItem,
  MedicationItem,
  MitosMode,
  PriorityDomainId,
  RecurringAnchor,
  SosContact,
  SymbolPackChoice,
} from '../types/accessibility';
import {
  MITOS_MODE_LIST,
  MITOS_MODES,
  MODE_ONBOARDING_QUESTIONS,
  PRIORITY_DOMAINS,
  parseAnchorsFromText,
} from '../utils/mitosModes';
import {
  buildPairingQrMatrix,
  generateSixDigitPairCode,
  hashPin,
  syncService,
} from '../utils/syncService';
import { fileToEncodedMedia } from '../utils/mediaHelpers';
import { DisplayPrefsEditor } from './DisplayPrefsEditor';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import { ReadAloudButton } from './ReadAloudButton';
import { CustomSvgPackPanel } from './CustomSvgPackPanel';

interface SevenStepOnboardingViewProps {
  profile: AccessibilityProfile;
  onUpdate: (patch: Partial<AccessibilityProfile>) => void;
  onBackToVersion?: () => void;
  onFinish: () => void;
}

type OnboardingStage = 1 | 2 | 3 | 35 | 4 | 5 | 6 | 7;
// 35 = Mode-specific 5 questions right after Step 3 (Display Preferences)

const STAGE_ORDER: OnboardingStage[] = [1, 2, 3, 35, 4, 5, 6, 7];

export function SevenStepOnboardingView({
  profile,
  onUpdate,
  onBackToVersion,
  onFinish,
}: SevenStepOnboardingViewProps) {
  const [stage, setStage] = useState<OnboardingStage>(1);

  // Step 1 Caregiver inputs
  const [pinDraft, setPinDraft] = useState('');
  const [pinSaved, setPinSaved] = useState(Boolean(profile.caregiver.pinHash));
  const [sosName, setSosName] = useState('');
  const [sosPhone, setSosPhone] = useState('');
  const [sosRelation, setSosRelation] = useState('');

  // Step 4 Drag state
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  // Step 5 Schedule & Anchors
  const [anchorFreeText, setAnchorFreeText] = useState('');
  const [manualAnchorTitle, setManualAnchorTitle] = useState('');
  const [manualAnchorTime, setManualAnchorTime] = useState('09:00');
  const [manualAnchorCat, setManualAnchorCat] = useState<'meds' | 'pet_kids' | 'routine'>('routine');

  // Step 6 Medications
  const [medName, setMedName] = useState('');
  const [medTime, setMedTime] = useState('Πρωί με το πρωινό');
  const [medPhotoUrl, setMedPhotoUrl] = useState<string | undefined>(undefined);
  const medFileRef = useRef<HTMLInputElement | null>(null);

  // Step 7 Home Photos
  const [photoLabel, setPhotoLabel] = useState('');
  const homePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const stageIdx = STAGE_ORDER.indexOf(stage);
  const displayStepLabel =
    stage === 35
      ? `Ερωτήσεις ${MITOS_MODES[profile.mode].label} (μετά το Βήμα 3)`
      : `Βήμα ${stage} από 7`;

  const goNext = async () => {
    // Auto-save caregiver PIN & pair code when leaving step 1 in caregiver mode
    if (stage === 1 && profile.role === 'caregiver') {
      let nextPinHash = profile.caregiver.pinHash;
      if (pinDraft.length === 4) {
        nextPinHash = await hashPin(pinDraft);
        setPinSaved(true);
      }
      const nextCode = profile.caregiver.pairCode || generateSixDigitPairCode();
      onUpdate({
        caregiver: {
          ...profile.caregiver,
          enabled: true,
          pinHash: nextPinHash,
          pairCode: nextCode,
        },
      });
    }

    if (stageIdx < STAGE_ORDER.length - 1) {
      setStage(STAGE_ORDER[stageIdx + 1]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      // Publish pair code snapshot if caregiver mode
      if (profile.caregiver.pairCode) {
        await syncService.publishPairCode(profile.caregiver.pairCode, {
          pairCode: profile.caregiver.pairCode,
          caregiverUsername: profile.account?.identifier || 'Φροντιστής',
          updatedAt: new Date().toISOString(),
          profile: { ...profile, hasCompletedSetup: true },
        });
      }
      onFinish();
    }
  };

  const goBack = () => {
    if (stageIdx > 0) {
      setStage(STAGE_ORDER[stageIdx - 1]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (onBackToVersion) {
      onBackToVersion();
    }
  };

  const handleSetCaregiverRole = async (role: 'self' | 'caregiver') => {
    if (role === 'caregiver') {
      const code = profile.caregiver.pairCode || generateSixDigitPairCode();
      onUpdate({
        role: 'caregiver',
        caregiver: {
          ...profile.caregiver,
          enabled: true,
          pairCode: code,
        },
      });
    } else {
      onUpdate({ role: 'self' });
    }
  };

  const handleSavePinNow = async () => {
    if (pinDraft.length !== 4) return;
    const hashed = await hashPin(pinDraft);
    onUpdate({
      caregiver: {
        ...profile.caregiver,
        enabled: true,
        pinHash: hashed,
      },
    });
    setPinSaved(true);
  };

  const handleAddSosContact = () => {
    if (!sosName.trim() || !sosPhone.trim()) return;
    const entry: SosContact = {
      id: `sos-${Date.now()}`,
      name: sosName.trim(),
      phone: sosPhone.trim(),
      relation: sosRelation.trim() || 'Οικογένεια / Φροντιστής',
    };
    onUpdate({
      caregiver: {
        ...profile.caregiver,
        sosContacts: [...profile.caregiver.sosContacts, entry],
      },
    });
    setSosName('');
    setSosPhone('');
    setSosRelation('');
  };

  const handleSelectMode = (mode: MitosMode) => {
    const meta = MITOS_MODES[mode];
    onUpdate({
      mode,
      caregiver: {
        ...profile.caregiver,
        isMinorOrVulnerable: meta.isMinorByDefault || profile.caregiver.isMinorOrVulnerable,
      },
    });
  };

  const movePriority = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= profile.priorities.length) return;
    const next = [...profile.priorities];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onUpdate({ priorities: next });
  };

  const handleExtractAnchors = (text: string) => {
    setAnchorFreeText(text);
    const extracted = parseAnchorsFromText(text);
    if (!extracted.length) return;
    const newItems: RecurringAnchor[] = extracted.map((a, idx) => ({
      id: `anc-${Date.now()}-${idx}`,
      title: a.title,
      time: a.time,
      category: a.category,
    }));
    onUpdate({
      recurring_anchors: [...profile.recurring_anchors, ...newItems],
    });
    setAnchorFreeText('');
  };

  const handleAddManualAnchor = () => {
    if (!manualAnchorTitle.trim()) return;
    const item: RecurringAnchor = {
      id: `anc-${Date.now()}`,
      title: manualAnchorTitle.trim(),
      time: manualAnchorTime.trim() || 'Καθημερινά',
      category: manualAnchorCat,
    };
    onUpdate({
      recurring_anchors: [...profile.recurring_anchors, item],
    });
    setManualAnchorTitle('');
  };

  const handleMedPhotoSelected = async (file: File | null) => {
    if (!file) return;
    setUploadError(null);
    try {
      const encoded = await fileToEncodedMedia(file);
      setMedPhotoUrl(`data:${encoded.mimeType};base64,${encoded.base64}`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Αδυναμία φόρτωσης φωτογραφίας.');
    }
  };

  const handleAddMedication = () => {
    if (!medName.trim()) return;
    const item: MedicationItem = {
      id: `med-${Date.now()}`,
      name: medName.trim(),
      timeOrContext: medTime.trim() || 'Καθημερινά',
      photoDataUrl: medPhotoUrl,
      priority: 'CRITICAL',
      takenDates: [],
    };
    onUpdate({
      takesMedications: true,
      medications: [...profile.medications, item],
    });
    setMedName('');
    setMedTime('Πρωί με το πρωινό');
    setMedPhotoUrl(undefined);
  };

  const handleAddHomePhoto = async (file: File | null) => {
    if (!file) return;
    setUploadError(null);
    try {
      const encoded = await fileToEncodedMedia(file);
      const label = photoLabel.trim() || file.name.replace(/\.[^.]+$/, '');
      const item: HomePhotoItem = {
        id: `hp-${Date.now()}`,
        label,
        dataUrl: `data:${encoded.mimeType};base64,${encoded.base64}`,
        createdAt: new Date().toISOString(),
      };
      onUpdate({
        symbolPackChoice: 'home_photos',
        homePhotos: [item, ...profile.homePhotos],
      });
      setPhotoLabel('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Αδυναμία αποθήκευσης φωτογραφίας.');
    }
  };

  const qrMatrix = profile.caregiver.pairCode
    ? buildPairingQrMatrix(profile.caregiver.pairCode)
    : null;

  const modeQuestions = MODE_ONBOARDING_QUESTIONS[profile.mode] || MODE_ONBOARDING_QUESTIONS.general;

  return (
    <div className="max-w-2xl mx-auto px-5 pt-5 pb-12 space-y-6 text-left">
      {/* Header Progress */}
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-xs font-extrabold" style={{ color: 'var(--text-muted)' }}>
            mitos. · Προσαρμογή σε 7 βήματα · {displayStepLabel}
          </div>
          <div className="flex items-center gap-1.5 pt-1" aria-hidden="true">
            {STAGE_ORDER.map((s, idx) => (
              <span
                key={s}
                className="h-2 rounded-full transition-all"
                style={{
                  width: idx === stageIdx ? '28px' : '12px',
                  backgroundColor:
                    idx <= stageIdx ? 'var(--accent-primary)' : 'var(--border-hairline)',
                }}
              />
            ))}
          </div>
        </div>
        <ReadAloudButton
          compact
          text={`Βρίσκεσαι στο ${displayStepLabel} της αρχικής ρύθμισης του Μίτου.`}
          label="Ανάγνωση"
        />
      </div>

      {/* STEP 1: Role (Self vs Caregiver/Parent Mode) */}
      {stage === 1 && (
        <section
          className="p-6 rounded-[28px] border space-y-5 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              Για ποιον ρυθμίζεις τον Μίτο;
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Η λειτουργία φροντιστή ισχύει για κάθε προφίλ (παιδιά, ενήλικες, ηλικιωμένους), όχι μόνο για γονείς.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              aria-pressed={profile.role === 'self'}
              onClick={() => void handleSetCaregiverRole('self')}
              className="min-h-[112px] p-5 rounded-[24px] border-2 text-left cursor-pointer flex flex-col justify-between gap-2"
              style={{
                backgroundColor: profile.role === 'self' ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                borderColor: profile.role === 'self' ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
              }}
            >
              <User className="w-7 h-7" style={{ color: 'var(--tile-guide-sub)' }} aria-hidden="true" />
              <div>
                <div className="text-lg font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
                  Το φτιάχνω για μένα
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Προσωπική καθημερινή χρήση, με πλήρη έλεγχο από εσένα.
                </p>
              </div>
            </button>

            <button
              type="button"
              aria-pressed={profile.role === 'caregiver'}
              onClick={() => void handleSetCaregiverRole('caregiver')}
              className="min-h-[112px] p-5 rounded-[24px] border-2 text-left cursor-pointer flex flex-col justify-between gap-2"
              style={{
                backgroundColor: profile.role === 'caregiver' ? 'var(--tile-lost-bg)' : 'var(--bg-subtle)',
                borderColor: profile.role === 'caregiver' ? 'var(--tile-lost-sub)' : 'var(--border-hairline)',
              }}
            >
              <Users className="w-7 h-7" style={{ color: 'var(--tile-lost-sub)' }} aria-hidden="true" />
              <div>
                <div className="text-lg font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
                  Το φτιάχνω για άλλο άτομο
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Λειτουργία Φροντιστή / Γονέα με 4-ψήφιο PIN, SOS επαφές και κωδικό σύζευξης.
                </p>
              </div>
            </button>
          </div>

          {profile.role === 'caregiver' && (
            <div
              className="p-5 rounded-[22px] border space-y-4"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5" style={{ color: 'var(--brand-ink)' }} aria-hidden="true" />
                <h2 className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
                  Ρύθμιση Φροντιστή (PIN, SOS & Κωδικός Σύζευξης)
                </h2>
              </div>

              {/* 4-digit PIN Lock */}
              <div className="space-y-2">
                <label htmlFor="caregiver-pin-setup" className="block text-sm font-bold">
                  4-ψήφιο PIN κλειδώματος (κλειδώνει ρυθμίσεις, φάρμακα, SOS & πακέτα)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="caregiver-pin-setup"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pinDraft}
                    onChange={(e) => {
                      setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setPinSaved(false);
                    }}
                    placeholder="π.χ. 1234"
                    className="w-36 min-h-[48px] px-4 rounded-xl border text-lg font-mono-tabular tracking-widest"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  />
                  <button
                    type="button"
                    disabled={pinDraft.length !== 4}
                    onClick={() => void handleSavePinNow()}
                    className="min-h-[48px] px-4 rounded-xl text-sm font-extrabold cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    {pinSaved ? 'Αποθηκεύτηκε ✓' : 'Ορισμός PIN'}
                  </button>
                </div>
              </div>

              {/* Minor / Vulnerable flag */}
              <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={profile.caregiver.isMinorOrVulnerable}
                  onChange={(e) =>
                    onUpdate({
                      caregiver: { ...profile.caregiver, isMinorOrVulnerable: e.target.checked },
                    })
                  }
                  className="w-5 h-5 mt-0.5"
                />
                <span>
                  Ανήλικο ή ευάλωτο άτομο (οι ρυθμίσεις τοποθεσίας παραμένουν προστατευμένες πίσω από το 4-ψήφιο PIN)
                </span>
              </label>

              {/* SOS Contacts */}
              <div className="space-y-2">
                <div className="text-sm font-bold">Επαφές Έκτακτης Ανάγκης (SOS)</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={sosName}
                    onChange={(e) => setSosName(e.target.value)}
                    placeholder="Όνομα (π.χ. Ελένη)"
                    className="min-h-[46px] px-3 rounded-xl border text-sm"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                  />
                  <input
                    type="tel"
                    value={sosPhone}
                    onChange={(e) => setSosPhone(e.target.value)}
                    placeholder="Τηλέφωνο"
                    className="min-h-[46px] px-3 rounded-xl border text-sm"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                  />
                  <button
                    type="button"
                    onClick={handleAddSosContact}
                    className="min-h-[46px] px-4 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--tile-guide-bg)', color: 'var(--tile-guide-sub)' }}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Προσθήκη SOS</span>
                  </button>
                </div>
                {profile.caregiver.sosContacts.length > 0 && (
                  <ul className="space-y-1.5 pt-1">
                    {profile.caregiver.sosContacts.map((c) => (
                      <li
                        key={c.id}
                        className="px-3.5 py-2 rounded-xl border flex items-center justify-between text-sm"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                      >
                        <span>
                          <strong>{c.name}</strong> · {c.phone}
                        </span>
                        <button
                          type="button"
                          aria-label={`Αφαίρεση ${c.name}`}
                          onClick={() =>
                            onUpdate({
                              caregiver: {
                                ...profile.caregiver,
                                sosContacts: profile.caregiver.sosContacts.filter((x) => x.id !== c.id),
                              },
                            })
                          }
                          className="p-2 cursor-pointer"
                          style={{ color: 'var(--status-alert)' }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 6-digit Pair Code + QR */}
              {profile.caregiver.pairCode && qrMatrix && (
                <div
                  className="p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center gap-4"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <svg
                    viewBox="0 0 21 21"
                    className="w-24 h-24 shrink-0 rounded-lg p-1.5 bg-white border"
                    aria-label={`Κωδικός QR σύζευξης ${profile.caregiver.pairCode}`}
                  >
                    {qrMatrix.map((row, rIdx) =>
                      row.map((cell, cIdx) =>
                        cell ? <rect key={`${rIdx}-${cIdx}`} x={cIdx} y={rIdx} width={1} height={1} fill="#1f1b24" /> : null
                      )
                    )}
                  </svg>
                  <div className="space-y-1">
                    <div className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                      6-ψήφιος κωδικός σύζευξης για το υποστηριζόμενο άτομο
                    </div>
                    <div className="text-2xl font-mono-tabular font-extrabold tracking-[0.2em]" style={{ color: 'var(--brand-ink)' }}>
                      {profile.caregiver.pairCode}
                    </div>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Στην οθόνη εισόδου πατά «Έχω κωδικό» και φορτώνεται έτοιμο όλο το προφίλ.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* STEP 2: Mode Selection (7 Modes) */}
      {stage === 2 && (
        <section
          className="p-6 rounded-[28px] border space-y-4 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              Διάλεξε τη λειτουργία που ταιριάζει καλύτερα
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Προσαρμόζει αυτόματα τα κουμπιά, τα εργαλεία μελέτης ή φροντίδας και τον τόνο του Buddy.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {MITOS_MODE_LIST.map((m) => {
              const active = profile.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectMode(m.id)}
                  className="min-h-[96px] p-4 rounded-[22px] border-2 text-left cursor-pointer flex flex-col justify-between gap-1.5"
                  style={{
                    backgroundColor: active ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                    borderColor: active ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
                      {m.label}
                    </span>
                    {active && <Check className="w-5 h-5 shrink-0" style={{ color: 'var(--tile-guide-sub)' }} />}
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {m.shortDesc}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* STEP 3: Reading & Display Preferences (display_prefs — ALL users, NOT PIN-locked) */}
      {stage === 3 && (
        <section
          className="p-6 rounded-[28px] border shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <DisplayPrefsEditor
            prefs={profile.display_prefs}
            onChange={(patch) =>
              onUpdate({ display_prefs: { ...profile.display_prefs, ...patch } })
            }
          />
        </section>
      )}

      {/* STEP 3b (Right after Step 3): Exact 5 Mode-Specific Onboarding Questions */}
      {stage === 35 && (
        <section
          className="p-6 rounded-[28px] border space-y-5 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              5 σύντομες ερωτήσεις για: {MITOS_MODES[profile.mode].label}
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Διάλεξε μια έτοιμη απάντηση ή γράψε/μίλησε ελεύθερα. Όλες οι ερωτήσεις είναι προαιρετικές.
            </p>
          </div>

          <div className="space-y-4">
            {modeQuestions.map((q, idx) => {
              const currentVal = profile.modeAnswers?.[q.id] || '';
              return (
                <div
                  key={q.id}
                  className="p-4 rounded-[20px] border space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="text-sm font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
                    {idx + 1}. {q.question}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {q.quickOptions.map((opt) => {
                      const selected = currentVal === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          aria-pressed={selected}
                          onClick={() =>
                            onUpdate({
                              modeAnswers: { ...profile.modeAnswers, [q.id]: opt },
                            })
                          }
                          className="min-h-[44px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-bold cursor-pointer"
                          style={{
                            backgroundColor: selected ? 'var(--tile-guide-bg)' : 'var(--bg-surface)',
                            borderColor: selected ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={currentVal}
                      onChange={(e) =>
                        onUpdate({
                          modeAnswers: { ...profile.modeAnswers, [q.id]: e.target.value },
                        })
                      }
                      placeholder={q.placeholder}
                      className="flex-1 min-h-[46px] px-3.5 rounded-xl border text-sm focus:outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <VoiceRecorderButton
                      variant="green-pill"
                      label="Φωνή"
                      onTranscript={(txt) =>
                        onUpdate({
                          modeAnswers: { ...profile.modeAnswers, [q.id]: txt },
                        })
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* STEP 4: Priorities (Drag-and-drop + motor-accessible Up/Down buttons) */}
      {stage === 4 && (
        <section
          className="p-6 rounded-[28px] border space-y-4 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              Βάλε τις προτεραιότητές σου στη σειρά
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Σύρε τις κάρτες ή χρησιμοποίησε τα βέλη. Τις μέρες με χαμηλή ενέργεια, ο Μίτος κρατά
              μόνο τα κρίσιμα φάρμακα και τις 3 πρώτες προτεραιότητές σου.
            </p>
          </div>

          <ul className="space-y-2.5">
            {profile.priorities.map((pid: PriorityDomainId, idx) => {
              const meta = PRIORITY_DOMAINS[pid];
              if (!meta) return null;
              return (
                <li
                  key={pid}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== idx) {
                      movePriority(dragIndex, idx);
                    }
                    setDragIndex(null);
                  }}
                  className="min-h-[68px] p-3.5 rounded-[20px] border flex items-center gap-3 cursor-grab active:cursor-grabbing"
                  style={{
                    backgroundColor: idx < 3 ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                    borderColor: idx < 3 ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                  }}
                >
                  <GripVertical className="w-5 h-5 shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
                  <span
                    className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-mono-tabular font-extrabold shrink-0"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--brand-ink)',
                    }}
                  >
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
                      {meta.label}
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {meta.hint}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`Μετακίνηση ${meta.label} πάνω`}
                      onClick={() => movePriority(idx, idx - 1)}
                      className="w-11 h-11 rounded-xl border flex items-center justify-center cursor-pointer disabled:opacity-35"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === profile.priorities.length - 1}
                      aria-label={`Μετακίνηση ${meta.label} κάτω`}
                      onClick={() => movePriority(idx, idx + 1)}
                      className="w-11 h-11 rounded-xl border flex items-center justify-center cursor-pointer disabled:opacity-35"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* STEP 5: Schedule & Recurring Anchors */}
      {stage === 5 && (
        <section
          className="p-6 rounded-[28px] border space-y-5 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              Σταθερές στιγμές της ημέρας (Anchors)
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Πες ή γράψε τα σταθερά σημεία της ρουτίνας σου (π.χ. βόλτα σκύλου 08:30, διάβασμα 17:00)
              για να κάνει ο Buddy έξυπνα check-ins.
            </p>
          </div>

          <div
            className="p-4 rounded-[20px] border space-y-3"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
          >
            <textarea
              rows={3}
              value={anchorFreeText}
              onChange={(e) => setAnchorFreeText(e.target.value)}
              placeholder="π.χ. Βόλτα σκύλου 08:30, φαγητό 14:00, διάβασμα 17:00..."
              className="w-full p-3.5 rounded-2xl border text-sm focus:outline-none"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <VoiceRecorderButton
                variant="green-pill"
                label="Πες τη ρουτίνα σου"
                onTranscript={(txt) => handleExtractAnchors(txt)}
              />
              <button
                type="button"
                disabled={!anchorFreeText.trim()}
                onClick={() => handleExtractAnchors(anchorFreeText)}
                className="min-h-[44px] px-4 py-2 rounded-full text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
              >
                <Sparkles className="w-4 h-4" />
                <span>Εξαγωγή σταθερών σημείων</span>
              </button>
            </div>
          </div>

          {/* Manual Anchor Add */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              value={manualAnchorTitle}
              onChange={(e) => setManualAnchorTitle(e.target.value)}
              placeholder="Τίτλος (π.χ. Βόλτα σκύλου)"
              className="sm:col-span-2 min-h-[48px] px-3.5 rounded-xl border text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            />
            <input
              type="text"
              value={manualAnchorTime}
              onChange={(e) => setManualAnchorTime(e.target.value)}
              placeholder="Ώρα (09:00)"
              className="min-h-[48px] px-3.5 rounded-xl border text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            />
            <select
              aria-label="Κατηγορία"
              value={manualAnchorCat}
              onChange={(e) => setManualAnchorCat(e.target.value as 'meds' | 'pet_kids' | 'routine')}
              className="min-h-[48px] px-3 rounded-xl border text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            >
              <option value="routine">Ρουτίνα</option>
              <option value="pet_kids">Κατοικίδιο / Παιδιά</option>
              <option value="meds">Υγεία / Φάρμακα</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleAddManualAnchor}
            disabled={!manualAnchorTitle.trim()}
            className="min-h-[48px] px-4 rounded-xl text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--tile-guide-bg)', color: 'var(--tile-guide-sub)' }}
          >
            <Plus className="w-4 h-4" />
            <span>Προσθήκη σημείου</span>
          </button>

          {profile.recurring_anchors.length > 0 && (
            <ul className="space-y-2">
              {profile.recurring_anchors.map((a) => (
                <li
                  key={a.id}
                  className="p-3.5 rounded-2xl border flex items-center justify-between gap-2 text-sm"
                  style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                >
                  <div>
                    <div className="font-extrabold">{a.title}</div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {a.time} · {a.category === 'pet_kids' ? 'Κατοικίδιο / Παιδιά' : a.category === 'meds' ? 'Υγεία' : 'Ρουτίνα'}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Διαγραφή ${a.title}`}
                    onClick={() =>
                      onUpdate({
                        recurring_anchors: profile.recurring_anchors.filter((x) => x.id !== a.id),
                      })
                    }
                    className="p-2 cursor-pointer"
                    style={{ color: 'var(--status-alert)' }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* STEP 6: Medications (CRITICAL priority, never auto-skipped) */}
      {stage === 6 && (
        <section
          className="p-6 rounded-[28px] border space-y-5 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              Λαμβάνεις καθημερινά φάρμακα ή αγωγή;
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Τα φάρμακα χαρακτηρίζονται πάντα ως <strong>ΚΡΙΣΙΜΗ προτεραιότητα</strong>: δεν
              παραλείπονται ποτέ αυτόματα ούτε αναβάλλονται για αύριο.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              aria-pressed={profile.takesMedications}
              onClick={() => onUpdate({ takesMedications: true })}
              className="min-h-[80px] rounded-[22px] border-2 text-lg font-extrabold cursor-pointer"
              style={{
                backgroundColor: profile.takesMedications ? 'var(--status-alert-bg)' : 'var(--bg-subtle)',
                borderColor: profile.takesMedications ? 'var(--status-alert)' : 'var(--border-hairline)',
                color: profile.takesMedications ? 'var(--status-alert)' : 'var(--text-primary)',
              }}
            >
              Ναι, προσθήκη φαρμάκων
            </button>
            <button
              type="button"
              aria-pressed={!profile.takesMedications}
              onClick={() => onUpdate({ takesMedications: false })}
              className="min-h-[80px] rounded-[22px] border-2 text-lg font-extrabold cursor-pointer"
              style={{
                backgroundColor: !profile.takesMedications ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                borderColor: !profile.takesMedications ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              Όχι
            </button>
          </div>

          {profile.takesMedications && (
            <div
              className="p-4 rounded-[22px] border space-y-3"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                  placeholder="Όνομα / περιγραφή (π.χ. Μπλε χάπι πίεσης)"
                  className="min-h-[48px] px-3.5 rounded-xl border text-sm"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                />
                <input
                  type="text"
                  value={medTime}
                  onChange={(e) => setMedTime(e.target.value)}
                  placeholder="Ώρα ή πλαίσιο (π.χ. 08:30 μετά το πρωινό)"
                  className="min-h-[48px] px-3.5 rounded-xl border text-sm"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  ref={medFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleMedPhotoSelected(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  onClick={() => medFileRef.current?.click()}
                  className="min-h-[48px] px-4 rounded-xl border text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
                >
                  <Camera className="w-4 h-4" />
                  <span>{medPhotoUrl ? 'Αλλαγή φωτογραφίας κουτιού' : 'Φωτογραφία κουτιού φαρμάκου'}</span>
                </button>
                <button
                  type="button"
                  disabled={!medName.trim()}
                  onClick={handleAddMedication}
                  className="min-h-[48px] px-5 rounded-xl text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                >
                  <Pill className="w-4 h-4" />
                  <span>Προσθήκη (ΚΡΙΣΙΜΟ)</span>
                </button>
              </div>

              {medPhotoUrl && (
                <img
                  src={medPhotoUrl}
                  alt="Προεπισκόπηση κουτιού φαρμάκου"
                  className="w-24 h-24 object-cover rounded-xl border"
                />
              )}
              {uploadError && (
                <p className="text-xs font-bold" style={{ color: 'var(--status-alert)' }}>
                  {uploadError}
                </p>
              )}

              {profile.medications.length > 0 && (
                <ul className="space-y-2 pt-2">
                  {profile.medications.map((m) => (
                    <li
                      key={m.id}
                      className="p-3 rounded-2xl border flex items-center gap-3"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--status-alert)',
                      }}
                    >
                      {m.photoDataUrl && (
                        <img
                          src={m.photoDataUrl}
                          alt={m.name}
                          className="w-14 h-14 object-cover rounded-xl border shrink-0"
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-extrabold">
                          {m.name} · <span style={{ color: 'var(--status-alert)' }}>ΚΡΙΣΙΜΟ</span>
                        </div>
                        <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {m.timeOrContext}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Διαγραφή ${m.name}`}
                        onClick={() =>
                          onUpdate({
                            medications: profile.medications.filter((x) => x.id !== m.id),
                          })
                        }
                        className="p-2 cursor-pointer"
                        style={{ color: 'var(--status-alert)' }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {/* STEP 7: Photo & Symbol Packs (3 offline choices) */}
      {stage === 7 && (
        <section
          className="p-6 rounded-[28px] border space-y-5 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              Πακέτο Φωτογραφιών & Συμβόλων (100% offline)
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Επίλεξε πώς θέλεις να συνοδεύονται οπτικά οι υπενθυμίσεις και τα βήματα.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {(
              [
                {
                  id: 'default',
                  title: 'Α. Προεπιλεγμένο πακέτο συμβόλων',
                  desc: 'Έτοιμα καθαρά εικονογράμματα για όλες τις καθημερινές ενέργειες.',
                },
                {
                  id: 'custom_symbols',
                  title: 'Β. Εισαγωγή δικού μου πακέτου συμβόλων επικοινωνίας',
                  desc: 'Ανέβασε τα δικά σου σύμβολα (.svg) που αποθηκεύονται τοπικά στον browser.',
                },
                {
                  id: 'home_photos',
                  title: 'Γ. Φωτογραφίες σπιτιού με ετικέτες (π.χ. αυγό, λουρί, φάρμακα)',
                  desc: 'Πραγματικές φωτογραφίες από κάμερα/γκαλερί που εμφανίζονται δίπλα στον Buddy.',
                },
              ] as Array<{ id: SymbolPackChoice; title: string; desc: string }>
            ).map((opt) => {
              const active = profile.symbolPackChoice === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onUpdate({
                      symbolPackChoice: opt.id,
                      aacSymbolSet: opt.id === 'custom_symbols' ? 'custom' : 'arasaac',
                    })
                  }
                  className="min-h-[80px] p-4 rounded-[20px] border-2 text-left cursor-pointer flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: active ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                    borderColor: active ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                  }}
                >
                  <div>
                    <div className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
                      {opt.title}
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {opt.desc}
                    </p>
                  </div>
                  {active && <Check className="w-5 h-5 shrink-0" style={{ color: 'var(--tile-guide-sub)' }} />}
                </button>
              );
            })}
          </div>

          {profile.symbolPackChoice === 'custom_symbols' && (
            <CustomSvgPackPanel theme={profile.visualTheme} />
          )}

          {profile.symbolPackChoice === 'home_photos' && (
            <div
              className="p-4 rounded-[20px] border space-y-3"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={photoLabel}
                  onChange={(e) => setPhotoLabel(e.target.value)}
                  placeholder="Ετικέτα (π.χ. Αυγό, Λουρί σκύλου, Φάρμακα)"
                  className="flex-1 min-h-[48px] px-3.5 rounded-xl border text-sm"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                />
                <input
                  ref={homePhotoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleAddHomePhoto(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  onClick={() => homePhotoInputRef.current?.click()}
                  className="min-h-[48px] px-4 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Κάμερα / Γκαλερί</span>
                </button>
              </div>
              {uploadError && (
                <p className="text-xs font-bold" style={{ color: 'var(--status-alert)' }}>
                  {uploadError}
                </p>
              )}
              {profile.homePhotos.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                  {profile.homePhotos.map((hp) => (
                    <div
                      key={hp.id}
                      className="p-2 rounded-2xl border space-y-1.5"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                    >
                      <img
                        src={hp.dataUrl}
                        alt={hp.label}
                        className="w-full h-24 object-cover rounded-xl"
                      />
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-extrabold truncate">{hp.label}</span>
                        <button
                          type="button"
                          aria-label={`Διαγραφή ${hp.label}`}
                          onClick={() =>
                            onUpdate({
                              homePhotos: profile.homePhotos.filter((x) => x.id !== hp.id),
                            })
                          }
                          className="p-1 cursor-pointer"
                          style={{ color: 'var(--status-alert)' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Navigation Footer — Motor-accessible 80px primary CTA */}
      <div className="flex items-center gap-3 pt-2">
        {(stageIdx > 0 || onBackToVersion) && (
          <button
            type="button"
            onClick={goBack}
            className="min-h-[80px] px-5 rounded-[24px] border-2 text-base font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <ChevronLeft className="w-5 h-5" />
            <span>{stageIdx === 0 ? 'Version' : 'Πίσω'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => void goNext()}
          className="flex-1 min-h-[80px] px-6 rounded-[24px] text-lg font-extrabold font-display inline-flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.99]"
          style={{
            backgroundColor: 'var(--accent-primary)',
            color: 'var(--accent-text)',
          }}
        >
          <span>{stageIdx === STAGE_ORDER.length - 1 ? 'Ολοκλήρωση & Αρχή' : 'Συνέχεια'}</span>
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}
