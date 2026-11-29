import { useState, useEffect } from 'react';
import { ChevronLeft, Check } from 'lucide-react';
import {
  SURVEY_QUESTIONS,
  type AccessibilityProfile,
} from '../types/accessibility';
import { VoiceRecorderButton } from './VoiceRecorderButton';

interface PersonalizationSurveyViewProps {
  profile: AccessibilityProfile;
  onUpdate: (patch: Partial<AccessibilityProfile>) => void;
  onComplete: () => void;
  onExitLater: () => void;
  showOwnHeader?: boolean;
  onStepChange?: (currentIndex: number, total: number) => void;
}

export function PersonalizationSurveyView({
  profile,
  onUpdate,
  onComplete,
  onExitLater,
  showOwnHeader = false,
  onStepChange,
}: PersonalizationSurveyViewProps) {
  // Start at the first unanswered question if returning, otherwise Q1
  const [index, setIndex] = useState<number>(() => {
    const firstUnanswered = SURVEY_QUESTIONS.findIndex(
      (q) => !(profile.surveyAnswers?.[q.id] || '').trim()
    );
    return firstUnanswered >= 0 ? firstUnanswered : 0;
  });

  const currentQuestion = SURVEY_QUESTIONS[index];
  const [draft, setDraft] = useState<string>(profile.surveyAnswers?.[currentQuestion.id] || '');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(profile.surveyAnswers?.[SURVEY_QUESTIONS[index].id] || '');
    setVoiceError(null);
    onStepChange?.(index + 1, SURVEY_QUESTIONS.length);
  }, [index, profile.surveyAnswers, onStepChange]);

  const saveAnswer = (value: string) => {
    const nextAnswers = {
      ...(profile.surveyAnswers || {}),
      [currentQuestion.id]: value.trim(),
    };
    onUpdate({
      surveyAnswers: nextAnswers,
      surveyConsent: true,
    });
  };

  const handleSaveAndNext = () => {
    saveAnswer(draft);
    if (index + 1 < SURVEY_QUESTIONS.length) {
      setIndex((i) => i + 1);
    } else {
      onComplete();
    }
  };

  const handleSkipQuestion = () => {
    if (index + 1 < SURVEY_QUESTIONS.length) {
      setIndex((i) => i + 1);
    } else {
      onComplete();
    }
  };

  const handleSaveAndExitLater = () => {
    if (draft.trim()) {
      saveAnswer(draft);
    }
    onExitLater();
  };

  return (
    <div className="max-w-md mx-auto px-5 pt-4 pb-10 space-y-5">
      {/* Standalone header when opened inside Onboarding */}
      {showOwnHeader && (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => (index > 0 ? setIndex((i) => i - 1) : onExitLater())}
            aria-label="Επιστροφή"
            className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: 'var(--icon-circle-bg)',
              color: 'var(--icon-circle-fg)',
            }}
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <span
            className="px-4 py-1.5 rounded-full text-xs font-extrabold font-mono-tabular"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--brand-ink)',
            }}
          >
            Ερώτηση {index + 1} από {SURVEY_QUESTIONS.length}
          </span>

          <span className="w-10" aria-hidden="true" />
        </div>
      )}

      {/* 6-Segment Sage Progress Bar matching Artboard-Screen3-Q1-Light */}
      <div className="space-y-2">
        <div className="grid grid-cols-6 gap-1.5" aria-hidden="true">
          {SURVEY_QUESTIONS.map((q, i) => {
            const isCurrent = i === index;
            const isAnswered = Boolean((profile.surveyAnswers?.[q.id] || '').trim());
            const isPast = i < index;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Μετάβαση στην ερώτηση ${i + 1}`}
                className="h-2 rounded-full cursor-pointer transition-colors"
                style={{
                  backgroundColor: isCurrent
                    ? 'var(--accent-primary)'
                    : isAnswered || isPast
                    ? 'var(--tile-guide-sub)'
                    : 'var(--border-hairline)',
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Main Question Card matching Artboard-Screen3-Q1-Light */}
      <section
        aria-live="polite"
        className="p-6 rounded-[28px] border space-y-5 shadow-sm"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {/* Soft-sage Topic Pill */}
        <div>
          <span
            className="inline-block px-3.5 py-1.5 rounded-full text-xs font-extrabold font-display"
            style={{
              backgroundColor: 'var(--tile-guide-bg)',
              color: 'var(--tile-guide-sub)',
            }}
          >
            {currentQuestion.topicBadge}
          </span>
        </div>

        {/* Bold Greek Question */}
        <h1
          className="text-xl sm:text-2xl font-extrabold leading-snug font-display"
          style={{ color: 'var(--brand-ink)' }}
        >
          {currentQuestion.question}
        </h1>

        {/* Soft-lavender Open-ended Textarea + Optional Voice */}
        <div
          className="p-4 rounded-[22px] space-y-3"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
        >
          <label htmlFor={`survey-${currentQuestion.id}`} className="sr-only">
            Η απάντησή σου
          </label>
          <textarea
            id={`survey-${currentQuestion.id}`}
            rows={4}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={currentQuestion.placeholder}
            className="w-full bg-transparent text-base resize-none focus:outline-none placeholder:opacity-70"
            style={{ color: 'var(--text-primary)' }}
          />
          <div className="flex items-center justify-end">
            <VoiceRecorderButton
              variant="green-pill"
              label="Πες την απάντηση"
              onTranscript={(txt) => setDraft((prev) => (prev ? `${prev} ${txt}` : txt))}
              onError={setVoiceError}
            />
          </div>
        </div>

        {voiceError && (
          <p className="text-xs" style={{ color: 'var(--status-alert)' }}>
            {voiceError}
          </p>
        )}

        {/* Consent reassurance toggle */}
        <button
          type="button"
          onClick={() => onUpdate({ surveyConsent: !profile.surveyConsent })}
          aria-pressed={profile.surveyConsent}
          className="w-full px-3.5 py-2.5 rounded-2xl flex items-center gap-2.5 text-left text-xs cursor-pointer"
          style={{
            backgroundColor: profile.surveyConsent ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
            color: profile.surveyConsent ? 'var(--tile-guide-sub)' : 'var(--text-secondary)',
          }}
        >
          <span
            aria-hidden="true"
            className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0"
            style={{
              backgroundColor: profile.surveyConsent ? 'var(--tile-guide-sub)' : 'transparent',
              borderColor: profile.surveyConsent ? 'var(--tile-guide-sub)' : 'var(--border-strong)',
              color: '#ffffff',
            }}
          >
            {profile.surveyConsent && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
          </span>
          <span className="font-semibold">
            Χρήση απαντήσεων για προσαρμογή των απαντήσεων του mitos. (προαιρετικό)
          </span>
        </button>

        {/* Primary Action: Save & Next */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={handleSaveAndNext}
            className="w-full py-4 px-5 rounded-full text-base font-extrabold font-display cursor-pointer min-h-[54px] transition-transform active:scale-[0.99]"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            {index + 1 < SURVEY_QUESTIONS.length
              ? 'Αποθήκευση & Επόμενη'
              : 'Αποθήκευση & Ολοκλήρωση'}
          </button>

          {/* Secondary Action: Skip this question */}
          <button
            type="button"
            onClick={handleSkipQuestion}
            className="w-full py-3.5 px-5 rounded-full text-sm font-bold font-display cursor-pointer min-h-[48px]"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--brand-ink)',
            }}
          >
            Παράλειψη αυτής της ερώτησης
          </button>
        </div>
      </section>

      {/* Bottom Quiet Link: Save Progress & Continue Later */}
      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          disabled={index === 0}
          className="text-xs font-bold px-3 py-2 rounded-full cursor-pointer disabled:opacity-35"
          style={{ color: 'var(--text-secondary)' }}
        >
          ← Προηγούμενη
        </button>
        <button
          type="button"
          onClick={handleSaveAndExitLater}
          className="text-xs font-bold underline underline-offset-4 cursor-pointer py-2"
          style={{ color: 'var(--text-secondary)' }}
        >
          Συνέχεια άλλη στιγμή · Αποθήκευση προόδου
        </button>
      </div>
    </div>
  );
}
