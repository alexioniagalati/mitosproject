import { useMemo, useRef, useState } from 'react';
import {
  Shield,
  Lock,
  MapPin,
  PhoneCall,
  Pill,
  QrCode,
  Plus,
  Trash2,
  Heart,
  Printer,
  BellRing,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  Image as ImageIcon,
  RefreshCw,
} from 'lucide-react';
import type {
  AccessibilityProfile,
  BuddyReaction,
  CaregiverNotification,
  CaregiverShareLevel,
  LocationTrackingMode,
  MedicationItem,
  MitosMode,
  SosContact,
} from '../types/accessibility';
import {
  MITOS_MODE_LIST,
  MITOS_MODES,
  isAutonomousAdultMode,
} from '../utils/mitosModes';
import {
  buildPairingQrMatrix,
  exportScheduleToA4Pdf,
  generateSixDigitPairCode,
  hashPin,
  syncService,
} from '../utils/syncService';

interface CaregiverDashboardViewProps {
  profile: AccessibilityProfile;
  isPinUnlocked: boolean;
  onRequestPinUnlock: (reason: string, onUnlocked: () => void) => void;
  onUpdateProfile: (patch: Partial<AccessibilityProfile>) => void;
  onSetBuddyReaction: (reaction: BuddyReaction) => void;
  onTriggerAutoSosPopup: (notification: CaregiverNotification) => void;
}

export function CaregiverDashboardView({
  profile,
  isPinUnlocked,
  onRequestPinUnlock,
  onUpdateProfile,
  onSetBuddyReaction,
  onTriggerAutoSosPopup,
}: CaregiverDashboardViewProps) {
  const isAutonomousAdult = isAutonomousAdultMode(
    profile.mode,
    profile.caregiver.isMinorOrVulnerable
  );
  const needsPinForAdmin = Boolean(profile.caregiver.pinHash) && !isPinUnlocked;
  const needsPinForLocation = !isAutonomousAdult && needsPinForAdmin;

  const [newPin, setNewPin] = useState('');
  const [sosName, setSosName] = useState('');
  const [sosPhone, setSosPhone] = useState('');
  const [sosRel, setSosRel] = useState('');
  const [medName, setMedName] = useState('');
  const [medTime, setMedTime] = useState('');
  const [medPhoto, setMedPhoto] = useState<string | undefined>(undefined);
  const [homePhotoLabel, setHomePhotoLabel] = useState('');
  const [homePhotoUrl, setHomePhotoUrl] = useState<string | undefined>(undefined);
  const [subjectDraft, setSubjectDraft] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);

  const medFileRef = useRef<HTMLInputElement | null>(null);
  const homeFileRef = useRef<HTMLInputElement | null>(null);

  const qrMatrix = useMemo(() => {
    if (!profile.caregiver.pairCode) return null;
    return buildPairingQrMatrix(profile.caregiver.pairCode);
  }, [profile.caregiver.pairCode]);

  const showStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3500);
  };

  const guardAdmin = (reason: string, fn: () => void) => {
    if (needsPinForAdmin) {
      onRequestPinUnlock(reason, fn);
      return;
    }
    fn();
  };

  const handleLocationModeChange = (nextMode: LocationTrackingMode) => {
    const apply = () => {
      const modeLabels: Record<LocationTrackingMode, string> = {
        off: 'Απενεργοποιημένη',
        sos_inactivity: 'Μόνο σε SOS ή αδράνεια',
        live: 'Ζωντανή κοινοποίηση',
      };
      const neutralNotice: CaregiverNotification = {
        id: `loc-${Date.now()}`,
        type: 'location_change',
        message: `Η ρύθμιση τοποθεσίας ενημερώθηκε σε: ${modeLabels[nextMode]}.`,
        createdAt: new Date().toISOString(),
      };
      onUpdateProfile({
        caregiver: {
          ...profile.caregiver,
          locationMode: nextMode,
          locationDisclosureAccepted: true,
          notifications: [neutralNotice, ...profile.caregiver.notifications].slice(0, 25),
        },
      });
      showStatus(`Η τοποθεσία ορίστηκε σε «${modeLabels[nextMode]}» (στάλθηκε ουδέτερη ενημέρωση).`);
    };

    if (needsPinForLocation) {
      onRequestPinUnlock('Ρυθμίσεις τοποθεσίας (προφίλ ανηλίκου / ευάλωτου ατόμου)', apply);
    } else {
      apply();
    }
  };

  const handleShareLevelChange = (nextLevel: CaregiverShareLevel) => {
    onUpdateProfile({
      caregiver: {
        ...profile.caregiver,
        shareLevel: nextLevel,
      },
    });
    showStatus(
      nextLevel === 'full'
        ? 'Ο φροντιστής βλέπει πλήρη εικόνα προγράμματος.'
        : 'Ο φροντιστής βλέπει μόνο τα απολύτως απαραίτητα (φάρμακα & SOS).'
    );
  };

  const handleCaptureRealLocation = () => {
    setGeoBusy(true);
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          onUpdateProfile({
            caregiver: {
              ...profile.caregiver,
              lastLocation: {
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
                accuracyMeters: Math.round(pos.coords.accuracy),
                updatedAt: new Date().toISOString(),
                label: 'Τρέχουσα θέση συσκευής',
              },
            },
          });
          setGeoBusy(false);
          showStatus('Η τοποθεσία ενημερώθηκε επιτυχώς.');
        },
        () => {
          // Graceful fallback snapshot if browser denies geolocation in iframe
          onUpdateProfile({
            caregiver: {
              ...profile.caregiver,
              lastLocation: {
                lat: 37.9838,
                lng: 23.7275,
                accuracyMeters: 35,
                updatedAt: new Date().toISOString(),
                label: 'Ενδεικτική τοποθεσία (Αθήνα)',
              },
            },
          });
          setGeoBusy(false);
          showStatus('Αποθηκεύτηκε σημείο αναφοράς (η συσκευή δεν παραχώρησε GPS).');
        },
        { timeout: 5000 }
      );
    } else {
      setGeoBusy(false);
    }
  };

  const handleSavePin = () => {
    if (newPin.length !== 4) return;
    guardAdmin('Αλλαγή 4-ψήφιου PIN', () => {
      void hashPin(newPin).then((pinHash) => {
        onUpdateProfile({
          caregiver: {
            ...profile.caregiver,
            enabled: true,
            pinHash,
          },
        });
        setNewPin('');
        showStatus('Το 4-ψήφιο PIN αποθηκεύτηκε με ασφαλή κρυπτογράφηση.');
      });
    });
  };

  const handleGeneratePairCode = () => {
    guardAdmin('Δημιουργία 6-ψήφιου κωδικού σύζευξης', () => {
      const code = generateSixDigitPairCode();
      const updatedCaregiver = {
        ...profile.caregiver,
        enabled: true,
        isPaired: true,
        pairCode: code,
      };
      const updatedProfile: AccessibilityProfile = {
        ...profile,
        caregiver: updatedCaregiver,
      };
      onUpdateProfile({ caregiver: updatedCaregiver });
      void syncService.publishPairCode(code, {
        pairCode: code,
        caregiverUsername: profile.account?.identifier || 'Φροντιστής',
        updatedAt: new Date().toISOString(),
        profile: updatedProfile,
      });
      showStatus(`Δημιουργήθηκε ο κωδικός σύζευξης ${code} και είναι έτοιμος για χρήση.`);
    });
  };

  const handleAddSosContact = () => {
    if (!sosName.trim() || !sosPhone.trim()) return;
    guardAdmin('Προσθήκη επαφής SOS', () => {
      const contact: SosContact = {
        id: `sos-${Date.now()}`,
        name: sosName.trim(),
        phone: sosPhone.trim(),
        relation: sosRel.trim() || 'Φροντιστής',
      };
      onUpdateProfile({
        caregiver: {
          ...profile.caregiver,
          sosContacts: [...profile.caregiver.sosContacts, contact],
        },
      });
      setSosName('');
      setSosPhone('');
      setSosRel('');
      showStatus('Η επαφή SOS προστέθηκε.');
    });
  };

  const handleAddMedication = () => {
    if (!medName.trim()) return;
    guardAdmin('Προσθήκη κρίσιμου φαρμάκου', () => {
      const item: MedicationItem = {
        id: `med-${Date.now()}`,
        name: medName.trim(),
        timeOrContext: medTime.trim() || 'Καθημερινά',
        photoDataUrl: medPhoto,
        priority: 'CRITICAL',
        takenDates: [],
      };
      onUpdateProfile({
        takesMedications: true,
        medications: [...profile.medications, item],
      });
      setMedName('');
      setMedTime('');
      setMedPhoto(undefined);
      showStatus('Το κρίσιμο φάρμακο προστέθηκε.');
    });
  };

  const handleAddHomePhoto = () => {
    if (!homePhotoLabel.trim() || !homePhotoUrl) return;
    guardAdmin('Προσθήκη φωτογραφίας σπιτιού', () => {
      onUpdateProfile({
        homePhotos: [
          ...profile.homePhotos,
          {
            id: `hp-${Date.now()}`,
            label: homePhotoLabel.trim(),
            dataUrl: homePhotoUrl,
            createdAt: new Date().toISOString(),
          },
        ],
      });
      setHomePhotoLabel('');
      setHomePhotoUrl(undefined);
      showStatus('Η φωτογραφία σπιτιού αποθηκεύτηκε τοπικά.');
    });
  };

  const handleSendPraise = () => {
    onSetBuddyReaction('happy');
    const praise: CaregiverNotification = {
      id: `praise-${Date.now()}`,
      type: 'praise',
      message: 'Μπράβο σου! Ο φροντιστής σου έστειλε ένα μεγάλο μπράβο στον Buddy!',
      createdAt: new Date().toISOString(),
    };
    onUpdateProfile({
      caregiver: {
        ...profile.caregiver,
        notifications: [praise, ...profile.caregiver.notifications].slice(0, 25),
      },
    });
    showStatus('Στάλθηκε «Μπράβο!» στον Buddy.');
  };

  const handleSimulateInactivitySos = () => {
    const alert: CaregiverNotification = {
      id: `inact-${Date.now()}`,
      type: 'inactivity_sos',
      message: `Παρατεταμένη αδράνεια (${profile.caregiver.inactivityThresholdMinutes} λεπτά) ή αναπάντητη υπενθύμιση κρίσιμου φαρμάκου. Ελέγξτε άμεσα τον χρήστη.`,
      createdAt: new Date().toISOString(),
      location:
        profile.caregiver.locationMode !== 'off'
          ? profile.caregiver.lastLocation || {
              lat: 37.9838,
              lng: 23.7275,
              updatedAt: new Date().toISOString(),
              label: 'Τελευταία γνωστή θέση',
            }
          : undefined,
    };
    onUpdateProfile({
      caregiver: {
        ...profile.caregiver,
        notifications: [alert, ...profile.caregiver.notifications].slice(0, 25),
      },
    });
    onTriggerAutoSosPopup(alert);
  };

  const readImageFile = (file: File | undefined, cb: (url: string) => void) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') cb(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-5 pt-2 pb-12 space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
            Φροντιστής, Ασφάλεια & Τοποθεσία
          </h1>
          <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Διαφανείς ρυθμίσεις GDPR, κλείδωμα PIN, SOS & κοινό πρόγραμμα μελέτης.
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportScheduleToA4Pdf(profile)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-extrabold border cursor-pointer min-h-[44px]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--brand-ink)',
          }}
        >
          <Printer className="w-4 h-4" />
          <span>A4 PDF</span>
        </button>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="p-3.5 rounded-2xl border text-sm font-bold flex items-center gap-2"
          style={{
            backgroundColor: 'var(--tile-guide-bg)',
            borderColor: 'var(--tile-guide-sub)',
            color: 'var(--tile-guide-sub)',
          }}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* SECTION A: Ethical & Transparent GDPR Location + Share Level (UNLOCKED for autonomous adults!) */}
      <section
        className="p-5 rounded-[26px] border space-y-4 shadow-xs"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-emerald-600 shrink-0" />
            <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
              Τοποθεσία & Διαφάνεια (GDPR)
            </h2>
          </div>
          {!isAutonomousAdult && needsPinForLocation && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-900">
              <Lock className="w-3 h-3" /> PIN
            </span>
          )}
        </div>

        <div
          className="p-3.5 rounded-2xl text-xs font-semibold leading-relaxed"
          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
        >
          Η κοινοποίηση τοποθεσίας λειτουργεί <strong>μόνο</strong> όταν υπάρχει σύζευξη με φροντιστή και εμφανίζει πάντα διακριτική ένδειξη στην οθόνη.{' '}
          {isAutonomousAdult
            ? 'Ως αυτόνομος ενήλικας έχεις τον πλήρη έλεγχο χωρίς PIN — κάθε αλλαγή στέλνει απλά μια ουδέτερη ενημέρωση στον φροντιστή.'
            : 'Για προφίλ ανηλίκου ή ευάλωτου ατόμου η αλλαγή προστατεύεται με το 4-ψήφιο PIN φροντιστή.'}
        </div>

        <div className="space-y-2">
          {(
            [
              {
                id: 'off' as const,
                title: 'Απενεργοποιημένη',
                desc: 'Δεν κοινοποιείται καμία τοποθεσία.',
              },
              {
                id: 'sos_inactivity' as const,
                title: 'Μόνο σε SOS ή αδράνεια (Προτεινόμενο)',
                desc: 'Κοινοποιείται μόνο αν πατηθεί SOS ή σε παρατεταμένη αδράνεια.',
              },
              {
                id: 'live' as const,
                title: 'Ζωντανή κοινοποίηση',
                desc: 'Ο φροντιστής βλέπει την τελευταία ενημέρωση χάρτη στην ενότητα «Τοποθεσία».',
              },
            ] as const
          ).map((opt) => {
            const active = profile.caregiver.locationMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleLocationModeChange(opt.id)}
                className="w-full p-3.5 rounded-2xl border-2 text-left cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                  borderColor: active ? 'var(--tile-guide-sub)' : 'transparent',
                }}
              >
                <div className="font-extrabold text-sm" style={{ color: 'var(--brand-ink)' }}>
                  {opt.title}
                </div>
                <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {opt.desc}
                </div>
              </button>
            );
          })}
        </div>

        {/* Share Level for autonomous adults */}
        {isAutonomousAdult && (
          <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="text-sm font-extrabold" style={{ color: 'var(--brand-ink)' }}>
              Επίπεδο Κοινοποίησης στον Φροντιστή
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleShareLevelChange('essentials_only')}
                className="p-3 rounded-2xl border-2 text-left text-xs font-extrabold cursor-pointer"
                style={{
                  backgroundColor:
                    profile.caregiver.shareLevel === 'essentials_only'
                      ? 'var(--tile-guide-bg)'
                      : 'var(--bg-subtle)',
                  borderColor:
                    profile.caregiver.shareLevel === 'essentials_only'
                      ? 'var(--tile-guide-sub)'
                      : 'transparent',
                }}
              >
                Μόνο τα απαραίτητα (Φάρμακα & SOS)
              </button>
              <button
                type="button"
                onClick={() => handleShareLevelChange('full')}
                className="p-3 rounded-2xl border-2 text-left text-xs font-extrabold cursor-pointer"
                style={{
                  backgroundColor:
                    profile.caregiver.shareLevel === 'full'
                      ? 'var(--tile-guide-bg)'
                      : 'var(--bg-subtle)',
                  borderColor:
                    profile.caregiver.shareLevel === 'full'
                      ? 'var(--tile-guide-sub)'
                      : 'transparent',
                }}
              >
                Πλήρης πρόσβαση προγράμματος
              </button>
            </div>
          </div>
        )}

        {/* Caregiver «Τοποθεσία» Map Preview & Last Update */}
        {profile.caregiver.locationMode !== 'off' && (
          <div
            className="p-4 rounded-2xl border space-y-3"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                Χάρτης & Τελευταία Ενημέρωση
              </span>
              <button
                type="button"
                onClick={handleCaptureRealLocation}
                disabled={geoBusy}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${geoBusy ? 'animate-spin' : ''}`} />
                <span>Ανανέωση θέσης</span>
              </button>
            </div>

            {/* Clean Offline SVG Radar Map Pin Preview */}
            <div className="relative h-36 rounded-2xl overflow-hidden border bg-[#E8F3EE]" style={{ borderColor: 'var(--border-hairline)' }}>
              <svg viewBox="0 0 360 140" className="w-full h-full" aria-label="Προεπισκόπηση σημείου χάρτη">
                <path d="M0 40 L360 40 M0 95 L360 95 M90 0 L90 140 M220 0 L220 140 M300 0 L300 140" stroke="#CBE3D9" strokeWidth="3" />
                <path d="M0 110 Q140 50 360 80" fill="none" stroke="#A7D7C5" strokeWidth="8" />
                <circle cx="180" cy="70" r="28" fill="#10B981" fillOpacity="0.2" />
                <circle cx="180" cy="70" r="10" fill="#059669" stroke="#FFFFFF" strokeWidth="3" />
              </svg>
              <div className="absolute bottom-2 left-2 right-2 px-3 py-1.5 rounded-xl bg-white/90 text-[#134E4A] text-[11px] font-bold flex items-center justify-between">
                <span>
                  {profile.caregiver.lastLocation
                    ? `${profile.caregiver.lastLocation.lat.toFixed(4)}, ${profile.caregiver.lastLocation.lng.toFixed(4)}`
                    : 'Δεν έχει ληφθεί ακόμα στίγμα'}
                </span>
                <span>
                  {profile.caregiver.lastLocation
                    ? new Date(profile.caregiver.lastLocation.updatedAt).toLocaleTimeString('el-GR')
                    : '—'}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* PIN Lock Banner for Admin Caregiver Sections */}
      {needsPinForAdmin && (
        <section
          className="p-5 rounded-[26px] border-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--accent-primary)' }}
        >
          <div className="flex items-center gap-3">
            <Lock className="w-6 h-6 shrink-0" style={{ color: 'var(--brand-ink)' }} />
            <div>
              <div className="font-extrabold text-base" style={{ color: 'var(--brand-ink)' }}>
                Ρυθμίσεις Κλειδωμένες με 4-ψήφιο PIN
              </div>
              <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Προστατεύονται: αλλαγή προφίλ/λειτουργίας, κρίσιμα φάρμακα, επαφές SOS, σύζευξη & πακέτα φωτογραφιών.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onRequestPinUnlock('Πίνακας Φροντιστή', () => showStatus('Ξεκλειδώθηκε ο πίνακας φροντιστή.'))}
            className="px-5 py-3 rounded-2xl text-sm font-extrabold cursor-pointer shrink-0 min-h-[48px]"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
          >
            Εισαγωγή PIN
          </button>
        </section>
      )}

      {/* SECTION B: Caregiver Praise & Auto-SOS Inactivity */}
      <section
        className="p-5 rounded-[26px] border space-y-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-2">
          <BellRing className="w-5 h-5" style={{ color: 'var(--brand-ink)' }} />
          <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
            Επιβράβευση & Auto-SOS Αδράνειας
          </h2>
        </div>

        <button
          type="button"
          onClick={handleSendPraise}
          className="w-full min-h-[64px] rounded-2xl font-extrabold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
          style={{ backgroundColor: '#FEF3C7', color: '#92400E', border: '2px solid #F59E0B' }}
        >
          <Heart className="w-5 h-5 fill-current" />
          <span>Στείλε «Μπράβο!» στον Buddy</span>
        </button>

        <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          <label className="block text-xs font-extrabold" style={{ color: 'var(--text-secondary)' }}>
            Όριο ειδοποίησης αδράνειας (Auto-SOS για κρίσιμα φάρμακα / παρατεταμένη απουσία):
          </label>
          <div className="flex flex-wrap gap-2">
            {[60, 120, 180, 360].map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() =>
                  guardAdmin('Αλλαγή ορίου αδράνειας', () =>
                    onUpdateProfile({
                      caregiver: { ...profile.caregiver, inactivityThresholdMinutes: mins },
                    })
                  )
                }
                className="px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer border"
                style={{
                  backgroundColor:
                    profile.caregiver.inactivityThresholdMinutes === mins
                      ? 'var(--tile-guide-bg)'
                      : 'var(--bg-subtle)',
                  borderColor:
                    profile.caregiver.inactivityThresholdMinutes === mins
                      ? 'var(--tile-guide-sub)'
                      : 'transparent',
                }}
              >
                {mins / 60} {mins === 60 ? 'ώρα' : 'ώρες'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleSimulateInactivitySos}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold bg-red-50 text-red-700 border border-red-300 cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Δοκιμή ειδοποίησης Auto-SOS αδράνειας</span>
          </button>
        </div>

        {profile.caregiver.notifications.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="text-xs font-extrabold" style={{ color: 'var(--text-secondary)' }}>
              Πρόσφατες ενημερώσεις φροντιστή
            </div>
            {profile.caregiver.notifications.slice(0, 5).map((n) => (
              <div
                key={n.id}
                className="p-3 rounded-xl text-xs font-semibold flex items-start justify-between gap-2"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <span>{n.message}</span>
                <span className="opacity-65 shrink-0 font-mono-tabular">
                  {new Date(n.createdAt).toLocaleTimeString('el-GR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SECTION C: Mode Switch, PIN Lock & 6-digit Pairing Code + QR */}
      <section
        className="p-5 rounded-[26px] border space-y-5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5" style={{ color: 'var(--brand-ink)' }} />
          <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
            Προφίλ, Κλείδωμα PIN & Σύζευξη (QR / 6-ψήφιος)
          </h2>
        </div>

        {/* Mode Switcher (PIN-protected) */}
        <div className="space-y-2">
          <label className="block text-xs font-extrabold" style={{ color: 'var(--text-secondary)' }}>
            Ενεργή Λειτουργία ({MITOS_MODES[profile.mode].label}):
          </label>
          <div className="grid grid-cols-2 gap-2">
            {MITOS_MODE_LIST.map((m) => {
              const active = profile.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    guardAdmin('Αλλαγή λειτουργίας προφίλ', () => {
                      onUpdateProfile({
                        mode: m.id as MitosMode,
                        caregiver: {
                          ...profile.caregiver,
                          isMinorOrVulnerable: m.isMinorByDefault,
                        },
                      });
                      showStatus(`Η λειτουργία άλλαξε σε «${m.label}».`);
                    })
                  }
                  className="p-3 rounded-xl border-2 text-left text-xs font-extrabold cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                    borderColor: active ? 'var(--tile-guide-sub)' : 'transparent',
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4-digit PIN setup */}
        <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="text-xs font-extrabold" style={{ color: 'var(--text-secondary)' }}>
            {profile.caregiver.pinHash ? 'Αλλαγή 4-ψήφιου PIN φροντιστή' : 'Ορισμός 4-ψήφιου PIN φροντιστή'}
          </div>
          <div className="flex gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="4 ψηφία (π.χ. 1234)"
              className="flex-1 px-4 py-2.5 rounded-xl border text-sm font-mono-tabular"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            />
            <button
              type="button"
              onClick={handleSavePin}
              disabled={newPin.length !== 4}
              className="px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              Αποθήκευση PIN
            </button>
          </div>
        </div>

        {/* 6-digit pair_code + offline QR */}
        <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: 'var(--brand-ink)' }}>
              <QrCode className="w-4 h-4" />
              <span>Κωδικός Σύζευξης Συσκευής («Έχω κωδικό»)</span>
            </span>
            <button
              type="button"
              onClick={handleGeneratePairCode}
              className="px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              {profile.caregiver.pairCode ? 'Νέος Κωδικός' : 'Δημιουργία Κωδικού'}
            </button>
          </div>

          {profile.caregiver.pairCode && qrMatrix && (
            <div
              className="p-4 rounded-2xl flex flex-wrap items-center gap-4 border"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            >
              <svg
                width="96"
                height="96"
                viewBox="0 0 21 21"
                className="bg-white p-1.5 rounded-xl border shrink-0"
                aria-label={`QR κωδικός ${profile.caregiver.pairCode}`}
              >
                {qrMatrix.map((row, r) =>
                  row.map((on, c) =>
                    on ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#1F1B24" /> : null
                  )
                )}
              </svg>
              <div className="space-y-1">
                <div className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                  6-ψήφιος κωδικός φόρτωσης προφίλ:
                </div>
                <div className="text-2xl font-extrabold font-mono-tabular tracking-widest" style={{ color: 'var(--brand-ink)' }}>
                  {profile.caregiver.pairCode}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION D: SOS Contacts & CRITICAL Medications */}
      <section
        className="p-5 rounded-[26px] border space-y-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-2">
          <PhoneCall className="w-5 h-5 text-red-600" />
          <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
            Επαφές SOS & Κρίσιμα Φάρμακα
          </h2>
        </div>

        {/* SOS Contacts */}
        <div className="space-y-2">
          <div className="text-xs font-extrabold" style={{ color: 'var(--text-secondary)' }}>
            Επαφές SOS ({profile.caregiver.sosContacts.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={sosName}
              onChange={(e) => setSosName(e.target.value)}
              placeholder="Όνομα"
              className="px-3 py-2.5 rounded-xl border text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            />
            <input
              type="tel"
              value={sosPhone}
              onChange={(e) => setSosPhone(e.target.value)}
              placeholder="Τηλέφωνο"
              className="px-3 py-2.5 rounded-xl border text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            />
            <input
              type="text"
              value={sosRel}
              onChange={(e) => setSosRel(e.target.value)}
              placeholder="Σχέση (π.χ. Κόρη)"
              className="px-3 py-2.5 rounded-xl border text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
          <button
            type="button"
            onClick={handleAddSosContact}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer"
            style={{ backgroundColor: '#DC2626', color: '#FFFFFF' }}
          >
            <Plus className="w-4 h-4" />
            <span>Προσθήκη Επαφής SOS</span>
          </button>

          {profile.caregiver.sosContacts.map((c) => (
            <div
              key={c.id}
              className="p-3 rounded-xl flex items-center justify-between gap-2 text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <span>
                <strong>{c.name}</strong> ({c.relation}) · {c.phone}
              </span>
              <button
                type="button"
                aria-label="Διαγραφή επαφής SOS"
                onClick={() =>
                  guardAdmin('Αφαίρεση επαφής SOS', () =>
                    onUpdateProfile({
                      caregiver: {
                        ...profile.caregiver,
                        sosContacts: profile.caregiver.sosContacts.filter((x) => x.id !== c.id),
                      },
                    })
                  )
                }
                className="text-red-600 p-1 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        {/* Medications */}
        <div className="space-y-2 pt-3 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="text-xs font-extrabold flex items-center gap-1.5 text-red-700 dark:text-red-400">
            <Pill className="w-4 h-4" />
            <span>Κρίσιμα Φάρμακα ({profile.medications.length})</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={medName}
              onChange={(e) => setMedName(e.target.value)}
              placeholder="Όνομα φαρμάκου"
              className="px-3 py-2.5 rounded-xl border text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            />
            <input
              type="text"
              value={medTime}
              onChange={(e) => setMedTime(e.target.value)}
              placeholder="Ώρα / Πλαίσιο (π.χ. 09:00 μετά το πρωινό)"
              className="px-3 py-2.5 rounded-xl border text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={medFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => readImageFile(e.target.files?.[0], setMedPhoto)}
            />
            <button
              type="button"
              onClick={() => medFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            >
              <ImageIcon className="w-4 h-4" />
              <span>{medPhoto ? 'Φωτό κουτιού έτοιμη ✓' : 'Φωτογραφία κουτιού'}</span>
            </button>
            <button
              type="button"
              onClick={handleAddMedication}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              <Plus className="w-4 h-4" />
              <span>Προσθήκη Φαρμάκου</span>
            </button>
          </div>

          {profile.medications.map((m) => (
            <div
              key={m.id}
              className="p-3 rounded-xl flex items-center justify-between gap-2 text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <div className="flex items-center gap-2.5">
                {m.photoDataUrl && (
                  <img src={m.photoDataUrl} alt={m.name} className="w-10 h-10 rounded-lg object-cover" />
                )}
                <div>
                  <div className="font-extrabold">{m.name}</div>
                  <div className="text-xs opacity-80">{m.timeOrContext}</div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Διαγραφή φαρμάκου"
                onClick={() =>
                  guardAdmin('Αφαίρεση κρίσιμου φαρμάκου', () =>
                    onUpdateProfile({
                      medications: profile.medications.filter((x) => x.id !== m.id),
                    })
                  )
                }
                className="text-red-600 p-1 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION E: Joint Study Plan Parent Constraints (Elementary & Parents) + Home Photos */}
      <section
        className="p-5 rounded-[26px] border space-y-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5" style={{ color: 'var(--brand-ink)' }} />
          <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
            Κοινό Πρόγραμμα Μελέτης (Όρια Γονέα)
          </h2>
        </div>
        <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
          Ο γονέας ορίζει τα βασικά όρια (ώρες & συνολικός χρόνος) και το παιδί επιλέγει ρυθμό, διαλείμματα και πρώτο μάθημα στην «Ώρα για Διάβασμα».
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-xs font-bold block mb-1">Έναρξη παραθύρου</label>
            <input
              type="time"
              value={profile.caregiver.jointStudyConstraints.startWindow}
              onChange={(e) =>
                guardAdmin('Επεξεργασία Κοινού Προγράμματος Μελέτης', () =>
                  onUpdateProfile({
                    caregiver: {
                      ...profile.caregiver,
                      jointStudyConstraints: {
                        ...profile.caregiver.jointStudyConstraints,
                        startWindow: e.target.value,
                      },
                    },
                  })
                )
              }
              className="w-full px-3 py-2 rounded-xl border text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
          <div>
            <label className="text-xs font-bold block mb-1">Λήξη παραθύρου</label>
            <input
              type="time"
              value={profile.caregiver.jointStudyConstraints.endWindow}
              onChange={(e) =>
                guardAdmin('Επεξεργασία Κοινού Προγράμματος Μελέτης', () =>
                  onUpdateProfile({
                    caregiver: {
                      ...profile.caregiver,
                      jointStudyConstraints: {
                        ...profile.caregiver.jointStudyConstraints,
                        endWindow: e.target.value,
                      },
                    },
                  })
                )
              }
              className="w-full px-3 py-2 rounded-xl border text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-bold">Προτεινόμενο χρονόμετρο Δημοτικού (επιλογή γονέα):</div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: '15_5' as const, label: '15 λεπτά διάβασμα, 5 λεπτά διάλειμμα' },
                { id: '25_5' as const, label: '25 λεπτά διάβασμα, 5 λεπτά διάλειμμα' },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  guardAdmin('Επιλογή χρονομέτρου μελέτης', () =>
                    onUpdateProfile({
                      caregiver: {
                        ...profile.caregiver,
                        jointStudyConstraints: {
                          ...profile.caregiver.jointStudyConstraints,
                          preferredTimerPreset: preset.id,
                        },
                      },
                    })
                  )
                }
                className="p-3 rounded-xl border-2 text-left text-xs font-extrabold cursor-pointer"
                style={{
                  backgroundColor:
                    profile.caregiver.jointStudyConstraints.preferredTimerPreset === preset.id
                      ? 'var(--tile-guide-bg)'
                      : 'var(--bg-subtle)',
                  borderColor:
                    profile.caregiver.jointStudyConstraints.preferredTimerPreset === preset.id
                      ? 'var(--tile-guide-sub)'
                      : 'transparent',
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={subjectDraft}
            onChange={(e) => setSubjectDraft(e.target.value)}
            placeholder="Πρόσθεσε μάθημα (π.χ. Ιστορία)"
            className="flex-1 px-3 py-2 rounded-xl border text-sm"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
          />
          <button
            type="button"
            onClick={() => {
              if (!subjectDraft.trim()) return;
              guardAdmin('Προσθήκη μαθήματος', () => {
                onUpdateProfile({
                  caregiver: {
                    ...profile.caregiver,
                    jointStudyConstraints: {
                      ...profile.caregiver.jointStudyConstraints,
                      subjects: [
                        ...profile.caregiver.jointStudyConstraints.subjects,
                        subjectDraft.trim(),
                      ],
                    },
                  },
                });
                setSubjectDraft('');
              });
            }}
            className="px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
          >
            Προσθήκη
          </button>
        </div>

        {/* Home photos */}
        <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="text-xs font-extrabold" style={{ color: 'var(--brand-ink)' }}>
            Φωτογραφίες Σπιτιού ({profile.homePhotos.length})
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={homePhotoLabel}
              onChange={(e) => setHomePhotoLabel(e.target.value)}
              placeholder="Ετικέτα (π.χ. Κουτί φαρμάκων, Λουρί σκύλου)"
              className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            />
            <input
              ref={homeFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => readImageFile(e.target.files?.[0], setHomePhotoUrl)}
            />
            <button
              type="button"
              onClick={() => homeFileRef.current?.click()}
              className="px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            >
              {homePhotoUrl ? 'Επιλέχθηκε ✓' : 'Επιλογή φωτό'}
            </button>
            <button
              type="button"
              onClick={handleAddHomePhoto}
              className="px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              Αποθήκευση
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
