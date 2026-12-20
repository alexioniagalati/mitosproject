import { useState, useEffect, useRef } from 'react';
import { AudioLines, Volume2, VolumeX, X } from 'lucide-react';
import {
  AMBIENT_NOISE_OPTIONS,
  getAmbientNoiseState,
  setAmbientNoiseVolume,
  startAmbientNoise,
  stopAmbientNoise,
  subscribeAmbientNoise,
  type AmbientNoiseType,
} from '../utils/ambientNoise';

export function AmbientNoiseControl() {
  const initial = getAmbientNoiseState();
  const [open, setOpen] = useState(false);
  const [activeNoise, setActiveNoise] = useState<AmbientNoiseType | null>(initial.type);
  const [volume, setVolume] = useState<number>(initial.volume);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Stay synced if another module starts/stops or adjusts ambient sound
  useEffect(() => {
    return subscribeAmbientNoise((state) => {
      setActiveNoise(state.type);
      setVolume(state.volume);
    });
  }, []);

  // Close popover on outside click or Escape (keeps audio playing smoothly)
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelectNoise = (type: AmbientNoiseType) => {
    if (activeNoise === type) {
      stopAmbientNoise();
      return;
    }
    startAmbientNoise(type, volume);
  };

  const handleStop = () => {
    stopAmbientNoise();
  };

  const handleVolumeChange = (nextVal: number) => {
    setVolume(nextVal);
    setAmbientNoiseVolume(nextVal);
  };

  const activeMeta = AMBIENT_NOISE_OPTIONS.find((opt) => opt.id === activeNoise) || null;
  const isPlaying = activeMeta !== null;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          activeMeta
            ? `Ήχος ${activeMeta.fullLabel} ενεργός`
            : 'Ήχοι εστίασης και χαλάρωσης: White, Pink, Brown ή Green'
        }
        className="h-11 px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-extrabold font-display cursor-pointer transition-transform active:scale-95 whitespace-nowrap"
        style={{
          backgroundColor: isPlaying ? activeMeta.tileBgVar : 'var(--icon-circle-bg)',
          color: isPlaying ? activeMeta.tileSubVar : 'var(--icon-circle-fg)',
          border: isPlaying ? `2px solid ${activeMeta.tileSubVar}` : '2px solid transparent',
        }}
      >
        <AudioLines className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{activeMeta ? activeMeta.label : 'Ήχοι'}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Ήχοι εστίασης και χαλάρωσης"
          className="absolute right-0 mt-2 w-72 sm:w-80 z-50 p-4 rounded-[24px] border space-y-3.5 shadow-lg text-left"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AudioLines
                className="w-4 h-4 shrink-0"
                style={{ color: 'var(--accent-primary)' }}
                aria-hidden="true"
              />
              <span
                className="text-sm font-extrabold font-display"
                style={{ color: 'var(--brand-ink)' }}
              >
                Ήχοι υποβάθρου
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Κλείσιμο παραθύρου ήχων"
              className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer shrink-0"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {AMBIENT_NOISE_OPTIONS.map((opt) => {
              const selected = activeNoise === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectNoise(opt.id)}
                  aria-pressed={selected}
                  className="min-h-[68px] p-3 rounded-[18px] border-2 text-left space-y-0.5 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: selected ? opt.tileBgVar : 'var(--bg-subtle)',
                    borderColor: selected ? opt.tileSubVar : 'transparent',
                    color: selected ? opt.tileSubVar : 'var(--text-primary)',
                  }}
                >
                  <div className="text-sm font-extrabold font-display">{opt.label}</div>
                  <div
                    className="text-xs font-bold leading-snug"
                    style={{
                      color: selected ? opt.tileSubVar : 'var(--text-secondary)',
                    }}
                  >
                    {opt.subtitle}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span
                className="inline-flex items-center gap-1.5"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ένταση</span>
              </span>
              <span className="font-mono-tabular" style={{ color: 'var(--brand-ink)' }}>
                {Math.round(volume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={volume}
              aria-label="Ένταση ήχου"
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              className="w-full accent-[#3d1c6e] cursor-pointer"
            />
          </div>

          {isPlaying && (
            <button
              type="button"
              onClick={handleStop}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-full text-xs font-extrabold font-display inline-flex items-center justify-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--tile-todo-bg)',
                color: 'var(--tile-todo-sub)',
              }}
            >
              <VolumeX className="w-4 h-4" aria-hidden="true" />
              <span>Διακοπή ήχου</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
