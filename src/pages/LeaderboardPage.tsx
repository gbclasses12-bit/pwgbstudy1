import {Award, Clock, Trophy, Users} from 'lucide-react';
import {motion} from 'motion/react';
import {useEffect, useState} from 'react';
import {getLeaderboard} from '../lib/api';
import type {LeaderboardEntry} from '../lib/types';

export function LeaderboardPage() {
  const [leaders, setLeaders] = useState<LeaderboardEntry[]>([]);
  const [daysLeft, setDaysLeft] = useState<number | null>(null);
  const [totalParticipants, setTotalParticipants] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await getLeaderboard();
        if (!active) return;
        setLeaders(res.leaders || []);
        if (typeof res.daysLeft === 'number') setDaysLeft(res.daysLeft);
        if (typeof res.totalParticipants === 'number') setTotalParticipants(res.totalParticipants);
      } catch {
        if (active) setLeaders([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const topThree = leaders.slice(0, 3);
  const rest = leaders.slice(3);

  return (
    <div className="space-y-8 pb-20 md:pb-12">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <img
              src="/assets/aistudio/GB_STUDY_84f9063c.jpeg"
              alt="GB STUDY Scholar Emblem"
              className="h-16 w-16 shrink-0 rounded-2xl border border-[var(--gb-border)] object-cover"
            />
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-500">
                Global Standings
              </p>
              <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[var(--gb-text)]">
                XP Leaderboard
              </h1>
              <p className="mt-1 text-sm text-[var(--gb-muted)]">
                Earn XP by watching lectures, solving DPP quizzes, and completing tests.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 border-t border-[var(--gb-border)] pt-4 md:border-t-0 md:pt-0">
            <div className="flex items-center gap-2.5">
              <Users className="h-4.5 w-4.5 text-[var(--gb-accent)]" />
              <div>
                <div className="font-mono text-base font-bold text-[var(--gb-text)] tabular-nums">
                  {totalParticipants > 0 ? totalParticipants.toLocaleString('en-IN') : '—'}
                </div>
                <div className="text-[11px] text-[var(--gb-muted)]">Scholars</div>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Clock className="h-4.5 w-4.5 text-amber-500" />
              <div>
                <div className="font-mono text-base font-bold text-[var(--gb-text)] tabular-nums">
                  {daysLeft !== null ? `${daysLeft}d` : 'Active'}
                </div>
                <div className="text-[11px] text-[var(--gb-muted)]">Season Left</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="space-y-3">
          {Array.from({length: 6}).map((_, i) => (
            <div
              key={i}
              className="h-16 animate-pulse rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)]"
            />
          ))}
        </div>
      ) : (
        <>
          {/* Top 3 Podium Cards */}
          {topThree.length > 0 && (
            <div className="grid gap-4 md:grid-cols-3">
              {topThree.map((entry, idx) => (
                <motion.div
                  key={entry._id}
                  initial={{opacity: 0, y: 12}}
                  animate={{opacity: 1, y: 0}}
                  transition={{delay: idx * 0.06}}
                  className={`relative overflow-hidden rounded-2xl border p-5 ${
                    idx === 0
                      ? 'border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-[var(--gb-surface)] to-[var(--gb-surface)]'
                      : 'border-[var(--gb-border)] bg-[var(--gb-surface)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-amber-500 tabular-nums">
                      <Trophy className="h-4 w-4" />#{entry.rank}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[var(--gb-muted)] tabular-nums">
                      Level {entry.level}
                    </span>
                  </div>
                  <h3 className="mt-4 truncate font-display text-lg font-bold text-[var(--gb-text)]">
                    {entry.name}
                  </h3>
                  <div className="mt-2 font-mono text-2xl font-extrabold text-[var(--gb-accent)] tabular-nums">
                    {entry.xp.toLocaleString('en-IN')} <span className="text-xs font-semibold">XP</span>
                  </div>
                </motion.div>
              ))}
            </div>
          )}

          {/* Standings List */}
          <div className="overflow-hidden rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)]">
            <div className="grid grid-cols-12 border-b border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-5 py-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--gb-muted)]">
              <div className="col-span-2 sm:col-span-1">Rank</div>
              <div className="col-span-6 sm:col-span-7">Scholar</div>
              <div className="col-span-2 text-right">Level</div>
              <div className="col-span-2 text-right">XP</div>
            </div>

            <div className="divide-y divide-[var(--gb-border)]">
              {rest.map((entry) => (
                <div
                  key={entry._id}
                  className="grid grid-cols-12 items-center px-5 py-3.5 text-sm transition-colors hover:bg-[var(--gb-surface-alt)]/60"
                >
                  <div className="col-span-2 font-mono font-bold text-[var(--gb-muted)] tabular-nums sm:col-span-1">
                    #{entry.rank}
                  </div>
                  <div className="col-span-6 flex items-center gap-3 pr-2 sm:col-span-7">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--gb-surface-alt)] font-display text-xs font-bold text-[var(--gb-accent)]">
                      <Award className="h-4 w-4" />
                    </div>
                    <span className="truncate font-medium text-[var(--gb-text)]">{entry.name}</span>
                  </div>
                  <div className="col-span-2 text-right font-mono text-xs text-[var(--gb-muted)] tabular-nums">
                    Lv.{entry.level}
                  </div>
                  <div className="col-span-2 text-right font-mono font-semibold text-[var(--gb-text)] tabular-nums">
                    {entry.xp.toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
