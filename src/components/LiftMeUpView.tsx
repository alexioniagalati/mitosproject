import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import {
  DEFAULT_LIFT_ME_UP,
  type AccessibilityProfile,
  type LiftMeUpMode,
  type LiftMeUpPreferences,
  type LiftMeUpTone,
} from '../types/accessibility';
import {
  buildLiftMeUpCard,
  getDisplayGoalText,
  getDisplayHurdleText,
  LIFT_MODES,
  LIFT_TONES,
} from '../utils/liftMeUpEngine';
import { CustomizableBuddyAvatar } from './CustomizableBuddyAvatar';
import { ReadAloudButton } from './ReadAloudButton';

interface LiftMeUpViewProps {
  profile: AccessibilityProfile;
  onUpdateProfile: (patch: Partial<AccessibilityProfile>) => void;
  onBackHome: () => void;
}

type LiftScreen = 'hub' | 'message' | 'personalisation' | 'feedback';

function LiftSwitch({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="min-w-[52px] min-h-[44px] flex items-center justify-end cursor-pointer shrink-0"
    >
      <span
        aria-hidden="true"
        className="w-[52px] h-[30px] rounded-full p-1 transition-colors flex items-center"
        style={{
          backgroundColor: checked ? 'var(--accent-primary)' : 'var(--accent-soft)',
          justifyContent: checked ? 'flex-end' : 'flex-start',
        }}
      >
        <span className="w-[22px] h-[22px] rounded-full bg-white shadow-xs block" />
      </span>
    </button>
  );
}

function ToneSegmentedControl({
  value,
  onChange,
  label,
}: {
  value: LiftMeUpTone;
  onChange: (tone: LiftMeUpTone) => void;
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="grid grid-cols-3 gap-2 items-center"
    >
      {LIFT_TONES.map((tone) => {
        const isActive = value === tone.id;
        return (
          <button
            key={tone.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tone.id)}
            className="min-h-[44px] px-3 py-2.5 rounded-full text-sm font-bold cursor-pointer transition-colors whitespace-nowrap"
            style={{
              backgroundColor: isActive ? 'var(--accent-primary)' : 'transparent',
              color: isActive ? 'var(--accent-text)' : 'var(--text-secondary)',
            }}
          >
            {tone.label}
          </button>
        );
      })}
    </div>
  );
}

export function LiftMeUpView({
  profile,
  onUpdateProfile,
  onBackHome,
}: LiftMeUpViewProps) {
  const prefs: LiftMeUpPreferences = {
    ...DEFAULT_LIFT_ME_UP,
    ...(profile.liftMeUp || {}),
  };

  const [screen, setScreen] = useState<LiftScreen>('hub');
  const [previousScreen, setPreviousScreen] = useState<LiftScreen>('hub');
  const [selectedMode, setSelectedMode] = useState<LiftMeUpMode>('reassurance');
  const [activeTone, setActiveTone] = useState<LiftMeUpTone>(prefs.preferredTone);
  const [showWhy, setShowWhy] = useState(false);

  // Personalisation draft state
  const [draftPrefs, setDraftPrefs] = useState<LiftMeUpPreferences>(prefs);
  const [newWinText, setNewWinText] = useState('');
  const [editingField, setEditingField] = useState<'goal' | 'hard' | 'interests' | null>(null);

  const openMode = (mode: LiftMeUpMode) => {
    setSelectedMode(mode);
    setActiveTone(prefs.preferredTone);
    setShowWhy(false);
    setPreviousScreen('hub');
    setScreen('message');
  };

  const openPersonalisation = (from: LiftScreen) => {
    const merged: LiftMeUpPreferences = {
      ...DEFAULT_LIFT_ME_UP,
      ...(profile.liftMeUp || {}),
      smallWins: [...(profile.liftMeUp?.smallWins || [])],
    };
    setDraftPrefs({
      ...merged,
      goalText: getDisplayGoalText(merged.goalText),
      whatFeelsHardText: getDisplayHurdleText(merged.whatFeelsHardText),
    });
    setEditingField(null);
    setNewWinText('');
    setPreviousScreen(from);
    setScreen('personalisation');
  };

  const handleBack = () => {
    if (screen === 'hub') {
      onBackHome();
      return;
    }
    if (screen === 'personalisation') {
      setScreen(previousScreen);
      return;
    }
    setScreen('hub');
  };

  const currentCard = buildLiftMeUpCard(selectedMode, activeTone, prefs);

  const handleMarkHelped = () => {
    const entry = {
      mode: currentCard.mode,
      tone: currentCard.tone,
      headline: currentCard.headline,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [entry, ...(prefs.helpfulHistory || [])].slice(0, 20);
    onUpdateProfile({
      liftMeUp: {
        ...prefs,
        helpfulHistory: nextHistory,
      },
    });
    setScreen('feedback');
  };

  const handleSavePreferences = () => {
    const cleaned: LiftMeUpPreferences = {
      ...draftPrefs,
      goalText: draftPrefs.goalText.trim() || DEFAULT_LIFT_ME_UP.goalText,
      whatFeelsHardText:
        draftPrefs.whatFeelsHardText.trim() || DEFAULT_LIFT_ME_UP.whatFeelsHardText,
      interestsText: draftPrefs.interestsText.trim(),
    };
    onUpdateProfile({ liftMeUp: cleaned });
    setActiveTone(cleaned.preferredTone);
    setScreen(previousScreen === 'feedback' ? 'hub' : previousScreen);
  };

  const handleAddSmallWin = () => {
    const text = newWinText.trim();
    if (!text) return;
    setDraftPrefs((prev) => ({
      ...prev,
      useSmallWins: true,
      smallWins: [text, ...prev.smallWins].slice(0, 12),
    }));
    setNewWinText('');
  };

  const handleRemoveSmallWin = (index: number) => {
    setDraftPrefs((prev) => ({
      ...prev,
      smallWins: prev.smallWins.filter((_, i) => i !== index),
    }));
  };

  const headerTitle = screen === 'personalisation' ? 'Εξατομίκευση' : 'Δώσε μου ώθηση';

  return (
    <div className="max-w-xl mx-auto px-5 pt-4 pb-10 space-y-6">
      {/* Top Navigation Row: < | Δώσε μου ώθηση / Εξατομίκευση | Αρχική */}
      <div className="grid grid-cols-3 items-center gap-2">
        <div className="flex justify-start">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Επιστροφή"
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
            style={{
              backgroundColor: 'var(--icon-circle-bg)',
              color: 'var(--icon-circle-fg)',
            }}
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex justify-center">
          <span
            className="text-base font-extrabold font-display whitespace-nowrap"
            style={{ color: 'var(--brand-ink)' }}
          >
            {headerTitle}
          </span>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[44px] px-3 rounded-full text-sm font-bold cursor-pointer whitespace-nowrap"
            style={{ color: 'var(--text-secondary)' }}
          >
            Αρχική
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* SCREEN 1: Hub — "Τι θα σε βοηθούσε;"                                */}
      {/* =================================================================== */}
      {screen === 'hub' && (
        <div className="space-y-6">
          <div className="space-y-1.5">
            <h1
              className="text-3xl font-extrabold tracking-tight font-display"
              style={{ color: 'var(--brand-ink)' }}
            >
              Τι θα σε βοηθούσε;
            </h1>
            <p className="text-sm sm:text-base" style={{ color: 'var(--text-secondary)' }}>
              Διάλεξε την υποστήριξη που νιώθεις χρήσιμη σήμερα.
            </p>
          </div>

          <div className="flex justify-center py-1">
            <CustomizableBuddyAvatar
              customization={profile.buddyCustomization}
              size={156}
              animate={!profile.reduceMotion}
              alt="Ο Buddy σου"
            />
          </div>

          {/* Primary support choices: Καθησυχασμός, Κίνητρο, Ένα μικρό βήμα */}
          <div className="space-y-3.5">
            {LIFT_MODES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openMode(item.id)}
                className="w-full p-5 rounded-[24px] border flex items-center justify-between gap-4 text-left cursor-pointer transition-transform active:scale-[0.99]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="space-y-1">
                  <div
                    className="text-lg font-extrabold font-display leading-snug"
                    style={{ color: 'var(--brand-ink)' }}
                  >
                    {item.title}
                  </div>
                  <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                    {item.subtitle}
                  </div>
                </div>
                <ChevronRight
                  className="w-5 h-5 shrink-0"
                  style={{ color: 'var(--brand-ink)' }}
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>

          {/* Personalisation Entry Card */}
          <div className="pt-3">
            <button
              type="button"
              onClick={() => openPersonalisation('hub')}
              className="w-full p-5 rounded-[24px] border flex items-center justify-between gap-4 text-left cursor-pointer transition-transform active:scale-[0.99]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="space-y-1">
                <div
                  className="text-lg font-extrabold font-display leading-snug"
                  style={{ color: 'var(--brand-ink)' }}
                >
                  Εξατομίκευση
                </div>
                <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Διάλεξε τι διαμορφώνει την ενθάρρυνσή σου
                </div>
              </div>
              <ChevronRight
                className="w-5 h-5 shrink-0"
                style={{ color: 'var(--brand-ink)' }}
                aria-hidden="true"
              />
            </button>
          </div>

          {/* Gentle footer assurance */}
          <div className="pt-2 text-center space-y-1">
            <p className="text-sm font-bold" style={{ color: 'var(--text-secondary)' }}>
              Ο δικός σου ρυθμός. Ο δικός σου τρόπος υποστήριξης.
            </p>
            <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              Μπορείς να αλλάξεις τις προτιμήσεις σου όποτε θέλεις.
            </p>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SCREEN 2: Encouragement Card (Καθησυχασμός / Κίνητρο / Μικρό βήμα)  */}
      {/* =================================================================== */}
      {screen === 'message' && (
        <div className="space-y-5">
          <div className="space-y-1">
            <h1
              className="text-3xl font-extrabold tracking-tight font-display"
              style={{ color: 'var(--brand-ink)' }}
            >
              Μια μικρή ώθηση για σένα.
            </h1>
            <p className="text-sm sm:text-base" style={{ color: 'var(--text-secondary)' }}>
              {currentCard.pageSubtitle}
            </p>
          </div>

          <div className="flex justify-center">
            <CustomizableBuddyAvatar
              customization={profile.buddyCustomization}
              size={146}
              animate={!profile.reduceMotion}
              alt="Ο Buddy σου"
            />
          </div>

          {/* Main Encouragement Card */}
          <section
            aria-live="polite"
            className="p-6 rounded-[26px] border space-y-3.5 adaptive-prose"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-xs sm:text-sm font-semibold"
                style={{ color: 'var(--text-secondary)' }}
              >
                {currentCard.kicker}
              </span>
              <ReadAloudButton
                compact
                text={`${currentCard.headline} ${currentCard.body}`}
                autoPlay={profile.autoReadAloud}
                label="Ανάγνωση"
              />
            </div>

            <h2
              className="text-2xl font-extrabold font-display leading-snug"
              style={{ color: 'var(--brand-ink)' }}
            >
              {currentCard.headline}
            </h2>

            <p
              className="text-base leading-relaxed"
              style={{ color: 'var(--text-primary)' }}
            >
              {currentCard.body}
            </p>
          </section>

          {/* Transparent "Γιατί αυτό το μήνυμα;" disclosure */}
          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => setShowWhy((prev) => !prev)}
              aria-expanded={showWhy}
              className="min-h-[44px] px-4 rounded-full text-sm font-extrabold font-display cursor-pointer"
              style={{ color: 'var(--brand-ink)' }}
            >
              Γιατί αυτό το μήνυμα;
            </button>

            {showWhy && (
              <div
                className="w-full p-4 rounded-[20px] border space-y-2.5 text-sm"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <p className="font-bold" style={{ color: 'var(--brand-ink)' }}>
                  Τι διαμόρφωσε αυτό το μήνυμα
                </p>
                <ul className="space-y-1.5">
                  {currentCard.whyReasons.map((reason) => (
                    <li key={reason.label} className="leading-snug">
                      <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        {reason.label}:{' '}
                      </span>
                      <span style={{ color: 'var(--text-secondary)' }}>{reason.detail}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => openPersonalisation('message')}
                    className="min-h-[44px] px-3 -ml-3 rounded-full text-xs sm:text-sm font-extrabold cursor-pointer"
                    style={{ color: 'var(--brand-ink)' }}
                  >
                    Έλεγχος εξατομίκευσης
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Tone Switcher: Ήπιος | Άμεσος | Παιχνιδιάρικος */}
          <div className="space-y-2.5 pt-1">
            <h3
              className="text-sm font-extrabold font-display"
              style={{ color: 'var(--text-primary)' }}
            >
              Δοκίμασε διαφορετικό τόνο
            </h3>

            <ToneSegmentedControl
              value={activeTone}
              onChange={setActiveTone}
              label="Επιλογή τόνου ενθάρρυνσης"
            />

            <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              Διάλεξε ό,τι σου ταιριάζει σήμερα.
            </p>
          </div>

          {/* Primary CTA: "Αυτό βοήθησε" */}
          <button
            type="button"
            onClick={handleMarkHelped}
            className="w-full min-h-[54px] py-3.5 px-6 rounded-full text-base font-extrabold font-display cursor-pointer shadow-sm transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            Αυτό βοήθησε
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* SCREEN 3: Personalisation — "Κάνε το να ταιριάζει σε σένα."         */}
      {/* =================================================================== */}
      {screen === 'personalisation' && (
        <div className="space-y-5">
          <div className="space-y-1">
            <h1
              className="text-3xl font-extrabold tracking-tight font-display"
              style={{ color: 'var(--brand-ink)' }}
            >
              Κάνε το να ταιριάζει σε σένα.
            </h1>
            <p className="text-sm sm:text-base" style={{ color: 'var(--text-secondary)' }}>
              Διάλεξε από τι μπορεί να αντλεί ο Buddy σου.
            </p>
          </div>

          <div className="space-y-3.5">
            {/* 1. Ο στόχος μου */}
            <div
              className="p-4 sm:p-5 rounded-[22px] border space-y-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-base font-extrabold font-display">Ο στόχος μου</div>
                  <div className="text-sm truncate" style={{ color: 'var(--text-secondary)' }}>
                    {getDisplayGoalText(draftPrefs.goalText)}
                  </div>
                </div>
                <LiftSwitch
                  checked={draftPrefs.useGoal}
                  label="Χρήση του στόχου μου"
                  onToggle={() =>
                    setDraftPrefs((prev) => ({ ...prev, useGoal: !prev.useGoal }))
                  }
                />
              </div>

              {draftPrefs.useGoal && (
                <div>
                  {editingField === 'goal' ? (
                    <input
                      type="text"
                      value={draftPrefs.goalText}
                      onChange={(e) =>
                        setDraftPrefs((prev) => ({ ...prev, goalText: e.target.value }))
                      }
                      onBlur={() => setEditingField(null)}
                      placeholder="π.χ. Να νιώθω ότι η μελέτη είναι διαχειρίσιμη"
                      aria-label="Επεξεργασία στόχου"
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--brand-ink)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingField('goal')}
                      className="min-h-[44px] px-2 -ml-2 text-xs font-bold cursor-pointer"
                      style={{ color: 'var(--brand-ink)' }}
                    >
                      Επεξεργασία στόχου
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 2. Τι με δυσκολεύει */}
            <div
              className="p-4 sm:p-5 rounded-[22px] border space-y-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-base font-extrabold font-display">Τι με δυσκολεύει</div>
                  <div className="text-sm truncate" style={{ color: 'var(--text-secondary)' }}>
                    {getDisplayHurdleText(draftPrefs.whatFeelsHardText)}
                  </div>
                </div>
                <LiftSwitch
                  checked={draftPrefs.useWhatFeelsHard}
                  label="Χρήση του τι με δυσκολεύει"
                  onToggle={() =>
                    setDraftPrefs((prev) => ({
                      ...prev,
                      useWhatFeelsHard: !prev.useWhatFeelsHard,
                    }))
                  }
                />
              </div>

              {draftPrefs.useWhatFeelsHard && (
                <div>
                  {editingField === 'hard' ? (
                    <input
                      type="text"
                      value={draftPrefs.whatFeelsHardText}
                      onChange={(e) =>
                        setDraftPrefs((prev) => ({
                          ...prev,
                          whatFeelsHardText: e.target.value,
                        }))
                      }
                      onBlur={() => setEditingField(null)}
                      placeholder="π.χ. Το ξεκίνημα είναι το πιο δύσκολο"
                      aria-label="Επεξεργασία δυσκολίας"
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--brand-ink)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingField('hard')}
                      className="min-h-[44px] px-2 -ml-2 text-xs font-bold cursor-pointer"
                      style={{ color: 'var(--brand-ink)' }}
                    >
                      Επεξεργασία δυσκολίας
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 3. Τα ενδιαφέροντά μου */}
            <div
              className="p-4 sm:p-5 rounded-[22px] border space-y-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-base font-extrabold font-display">Τα ενδιαφέροντά μου</div>
                  <div className="text-sm truncate" style={{ color: 'var(--text-secondary)' }}>
                    {draftPrefs.interestsText.trim() ||
                      'Χρησιμοποίησε ενδιαφέροντα που επιλέγω να μοιραστώ.'}
                  </div>
                </div>
                <LiftSwitch
                  checked={draftPrefs.useInterests}
                  label="Χρήση των ενδιαφερόντων μου"
                  onToggle={() =>
                    setDraftPrefs((prev) => ({
                      ...prev,
                      useInterests: !prev.useInterests,
                    }))
                  }
                />
              </div>

              {draftPrefs.useInterests && (
                <input
                  type="text"
                  value={draftPrefs.interestsText}
                  onChange={(e) =>
                    setDraftPrefs((prev) => ({ ...prev, interestsText: e.target.value }))
                  }
                  placeholder="π.χ. μουσική, ζωγραφική, διάλειμμα για καφέ..."
                  aria-label="Τα ενδιαφέροντά μου"
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
              )}
            </div>

            {/* 4. Μικρές επιτυχίες που καταγράφω */}
            <div
              className="p-4 sm:p-5 rounded-[22px] border space-y-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-base font-extrabold font-display">
                    Μικρές επιτυχίες που καταγράφω
                  </div>
                  <div className="text-sm truncate" style={{ color: 'var(--text-secondary)' }}>
                    {draftPrefs.smallWins.length === 0
                      ? 'Δεν έχουν προστεθεί επιτυχίες ακόμα.'
                      : draftPrefs.smallWins.length === 1
                      ? `1 επιτυχία · ${draftPrefs.smallWins[0]}`
                      : `${draftPrefs.smallWins.length} επιτυχίες · ${draftPrefs.smallWins[0]}`}
                  </div>
                </div>
                <LiftSwitch
                  checked={draftPrefs.useSmallWins}
                  label="Χρήση των μικρών μου επιτυχιών"
                  onToggle={() =>
                    setDraftPrefs((prev) => ({
                      ...prev,
                      useSmallWins: !prev.useSmallWins,
                    }))
                  }
                />
              </div>

              {draftPrefs.useSmallWins && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newWinText}
                      onChange={(e) => setNewWinText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSmallWin();
                        }
                      }}
                      placeholder="Πρόσθεσε μια μικρή επιτυχία (π.χ. Άνοιξα τις σημειώσεις μου)"
                      aria-label="Προσθήκη μικρής επιτυχίας"
                      className="flex-1 px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleAddSmallWin}
                      aria-label="Προσθήκη"
                      className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center cursor-pointer shrink-0"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--accent-text)',
                      }}
                    >
                      <Plus className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>

                  {draftPrefs.smallWins.length > 0 && (
                    <ul className="space-y-1.5">
                      {draftPrefs.smallWins.map((win, idx) => (
                        <li
                          key={`${win}-${idx}`}
                          className="px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs sm:text-sm"
                          style={{ backgroundColor: 'var(--bg-subtle)' }}
                        >
                          <span className="truncate">{win}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveSmallWin(idx)}
                            aria-label={`Αφαίρεση: ${win}`}
                            className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center cursor-pointer shrink-0"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Προτιμώμενος τόνος */}
          <div className="space-y-2.5 pt-1">
            <h2
              className="text-sm font-extrabold font-display"
              style={{ color: 'var(--text-primary)' }}
            >
              Προτιμώμενος τόνος
            </h2>

            <ToneSegmentedControl
              value={draftPrefs.preferredTone}
              onChange={(tone) =>
                setDraftPrefs((prev) => ({ ...prev, preferredTone: tone }))
              }
              label="Προτιμώμενος τόνος"
            />

            <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              Ο Buddy σου ξεκινά με τον τόνο που διαλέγεις.
            </p>
          </div>

          {/* Save preferences primary CTA */}
          <button
            type="button"
            onClick={handleSavePreferences}
            className="w-full min-h-[54px] py-3.5 px-6 rounded-full text-base font-extrabold font-display cursor-pointer shadow-sm transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            Αποθήκευση προτιμήσεων
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* SCREEN 4: Feedback Received — "Ευχαριστώ που μου το είπες."         */}
      {/* =================================================================== */}
      {screen === 'feedback' && (
        <div className="pt-4 space-y-6 flex flex-col items-center">
          <CustomizableBuddyAvatar
            customization={profile.buddyCustomization}
            size={168}
            animate={!profile.reduceMotion}
            alt="Ο Buddy σου"
          />

          <div className="text-center space-y-1.5">
            <h1
              className="text-3xl font-extrabold tracking-tight font-display"
              style={{ color: 'var(--brand-ink)' }}
            >
              Ευχαριστώ που μου το είπες.
            </h1>
            <p className="text-sm sm:text-base" style={{ color: 'var(--text-secondary)' }}>
              Αυτό βοηθά να διαμορφώνεται καλύτερα η ενθάρρυνση που βλέπεις.
            </p>
          </div>

          <div
            className="w-full p-6 rounded-[26px] border space-y-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <h2
              className="text-lg font-extrabold font-display"
              style={{ color: 'var(--brand-ink)' }}
            >
              Σήμανες αυτό το μήνυμα ως χρήσιμο.
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Μπορείς να αλλάξεις τον τόνο και την εξατομίκευση όποτε θέλεις.
            </p>
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={() => openPersonalisation('feedback')}
                className="min-h-[44px] px-4 rounded-full text-sm font-extrabold font-display cursor-pointer"
                style={{ color: 'var(--brand-ink)' }}
              >
                Έλεγχος εξατομίκευσης
              </button>
            </div>
          </div>

          <div className="w-full pt-4">
            <button
              type="button"
              onClick={onBackHome}
              className="w-full min-h-[54px] py-3.5 px-6 rounded-full text-base font-extrabold font-display cursor-pointer shadow-sm transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-text)',
              }}
            >
              Επιστροφή στην αρχική
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
