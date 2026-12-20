import { useState, useCallback, useRef, useEffect } from 'react';
import { Star, Wind } from 'lucide-react';
import type {
  AccessibilityProfile,
  AppView,
  BuddyReaction,
  CaregiverNotification,
  EnergyLevel,
  MitosMode,
} from './types/accessibility';
import { MITOS_MODES } from './utils/mitosModes';
import { useAccessibilityProfile } from './hooks/useAccessibilityProfile';
import { MitosBottomDock, MitosTopBar } from './components/MitosChrome';
import { VersionEntryView } from './components/VersionEntryView';
import { AuthEntryView } from './components/AuthEntryView';
import { SevenStepOnboardingView } from './components/SevenStepOnboardingView';
import { HomeView } from './components/HomeView';
import { StartTaskView } from './components/StartTaskView';
import { ActiveTaskView } from './components/ActiveTaskView';
import { FullScheduleView } from './components/FullScheduleView';
import { StudyAndModeModuleView } from './components/StudyAndModeModuleView';
import { CaregiverDashboardView } from './components/CaregiverDashboardView';
import { PersonaliseView } from './components/PersonaliseView';
import { PrivacyDataView } from './components/PrivacyDataView';
import { BuddyView } from './components/BuddyView';
import { LiftMeUpView } from './components/LiftMeUpView';
import { VoiceoverBar } from './components/VoiceoverBar';
import {
  EncouragementModal,
  GlobalSosOverlay,
  InactivitySosModal,
  PanicResetModal,
  PinUnlockModal,
} from './components/GlobalOverlays';
import { clearClientAiCache } from './utils/apiClient';
import { clearAacSymbolCache } from './utils/aacSymbols';
import { clearAllCustomAacSymbols } from './utils/customAacStore';
import { eraseHfaProfile, syncHfaConsent } from './utils/hfaClient';

const VIEW_LABELS: Record<AppView, string> = {
  home: 'Αρχική οθόνη Μίτος',
  start: 'Βήμα-Βήμα',
  'active-task': 'Τωρινή εργασία',
  schedule: 'Πρόγραμμα & Λίστα',
  'mode-module': 'Εργαλεία Λειτουργίας',
  buddy: 'Ο Buddy μου',
  caregiver: 'Φροντιστής & Ασφάλεια',
  personalise: 'Εμφάνιση & Ρυθμίσεις',
  privacy: 'Απόρρητο και Δεδομένα',
  'lift-me-up': 'Ενθάρρυνση',
  read: 'Βοηθός Μελέτης',
  lost: 'Οργάνωση ημέρας',
  todo: 'Πρόγραμμα',
  survey: 'Ρυθμίσεις',
};

export default function App() {
  const {
    profile,
    updateProfile,
    replaceProfile,
    recordAchievement,
    resetProfile,
    clearSessionData,
    signOutAccount,
  } = useAccessibilityProfile();

  const [activeView, setActiveView] = useState<AppView>('home');
  const [personalisePage, setPersonalisePage] = useState<1 | 2>(1);
  const [guideInitialTask, setGuideInitialTask] = useState<string | undefined>(undefined);

  // Entry stage: if user signed in with Remember me, keep them signed in automatically
  const [entryStage, setEntryStage] = useState<'auth' | 'version' | 'onboarding' | 'app'>(() => {
    if (profile.hasAuthenticated && profile.rememberMe) {
      return profile.hasCompletedSetup ? 'app' : 'version';
    }
    return 'auth';
  });
  const [authInitialTab, setAuthInitialTab] = useState<'signin' | 'signup' | 'pair_code'>('signup');
  const [versionPickerFlow, setVersionPickerFlow] = useState<'onboarding' | 'switch'>('onboarding');

  // Buddy global reaction state
  const [buddyReaction, setBuddyReaction] = useState<BuddyReaction>('neutral');
  const [reminderPhotoUrl, setReminderPhotoUrl] = useState<string | undefined>(undefined);
  const [reminderLabel, setReminderLabel] = useState<string | undefined>(undefined);

  // Global overlays state
  const [panicOpen, setPanicOpen] = useState(false);
  const [encouragementOpen, setEncouragementOpen] = useState(false);
  const [isPinUnlocked, setIsPinUnlocked] = useState(false);
  const [pinModalState, setPinModalState] = useState<{
    open: boolean;
    reason: string;
    onSuccess: (() => void) | null;
  }>({ open: false, reason: '', onSuccess: null });
  const [inactivityAlert, setInactivityAlert] = useState<CaregiverNotification | null>(null);

  // Gentle non-flashing visual notification banner
  const [visualNoticeActive, setVisualNoticeActive] = useState(false);
  const visualNoticeTimerRef = useRef<number | null>(null);

  const triggerGentleVisualNotice = useCallback(() => {
    if (visualNoticeTimerRef.current) window.clearTimeout(visualNoticeTimerRef.current);
    setVisualNoticeActive(true);
    visualNoticeTimerRef.current = window.setTimeout(() => {
      setVisualNoticeActive(false);
    }, 3400);
  }, []);

  useEffect(() => {
    return () => {
      if (visualNoticeTimerRef.current) window.clearTimeout(visualNoticeTimerRef.current);
    };
  }, []);

  // Sync HFA-Safe consent whenever privacy preferences change
  useEffect(() => {
    void syncHfaConsent(profile);
  }, [
    profile.hfaLearningConsent,
    profile.hfaRawTextConsent,
    profile.localOnlyMode,
    profile.hfaEligibleFields,
  ]);

  // Auto-SOS Inactivity Watcher (checks every 60s when paired/caregiver enabled)
  useEffect(() => {
    if (entryStage !== 'app' || (!profile.caregiver.isPaired && !profile.caregiver.enabled)) {
      return;
    }
    const id = window.setInterval(() => {
      const lastTs = Date.parse(profile.caregiver.lastActivityAt || '');
      if (!Number.isFinite(lastTs)) return;
      const elapsedMins = (Date.now() - lastTs) / 60000;
      if (elapsedMins >= profile.caregiver.inactivityThresholdMinutes && !inactivityAlert) {
        const autoAlert: CaregiverNotification = {
          id: `auto-sos-${Date.now()}`,
          type: 'inactivity_sos',
          message: `Δεν καταγράφηκε δραστηριότητα για ${Math.round(elapsedMins)} λεπτά. Ελέγξτε αν όλα είναι καλά.`,
          createdAt: new Date().toISOString(),
          location:
            profile.caregiver.locationMode !== 'off'
              ? profile.caregiver.lastLocation || undefined
              : undefined,
        };
        setInactivityAlert(autoAlert);
      }
    }, 60_000);
    return () => window.clearInterval(id);
  }, [
    entryStage,
    profile.caregiver.isPaired,
    profile.caregiver.enabled,
    profile.caregiver.lastActivityAt,
    profile.caregiver.inactivityThresholdMinutes,
    profile.caregiver.locationMode,
    profile.caregiver.lastLocation,
    inactivityAlert,
  ]);

  const handleSetBuddyReaction = useCallback(
    (reaction: BuddyReaction, photoUrl?: string, label?: string) => {
      setBuddyReaction(reaction);
      setReminderPhotoUrl(photoUrl);
      setReminderLabel(label);
    },
    []
  );

  const handleChangeEnergy = useCallback(
    (level: EnergyLevel) => {
      updateProfile({ energy_level: level });
      if (level === 'low') {
        setBuddyReaction('sad_empathetic');
      } else if (level === 'high') {
        setBuddyReaction('happy');
      } else {
        setBuddyReaction('neutral');
      }
    },
    [updateProfile]
  );

  const handleTriggerSosAlert = useCallback(
    (reason?: string) => {
      const notice: CaregiverNotification = {
        id: `sos-${Date.now()}`,
        type: 'sos',
        message: reason || 'Ο χρήστης πάτησε το κουμπί SOS.',
        createdAt: new Date().toISOString(),
        location:
          profile.caregiver.locationMode !== 'off'
            ? profile.caregiver.lastLocation || undefined
            : undefined,
      };
      updateProfile({
        caregiver: {
          ...profile.caregiver,
          notifications: [notice, ...profile.caregiver.notifications].slice(0, 25),
        },
      });
    },
    [profile.caregiver, updateProfile]
  );

  const handleRequestPinUnlock = useCallback((reason: string, onUnlocked: () => void) => {
    setPinModalState({ open: true, reason, onSuccess: onUnlocked });
  }, []);

  const handleBreakDownInStepView = useCallback((taskTitle: string) => {
    setGuideInitialTask(taskTitle);
    setActiveView('start');
  }, []);

  const handleLaunchEasy5MinTask = useCallback(() => {
    setGuideInitialTask('Κάτι πολύ μικρό και εύκολο για 5 λεπτά (π.χ. να πιω ένα ποτήρι νερό και να τακτοποιήσω ένα μικρό σημείο)');
    setActiveView('start');
  }, []);

  const handleClearSessionData = useCallback(() => {
    clearSessionData();
    clearClientAiCache();
    clearAacSymbolCache();
    void clearAllCustomAacSymbols();
  }, [clearSessionData]);

  const handleSignOut = useCallback(() => {
    signOutAccount();
    setIsPinUnlocked(false);
    setAuthInitialTab('signup');
    setVersionPickerFlow('onboarding');
    setEntryStage('auth');
    setActiveView('home');
  }, [signOutAccount]);

  const handleResetAll = useCallback(() => {
    void eraseHfaProfile();
    resetProfile();
    clearClientAiCache();
    clearAacSymbolCache();
    void clearAllCustomAacSymbols();
    setIsPinUnlocked(false);
    setPersonalisePage(1);
    setActiveView('home');
    setAuthInitialTab('signup');
    setVersionPickerFlow('onboarding');
    setEntryStage('auth');
  }, [resetProfile]);

  const applySelectedMode = useCallback(
    (mode: MitosMode, extras?: Partial<AccessibilityProfile>) => {
      const meta = MITOS_MODES[mode] || MITOS_MODES.general;
      updateProfile({
        mode,
        caregiver: {
          ...profile.caregiver,
          isMinorOrVulnerable: meta.isMinorByDefault,
        },
        ...extras,
      });
    },
    [profile.caregiver, updateProfile]
  );

  const handleTopBarBack = () => {
    if (activeView === 'personalise' && personalisePage === 2) {
      setPersonalisePage(1);
      return;
    }
    setActiveView('home');
  };

  // Map legacy view routes if ever triggered by VoiceoverBar
  const normalizedView: AppView =
    activeView === 'read'
      ? 'mode-module'
      : activeView === 'lost'
      ? 'active-task'
      : activeView === 'todo'
      ? 'schedule'
      : activeView === 'survey'
      ? 'personalise'
      : activeView;

  const isInsideApp = entryStage === 'app';
  const modeLabel = MITOS_MODES[profile.mode]?.label || 'Καθημερινότητα';

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ color: 'var(--text-primary)' }}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:font-bold"
        style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
      >
        Μετάβαση στο κύριο περιεχόμενο
      </a>

      {/* Gentle Non-Flashing Visual Notice */}
      {visualNoticeActive && (
        <div
          role="status"
          aria-live="polite"
          className="mitos-gentle-visual-notice fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md px-4 py-3 rounded-[20px] border-2 shadow-lg flex items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--tile-guide-bg)',
            borderColor: 'var(--tile-guide-sub)',
            color: 'var(--tile-guide-sub)',
          }}
        >
          <span className="text-sm font-extrabold font-display">
            Ο χρόνος ολοκληρώθηκε — Ήπια οπτική ειδοποίηση
          </span>
          <button
            type="button"
            onClick={() => setVisualNoticeActive(false)}
            className="min-h-[44px] px-3 rounded-full text-xs font-extrabold cursor-pointer shrink-0"
            style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--brand-ink)' }}
          >
            Εντάξει
          </button>
        </div>
      )}

      {isInsideApp && normalizedView !== 'lift-me-up' && (
        <MitosTopBar
          activeView={normalizedView}
          centerBadge={normalizedView === 'home' ? modeLabel : VIEW_LABELS[normalizedView]}
          onBack={handleTopBarBack}
          onSwitchVersion={() => {
            setVersionPickerFlow('switch');
            setEntryStage('version');
          }}
          onOpenCaregiver={() =>
            setActiveView((v) => (v === 'caregiver' ? 'home' : 'caregiver'))
          }
          onOpenPrivacy={() =>
            setActiveView((v) => (v === 'privacy' ? 'home' : 'privacy'))
          }
        />
      )}

      {/* Persistent Panic Mode (mint oval) & Encouragement (warm gold star) bar on sub-views */}
      {isInsideApp && normalizedView !== 'home' && normalizedView !== 'lift-me-up' && (
        <div className="w-full max-w-5xl mx-auto px-4 sm:px-5 pt-1 pb-2 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              setBuddyReaction('calm');
              setPanicOpen(true);
            }}
            className="min-h-[44px] px-4 py-1.5 rounded-full border-2 inline-flex items-center gap-2 text-xs font-extrabold cursor-pointer transition-transform active:scale-95"
            style={{
              backgroundColor: '#E0F7F4',
              borderColor: '#5EEAD4',
              color: '#115E59',
            }}
          >
            <Wind className="w-4 h-4 text-[#0D9488] shrink-0" aria-hidden="true" />
            <span>Παύση / Επαναφορά</span>
          </button>

          <button
            type="button"
            onClick={() => setEncouragementOpen(true)}
            className="min-h-[44px] px-4 py-1.5 rounded-2xl border-2 inline-flex items-center gap-2 text-xs font-extrabold cursor-pointer transition-transform active:scale-95"
            style={{
              backgroundColor: '#FEF3C7',
              borderColor: '#F59E0B',
              color: '#78350F',
            }}
          >
            <Star className="w-4 h-4 text-[#D97706] fill-[#F59E0B] shrink-0" aria-hidden="true" />
            <span>Θέλω ενθάρρυνση</span>
          </button>
        </div>
      )}

      {/* Existing TTS & VoiceoverBar preserved untouched */}
      <VoiceoverBar
        enabled={profile.autoReadAloud && isInsideApp}
        isOnboarding={!isInsideApp}
        routeKey={isInsideApp ? normalizedView : entryStage}
        pageLabel={isInsideApp ? VIEW_LABELS[normalizedView] : 'Είσοδος στον Μίτο'}
        onNavigateView={(view) => setActiveView(view)}
        onGoBack={handleTopBarBack}
        onFinishOnboarding={() => {
          updateProfile({ hasCompletedSetup: true });
          setEntryStage('app');
        }}
        onSetTheme={(visualTheme) => updateProfile({ visualTheme })}
        onDisable={() => updateProfile({ autoReadAloud: false })}
      />

      <main id="main-content" className={`flex-1 ${isInsideApp ? 'pb-28' : ''}`}>
        {/* 1. FIRST SCREEN: Δημιουργία Προφίλ / Σύνδεση / Έχω κωδικό */}
        {entryStage === 'auth' && (
          <AuthEntryView
            profile={profile}
            initialTab={authInitialTab}
            onAuthenticatedNewUser={(email, displayName, rememberMe) => {
              updateProfile({
                hasAuthenticated: true,
                hasCompletedSetup: false,
                rememberMe,
                account: {
                  method: 'email',
                  identifier: email,
                  displayName,
                  rememberMe,
                  createdAt: new Date().toISOString(),
                },
              });
              setVersionPickerFlow('onboarding');
              setEntryStage('version');
            }}
            onAuthenticatedExistingUser={(email, displayName, loadedProfile, rememberMe) => {
              if (loadedProfile) {
                replaceProfile({
                  ...loadedProfile,
                  hasAuthenticated: true,
                  rememberMe,
                  account: {
                    method: 'email',
                    identifier: email,
                    displayName: loadedProfile.account?.displayName || displayName,
                    rememberMe,
                    createdAt: loadedProfile.account?.createdAt || new Date().toISOString(),
                  },
                });
                setVersionPickerFlow(loadedProfile.hasCompletedSetup ? 'switch' : 'onboarding');
                setEntryStage('version');
              } else {
                updateProfile({
                  hasAuthenticated: true,
                  rememberMe,
                  account: {
                    method: 'email',
                    identifier: email,
                    displayName,
                    rememberMe,
                    createdAt: new Date().toISOString(),
                  },
                });
                setVersionPickerFlow('onboarding');
                setEntryStage('version');
              }
            }}
            onLoadedPairedProfile={(loadedProfile, pairCode, caregiverName) => {
              replaceProfile({
                ...loadedProfile,
                hasAuthenticated: true,
                hasCompletedSetup: true,
                rememberMe: true,
                account: {
                  method: 'pair_code',
                  identifier: `Κωδικός ${pairCode}`,
                  displayName: `Προφίλ (${caregiverName})`,
                  rememberMe: true,
                  createdAt: new Date().toISOString(),
                },
                caregiver: {
                  ...loadedProfile.caregiver,
                  isPaired: true,
                  pairCode,
                  pairedCaregiverName: caregiverName,
                  locationDisclosureAccepted: true,
                },
              });
              setEntryStage('app');
              setActiveView('home');
            }}
            onContinueOfflineGuest={(rememberMe) => {
              updateProfile({ hasAuthenticated: true, rememberMe });
              setVersionPickerFlow('onboarding');
              setEntryStage('version');
            }}
          />
        )}

        {/* 2. SECOND SCREEN: Διάλεξε το version σου */}
        {entryStage === 'version' && (
          <VersionEntryView
            profile={profile}
            modeFlow={versionPickerFlow}
            onBack={() => {
              if (versionPickerFlow === 'switch') {
                setEntryStage('app');
              } else {
                setEntryStage('auth');
              }
            }}
            onStartOnboardingForVersion={(mode) => {
              applySelectedMode(mode, {
                hasAuthenticated: true,
              });
              setEntryStage('onboarding');
            }}
            onEnterVersionDirectly={(mode) => {
              applySelectedMode(mode, {
                hasAuthenticated: true,
                hasCompletedSetup: true,
              });
              setActiveView('home');
              setEntryStage('app');
            }}
          />
        )}

        {/* 3. THIRD SCREEN: Προσαρμογή σε 7 βήματα */}
        {entryStage === 'onboarding' && (
          <SevenStepOnboardingView
            profile={profile}
            onUpdate={updateProfile}
            onBackToVersion={() => {
              setVersionPickerFlow('onboarding');
              setEntryStage('version');
            }}
            onFinish={() => {
              updateProfile({ hasCompletedSetup: true });
              setEntryStage('app');
              setActiveView('home');
            }}
          />
        )}

        {/* 3. MAIN APPLICATION */}
        {isInsideApp && (
          <>
            {normalizedView === 'home' && (
              <HomeView
                profile={profile}
                buddyReaction={buddyReaction}
                reminderPhotoUrl={reminderPhotoUrl}
                reminderLabel={reminderLabel}
                onNavigate={setActiveView}
                onChangeEnergy={handleChangeEnergy}
                onOpenPanicReset={() => {
                  setBuddyReaction('calm');
                  setPanicOpen(true);
                }}
                onOpenEncouragement={() => setEncouragementOpen(true)}
                onLaunchEasy5MinTask={handleLaunchEasy5MinTask}
              />
            )}

            {/* Button 1: active_step_view */}
            {normalizedView === 'start' && (
              <StartTaskView
                profile={profile}
                initialDescription={guideInitialTask}
                onConsumeInitialDescription={() => setGuideInitialTask(undefined)}
                onTriggerScreenFlash={triggerGentleVisualNotice}
                onStepCompleted={(title) => {
                  recordAchievement(title, 'step');
                  setBuddyReaction('thumbs_up');
                }}
                onAllStepsCompleted={(ctx) => {
                  recordAchievement(`Ολοκλήρωσα: ${ctx}`, 'task');
                  setBuddyReaction('happy');
                }}
                onBackHome={() => setActiveView('home')}
              />
            )}

            {/* Button 2: active_task_view */}
            {normalizedView === 'active-task' && (
              <ActiveTaskView
                profile={profile}
                onUpdateProfile={updateProfile}
                onRecordAchievement={recordAchievement}
                onSetBuddyReaction={handleSetBuddyReaction}
                onBreakDownInStepView={handleBreakDownInStepView}
                onOpenSchedule={() => setActiveView('schedule')}
              />
            )}

            {/* Button 3: full_schedule_view */}
            {normalizedView === 'schedule' && (
              <FullScheduleView
                profile={profile}
                onUpdateProfile={updateProfile}
                onRecordAchievement={recordAchievement}
                onBreakDownInStepView={handleBreakDownInStepView}
              />
            )}

            {/* Button 4: Study / Focus / Companion Mode Module */}
            {normalizedView === 'mode-module' && (
              <StudyAndModeModuleView
                profile={profile}
                onUpdateProfile={updateProfile}
                onRecordAchievement={recordAchievement}
                onSetBuddyReaction={handleSetBuddyReaction}
                onTriggerScreenFlash={triggerGentleVisualNotice}
                onBackHome={() => setActiveView('home')}
              />
            )}

            {normalizedView === 'buddy' && (
              <BuddyView
                profile={profile}
                onUpdateProfile={updateProfile}
                onBackHome={() => setActiveView('home')}
              />
            )}

            {normalizedView === 'caregiver' && (
              <CaregiverDashboardView
                profile={profile}
                isPinUnlocked={isPinUnlocked}
                onRequestPinUnlock={handleRequestPinUnlock}
                onUpdateProfile={updateProfile}
                onSetBuddyReaction={handleSetBuddyReaction}
                onTriggerAutoSosPopup={(notif) => setInactivityAlert(notif)}
              />
            )}

            {normalizedView === 'lift-me-up' && (
              <LiftMeUpView
                profile={profile}
                onUpdateProfile={updateProfile}
                onBackHome={() => setActiveView('home')}
              />
            )}

            {normalizedView === 'personalise' && (
              <PersonaliseView
                profile={profile}
                page={personalisePage}
                onPageChange={setPersonalisePage}
                onUpdate={updateProfile}
                onOpenCaregiver={() => setActiveView('caregiver')}
                onSignOut={handleSignOut}
                onTriggerScreenFlash={triggerGentleVisualNotice}
                onFinish={() => setActiveView('home')}
              />
            )}

            {normalizedView === 'privacy' && (
              <PrivacyDataView
                profile={profile}
                onUpdate={updateProfile}
                onClearSessionData={handleClearSessionData}
                onResetAll={handleResetAll}
                onDone={() => setActiveView('home')}
              />
            )}
          </>
        )}
      </main>

      {isInsideApp && (
        <MitosBottomDock
          activeView={normalizedView}
          onSelectHome={() => setActiveView('home')}
          onSelectBuddy={() => setActiveView('buddy')}
          onSelectPersonalise={() => setActiveView('personalise')}
        />
      )}

      {/* GLOBAL STICKY RED CIRCULAR SOS OVERLAY (visible on EVERY screen & feature when eligible) */}
      <GlobalSosOverlay profile={profile} onTriggerSosAlert={handleTriggerSosAlert} />

      {/* GLOBAL PANIC MODE / RESET MODAL (calm light-blue/mint) */}
      <PanicResetModal
        open={panicOpen}
        profile={profile}
        onClose={() => setPanicOpen(false)}
        onCompleteCalmBreak={() => setBuddyReaction('calm')}
      />

      {/* GLOBAL 48-HOUR ENCOURAGEMENT MODAL (warm golden-yellow/peach) */}
      <EncouragementModal
        open={encouragementOpen}
        profile={profile}
        onClose={() => setEncouragementOpen(false)}
        onOpenLiftMeUp={() => setActiveView('lift-me-up')}
      />

      {/* GLOBAL 4-DIGIT CAREGIVER PIN MODAL */}
      <PinUnlockModal
        open={pinModalState.open}
        expectedPinHash={profile.caregiver.pinHash}
        reasonLabel={pinModalState.reason}
        onSuccess={() => {
          setIsPinUnlocked(true);
          const cb = pinModalState.onSuccess;
          setPinModalState({ open: false, reason: '', onSuccess: null });
          cb?.();
        }}
        onCancel={() => setPinModalState({ open: false, reason: '', onSuccess: null })}
      />

      {/* GLOBAL AUTO-SOS INACTIVITY ALERT POP-UP */}
      <InactivitySosModal
        notification={inactivityAlert}
        onAcknowledge={() => setInactivityAlert(null)}
      />
    </div>
  );
}
