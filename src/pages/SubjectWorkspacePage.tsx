import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Download,
  Eye,
  FileText,
  FlaskConical,
  Play,
  Search,
  Video,
} from 'lucide-react';
import {motion} from 'motion/react';
import {useEffect, useMemo, useState} from 'react';
import {
  buildDppQuizLaunchUrl,
  buildLectureLaunchUrl,
  buildPdfViewerUrl,
  cleanLectureTitle,
  getBatchDetails,
  getDppQuizzes,
  getProgressMap,
  getSubjectTopics,
  getTopicContents,
  resolvePdfUrl,
  toggleProgressItem,
} from '../lib/api';
import type {
  AttachmentItem,
  DppQuizItem,
  TheaterSession,
  TopicContentItem,
  TopicItem,
  WatchHistoryEntry,
} from '../lib/types';

interface SubjectWorkspacePageProps {
  batchId: string;
  subjectId: string;
  onBack: () => void;
  onOpenTheater: (session: TheaterSession) => void;
  onRecordWatch: (entry: WatchHistoryEntry) => void;
}

type ContentTab = 'lectures' | 'notes' | 'dppQuiz' | 'dppNotes' | 'dppVideos';

export function SubjectWorkspacePage({
  batchId,
  subjectId,
  onBack,
  onOpenTheater,
  onRecordWatch,
}: SubjectWorkspacePageProps) {
  const [batchName, setBatchName] = useState('Batch');
  const [subjectName, setSubjectName] = useState('Subject');
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [topicFilter, setTopicFilter] = useState('');
  const [selectedTopic, setSelectedTopic] = useState<TopicItem | null>(null);
  const [loadingTopics, setLoadingTopics] = useState(true);

  const [activeTab, setActiveTab] = useState<ContentTab>('lectures');
  const [lectures, setLectures] = useState<TopicContentItem[]>([]);
  const [notes, setNotes] = useState<TopicContentItem[]>([]);
  const [dppQuizzes, setDppQuizzes] = useState<DppQuizItem[]>([]);
  const [dppNotes, setDppNotes] = useState<TopicContentItem[]>([]);
  const [dppVideos, setDppVideos] = useState<TopicContentItem[]>([]);
  const [loadingContent, setLoadingContent] = useState(false);

  const [progress, setProgress] = useState<Record<string, boolean>>({});
  const [pdfBusyKey, setPdfBusyKey] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingTopics(true);

    Promise.allSettled([
      getBatchDetails(batchId),
      getSubjectTopics(batchId, subjectId, 1),
      getProgressMap(),
    ]).then(([bRes, tRes, pRes]) => {
      if (!active) return;
      if (bRes.status === 'fulfilled' && bRes.value.data) {
        setBatchName(bRes.value.data.batchName || bRes.value.data.name || 'Batch');
        const foundSubj = bRes.value.data.subjects?.find((s) => s._id === subjectId);
        if (foundSubj) setSubjectName(foundSubj.subject);
      }
      if (tRes.status === 'fulfilled') {
        const list = tRes.value.data || [];
        setTopics(list);
        if (list.length > 0) {
          setSelectedTopic(list[0]);
        }
      }
      if (pRes.status === 'fulfilled') {
        setProgress(pRes.value);
      }
      setLoadingTopics(false);
    });

    return () => {
      active = false;
    };
  }, [batchId, subjectId]);

  useEffect(() => {
    if (!selectedTopic) return;
    let active = true;
    setLoadingContent(true);
    setPdfError(null);

    Promise.allSettled([
      getTopicContents(batchId, subjectId, selectedTopic.slug, 'videos', 1),
      getTopicContents(batchId, subjectId, selectedTopic.slug, 'notes', 1),
      getDppQuizzes(batchId, subjectId, selectedTopic.slug, 1, 30),
      getTopicContents(batchId, subjectId, selectedTopic.slug, 'DppNotes', 1),
      getTopicContents(batchId, subjectId, selectedTopic.slug, 'DppVideos', 1),
    ]).then(([vRes, nRes, qRes, dnRes, dvRes]) => {
      if (!active) return;
      setLectures(vRes.status === 'fulfilled' ? vRes.value.data || [] : []);
      setNotes(nRes.status === 'fulfilled' ? nRes.value.data || [] : []);
      setDppQuizzes(qRes.status === 'fulfilled' ? qRes.value.data || [] : []);
      setDppNotes(dnRes.status === 'fulfilled' ? dnRes.value.data || [] : []);
      setDppVideos(dvRes.status === 'fulfilled' ? dvRes.value.data || [] : []);
      setLoadingContent(false);
    });

    return () => {
      active = false;
    };
  }, [batchId, subjectId, selectedTopic]);

  const filteredTopics = useMemo(() => {
    const q = topicFilter.trim().toLowerCase();
    if (!q) return topics;
    return topics.filter((t) => t.name.toLowerCase().includes(q));
  }, [topics, topicFilter]);

  const handleToggleProgress = async (itemId: string) => {
    const next = !progress[itemId];
    setProgress((prev) => ({...prev, [itemId]: next}));
    try {
      await toggleProgressItem(itemId, next);
    } catch {
      setProgress((prev) => ({...prev, [itemId]: !next}));
    }
  };

  const handlePlayVideo = (item: TopicContentItem, isDpp = false) => {
    if (!selectedTopic) return;
    const title = cleanLectureTitle(item.topic || item.videoDetails?.name);
    const launchUrl = buildLectureLaunchUrl({
      batchId,
      subjectId,
      childId: item._id,
      subjectSlug: selectedTopic.slug,
      chapterId: selectedTopic._id,
      title,
      urlType: item.urlType,
      tag: item.tag,
    });

    onRecordWatch({
      id: item._id,
      title,
      batchId,
      batchName,
      subjectId,
      subjectName,
      topicSlug: selectedTopic.slug,
      launchUrl,
      thumbnail: item.videoDetails?.image,
      duration: item.videoDetails?.duration,
      watchedAt: Date.now(),
    });

    onOpenTheater({
      kind: 'video',
      title,
      subtitle: `${subjectName} · ${selectedTopic.name}${isDpp ? ' · DPP Solution' : ''}`,
      url: launchUrl,
    });
  };

  const handleOpenPdf = async (
    contentItem: TopicContentItem,
    att: AttachmentItem,
    download = false,
  ) => {
    if (!selectedTopic) return;
    const busyKey = `${contentItem._id}-${att._id}-${download ? 'dl' : 'view'}`;
    setPdfBusyKey(busyKey);
    setPdfError(null);
    try {
      const rawPdfUrl = await resolvePdfUrl({
        batchId,
        subjectId,
        pdfId: contentItem._id,
        attachmentId: att._id,
        tagId: selectedTopic.slug,
        directBaseUrl: att.baseUrl,
        directKey: att.key,
        directUrl: att.url,
      });
      const fileName = att.name || `${cleanLectureTitle(contentItem.topic)}.pdf`;
      if (download) {
        const dlUrl = buildPdfViewerUrl(rawPdfUrl, true, fileName);
        const link = document.createElement('a');
        link.href = dlUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
      } else {
        onOpenTheater({
          kind: 'pdf',
          title: cleanLectureTitle(att.name || contentItem.topic),
          subtitle: `${subjectName} · ${selectedTopic.name}`,
          url: buildPdfViewerUrl(rawPdfUrl),
          downloadUrl: buildPdfViewerUrl(rawPdfUrl, true, fileName),
        });
      }
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Unable to open PDF');
    } finally {
      setPdfBusyKey(null);
    }
  };

  const contentTabs: Array<{id: ContentTab; label: string; count: number}> = [
    {id: 'lectures', label: 'Lectures', count: lectures.length},
    {id: 'notes', label: 'Class Notes', count: notes.length},
    {id: 'dppQuiz', label: 'DPP Quizzes', count: dppQuizzes.length},
    {id: 'dppNotes', label: 'DPP PDFs', count: dppNotes.length},
    {id: 'dppVideos', label: 'DPP Videos', count: dppVideos.length},
  ];

  const renderVideoDeck = (items: TopicContentItem[], isDpp = false) => {
    if (items.length === 0) {
      return (
        <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-10 text-center text-sm text-[var(--gb-muted)]">
          No {isDpp ? 'DPP solution videos' : 'lectures'} available in this chapter yet.
        </div>
      );
    }

    return (
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((item, idx) => {
          const title = cleanLectureTitle(item.topic || item.videoDetails?.name);
          const done = Boolean(progress[item._id]);
          const thumb = item.videoDetails?.image;
          const duration = item.videoDetails?.duration;
          const teacherNames = (item.teachers || [])
            .map((t) => t.name || [t.firstName, t.lastName].filter(Boolean).join(' '))
            .filter(Boolean)
            .join(', ');

          return (
            <motion.div
              key={item._id}
              initial={{opacity: 0, y: 8}}
              animate={{opacity: 1, y: 0}}
              transition={{delay: Math.min(idx * 0.03, 0.2)}}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] transition-colors hover:border-[var(--gb-accent)]/50"
            >
              <button
                type="button"
                onClick={() => handlePlayVideo(item, isDpp)}
                className="relative aspect-video w-full overflow-hidden bg-[var(--gb-surface-alt)] text-left"
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Video className="h-8 w-8 text-[var(--gb-muted)]" />
                  </div>
                )}
                <div className="absolute inset-0 flex items-center justify-center bg-black/30 transition-colors group-hover:bg-black/45">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--gb-accent)] text-white shadow-lg transition-transform group-hover:scale-105">
                    <Play className="ml-0.5 h-5 w-5 fill-current" />
                  </span>
                </div>
                {duration && (
                  <span className="absolute bottom-2.5 right-2.5 rounded-lg bg-black/75 px-2 py-0.5 font-mono text-[11px] font-semibold text-white tabular-nums">
                    {duration}
                  </span>
                )}
              </button>

              <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                <div>
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--gb-accent)]">
                    {item.tag || (isDpp ? 'DPP VIDEO' : 'LECTURE')}
                  </div>
                  <h3 className="mt-1 line-clamp-2 font-display text-sm font-bold leading-snug text-[var(--gb-text)] sm:text-base">
                    {title}
                  </h3>
                  {teacherNames && (
                    <p className="mt-1 truncate text-xs text-[var(--gb-muted)]">{teacherNames}</p>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-[var(--gb-border)] pt-3">
                  <button
                    type="button"
                    onClick={() => handleToggleProgress(item._id)}
                    className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      done ? 'text-emerald-500' : 'text-[var(--gb-muted)] hover:text-[var(--gb-text)]'
                    }`}
                  >
                    {done ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
                    <span>{done ? 'Completed' : 'Mark Done'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePlayVideo(item, isDpp)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gb-accent)] px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    <span>Watch</span>
                  </button>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    );
  };

  const renderNotesDeck = (items: TopicContentItem[], emptyLabel: string) => {
    if (items.length === 0) {
      return (
        <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-10 text-center text-sm text-[var(--gb-muted)]">
          {emptyLabel}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {items.map((item) => {
          const hw = item.homeworkIds?.[0];
          const atts = hw?.attachmentIds || [];
          const title = cleanLectureTitle(item.topic || hw?.topic || 'Study Material');

          return (
            <div
              key={item._id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-[var(--gb-accent)]">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-bold text-[var(--gb-text)] sm:text-base">
                    {title}
                  </h3>
                  <p className="mt-0.5 font-mono text-[11px] text-[var(--gb-muted)]">
                    {atts.length} attachment{atts.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {atts.map((att) => {
                  const viewKey = `${item._id}-${att._id}-view`;
                  const dlKey = `${item._id}-${att._id}-dl`;
                  return (
                    <div key={att._id} className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={pdfBusyKey === viewKey}
                        onClick={() => handleOpenPdf(item, att, false)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--gb-accent)] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{pdfBusyKey === viewKey ? 'Opening...' : 'View PDF'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={pdfBusyKey === dlKey}
                        onClick={() => handleOpenPdf(item, att, true)}
                        aria-label="Download PDF"
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] transition-colors hover:border-[var(--gb-accent)] disabled:opacity-50 whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderDppQuizzes = () => {
    if (dppQuizzes.length === 0) {
      return (
        <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-10 text-center text-sm text-[var(--gb-muted)]">
          No interactive DPP quizzes found in this chapter.
        </div>
      );
    }

    return (
      <div className="grid gap-4 md:grid-cols-2">
        {dppQuizzes.map((entry, idx) => {
          const details = entry.dppQuizDetails;
          const test = details?.test || entry.test;
          if (!test) return null;

          return (
            <div
              key={`${test._id}-${idx}`}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5"
            >
              <div>
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-500">
                  Interactive DPP Quiz
                </div>
                <h3 className="mt-1.5 font-display text-base font-bold text-[var(--gb-text)]">
                  {test.name}
                </h3>
                <div className="mt-2 flex flex-wrap gap-4 font-mono text-xs text-[var(--gb-muted)] tabular-nums">
                  {test.totalQuestions ? <span>{test.totalQuestions} Qs</span> : null}
                  {test.totalMarks ? <span>{test.totalMarks} Marks</span> : null}
                  {test.maxDuration ? <span>{test.maxDuration} Min</span> : null}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onOpenTheater({
                      kind: 'test',
                      title: test.name,
                      subtitle: `${subjectName} · ${selectedTopic?.name || 'DPP Quiz'}`,
                      url: buildDppQuizLaunchUrl({
                        batchId,
                        testId: test._id,
                        testName: test.name,
                        scheduleId: details?.scheduleId,
                        contentId: details?.contentId,
                        durMin: test.maxDuration,
                        batchName,
                      }),
                    })
                  }
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-amber-500 px-4 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span>{details?.tag || 'Attempt DPP Quiz'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-20 md:pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--gb-border)] pb-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3.5 text-xs font-semibold text-[var(--gb-text)] hover:border-[var(--gb-accent)]/50 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--gb-accent)]">
              {batchName}
            </p>
            <h1 className="font-display text-2xl font-extrabold text-[var(--gb-text)]">
              {subjectName}
            </h1>
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Chapters Sidebar */}
        <aside className="lg:col-span-4">
          <div className="sticky top-20 overflow-hidden rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)]">
            <div className="border-b border-[var(--gb-border)] p-3.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--gb-muted)]" />
                <input
                  value={topicFilter}
                  onChange={(e) => setTopicFilter(e.target.value)}
                  placeholder="Filter chapters..."
                  className="h-9 w-full rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] pl-9 pr-3 text-xs text-[var(--gb-text)] placeholder:text-[var(--gb-muted)] focus:border-[var(--gb-accent)] focus:outline-none"
                />
              </div>
            </div>

            <div className="max-h-[420px] space-y-1 overflow-y-auto p-2.5 lg:max-h-[65vh]">
              {loadingTopics ? (
                Array.from({length: 5}).map((_, i) => (
                  <div key={i} className="h-14 animate-pulse rounded-xl bg-[var(--gb-surface-alt)]" />
                ))
              ) : filteredTopics.length === 0 ? (
                <p className="p-4 text-center text-xs text-[var(--gb-muted)]">No chapters found.</p>
              ) : (
                filteredTopics.map((topic) => {
                  const selected = selectedTopic?._id === topic._id;
                  return (
                    <button
                      key={topic._id}
                      type="button"
                      onClick={() => setSelectedTopic(topic)}
                      className={`w-full rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                        selected
                          ? 'bg-[var(--gb-accent)] text-white shadow-xs'
                          : 'text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]'
                      }`}
                    >
                      <p className="line-clamp-1 text-sm font-semibold">{topic.name}</p>
                      <p
                        className={`mt-0.5 font-mono text-[11px] tabular-nums ${
                          selected ? 'text-white/80' : 'text-[var(--gb-muted)]'
                        }`}
                      >
                        {topic.videos} Lectures · {topic.notes} Notes · {topic.exercises} Exercises
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        {/* Chapter Content Deck */}
        <section className="space-y-5 lg:col-span-8">
          {/* Selected Chapter Title + Segmented Content Tabs */}
          <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 sm:p-5">
            <h2 className="font-display text-lg font-bold text-[var(--gb-text)] sm:text-xl">
              {selectedTopic ? selectedTopic.name : 'Select a chapter'}
            </h2>

            <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1">
              {contentTabs.map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`relative shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'text-white'
                        : 'border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] text-[var(--gb-muted)] hover:text-[var(--gb-text)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="subject-content-tab"
                        transition={{type: 'spring', stiffness: 450, damping: 35}}
                        className="absolute inset-0 rounded-xl bg-[var(--gb-accent)]"
                      />
                    )}
                    <span className="relative z-10 font-mono tabular-nums">
                      {t.label} ({t.count})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {pdfError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-400">
              {pdfError}
            </div>
          )}

          {loadingContent ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-56 animate-pulse rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)]"
                />
              ))}
            </div>
          ) : (
            <>
              {activeTab === 'lectures' && renderVideoDeck(lectures, false)}
              {activeTab === 'notes' &&
                renderNotesDeck(notes, 'No class notes attached to this chapter yet.')}
              {activeTab === 'dppQuiz' && renderDppQuizzes()}
              {activeTab === 'dppNotes' &&
                renderNotesDeck(dppNotes, 'No DPP PDF sheets uploaded in this chapter yet.')}
              {activeTab === 'dppVideos' && renderVideoDeck(dppVideos, true)}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
