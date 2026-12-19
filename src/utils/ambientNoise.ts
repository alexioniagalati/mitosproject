export type AmbientNoiseType = 'brown' | 'pink';

const BUFFER_SECONDS = 6;
const CROSSFADE_SECONDS = 0.35;

let audioCtx: AudioContext | null = null;
let activeSource: AudioBufferSourceNode | null = null;
let activeGain: GainNode | null = null;
let activeFilter: BiquadFilterNode | null = null;
let currentType: AmbientNoiseType | null = null;
let currentVolume = 0.45;

const bufferCache: Partial<Record<AmbientNoiseType, AudioBuffer>> = {};

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioCtx || audioCtx.state === 'closed') {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

/**
 * Generates a seamless, click-free stereo AudioBuffer for Brown or Pink noise
 * entirely locally via Web Audio API (zero network calls, zero AI tokens).
 */
function getOrCreateNoiseBuffer(ctx: AudioContext, type: AmbientNoiseType): AudioBuffer {
  const existing = bufferCache[type];
  if (existing && existing.sampleRate === ctx.sampleRate) {
    return existing;
  }

  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * BUFFER_SECONDS);
  const crossfadeSamples = Math.floor(sampleRate * CROSSFADE_SECONDS);
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);

    if (type === 'brown') {
      // Leaky Brownian integrator for rich, warm low-frequency noise
      let lastOut = 0;
      const totalWithTail = length + crossfadeSamples;
      const raw = new Float32Array(totalWithTail);
      for (let i = 0; i < totalWithTail; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        raw[i] = lastOut * 3.2;
      }
      // Crossfade tail into head for a completely seamless loop
      for (let i = 0; i < length; i++) {
        if (i < crossfadeSamples) {
          const t = i / crossfadeSamples;
          data[i] = raw[i] * t + raw[length + i] * (1 - t);
        } else {
          data[i] = raw[i];
        }
      }
    } else {
      // Paul Kellet's 7-pole pink noise filter (-3 dB / octave)
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      const totalWithTail = length + crossfadeSamples;
      const raw = new Float32Array(totalWithTail);

      for (let i = 0; i < totalWithTail; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
        b6 = white * 0.115926;
        raw[i] = pink * 0.11;
      }
      for (let i = 0; i < length; i++) {
        if (i < crossfadeSamples) {
          const t = i / crossfadeSamples;
          data[i] = raw[i] * t + raw[length + i] * (1 - t);
        } else {
          data[i] = raw[i];
        }
      }
    }
  }

  bufferCache[type] = buffer;
  return buffer;
}

function stopActiveNodesImmediate() {
  if (activeSource) {
    try {
      activeSource.stop();
      activeSource.disconnect();
    } catch {
      // already stopped
    }
    activeSource = null;
  }
  if (activeFilter) {
    try {
      activeFilter.disconnect();
    } catch {
      // ignore
    }
    activeFilter = null;
  }
  if (activeGain) {
    try {
      activeGain.disconnect();
    } catch {
      // ignore
    }
    activeGain = null;
  }
}

function volumeToGain(volume: number, type: AmbientNoiseType): number {
  const clamped = Math.min(1, Math.max(0.05, volume));
  // Match perceived loudness between deep brown noise and fuller-spectrum pink noise
  const scale = type === 'brown' ? 0.55 : 0.36;
  return clamped * clamped * scale;
}

export function startAmbientNoise(type: AmbientNoiseType, volume = currentVolume): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;

  currentVolume = Math.min(1, Math.max(0.05, volume));
  stopActiveNodesImmediate();

  try {
    const buffer = getOrCreateNoiseBuffer(ctx, type);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(type === 'brown' ? 520 : 4200, ctx.currentTime);
    filter.Q.setValueAtTime(0.5, ctx.currentTime);

    const gain = ctx.createGain();
    const targetGain = volumeToGain(currentVolume, type);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, targetGain), ctx.currentTime + 0.22);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    activeSource = source;
    activeFilter = filter;
    activeGain = gain;
    currentType = type;
    return true;
  } catch {
    stopActiveNodesImmediate();
    currentType = null;
    return false;
  }
}

export function stopAmbientNoise(): void {
  const ctx = audioCtx;
  const src = activeSource;
  const gain = activeGain;
  const filter = activeFilter;

  activeSource = null;
  activeGain = null;
  activeFilter = null;
  currentType = null;

  if (!src || !gain || !ctx) {
    if (src) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    return;
  }

  try {
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    window.setTimeout(() => {
      try {
        src.stop();
        src.disconnect();
        filter?.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    }, 190);
  } catch {
    try {
      src.stop();
      src.disconnect();
    } catch {
      // ignore
    }
  }
}

export function setAmbientNoiseVolume(volume: number): void {
  currentVolume = Math.min(1, Math.max(0.05, volume));
  if (activeGain && audioCtx && currentType) {
    const target = volumeToGain(currentVolume, currentType);
    activeGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.04);
  }
}

export function getAmbientNoiseState(): { type: AmbientNoiseType | null; volume: number } {
  return { type: currentType, volume: currentVolume };
}
