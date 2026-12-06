import {AnimatePresence, motion, MotionConfig} from 'motion/react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {CommandSearch} from './components/CommandSearch';
import {Navbar, type NavRouteKey} from './components/Navbar';
import {TheaterModal} from './components/TheaterModal';
import {enrollBatch, getAboutMe, getBatchKey, unenrollBatch} from './lib/api';
import {getStoredTheme, getWatchHistory, pushWatchHistory, setStoredTheme} from './lib/storage';
import type {BatchItem, TheaterSession, UserProfile, WatchHistoryEntry} from './lib/types';
import {AllBatchesPage} from './pages/AllBatchesPage';
import {BatchStudioPage} from './pages/BatchStudioPage';
import {LeaderboardPage} from './pages/LeaderboardPage';
import {MyBatchesPage} from './pages/MyBatchesPage';
import {StudyHubPage} from './pages/StudyHubPage';
import {SubjectWorkspacePage} from './pages/SubjectWorkspacePage';

interface ParsedRoute {
  navKey: NavRouteKey;
  view: 'hub' | 'batches' | 'mybatches' | 'leaderboard' | 'batch' | 'subject';
  batchId?: string;
  subjectId?: string;
}

function parseRoute(pathname: string): ParsedRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';

  const subjMatch = clean.match(/^\/study\/batches\/([^/]+)\/subjects\/([^/]+)$/);
  if (subjMatch) {
    return {
      navKey: 'batches',
      view: 'subject',
      batchId: decodeURIComponent(subjMatch[1]),
      subjectId: decodeURIComponent(subjMatch[2]),
    };
  }

  const batchMatch = clean.match(/^\/(?:study\/)?batches\/([^/]+)$/);
  if (batchMatch) {
    return {
      navKey: 'batches',
      view: 'batch',
      batchId: decodeURIComponent(batchMatch[1]),
    };
  }

  if (clean === '/study/batches' || clean === '/batches') {
    return {navKey: 'batches', view: 'batches'};
  }
  if (clean === '/study/mybatches' || clean === '/my-batches') {
    return {navKey: 'mybatches', view: 'mybatches'};
  }
  if (clean === '/study/leaderboard' || clean === '/leaderboard') {
    return {navKey: 'leaderboard', view: 'leaderboard'};
  }

  return {navKey: 'hub', view: 'hub'};
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => getStoredTheme());
  const [searchOpen, setSearchOpen] = useState(false);
  const [theaterSession, setTheaterSession] = useState<TheaterSession | null>(null);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [enrolledBatches, setEnrolledBatches] = useState<BatchItem[]>([]);
  const [history, setHistory] = useState<WatchHistoryEntry[]>(() => getWatchHistory());

  useEffect(() => {
    setStoredTheme(theme);
  }, [theme]);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const me = await getAboutMe();
      setUser(me.user || null);
      setEnrolledBatches(Array.isArray(me.enrolledBatches) ? me.enrolledBatches : []);
    } catch {
      // Proxy creates guest session automatically on next call if needed
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
    }
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleToggleEnroll = useCallback(
    async (batch: BatchItem, nextEnrolled: boolean) => {
      const key = getBatchKey(batch);
      if (nextEnrolled) {
        await enrollBatch(key, batch.batchName);
        setEnrolledBatches((prev) => {
          if (prev.some((b) => getBatchKey(b) === key)) return prev;
          return [batch, ...prev];
        });
      } else {
        await unenrollBatch(key, batch.batchName);
        setEnrolledBatches((prev) => prev.filter((b) => getBatchKey(b) !== key));
      }
    },
    [],
  );

  const handleRecordWatch = useCallback((entry: WatchHistoryEntry) => {
    setHistory(pushWatchHistory(entry));
  }, []);

  const enrolledIds = useMemo(
    () => new Set(enrolledBatches.map((b) => getBatchKey(b))),
    [enrolledBatches],
  );

  const route = useMemo(() => parseRoute(pathname), [pathname]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[var(--gb-bg)] text-[var(--gb-text)] transition-colors duration-200">
        <Navbar
          activeRoute={route.navKey}
          onNavigate={navigate}
          onOpenSearch={() => setSearchOpen(true)}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        />

        <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={pathname}
              initial={{opacity: 0, y: 8}}
              animate={{opacity: 1, y: 0}}
              exit={{opacity: 0, y: -6}}
              transition={{duration: 0.18, ease: [0.22, 1, 0.36, 1]}}
            >
              {route.view === 'hub' && (
                <StudyHubPage
                  user={user}
                  enrolledBatches={enrolledBatches}
                  enrolledIds={enrolledIds}
                  history={history}
                  onNavigate={navigate}
                  onOpenBatch={(id) => navigate(`/study/batches/${encodeURIComponent(id)}`)}
                  onOpenWatchUrl={(title, subtitle, url) =>
                    setTheaterSession({kind: 'video', title, subtitle, url})
                  }
                  onToggleEnroll={handleToggleEnroll}
                />
              )}

              {route.view === 'batches' && (
                <AllBatchesPage
                  enrolledIds={enrolledIds}
                  onOpenBatch={(id) => navigate(`/study/batches/${encodeURIComponent(id)}`)}
                  onToggleEnroll={handleToggleEnroll}
                />
              )}

              {route.view === 'mybatches' && (
                <MyBatchesPage
                  enrolledBatches={enrolledBatches}
                  onNavigate={navigate}
                  onOpenBatch={(id) => navigate(`/study/batches/${encodeURIComponent(id)}`)}
                  onToggleEnroll={handleToggleEnroll}
                />
              )}

              {route.view === 'leaderboard' && <LeaderboardPage />}

              {route.view === 'batch' && route.batchId && (
                <BatchStudioPage
                  batchId={route.batchId}
                  enrolled={enrolledIds.has(route.batchId)}
                  onBack={() => navigate('/study/batches')}
                  onOpenSubject={(bid, sid) =>
                    navigate(
                      `/study/batches/${encodeURIComponent(bid)}/subjects/${encodeURIComponent(sid)}`,
                    )
                  }
                  onToggleEnroll={handleToggleEnroll}
                  onOpenTheater={setTheaterSession}
                />
              )}

              {route.view === 'subject' && route.batchId && route.subjectId && (
                <SubjectWorkspacePage
                  batchId={route.batchId}
                  subjectId={route.subjectId}
                  onBack={() => navigate(`/study/batches/${encodeURIComponent(route.batchId!)}`)}
                  onOpenTheater={setTheaterSession}
                  onRecordWatch={handleRecordWatch}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        <CommandSearch
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          onSelectBatch={(id) => navigate(`/study/batches/${encodeURIComponent(id)}`)}
        />

        <TheaterModal session={theaterSession} onClose={() => setTheaterSession(null)} />
      </div>
    </MotionConfig>
  );
}
