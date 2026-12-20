import { useState } from 'react';
import {
  Check,
  ShieldCheck,
  Trash2,
  Info,
  RotateCcw,
  Lock,
  Camera,
  Mic,
  HardDrive,
  Cloud,
  Sparkles,
  UserCheck,
  FileText,
} from 'lucide-react';
import {
  DEFAULT_HFA_ELIGIBLE_FIELDS,
  type AccessibilityProfile,
  type HfaAdaptiveField,
} from '../types/accessibility';
import { eraseHfaProfile } from '../utils/hfaClient';
import { PrivacyPolicyModal } from './PrivacyPolicyModal';

interface PrivacyDataViewProps {
  profile: AccessibilityProfile;
  onUpdate: (patch: Partial<AccessibilityProfile>) => void;
  onClearSessionData: () => void;
  onResetAll: () => void;
  onDone: () => void;
}

const ACTUAL_PERMISSION_BEHAVIOR = [
  {
    icon: Camera,
    title: 'Κάμερα, φωτογραφίες & αρχεία μόνο με επιλογή σου',
    detail:
      'Η εφαρμογή δεν ανοίγει ποτέ την κάμερα ούτε διαβάζει αρχεία στο παρασκήνιο. Πρόσβαση ζητείται από τον browser μόνο όταν πατήσεις εσύ λήψη ή επισύναψη.',
  },
  {
    icon: Mic,
    title: 'Μικρόφωνο ενεργό μόνο όσο μιλάς',
    detail:
      'Η υπαγόρευση χρησιμοποιεί πρώτα την ενσωματωμένη αναγνώριση φωνής του browser. Μόνο αν δεν υποστηρίζεται, στέλνεται το ηχητικό απόσπασμα για απομαγνητοφώνηση.',
  },
  {
    icon: HardDrive,
    title: 'Τι αποθηκεύεται τοπικά στον browser σου',
    detail:
      'Ρυθμίσεις προσβασιμότητας, λίστα εργασιών, σχόλια γνώμης, προαιρετικό πακέτο δικών σου συμβόλων .svg (IndexedDB) και προσωρινή cache απαντήσεων AI (έως 24 ώρες). Το προαιρετικό προφίλ μένει μόνο στη συνεδρία (sessionStorage) αν το Remember me είναι κλειστό.',
  },
  {
    icon: Cloud,
    title: 'Τι στέλνεται για επεξεργασία AI (εκτός Local-Only)',
    detail:
      'Όταν ζητάς ανάλυση (βήματα, κάρτες μελέτης, πρόγραμμα, Buddy), το κείμενο ή η εικόνα που μοιράζεσαι προωθείται στο Google Gemini API μέσω του διακομιστή (προσωρινή RAM cache έως 30 λεπτά, χωρίς βάση δεδομένων).',
  },
];

const HFA_FIELD_LABELS: Array<{ id: HfaAdaptiveField; label: string }> = [
  { id: 'languageLevel', label: 'Επίπεδο γλώσσας (καθαρή / πολύ απλή)' },
  { id: 'includeExamples', label: 'Παραδείγματα στις εξηγήσεις' },
  { id: 'includeGlossary', label: 'Γλωσσάρι δύσκολων όρων' },
  { id: 'highlightKeyConcepts', label: 'Επισήμανση βασικών εννοιών' },
  { id: 'avoidDoubleNegatives', label: 'Αποφυγή διπλών αρνήσεων' },
  { id: 'literalLanguage', label: 'Κυριολεκτική διατύπωση' },
];

export function PrivacyDataView({
  profile,
  onUpdate,
  onClearSessionData,
  onResetAll,
  onDone,
}: PrivacyDataViewProps) {
  const [showDataDetails, setShowDataDetails] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [erasingHfa, setErasingHfa] = useState(false);
  const [privacyPolicyOpen, setPrivacyPolicyOpen] = useState(false);

  const toggleHfaField = (field: HfaAdaptiveField) => {
    const current = profile.hfaEligibleFields || DEFAULT_HFA_ELIGIBLE_FIELDS;
    const next = current.includes(field)
      ? current.filter((item) => item !== field)
      : [...current, field];
    onUpdate({ hfaEligibleFields: next });
  };

  const handleEraseHfaServerData = async () => {
    setErasingHfa(true);
    try {
      const result = await eraseHfaProfile();
      onUpdate({ hfaLearningConsent: false, hfaRawTextConsent: false });
      setStatusMessage(
        result.erasedOnServer
          ? 'Διαγράφηκαν όλα τα ψευδωνυμοποιημένα δεδομένα HFA-Safe στον διακομιστή και απενεργοποιήθηκε η συγκατάθεση.'
          : 'Η συγκατάθεση HFA-Safe απενεργοποιήθηκε και δεν υπήρχαν ενεργά δεδομένα συνεδρίας στον διακομιστή.'
      );
      window.setTimeout(() => setStatusMessage(null), 4200);
    } finally {
      setErasingHfa(false);
    }
  };

  const handleClearSession = () => {
    onClearSessionData();
    setStatusMessage(
      'Διαγράφηκαν η τοπική λίστα εργασιών, τα τοπικά σύμβολα .svg, η τοπική cache AI, τα σχόλια και οι τοπικές αναφορές.'
    );
    window.setTimeout(() => setStatusMessage(null), 3600);
  };

  const handleSave = () => {
    setStatusMessage('Οι προτιμήσεις απορρήτου αποθηκεύτηκαν.');
    window.setTimeout(() => {
      onDone();
    }, 650);
  };

  return (
    <div className="max-w-xl mx-auto px-5 pt-2 pb-10 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1
          className="text-3xl font-extrabold tracking-tight font-display"
          style={{ color: 'var(--brand-ink)' }}
        >
          Απόρρητο & Δεδομένα
        </h1>
        <button
          type="button"
          onClick={() => setPrivacyPolicyOpen(true)}
          className="min-h-[44px] px-4 py-2 rounded-full border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            color: 'var(--brand-ink)',
          }}
        >
          <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Πολιτική Απορρήτου (Προσχέδιο)</span>
        </button>
      </div>

      {/* Card 1: Accurate Behavior of Permissions & Storage (Factual, no fake toggles) */}
      <section
        className="p-5 rounded-[28px] border space-y-3.5 shadow-sm"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 shrink-0" style={{ color: 'var(--tile-guide-sub)' }} aria-hidden="true" />
          <h2 className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
            Πώς λειτουργούν πραγματικά οι άδειες & τα δεδομένα
          </h2>
        </div>

        <ul className="space-y-2.5">
          {ACTUAL_PERMISSION_BEHAVIOR.map((item) => {
            const Icon = item.icon;
            return (
              <li
                key={item.title}
                className="p-3.5 rounded-[18px] border flex items-start gap-3"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--tile-guide-bg)',
                    color: 'var(--tile-guide-sub)',
                  }}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <div className="space-y-0.5 min-w-0">
                  <div className="text-sm font-extrabold font-display" style={{ color: 'var(--text-primary)' }}>
                    {item.title}
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {item.detail}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Card 2: Real Controls — Local-Only Mode & Data Deletion */}
      <section
        className="p-5 rounded-[28px] border space-y-4 shadow-sm"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center gap-2">
          <Lock className="w-5 h-5 shrink-0" style={{ color: 'var(--brand-ink)' }} aria-hidden="true" />
          <h2 className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
            Έλεγχος Δεδομένων & Λειτουργία Χωρίς Cloud
          </h2>
        </div>

        {/* Working Local-Only Mode Toggle (genuinely enforced in apiClient & voiceover) */}
        <button
          type="button"
          onClick={() => {
            const nextLocalOnly = !profile.localOnlyMode;
            onUpdate({
              localOnlyMode: nextLocalOnly,
              ...(nextLocalOnly ? { hfaLearningConsent: false, hfaRawTextConsent: false } : {}),
            });
          }}
          aria-pressed={profile.localOnlyMode}
          className="w-full min-h-[56px] p-4 rounded-[20px] border-2 flex items-start gap-3 text-left cursor-pointer transition-colors"
          style={{
            backgroundColor: profile.localOnlyMode ? 'var(--tile-study-bg)' : 'var(--bg-subtle)',
            borderColor: profile.localOnlyMode ? 'var(--tile-study-sub)' : 'var(--border-hairline)',
          }}
        >
          <span
            aria-hidden="true"
            className="mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0"
            style={{
              backgroundColor: profile.localOnlyMode ? 'var(--tile-study-sub)' : 'var(--bg-surface)',
              borderColor: profile.localOnlyMode ? 'var(--tile-study-sub)' : 'var(--border-strong)',
              color: '#ffffff',
            }}
          >
            {profile.localOnlyMode && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
          </span>
          <div className="space-y-0.5">
            <div className="text-sm font-extrabold font-display" style={{ color: 'var(--text-primary)' }}>
              Λειτουργία μόνο τοπικά (μπλοκάρει όλα τα αιτήματα AI)
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {profile.localOnlyMode
                ? 'Ενεργή: Κάθε κλήση προς cloud AI και server TTS μπλοκάρεται. Λειτουργούν κανονικά τα τοπικά εργαλεία (Λίστα, Χρονόμετρο, Brown/Pink Noise, Ρυθμίσεις, Έλεγχος Χρώματος).'
                : 'Όταν ενεργοποιηθεί, διακόπτει αμέσως κάθε αποστολή δεδομένων προς cloud AI ή εξωτερική σύνθεση ομιλίας.'}
            </p>
          </div>
        </button>

        {/* Card 2b: Explicit Opt-in @mitosteam/hfa-safe Personalization Governance */}
        <div
          className="p-4 rounded-[22px] border space-y-3.5"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-start gap-2.5">
            <Sparkles
              className="w-5 h-5 shrink-0 mt-0.5"
              style={{ color: 'var(--tile-guide-sub)' }}
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
                Ασφαλής Εξατομίκευση με Συναίνεση (HFA-Safe)
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Προαιρετική καταγραφή μόνο ψευδωνυμοποιημένων σημάτων αποτελεσμάτων (χωρίς κείμενα,
                φωτογραφίες, λίστα εργασιών ή απαντήσεις ερωτηματολογίου). Κάθε βελτίωση αξιολογείται
                στατιστικά και ενεργοποιείται αποκλειστικά με ανθρώπινο έλεγχο (shadow, canary,
                rollback) — ποτέ αυτόματα.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={profile.localOnlyMode}
            onClick={() => {
              const nextConsent = !profile.hfaLearningConsent;
              onUpdate({
                hfaLearningConsent: nextConsent,
                ...(!nextConsent ? { hfaRawTextConsent: false } : {}),
              });
            }}
            aria-pressed={profile.hfaLearningConsent && !profile.localOnlyMode}
            className="w-full min-h-[52px] p-3.5 rounded-[18px] border-2 flex items-start gap-3 text-left cursor-pointer transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
            style={{
              backgroundColor:
                profile.hfaLearningConsent && !profile.localOnlyMode
                  ? 'var(--tile-guide-bg)'
                  : 'var(--bg-surface)',
              borderColor:
                profile.hfaLearningConsent && !profile.localOnlyMode
                  ? 'var(--tile-guide-sub)'
                  : 'var(--border-hairline)',
            }}
          >
            <span
              aria-hidden="true"
              className="mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0"
              style={{
                backgroundColor:
                  profile.hfaLearningConsent && !profile.localOnlyMode
                    ? 'var(--tile-guide-sub)'
                    : 'var(--bg-surface)',
                borderColor:
                  profile.hfaLearningConsent && !profile.localOnlyMode
                    ? 'var(--tile-guide-sub)'
                    : 'var(--border-strong)',
                color: '#ffffff',
              }}
            >
              {profile.hfaLearningConsent && !profile.localOnlyMode && (
                <Check className="w-3.5 h-3.5" strokeWidth={3} />
              )}
            </span>
            <div className="space-y-0.5">
              <div className="text-xs sm:text-sm font-extrabold font-display" style={{ color: 'var(--text-primary)' }}>
                Συγκατάθεση για ψευδωνυμοποιημένα σήματα βελτίωσης (HFA-Safe)
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {profile.localOnlyMode
                  ? 'Μη διαθέσιμο όσο είναι ενεργή η «Λειτουργία μόνο τοπικά».'
                  : 'Ανεξάρτητη από το ερωτηματολόγιο εξατομίκευσης. Μπορείς να την ανακαλέσεις ανά πάσα στιγμή.'}
              </p>
            </div>
          </button>

          {profile.hfaLearningConsent && !profile.localOnlyMode && (
            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={() => onUpdate({ hfaRawTextConsent: !profile.hfaRawTextConsent })}
                aria-pressed={profile.hfaRawTextConsent}
                className="w-full min-h-[48px] p-3 rounded-[16px] border flex items-start gap-2.5 text-left cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: profile.hfaRawTextConsent
                    ? 'var(--tile-guide-sub)'
                    : 'var(--border-hairline)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: profile.hfaRawTextConsent
                      ? 'var(--tile-guide-sub)'
                      : 'var(--bg-surface)',
                    borderColor: profile.hfaRawTextConsent
                      ? 'var(--tile-guide-sub)'
                      : 'var(--border-strong)',
                    color: '#ffffff',
                  }}
                >
                  {profile.hfaRawTextConsent && <Check className="w-3 h-3" strokeWidth={3} />}
                </span>
                <div className="space-y-0.5">
                  <div className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Ξεχωριστή άδεια για κρυπτογραφημένα σχόλια γνώμης
                  </div>
                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Αποθηκεύει τα ελεύθερα σχόλια γνώμης μόνο αν ο διακομιστής διαθέτει κλειδί
                    κρυπτογράφησης AES-256-GCM.
                  </p>
                </div>
              </button>

              <div className="space-y-2">
                <div
                  className="text-xs font-extrabold flex items-center gap-1.5"
                  style={{ color: 'var(--brand-ink)' }}
                >
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Επιτρεπόμενα πεδία προσαρμογής (μόνο εγκεκριμένοι κανόνες):</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {HFA_FIELD_LABELS.map((field) => {
                    const checked = (profile.hfaEligibleFields || DEFAULT_HFA_ELIGIBLE_FIELDS).includes(
                      field.id
                    );
                    return (
                      <button
                        key={field.id}
                        type="button"
                        onClick={() => toggleHfaField(field.id)}
                        aria-pressed={checked}
                        className="min-h-[44px] px-3 py-2 rounded-[14px] border flex items-center gap-2 text-left text-xs font-bold cursor-pointer"
                        style={{
                          backgroundColor: checked ? 'var(--bg-surface)' : 'transparent',
                          borderColor: checked ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: checked ? 'var(--tile-guide-sub)' : 'var(--bg-surface)',
                            borderColor: checked ? 'var(--tile-guide-sub)' : 'var(--border-strong)',
                            color: '#ffffff',
                          }}
                        >
                          {checked && <Check className="w-3 h-3" strokeWidth={3} />}
                        </span>
                        <span className="leading-snug">{field.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={erasingHfa}
            onClick={() => void handleEraseHfaServerData()}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-full border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {erasingHfa
                ? 'Διαγραφή δεδομένων HFA-Safe...'
                : 'Διαγραφή ψευδωνυμοποιημένου ιστορικού HFA στον διακομιστή'}
            </span>
          </button>
        </div>

        {/* Two Side-by-Side Action Pills (>= 44px height) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleClearSession}
            className="py-3 px-4 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[46px]"
            style={{
              backgroundColor: 'var(--tile-todo-bg)',
              color: 'var(--tile-todo-sub)',
            }}
          >
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Καθαρισμός Τοπικών Δεδομένων</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDataDetails((v) => !v)}
            aria-expanded={showDataDetails}
            className="py-3 px-4 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[46px]"
            style={{
              backgroundColor: 'var(--tile-study-bg)',
              color: 'var(--tile-study-sub)',
            }}
          >
            <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Αναλυτικά τι στέλνεται</span>
          </button>
        </div>

        {/* Expandable Honest Transparency Breakdown */}
        {showDataDetails && (
          <div
            className="p-4 rounded-[20px] text-xs leading-relaxed space-y-2 border"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            <div className="font-extrabold text-sm" style={{ color: 'var(--brand-ink)' }}>
              Πραγματική ροή δεδομένων στην εφαρμογή
            </div>
            <ul className="list-disc pl-4 space-y-1.5">
              <li>
                <strong>Αιτήματα AI:</strong> Όταν πατάς ανάλυση, στέλνονται στον διακομιστή και στο
                Google Gemini API το κείμενο/εικόνα/PDF που επέλεξες, οι λειτουργικές ρυθμίσεις
                (π.χ. απλή γλώσσα, μικρά βήματα), η προαιρετική περιγραφή ιδιότητας και — μόνο αν
                έχεις δώσει συγκατάθεση — οι απαντήσεις του ερωτηματολογίου.
              </li>
              <li>
                <strong>Cache & μη αποθήκευση σε βάση:</strong> Δεν υπάρχει κεντρική βάση δεδομένων
                χρηστών. Ο διακομιστής κρατά μόνο προσωρινή cache στη μνήμη RAM έως 30 λεπτά για
                αποφυγή διπλών κλήσεων AI, ενώ ο browser σου κρατά τοπική cache έως 24 ώρες.
              </li>
              <li>
                <strong>Φωνητική ανάγνωση & ήχοι:</strong> Τα Brown/Pink Noise και το ξυπνητήρι
                χρονομέτρου παράγονται 100% τοπικά στον browser. Η φωνητική ανάγνωση κουμπιών
                χρησιμοποιεί σύνθεση ελληνικού ήχου στον διακομιστή (εκτός αν ενεργοποιήσεις τη
                «Λειτουργία μόνο τοπικά»).
              </li>
              <li>
                <strong>Σύμβολα AAC (ARASAAC &amp; Mulberry):</strong> Όταν είναι ενεργά τα σύμβολα
                AAC (και κλειστή η «Λειτουργία μόνο τοπικά»), στέλνονται μόνο μεμονωμένες ελληνικές
                λέξεις-κλειδιά μέσω του διακομιστή προς τα ανοιχτά αποθετήρια ARASAAC (CC BY-NC-SA)
                ή Mulberry Symbols SVG (CC BY-SA), χωρίς προσωπικά δεδομένα ή κατανάλωση AI tokens.
              </li>
              <li>
                <strong>Ασφαλής εξατομίκευση (HFA-Safe):</strong> Ενεργοποιείται μόνο με τη δική
                σου ρητή συγκατάθεση (προεπιλογή: κλειστή). Καταγράφει αποκλειστικά
                ψευδωνυμοποιημένα σήματα αποτελεσμάτων και επιτρεπόμενες ρυθμίσεις παραγωγής, ποτέ
                κείμενο εργασιών, φωτογραφίες, δυσκολίες ή απαντήσεις ερωτηματολογίου, και
                διαγράφεται πλήρως στον διακομιστή με το κουμπί διαγραφής HFA.
              </li>
              <li>
                <strong>Μη ευαίσθητη χρήση:</strong> Απόφευγε να γράφεις ιατρικά δεδομένα, ΑΦΜ ή
                κωδικούς μέσα στα πεδία κειμένου που στέλνονται στο AI.
              </li>
            </ul>
          </div>
        )}

        {/* Non-diagnostic disclaimer */}
        <div
          className="p-3.5 rounded-[18px] text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          Σημείωση: Το mitos. είναι εργαλείο καθημερινής προσβασιμότητας και οργάνωσης. Δεν
          αποτελεί ιατρική συσκευή, δεν παρέχει διάγνωση ή θεραπεία και δεν υποκαθιστά επίσημη
          νομική ή ιατρική συμβουλή.
        </div>

        {/* Optional full reset (>= 44px targets) */}
        <div className="pt-1 flex justify-center">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold py-2 px-4 rounded-full cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Επαναφορά όλων & αρχικής ρύθμισης</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  onResetAll();
                }}
                className="min-h-[44px] px-4 py-2 rounded-full text-xs font-extrabold cursor-pointer"
                style={{
                  backgroundColor: 'var(--status-alert-bg)',
                  color: 'var(--status-alert)',
                }}
              >
                Ναι, διαγραφή όλων
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[44px] px-4 py-2 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                Ακύρωση
              </button>
            </div>
          )}
        </div>
      </section>

      {statusMessage && (
        <div
          role="status"
          className="p-3.5 rounded-2xl text-xs sm:text-sm font-bold text-center"
          style={{
            backgroundColor: 'var(--tile-guide-bg)',
            color: 'var(--tile-guide-sub)',
          }}
        >
          {statusMessage}
        </div>
      )}

      {/* Deep Plum Save Privacy Preferences CTA */}
      <button
        type="button"
        onClick={handleSave}
        className="w-full py-4 px-6 rounded-full text-base font-extrabold font-display cursor-pointer min-h-[54px] shadow-sm transition-transform active:scale-[0.99]"
        style={{
          backgroundColor: 'var(--accent-primary)',
          color: 'var(--accent-text)',
        }}
      >
        Αποθήκευση Προτιμήσεων Απορρήτου
      </button>

      <PrivacyPolicyModal open={privacyPolicyOpen} onClose={() => setPrivacyPolicyOpen(false)} />
    </div>
  );
}
