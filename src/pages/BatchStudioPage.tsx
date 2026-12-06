import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Calendar,
  FileText,
  FlaskConical,
  Play,
  Sparkles,
} from 'lucide-react';
import {motion} from 'motion/react';
import {useEffect, useState} from 'react';
import {
  buildLectureLaunchUrl,
  buildPdfViewerUrl,
  buildTestLaunchUrl,
  cleanLectureTitle,
  getBatchAnnouncements,
  getBatchDetails,
  getBatchTests,
  getKhazanaData,
  getTodaysSchedule,
  getWeeklySchedule,
} from '../lib/api';
import type {
  AnnouncementItem,
  BatchDetail,
  BatchItem,
  BatchTestItem,
  ScheduleItem,
  SubjectItem,
  TheaterSession,
} from '../lib/types';

interface BatchStudioPageProps {
  batchId: string;
  enrolled: boolean;
  onBack: () => void;
  onOpenSubject: (batchId: string, subjectId: string, subjectName?: string) => void;
  onToggleEnroll: (batch: BatchItem, nextEnrolled: boolean) => Promise<void>;
  onOpenTheater: (session: TheaterSession) => void;
}

type StudioTab = 'subjects' | 'schedule' | 'tests' | 'announcements' | 'khazana';

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getWeekAgoIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 6);
  return d.toISOString().slice(0, 10);
}

export function BatchStudioPage({
  batchId,
  enrolled,
  onBack,
  onOpenSubject,
  onToggleEnroll,
  onOpenTheater,
}: BatchStudioPageProps) {
  const [detail, setDetail] = useState<BatchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<StudioTab>('subjects');
  const [enrollBusy, setEnrollBusy] = useState(false);

  const [todayClasses, setTodayClasses] = useState<ScheduleItem[]>([]);
  const [weeklyClasses, setWeeklyClasses] = useState<ScheduleItem[]>([]);
  const [tests, setTests] = useState<BatchTestItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [khazanaSubjects, setKhazanaSubjects] = useState<Array<Record<string, unknown>>>([]);
  const [tabLoading, setTabLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setTab('subjects');
    (async () => {
      try {
        const res = await getBatchDetails(batchId);
        if (active) setDetail(res.data || null);
      } catch {
        if (active) setDetail(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [batchId]);

  useEffect(() => {
    if (!detail) return;
    let active = true;

    if (tab === 'schedule') {
      setTabLoading(true);
      Promise.allSettled([
        getTodaysSchedule(batchId),
        getWeeklySchedule(batchId, getWeekAgoIso(), getTodayIso(), 1),
      ]).then(([tRes, wRes]) => {
        if (!active) return;
        if (tRes.status === 'fulfilled') setTodayClasses(tRes.value.data || []);
        if (wRes.status === 'fulfilled') setWeeklyClasses(wRes.value.data || []);
        setTabLoading(false);
      });
    } else if (tab === 'tests') {
      setTabLoading(true);
      getBatchTests(batchId, 1)
        .then((res) => {
          if (active) setTests(res.data || res.tests || []);
        })
        .catch(() => {
          if (active) setTests([]);
        })
        .finally(() => {
          if (active) setTabLoading(false);
        });
    } else if (tab === 'announcements') {
      setTabLoading(true);
      getBatchAnnouncements(batchId, 1)
        .then((res) => {
          if (active) setAnnouncements(res.data || []);
        })
        .catch(() => {
          if (active) setAnnouncements([]);
        })
        .finally(() => {
          if (active) setTabLoading(false);
        });
    } else if (tab === 'khazana') {
      const pid = detail.khazanaProgramId || detail.programId;
      if (pid) {
        setTabLoading(true);
        getKhazanaData(pid)
          .then((res) => {
            if (!active) return;
            const list = (res.data || res.subjects || []) as Array<Record<string, unknown>>;
            setKhazanaSubjects(Array.isArray(list) ? list : []);
          })
          .catch(() => {
            if (active) setKhazanaSubjects([]);
          })
          .finally(() => {
            if (active) setTabLoading(false);
          });
      }
    }

    return () => {
      active = false;
    };
  }, [tab, batchId, detail]);

  if (loading) {
    return (
      <div className="space-y-6 pb-20 md:pb-12">
        <div className="h-56 animate-pulse rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)]" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-10 text-center">
        <h2 className="font-display text-xl font-bold text-[var(--gb-text)]">Batch unavailable</h2>
        <p className="mt-2 text-sm text-[var(--gb-muted)]">
          We couldn’t load details for this batch right now.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--gb-accent)] px-4 text-sm font-semibold text-white whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4" />
          Go Back
        </button>
      </div>
    );
  }

  const title = detail.batchName || detail.name || 'Batch Studio';
  const heroImage =
    detail.batchImage ||
    (detail.previewImage?.baseUrl && detail.previewImage?.key
      ? `${detail.previewImage.baseUrl}${detail.previewImage.key}`
      : undefined);
  const khazanaId = detail.khazanaProgramId || detail.programId;

  const tabs: Array<{id: StudioTab; label: string; icon: typeof BookOpen}> = [
    {id: 'subjects', label: `Subjects (${detail.subjects?.length || 0})`, icon: BookOpen},
    {id: 'schedule', label: 'Schedule', icon: Calendar},
    {id: 'tests', label: 'Tests & Series', icon: FlaskConical},
    {id: 'announcements', label: 'Notices', icon: Bell},
  ];
  if (khazanaId) {
    tabs.push({id: 'khazana', label: 'Khazana', icon: Sparkles});
  }

  const handleEnroll = async () => {
    if (enrollBusy) return;
    setEnrollBusy(true);
    try {
      await onToggleEnroll(
        {
          _id: detail._id,
          batchId: detail._id,
          batchName: title,
          batchImage: heroImage,
          byName: detail.byName,
          startDate: detail.startDate,
        },
        !enrolled,
      );
    } finally {
      setEnrollBusy(false);
    }
  };

  const launchScheduleClass = (item: ScheduleItem) => {
    const subjId =
      typeof item.subjectId === 'object' && item.subjectId
        ? item.subjectId._id || ''
        : typeof item.subjectId === 'string'
          ? item.subjectId
          : detail.subjects?.[0]?._id || '';
    const subjSlug = detail.subjects?.find((s) => s._id === subjId)?.slug || 'schedule';
    const url = buildLectureLaunchUrl({
      batchId,
      subjectId: subjId,
      childId: item._id,
      subjectSlug: subjSlug,
      title: item.topic || item.videoDetails?.name || 'Scheduled Class',
      urlType: item.urlType,
      tag: item.tag,
    });
    onOpenTheater({
      kind: 'video',
      title: cleanLectureTitle(item.topic || item.videoDetails?.name),
      subtitle: `${title} · ${item.subjectName || 'Live Schedule'}`,
      url,
    });
  };

  return (
    <div className="space-y-8 pb-20 md:pb-12">
      {/* Top Breadcrumb */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--gb-text)] transition-colors hover:border-[var(--gb-accent)]/50 whitespace-nowrap"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Batches</span>
      </button>

      {/* Batch Studio Hero */}
      <section className="overflow-hidden rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)]">
        <div className="grid items-center gap-6 p-6 sm:p-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--gb-accent)]">
              Batch Workspace
            </p>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--gb-text)] sm:text-4xl">
              {title}
            </h1>
            {detail.byName && <p className="text-sm text-[var(--gb-muted)]">{detail.byName}</p>}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <motion.button
                type="button"
                whileTap={{scale: 0.96}}
                disabled={enrollBusy}
                onClick={handleEnroll}
                className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                  enrolled
                    ? 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-500'
                    : 'bg-[var(--gb-accent)] text-white hover:opacity-95'
                }`}
              >
                {enrolled ? <BookmarkCheck className="h-4 w-4" /> : <BookmarkPlus className="h-4 w-4" />}
                <span>{enrolled ? 'Saved in My Batches' : 'Save to My Batches'}</span>
              </motion.button>

              {detail.batchPdfUrl && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenTheater({
                      kind: 'pdf',
                      title: `${title} · Brochure & Planner`,
                      subtitle: 'Batch Schedule PDF',
                      url: buildPdfViewerUrl(detail.batchPdfUrl!),
                      downloadUrl: buildPdfViewerUrl(detail.batchPdfUrl!, true, `${title}-planner.pdf`),
                    })
                  }
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-4 text-xs font-semibold text-[var(--gb-text)] transition-colors hover:border-[var(--gb-accent)] whitespace-nowrap"
                >
                  <FileText className="h-4 w-4 text-[var(--gb-accent)]" />
                  <span>Study Planner PDF</span>
                </button>
              )}
            </div>
          </div>

          {heroImage && (
            <div className="overflow-hidden rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] lg:col-span-4">
              <img src={heroImage} alt={title} className="aspect-[16/9] w-full object-cover" />
            </div>
          )}
        </div>

        {/* Segmented Studio Navigation */}
        <div className="flex gap-1.5 overflow-x-auto border-t border-[var(--gb-border)] bg-[var(--gb-surface-alt)]/60 px-4 py-3 sm:px-8">
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active ? 'text-white' : 'text-[var(--gb-muted)] hover:text-[var(--gb-text)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="batch-studio-tab"
                    transition={{type: 'spring', stiffness: 450, damping: 34}}
                    className="absolute inset-0 rounded-xl bg-[var(--gb-accent)]"
                  />
                )}
                <item.icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tab Content */}
      {tab === 'subjects' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(detail.subjects || []).map((subj: SubjectItem, idx: number) => {
            const iconUrl =
              subj.imageId?.baseUrl && subj.imageId?.key
                ? `${subj.imageId.baseUrl}${subj.imageId.key}`
                : null;
            return (
              <motion.button
                key={subj._id}
                type="button"
                initial={{opacity: 0, y: 10}}
                animate={{opacity: 1, y: 0}}
                transition={{delay: Math.min(idx * 0.04, 0.25)}}
                whileHover={{y: -3}}
                onClick={() => onOpenSubject(batchId, subj._id, subj.subject)}
                className="group flex items-center justify-between gap-4 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5 text-left transition-all hover:border-[var(--gb-accent)]/50 hover:shadow-lg"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)]">
                    {iconUrl ? (
                      <img src={iconUrl} alt={subj.subject} className="h-full w-full object-cover" />
                    ) : (
                      <BookOpen className="h-5 w-5 text-[var(--gb-accent)]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-base font-bold text-[var(--gb-text)] group-hover:text-[var(--gb-accent)]">
                      {subj.subject}
                    </h3>
                    <p className="mt-1 font-mono text-xs text-[var(--gb-muted)] tabular-nums">
                      {[
                        subj.tagCount ? `${subj.tagCount} chapters` : null,
                        subj.lectureCount ? `${subj.lectureCount} classes` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Open Chapters'}
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="h-4.5 w-4.5 shrink-0 text-[var(--gb-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--gb-accent)]" />
              </motion.button>
            );
          })}
        </div>
      )}

      {tab === 'schedule' && (
        <div className="space-y-6">
          {tabLoading ? (
            <div className="h-40 animate-pulse rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)]" />
          ) : (
            <>
              <div className="space-y-3">
                <h2 className="font-display text-lg font-bold text-[var(--gb-text)]">Today’s Classes</h2>
                {todayClasses.length === 0 ? (
                  <p className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-6 text-sm text-[var(--gb-muted)]">
                    No classes scheduled for today.
                  </p>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {todayClasses.map((item) => (
                      <button
                        key={item._id}
                        type="button"
                        onClick={() => launchScheduleClass(item)}
                        className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 text-left transition-colors hover:border-[var(--gb-accent)]/50"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--gb-accent)]">
                            {item.tag || item.status || 'SESSION'}
                          </div>
                          <p className="mt-1 line-clamp-2 text-sm font-semibold text-[var(--gb-text)]">
                            {cleanLectureTitle(item.topic || item.videoDetails?.name)}
                          </p>
                        </div>
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--gb-accent)] text-white">
                          <Play className="h-4 w-4 fill-current" />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h2 className="font-display text-lg font-bold text-[var(--gb-text)]">Past 7 Days Schedule</h2>
                {weeklyClasses.length === 0 ? (
                  <p className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-6 text-sm text-[var(--gb-muted)]">
                    No classes recorded in the past 7 days.
                  </p>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {weeklyClasses.map((item) => (
                      <button
                        key={item._id}
                        type="button"
                        onClick={() => launchScheduleClass(item)}
                        className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 text-left transition-colors hover:border-[var(--gb-accent)]/50"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] font-medium text-[var(--gb-muted)] tabular-nums">
                            {item.startTime ? new Date(item.startTime).toLocaleDateString('en-IN') : 'Class'}
                          </div>
                          <p className="mt-1 line-clamp-2 text-sm font-semibold text-[var(--gb-text)]">
                            {cleanLectureTitle(item.topic || item.videoDetails?.name)}
                          </p>
                        </div>
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] text-[var(--gb-accent)]">
                          <Play className="h-4 w-4 fill-current" />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'tests' && (
        <div className="space-y-3">
          {tabLoading ? (
            <div className="h-40 animate-pulse rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)]" />
          ) : tests.length === 0 ? (
            <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-10 text-center text-sm text-[var(--gb-muted)]">
              No tests published in this batch yet.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {tests.map((test) => (
                <div
                  key={test._id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5"
                >
                  <div>
                    <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-500">
                      {[test.type, test.testActivityStatus].filter(Boolean).join(' · ') || 'TEST SERIES'}
                    </div>
                    <h3 className="mt-1.5 font-display text-lg font-bold text-[var(--gb-text)]">
                      {test.name}
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-4 font-mono text-xs text-[var(--gb-muted)] tabular-nums">
                      {test.totalQuestions ? <span>{test.totalQuestions} Questions</span> : null}
                      {test.totalMarks ? <span>{test.totalMarks} Marks</span> : null}
                      {test.maxDuration ? <span>{test.maxDuration} Min</span> : null}
                    </div>
                  </div>
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenTheater({
                          kind: 'test',
                          title: test.name,
                          subtitle: `${title} · Test Studio`,
                          url: buildTestLaunchUrl({
                            batchId,
                            testId: test._id,
                            testName: test.name,
                            testSource: test.testSource || 'BATCH_TEST_SERIES',
                            durMin: test.maxDuration,
                            batchName: title,
                          }),
                        })
                      }
                      className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--gb-accent)] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 whitespace-nowrap"
                    >
                      <FlaskConical className="h-3.5 w-3.5" />
                      <span>{test.tag2 || 'Launch Test'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'announcements' && (
        <div className="space-y-3">
          {tabLoading ? (
            <div className="h-36 animate-pulse rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)]" />
          ) : announcements.length === 0 ? (
            <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-10 text-center text-sm text-[var(--gb-muted)]">
              No announcements posted yet.
            </div>
          ) : (
            announcements.map((item) => {
              const attUrl =
                item.attachment?.baseUrl && item.attachment?.key
                  ? `${item.attachment.baseUrl}${item.attachment.key}`
                  : null;
              return (
                <div
                  key={item._id}
                  className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5"
                >
                  <div className="font-mono text-[11px] text-[var(--gb-muted)] tabular-nums">
                    {item.createdAt ? new Date(item.createdAt).toLocaleString('en-IN') : 'Notice'}
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[var(--gb-text)]">
                    {item.announcement}
                  </p>
                  {attUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenTheater({
                          kind: 'pdf',
                          title: item.attachment?.name || 'Notice Attachment',
                          subtitle: title,
                          url: buildPdfViewerUrl(attUrl),
                          downloadUrl: buildPdfViewerUrl(attUrl, true, item.attachment?.name || 'notice.pdf'),
                        })
                      }
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--gb-accent)]"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>View Attachment</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'khazana' && (
        <div className="space-y-3">
          {tabLoading ? (
            <div className="h-36 animate-pulse rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)]" />
          ) : khazanaSubjects.length === 0 ? (
            <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-10 text-center text-sm text-[var(--gb-muted)]">
              Khazana repository modules are not attached to this batch.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {khazanaSubjects.map((kSubj, idx) => (
                <div
                  key={String(kSubj._id || idx)}
                  className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5"
                >
                  <div className="font-mono text-[11px] uppercase tracking-wider text-amber-500">
                    Khazana Archive
                  </div>
                  <h3 className="mt-1.5 font-display text-base font-bold text-[var(--gb-text)]">
                    {String(kSubj.name || kSubj.subject || 'Subject Module')}
                  </h3>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
