import { useState, useEffect, useCallback } from 'react';
import {
  DEFAULT_BUDDY_CUSTOMIZATION,
  DEFAULT_HFA_ELIGIBLE_FIELDS,
  DEFAULT_LIFT_ME_UP,
  DEFAULT_PROFILE,
  type AccessibilityProfile,
  type FontChoice,
  type HfaAdaptiveField,
} from '../types/accessibility';

export const PROFILE_STORAGE_KEY = 'vima_a11y_profile_v1';
export const SESSION_PROFILE_STORAGE_KEY = 'vima_a11y_session_v1';

const FONT_STACKS: Record<FontChoice, string> = {
  atkinson: "'Atkinson Hyperlegible', 'IBM Plex Sans', system-ui, sans-serif",
  nunito: "'Nunito', 'IBM Plex Sans', system-ui, sans-serif",
  system: "'IBM Plex Sans', system-ui, -apple-system, sans-serif",
};

function parseProfileJson(raw: string | null): AccessibilityProfile | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AccessibilityProfile>;
    const rawBuddy = parsed.buddyCustomization;
    const mergedBuddy =
      rawBuddy && typeof rawBuddy === 'object'
        ? {
            ...DEFAULT_BUDDY_CUSTOMIZATION,
            ...rawBuddy,
            customColors: {
              ...DEFAULT_BUDDY_CUSTOMIZATION.customColors,
              ...(rawBuddy.customColors && typeof rawBuddy.customColors === 'object'
                ? rawBuddy.customColors
                : {}),
            },
            recentColors:
              Array.isArray(rawBuddy.recentColors) && rawBuddy.recentColors.length > 0
                ? rawBuddy.recentColors
                : DEFAULT_BUDDY_CUSTOMIZATION.recentColors,
          }
        : { ...DEFAULT_BUDDY_CUSTOMIZATION };

    const rawLift = parsed.liftMeUp;
    const mergedLift =
      rawLift && typeof rawLift === 'object'
        ? {
            ...DEFAULT_LIFT_ME_UP,
            ...rawLift,
            smallWins: Array.isArray(rawLift.smallWins)
              ? rawLift.smallWins
              : DEFAULT_LIFT_ME_UP.smallWins,
            helpfulHistory: Array.isArray(rawLift.helpfulHistory)
              ? rawLift.helpfulHistory
              : DEFAULT_LIFT_ME_UP.helpfulHistory,
          }
        : { ...DEFAULT_LIFT_ME_UP };

    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      account:
        parsed.account && typeof parsed.account === 'object' ? parsed.account : DEFAULT_PROFILE.account,
      rememberMe: Boolean(parsed.rememberMe ?? parsed.account?.rememberMe ?? false),
      difficulties: Array.isArray(parsed.difficulties)
        ? parsed.difficulties
        : DEFAULT_PROFILE.difficulties,
      surveyAnswers:
        parsed.surveyAnswers && typeof parsed.surveyAnswers === 'object'
          ? parsed.surveyAnswers
          : DEFAULT_PROFILE.surveyAnswers,
      hfaLearningConsent: parsed.hfaLearningConsent === true,
      hfaRawTextConsent: parsed.hfaLearningConsent === true && parsed.hfaRawTextConsent === true,
      hfaEligibleFields: Array.isArray(parsed.hfaEligibleFields)
        ? parsed.hfaEligibleFields.filter((f): f is HfaAdaptiveField =>
            DEFAULT_HFA_ELIGIBLE_FIELDS.includes(f as HfaAdaptiveField)
          )
        : [...DEFAULT_HFA_ELIGIBLE_FIELDS],
      buddyCustomization: mergedBuddy,
      liftMeUp: mergedLift,
    };
  } catch {
    return null;
  }
}

function loadSavedProfile(): AccessibilityProfile {
  try {
    const fromSession = parseProfileJson(window.sessionStorage.getItem(SESSION_PROFILE_STORAGE_KEY));
    if (fromSession) return fromSession;
    const fromLocal = parseProfileJson(window.localStorage.getItem(PROFILE_STORAGE_KEY));
    if (fromLocal) return fromLocal;
    return DEFAULT_PROFILE;
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function useAccessibilityProfile() {
  const [profile, setProfile] = useState<AccessibilityProfile>(() => loadSavedProfile());

  useEffect(() => {
    try {
      // Active tab always keeps the full session state
      window.sessionStorage.setItem(SESSION_PROFILE_STORAGE_KEY, JSON.stringify(profile));

      // Persistent localStorage honors "Remember me": if an account is created with rememberMe=false,
      // do not persist account credentials across browser restarts
      const persistentCopy: AccessibilityProfile =
        profile.account && !profile.rememberMe
          ? {
              ...profile,
              account: null,
              rememberMe: false,
            }
          : profile;

      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(persistentCopy));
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

  const signOutAccount = useCallback(() => {
    setProfile((prev) => ({
      ...prev,
      account: null,
      rememberMe: false,
      hasCompletedSetup: false,
    }));
    try {
      window.sessionStorage.removeItem(SESSION_PROFILE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const clearSessionData = useCallback(() => {
    try {
      window.localStorage.removeItem('mitos_todos_v1');
      window.localStorage.removeItem('vima_friction_reports_v1');
      window.localStorage.removeItem('mitos_user_feedback_v1');
      window.localStorage.removeItem('mitos_ai_cache_v1');
    } catch {
      // ignore
    }
  }, []);

  const resetProfile = useCallback(() => {
    setProfile({ ...DEFAULT_PROFILE });
    try {
      window.localStorage.removeItem(PROFILE_STORAGE_KEY);
      window.sessionStorage.removeItem(SESSION_PROFILE_STORAGE_KEY);
      window.localStorage.removeItem('mitos_todos_v1');
      window.localStorage.removeItem('vima_friction_reports_v1');
      window.localStorage.removeItem('mitos_user_feedback_v1');
      window.localStorage.removeItem('mitos_ai_cache_v1');
    } catch {
      // ignore
    }
  }, []);

  return { profile, updateProfile, signOutAccount, resetProfile, clearSessionData };
}
