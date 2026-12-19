import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, RotateCcw } from 'lucide-react';
import {
  DEFAULT_BUDDY_CUSTOMIZATION,
  type BuddyAccessoryCategory,
  type BuddyColorPart,
  type BuddyCustomization,
  type BuddyPresetColor,
} from '../types/accessibility';
import {
  ACCESSORY_BY_ID,
  BUDDY_ACCESSORY_CATEGORIES,
  BUDDY_PRESET_COLORS,
  countEquippedAccessories,
  getAccessoriesForCategory,
  getEquippedAccessoryId,
  getPartCurrentHex,
  hexToHsv,
  hsvToHex,
  hsvToRgb,
  normalizeHex,
} from '../utils/buddyWardrobe';
import { CustomizableBuddyAvatar } from './CustomizableBuddyAvatar';

interface CustomizeBuddySectionProps {
  initialValue: BuddyCustomization;
  reduceMotion?: boolean;
  onSave: (next: BuddyCustomization) => void;
  onBack: () => void;
}

type StudioScreen = 'main' | 'colours';

const WHEEL_SIZE = 224;

function updateRecentColors(list: string[], hex: string): string[] {
  const norm = normalizeHex(hex);
  if (!norm) return list;
  const deduped = [norm, ...list.filter((c) => c.toUpperCase() !== norm)];
  return deduped.slice(0, 6);
}

/**
 * Interactive HTML5 Canvas HSV Color Wheel matching the "Your colours." studio screen.
 */
function ColorWheelPicker({
  hue,
  saturation,
  brightness,
  activeHex,
  onChangeHueSat,
}: {
  hue: number;
  saturation: number;
  brightness: number;
  activeHex: string;
  onChangeHueSat: (h: number, s: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  // Paint circular Hue/Saturation wheel reflecting current brightness
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = WHEEL_SIZE;
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    const pxSize = canvas.width;
    const imgData = ctx.createImageData(pxSize, pxSize);
    const data = imgData.data;
    const cx = pxSize / 2;
    const cy = pxSize / 2;
    const maxR = pxSize / 2 - 2 * dpr;
    const v = Math.max(0.18, brightness);

    for (let y = 0; y < pxSize; y++) {
      for (let x = 0; x < pxSize; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const idx = (y * pxSize + x) * 4;

        if (dist > maxR + dpr) {
          data[idx + 3] = 0;
          continue;
        }

        const sat = Math.min(1, dist / maxR);
        let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (angle < 0) angle += 360;

        // Soft pastel-friendly gamut with full hue ring
        const rgb = hsvToRgb(angle, sat, v);
        data[idx] = rgb.r;
        data[idx + 1] = rgb.g;
        data[idx + 2] = rgb.b;

        // Smooth anti-aliased outer edge
        const edgeAlpha = dist > maxR - dpr ? Math.max(0, Math.min(1, (maxR + dpr - dist) / (2 * dpr))) : 1;
        data[idx + 3] = Math.round(edgeAlpha * 255);
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }, [brightness]);

  const pickAtClientPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width / 2 - 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.min(maxR, Math.sqrt(dx * dx + dy * dy));
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (angle < 0) angle += 360;
    const sat = Math.max(0, Math.min(1, dist / maxR));
    onChangeHueSat(angle, sat);
  };

  // Compute handle coordinates inside the wheel
  const rad = (hue * Math.PI) / 180;
  const maxHandleR = WHEEL_SIZE / 2 - 12;
  const handleX = WHEEL_SIZE / 2 + Math.cos(rad) * saturation * maxHandleR;
  const handleY = WHEEL_SIZE / 2 + Math.sin(rad) * saturation * maxHandleR;

  return (
    <div
      className="relative mx-auto touch-none select-none"
      style={{ width: WHEEL_SIZE, height: WHEEL_SIZE }}
    >
      <canvas
        ref={canvasRef}
        role="slider"
        tabIndex={0}
        aria-label="Τροχός επιλογής χρώματος"
        aria-valuetext={activeHex}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          pickAtClientPoint(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          pickAtClientPoint(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          draggingRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            onChangeHueSat((hue + 10) % 360, Math.max(0.2, saturation));
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onChangeHueSat((hue + 350) % 360, Math.max(0.2, saturation));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            onChangeHueSat(hue, Math.min(1, saturation + 0.08));
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            onChangeHueSat(hue, Math.max(0, saturation - 0.08));
          }
        }}
        className="w-full h-full rounded-full cursor-crosshair shadow-inner"
        style={{
          boxShadow: 'inset 0 0 0 1px var(--border-hairline)',
        }}
      />

      {/* Active colour handle */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full border-[3px] border-white shadow-md"
        style={{
          left: handleX,
          top: handleY,
          backgroundColor: activeHex,
        }}
      />
    </div>
  );
}

export function CustomizeBuddySection({
  initialValue,
  reduceMotion = false,
  onSave,
  onBack,
}: CustomizeBuddySectionProps) {
  const [screen, setScreen] = useState<StudioScreen>('main');
  const [draft, setDraft] = useState<BuddyCustomization>(() => ({
    ...DEFAULT_BUDDY_CUSTOMIZATION,
    ...initialValue,
    customColors: {
      ...DEFAULT_BUDDY_CUSTOMIZATION.customColors,
      ...(initialValue.customColors || {}),
    },
    recentColors:
      initialValue.recentColors && initialValue.recentColors.length > 0
        ? initialValue.recentColors
        : DEFAULT_BUDDY_CUSTOMIZATION.recentColors,
  }));

  const [activeCategory, setActiveCategory] = useState<BuddyAccessoryCategory>('headwear');

  // Colour studio state ("Your colours.")
  const [colourDraft, setColourDraft] = useState<BuddyCustomization>(draft);
  const [activePart, setActivePart] = useState<BuddyColorPart>('buddy');
  const [hsv, setHsv] = useState<{ h: number; s: number; v: number }>(() =>
    hexToHsv(getPartCurrentHex(draft, 'buddy'))
  );
  const [hexInput, setHexInput] = useState<string>(() => getPartCurrentHex(draft, 'buddy'));

  // Available parts in "Your colours." (Buddy + every currently equipped accessory)
  const customizableParts = useMemo(() => {
    const parts: Array<{ id: BuddyColorPart; label: string; color: string }> = [
      {
        id: 'buddy',
        label: 'Buddy',
        color: getPartCurrentHex(colourDraft, 'buddy'),
      },
    ];
    if (colourDraft.headwear && ACCESSORY_BY_ID[colourDraft.headwear]) {
      parts.push({
        id: 'headwear',
        label: ACCESSORY_BY_ID[colourDraft.headwear].shortLabel,
        color: getPartCurrentHex(colourDraft, 'headwear'),
      });
    }
    if (colourDraft.eyewear && ACCESSORY_BY_ID[colourDraft.eyewear]) {
      parts.push({
        id: 'eyewear',
        label: ACCESSORY_BY_ID[colourDraft.eyewear].shortLabel,
        color: getPartCurrentHex(colourDraft, 'eyewear'),
      });
    }
    if (colourDraft.mask && ACCESSORY_BY_ID[colourDraft.mask]) {
      parts.push({
        id: 'masks',
        label: ACCESSORY_BY_ID[colourDraft.mask].shortLabel,
        color: getPartCurrentHex(colourDraft, 'masks'),
      });
    }
    if (colourDraft.extra && ACCESSORY_BY_ID[colourDraft.extra]) {
      parts.push({
        id: 'extras',
        label: ACCESSORY_BY_ID[colourDraft.extra].shortLabel,
        color: getPartCurrentHex(colourDraft, 'extras'),
      });
    }
    return parts;
  }, [colourDraft]);

  const openColoursStudio = () => {
    const snapshot: BuddyCustomization = {
      ...draft,
      customColors: { ...draft.customColors },
      recentColors: [...draft.recentColors],
    };
    setColourDraft(snapshot);
    setActivePart('buddy');
    const initialHex = getPartCurrentHex(snapshot, 'buddy');
    setHsv(hexToHsv(initialHex));
    setHexInput(initialHex);
    setScreen('colours');
  };

  const selectPartInStudio = (part: BuddyColorPart) => {
    setActivePart(part);
    const partHex = getPartCurrentHex(colourDraft, part);
    setHsv(hexToHsv(partHex));
    setHexInput(partHex);
  };

  const applyHexToActivePart = (rawHex: string, recordRecent = false) => {
    const norm = normalizeHex(rawHex);
    if (!norm) return;
    setColourDraft((prev) => {
      const nextCustomColors = { ...prev.customColors };
      if (activePart === 'buddy') {
        nextCustomColors.buddy = norm;
      } else {
        nextCustomColors[activePart] = norm;
      }
      return {
        ...prev,
        colorPreset: activePart === 'buddy' ? 'custom' : prev.colorPreset,
        customColors: nextCustomColors,
        recentColors: recordRecent ? updateRecentColors(prev.recentColors, norm) : prev.recentColors,
      };
    });
  };

  const handleWheelChange = (nextH: number, nextS: number) => {
    const nextV = Math.max(0.15, hsv.v);
    const nextHex = hsvToHex(nextH, nextS, nextV);
    setHsv({ h: nextH, s: nextS, v: nextV });
    setHexInput(nextHex);
    applyHexToActivePart(nextHex, false);
  };

  const handleBrightnessChange = (percent: number) => {
    const nextV = Math.max(0.05, Math.min(1, percent / 100));
    const nextHex = hsvToHex(hsv.h, hsv.s, nextV);
    setHsv((prev) => ({ ...prev, v: nextV }));
    setHexInput(nextHex);
    applyHexToActivePart(nextHex, false);
  };

  const handleHexInputChange = (value: string) => {
    const upper = value.toUpperCase();
    setHexInput(upper.startsWith('#') ? upper : `#${upper}`);
    const norm = normalizeHex(upper);
    if (norm) {
      setHsv(hexToHsv(norm));
      applyHexToActivePart(norm, false);
    }
  };

  const handlePickRecentSwatch = (hex: string) => {
    const norm = normalizeHex(hex);
    if (!norm) return;
    setHsv(hexToHsv(norm));
    setHexInput(norm);
    applyHexToActivePart(norm, false);
  };

  const handleResetActiveColour = () => {
    if (activePart === 'buddy') {
      const def = '#C5B8DF';
      setHsv(hexToHsv(def));
      setHexInput(def);
      setColourDraft((prev) => ({
        ...prev,
        colorPreset: 'lilac',
        customColors: { ...prev.customColors, buddy: def },
      }));
      return;
    }
    const accId = getEquippedAccessoryId(colourDraft, activePart);
    const def = (accId && ACCESSORY_BY_ID[accId]?.defaultColor) || '#A58ABF';
    setHsv(hexToHsv(def));
    setHexInput(def);
    setColourDraft((prev) => {
      const nextCustomColors = { ...prev.customColors };
      delete nextCustomColors[activePart];
      return { ...prev, customColors: nextCustomColors };
    });
  };

  const handleApplyColours = () => {
    const activeHex = getPartCurrentHex(colourDraft, activePart);
    const nextRecent = updateRecentColors(colourDraft.recentColors, activeHex);
    const hasAnyCustom =
      colourDraft.colorPreset === 'custom' ||
      Boolean(
        colourDraft.customColors.headwear ||
          colourDraft.customColors.eyewear ||
          colourDraft.customColors.masks ||
          colourDraft.customColors.extras
      );
    setDraft({
      ...colourDraft,
      colorPreset: colourDraft.colorPreset === 'custom' || hasAnyCustom ? colourDraft.colorPreset : draft.colorPreset,
      recentColors: nextRecent,
    });
    setScreen('main');
  };

  // Main screen actions
  const handleSelectPresetColor = (preset: Exclude<BuddyPresetColor, 'custom'>) => {
    const presetObj = BUDDY_PRESET_COLORS.find((p) => p.id === preset);
    setDraft((prev) => ({
      ...prev,
      colorPreset: preset,
      customColors: {
        ...prev.customColors,
        buddy: presetObj?.swatch || prev.customColors.buddy,
      },
    }));
  };

  const handleSelectAccessory = (category: BuddyAccessoryCategory, accessoryId: string | null) => {
    setDraft((prev) => {
      const nextCustomColors = { ...prev.customColors };
      // Clear previous custom tint on that slot when switching to a different accessory
      delete nextCustomColors[category];

      if (category === 'headwear') {
        return { ...prev, headwear: accessoryId, customColors: nextCustomColors };
      }
      if (category === 'eyewear') {
        return { ...prev, eyewear: accessoryId, customColors: nextCustomColors };
      }
      if (category === 'masks') {
        return { ...prev, mask: accessoryId, customColors: nextCustomColors };
      }
      return { ...prev, extra: accessoryId, customColors: nextCustomColors };
    });
  };

  const handleResetAll = () => {
    setDraft({
      ...DEFAULT_BUDDY_CUSTOMIZATION,
      recentColors: draft.recentColors,
    });
  };

  const equippedCount = countEquippedAccessories(draft);
  const categoryItems = getAccessoriesForCategory(activeCategory);
  const activeEquippedInCategory = getEquippedAccessoryId(draft, activeCategory);
  const brightnessPercent = Math.round(hsv.v * 100);
  const fullBrightHex = hsvToHex(hsv.h, hsv.s, 1);
  const activeStudioHex = getPartCurrentHex(colourDraft, activePart);
  const hasCustomPartTint = Boolean(
    draft.colorPreset === 'custom' ||
      draft.customColors.headwear ||
      draft.customColors.eyewear ||
      draft.customColors.masks ||
      draft.customColors.extras
  );

  // =========================================================================
  // SCREEN 2: "Your colours." (Custom Colour Wheel + Brightness + HEX + Recent)
  // =========================================================================
  if (screen === 'colours') {
    return (
      <div className="max-w-xl mx-auto px-5 pt-2 pb-10 space-y-5">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setScreen('main')}
            aria-label="Επιστροφή στην προσαρμογή Buddy"
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--brand-ink)',
            }}
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <span
            className="text-base font-extrabold font-display"
            style={{ color: 'var(--brand-ink)' }}
          >
            My buddy
          </span>

          <button
            type="button"
            onClick={handleResetActiveColour}
            className="min-h-[44px] px-3 rounded-full text-sm font-bold cursor-pointer inline-flex items-center gap-1"
            style={{ color: 'var(--text-secondary)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        {/* Title & Subtitle */}
        <div className="space-y-1">
          <h1
            className="text-3xl font-extrabold tracking-tight font-display"
            style={{ color: 'var(--brand-ink)' }}
          >
            Your colours.
          </h1>
          <p className="text-sm sm:text-base" style={{ color: 'var(--text-secondary)' }}>
            Choose a part. Find your perfect shade.
          </p>
        </div>

        {/* Live "Your look" Preview Stage */}
        <div
          className="relative rounded-[28px] p-5 flex items-center justify-center overflow-hidden border"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <span
            className="absolute top-4 left-5 text-xs font-bold"
            style={{ color: 'var(--text-secondary)' }}
          >
            Your look
          </span>

          {/* Soft circular stage halo */}
          <div
            aria-hidden="true"
            className="absolute w-48 h-48 rounded-full opacity-55 pointer-events-none"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          />

          <CustomizableBuddyAvatar
            customization={colourDraft}
            size={180}
            animate={!reduceMotion}
            className="relative z-10"
            alt="Προεπισκόπηση χρωμάτων του Buddy σου"
          />
        </div>

        {/* Part Selector Pills (Buddy + currently equipped accessories) */}
        <div
          role="tablist"
          aria-label="Επιλογή μέρους για χρωματισμό"
          className="flex flex-wrap items-center justify-center gap-2.5"
        >
          {customizableParts.map((part) => {
            const isSelected = activePart === part.id;
            return (
              <button
                key={part.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => selectPartInStudio(part.id)}
                className="min-h-[44px] px-4 py-2 rounded-full inline-flex items-center gap-2 text-sm font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  border: isSelected
                    ? '2px solid var(--brand-ink)'
                    : '1.5px solid var(--border-hairline)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="w-5 h-5 rounded-full border shrink-0"
                  style={{
                    backgroundColor: part.color,
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                <span>{part.label}</span>
              </button>
            );
          })}
        </div>

        {/* Interactive Circular Colour Wheel */}
        <div className="py-1">
          <ColorWheelPicker
            hue={hsv.h}
            saturation={hsv.s}
            brightness={hsv.v}
            activeHex={activeStudioHex}
            onChangeHueSat={handleWheelChange}
          />
        </div>

        {/* Brightness Slider */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm font-semibold">
            <label htmlFor="buddy-brightness-slider" style={{ color: 'var(--text-secondary)' }}>
              Brightness
            </label>
            <span
              className="font-mono tabular-nums font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              {brightnessPercent}%
            </span>
          </div>

          <div className="relative h-11 flex items-center">
            <div
              aria-hidden="true"
              className="w-full h-3.5 rounded-full border"
              style={{
                background: `linear-gradient(90deg, #09090B 0%, ${fullBrightHex} 100%)`,
                borderColor: 'var(--border-hairline)',
              }}
            />
            <input
              id="buddy-brightness-slider"
              type="range"
              min={15}
              max={100}
              value={brightnessPercent}
              onChange={(e) => handleBrightnessChange(Number(e.target.value))}
              aria-label="Φωτεινότητα χρώματος"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 rounded-full border-[3px] border-white shadow-md"
              style={{
                left: `${((brightnessPercent - 15) / 85) * 100}%`,
                backgroundColor: activeStudioHex,
              }}
            />
          </div>
        </div>

        {/* Editable HEX Input Card */}
        <div
          className="rounded-[20px] px-4 py-2.5 border flex items-center gap-3 min-h-[56px]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <span
            aria-hidden="true"
            className="w-8 h-8 rounded-full shrink-0 border"
            style={{
              backgroundColor: activeStudioHex,
              borderColor: 'var(--border-hairline)',
            }}
          />
          <label
            htmlFor="buddy-hex-input"
            className="text-xs font-extrabold uppercase tracking-wide shrink-0"
            style={{ color: 'var(--text-secondary)' }}
          >
            HEX
          </label>
          <input
            id="buddy-hex-input"
            type="text"
            value={hexInput}
            maxLength={7}
            onChange={(e) => handleHexInputChange(e.target.value)}
            onBlur={() => {
              const norm = normalizeHex(hexInput);
              setHexInput(norm || activeStudioHex);
            }}
            spellCheck={false}
            aria-label="Κωδικός χρώματος HEX"
            className="w-full bg-transparent font-mono tabular-nums text-base font-bold outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
        </div>

        {/* Recent Swatches Row */}
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold shrink-0" style={{ color: 'var(--text-secondary)' }}>
            Recent
          </span>
          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            {colourDraft.recentColors.map((swatchHex) => {
              const isMatch = swatchHex.toUpperCase() === activeStudioHex.toUpperCase();
              return (
                <button
                  key={swatchHex}
                  type="button"
                  onClick={() => handlePickRecentSwatch(swatchHex)}
                  aria-label={`Επιλογή πρόσφατου χρώματος ${swatchHex}`}
                  className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                >
                  <span
                    className="w-8 h-8 rounded-full block"
                    style={{
                      backgroundColor: swatchHex,
                      boxShadow: isMatch
                        ? '0 0 0 2px var(--bg-surface), 0 0 0 4px var(--brand-ink)'
                        : '0 0 0 1.5px var(--border-hairline)',
                    }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Apply Colours Primary CTA */}
        <button
          type="button"
          onClick={handleApplyColours}
          className="w-full min-h-[54px] py-3.5 px-6 rounded-full text-base font-extrabold font-display cursor-pointer shadow-sm transition-transform active:scale-[0.98]"
          style={{
            backgroundColor: 'var(--accent-primary)',
            color: 'var(--accent-text)',
          }}
        >
          Apply colours
        </button>
      </div>
    );
  }

  // =========================================================================
  // SCREEN 1: "Make it yours." (Main Buddy Customizer)
  // =========================================================================
  return (
    <div className="max-w-xl mx-auto px-5 pt-2 pb-10 space-y-5">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Επιστροφή στον Buddy"
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
          style={{
            backgroundColor: 'var(--accent-soft)',
            color: 'var(--brand-ink)',
          }}
        >
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
        </button>

        <span
          className="text-base font-extrabold font-display"
          style={{ color: 'var(--brand-ink)' }}
        >
          My buddy
        </span>

        <button
          type="button"
          onClick={handleResetAll}
          className="min-h-[44px] px-3 rounded-full text-sm font-bold cursor-pointer inline-flex items-center gap-1"
          style={{ color: 'var(--text-secondary)' }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {/* Title & Subtitle */}
      <div className="space-y-1">
        <h1
          className="text-3xl font-extrabold tracking-tight font-display"
          style={{ color: 'var(--brand-ink)' }}
        >
          Make it yours.
        </h1>
        <p className="text-sm sm:text-base" style={{ color: 'var(--text-secondary)' }}>
          Pick a colour. Add a little personality.
        </p>
      </div>

      {/* Live Preview Stage Card */}
      <div
        className="relative rounded-[28px] px-5 pt-5 pb-7 flex items-center justify-center overflow-hidden border"
        style={{
          backgroundColor: 'var(--accent-soft)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {/* Soft circular stage halo */}
        <div
          aria-hidden="true"
          className="absolute w-52 h-52 rounded-full opacity-55 pointer-events-none"
          style={{ backgroundColor: 'var(--bg-surface)' }}
        />

        <CustomizableBuddyAvatar
          customization={draft}
          size={196}
          animate={!reduceMotion}
          className="relative z-10"
          alt="Ζωντανή προεπισκόπηση του Buddy σου"
        />

        {/* Quiet bottom-right accessory count indicator */}
        <span
          className="absolute bottom-3.5 right-4 z-20 px-3.5 py-1 rounded-full text-xs font-bold tabular-nums shadow-xs"
          style={{
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-secondary)',
          }}
        >
          {equippedCount === 0
            ? 'No accessories'
            : equippedCount === 1
            ? '1 accessory'
            : `${equippedCount} accessories`}
        </span>
      </div>

      {/* 4 Colour Selector Buttons: Lilac | Sky | Sage | Custom */}
      <div
        role="group"
        aria-label="Επιλογή χρώματος Buddy"
        className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
      >
        {BUDDY_PRESET_COLORS.map((preset) => {
          const isActive = draft.colorPreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelectPresetColor(preset.id)}
              aria-pressed={isActive}
              className="min-h-[44px] px-3 py-2 rounded-full flex items-center justify-center gap-2 text-sm font-bold cursor-pointer transition-colors whitespace-nowrap"
              style={{
                backgroundColor: isActive ? 'var(--accent-soft)' : 'var(--bg-surface)',
                color: 'var(--text-primary)',
                border: isActive
                  ? '2px solid var(--brand-ink)'
                  : '1.5px solid var(--border-hairline)',
              }}
            >
              <span
                aria-hidden="true"
                className="w-5 h-5 rounded-full shrink-0 border"
                style={{
                  backgroundColor: preset.swatch,
                  borderColor: 'rgba(0,0,0,0.08)',
                }}
              />
              <span>{preset.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={openColoursStudio}
          aria-label="Άνοιγμα παλέτας προσαρμοσμένων χρωμάτων"
          className="min-h-[44px] px-3 py-2 rounded-full flex items-center justify-center gap-2 text-sm font-bold cursor-pointer transition-colors whitespace-nowrap"
          style={{
            backgroundColor: hasCustomPartTint ? 'var(--accent-soft)' : 'var(--bg-surface)',
            color: 'var(--text-primary)',
            border: hasCustomPartTint
              ? '2px solid var(--brand-ink)'
              : '1.5px solid var(--border-hairline)',
          }}
        >
          <span
            aria-hidden="true"
            className="w-5 h-5 rounded-full shrink-0 border"
            style={{
              background:
                draft.colorPreset === 'custom'
                  ? draft.customColors.buddy
                  : 'conic-gradient(#E8B4A0, #E7CF86, #A9CFAF, #A8C7DF, #C5B8DF, #E8B8C8, #E8B4A0)',
              borderColor: 'rgba(0,0,0,0.1)',
            }}
          />
          <span>Custom</span>
        </button>
      </div>

      {/* 4 Category Tabs: Headwear | Eyewear | Masks | Extras */}
      <div
        role="tablist"
        aria-label="Κατηγορίες αξεσουάρ"
        className="grid grid-cols-4 gap-1 p-1 rounded-full"
        style={{ backgroundColor: 'var(--accent-soft)' }}
      >
        {BUDDY_ACCESSORY_CATEGORIES.map((cat) => {
          const isSelected = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveCategory(cat.id)}
              className="min-h-[44px] px-2 py-2 rounded-full text-xs sm:text-sm font-bold cursor-pointer transition-colors whitespace-nowrap truncate"
              style={{
                backgroundColor: isSelected ? 'var(--accent-primary)' : 'transparent',
                color: isSelected ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* 3-Column Accessory Grid ("None" first + category items) */}
      <div
        role="tabpanel"
        aria-label={`Επιλογές κατηγορίας ${activeCategory}`}
        className="grid grid-cols-3 gap-3"
      >
        {/* "None" Card */}
        <button
          type="button"
          onClick={() => handleSelectAccessory(activeCategory, null)}
          aria-pressed={activeEquippedInCategory === null}
          className="relative rounded-[22px] p-3 min-h-[126px] flex flex-col items-center justify-between gap-1.5 cursor-pointer transition-transform active:scale-[0.98]"
          style={{
            backgroundColor:
              activeEquippedInCategory === null ? 'var(--accent-soft)' : 'var(--bg-surface)',
            border:
              activeEquippedInCategory === null
                ? '2px solid var(--brand-ink)'
                : '1.5px solid var(--border-hairline)',
          }}
        >
          {activeEquippedInCategory === null && (
            <span
              aria-hidden="true"
              className="absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-text)',
              }}
            >
              <Check className="w-3.5 h-3.5" strokeWidth={3} />
            </span>
          )}
          <div className="flex-1 flex items-center justify-center">
            <CustomizableBuddyAvatar
              customization={draft}
              size={66}
              ignoreAccessories
              alt="Χωρίς αξεσουάρ"
            />
          </div>
          <span
            className="text-xs sm:text-sm font-bold leading-tight text-center"
            style={{ color: 'var(--text-primary)' }}
          >
            None
          </span>
        </button>

        {/* Category Accessories */}
        {categoryItems.map((item) => {
          const isSelected = activeEquippedInCategory === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectAccessory(activeCategory, item.id)}
              aria-pressed={isSelected}
              aria-label={`${item.shortLabel} (${item.greekLabel})`}
              className="relative rounded-[22px] p-3 min-h-[126px] flex flex-col items-center justify-between gap-1.5 cursor-pointer transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-surface)',
                border: isSelected
                  ? '2px solid var(--brand-ink)'
                  : '1.5px solid var(--border-hairline)',
              }}
            >
              {isSelected && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-text)',
                  }}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={3} />
                </span>
              )}
              <div className="flex-1 flex items-center justify-center w-full">
                <img
                  src={item.thumbSrc}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 object-contain pointer-events-none select-none"
                />
              </div>
              <span
                className="text-xs sm:text-sm font-bold leading-tight text-center"
                style={{ color: 'var(--text-primary)' }}
              >
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Extras Contextual Pairing Card (matches Extras mockup) */}
      {activeCategory === 'extras' && (
        <div
          className="rounded-[24px] p-5 space-y-1.5 border"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <h2
            className="text-base font-extrabold font-display"
            style={{ color: 'var(--brand-ink)' }}
          >
            Little details, big personality.
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Pair a bow or daisy with your favourite hat.
          </p>
        </div>
      )}

      {/* Save My Buddy Primary CTA */}
      <button
        type="button"
        onClick={() => onSave(draft)}
        className="w-full min-h-[54px] py-3.5 px-6 rounded-full text-base font-extrabold font-display cursor-pointer shadow-sm transition-transform active:scale-[0.98]"
        style={{
          backgroundColor: 'var(--accent-primary)',
          color: 'var(--accent-text)',
        }}
      >
        Save my buddy
      </button>
    </div>
  );
}
