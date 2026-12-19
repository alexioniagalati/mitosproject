import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Upload, Trash2, Check, AlertCircle } from 'lucide-react';
import type { VisualTheme } from '../types/accessibility';
import {
  applyThemeToCustomSvg,
  clearAllCustomAacSymbols,
  deleteCustomAacSymbol,
  getCustomAacSymbolsSnapshot,
  importCustomSvgFiles,
  subscribeCustomAacSymbols,
  updateCustomAacKeyword,
  type CustomAacSymbol,
} from '../utils/customAacStore';

interface CustomSvgPackPanelProps {
  theme: VisualTheme;
  onImportedAny?: () => void;
}

function CustomSvgThumb({
  symbol,
  theme,
  onRename,
  onDelete,
}: {
  symbol: CustomAacSymbol;
  theme: VisualTheme;
  onRename: (id: string, keyword: string) => void;
  onDelete: (id: string) => void;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [draftKeyword, setDraftKeyword] = useState(symbol.keyword);

  useEffect(() => {
    setDraftKeyword(symbol.keyword);
  }, [symbol.keyword]);

  useEffect(() => {
    const themed = applyThemeToCustomSvg(symbol.sanitizedSvg, theme);
    const blob = new Blob([themed], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [symbol.sanitizedSvg, theme]);

  return (
    <div
      className="p-2.5 rounded-[16px] border flex items-center gap-2.5"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div
        className="w-11 h-11 rounded-[12px] p-1.5 flex items-center justify-center shrink-0 border"
        style={{
          backgroundColor: theme === 'high-contrast' ? '#000000' : 'var(--bg-subtle)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {blobUrl && (
          <img
            src={blobUrl}
            alt={`Τοπικό σύμβολο SVG: ${symbol.keyword}`}
            className="w-8 h-8 object-contain select-none"
          />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <label htmlFor={`custom-svg-kw-${symbol.id}`} className="sr-only">
          Λέξη-κλειδί για το σύμβολο {symbol.filename}
        </label>
        <input
          id={`custom-svg-kw-${symbol.id}`}
          type="text"
          value={draftKeyword}
          onChange={(e) => setDraftKeyword(e.target.value)}
          onBlur={() => {
            if (draftKeyword.trim() && draftKeyword.trim() !== symbol.keyword) {
              onRename(symbol.id, draftKeyword);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              (e.target as HTMLInputElement).blur();
            }
          }}
          className="w-full min-h-[36px] px-2.5 rounded-lg text-xs font-bold focus:outline-none border"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
          placeholder="Λέξη-κλειδί..."
        />
        <div
          className="text-[11px] truncate px-1 pt-0.5"
          style={{ color: 'var(--text-muted)' }}
          title={symbol.filename}
        >
          {symbol.filename}
        </div>
      </div>

      <button
        type="button"
        onClick={() => onDelete(symbol.id)}
        aria-label={`Διαγραφή συμβόλου ${symbol.keyword}`}
        className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          color: 'var(--text-secondary)',
        }}
      >
        <Trash2 className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function CustomSvgPackPanel({ theme, onImportedAny }: CustomSvgPackPanelProps) {
  const symbols = useSyncExternalStore(
    subscribeCustomAacSymbols,
    getCustomAacSymbolsSnapshot,
    getCustomAacSymbolsSnapshot
  );
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'ok' | 'warn';
    text: string;
  } | null>(null);

  const handleFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    setImporting(true);
    setStatusMessage(null);
    try {
      const res = await importCustomSvgFiles(files);
      const totalSaved = res.addedCount + res.updatedCount;
      if (totalSaved > 0) {
        onImportedAny?.();
        const parts: string[] = [];
        if (res.addedCount > 0) parts.push(`Προστέθηκαν ${res.addedCount} σύμβολα SVG`);
        if (res.updatedCount > 0) parts.push(`ενημερώθηκαν ${res.updatedCount}`);
        if (res.skippedCount > 0) parts.push(`παραλείφθηκαν ${res.skippedCount}`);
        setStatusMessage({
          kind: res.skippedCount > 0 ? 'warn' : 'ok',
          text: `${parts.join(' · ')}. Αποθηκεύτηκαν τοπικά στον browser.`,
        });
      } else {
        setStatusMessage({
          kind: 'warn',
          text:
            res.skippedReasons[0] ||
            'Δεν βρέθηκαν έγκυρα αρχεία .svg για εισαγωγή (όριο 512 KB ανά αρχείο).',
        });
      }
    } finally {
      setImporting(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  return (
    <div
      className="p-4 rounded-[20px] space-y-3 border"
      style={{
        backgroundColor: 'var(--bg-subtle)',
        borderColor: isDragging ? 'var(--accent-primary)' : 'var(--border-hairline)',
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        void handleFiles(e.dataTransfer.files);
      }}
    >
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="space-y-0.5">
          <div
            className="text-xs font-extrabold uppercase tracking-wide"
            style={{ color: 'var(--brand-ink)' }}
          >
            Τοπικό πακέτο .svg ({symbols.length})
          </div>
          <p className="text-xs leading-snug" style={{ color: 'var(--text-secondary)' }}>
            Επίλεξε ή σύρε πολλά αρχεία <strong>.svg</strong> μαζί (π.χ. Mulberry ή δικά σου).
            Λειτουργούν 100% τοπικά χωρίς AI tokens.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept=".svg,image/svg+xml"
            multiple
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => inputRef.current?.click()}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-full text-xs font-extrabold cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{importing ? 'Εισαγωγή...' : 'Προσθήκη αρχείων .svg'}</span>
          </button>

          {symbols.length > 0 && (
            <button
              type="button"
              onClick={() => {
                void clearAllCustomAacSymbols();
                setStatusMessage({
                  kind: 'ok',
                  text: 'Διαγράφηκαν όλα τα τοπικά σύμβολα SVG.',
                });
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-full text-xs font-bold cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-secondary)',
              }}
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Καθαρισμός</span>
            </button>
          )}
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="px-3.5 py-2.5 rounded-[14px] text-xs font-bold flex items-center gap-2"
          style={{
            backgroundColor:
              statusMessage.kind === 'ok' ? 'var(--tile-guide-bg)' : 'var(--tile-todo-bg)',
            color:
              statusMessage.kind === 'ok' ? 'var(--tile-guide-sub)' : 'var(--tile-todo-sub)',
          }}
        >
          {statusMessage.kind === 'ok' ? (
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {symbols.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
          {symbols.map((sym) => (
            <CustomSvgThumb
              key={sym.id}
              symbol={sym}
              theme={theme}
              onRename={(id, kw) => void updateCustomAacKeyword(id, kw)}
              onDelete={(id) => void deleteCustomAacSymbol(id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
