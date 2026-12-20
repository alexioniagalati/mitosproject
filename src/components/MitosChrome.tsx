import { ChevronLeft, Settings, Shield, Layers } from 'lucide-react';
import type { AppView } from '../types/accessibility';
import { DockBuddyIcon, DockHomeIcon, DockSlidersIcon } from './MitosIcons';
import { AmbientNoiseControl } from './AmbientNoiseControl';

interface MitosTopBarProps {
  activeView: AppView;
  centerBadge?: string;
  onBack: () => void;
  onSwitchVersion?: () => void;
  onOpenCaregiver: () => void;
  onOpenPrivacy: () => void;
}

export function MitosTopBar({
  activeView,
  centerBadge,
  onBack,
  onSwitchVersion,
  onOpenCaregiver,
  onOpenPrivacy,
}: MitosTopBarProps) {
  const isHome = activeView === 'home';
  const isPrivacy = activeView === 'privacy';
  const isCaregiver = activeView === 'caregiver';

  return (
    <header className="w-full max-w-5xl mx-auto px-4 sm:px-5 pt-4 pb-2 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        {isHome ? (
          <span
            className="text-3xl font-extrabold tracking-tight select-none font-display"
            style={{ color: 'var(--brand-ink)' }}
          >
            mitos.
          </span>
        ) : (
          <button
            type="button"
            onClick={onBack}
            aria-label="Επιστροφή"
            className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
            style={{
              backgroundColor: 'var(--icon-circle-bg)',
              color: 'var(--icon-circle-fg)',
            }}
          >
            <ChevronLeft className="w-6 h-6" aria-hidden="true" />
          </button>
        )}

        {centerBadge &&
          (isHome && onSwitchVersion ? (
            <button
              type="button"
              onClick={onSwitchVersion}
              aria-label={`Αλλαγή έκδοσης (τρέχουσα: ${centerBadge})`}
              className="min-h-[38px] px-3.5 py-1 rounded-full text-xs font-extrabold whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer border transition-transform active:scale-95"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--brand-ink)',
              }}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{centerBadge}</span>
            </button>
          ) : (
            <span
              className="px-3.5 py-1 rounded-full text-xs font-extrabold whitespace-nowrap"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--brand-ink)',
              }}
            >
              {centerBadge}
            </span>
          ))}
      </div>

      <div className="flex items-center justify-end gap-2">
        <AmbientNoiseControl />
        <button
          type="button"
          onClick={onOpenCaregiver}
          aria-label="Φροντιστής, Ασφάλεια & Τοποθεσία"
          aria-current={isCaregiver ? 'page' : undefined}
          className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95 shrink-0"
          style={{
            backgroundColor: isCaregiver ? 'var(--accent-primary)' : 'var(--icon-circle-bg)',
            color: isCaregiver ? 'var(--accent-text)' : 'var(--icon-circle-fg)',
          }}
        >
          <Shield className="w-5 h-5" strokeWidth={2} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onOpenPrivacy}
          aria-label="Απόρρητο και δεδομένα"
          aria-current={isPrivacy ? 'page' : undefined}
          className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95 shrink-0"
          style={{
            backgroundColor: isPrivacy ? 'var(--accent-primary)' : 'var(--icon-circle-bg)',
            color: isPrivacy ? 'var(--accent-text)' : 'var(--icon-circle-fg)',
          }}
        >
          <Settings className="w-5 h-5" strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

interface MitosBottomDockProps {
  activeView: AppView;
  onSelectHome: () => void;
  onSelectBuddy: () => void;
  onSelectPersonalise: () => void;
}

export function MitosBottomDock({
  activeView,
  onSelectHome,
  onSelectBuddy,
  onSelectPersonalise,
}: MitosBottomDockProps) {
  const activeTab =
    activeView === 'personalise'
      ? 'personalise'
      : activeView === 'buddy'
      ? 'buddy'
      : 'home';

  return (
    <nav
      aria-label="Βασική πλοήγηση"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2.5rem)] max-w-[360px]"
    >
      <div
        className="p-2 rounded-full grid grid-cols-3 items-center shadow-sm"
        style={{
          backgroundColor: 'var(--dock-bg)',
          color: 'var(--dock-ink)',
        }}
      >
        <button
          type="button"
          onClick={onSelectHome}
          aria-label="Αρχική"
          aria-current={activeTab === 'home' ? 'page' : undefined}
          className={`h-12 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
            activeTab === 'home' ? 'dock-tab-active' : ''
          }`}
          style={{
            backgroundColor: activeTab === 'home' ? 'var(--dock-pill)' : 'transparent',
            color: 'var(--dock-ink)',
          }}
        >
          <DockHomeIcon className="w-6 h-6" />
        </button>

        <button
          type="button"
          onClick={onSelectBuddy}
          aria-label="Ο Buddy μου"
          aria-current={activeTab === 'buddy' ? 'page' : undefined}
          className={`h-12 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
            activeTab === 'buddy' ? 'dock-tab-active' : ''
          }`}
          style={{
            backgroundColor: activeTab === 'buddy' ? 'var(--dock-pill)' : 'transparent',
            color: 'var(--dock-ink)',
          }}
        >
          <DockBuddyIcon className="w-8 h-6" />
        </button>

        <button
          type="button"
          onClick={onSelectPersonalise}
          aria-label="Εμφάνιση και ρυθμίσεις"
          aria-current={activeTab === 'personalise' ? 'page' : undefined}
          className={`h-12 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
            activeTab === 'personalise' ? 'dock-tab-active' : ''
          }`}
          style={{
            backgroundColor: activeTab === 'personalise' ? 'var(--dock-pill)' : 'transparent',
            color: 'var(--dock-ink)',
          }}
        >
          <DockSlidersIcon className="w-7 h-6" />
        </button>
      </div>
    </nav>
  );
}
