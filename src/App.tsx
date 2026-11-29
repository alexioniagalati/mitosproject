import { useState, useCallback, useRef, useEffect } from 'react';
import { SURVEY_QUESTIONS, type AppView } from './types/accessibility';
import { useAccessibilityProfile } from './hooks/useAccessibilityProfile';
import { MitosBottomDock, MitosTopBar } from './components/MitosChrome';
import { AudioSupportPromptView } from './components/AudioSupportPromptView';
import { OnboardingSetupView } from './components/OnboardingSetupView';
import { PersonalizationSurveyView } from './components/PersonalizationSurveyView';
import { PersonaliseView } from './components/PersonaliseView';
import { PrivacyDataView } from './components/PrivacyDataView';
import { HomeView } from './components/HomeView';
import { StartTaskView } from './components/StartTaskView';
import { ReadAdaptView } from './components/ReadAdaptView';
import { LostPriorityView } from './components/LostPriorityView';
import { TodoListView } from './components/TodoListView';
import { BuddyView } from './components/BuddyView';
import { VoiceoverBar } from './components/VoiceoverBar';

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
};

export default function App() {
  const { profile, updateProfile, resetProfile, clearSessionData } = useAccessibilityProfile();
  const [activeView, setActiveView] = useState<AppView>('home');
  const [personalisePage, setPersonalisePage] = useState<1 | 2>(1);
  const [surveyBadge, setSurveyBadge] = useState<string>(
    `Ερώτηση 1 από ${SURVEY_QUESTIONS.length}`
  );
  const [guideInitialTask, setGuideInitialTask] = useState<string | undefined>(undefined);

  // Start at the audio-support prompt ("Θες ηχητική υποστήριξη?") whenever the app opens
  const [onboardingStage, setOnboardingStage] = useState<
    'audio-prompt' | 'setup' | 'survey' | 'done'
  >('audio-prompt');

  // Global accessible Screen Flash visual alert overlay
  const [flashActive, setFlashActive] = useState(false);
  const flashTimerRef = useRef<number | null>(null);

  const triggerScreenFlash = useCallback(() => {
    if (flashTimerRef.current) {
      window.clearTimeout(flashTimerRef.current);
    }
    setFlashActive(true);
    flashTimerRef.current = window.setTimeout(() => {
      setFlashActive(false);
    }, 1250);
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  const handleFinishOnboarding = useCallback(() => {
    updateProfile({ hasCompletedSetup: true });
    setOnboardingStage('done');
    setActiveView('home');
  }, [updateProfile]);

  const handleResetAll = useCallback(() => {
    resetProfile();
    setPersonalisePage(1);
    setActiveView('home');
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

      {/* Gentle Visual Screen Flash Overlay (for Sensory Alert #2) */}
      {flashActive && (
        <div
          aria-hidden="true"
          className="mitos-screen-flash-overlay pointer-events-none fixed inset-0 z-50 border-[10px]"
          style={{
            borderColor: 'var(--tile-guide-sub)',
            backgroundColor: 'rgba(228, 238, 220, 0.32)',
          }}
        />
      )}

      {!isOnboarding && (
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
              updateProfile({ autoReadAloud: true });
              setOnboardingStage('setup');
            }}
            onChooseNo={() => {
              updateProfile({ autoReadAloud: false });
              setOnboardingStage('setup');
            }}
          />
        )}

        {onboardingStage === 'setup' && (
          <OnboardingSetupView
            profile={profile}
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
            onComplete={handleFinishOnboarding}
            onExitLater={handleFinishOnboarding}
          />
        )}

        {onboardingStage === 'done' && (
          <>
            {activeView === 'home' && <HomeView onNavigate={setActiveView} />}

            {activeView === 'start' && (
              <StartTaskView
                profile={profile}
                initialDescription={guideInitialTask}
                onConsumeInitialDescription={handleConsumeGuideTask}
                onTriggerScreenFlash={triggerScreenFlash}
                onBackHome={() => setActiveView('home')}
              />
            )}

            {activeView === 'read' && (
              <ReadAdaptView
                profile={profile}
                onBackHome={() => setActiveView('home')}
              />
            )}

            {activeView === 'lost' && (
              <LostPriorityView
                profile={profile}
                onGuideTask={handleGuideTaskFromOtherView}
                onBackHome={() => setActiveView('home')}
              />
            )}

            {activeView === 'todo' && (
              <TodoListView
                profile={profile}
                onGuideTask={handleGuideTaskFromOtherView}
                onTriggerScreenFlash={triggerScreenFlash}
              />
            )}

            {activeView === 'buddy' && (
              <BuddyView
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
                onTriggerScreenFlash={triggerScreenFlash}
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
                onClearSessionData={clearSessionData}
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
