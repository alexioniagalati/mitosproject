import { useState } from 'react';
import { Check } from 'lucide-react';
import type {
  DisplayFontFamily,
  DisplayFontSize,
  DisplayPrefs,
  DisplaySpacing,
  DisplayThemeContrast,
  NotesFormat,
} from '../types/accessibility';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import { ReadAloudButton } from './ReadAloudButton';

interface DisplayPrefsEditorProps {
  prefs: DisplayPrefs;
  onChange: (patch: Partial<DisplayPrefs>) => void;
  showHeading?: boolean;
}

const FONT_SIZE_OPTIONS: Array<{ id: DisplayFontSize; label: string; detail: string }> = [
  { id: 'normal', label: 'Κανονικό', detail: '16px' },
  { id: 'large', label: 'Μεγάλο', detail: '19px' },
  { id: 'xlarge', label: 'Πολύ μεγάλο', detail: '22px' },
];

const SPACING_OPTIONS: Array<{ id: DisplaySpacing; label: string; detail: string }> = [
  { id: 'normal', label: 'Κανονικό', detail: 'Διάστιχο 1.4' },
  { id: 'comfortable', label: 'Αραιό – Άνετο', detail: 'Διάστιχο 1.8 · άνετα κενά' },
];

const FONT_FAMILY_OPTIONS: Array<{ id: DisplayFontFamily; label: string; detail: string }> = [
  { id: 'clean', label: 'Κλασική καθαρή', detail: 'Απλή, ευανάγνωστη γραφή' },
  { id: 'bold_clear', label: 'Πιο ξεκάθαρη – Bold', detail: 'Πιο σταθερά, ευδιάκριτα γράμματα' },
];

const CONTRAST_OPTIONS: Array<{ id: DisplayThemeContrast; label: string; swatchBg: string; swatchInk: string }> = [
  { id: 'light', label: 'Ανοιχτό', swatchBg: '#ffffff', swatchInk: '#2d233c' },
  { id: 'cream', label: 'Ζεστό – Κρεμ', swatchBg: '#f5efe2', swatchInk: '#2a2826' },
  { id: 'dark', label: 'Σκούρο', swatchBg: '#1a1628', swatchInk: '#edf3e8' },
  { id: 'high_contrast', label: 'Υψηλή Αντίθεση', swatchBg: '#000000', swatchInk: '#ffeb3b' },
];

const NOTES_FORMAT_OPTIONS: Array<{ id: NotesFormat; label: string; detail: string }> = [
  { id: 'bullets', label: 'Bullets', detail: 'Σύντομες κουκκίδες με καθαρή σειρά' },
  { id: 'cards', label: 'Κάρτες (ένα βήμα τη φορά)', detail: 'Μία ιδέα ανά κάρτα χωρίς θόρυβο' },
  { id: 'paragraphs', label: 'Παράγραφοι', detail: 'Ήρεμη συνεχόμενη ροή κειμένου' },
  { id: 'images_bold', label: 'Εικόνες + έντονες λέξεις-κλειδιά', detail: 'Οπτικά σημεία στήριξης με έμφαση' },
];

function interpretFreeTextPrefs(text: string): Partial<DisplayPrefs> {
  const lower = text.toLowerCase();
  const patch: Partial<DisplayPrefs> = { freeTextPreferenceNote: text };
  if (/πολυ μεγαλ|τεραστι|22/.test(lower)) patch.font_size = 'xlarge';
  else if (/μεγαλ|19/.test(lower)) patch.font_size = 'large';
  else if (/κανονικ.*γραμ|16/.test(lower)) patch.font_size = 'normal';

  if (/αραι|ανετ|κενα|αερα/.test(lower)) patch.spacing = 'comfortable';
  if (/bold|εντον|ξεκαθαρ|χοντρ/.test(lower)) patch.font_family = 'bold_clear';

  if (/υψηλ.*αντιθ|μαυρ.*κιτρ/.test(lower)) patch.theme_contrast = 'high_contrast';
  else if (/σκουρ|dark|νυχτ/.test(lower)) patch.theme_contrast = 'dark';
  else if (/κρεμ|μπεζ|ζεστ/.test(lower)) patch.theme_contrast = 'cream';
  else if (/ανοιχτ|ασπρ|λευκ/.test(lower)) patch.theme_contrast = 'light';

  if (/καρτ/.test(lower)) patch.notes_format = 'cards';
  else if (/εικον/.test(lower)) patch.notes_format = 'images_bold';
  else if (/παραγραφ/.test(lower)) patch.notes_format = 'paragraphs';
  else if (/bullet|κουκκιδ|λιστ/.test(lower)) patch.notes_format = 'bullets';

  return patch;
}

export function DisplayPrefsEditor({
  prefs,
  onChange,
  showHeading = true,
}: DisplayPrefsEditorProps) {
  const [freeText, setFreeText] = useState(prefs.freeTextPreferenceNote || '');
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);

  const applyFreeText = (value: string) => {
    setFreeText(value);
    const inferred = interpretFreeTextPrefs(value);
    onChange(inferred);
    setVoiceFeedback('Οι προτιμήσεις ανάγνωσης ενημερώθηκαν.');
    window.setTimeout(() => setVoiceFeedback(null), 2400);
  };

  const previewSample =
    'Αυτό είναι ένα ζωντανό δείγμα κειμένου στον Μίτο. Όλα τα κείμενα είναι πάντα στοιχισμένα αριστερά για εύκολη και ξεκούραστη ανάγνωση.';

  return (
    <div className="space-y-5 text-left">
      {showHeading && (
        <div className="space-y-1">
          <h2 className="text-xl font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
            Πώς διαβάζεις πιο ξεκούραστα;
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Διάλεξε έτοιμες επιλογές ή πες μας με δικά σου λόγια πώς θέλεις να φαίνεται το κείμενο.
            Μπορείς να το αλλάξεις ανά πάσα στιγμή χωρίς κωδικό PIN.
          </p>
        </div>
      )}

      {/* Live Text Preview */}
      <div
        className="p-5 rounded-[22px] border space-y-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          textAlign: 'left',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
            Ζωντανή προεπισκόπηση · Στοίχιση αριστερά
          </span>
          <ReadAloudButton compact text={previewSample} label="Άκουσε δείγμα" />
        </div>
        <div
          style={{
            fontSize:
              prefs.font_size === 'xlarge'
                ? '22px'
                : prefs.font_size === 'large'
                ? '19px'
                : '16px',
            lineHeight: prefs.spacing === 'comfortable' ? 1.8 : 1.4,
            letterSpacing: prefs.spacing === 'comfortable' ? '0.5px' : '0px',
            wordSpacing: prefs.spacing === 'comfortable' ? '2px' : '0px',
            fontWeight: prefs.font_family === 'bold_clear' ? 600 : 400,
            textAlign: 'left',
            color: 'var(--text-primary)',
          }}
        >
          {prefs.notes_format === 'bullets' ? (
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Ξεκινάμε πάντα με ένα μικρό, καθαρό βήμα.</li>
              <li>Όλες οι λέξεις διαβάζονται άνετα από αριστερά.</li>
            </ul>
          ) : prefs.notes_format === 'images_bold' ? (
            <p>
              <strong>Βασικό σημείο:</strong> Συνδυάζουμε καθαρές{' '}
              <strong>λέξεις-κλειδιά</strong> με οπτικά σύμβολα για άμεση κατανόηση.
            </p>
          ) : (
            <p>{previewSample}</p>
          )}
        </div>
      </div>

      {/* Free-text or Voice input */}
      <div
        className="p-4 rounded-[22px] border space-y-2.5"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <label
          htmlFor="display-prefs-free-text"
          className="block text-sm font-extrabold font-display"
          style={{ color: 'var(--brand-ink)' }}
        >
          Ή πες μας ελεύθερα τι σε βολεύει (κείμενο ή φωνή)
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="display-prefs-free-text"
            type="text"
            value={freeText}
            onChange={(e) => setFreeText(e.target.value)}
            onBlur={() => {
              if (freeText.trim()) applyFreeText(freeText);
            }}
            placeholder="π.χ. Θέλω μεγάλα γράμματα, ζεστό κρεμ φόντο και κάρτες..."
            className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl border text-sm focus:outline-none"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          />
          <div className="flex items-center gap-2">
            <VoiceRecorderButton
              variant="green-pill"
              label="Μίλησε"
              onTranscript={(txt) => applyFreeText(txt)}
              onError={(msg) => setVoiceFeedback(msg)}
            />
            <button
              type="button"
              onClick={() => applyFreeText(freeText)}
              className="min-h-[44px] px-4 py-2 rounded-full text-sm font-extrabold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-text)',
              }}
            >
              Εφαρμογή
            </button>
          </div>
        </div>
        {voiceFeedback && (
          <p className="text-xs font-bold" style={{ color: 'var(--status-ok)' }}>
            {voiceFeedback}
          </p>
        )}
      </div>

      {/* 1. Font size */}
      <div className="space-y-2">
        <div className="text-sm font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
          Μέγεθος γραμμάτων
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {FONT_SIZE_OPTIONS.map((opt) => {
            const active = prefs.font_size === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ font_size: opt.id })}
                className="min-h-[64px] p-3.5 rounded-[18px] border-2 text-left cursor-pointer flex items-center justify-between gap-2"
                style={{
                  backgroundColor: active ? 'var(--tile-guide-bg)' : 'var(--bg-surface)',
                  borderColor: active ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <div>
                  <div className="text-sm font-extrabold">{opt.label}</div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {opt.detail}
                  </div>
                </div>
                {active && <Check className="w-5 h-5 shrink-0" style={{ color: 'var(--tile-guide-sub)' }} />}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Spacing */}
      <div className="space-y-2">
        <div className="text-sm font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
          Αποστάσεις γραμμών & λέξεων
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {SPACING_OPTIONS.map((opt) => {
            const active = prefs.spacing === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ spacing: opt.id })}
                className="min-h-[64px] p-3.5 rounded-[18px] border-2 text-left cursor-pointer flex items-center justify-between gap-2"
                style={{
                  backgroundColor: active ? 'var(--tile-guide-bg)' : 'var(--bg-surface)',
                  borderColor: active ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <div>
                  <div className="text-sm font-extrabold">{opt.label}</div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {opt.detail}
                  </div>
                </div>
                {active && <Check className="w-5 h-5 shrink-0" style={{ color: 'var(--tile-guide-sub)' }} />}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Font Family */}
      <div className="space-y-2">
        <div className="text-sm font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
          Γραμματοσειρά
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {FONT_FAMILY_OPTIONS.map((opt) => {
            const active = prefs.font_family === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ font_family: opt.id })}
                className="min-h-[64px] p-3.5 rounded-[18px] border-2 text-left cursor-pointer flex items-center justify-between gap-2"
                style={{
                  backgroundColor: active ? 'var(--tile-guide-bg)' : 'var(--bg-surface)',
                  borderColor: active ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <div>
                  <div className={`text-sm ${opt.id === 'bold_clear' ? 'font-extrabold' : 'font-semibold'}`}>
                    {opt.label}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {opt.detail}
                  </div>
                </div>
                {active && <Check className="w-5 h-5 shrink-0" style={{ color: 'var(--tile-guide-sub)' }} />}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Theme Contrast */}
      <div className="space-y-2">
        <div className="text-sm font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
          Φόντο & Αντίθεση
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {CONTRAST_OPTIONS.map((opt) => {
            const active = prefs.theme_contrast === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ theme_contrast: opt.id })}
                className="min-h-[64px] p-3.5 rounded-[18px] border-2 text-left cursor-pointer flex items-center gap-3"
                style={{
                  backgroundColor: active ? 'var(--tile-study-bg)' : 'var(--bg-surface)',
                  borderColor: active ? 'var(--tile-study-sub)' : 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="w-8 h-8 rounded-full border shrink-0 flex items-center justify-center text-xs font-extrabold"
                  style={{
                    backgroundColor: opt.swatchBg,
                    color: opt.swatchInk,
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  Αα
                </span>
                <span className="text-sm font-extrabold leading-snug">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Notes Format */}
      <div className="space-y-2">
        <div className="text-sm font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
          Μορφή σημειώσεων & οδηγιών
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {NOTES_FORMAT_OPTIONS.map((opt) => {
            const active = prefs.notes_format === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ notes_format: opt.id })}
                className="min-h-[68px] p-3.5 rounded-[18px] border-2 text-left cursor-pointer flex items-center justify-between gap-2"
                style={{
                  backgroundColor: active ? 'var(--tile-lost-bg)' : 'var(--bg-surface)',
                  borderColor: active ? 'var(--tile-lost-sub)' : 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <div>
                  <div className="text-sm font-extrabold">{opt.label}</div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {opt.detail}
                  </div>
                </div>
                {active && <Check className="w-5 h-5 shrink-0" style={{ color: 'var(--tile-lost-sub)' }} />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
