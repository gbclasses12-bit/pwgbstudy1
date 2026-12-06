import {ArrowRight, Loader2, Search, X} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {useEffect, useRef, useState} from 'react';
import {getBatchKey, searchBatches} from '../lib/api';
import type {BatchItem} from '../lib/types';

interface CommandSearchProps {
  open: boolean;
  onClose: () => void;
  onSelectBatch: (batchId: string) => void;
}

export function CommandSearch({open, onClose, onSelectBatch}: CommandSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<BatchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (!q) {
      setResults([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const debounce = setTimeout(async () => {
      try {
        const res = await searchBatches(q, 1);
        if (!cancelled) {
          setResults(res.data || []);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      clearTimeout(debounce);
    };
  }, [query, open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.16}}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-16 backdrop-blur-md sm:pt-24"
          onClick={onClose}
        >
          <motion.div
            initial={{opacity: 0, scale: 0.97, y: -10}}
            animate={{opacity: 1, scale: 1, y: 0}}
            exit={{opacity: 0, scale: 0.97, y: -8}}
            transition={{duration: 0.18, ease: [0.22, 1, 0.36, 1]}}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-[var(--gb-border)] px-4 py-3.5">
              <Search className="h-5 w-5 shrink-0 text-[var(--gb-accent)]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any batch, Lakshya, Arjuna, Yakeen, Prayas..."
                className="w-full bg-transparent text-base text-[var(--gb-text)] placeholder:text-[var(--gb-muted)] focus:outline-none"
              />
              {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--gb-muted)]" />}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close search"
                className="rounded-lg p-1.5 text-[var(--gb-muted)] transition-colors hover:bg-[var(--gb-surface-alt)] hover:text-[var(--gb-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-3">
              {!query.trim() ? (
                <div className="px-3 py-8 text-center">
                  <p className="text-sm font-medium text-[var(--gb-text)]">Type to search GB STUDY batches</p>
                  <p className="mt-1 text-xs text-[var(--gb-muted)]">
                    Try JEE, NEET, Class 11, Class 12, Foundation, UPSC, or a specific batch name.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {['Lakshya', 'Arjuna', 'Yakeen', 'Prayas', 'Udaan'].map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setQuery(term)}
                        className="rounded-lg border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 py-1.5 text-xs font-medium text-[var(--gb-text)] transition-colors hover:border-[var(--gb-accent)]"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              ) : results.length === 0 && !loading ? (
                <div className="px-3 py-10 text-center text-sm text-[var(--gb-muted)]">
                  No batches matched “{query}”.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {results.slice(0, 10).map((batch) => {
                    const id = getBatchKey(batch);
                    return (
                      <button
                        key={batch._id}
                        type="button"
                        onClick={() => {
                          onSelectBatch(id);
                          onClose();
                        }}
                        className="group flex w-full items-center gap-3.5 rounded-xl border border-transparent p-2.5 text-left transition-colors hover:border-[var(--gb-border)] hover:bg-[var(--gb-surface-alt)]"
                      >
                        <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-[var(--gb-surface-alt)]">
                          {batch.batchImage ? (
                            <img
                              src={batch.batchImage}
                              alt={batch.batchName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center font-display text-xs font-bold text-[var(--gb-muted)]">
                              GB
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-[var(--gb-text)]">
                            {batch.batchName}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[var(--gb-muted)]">
                            {[batch.BatchType, batch.language, batch.byName].filter(Boolean).join(' · ') || 'Batch Program'}
                          </p>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-[var(--gb-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--gb-accent)]" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
