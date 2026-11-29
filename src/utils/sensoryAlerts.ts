import type { AccessibilityProfile } from '../types/accessibility';

/**
 * Plays a gentle, calming two-tone sine chime using the Web Audio API.
 * Designed to avoid startling sensory-sensitive users.
 */
export function playGentleChime(): boolean {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number, peakGain: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    // Soft C5 -> G5 interval
    playTone(523.25, 0, 0.55, 0.14);
    playTone(783.99, 0.22, 0.75, 0.12);

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);

    return true;
  } catch {
    return false;
  }
}

/**
 * Triggers a gentle double haptic pulse on devices that support the Vibration API.
 */
export function triggerVibration(): boolean {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      return navigator.vibrate([160, 90, 160]);
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Fires all currently enabled sensory alerts (Sound, Screen Flash, Vibration).
 */
export function fireSensoryAlerts(
  profile: Pick<AccessibilityProfile, 'alertSound' | 'alertScreenFlash' | 'alertVibration'>,
  onScreenFlash?: () => void
) {
  if (profile.alertSound) {
    playGentleChime();
  }
  if (profile.alertScreenFlash && onScreenFlash) {
    onScreenFlash();
  }
  if (profile.alertVibration) {
    triggerVibration();
  }
}
