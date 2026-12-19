import { useState, useEffect } from 'react';
import {
  Check,
  Plus,
  Trash2,
  Sparkles,
  Eye,
  EyeOff,
} from 'lucide-react';
import type { AccessibilityProfile, TodoItem } from '../types/accessibility';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import { FocusTimerPanel } from './FocusTimerPanel';
import { AacPictogram } from './AacPictogram';
import { notifyTodoOutcome } from '../utils/hfaClient';

const STORAGE_KEY = 'mitos_todos_v1';

interface TodoListViewProps {
  profile: AccessibilityProfile;
  onGuideTask: (taskText: string) => void;
  onTriggerScreenFlash?: () => void;
}

export function TodoListView({
  profile,
  onGuideTask,
  onTriggerScreenFlash,
}: TodoListViewProps) {
  const [items, setItems] = useState<TodoItem[]>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as TodoItem[];
    } catch {
      // ignore storage errors
    }
    return [
      {
        id: 'starter-1',
        text: 'Έλεγχος προθεσμίας δήλωσης μαθημάτων',
        done: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'starter-2',
        text: 'Άνοιγμα σημειώσεων για 10 λεπτά',
        done: false,
        createdAt: new Date().toISOString(),
      },
    ];
  });

  const [newText, setNewText] = useState('');
  const [focusOneOnly, setFocusOneOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, [items]);

  const addItem = (textToAdd?: string) => {
    const clean = (textToAdd ?? newText).trim();
    if (!clean) return;
    setItems((prev) => [
      { id: `todo-${Date.now()}`, text: clean, done: false, createdAt: new Date().toISOString() },
      ...prev,
    ]);
    if (!textToAdd) setNewText('');
    setError(null);
  };

  const toggleItem = (id: string) => {
    const target = items.find((it) => it.id === id);
    if (target) {
      notifyTodoOutcome(!target.done);
    }
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, done: !it.done } : it)));
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const remainingItems = items.filter((i) => !i.done);
  const completedCount = items.length - remainingItems.length;
  const visibleItems = focusOneOnly
    ? remainingItems.slice(0, 1)
    : [...remainingItems, ...items.filter((i) => i.done)];

  return (
    <div className="max-w-xl mx-auto px-5 pt-2 pb-8 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1
          className="text-3xl font-extrabold tracking-tight font-display"
          style={{ color: 'var(--brand-ink)' }}
        >
          Λίστα Εργασιών
        </h1>

        <button
          type="button"
          onClick={() => setFocusOneOnly((v) => !v)}
          aria-pressed={focusOneOnly}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
          style={{
            backgroundColor: focusOneOnly ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
            color: focusOneOnly ? 'var(--tile-guide-sub)' : 'var(--text-secondary)',
          }}
        >
          {focusOneOnly ? (
            <>
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Εμφάνιση όλων</span>
            </>
          ) : (
            <>
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Μόνο 1 εργασία</span>
            </>
          )}
        </button>
      </div>

      <FocusTimerPanel
        profile={profile}
        onTriggerScreenFlash={onTriggerScreenFlash}
      />

      {/* Add new task card */}
      <section
        className="p-5 rounded-[28px] border space-y-3 shadow-sm"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addItem();
          }}
          className="flex items-center gap-2"
        >
          <label htmlFor="todo-input" className="sr-only">
            Νέα εργασία
          </label>
          <input
            id="todo-input"
            type="text"
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            placeholder="Πρόσθεσε μια μικρή εργασία..."
            className="flex-1 px-4 py-3 rounded-full text-base focus:outline-none"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-primary)',
            }}
          />
          <button
            type="submit"
            aria-label="Προσθήκη εργασίας"
            className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
          </button>
        </form>

        <div className="flex items-center justify-between gap-2">
          <span
            className="text-xs font-bold font-mono-tabular"
            style={{ color: 'var(--text-muted)' }}
          >
            {completedCount} / {items.length} ολοκληρωμένες
          </span>
          <VoiceRecorderButton
            variant="green-pill"
            label="Πες εργασία"
            onTranscript={(txt) => addItem(txt)}
            onError={setError}
          />
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-2xl text-xs"
            style={{
              backgroundColor: 'var(--status-alert-bg)',
              color: 'var(--status-alert)',
            }}
          >
            {error}
          </div>
        )}
      </section>

      {/* Task List */}
      <section className="space-y-3" aria-live="polite">
        {visibleItems.length === 0 ? (
          <div
            className="p-8 rounded-[28px] text-center space-y-2"
            style={{ backgroundColor: 'var(--tile-todo-bg)' }}
          >
            <p className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              {items.length === 0
                ? 'Η λίστα σου είναι καθαρή.'
                : 'Όλες οι εργασίες ολοκληρώθηκαν!'}
            </p>
            <p className="text-xs" style={{ color: 'var(--tile-todo-sub)' }}>
              Πρόσθεσε όποτε θέλεις το επόμενο μικρό βήμα.
            </p>
          </div>
        ) : (
          visibleItems.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-[24px] border flex items-center gap-3.5 shadow-sm transition-opacity"
              style={{
                backgroundColor: item.done ? 'var(--bg-subtle)' : 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                opacity: item.done ? 0.72 : 1,
              }}
            >
              <button
                type="button"
                onClick={() => toggleItem(item.id)}
                aria-label={item.done ? 'Αποεπιλογή εργασίας' : 'Ολοκλήρωση εργασίας'}
                aria-pressed={item.done}
                className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
              >
                <span
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full border-2 flex items-center justify-center"
                  style={{
                    backgroundColor: item.done ? 'var(--tile-guide-sub)' : 'transparent',
                    borderColor: item.done ? 'var(--tile-guide-sub)' : 'var(--border-strong)',
                    color: '#ffffff',
                  }}
                >
                  {item.done && <Check className="w-4 h-4" aria-hidden="true" />}
                </span>
              </button>

              {(profile.aacSymbolSet || 'arasaac') !== 'off' && (
                <AacPictogram
                  text={item.text}
                  symbolSet={profile.aacSymbolSet || 'arasaac'}
                  theme={profile.visualTheme}
                  localOnlyMode={profile.localOnlyMode}
                  fallbackSlug="list"
                  fallbackQuery="λίστα"
                  size="sm"
                />
              )}

              <span
                className={`flex-1 text-base font-medium leading-snug ${
                  item.done ? 'line-through' : ''
                }`}
                style={{ color: item.done ? 'var(--text-muted)' : 'var(--text-primary)' }}
              >
                {item.text}
              </span>

              {!item.done && (
                <button
                  type="button"
                  onClick={() => onGuideTask(item.text)}
                  title="Σπάσε σε μικρά βήματα"
                  className="min-h-[44px] inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-extrabold shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--tile-guide-bg)',
                    color: 'var(--tile-guide-sub)',
                  }}
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Βήματα</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => removeItem(item.id)}
                aria-label="Διαγραφή εργασίας"
                className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
