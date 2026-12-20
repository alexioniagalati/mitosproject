import { useState, useEffect, useCallback } from 'react';
import {
  DEFAULT_BUDDY_CUSTOMIZATION,
  DEFAULT_CAREGIVER_CONFIG,
  DEFAULT_DISPLAY_PREFS,
  DEFAULT_HFA_ELIGIBLE_FIELDS,
  DEFAULT_LIFT_ME_UP,
  DEFAULT_PRIORITIES,
  DEFAULT_PROFILE,
  type AccessibilityProfile,
  type AchievementRecord,
  type DisplayPrefs,
  type HfaAdaptiveField,
  type PriorityDomainId,
  type VisualTheme,
} from '../types/accessibility';
import { getRolling48hAchievements, getTodayIsoDate } from '../utils/mitosModes';
import { syncService } from '../utils/syncService';

export const PROFILE_STORAGE_KEY = 'vima_a11y_profile_v1';
export const SESSION_PROFILE_STORAGE_KEY = 'vima_a11y_session_v1';

const DISPLAY_FONT_STACKS: Record<DisplayPrefs['font_family'], string> = {
  clean: "'Atkinson Hyperlegible', 'IBM Plex Sans', system-ui, -apple-system, sans-serif",
  bold_clear: "'Nunito', 'Atkinson Hyperlegible', system-ui, sans-serif",
};

const DISPLAY_FONT_PX: Record<DisplayPrefs['font_size'], number> = {
  normal: 16,
  large: 19,
  xlarge: 22,
};

function mapContrastToVisualTheme(contrast: DisplayPrefs['theme_contrast']): VisualTheme {
  if (contrast === 'cream') return 'calm';
  if (contrast === 'dark') return 'dark';
  if (contrast === 'high_contrast') return 'high-contrast';
  return 'light';
}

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

    const mergedDisplayPrefs: DisplayPrefs = {
      ...DEFAULT_DISPLAY_PREFS,
      ...(parsed.display_prefs && typeof parsed.display_prefs === 'object' ? parsed.display_prefs : {}),
    };

    const mergedCaregiver = {
      ...DEFAULT_CAREGIVER_CONFIG,
      ...(parsed.caregiver && typeof parsed.caregiver === 'object' ? parsed.caregiver : {}),
      sosContacts: Array.isArray(parsed.caregiver?.sosContacts) ? parsed.caregiver.sosContacts : [],
      notifications: Array.isArray(parsed.caregiver?.notifications) ? parsed.caregiver.notifications : [],
      jointStudyConstraints: {
        ...DEFAULT_CAREGIVER_CONFIG.jointStudyConstraints,
        ...(parsed.caregiver?.jointStudyConstraints || {}),
      },
    };

    const validPriorities = Array.isArray(parsed.priorities) && parsed.priorities.length > 0
      ? (parsed.priorities.filter((p): p is PriorityDomainId =>
          DEFAULT_PRIORITIES.includes(p as PriorityDomainId)
        ))
      : [...DEFAULT_PRIORITIES];

    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      account:
        parsed.account && typeof parsed.account === 'object' ? parsed.account : DEFAULT_PROFILE.account,
      rememberMe: Boolean(parsed.rememberMe ?? parsed.account?.rememberMe ?? true),
      hasAuthenticated: Boolean(parsed.hasAuthenticated ?? parsed.account ?? parsed.hasCompletedSetup),
      display_prefs: mergedDisplayPrefs,
      visualTheme: mapContrastToVisualTheme(mergedDisplayPrefs.theme_contrast),
      modeAnswers:
        parsed.modeAnswers && typeof parsed.modeAnswers === 'object' ? parsed.modeAnswers : {},
      priorities: validPriorities.length > 0 ? validPriorities : [...DEFAULT_PRIORITIES],
      recurring_anchors: Array.isArray(parsed.recurring_anchors) ? parsed.recurring_anchors : [],
      medications: Array.isArray(parsed.medications) ? parsed.medications : [],
      homePhotos: Array.isArray(parsed.homePhotos) ? parsed.homePhotos : [],
      dailyTasks: Array.isArray(parsed.dailyTasks) ? parsed.dailyTasks : [],
      groceryItems: Array.isArray(parsed.groceryItems) ? parsed.groceryItems : [],
      trackedHabits: Array.isArray(parsed.trackedHabits) ? parsed.trackedHabits : [],
      lowEnergyDates: Array.isArray(parsed.lowEnergyDates) ? parsed.lowEnergyDates : [],
      achievements48h: getRolling48hAchievements(
        Array.isArray(parsed.achievements48h) ? parsed.achievements48h : []
      ),
      caregiver: mergedCaregiver,
      difficulties: [],
      surveyAnswers: {},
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
    if (fromLocal) {
      if (!fromLocal.rememberMe) {
        return {
          ...fromLocal,
          account: null,
          hasAuthenticated: false,
          rememberMe: false,
        };
      }
      return fromLocal;
    }
    return DEFAULT_PROFILE;
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function useAccessibilityProfile() {
  const [profile, setProfile] = useState<AccessibilityProfile>(() => loadSavedProfile());

  useEffect(() => {
    try {
      window.sessionStorage.setItem(SESSION_PROFILE_STORAGE_KEY, JSON.stringify(profile));
      const persistentCopy: AccessibilityProfile = !profile.rememberMe
        ? {
            ...profile,
            account: null,
            hasAuthenticated: false,
            rememberMe: false,
          }
        : profile;
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(persistentCopy));
      if (profile.account?.identifier && !profile.localOnlyMode) {
        void syncService.pushProfile(profile.account.identifier, profile);
      }
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
  }, [profile]);

  // Apply display_prefs and visual/typographic preferences directly to document root
  useEffect(() => {
    const root = document.documentElement;
    const prefs = profile.display_prefs || DEFAULT_DISPLAY_PREFS;

    root.classList.remove('dark', 'theme-calm', 'theme-cream', 'theme-high-contrast', 'font-bold-clear');
    if (prefs.theme_contrast === 'dark') {
      root.classList.add('dark');
    } else if (prefs.theme_contrast === 'cream') {
      root.classList.add('theme-cream');
    } else if (prefs.theme_contrast === 'high_contrast') {
      root.classList.add('dark', 'theme-high-contrast');
    }

    if (prefs.font_family === 'bold_clear') {
      root.classList.add('font-bold-clear');
    }

    root.classList.toggle('reduce-motion', profile.reduceMotion);
    root.classList.toggle('reading-guide', profile.readingGuide || profile.easyReading);
    root.classList.toggle('cvd-safe', profile.colorBlindSupport);

    const fontStack = DISPLAY_FONT_STACKS[prefs.font_family] || DISPLAY_FONT_STACKS.clean;
    const basePx = DISPLAY_FONT_PX[prefs.font_size] || 16;
    const fontScale = basePx / 16;

    root.style.setProperty('--a11y-font-family', fontStack);
    root.style.setProperty('--a11y-font-scale', String(fontScale));
    root.style.setProperty('--a11y-font-size-px', `${basePx}px`);
    root.style.setProperty('--a11y-font-weight', prefs.font_family === 'bold_clear' ? '600' : '400');

    if (prefs.spacing === 'comfortable') {
      root.style.setProperty('--a11y-line-height', '1.8');
      root.style.setProperty('--a11y-letter-spacing', '0.5px');
      root.style.setProperty('--a11y-word-spacing', '2px');
    } else {
      root.style.setProperty('--a11y-line-height', '1.4');
      root.style.setProperty('--a11y-letter-spacing', '0px');
      root.style.setProperty('--a11y-word-spacing', '0px');
    }
  }, [profile]);

  const updateProfile = useCallback((patch: Partial<AccessibilityProfile>) => {
    setProfile((prev) => {
      const nextDisplay = patch.display_prefs
        ? { ...prev.display_prefs, ...patch.display_prefs }
        : prev.display_prefs;

      const nextVisualTheme = patch.display_prefs
        ? mapContrastToVisualTheme(nextDisplay.theme_contrast)
        : patch.visualTheme ?? prev.visualTheme;

      const nextCaregiver = patch.caregiver
        ? { ...prev.caregiver, ...patch.caregiver }
        : prev.caregiver;

      let nextLowEnergyDates = patch.lowEnergyDates ?? prev.lowEnergyDates;
      if (patch.energy_level === 'low') {
        const today = getTodayIsoDate();
        if (!nextLowEnergyDates.includes(today)) {
          nextLowEnergyDates = [...nextLowEnergyDates.slice(-29), today];
        }
      }

      return {
        ...prev,
        ...patch,
        display_prefs: nextDisplay,
        visualTheme: nextVisualTheme,
        caregiver: {
          ...nextCaregiver,
          lastActivityAt: new Date().toISOString(),
        },
        lowEnergyDates: nextLowEnergyDates,
      };
    });
  }, []);

  const replaceProfile = useCallback((next: AccessibilityProfile) => {
    setProfile({
      ...DEFAULT_PROFILE,
      ...next,
      achievements48h: getRolling48hAchievements(next.achievements48h || []),
      caregiver: {
        ...DEFAULT_CAREGIVER_CONFIG,
        ...(next.caregiver || {}),
        lastActivityAt: new Date().toISOString(),
      },
    });
  }, []);

  const recordAchievement = useCallback((label: string, kind: AchievementRecord['kind']) => {
    const entry: AchievementRecord = {
      id: `ach-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      timestamp: new Date().toISOString(),
      kind,
    };
    setProfile((prev) => ({
      ...prev,
      achievements48h: [...getRolling48hAchievements(prev.achievements48h), entry].slice(-80),
      caregiver: {
        ...prev.caregiver,
        lastActivityAt: new Date().toISOString(),
      },
    }));
  }, []);

  const signOutAccount = useCallback(() => {
    setProfile((prev) => ({
      ...prev,
      account: null,
      hasAuthenticated: false,
      rememberMe: false,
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

  return {
    profile,
    updateProfile,
    replaceProfile,
    recordAchievement,
    signOutAccount,
    resetProfile,
    clearSessionData,
  };
}
