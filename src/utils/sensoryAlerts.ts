import type { AccessibilityProfile } from '../types/accessibility';

let sharedAudioCtx: AudioContext | null = null;
let alarmIntervalId: number | null = null;
let alarmStopTimeoutId: number | null = null;
let alarmOnEndedCallback: (() => void) | null = null;

function getSharedAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Unlocks/resumes the shared Web Audio context during a user gesture (e.g. clicking Start)
 * so the alarm clock sound plays reliably when a countdown finishes later.
 */
export function unlockAudioAlerts(): void {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    // Brief silent oscillator tick to unlock iOS/Safari audio pipeline
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.00001, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.01);
  } catch {
    // ignore audio unlock errors
  }
}

/**
 * Plays a gentle, calming two-tone sine chime using the Web Audio API.
 * Designed to avoid startling sensory-sensitive users.
 */
export function playGentleChime(): boolean {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return false;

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

    return true;
  } catch {
    return false;
  }
}

/**
 * Stops any currently ringing timer alarm clock sound.
 */
export function stopAlarmClockSound(): void {
  if (alarmIntervalId !== null) {
    window.clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
  if (alarmStopTimeoutId !== null) {
    window.clearTimeout(alarmStopTimeoutId);
    alarmStopTimeoutId = null;
  }
  if (alarmOnEndedCallback) {
    const cb = alarmOnEndedCallback;
    alarmOnEndedCallback = null;
    cb();
  }
}

function playSingleAlarmBurst(ctx: AudioContext): void {
  const now = ctx.currentTime;
  // Classic digital alarm-clock 4-beep burst (beep-beep-beep-beep)
  const beepOffsets = [0, 0.14, 0.28, 0.42];
  for (const offset of beepOffsets) {
    const start = now + offset;
    const duration = 0.095;

    // Primary crisp alarm tone (880 Hz) + bright harmonic (1760 Hz)
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(880, start);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1760, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.26, start + 0.012);
    gain.gain.setValueAtTime(0.24, start + duration - 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(start);
    osc2.start(start);
    osc1.stop(start + duration + 0.015);
    osc2.stop(start + duration + 0.015);
  }
}

/**
 * Plays a recognizable digital alarm-clock ring ("beep-beep-beep-beep") repeating
 * for ~6 seconds unless silenced earlier via stopAlarmClockSound().
 */
export function playAlarmClockSound(onEnded?: () => void): boolean {
  stopAlarmClockSound();

  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return false;

    alarmOnEndedCallback = onEnded ?? null;

    let cyclesPlayed = 0;
    const maxCycles = 6;

    playSingleAlarmBurst(ctx);
    cyclesPlayed += 1;

    alarmIntervalId = window.setInterval(() => {
      if (cyclesPlayed >= maxCycles) {
        stopAlarmClockSound();
        return;
      }
      const activeCtx = getSharedAudioContext();
      if (!activeCtx) {
        stopAlarmClockSound();
        return;
      }
      playSingleAlarmBurst(activeCtx);
      cyclesPlayed += 1;
    }, 1050);

    alarmStopTimeoutId = window.setTimeout(() => {
      stopAlarmClockSound();
    }, maxCycles * 1050 + 300);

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
      return navigator.vibrate([220, 100, 220, 100, 220]);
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
