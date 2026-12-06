import {BookMarked, Compass, LayoutGrid, Moon, Search, Send, Sun, Trophy} from 'lucide-react';
import {motion} from 'motion/react';

export type NavRouteKey = 'hub' | 'batches' | 'mybatches' | 'leaderboard';

interface NavbarProps {
  activeRoute: NavRouteKey;
  onNavigate: (path: string) => void;
  onOpenSearch: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

const NAV_ITEMS: Array<{key: NavRouteKey; label: string; href: string; icon: typeof LayoutGrid}> = [
  {key: 'hub', label: 'Study Hub', href: '/study', icon: LayoutGrid},
  {key: 'batches', label: 'All Batches', href: '/study/batches', icon: Compass},
  {key: 'mybatches', label: 'My Batches', href: '/study/mybatches', icon: BookMarked},
  {key: 'leaderboard', label: 'Leaderboard', href: '/study/leaderboard', icon: Trophy},
];

export function Navbar({activeRoute, onNavigate, onOpenSearch, theme, onToggleTheme}: NavbarProps) {
  return (
    <>
      <header className="sticky top-0 z-40 h-16 border-b border-[var(--gb-border)] bg-[var(--gb-bg)]/85 backdrop-blur-xl transition-colors">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Left Zone: Brand Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('/study')}
            className="group flex shrink-0 items-center gap-3 text-left focus:outline-none"
          >
            <motion.div
              whileHover={{scale: 1.05, rotate: -2}}
              whileTap={{scale: 0.96}}
              className="relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] shadow-sm"
            >
              <img src="/assets/aistudio/GB_STUDY_84f9063c.jpeg" alt="GB STUDY" className="h-full w-full object-cover" />
            </motion.div>
            <div className="flex flex-col">
              <span className="font-display text-lg font-bold tracking-tight text-[var(--gb-text)] whitespace-nowrap">
                GB STUDY
              </span>
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[var(--gb-muted)] whitespace-nowrap">
                Atelier Edition
              </span>
            </div>
          </button>

          {/* Center Zone: Primary Navigation */}
          <nav aria-label="Primary Navigation" className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const isActive = activeRoute === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onNavigate(item.href)}
                  className={`relative rounded-xl px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? 'text-[var(--gb-text)]'
                      : 'text-[var(--gb-muted)] hover:text-[var(--gb-text)]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{type: 'spring', stiffness: 420, damping: 34}}
                      className="absolute inset-0 rounded-xl bg-[var(--gb-surface)] border border-[var(--gb-border)] shadow-xs"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2">
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </span>
                </button>
              );
            })}
            <a
              href="https://t.me/GBFreestudy"
              target="_blank"
              rel="noopener noreferrer"
              className="ml-1 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium text-sky-600 transition-colors hover:bg-sky-500/10 dark:text-sky-400 whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              Telegram
            </a>
          </nav>

          {/* Right Zone: Search + Theme Toggle */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex h-10 items-center gap-2.5 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3.5 text-sm text-[var(--gb-muted)] transition-colors hover:border-[var(--gb-accent)]/50 hover:text-[var(--gb-text)] whitespace-nowrap"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Search batches</span>
              <kbd className="hidden rounded-md border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--gb-muted)] lg:inline">
                ⌘K
              </kbd>
            </button>

            <motion.button
              type="button"
              whileTap={{scale: 0.92}}
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] text-[var(--gb-text)] transition-colors hover:border-[var(--gb-accent)]/50"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-700" />}
            </motion.button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-40 flex h-14 items-center justify-around border-t border-[var(--gb-border)] bg-[var(--gb-surface)]/95 px-2 backdrop-blur-xl md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeRoute === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onNavigate(item.href)}
              className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                isActive ? 'text-[var(--gb-accent)]' : 'text-[var(--gb-muted)]'
              }`}
            >
              <item.icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <a
          href="https://t.me/GBFreestudy"
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium text-sky-500 whitespace-nowrap"
        >
          <Send className="h-4 w-4" />
          <span>Telegram</span>
        </a>
      </nav>
    </>
  );
}
