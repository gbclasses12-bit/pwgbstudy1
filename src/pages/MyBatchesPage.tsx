import {BookMarked, Compass} from 'lucide-react';
import {BatchCard} from '../components/BatchCard';
import {getBatchKey} from '../lib/api';
import type {BatchItem} from '../lib/types';

interface MyBatchesPageProps {
  enrolledBatches: BatchItem[];
  onNavigate: (path: string) => void;
  onOpenBatch: (batchId: string) => void;
  onToggleEnroll: (batch: BatchItem, nextEnrolled: boolean) => Promise<void>;
}

export function MyBatchesPage({
  enrolledBatches,
  onNavigate,
  onOpenBatch,
  onToggleEnroll,
}: MyBatchesPageProps) {
  return (
    <div className="space-y-8 pb-20 md:pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--gb-border)] pb-6">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--gb-accent)]">
            Personal Library
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-[var(--gb-text)]">
            My Batches
          </h1>
          <p className="mt-1 text-sm text-[var(--gb-muted)]">
            Quick access to all batches you saved or enrolled into.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/study/batches')}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-4 text-sm font-semibold text-[var(--gb-text)] transition-colors hover:border-[var(--gb-accent)]/50 whitespace-nowrap"
        >
          <Compass className="h-4 w-4 text-[var(--gb-accent)]" />
          <span>Find More Batches</span>
        </button>
      </div>

      {enrolledBatches.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--gb-border)] bg-[var(--gb-surface)] px-6 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] text-[var(--gb-accent)]">
            <BookMarked className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-display text-xl font-bold text-[var(--gb-text)]">
            No enrolled batches yet
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-[var(--gb-muted)]">
            Browse the GB STUDY catalog and save any batch to pin its subjects, live classes, and DPPs here.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/study/batches')}
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--gb-accent)] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-95 whitespace-nowrap"
          >
            <Compass className="h-4 w-4" />
            <span>Explore Catalog</span>
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {enrolledBatches.map((batch, idx) => (
            <BatchCard
              key={getBatchKey(batch)}
              batch={batch}
              enrolled={true}
              index={idx}
              onOpen={onOpenBatch}
              onToggleEnroll={onToggleEnroll}
            />
          ))}
        </div>
      )}
    </div>
  );
}
