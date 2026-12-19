import { useEffect, useState } from 'react';
import {
  DEFAULT_BUDDY_CUSTOMIZATION,
  type BuddyCustomization,
} from '../types/accessibility';
import {
  ACCESSORY_BY_ID,
  BUDDY_PRESET_COLORS,
  renderRecoloredAccessory,
  renderRecoloredBuddy,
} from '../utils/buddyWardrobe';

interface CustomizableBuddyAvatarProps {
  customization?: BuddyCustomization;
  size?: number;
  animate?: boolean;
  /** When true, renders only the coloured Buddy base without accessories (used for "None" card) */
  ignoreAccessories?: boolean;
  className?: string;
  alt?: string;
}

export function CustomizableBuddyAvatar({
  customization = DEFAULT_BUDDY_CUSTOMIZATION,
  size = 140,
  animate = false,
  ignoreAccessories = false,
  className = '',
  alt = 'Ο Buddy σου',
}: CustomizableBuddyAvatarProps) {
  const [baseSrc, setBaseSrc] = useState<string>('/assets/buddy-accessories/bases/lilac.png');
  const [headwearSrc, setHeadwearSrc] = useState<string | null>(null);
  const [maskSrc, setMaskSrc] = useState<string | null>(null);
  const [eyewearSrc, setEyewearSrc] = useState<string | null>(null);
  const [extraSrc, setExtraSrc] = useState<string | null>(null);

  // 1) Resolve Base Buddy PNG (preset or live Canvas-recolored custom shade)
  useEffect(() => {
    let cancelled = false;

    if (customization.colorPreset !== 'custom') {
      const preset = BUDDY_PRESET_COLORS.find((p) => p.id === customization.colorPreset);
      setBaseSrc(preset?.baseSrc || '/assets/buddy-accessories/bases/lilac.png');
      return;
    }

    const targetHex = customization.customColors?.buddy || '#C5B8DF';
    void renderRecoloredBuddy(targetHex)
      .then((url) => {
        if (!cancelled) setBaseSrc(url);
      })
      .catch(() => {
        if (!cancelled) setBaseSrc('/assets/buddy-accessories/bases/lilac.png');
      });

    return () => {
      cancelled = true;
    };
  }, [customization.colorPreset, customization.customColors?.buddy]);

  // 2) Resolve each equipped accessory layer (original or custom-tinted)
  useEffect(() => {
    if (ignoreAccessories) {
      setHeadwearSrc(null);
      setMaskSrc(null);
      setEyewearSrc(null);
      setExtraSrc(null);
      return;
    }

    let cancelled = false;

    const resolveLayer = async (
      accId: string | null,
      customHex: string | undefined,
      setter: (v: string | null) => void
    ) => {
      if (!accId || !ACCESSORY_BY_ID[accId]) {
        setter(null);
        return;
      }
      const orig = ACCESSORY_BY_ID[accId].overlaySrc;
      if (!customHex) {
        setter(orig);
        return;
      }
      try {
        const recolored = await renderRecoloredAccessory(orig, customHex);
        if (!cancelled) setter(recolored);
      } catch {
        if (!cancelled) setter(orig);
      }
    };

    void resolveLayer(customization.headwear, customization.customColors?.headwear, setHeadwearSrc);
    void resolveLayer(customization.mask, customization.customColors?.masks, setMaskSrc);
    void resolveLayer(customization.eyewear, customization.customColors?.eyewear, setEyewearSrc);
    void resolveLayer(customization.extra, customization.customColors?.extras, setExtraSrc);

    return () => {
      cancelled = true;
    };
  }, [
    ignoreAccessories,
    customization.headwear,
    customization.mask,
    customization.eyewear,
    customization.extra,
    customization.customColors?.headwear,
    customization.customColors?.masks,
    customization.customColors?.eyewear,
    customization.customColors?.extras,
  ]);

  return (
    <div
      className={`relative select-none shrink-0 ${animate ? 'mitos-float' : ''} ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={alt}
    >
      <img
        src={baseSrc}
        alt=""
        aria-hidden="true"
        draggable={false}
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-contain pointer-events-none"
      />
      {headwearSrc && (
        <img
          src={headwearSrc}
          alt=""
          aria-hidden="true"
          draggable={false}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
        />
      )}
      {maskSrc && (
        <img
          src={maskSrc}
          alt=""
          aria-hidden="true"
          draggable={false}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
        />
      )}
      {eyewearSrc && (
        <img
          src={eyewearSrc}
          alt=""
          aria-hidden="true"
          draggable={false}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
        />
      )}
      {extraSrc && (
        <img
          src={extraSrc}
          alt=""
          aria-hidden="true"
          draggable={false}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
        />
      )}
    </div>
  );
}
