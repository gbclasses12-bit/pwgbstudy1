import {ArrowUpRight, BookmarkCheck, BookmarkPlus, Calendar, Sparkles} from 'lucide-react';
import {motion} from 'motion/react';
import {useState} from 'react';
import {getBatchKey} from '../lib/api';
import type {BatchItem} from '../lib/types';

interface BatchCardProps {
  batch: BatchItem;
  enrolled?: boolean;
  onOpen: (batchId: string) => void;
  onToggleEnroll?: (batch: BatchItem, nextEnrolled: boolean) => Promise<void> | void;
  index?: number;
}

function formatDateLabel(raw?: string): string {
  if (!raw) return 'Active Cohort';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return dt.toLocaleDateString('en-IN', {month: 'short', year: 'numeric'});
}

export function BatchCard({batch, enrolled = false, onOpen, onToggleEnroll, index = 0}: BatchCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const id = getBatchKey(batch);

  const handleEnrollClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onToggleEnroll || busy) return;
    setBusy(true);
    try {
      await onToggleEnroll(batch, !enrolled);
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.article
      initial={{opacity: 0, y: 14}}
      animate={{opacity: 1, y: 0}}
      transition={{duration: 0.28, delay: Math.min(index * 0.035, 0.25), ease: [0.22, 1, 0.36, 1]}}
      whileHover={{y: -4}}
      onClick={() => onOpen(id)}
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] shadow-xs transition-shadow hover:border-[var(--gb-accent)]/40 hover:shadow-xl hover:shadow-blue-950/10 dark:hover:shadow-black/40"
    >
      {/* Thumbnail Banner */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[var(--gb-surface-alt)]">
        {batch.batchImage && !imgFailed ? (
          <img
            src={batch.batchImage}
            alt={batch.batchName}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full flex-col justify-between bg-gradient-to-br from-blue-600/20 via-indigo-600/15 to-amber-500/15 p-5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--gb-accent)]">
                GB STUDY
              </span>
              <Sparkles className="h-4 w-4 text-amber-500" />
            </div>
            <p className="line-clamp-2 font-display text-lg font-bold text-[var(--gb-text)]">
              {batch.batchName}
            </p>
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent opacity-60 transition-opacity group-hover:opacity-75" />

        {onToggleEnroll && (
          <button
            type="button"
            disabled={busy}
            onClick={handleEnrollClick}
            aria-label={enrolled ? 'Remove from My Batches' : 'Save to My Batches'}
            className={`absolute right-3 top-3 inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold backdrop-blur-md transition-colors whitespace-nowrap ${
              enrolled
                ? 'border-emerald-400/50 bg-emerald-500/90 text-white'
                : 'border-white/25 bg-black/55 text-white hover:bg-black/80'
            }`}
          >
            {enrolled ? <BookmarkCheck className="h-3.5 w-3.5" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
            <span>{enrolled ? 'Enrolled' : 'Save'}</span>
          </button>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
        <div>
          <div className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--gb-muted)]">
            {[batch.BatchType, batch.language].filter(Boolean).join(' · ') || 'Complete Program'}
          </div>
          <h3 className="mt-1.5 line-clamp-2 font-display text-base font-bold leading-snug text-[var(--gb-text)] transition-colors group-hover:text-[var(--gb-accent)] sm:text-[17px]">
            {batch.batchName}
          </h3>
          {batch.byName && (
            <p className="mt-1.5 line-clamp-1 text-xs text-[var(--gb-muted)]">{batch.byName}</p>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--gb-border)] pt-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-mono text-[var(--gb-muted)] tabular-nums">
            <Calendar className="h-3.5 w-3.5 text-[var(--gb-accent)]" />
            {formatDateLabel(batch.startDate)}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-[var(--gb-accent)] whitespace-nowrap">
            Open Studio
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>
      </div>
    </motion.article>
  );
}
