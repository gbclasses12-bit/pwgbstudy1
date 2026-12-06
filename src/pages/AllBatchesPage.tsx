import {ChevronLeft, ChevronRight, Search, X} from 'lucide-react';
import {motion} from 'motion/react';
import {useEffect, useState} from 'react';
import {BatchCard} from '../components/BatchCard';
import {getAllBatches, getBatchKey, searchBatches} from '../lib/api';
import type {BatchItem} from '../lib/types';

interface AllBatchesPageProps {
  enrolledIds: Set<string>;
  onOpenBatch: (batchId: string) => void;
  onToggleEnroll: (batch: BatchItem, nextEnrolled: boolean) => Promise<void>;
}

const QUICK_TRACKS = ['All', 'Lakshya', 'Arjuna', 'Yakeen', 'Prayas', 'Udaan', 'Foundation'];

export function AllBatchesPage({enrolledIds, onOpenBatch, onToggleEnroll}: AllBatchesPageProps) {
  const [query, setQuery] = useState('');
  const [activeTrack, setActiveTrack] = useState('All');
  const [page, setPage] = useState(1);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);

  const effectiveQuery = query.trim() || (activeTrack !== 'All' ? activeTrack : '');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = effectiveQuery
          ? await searchBatches(effectiveQuery, page)
          : await getAllBatches(page);
        if (cancelled) return;
        setBatches(res.data || []);
        setTotalPages(Math.max(1, Number(res.totalPages) || 1));
        setTotalItems(Number(res.totalItems) || (res.data || []).length);
      } catch {
        if (!cancelled) setBatches([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [effectiveQuery, page]);

  const handleTrackSelect = (track: string) => {
    setActiveTrack(track);
    setQuery('');
    setPage(1);
  };

  return (
    <div className="space-y-8 pb-20 md:pb-12">
      {/* Banner Header */}
      <section className="relative overflow-hidden rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)]">
        <div className="grid items-center gap-6 lg:grid-cols-12">
          <div className="p-6 sm:p-8 lg:col-span-8">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--gb-accent)]">
              Batch Catalog
            </p>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[var(--gb-text)] sm:text-4xl">
              Explore All GB STUDY Batches
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-[var(--gb-muted)]">
              Search live cohorts across JEE, NEET, Foundation, Boards, and UPSC. Every lecture, note, DPP quiz, and
              test opens directly inside your studio.
            </p>

            {/* Search + Track Filter */}
            <div className="mt-6 space-y-3">
              <div className="relative max-w-xl">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[var(--gb-muted)]" />
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by batch name, exam, class, or target year..."
                  className="h-11 w-full rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] pl-10 pr-10 text-sm text-[var(--gb-text)] placeholder:text-[var(--gb-muted)] focus:border-[var(--gb-accent)] focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setPage(1);
                    }}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--gb-muted)] hover:text-[var(--gb-text)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_TRACKS.map((track) => {
                  const selected = !query.trim() && activeTrack === track;
                  return (
                    <button
                      key={track}
                      type="button"
                      onClick={() => handleTrackSelect(track)}
                      className={`relative rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        selected
                          ? 'text-white'
                          : 'border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] text-[var(--gb-muted)] hover:text-[var(--gb-text)]'
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="track-filter-pill"
                          transition={{type: 'spring', stiffness: 450, damping: 35}}
                          className="absolute inset-0 rounded-xl bg-[var(--gb-accent)]"
                        />
                      )}
                      <span className="relative z-10">{track}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="hidden h-full min-h-[220px] lg:col-span-4 lg:block">
            <img
              src="/src/assets/images/banner_science_streams_1795780026717.jpg"
              alt="Science and mathematics curriculum streams"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Meta Count */}
      <div className="flex items-center justify-between text-xs text-[var(--gb-muted)]">
        <span className="font-mono tabular-nums">
          {loading ? 'Loading catalog...' : `${totalItems.toLocaleString('en-IN')} batches available`}
        </span>
        <span className="font-mono tabular-nums">
          Page {page} of {totalPages}
        </span>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({length: 6}).map((_, i) => (
            <div
              key={i}
              className="h-72 animate-pulse rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)]"
            />
          ))}
        </div>
      ) : batches.length === 0 ? (
        <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-12 text-center">
          <p className="font-display text-lg font-bold text-[var(--gb-text)]">No batches found</p>
          <p className="mt-1 text-sm text-[var(--gb-muted)]">
            Try clearing your filter or searching with a shorter keyword.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {batches.map((batch, idx) => (
            <BatchCard
              key={batch._id}
              batch={batch}
              enrolled={enrolledIds.has(getBatchKey(batch))}
              index={idx}
              onOpen={onOpenBatch}
              onToggleEnroll={onToggleEnroll}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-4 text-sm font-medium text-[var(--gb-text)] disabled:opacity-40 whitespace-nowrap"
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </button>
          <span className="font-mono text-xs font-semibold text-[var(--gb-muted)] tabular-nums">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-4 text-sm font-medium text-[var(--gb-text)] disabled:opacity-40 whitespace-nowrap"
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      <p className="pt-1 text-center font-mono text-xs font-bold uppercase tracking-[0.16em] text-[var(--gb-muted)]">
        POWERED BY GB STUDY
      </p>
    </div>
  );
}
