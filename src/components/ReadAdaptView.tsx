import { useState, useRef, Fragment } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Image as ImageIcon,
  RotateCcw,
  Loader2,
  Eye,
  EyeOff,
  Sparkles,
  BookOpen,
  X,
} from 'lucide-react';
import type {
  AccessibilityProfile,
  AdaptiveCard,
  AdaptiveCardsResponse,
} from '../types/accessibility';
import { fileToEncodedMedia, urlToEncodedImage, type EncodedMedia } from '../utils/mediaHelpers';
import { createAdaptiveCardsApi, simplifyCardApi } from '../utils/apiClient';
import {
  notifyStudyCardAction,
  notifyStudyCompleted,
} from '../utils/hfaClient';
import { ReadAloudButton } from './ReadAloudButton';
import { FocusTimerPanel } from './FocusTimerPanel';
import { AacPictogram } from './AacPictogram';

const DEMO_NOTES_IMAGE = '/src/assets/images/demo_academic_notes_1795857333591.jpg';

const SAMPLE_DENSE_TEXT = `Κανονισμός Προπτυχιακών Σπουδών — Δήλωση Μαθημάτων και Εξεταστικές Περίοδοι:
Η δήλωση μαθημάτων πραγματοποιείται αποκλειστικά μέσω της ηλεκτρονικής γραμματείας εντός της εκάστοτε ορισθείσας προθεσμίας, μη επιτρεπομένης της εκπρόθεσμης υποβολής, εκτός εάν υφίσταται τεκμηριωμένος λόγος ανωτέρας βίας που εγκρίνεται από τη Συνέλευση του Τμήματος. Δεν είναι δυνατόν να συμμετάσχει φοιτητής στην εξεταστική περίοδο σε μάθημα το οποίο δεν έχει συμπεριλάβει στην εμπρόθεσμη δήλωσή του, ενώ τα οφειλόμενα μαθήματα προηγούμενων εξαμήνων προηγούνται υποχρεωτικά της επιλογής νέων μαθημάτων επιλογής έως το ανώτατο όριο των 35 πιστωτικών μονάδων (ECTS) ανά εξάμηνο. Σε περίπτωση μη προβιβάσιμου βαθμού κατά την κανονική περίοδο, ο φοιτητής διατηρεί αυτοδικαίως το δικαίωμα επανεξέτασης στην επαναληπτική περίοδο του Σεπτεμβρίου χωρίς εκ νέου υποβολή δήλωσης.`;

type StudyMode = 'explain' | 'cards' | 'solve';

interface ReadAdaptViewProps {
  profile: AccessibilityProfile;
  onTriggerScreenFlash?: () => void;
  onBackHome: () => void;
}

function highlightKeywords(text: string, keywords: string[], enabled: boolean) {
  if (!enabled || !keywords.length) return text;
  const escaped = keywords
    .filter((k) => k.trim().length > 2)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!escaped.length) return text;
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    const isMatch = escaped.some((kw) => new RegExp(`^${kw}$`, 'i').test(part));
    if (!isMatch) return <Fragment key={idx}>{part}</Fragment>;
    return (
      <mark
        key={idx}
        className="px-1.5 py-0.5 rounded-md font-semibold"
        style={{
          backgroundColor: 'var(--highlight-bg)',
          color: 'var(--highlight-text)',
        }}
      >
        {part}
      </mark>
    );
  });
}

const MODE_META: Record<
  StudyMode,
  {
    label: string;
    loadingLabel: string;
    placeholder: string;
    bgVar: string;
    textVar: string;
  }
> = {
  explain: {
    label: 'Εξήγηση',
    loadingLabel: 'Απλοποιώ το περιεχόμενο...',
    placeholder: 'Επικόλλησε κείμενο ή σημειώσεις για απλή εξήγηση...',
    bgVar: 'var(--action-indigo)',
    textVar: 'var(--action-indigo-text)',
  },
  cards: {
    label: 'Κάρτες Ανάγνωσης',
    loadingLabel: 'Δημιουργώ κάρτες ανάγνωσης...',
    placeholder: 'Επικόλλησε κείμενο ή σημειώσεις για κάρτες ανάγνωσης...',
    bgVar: 'var(--accent-primary)',
    textVar: 'var(--accent-text)',
  },
  solve: {
    label: 'Επίλυση βήμα-βήμα',
    loadingLabel: 'Ετοιμάζω επίλυση βήμα-βήμα...',
    placeholder: 'Επικόλλησε την άσκηση ή το πρόβλημα εδώ...',
    bgVar: 'var(--action-sage)',
    textVar: 'var(--action-sage-text)',
  },
};

export function ReadAdaptView({ profile, onTriggerScreenFlash }: ReadAdaptViewProps) {
  const [selectedMode, setSelectedMode] = useState<StudyMode | null>(null);
  const [inputText, setInputText] = useState('');
  const [media, setMedia] = useState<EncodedMedia | null>(null);
  const [loadingMode, setLoadingMode] = useState<StudyMode | null>(null);
  const [adaptingMode, setAdaptingMode] = useState<'simpler' | 'example' | 'deeper' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [deck, setDeck] = useState<AdaptiveCardsResponse | null>(null);
  const [cards, setCards] = useState<AdaptiveCard[]>([]);
  const [cardIndex, setCardIndex] = useState(0);
  const [showOriginal, setShowOriginal] = useState(false);

  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (file?: File) => {
    if (!file) return;
    setError(null);
    try {
      const encoded = await fileToEncodedMedia(file);
      setMedia(encoded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Αποτυχία φόρτωσης αρχείου.');
    }
  };

  const handleLoadDemoNotes = async () => {
    setError(null);
    try {
      const encoded = await urlToEncodedImage(DEMO_NOTES_IMAGE, 'Σημειώσεις Γνωστικής Ψυχολογίας');
      setMedia(encoded);
      setInputText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Αποτυχία φόρτωσης παραδείγματος.');
    }
  };

  const handleLoadSampleRegulation = () => {
    setMedia(null);
    setError(null);
    setInputText(SAMPLE_DENSE_TEXT);
  };

  const handleGenerateCards = async (studyMode: StudyMode) => {
    if (!inputText.trim() && !media) {
      setError('Επικόλλησε κείμενο ή επίλεξε PDF / εικόνα για να ξεκινήσουμε.');
      return;
    }
    setLoadingMode(studyMode);
    setError(null);
    try {
      const result = await createAdaptiveCardsApi({
        text: inputText.trim() || undefined,
        fileBase64: media?.base64,
        fileMimeType: media?.mimeType,
        studyMode,
        profile,
      });
      setDeck(result);
      setCards(result.cards || []);
      setCardIndex(0);
      setShowOriginal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Αδυναμία επεξεργασίας του υλικού.');
    } finally {
      setLoadingMode(null);
    }
  };

  const currentCard = cards[cardIndex];

  const handleAdaptCurrentCard = async (mode: 'simpler' | 'example' | 'deeper') => {
    if (!currentCard) return;
    if (mode === 'simpler' || mode === 'example') {
      notifyStudyCardAction(mode);
    }
    setAdaptingMode(mode);
    setError(null);
    try {
      const updated = await simplifyCardApi({
        card: currentCard,
        mode,
        profile,
      });
      setCards((prev) =>
        prev.map((c, idx) =>
          idx === cardIndex
            ? {
                ...c,
                ...updated,
              }
            : c
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Αδυναμία προσαρμογής της κάρτας.');
    } finally {
      setAdaptingMode(null);
    }
  };

  const handleReset = () => {
    setDeck(null);
    setCards([]);
    setCardIndex(0);
    setShowOriginal(false);
    setSelectedMode(null);
    setError(null);
  };

  const isBusy = loadingMode !== null;

  return (
    <div className="max-w-xl mx-auto px-5 pt-2 pb-8 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1
          className="text-3xl font-extrabold tracking-tight font-display"
          style={{ color: 'var(--brand-ink)' }}
        >
          {selectedMode && !deck ? MODE_META[selectedMode].label : 'Βοήθεια Μελέτης'}
        </h1>

        {deck ? (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Νέο υλικό</span>
          </button>
        ) : selectedMode ? (
          <button
            type="button"
            onClick={() => {
              setSelectedMode(null);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Επιλογές</span>
          </button>
        ) : null}
      </div>

      <FocusTimerPanel
        profile={profile}
        onTriggerScreenFlash={onTriggerScreenFlash}
      />

      {/* Stage 1: Clean 3-Button Menu ONLY (no input box) */}
      {!deck && !selectedMode && (
        <section aria-label="Επιλογές Βοήθειας Μελέτης" className="space-y-4 pt-2">
          {(['explain', 'cards', 'solve'] as StudyMode[]).map((modeKey) => {
            const meta = MODE_META[modeKey];
            return (
              <button
                key={modeKey}
                type="button"
                onClick={() => {
                  setSelectedMode(modeKey);
                  setError(null);
                }}
                className="mitos-tile w-full py-5 px-6 rounded-full text-lg font-extrabold font-display inline-flex items-center justify-center cursor-pointer min-h-[64px] shadow-sm transition-transform active:scale-[0.99]"
                style={{
                  backgroundColor: meta.bgVar,
                  color: meta.textVar,
                }}
              >
                <span>{meta.label}</span>
              </button>
            );
          })}
        </section>
      )}

      {/* Stage 2: Focused Material Input for the Chosen Mode */}
      {!deck && selectedMode && (
        <section className="space-y-4">
          <div
            className="p-5 sm:p-6 rounded-[28px] border space-y-4 shadow-sm"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
            />
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
            />

            {/* Soft-lavender textarea */}
            <div
              className="p-4 rounded-[22px]"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <label htmlFor="study-help-textarea" className="sr-only">
                {MODE_META[selectedMode].label}
              </label>
              <textarea
                id="study-help-textarea"
                rows={5}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={MODE_META[selectedMode].placeholder}
                className="w-full bg-transparent text-base resize-y focus:outline-none placeholder:opacity-70"
                style={{ color: 'var(--text-primary)' }}
              />
            </div>

            {/* 2 side-by-side pastel file upload buttons */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="mitos-tile py-3.5 px-4 rounded-[20px] flex items-center justify-center gap-2 text-sm font-extrabold font-display cursor-pointer min-h-[52px]"
                style={{
                  backgroundColor: 'var(--tile-study-bg)',
                  color: 'var(--tile-study-sub)',
                }}
              >
                <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Επιλογή PDF</span>
              </button>

              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="mitos-tile py-3.5 px-4 rounded-[20px] flex items-center justify-center gap-2 text-sm font-extrabold font-display cursor-pointer min-h-[52px]"
                style={{
                  backgroundColor: 'var(--tile-lost-bg)',
                  color: 'var(--tile-lost-sub)',
                }}
              >
                <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Επιλογή εικόνας</span>
              </button>
            </div>

            {/* Selected file preview */}
            {media && (
              <div
                className="p-3.5 rounded-2xl border flex items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {media.mimeType.startsWith('image/') ? (
                    <img
                      src={media.previewUrl}
                      alt={media.name}
                      referrerPolicy="no-referrer"
                      className="w-14 h-12 object-cover rounded-xl shrink-0"
                    />
                  ) : (
                    <FileText
                      className="w-7 h-7 shrink-0"
                      style={{ color: 'var(--tile-study-sub)' }}
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{media.name}</div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {media.mimeType === 'application/pdf' ? 'Έγγραφο PDF' : 'Εικόνα / Σημειώσεις'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMedia(null)}
                  aria-label="Αφαίρεση αρχείου"
                  className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Quick demo samples */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleLoadDemoNotes}
                className="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--tile-guide-bg)',
                  color: 'var(--tile-guide-sub)',
                }}
              >
                Παράδειγμα: Σημειώσεις
              </button>
              <button
                type="button"
                onClick={handleLoadSampleRegulation}
                className="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--tile-todo-bg)',
                  color: 'var(--tile-todo-sub)',
                }}
              >
                Παράδειγμα: Πυκνός κανονισμός
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl border text-sm"
              style={{
                backgroundColor: 'var(--status-alert-bg)',
                borderColor: 'var(--status-alert)',
                color: 'var(--status-alert)',
              }}
            >
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={() => handleGenerateCards(selectedMode)}
            disabled={isBusy}
            className="w-full py-4 px-6 rounded-full text-base font-extrabold font-display inline-flex items-center justify-center gap-2 cursor-pointer min-h-[54px] disabled:opacity-60 transition-transform active:scale-[0.99]"
            style={{
              backgroundColor: MODE_META[selectedMode].bgVar,
              color: MODE_META[selectedMode].textVar,
            }}
          >
            {isBusy ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>{MODE_META[selectedMode].loadingLabel}</span>
              </>
            ) : (
              <span>Συνέχεια</span>
            )}
          </button>
        </section>
      )}

      {/* Adaptive Information Card Reader — ONE CONCEPT AT A TIME */}
      {deck && currentCard && (
        <section className="space-y-5" aria-live="polite">
          <div className="space-y-1 text-center">
            <div
              className="text-xs font-extrabold uppercase tracking-wider font-display"
              style={{ color: 'var(--tile-study-sub)' }}
            >
              {deck.documentTitle}
            </div>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {deck.summaryLine}
            </p>
          </div>

          <article
            className="p-6 sm:p-8 rounded-[28px] border space-y-5 adaptive-prose shadow-sm"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-start gap-4">
              {(profile.aacSymbolSet || 'arasaac') !== 'off' && (
                <AacPictogram
                  text={`${currentCard.heading} ${(currentCard.keyConcepts || []).join(' ')}`}
                  symbolSet={profile.aacSymbolSet || 'arasaac'}
                  theme={profile.visualTheme}
                  localOnlyMode={profile.localOnlyMode}
                  fallbackSlug="read"
                  fallbackQuery="διαβάζω"
                  size="md"
                  showLabel
                />
              )}
              <h2
                className="text-2xl font-extrabold leading-snug font-display flex-1"
                style={{ color: 'var(--brand-ink)' }}
              >
                {currentCard.heading}
              </h2>
            </div>

            <p className="text-base sm:text-lg leading-relaxed">
              {highlightKeywords(
                currentCard.body,
                currentCard.keyConcepts,
                profile.highlightKeyConcepts
              )}
            </p>

            {currentCard.bulletPoints && currentCard.bulletPoints.length > 0 && (
              <ul className="space-y-2 pl-5 list-disc">
                {currentCard.bulletPoints.slice(0, 3).map((pt, i) => (
                  <li key={i} className="text-base">
                    {highlightKeywords(pt, currentCard.keyConcepts, profile.highlightKeyConcepts)}
                  </li>
                ))}
              </ul>
            )}

            {currentCard.example && (
              <div
                className="p-4 rounded-[20px] space-y-1"
                style={{ backgroundColor: 'var(--tile-guide-bg)' }}
              >
                <div
                  className="text-xs font-extrabold uppercase tracking-wide"
                  style={{ color: 'var(--tile-guide-sub)' }}
                >
                  Πρακτικό παράδειγμα
                </div>
                <p className="text-sm sm:text-base">{currentCard.example}</p>
              </div>
            )}

            {currentCard.glossary && currentCard.glossary.length > 0 && (
              <div className="space-y-2 pt-1">
                <div
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Επεξήγηση όρων</span>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {currentCard.glossary.map((g, i) => (
                    <div
                      key={i}
                      className="p-3.5 rounded-[18px]"
                      style={{ backgroundColor: 'var(--bg-subtle)' }}
                    >
                      <dt className="text-sm font-bold">{g.term}</dt>
                      <dd className="text-xs sm:text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
                        {g.explanation}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {/* Audio & on-demand comprehension pills */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <ReadAloudButton
                compact
                text={`${currentCard.heading}. ${currentCard.body}${
                  currentCard.example ? ` Παράδειγμα: ${currentCard.example}` : ''
                }`}
                autoPlay={profile.autoReadAloud}
                label="Ανάγνωση"
              />

              <button
                type="button"
                onClick={() => handleAdaptCurrentCard('simpler')}
                disabled={adaptingMode !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-bold cursor-pointer min-h-[40px] disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--tile-study-bg)',
                  color: 'var(--tile-study-sub)',
                }}
              >
                {adaptingMode === 'simpler' ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Πιο απλά</span>
              </button>

              <button
                type="button"
                onClick={() => handleAdaptCurrentCard('example')}
                disabled={adaptingMode !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-bold cursor-pointer min-h-[40px] disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--tile-todo-bg)',
                  color: 'var(--tile-todo-sub)',
                }}
              >
                {adaptingMode === 'example' && (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                )}
                <span>Άλλο παράδειγμα</span>
              </button>

              <button
                type="button"
                onClick={() => setShowOriginal((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-bold cursor-pointer min-h-[40px]"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {showOriginal ? (
                  <>
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                    <span>Απόκρυψη</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4" aria-hidden="true" />
                    <span>Πρωτότυπο</span>
                  </>
                )}
              </button>
            </div>

            {showOriginal && (
              <div
                className="p-4 rounded-[20px] text-sm space-y-1.5"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Πρωτότυπο απόσπασμα
                </div>
                <p className="whitespace-pre-wrap">{currentCard.originalExcerpt}</p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl border text-sm"
                style={{
                  backgroundColor: 'var(--status-alert-bg)',
                  borderColor: 'var(--status-alert)',
                  color: 'var(--status-alert)',
                }}
              >
                {error}
              </div>
            )}
          </article>

          {/* Bottom Card Navigation matching mitos pill pattern */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setCardIndex((i) => Math.max(0, i - 1));
                setShowOriginal(false);
              }}
              disabled={cardIndex === 0}
              className="inline-flex items-center gap-1 px-4 py-2.5 rounded-full border text-sm font-bold cursor-pointer min-h-[46px] disabled:opacity-40"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Προηγούμενη</span>
            </button>

            <span
              className="px-4 py-2 rounded-full text-xs font-extrabold font-mono-tabular"
              style={{
                backgroundColor: 'var(--tile-guide-bg)',
                color: 'var(--tile-guide-sub)',
              }}
            >
              ΚΑΡΤΑ {cardIndex + 1} ΑΠΟ {cards.length}
            </span>

            <button
              type="button"
              onClick={() => {
                const nextIndex = Math.min(cards.length - 1, cardIndex + 1);
                if (nextIndex === cards.length - 1 && cardIndex < cards.length - 1) {
                  notifyStudyCompleted();
                }
                setCardIndex(nextIndex);
                setShowOriginal(false);
              }}
              disabled={cardIndex >= cards.length - 1}
              className="inline-flex items-center gap-1 px-4 py-2.5 rounded-full text-sm font-extrabold cursor-pointer min-h-[46px] disabled:opacity-40"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-text)',
              }}
            >
              <span>Επόμενη</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
