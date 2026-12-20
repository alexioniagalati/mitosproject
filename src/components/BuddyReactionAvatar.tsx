import { useState } from 'react';
import {
  ThumbsUp,
  Sparkles,
  HeartHandshake,
  Wind,
  Bell,
  VolumeX,
  Zap,
} from 'lucide-react';
import type {
  BuddyCustomization,
  BuddyReaction,
} from '../types/accessibility';
import { CustomizableBuddyAvatar } from './CustomizableBuddyAvatar';
import { ReadAloudButton } from './ReadAloudButton';

interface BuddyReactionAvatarProps {
  customization: BuddyCustomization;
  reaction: BuddyReaction;
  reminderPhotoUrl?: string;
  reminderLabel?: string;
  reduceMotion?: boolean;
  onTapNextStep?: () => void;
  onChooseQuiet?: () => void;
  onChooseEasy5Min?: () => void;
  onOpenBuddyCustomizer?: () => void;
}

const REACTION_META: Record<
  BuddyReaction,
  {
    badge: string;
    message: string;
    bg: string;
    color: string;
  }
> = {
  neutral: {
    badge: 'Ο Buddy είναι εδώ',
    message: 'Θες να δούμε το επόμενο βήμα;',
    bg: 'var(--bg-subtle)',
    color: 'var(--brand-ink)',
  },
  thumbs_up: {
    badge: 'Μπράβο!',
    message: 'Ένα βήμα ολοκληρώθηκε. Συνέχισε στον δικό σου ρυθμό!',
    bg: 'var(--tile-guide-bg)',
    color: 'var(--tile-guide-sub)',
  },
  happy: {
    badge: 'Υπέροχα!',
    message: 'Χαίρομαι πολύ για την προσπάθειά σου σήμερα!',
    bg: '#FEF3C7',
    color: '#92400E',
  },
  sad_empathetic: {
    badge: 'Σε καταλαβαίνω',
    message: 'Δεν πειράζει που σήμερα η ενέργεια είναι χαμηλή. Πάμε απαλά.',
    bg: '#E0F2FE',
    color: '#075985',
  },
  calm: {
    badge: 'Ήρεμη ανάσα',
    message: 'Πάρε μια αργή ανάσα. Είμαστε ασφαλείς, χωρίς καμία βιασύνη.',
    bg: '#E0F7F4',
    color: '#0F766E',
  },
  reminder_wave: {
    badge: 'Ήπια υπενθύμιση',
    message: 'Ήρθε η ώρα για τη σημαντική σου ρουτίνα.',
    bg: '#F3E8FF',
    color: '#5B21B6',
  },
};

export function BuddyReactionAvatar({
  customization,
  reaction,
  reminderPhotoUrl,
  reminderLabel,
  reduceMotion = false,
  onTapNextStep,
  onChooseQuiet,
  onChooseEasy5Min,
  onOpenBuddyCustomizer,
}: BuddyReactionAvatarProps) {
  const [tappedPrompt, setTappedPrompt] = useState(false);
  const [quietMode, setQuietMode] = useState(false);

  const meta = REACTION_META[reaction] || REACTION_META.neutral;

  const renderBadgeIcon = () => {
    switch (reaction) {
      case 'thumbs_up':
        return <ThumbsUp className="w-4 h-4 shrink-0" aria-hidden="true" />;
      case 'happy':
        return <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />;
      case 'sad_empathetic':
        return <HeartHandshake className="w-4 h-4 shrink-0" aria-hidden="true" />;
      case 'calm':
        return <Wind className="w-4 h-4 shrink-0" aria-hidden="true" />;
      case 'reminder_wave':
        return <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />;
      default:
        return <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />;
    }
  };

  const handleBuddyTap = () => {
    setQuietMode(false);
    setTappedPrompt((prev) => !prev);
  };

  const bubbleText =
    reaction === 'reminder_wave' && reminderLabel
      ? `Υπενθύμιση: ${reminderLabel}`
      : tappedPrompt
      ? 'Θες να δούμε το επόμενο βήμα;'
      : meta.message;

  return (
    <div
      className="rounded-[28px] border p-4 sm:p-5 space-y-3 shadow-sm"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
        {/* Interactive Buddy Avatar + optional reminder home photo side-by-side */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleBuddyTap}
            aria-label="Πάτησε τον Buddy για βοήθεια ή το επόμενο βήμα"
            className={`relative rounded-3xl p-1.5 cursor-pointer transition-transform active:scale-95 focus-visible:outline-none ${
              reaction === 'calm' && !reduceMotion ? 'mitos-breathe' : ''
            }`}
            style={{ backgroundColor: meta.bg }}
          >
            <CustomizableBuddyAvatar
              customization={customization}
              size={96}
              animate={!reduceMotion && reaction !== 'calm' && !quietMode}
            />
            <span
              className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full flex items-center justify-center shadow-md border-2"
              style={{
                backgroundColor: meta.color,
                color: '#FFFFFF',
                borderColor: 'var(--bg-surface)',
              }}
            >
              {renderBadgeIcon()}
            </span>
          </button>

          {reaction === 'reminder_wave' && reminderPhotoUrl && (
            <div
              className="rounded-2xl border overflow-hidden w-24 h-24 shrink-0 shadow-sm"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <img
                src={reminderPhotoUrl}
                alt={reminderLabel || 'Φωτογραφία υπενθύμισης'}
                className="w-full h-full object-cover"
              />
            </div>
          )}
        </div>

        {/* Speech Bubble (strictly left-aligned) */}
        <div className="flex-1 min-w-0 space-y-2 text-left">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold"
              style={{ backgroundColor: meta.bg, color: meta.color }}
            >
              {renderBadgeIcon()}
              <span>{meta.badge}</span>
            </span>

            <div className="flex items-center gap-2">
              {!quietMode && (
                <ReadAloudButton
                  compact
                  text={bubbleText}
                  label="Άκουσε"
                />
              )}
              {onOpenBuddyCustomizer && (
                <button
                  type="button"
                  onClick={onOpenBuddyCustomizer}
                  className="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer border"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--brand-ink)',
                  }}
                >
                  Εμφάνιση Buddy
                </button>
              )}
            </div>
          </div>

          {quietMode ? (
            <p className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Ησυχία ενεργή. Είμαι εδώ όποτε με πατήσεις.
            </p>
          ) : (
            <p
              className="text-base font-bold leading-snug"
              style={{ color: 'var(--text-primary)' }}
            >
              {bubbleText}
            </p>
          )}

          {/* Contextual action row */}
          {!quietMode && tappedPrompt && onTapNextStep && (
            <div className="pt-1 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setTappedPrompt(false);
                  onTapNextStep();
                }}
                className="px-4 py-2.5 rounded-2xl text-sm font-extrabold cursor-pointer min-h-[48px]"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-text)',
                }}
              >
                Ναι, πάμε στο επόμενο βήμα
              </button>
              <button
                type="button"
                onClick={() => setTappedPrompt(false)}
                className="px-4 py-2.5 rounded-2xl text-sm font-bold cursor-pointer border min-h-[48px]"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                Όχι τώρα
              </button>
            </div>
          )}

          {!quietMode && reaction === 'sad_empathetic' && (
            <div className="pt-1 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setQuietMode(true);
                  onChooseQuiet?.();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-sm font-bold cursor-pointer border min-h-[48px]"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <VolumeX className="w-4 h-4" aria-hidden="true" />
                <span>Θέλω ησυχία</span>
              </button>
              <button
                type="button"
                onClick={() => onChooseEasy5Min?.()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-sm font-extrabold cursor-pointer min-h-[48px]"
                style={{
                  backgroundColor: 'var(--tile-guide-bg)',
                  color: 'var(--tile-guide-sub)',
                }}
              >
                <Zap className="w-4 h-4" aria-hidden="true" />
                <span>Δώσε μου κάτι εύκολο (5&apos;)</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
