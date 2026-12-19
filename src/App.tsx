import { useState, useCallback, useRef, useEffect } from 'react';
import { SURVEY_QUESTIONS, type AppView } from './types/accessibility';
import { useAccessibilityProfile } from './hooks/useAccessibilityProfile';
import { MitosBottomDock, MitosTopBar } from './components/MitosChrome';
import { AudioSupportPromptView } from './components/AudioSupportPromptView';
import {
  OnboardingSetupView,
  type OnboardingStepNumber,
} from './components/OnboardingSetupView';
import { PersonalizationSurveyView } from './components/PersonalizationSurveyView';
import { PersonaliseView } from './components/PersonaliseView';
import { PrivacyDataView } from './components/PrivacyDataView';
import { HomeView } from './components/HomeView';
import { StartTaskView } from './components/StartTaskView';
import { ReadAdaptView } from './components/ReadAdaptView';
import { LostPriorityView } from './components/LostPriorityView';
import { TodoListView } from './components/TodoListView';
import { BuddyView } from './components/BuddyView';
import { LiftMeUpView } from './components/LiftMeUpView';
import { VoiceoverBar } from './components/VoiceoverBar';
import { clearClientAiCache } from './utils/apiClient';
import { clearAacSymbolCache } from './utils/aacSymbols';
import { clearAllCustomAacSymbols } from './utils/customAacStore';
import { eraseHfaProfile, syncHfaConsent } from './utils/hfaClient';

const VIEW_LABELS: Record<AppView, string> = {
  home: 'Αρχική οθόνη Μίτος',
  start: 'Καθοδήγησέ με',
  read: 'Βοήθεια Μελέτης',
  lost: 'Οργάνωση χρόνου',
  todo: 'Λίστα Εργασιών',
  buddy: 'Ο Μπάντι μου',
  personalise: 'Εξατομίκευση Εμπειρίας',
  privacy: 'Απόρρητο και Δεδομένα',
  survey: 'Ερωτηματολόγιο Εξατομίκευσης',
  'lift-me-up': 'Δώσε μου ώθηση',
};

export default function App() {
  const { profile, updateProfile, resetProfile, clearSessionData, signOutAccount } =
    useAccessibilityProfile();
  const [activeView, setActiveView] = useState<AppView>('home');
  const [personalisePage, setPersonalisePage] = useState<1 | 2>(1);
  const [surveyBadge, setSurveyBadge] = useState<string>(
    `Ερώτηση 1 από ${SURVEY_QUESTIONS.length}`
  );
  const [guideInitialTask, setGuideInitialTask] = useState<string | undefined>(undefined);
  const [onboardingSetupStep, setOnboardingSetupStep] = useState<OnboardingStepNumber>(1);

  // Skip onboarding straight to home when user created a profile with "Remember me" enabled
  const [onboardingStage, setOnboardingStage] = useState<
    'audio-prompt' | 'setup' | 'survey' | 'done'
  >(() =>
    profile.account && profile.rememberMe && profile.hasCompletedSetup ? 'done' : 'audio-prompt'
  );

  // Global gentle non-flashing visual notification banner (opt-in, photosensitivity-safe)
  const [visualNoticeActive, setVisualNoticeActive] = useState(false);
  const visualNoticeTimerRef = useRef<number | null>(null);

  const triggerGentleVisualNotice = useCallback(() => {
    if (visualNoticeTimerRef.current) {
      window.clearTimeout(visualNoticeTimerRef.current);
    }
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

  useEffect(() => {
    void syncHfaConsent(profile);
  }, [
    profile.hfaLearningConsent,
    profile.hfaRawTextConsent,
    profile.localOnlyMode,
    profile.hfaEligibleFields,
  ]);

  const handleFinishOnboarding = useCallback(() => {
    updateProfile({ hasCompletedSetup: true });
    setOnboardingStage('done');
    setActiveView('home');
  }, [updateProfile]);

  const handleClearSessionData = useCallback(() => {
    clearSessionData();
    clearClientAiCache();
    clearAacSymbolCache();
    void clearAllCustomAacSymbols();
  }, [clearSessionData]);

  const handleReturnToProfileStep = useCallback(() => {
    setOnboardingSetupStep(4);
    setOnboardingStage('setup');
  }, []);

  const handleSignOut = useCallback(() => {
    signOutAccount();
    setOnboardingSetupStep(4);
    setOnboardingStage('setup');
  }, [signOutAccount]);

  const handleResetAll = useCallback(() => {
    void eraseHfaProfile();
    resetProfile();
    clearClientAiCache();
    clearAacSymbolCache();
    void clearAllCustomAacSymbols();
    setPersonalisePage(1);
    setActiveView('home');
    setOnboardingSetupStep(1);
    setOnboardingStage('audio-prompt');
  }, [resetProfile]);

  const handleGuideTaskFromOtherView = useCallback((taskText: string) => {
    setGuideInitialTask(taskText);
    setActiveView('start');
  }, []);

  const handleConsumeGuideTask = useCallback(() => {
    setGuideInitialTask(undefined);
  }, []);

  const handleSurveyStepChange = useCallback((stepNum: number, total: number) => {
    setSurveyBadge(`Ερώτηση ${stepNum} από ${total}`);
  }, []);

  const handleTopBarBack = () => {
    if (activeView === 'survey') {
      setPersonalisePage(1);
      setActiveView('personalise');
      return;
    }
    if (activeView === 'personalise' && personalisePage === 2) {
      setPersonalisePage(1);
      return;
    }
    setActiveView('home');
  };

  const topBarCenterBadge =
    activeView === 'personalise'
      ? `${personalisePage} / 2`
      : activeView === 'survey'
      ? surveyBadge
      : undefined;

  const isOnboarding = onboardingStage !== 'done';

  const voiceoverRouteKey =
    onboardingStage === 'audio-prompt'
      ? 'audio-prompt'
      : onboardingStage === 'setup'
      ? 'onboarding-setup'
      : onboardingStage === 'survey'
      ? `onboarding-survey-${surveyBadge}`
      : activeView === 'personalise'
      ? `personalise-${personalisePage}`
      : activeView === 'survey'
      ? `survey-${surveyBadge}`
      : activeView;

  const voiceoverPageLabel =
    onboardingStage === 'audio-prompt'
      ? 'Ηχητική υποστήριξη'
      : onboardingStage === 'setup'
      ? 'Αρχική ρύθμιση προσβασιμότητας'
      : onboardingStage === 'survey'
      ? `Ερωτηματολόγιο εξατομίκευσης (${surveyBadge})`
      : activeView === 'personalise'
      ? `Εξατομίκευση Εμπειρίας, σελίδα ${personalisePage} από 2`
      : VIEW_LABELS[activeView];

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        color: 'var(--text-primary)',
      }}
    >
      {/* Accessible skip-to-content link for keyboard & screen-reader users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:font-bold"
        style={{
          backgroundColor: 'var(--accent-primary)',
          color: 'var(--accent-text)',
        }}
      >
        Μετάβαση στο κύριο περιεχόμενο
      </a>

      {/* Gentle Non-Flashing Visual Notification Banner (opt-in, WCAG 2.3.1 safe) */}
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
            aria-label="Κλείσιμο οπτικής ειδοποίησης"
            className="min-h-[44px] px-3 rounded-full text-xs font-extrabold cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--brand-ink)',
            }}
          >
            Εντάξει
          </button>
        </div>
      )}

      {!isOnboarding && activeView !== 'lift-me-up' && (
        <MitosTopBar
          activeView={activeView}
          centerBadge={topBarCenterBadge}
          onBack={handleTopBarBack}
          onOpenPrivacy={() =>
            setActiveView((v) => (v === 'privacy' ? 'home' : 'privacy'))
          }
        />
      )}

      {/* Global Voiceover, Visual Captions & Hands-Free Voice Navigation Bar (only when user chose ΝΑΙ / enabled) */}
      <VoiceoverBar
        enabled={profile.autoReadAloud && onboardingStage !== 'audio-prompt'}
        isOnboarding={isOnboarding}
        routeKey={voiceoverRouteKey}
        pageLabel={voiceoverPageLabel}
        onNavigateView={(view) => setActiveView(view)}
        onGoBack={handleTopBarBack}
        onFinishOnboarding={handleFinishOnboarding}
        onSetTheme={(visualTheme) => updateProfile({ visualTheme })}
        onDisable={() => updateProfile({ autoReadAloud: false })}
      />

      <main
        id="main-content"
        className={`flex-1 ${!isOnboarding ? 'pb-28' : ''}`}
      >
        {onboardingStage === 'audio-prompt' && (
          <AudioSupportPromptView
            onChooseYes={() => {
              updateProfile({
                autoReadAloud: true,
                difficulties: [],
                fontScale: 1,
                languageLevel: 'clear',
                colorBlindSupport: false,
                easyReading: false,
              });
              setOnboardingSetupStep(1);
              setOnboardingStage('setup');
            }}
            onChooseNo={() => {
              updateProfile({
                autoReadAloud: false,
                difficulties: [],
                fontScale: 1,
                languageLevel: 'clear',
                colorBlindSupport: false,
                easyReading: false,
              });
              setOnboardingSetupStep(1);
              setOnboardingStage('setup');
            }}
          />
        )}

        {onboardingStage === 'setup' && (
          <OnboardingSetupView
            profile={profile}
            initialStep={onboardingSetupStep}
            onUpdate={updateProfile}
            onFinish={handleFinishOnboarding}
            onStartSurvey={() => setOnboardingStage('survey')}
          />
        )}

        {onboardingStage === 'survey' && (
          <PersonalizationSurveyView
            profile={profile}
            onUpdate={updateProfile}
            showOwnHeader
            onComplete={handleReturnToProfileStep}
            onExitLater={handleReturnToProfileStep}
          />
        )}

        {onboardingStage === 'done' && (
          <>
            {activeView === 'home' && <HomeView profile={profile} onNavigate={setActiveView} />}

            {activeView === 'start' && (
              <StartTaskView
                profile={profile}
                initialDescription={guideInitialTask}
                onConsumeInitialDescription={handleConsumeGuideTask}
                onTriggerScreenFlash={triggerGentleVisualNotice}
                onBackHome={() => setActiveView('home')}
              />
            )}

            {activeView === 'read' && (
              <ReadAdaptView
                profile={profile}
                onTriggerScreenFlash={triggerGentleVisualNotice}
                onBackHome={() => setActiveView('home')}
              />
            )}

            {activeView === 'lost' && (
              <LostPriorityView
                profile={profile}
                onUpdateProfile={updateProfile}
                onGuideTask={handleGuideTaskFromOtherView}
                onTriggerScreenFlash={triggerGentleVisualNotice}
                onBackHome={() => setActiveView('home')}
              />
            )}

            {activeView === 'todo' && (
              <TodoListView
                profile={profile}
                onGuideTask={handleGuideTaskFromOtherView}
                onTriggerScreenFlash={triggerGentleVisualNotice}
              />
            )}

            {activeView === 'buddy' && (
              <BuddyView
                profile={profile}
                onUpdateProfile={updateProfile}
                onBackHome={() => setActiveView('home')}
              />
            )}

            {activeView === 'lift-me-up' && (
              <LiftMeUpView
                profile={profile}
                onUpdateProfile={updateProfile}
                onBackHome={() => setActiveView('home')}
              />
            )}

            {activeView === 'personalise' && (
              <PersonaliseView
                profile={profile}
                page={personalisePage}
                onPageChange={setPersonalisePage}
                onUpdate={updateProfile}
                onOpenSurvey={() => setActiveView('survey')}
                onOpenProfileCreation={handleReturnToProfileStep}
                onSignOut={handleSignOut}
                onTriggerScreenFlash={triggerGentleVisualNotice}
                onFinish={() => setActiveView('home')}
              />
            )}

            {activeView === 'survey' && (
              <PersonalizationSurveyView
                profile={profile}
                onUpdate={updateProfile}
                onStepChange={handleSurveyStepChange}
                onComplete={() => {
                  setPersonalisePage(1);
                  setActiveView('personalise');
                }}
                onExitLater={() => {
                  setPersonalisePage(1);
                  setActiveView('personalise');
                }}
              />
            )}

            {activeView === 'privacy' && (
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

      {!isOnboarding && (
        <MitosBottomDock
          activeView={activeView}
          onSelectHome={() => setActiveView('home')}
          onSelectBuddy={() => setActiveView('buddy')}
          onSelectPersonalise={() => setActiveView('personalise')}
        />
      )}
    </div>
  );
}
