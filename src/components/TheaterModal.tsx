import {Download, ExternalLink, FileText, FlaskConical, PlayCircle, X} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {useEffect} from 'react';
import type {TheaterSession} from '../lib/types';

interface TheaterModalProps {
  session: TheaterSession | null;
  onClose: () => void;
}

export function TheaterModal({session, onClose}: TheaterModalProps) {
  useEffect(() => {
    if (!session) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session, onClose]);

  const Icon =
    session?.kind === 'pdf'
      ? FileText
      : session?.kind === 'test'
        ? FlaskConical
        : PlayCircle;

  return (
    <AnimatePresence>
      {session && (
        <motion.div
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.2}}
          className="fixed inset-0 z-50 flex flex-col bg-[#07090F]/95 backdrop-blur-lg"
        >
          {/* Studio Header */}
          <div className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-[#0B0E18]/90 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-blue-400">
                <Icon className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate font-display text-sm font-semibold text-white sm:text-base">
                  {session.title}
                </h2>
                {session.subtitle && (
                  <p className="truncate font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    {session.subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {session.downloadUrl && (
                <a
                  href={session.downloadUrl}
                  download
                  className="inline-flex h-9 items-center gap-2 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download PDF</span>
                </a>
              )}
              <a
                href={session.url}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 sm:inline-flex whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Full Tab</span>
              </a>
              <motion.button
                type="button"
                whileTap={{scale: 0.94}}
                onClick={onClose}
                aria-label="Exit Studio"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20 whitespace-nowrap"
              >
                <X className="h-4 w-4" />
                <span>Close</span>
              </motion.button>
            </div>
          </div>

          {/* Embedded Upstream Player / Quiz / PDF Studio */}
          <motion.div
            initial={{opacity: 0, scale: 0.99}}
            animate={{opacity: 1, scale: 1}}
            exit={{opacity: 0, scale: 0.99}}
            transition={{duration: 0.2}}
            className="relative flex-1 bg-black"
          >
            <iframe
              key={session.url}
              src={session.url}
              title={session.title}
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
