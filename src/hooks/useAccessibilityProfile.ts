import { useState, useEffect, useCallback } from 'react';
import { DEFAULT_PROFILE, type AccessibilityProfile, type FontChoice } from '../types/accessibility';

export const PROFILE_STORAGE_KEY = 'vima_a11y_profile_v1';

const FONT_STACKS: Record<FontChoice, string> = {
  atkinson: "'Atkinson Hyperlegible', 'IBM Plex Sans', system-ui, sans-serif",
  nunito: "'Nunito', 'IBM Plex Sans', system-ui, sans-serif",
  system: "'IBM Plex Sans', system-ui, -apple-system, sans-serif",
};

function loadSavedProfile(): AccessibilityProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw) as Partial<AccessibilityProfile>;
    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      difficulties: Array.isArray(parsed.difficulties)
        ? parsed.difficulties
        : DEFAULT_PROFILE.difficulties,
      surveyAnswers:
        parsed.surveyAnswers && typeof parsed.surveyAnswers === 'object'
          ? parsed.surveyAnswers
          : DEFAULT_PROFILE.surveyAnswers,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function useAccessibilityProfile() {
  const [profile, setProfile] = useState<AccessibilityProfile>(() => loadSavedProfile());

  useEffect(() => {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
  }, [profile]);

  // Apply adaptive visual & typographic preferences directly to document root
  useEffect(() => {
    const root = document.documentElement;

    root.classList.remove('dark', 'theme-calm', 'theme-high-contrast');
    if (profile.visualTheme === 'dark') {
      root.classList.add('dark');
    } else if (profile.visualTheme === 'calm') {
      root.classList.add('theme-calm');
    } else if (profile.visualTheme === 'high-contrast') {
      root.classList.add('dark', 'theme-high-contrast');
    }

    root.classList.toggle('reduce-motion', profile.reduceMotion);
    root.classList.toggle('reading-guide', profile.readingGuide || profile.easyReading);
    root.classList.toggle('cvd-safe', profile.colorBlindSupport);

    const fontStack = FONT_STACKS[profile.fontFamily] || FONT_STACKS.atkinson;
    root.style.setProperty('--a11y-font-family', fontStack);
    root.style.setProperty('--a11y-font-scale', String(profile.fontScale));

    const effectiveWordSpacing = profile.easyReading
      ? Math.max(profile.wordSpacing, 0.06)
      : profile.wordSpacing;
    const effectiveLetterSpacing = profile.easyReading
      ? Math.max(profile.letterSpacing, 0.02)
      : profile.letterSpacing;
    const effectiveLineHeight = profile.easyReading
      ? Math.max(profile.lineHeight, 1.75)
      : profile.lineHeight;

    root.style.setProperty('--a11y-word-spacing', `${effectiveWordSpacing}em`);
    root.style.setProperty('--a11y-letter-spacing', `${effectiveLetterSpacing}em`);
    root.style.setProperty('--a11y-line-height', String(effectiveLineHeight));
  }, [profile]);

  const updateProfile = useCallback((patch: Partial<AccessibilityProfile>) => {
    setProfile((prev) => ({ ...prev, ...patch }));
  }, []);

  const clearSessionData = useCallback(() => {
    try {
      window.localStorage.removeItem('mitos_todos_v1');
      window.localStorage.removeItem('vima_friction_reports_v1');
      window.localStorage.removeItem('mitos_user_feedback_v1');
    } catch {
      // ignore
    }
  }, []);

  const resetProfile = useCallback(() => {
    setProfile({ ...DEFAULT_PROFILE });
    try {
      window.localStorage.removeItem(PROFILE_STORAGE_KEY);
      window.localStorage.removeItem('mitos_todos_v1');
      window.localStorage.removeItem('vima_friction_reports_v1');
      window.localStorage.removeItem('mitos_user_feedback_v1');
    } catch {
      // ignore
    }
  }, []);

  return { profile, updateProfile, resetProfile, clearSessionData };
}
