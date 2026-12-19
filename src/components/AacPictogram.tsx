import { useEffect, useState, useSyncExternalStore } from 'react';
import { Sparkles } from 'lucide-react';
import type { AacSymbolSet, VisualTheme } from '../types/accessibility';
import {
  fetchArasaacSymbol,
  getMulberrySymbolUrl,
  resolveGreekAacConcept,
} from '../utils/aacSymbols';
import {
  applyThemeToCustomSvg,
  findCustomAacSymbol,
  getCustomAacSymbolsSnapshot,
  subscribeCustomAacSymbols,
} from '../utils/customAacStore';

interface AacPictogramProps {
  /** Greek text, task title, or direct Greek keyword to visualize */
  text: string;
  /** Active symbol set preference ('arasaac' | 'mulberry' | 'custom' | 'off') */
  symbolSet: AacSymbolSet;
  /** Active visual theme (used to adapt Mulberry & custom SVG colors via CSS) */
  theme: VisualTheme;
  /** Respect Local-Only Mode (no external symbol requests when true; custom local SVGs still work) */
  localOnlyMode?: boolean;
  /** Optional explicit Mulberry fallback slug */
  fallbackSlug?: string;
  /** Optional explicit ARASAAC fallback Greek keyword */
  fallbackQuery?: string;
  /** Visual size preset */
  size?: 'sm' | 'md' | 'lg';
  /** Show the matched Greek keyword label underneath */
  showLabel?: boolean;
  /** Optional custom fallback element when symbolSet === 'off' or offline */
  fallbackIcon?: React.ReactNode;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { box: string; img: string }> = {
  sm: { box: 'w-11 h-11 rounded-[14px] p-1.5', img: 'w-8 h-8' },
  md: { box: 'w-16 h-16 rounded-[18px] p-2', img: 'w-12 h-12' },
  lg: { box: 'w-20 h-20 rounded-[22px] p-2.5', img: 'w-14 h-14' },
};

export function AacPictogram({
  text,
  symbolSet,
  theme,
  localOnlyMode = false,
  fallbackSlug = 'steps',
  fallbackQuery = 'βήμα',
  size = 'md',
  showLabel = false,
  fallbackIcon,
  className = '',
}: AacPictogramProps) {
  const customSymbols = useSyncExternalStore(
    subscribeCustomAacSymbols,
    getCustomAacSymbolsSnapshot,
    getCustomAacSymbolsSnapshot
  );

  const concept = resolveGreekAacConcept(text, fallbackSlug, fallbackQuery);
  const customMatch =
    symbolSet === 'custom' && customSymbols.length > 0
      ? findCustomAacSymbol(text, concept.mulberrySlug) ||
        findCustomAacSymbol(concept.label, concept.mulberrySlug)
      : null;

  const [customBlobUrl, setCustomBlobUrl] = useState<string | null>(null);
  const [arasaacUrl, setArasaacUrl] = useState<string | null>(null);
  const [arasaacLoaded, setArasaacLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [symbolSet, concept.arasaacQuery, concept.mulberrySlug, customMatch?.id, theme]);

  // Create & cleanly revoke sandboxed Blob URL for user-uploaded custom SVG (no raw HTML injection)
  useEffect(() => {
    if (symbolSet !== 'custom' || !customMatch) {
      setCustomBlobUrl(null);
      return;
    }
    const themedSvg = applyThemeToCustomSvg(customMatch.sanitizedSvg, theme);
    const blob = new Blob([themedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setCustomBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [symbolSet, customMatch, theme]);

  useEffect(() => {
    if (symbolSet !== 'arasaac' || localOnlyMode) {
      setArasaacUrl(null);
      setArasaacLoaded(true);
      return;
    }

    let cancelled = false;
    setArasaacLoaded(false);

    fetchArasaacSymbol(concept.arasaacQuery, localOnlyMode).then((res) => {
      if (cancelled) return;
      if (res.imageUrl) {
        setArasaacUrl(res.imageUrl);
        setArasaacLoaded(true);
      } else if (concept.arasaacQuery !== fallbackQuery) {
        fetchArasaacSymbol(fallbackQuery, localOnlyMode).then((fb) => {
          if (cancelled) return;
          setArasaacUrl(fb.imageUrl);
          setArasaacLoaded(true);
        });
      } else {
        setArasaacUrl(null);
        setArasaacLoaded(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [symbolSet, concept.arasaacQuery, fallbackQuery, localOnlyMode]);

  if (symbolSet === 'off') {
    return fallbackIcon ? <>{fallbackIcon}</> : null;
  }

  const dims = SIZE_CLASSES[size];
  const mulberryUrl = !localOnlyMode ? getMulberrySymbolUrl(concept.mulberrySlug, theme) : null;

  // Priority when 'custom': user's local SVG -> Mulberry SVG (if not local-only) -> fallbackIcon
  const activeSrc =
    symbolSet === 'custom'
      ? customBlobUrl || mulberryUrl
      : symbolSet === 'arasaac'
      ? arasaacUrl
      : mulberryUrl;

  const isWaiting = symbolSet === 'arasaac' && !arasaacLoaded && !localOnlyMode;
  const isVectorMode = symbolSet === 'mulberry' || symbolSet === 'custom';
  const displayLabel = customMatch?.keyword || concept.label;

  const frameBg =
    symbolSet === 'arasaac'
      ? theme === 'high-contrast'
        ? '#ffffff'
        : theme === 'calm'
        ? '#f2f5f2'
        : '#ffffff'
      : theme === 'high-contrast'
      ? '#000000'
      : 'var(--bg-surface)';

  const frameBorder =
    theme === 'high-contrast'
      ? '2px solid var(--border-strong)'
      : '1px solid var(--border-hairline)';

  return (
    <div className={`inline-flex flex-col items-center gap-1 shrink-0 ${className}`}>
      <div
        className={`${dims.box} flex items-center justify-center overflow-hidden shadow-xs`}
        style={{
          backgroundColor: frameBg,
          border: frameBorder,
        }}
        title={
          symbolSet === 'custom' && customMatch
            ? `Τοπικό σύμβολο SVG: ${customMatch.keyword}`
            : symbolSet === 'arasaac'
            ? `Σύμβολο ARASAAC: ${concept.label} (CC BY-NC-SA)`
            : `Σύμβολο Mulberry SVG: ${concept.label} (CC BY-SA)`
        }
      >
        {isWaiting ? (
          <div
            aria-hidden="true"
            className={`${dims.img} rounded-lg animate-pulse`}
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          />
        ) : activeSrc && !imgError ? (
          <img
            src={activeSrc}
            alt={`Εικονόγραμμα AAC: ${displayLabel}`}
            loading="lazy"
            onError={() => setImgError(true)}
            className={`${dims.img} object-contain select-none`}
            style={
              !isVectorMode && theme === 'calm'
                ? { filter: 'saturate(0.55) contrast(0.95)' }
                : undefined
            }
          />
        ) : fallbackIcon ? (
          <span className="flex items-center justify-center">{fallbackIcon}</span>
        ) : (
          <Sparkles
            className="w-5 h-5"
            style={{ color: 'var(--brand-ink)' }}
            aria-hidden="true"
          />
        )}
      </div>

      {showLabel && (
        <span
          className="text-[11px] font-extrabold leading-tight text-center max-w-[84px] truncate"
          style={{ color: 'var(--text-secondary)' }}
        >
          {displayLabel}
        </span>
      )}
    </div>
  );
}
