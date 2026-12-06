import {
  ArrowRight,
  BookOpen,
  Compass,
  Play,
  Send,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {motion} from 'motion/react';
import {useEffect, useState} from 'react';
import {BatchCard} from '../components/BatchCard';
import {getAllBatches, getBatchKey, getLeaderboard} from '../lib/api';
import type {BatchItem, LeaderboardEntry, UserProfile, WatchHistoryEntry} from '../lib/types';

interface StudyHubPageProps {
  user: UserProfile | null;
  enrolledBatches: BatchItem[];
  enrolledIds: Set<string>;
  history: WatchHistoryEntry[];
  onNavigate: (path: string) => void;
  onOpenBatch: (batchId: string) => void;
  onOpenWatchUrl: (title: string, subtitle: string, url: string) => void;
  onToggleEnroll: (batch: BatchItem, nextEnrolled: boolean) => Promise<void>;
}

export function StudyHubPage({
  user,
  enrolledBatches,
  enrolledIds,
  history,
  onNavigate,
  onOpenBatch,
  onOpenWatchUrl,
  onToggleEnroll,
}: StudyHubPageProps) {
  const [featured, setFeatured] = useState<BatchItem[]>([]);
  const [loadingFeatured, setLoadingFeatured] = useState(true);
  const [topLeaders, setTopLeaders] = useState<LeaderboardEntry[]>([]);
  const [totalParticipants, setTotalParticipants] = useState<number>(0);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [batchesRes, lbRes] = await Promise.allSettled([getAllBatches(1), getLeaderboard()]);
        if (!active) return;
        if (batchesRes.status === 'fulfilled') {
          setFeatured((batchesRes.value.data || []).slice(0, 6));
        }
        if (lbRes.status === 'fulfilled') {
          setTopLeaders((lbRes.value.leaders || []).slice(0, 3));
          setTotalParticipants(lbRes.value.totalParticipants || 0);
        }
      } finally {
        if (active) setLoadingFeatured(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-12 pb-20 md:pb-12">
      {/* Architectural Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)] shadow-sm">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="relative z-10 flex flex-col justify-between p-6 sm:p-10 lg:col-span-7">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--gb-accent)]">
                GB STUDY · ACADEMIC ATELIER
              </p>
              <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-[var(--gb-text)] sm:text-5xl sm:leading-[1.08]">
                Every lecture, DPP quiz, and note in one kinetic studio.
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--gb-muted)] sm:text-base">
                Welcome back{user?.name ? `, ${user.name}` : ''}. Stream HD classes in distraction-free Cinema Mode,
                solve interactive chapter DPPs, and review class PDFs without friction.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <motion.button
                  type="button"
                  whileHover={{scale: 1.02}}
                  whileTap={{scale: 0.97}}
                  onClick={() => onNavigate('/study/batches')}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--gb-accent)] px-5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition-colors hover:opacity-95 whitespace-nowrap"
                >
                  <Compass className="h-4 w-4" />
                  <span>Explore Batches</span>
                </motion.button>

                {enrolledBatches.length > 0 && (
                  <motion.button
                    type="button"
                    whileHover={{scale: 1.02}}
                    whileTap={{scale: 0.97}}
                    onClick={() => onNavigate('/study/mybatches')}
                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-5 text-sm font-semibold text-[var(--gb-text)] transition-colors hover:border-[var(--gb-accent)]/50 whitespace-nowrap"
                  >
                    <BookOpen className="h-4 w-4 text-[var(--gb-accent)]" />
                    <span>My Batches ({enrolledBatches.length})</span>
                  </motion.button>
                )}

                <a
                  href="https://t.me/GBFreestudy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-sky-500/25 bg-sky-500/10 px-4 text-sm font-semibold text-sky-600 transition-colors hover:bg-sky-500/15 dark:text-sky-400 whitespace-nowrap"
                >
                  <Send className="h-4 w-4" />
                  <span>@GBFreestudy</span>
                </a>
              </div>
            </div>

            {/* Single-line Crisp Stats Strip */}
            <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-[var(--gb-border)] pt-5">
              <div>
                <div className="font-mono text-xl font-bold text-[var(--gb-text)] tabular-nums">
                  {enrolledBatches.length}
                </div>
                <div className="text-xs text-[var(--gb-muted)]">Enrolled Batches</div>
              </div>
              <div>
                <div className="font-mono text-xl font-bold text-[var(--gb-text)] tabular-nums">
                  {history.length}
                </div>
                <div className="text-xs text-[var(--gb-muted)]">Recent Sessions</div>
              </div>
              <div>
                <div className="font-mono text-xl font-bold text-amber-500 tabular-nums">
                  {totalParticipants > 0 ? totalParticipants.toLocaleString('en-IN') : 'Live'}
                </div>
                <div className="text-xs text-[var(--gb-muted)]">Active Scholars</div>
              </div>
            </div>
          </div>

          <div className="relative h-64 w-full overflow-hidden sm:h-80 lg:col-span-5 lg:h-full lg:min-h-[380px]">
            <img
              src="/src/assets/images/hero_study_atelier_1795780027175.jpg"
              alt="GB STUDY desk and architectural learning studio"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--gb-surface)] via-transparent to-transparent lg:bg-gradient-to-r lg:from-[var(--gb-surface)] lg:via-transparent" />
          </div>
        </div>
      </section>

      {/* Continue Learning (if history exists) */}
      {history.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--gb-muted)]">
                Resume Session
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[var(--gb-text)]">
                Continue Learning
              </h2>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {history.slice(0, 3).map((item, idx) => (
              <motion.button
                key={item.id}
                type="button"
                initial={{opacity: 0, y: 10}}
                animate={{opacity: 1, y: 0}}
                transition={{delay: idx * 0.05}}
                whileHover={{y: -3}}
                onClick={() => onOpenWatchUrl(item.title, `${item.batchName} · ${item.subjectName}`, item.launchUrl)}
                className="group flex items-center gap-3.5 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-3.5 text-left transition-colors hover:border-[var(--gb-accent)]/50"
              >
                <div className="relative flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--gb-surface-alt)]">
                  {item.thumbnail ? (
                    <img src={item.thumbnail} alt={item.title} className="h-full w-full object-cover" />
                  ) : (
                    <Play className="h-5 w-5 text-[var(--gb-accent)]" />
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white opacity-90 transition-opacity group-hover:bg-black/50">
                    <Play className="h-5 w-5 fill-current" />
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--gb-accent)]">
                    {item.subjectName}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-sm font-semibold text-[var(--gb-text)]">
                    {item.title}
                  </p>
                  <p className="mt-1 truncate text-xs text-[var(--gb-muted)]">{item.batchName}</p>
                </div>
              </motion.button>
            ))}
          </div>
        </section>
      )}

      {/* Enrolled Batches */}
      {enrolledBatches.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--gb-muted)]">
                Your Active Desk
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[var(--gb-text)]">
                My Enrolled Batches
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/study/mybatches')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--gb-accent)] hover:underline whitespace-nowrap"
            >
              <span>View all</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {enrolledBatches.slice(0, 3).map((batch, idx) => (
              <BatchCard
                key={batch._id}
                batch={batch}
                enrolled={true}
                index={idx}
                onOpen={onOpenBatch}
                onToggleEnroll={onToggleEnroll}
              />
            ))}
          </div>
        </section>
      )}

      {/* Featured Catalog */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--gb-muted)]">
              Curated Programs
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[var(--gb-text)]">
              Trending Batches
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/study/batches')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--gb-accent)] hover:underline whitespace-nowrap"
          >
            <span>Browse catalog</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {loadingFeatured ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((n) => (
              <div
                key={n}
                className="h-72 animate-pulse rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)]"
              />
            ))}
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((batch, idx) => {
              const key = getBatchKey(batch);
              return (
                <BatchCard
                  key={batch._id}
                  batch={batch}
                  enrolled={enrolledIds.has(key)}
                  index={idx}
                  onOpen={onOpenBatch}
                  onToggleEnroll={onToggleEnroll}
                />
              );
            })}
          </div>
        )}
      </section>

      {/* XP Podium Spotlight & Telegram Strip */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-6 lg:col-span-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-500">
                Season Standings
              </p>
              <h3 className="mt-1 font-display text-xl font-bold text-[var(--gb-text)]">
                Top XP Scholars
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/study/leaderboard')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--gb-text)] transition-colors hover:border-[var(--gb-accent)] whitespace-nowrap"
            >
              <Trophy className="h-3.5 w-3.5 text-amber-500" />
              <span>Full Board</span>
            </button>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {topLeaders.length > 0 ? (
              topLeaders.map((leader) => (
                <div
                  key={leader._id}
                  className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-amber-500 tabular-nums">
                      #{leader.rank}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--gb-muted)] tabular-nums">
                      Lv.{leader.level}
                    </span>
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-[var(--gb-text)]">{leader.name}</p>
                  <p className="mt-0.5 font-mono text-xs font-medium text-[var(--gb-accent)] tabular-nums">
                    {leader.xp.toLocaleString('en-IN')} XP
                  </p>
                </div>
              ))
            ) : (
              <div className="col-span-3 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-4 text-sm text-[var(--gb-muted)]">
                Solve lectures, DPPs, and tests to climb the live GB STUDY XP rankings.
              </div>
            )}
          </div>
        </div>

        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-6 lg:col-span-5">
          <div className="flex items-start gap-4">
            <img
              src="/assets/aistudio/GB_STUDY_84f9063c.jpeg"
              alt="GB STUDY Community"
              className="h-14 w-14 shrink-0 rounded-xl border border-[var(--gb-border)] object-cover"
            />
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-sky-500">
                Official Channel
              </p>
              <h3 className="mt-1 font-display text-xl font-bold text-[var(--gb-text)]">
                Join GB STUDY Telegram
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--gb-muted)]">
                Get instant batch alerts, daily study updates, and community announcements at @GBFreestudy.
              </p>
            </div>
          </div>
          <div className="mt-5 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--gb-muted)]">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              t.me/GBFreestudy
            </span>
            <a
              href="https://t.me/GBFreestudy"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-sky-500 whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Join Channel</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
