import type { AppView } from '../types/accessibility';
import {
  CompassLostIcon,
  GuideStepsIcon,
  MitosBuddyMascot,
  StudyCapIcon,
  TodoChecklistIcon,
} from './MitosIcons';

interface HomeViewProps {
  onNavigate: (view: AppView) => void;
}

const HOME_TILES: Array<{
  id: AppView;
  label: string;
  bgVar: string;
  iconVar: string;
  renderIcon: () => React.ReactNode;
}> = [
  {
    id: 'start',
    label: 'Καθοδήγησέ με',
    bgVar: 'var(--tile-guide-bg)',
    iconVar: 'var(--tile-guide-icon)',
    renderIcon: () => <GuideStepsIcon className="w-12 h-12" />,
  },
  {
    id: 'lost',
    label: 'Οργάνωση χρόνου',
    bgVar: 'var(--tile-lost-bg)',
    iconVar: 'var(--tile-lost-icon)',
    renderIcon: () => <CompassLostIcon className="w-12 h-12" />,
  },
  {
    id: 'read',
    label: 'Βοήθεια Μελέτης',
    bgVar: 'var(--tile-study-bg)',
    iconVar: 'var(--tile-study-icon)',
    renderIcon: () => <StudyCapIcon className="w-12 h-12" />,
  },
  {
    id: 'todo',
    label: 'Λίστα Εργασιών',
    bgVar: 'var(--tile-todo-bg)',
    iconVar: 'var(--tile-todo-icon)',
    renderIcon: () => <TodoChecklistIcon className="w-12 h-12" />,
  },
];

export function HomeView({ onNavigate }: HomeViewProps) {
  return (
    <div className="max-w-lg mx-auto px-5 pt-4 pb-8 flex flex-col items-center gap-7">
      {/* Smiling Buddy Mascot with subtle floating motion */}
      <div className="flex flex-col items-center gap-3 text-center">
        <MitosBuddyMascot size={136} className="mitos-float" />
        <h1
          className="text-2xl sm:text-[26px] font-extrabold tracking-tight font-display"
          style={{ color: 'var(--brand-ink)' }}
        >
          Πώς μπορώ να βοηθήσω σήμερα;
        </h1>
      </div>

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
              {tile.renderIcon()}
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
