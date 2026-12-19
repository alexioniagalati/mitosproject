import type { AccessibilityProfile, AppView } from '../types/accessibility';
import {
  CompassLostIcon,
  GuideStepsIcon,
  StudyCapIcon,
  TodoChecklistIcon,
} from './MitosIcons';
import { AacPictogram } from './AacPictogram';
import { CustomizableBuddyAvatar } from './CustomizableBuddyAvatar';

interface HomeViewProps {
  profile: AccessibilityProfile;
  onNavigate: (view: AppView) => void;
}

const HOME_TILES: Array<{
  id: AppView;
  label: string;
  aacWord: string;
  mulberrySlug: string;
  bgVar: string;
  iconVar: string;
  renderIcon: () => React.ReactNode;
}> = [
  {
    id: 'start',
    label: 'Καθοδήγησέ με',
    aacWord: 'ξεκινώ',
    mulberrySlug: 'start',
    bgVar: 'var(--tile-guide-bg)',
    iconVar: 'var(--tile-guide-icon)',
    renderIcon: () => <GuideStepsIcon className="w-12 h-12" />,
  },
  {
    id: 'lost',
    label: 'Οργάνωση χρόνου',
    aacWord: 'χρόνος',
    mulberrySlug: 'clock',
    bgVar: 'var(--tile-lost-bg)',
    iconVar: 'var(--tile-lost-icon)',
    renderIcon: () => <CompassLostIcon className="w-12 h-12" />,
  },
  {
    id: 'read',
    label: 'Βοήθεια Μελέτης',
    aacWord: 'διαβάζω',
    mulberrySlug: 'read',
    bgVar: 'var(--tile-study-bg)',
    iconVar: 'var(--tile-study-icon)',
    renderIcon: () => <StudyCapIcon className="w-12 h-12" />,
  },
  {
    id: 'todo',
    label: 'Λίστα Εργασιών',
    aacWord: 'λίστα',
    mulberrySlug: 'list',
    bgVar: 'var(--tile-todo-bg)',
    iconVar: 'var(--tile-todo-icon)',
    renderIcon: () => <TodoChecklistIcon className="w-12 h-12" />,
  },
];

export function HomeView({ profile, onNavigate }: HomeViewProps) {
  const symbolSet = profile.aacSymbolSet || 'arasaac';

  return (
    <div className="max-w-lg mx-auto px-5 pt-4 pb-8 flex flex-col items-center gap-7">
      {/* Smiling Buddy Mascot with subtle floating motion */}
      <div className="flex flex-col items-center gap-3 text-center">
        <CustomizableBuddyAvatar
          customization={profile.buddyCustomization}
          size={148}
          animate={!profile.reduceMotion}
        />
        <h1
          className="text-2xl sm:text-[26px] font-extrabold tracking-tight font-display"
          style={{ color: 'var(--brand-ink)' }}
        >
          Πώς μπορώ να βοηθήσω σήμερα;
        </h1>
      </div>

      {/* Lift me up Encouragement Banner Card */}
      <button
        type="button"
        onClick={() => onNavigate('lift-me-up')}
        className="mitos-tile w-full px-5 py-4 rounded-[26px] flex items-center gap-4 text-left cursor-pointer"
        style={{
          backgroundColor: 'var(--tile-todo-bg)',
          color: 'var(--tile-label)',
        }}
      >
        <span
          className="w-14 h-14 rounded-full flex items-center justify-center shrink-0 shadow-xs"
          style={{ backgroundColor: 'var(--bg-surface)' }}
          aria-hidden="true"
        >
          <img
            src="/assets/buddy-accessories/thumbs/daisy-clip.png"
            alt=""
            referrerPolicy="no-referrer"
            className="w-10 h-10 object-contain pointer-events-none select-none"
          />
        </span>
        <span className="min-w-0 space-y-0.5">
          <span
            className="block text-lg font-extrabold font-display leading-snug"
            style={{ color: 'var(--brand-ink)' }}
          >
            Δώσε μου ώθηση
          </span>
          <span
            className="block text-xs sm:text-sm font-medium leading-snug"
            style={{ color: 'var(--tile-todo-sub)' }}
          >
            Μια μικρή ενθάρρυνση, μόνο για σένα.
          </span>
        </span>
      </button>

      {/* 2x2 Signature Mitos Pastel Tiles */}
      <div
        role="group"
        aria-label="Βασικές επιλογές"
        className="w-full grid grid-cols-2 gap-4 sm:gap-5"
      >
        {HOME_TILES.map((tile) => (
          <button
            key={tile.id}
            type="button"
            onClick={() => onNavigate(tile.id)}
            className="mitos-tile w-full aspect-square min-h-[164px] p-5 rounded-[28px] flex flex-col items-center justify-center gap-3.5 text-center cursor-pointer"
            style={{
              backgroundColor: tile.bgVar,
              color: 'var(--tile-label)',
            }}
          >
            <span
              className="flex items-center justify-center"
              style={{ color: tile.iconVar }}
            >
              {symbolSet === 'off' || (profile.localOnlyMode && symbolSet !== 'custom') ? (
                tile.renderIcon()
              ) : (
                <AacPictogram
                  text={tile.aacWord}
                  symbolSet={symbolSet}
                  theme={profile.visualTheme}
                  localOnlyMode={profile.localOnlyMode}
                  fallbackSlug={tile.mulberrySlug}
                  fallbackQuery={tile.aacWord}
                  size="md"
                  fallbackIcon={tile.renderIcon()}
                />
              )}
            </span>
            <span className="text-lg sm:text-xl font-extrabold leading-tight font-display">
              {tile.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
