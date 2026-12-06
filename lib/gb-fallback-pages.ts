import {BRAND_NAME, CONTACT_SUPPORT_URL, ICON_LOCAL_PATH, TELEGRAM_URL, sanitizeRedirectPath} from './gb-hybrid.ts';

export const DEFAULT_UI_CSS_PATHS = [
  '/_next/static/css/a6fc798b75e96a95.css',
  '/_next/static/css/1c9a3b5e60622f3a.css',
  '/_next/static/css/89047ef4513a76fa.css',
];

export function isFallbackUiPath(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/study' ||
    pathname === '/study/batches' ||
    pathname === '/study/mybatches' ||
    pathname.startsWith('/study/batches/') ||
    pathname === '/watch' ||
    pathname === '/live' ||
    pathname.startsWith('/test/') ||
    pathname.startsWith('/practice-v2/test/') ||
    pathname === '/pdf-viewer' ||
    pathname === '/history' ||
    pathname === '/contact'
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderSidebar(activePath: string): string {
  const isStudy = activePath === '/' || activePath === '/study';
  const isBatches = activePath === '/study/batches' || activePath.startsWith('/study/batches/');
  const isMyBatches = activePath === '/study/mybatches';
  const isHistory = activePath === '/history';
  const isContact = activePath === '/contact';
  const itemCls = (active: boolean) =>
    `flex items-center text-foreground gap-3 px-4 py-3 rounded-lg cursor-pointer text-sm transition-colors duration-200 ${
      active ? 'bg-foreground/90 !text-background font-medium' : 'hover:bg-foreground/20'
    }`;

  return `<aside id="gb-sidebar" class="z-50 w-64 bg-background border-r shadow-md transform transition-transform duration-200 ease-in-out fixed top-0 left-0 -translate-x-full h-full xl:fixed xl:top-0 xl:left-0 xl:translate-x-0 xl:h-screen xl:z-40">
  <div class="p-4 border-b sticky top-0 bg-background z-10 flex items-center justify-between gap-2">
    <div class="flex items-center gap-3 min-w-0">
      <div class="w-10 h-10 rounded-lg dark:bg-foreground overflow-hidden shrink-0">
        <img alt="${escapeHtml(BRAND_NAME)} logo" width="40" height="40" class="w-full h-full object-cover" src="${ICON_LOCAL_PATH}"/>
      </div>
      <span class="font-semibold truncate">${escapeHtml(BRAND_NAME)}</span>
      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5 text-[#5a4bda] shrink-0"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"></path><path d="M22 10v6"></path><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"></path></svg>
    </div>
    <button type="button" id="gb-sidebar-close" class="xl:hidden p-1.5 rounded-md hover:bg-muted text-foreground" aria-label="Close sidebar">
      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
    </button>
  </div>
  <nav class="p-2 space-y-2 overflow-y-auto h-[calc(100vh-5rem)]">
    <a href="/study"><div class="${itemCls(isStudy)}"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5 flex-shrink-0 text-[#5a4bda]"><path d="M12 7v14"></path><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"></path></svg><span>Study</span></div></a>
    <a href="/study/batches"><div class="${itemCls(isBatches)}"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5 flex-shrink-0 text-[#5a4bda]"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"></path><path d="M20 3v4"></path><path d="M22 5h-4"></path><path d="M4 17v2"></path><path d="M5 18H3"></path></svg><span>Batches</span></div></a>
    <a href="/study/mybatches"><div class="${itemCls(isMyBatches)}"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5 flex-shrink-0 text-[#5a4bda]"><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"></path><path d="m6.08 9.5-3.5 1.6a1 1 0 0 0 0 1.81l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9a1 1 0 0 0 0-1.83l-3.5-1.59"></path><path d="m6.08 14.5-3.5 1.6a1 1 0 0 0 0 1.81l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9a1 1 0 0 0 0-1.83l-3.5-1.59"></path></svg><span>My Batches</span></div></a>
    <a href="/history"><div class="${itemCls(isHistory)}"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5 flex-shrink-0 text-[#5a4bda]"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><path d="M3 3v5h5"></path><path d="M12 7v5l4 2"></path></svg><span>History</span></div></a>
    <a href="${TELEGRAM_URL}" target="_blank" rel="noopener noreferrer"><div class="${itemCls(false)}"><svg viewBox="0 0 20 20" fill="none" class="w-5 h-5 flex-shrink-0" aria-hidden="true"><path d="M16.9 3.25 14.55 16c-.18.9-.68 1.12-1.38.7l-3.58-2.64-1.73 1.66c-.19.19-.35.35-.72.35l.26-3.65 6.64-6c.29-.26-.06-.4-.45-.14l-8.2 5.16-3.53-1.1c-.77-.24-.78-.77.16-1.14L15.82 3.9c.64-.24 1.2.15 1.08-.65Z" stroke="#5a4bda" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"></path></svg><span>Join Telegram</span></div></a>
    <a href="/contact"><div class="${itemCls(isContact)}"><svg viewBox="0 0 20 20" fill="none" class="w-5 h-5 flex-shrink-0" aria-hidden="true"><path d="M10 10.25a3.1 3.1 0 1 0 0-6.2 3.1 3.1 0 0 0 0 6.2Z" stroke="#5a4bda" stroke-width="1.35"></path><path d="M4.3 16.2c.55-2.6 2.55-4.15 5.7-4.15s5.15 1.55 5.7 4.15" stroke="#5a4bda" stroke-width="1.35" stroke-linecap="round"></path><path d="M3.15 3.6h2.1M14.75 3.6h2.1" stroke="#5a4bda" stroke-width="1.35" stroke-linecap="round"></path></svg><span>Contact Us</span></div></a>
    <button type="button" id="gb-logout-btn" class="w-full flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer text-sm transition-colors duration-200 hover:bg-muted text-red-500"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5 flex-shrink-0"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" x2="9" y1="12" y2="12"></line></svg><span>Logout</span></button>
  </nav>
</aside>
<div id="gb-sidebar-backdrop" class="fixed inset-0 bg-black/50 z-40 hidden xl:hidden"></div>`;
}

export function renderFallbackPageHtml(
  pathname: string,
  search: string,
  _cssPaths: string[] = DEFAULT_UI_CSS_PATHS,
): string {
  const isWatch = pathname === '/watch' || pathname === '/live';
  const isTest = pathname.startsWith('/test/') || pathname.startsWith('/practice-v2/test/');
  const title =
    pathname === '/live'
      ? `${BRAND_NAME} - Live`
      : isWatch
        ? `${BRAND_NAME} - Watch`
        : isTest
          ? `${BRAND_NAME} - Test & Quiz`
          : BRAND_NAME;

  // Complete self-contained CSS so UI renders cleanly even if UI_ORIGIN static CSS is completely unavailable
  const standaloneCss = `<style>
    :root {
      --bg: #ffffff;
      --fg: #09090b;
      --muted: #f4f4f5;
      --muted-fg: #71717a;
      --border: #e4e4e7;
      --card: #ffffff;
      --accent: #5a4bda;
    }
    html.dark {
      --bg: #09090b;
      --fg: #fafafa;
      --muted: #18181b;
      --muted-fg: #a1a1aa;
      --border: #27272a;
      --card: #111827;
      --accent: #5a4bda;
    }
    *, *::before, *::after { box-sizing: border-box; border-color: var(--border); }
    html, body { margin: 0; padding: 0; font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--fg); line-height: 1.5; }
    a { color: inherit; text-decoration: none; }
    button, input, select { font: inherit; color: inherit; }
    button { cursor: pointer; background: transparent; border: 0; }
    .bg-background { background-color: var(--bg); }
    .bg-background\\/80 { background-color: rgba(255,255,255,0.82); }
    html.dark .bg-background\\/80 { background-color: rgba(9,9,11,0.84); }
    .text-foreground { color: var(--fg); }
    .text-muted-foreground { color: var(--muted-fg); }
    .bg-muted { background-color: var(--muted); }
    .bg-muted\\/30 { background-color: rgba(128,128,140,0.08); }
    .bg-muted\\/40 { background-color: rgba(128,128,140,0.12); }
    .bg-muted\\/50 { background-color: rgba(128,128,140,0.15); }
    .bg-foreground\\/90 { background-color: var(--fg); }
    .!text-background { color: var(--bg) !important; }
    .bg-white { background-color: #ffffff; }
    html.dark .dark\\:bg-gray-900 { background-color: #111827; }
    html.dark .dark\\:bg-foreground { background-color: var(--fg); }
    html.dark .dark\\:border-gray-700 { border-color: #374151; }
    html.dark .dark\\:text-green-400 { color: #4ade80; }
    .bg-black { background-color: #000000; }
    .bg-black\\/50 { background-color: rgba(0,0,0,0.5); }
    .bg-black\\/75 { background-color: rgba(0,0,0,0.75); }
    .bg-black\\/90 { background-color: rgba(0,0,0,0.9); }
    .bg-white\\/5 { background-color: rgba(255,255,255,0.06); }
    .bg-white\\/10 { background-color: rgba(255,255,255,0.12); }
    .bg-\\[\\#5a4bda\\] { background-color: #5a4bda; }
    .bg-\\[\\#5a4bda\\]\\/10 { background-color: rgba(90,75,218,0.12); }
    .text-\\[\\#5a4bda\\] { color: #5a4bda; }
    .border-\\[\\#5a4bda\\] { border-color: #5a4bda; }
    .bg-green-500 { background-color: #22c55e; }
    .bg-green-600 { background-color: #16a34a; }
    .bg-green-500\\/10 { background-color: rgba(34,197,94,0.12); }
    .border-green-500\\/40 { border-color: rgba(34,197,94,0.45); }
    .text-green-600 { color: #16a34a; }
    .bg-red-600 { background-color: #dc2626; }
    .bg-yellow-400 { background-color: #facc15; }
    .bg-amber-500 { background-color: #f59e0b; }
    .bg-pink-500\\/80 { background-color: rgba(236,72,153,0.85); }
    .text-white { color: #ffffff; }
    .text-white\\/60 { color: rgba(255,255,255,0.65); }
    .text-white\\/70 { color: rgba(255,255,255,0.72); }
    .text-white\\/75 { color: rgba(255,255,255,0.78); }
    .text-white\\/80 { color: rgba(255,255,255,0.85); }
    .text-black { color: #000000; }
    .border { border: 1px solid var(--border); }
    .border-0 { border: 0; }
    .border-b { border-bottom: 1px solid var(--border); }
    .border-r { border-right: 1px solid var(--border); }
    .border-t { border-top: 1px solid var(--border); }
    .border-white\\/10 { border-color: rgba(255,255,255,0.12); }
    .border-white\\/20 { border-color: rgba(255,255,255,0.22); }
    .rounded { border-radius: 0.25rem; }
    .rounded-md { border-radius: 0.375rem; }
    .rounded-lg { border-radius: 0.5rem; }
    .rounded-xl { border-radius: 0.75rem; }
    .rounded-full { border-radius: 9999px; }
    .shadow-md { box-shadow: 0 4px 12px rgba(0,0,0,0.08); }
    .shadow-lg { box-shadow: 0 10px 24px rgba(0,0,0,0.14); }
    .shadow-2xl { box-shadow: 0 20px 50px rgba(0,0,0,0.35); }
    .flex { display: flex; }
    .inline-flex { display: inline-flex; }
    .grid { display: grid; }
    .block { display: block; }
    .hidden { display: none; }
    .flex-col { flex-direction: column; }
    .flex-wrap { flex-wrap: wrap; }
    .flex-1 { flex: 1 1 0%; }
    .flex-shrink-0, .shrink-0 { flex-shrink: 0; }
    .items-center { align-items: center; }
    .items-start { align-items: flex-start; }
    .justify-center { justify-content: center; }
    .justify-between { justify-content: space-between; }
    .justify-end { justify-content: flex-end; }
    .gap-1\\.5 { gap: 0.375rem; }
    .gap-2 { gap: 0.5rem; }
    .gap-3 { gap: 0.75rem; }
    .gap-4 { gap: 1rem; }
    .gap-5 { gap: 1.25rem; }
    .grid-cols-1 { grid-template-columns: repeat(1, minmax(0, 1fr)); }
    .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .p-1 { padding: 0.25rem; }
    .p-1\\.5 { padding: 0.375rem; }
    .p-2 { padding: 0.5rem; }
    .p-3 { padding: 0.75rem; }
    .p-4 { padding: 1rem; }
    .p-5 { padding: 1.25rem; }
    .p-6 { padding: 1.5rem; }
    .px-2 { padding-left: 0.5rem; padding-right: 0.5rem; }
    .px-3 { padding-left: 0.75rem; padding-right: 0.75rem; }
    .px-4 { padding-left: 1rem; padding-right: 1rem; }
    .px-5 { padding-left: 1.25rem; padding-right: 1.25rem; }
    .py-0\\.5 { padding-top: 0.125rem; padding-bottom: 0.125rem; }
    .py-1 { padding-top: 0.25rem; padding-bottom: 0.25rem; }
    .py-1\\.5 { padding-top: 0.375rem; padding-bottom: 0.375rem; }
    .py-2 { padding-top: 0.5rem; padding-bottom: 0.5rem; }
    .py-2\\.5 { padding-top: 0.625rem; padding-bottom: 0.625rem; }
    .py-3 { padding-top: 0.75rem; padding-bottom: 0.75rem; }
    .py-5 { padding-top: 1.25rem; padding-bottom: 1.25rem; }
    .py-6 { padding-top: 1.5rem; padding-bottom: 1.5rem; }
    .py-8 { padding-top: 2rem; padding-bottom: 2rem; }
    .py-10 { padding-top: 2.5rem; padding-bottom: 2.5rem; }
    .py-12 { padding-top: 3rem; padding-bottom: 3rem; }
    .pt-1 { padding-top: 0.25rem; }
    .pt-3 { padding-top: 0.75rem; }
    .pb-3 { padding-bottom: 0.75rem; }
    .mt-0\\.5 { margin-top: 0.125rem; }
    .mt-1 { margin-top: 0.25rem; }
    .mt-1\\.5 { margin-top: 0.375rem; }
    .mt-2 { margin-top: 0.5rem; }
    .mt-3 { margin-top: 0.75rem; }
    .mt-4 { margin-top: 1rem; }
    .mb-4 { margin-bottom: 1rem; }
    .mb-6 { margin-bottom: 1.5rem; }
    .mx-auto { margin-left: auto; margin-right: auto; }
    .space-y-1 > * + * { margin-top: 0.25rem; }
    .space-y-2 > * + * { margin-top: 0.5rem; }
    .space-y-3 > * + * { margin-top: 0.75rem; }
    .space-y-4 > * + * { margin-top: 1rem; }
    .space-y-5 > * + * { margin-top: 1.25rem; }
    .space-y-6 > * + * { margin-top: 1.5rem; }
    .w-5 { width: 1.25rem; } .h-5 { height: 1.25rem; }
    .w-6 { width: 1.5rem; } .h-6 { height: 1.5rem; }
    .w-8 { width: 2rem; } .h-8 { height: 2rem; }
    .w-9 { width: 2.25rem; } .h-9 { height: 2.25rem; }
    .w-10 { width: 2.5rem; } .h-10 { height: 2.5rem; }
    .w-12 { width: 3rem; } .h-12 { height: 3rem; }
    .w-28 { width: 7rem; } .h-16 { height: 4rem; }
    .h-24 { height: 6rem; } .h-28 { height: 7rem; } .h-40 { height: 10rem; }
    .w-64 { width: 16rem; }
    .w-full { width: 100%; }
    .h-full { height: 100%; }
    .h-screen { height: 100vh; }
    .h-\\[calc\\(100vh-5rem\\)\\] { height: calc(100vh - 5rem); }
    .h-\\[88vh\\] { height: 88vh; }
    .max-h-\\[75vh\\] { max-height: 75vh; }
    .max-h-\\[88vh\\] { max-height: 88vh; }
    .min-h-screen { min-height: 100vh; }
    .min-h-\\[85vh\\] { min-height: 85vh; }
    .min-w-0 { min-width: 0; }
    .max-w-xs { max-width: 20rem; }
    .max-w-3xl { max-width: 48rem; }
    .max-w-5xl { max-width: 64rem; }
    .max-w-full { max-width: 100%; }
    .container { width: 100%; max-width: 1280px; }
    .fixed { position: fixed; }
    .sticky { position: sticky; }
    .relative { position: relative; }
    .absolute { position: absolute; }
    .inset-0 { top: 0; right: 0; bottom: 0; left: 0; }
    .top-0 { top: 0; }
    .bottom-0 { bottom: 0; }
    .left-0 { left: 0; }
    .top-2 { top: 0.5rem; }
    .left-2 { left: 0.5rem; }
    .bottom-2 { bottom: 0.5rem; }
    .right-2 { right: 0.5rem; }
    .z-10 { z-index: 10; }
    .z-30 { z-index: 30; }
    .z-40 { z-index: 40; }
    .z-50 { z-index: 50; }
    .z-\\[100\\] { z-index: 100; }
    .overflow-hidden { overflow: hidden; }
    .overflow-x-hidden { overflow-x: hidden; }
    .overflow-y-auto { overflow-y: auto; }
    .-translate-x-full { transform: translateX(-100%); }
    .transition, .transition-all, .transition-colors, .transition-transform, .transition-shadow { transition: all 0.2s ease; }
    .backdrop-blur { backdrop-filter: blur(8px); }
    .aspect-video { aspect-ratio: 16 / 9; }
    .object-cover { object-fit: cover; }
    .object-contain { object-fit: contain; }
    .truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .line-clamp-2 { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .text-left { text-align: left; }
    .text-center { text-align: center; }
    .text-\\[11px\\] { font-size: 0.6875rem; }
    .text-xs { font-size: 0.75rem; }
    .text-sm { font-size: 0.875rem; }
    .text-base { font-size: 1rem; }
    .text-lg { font-size: 1.125rem; }
    .text-xl { font-size: 1.25rem; }
    .text-2xl { font-size: 1.5rem; }
    .font-medium { font-weight: 500; }
    .font-semibold { font-weight: 600; }
    .font-bold { font-weight: 700; }
    .uppercase { text-transform: uppercase; }
    .tracking-\\[0\\.16em\\] { letter-spacing: 0.16em; }
    .underline { text-decoration: underline; }
    .hover\\:underline:hover { text-decoration: underline; }
    .hover\\:opacity-90:hover { opacity: 0.9; }
    .hover\\:bg-muted:hover, .hover\\:bg-accent:hover, .hover\\:bg-muted\\/50:hover { background-color: var(--muted); }
    .hover\\:bg-foreground\\/20:hover { background-color: rgba(128,128,140,0.16); }
    .hover\\:bg-red-700:hover { background-color: #b91c1c; }
    .hover\\:bg-green-600:hover { background-color: #16a34a; }
    .hover\\:bg-green-700:hover { background-color: #15803d; }
    .hover\\:border-\\[\\#5a4bda\\]:hover { border-color: #5a4bda; }
    .hover\\:shadow-lg:hover { box-shadow: 0 10px 24px rgba(0,0,0,0.14); }
    @media (min-width: 640px) {
      .sm\\:p-4 { padding: 1rem; }
      .sm\\:p-6 { padding: 1.5rem; }
      .sm\\:px-2 { padding-left: 0.5rem; padding-right: 0.5rem; }
      .sm\\:w-64 { width: 16rem; }
      .sm\\:text-base { font-size: 1rem; }
      .sm\\:text-2xl { font-size: 1.5rem; }
      .sm\\:grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .sm\\:grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (min-width: 768px) {
      .md\\:flex-row { flex-direction: row; }
      .md\\:items-center { align-items: center; }
      .md\\:grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (min-width: 1024px) {
      .lg\\:grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (min-width: 1280px) {
      .xl\\:ml-64 { margin-left: 16rem; }
      .xl\\:translate-x-0 { transform: translateX(0); }
      .xl\\:hidden { display: none !important; }
      .xl\\:z-40 { z-index: 40; }
    }
    .skeleton-shimmer {
      background: linear-gradient(90deg, rgba(128,128,140,0.12) 25%, rgba(128,128,140,0.22) 50%, rgba(128,128,140,0.12) 75%);
      background-size: 200% 100%;
      animation: gbShimmer 1.3s infinite linear;
    }
    @keyframes gbShimmer { to { background-position: -200% 0; } }
    @keyframes gbFadeUp { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
    .gb-fade-up { animation: gbFadeUp 0.25s ease-out both; }
    .gb-tab-active { background: #5a4bda !important; color: #fff !important; border-color: #5a4bda !important; }
    .gb-spinner { width: 36px; height: 36px; border: 3px solid rgba(90,75,218,0.2); border-top-color: #5a4bda; border-radius: 9999px; animation: spin 0.8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>`;

  const themeInitScript = `<script>
    (function(){
      try {
        var t = localStorage.getItem('USER_THEME') || localStorage.getItem('GB_THEME');
        var dark = t === 'DARK' || t === 'dark' || (!t && (!window.matchMedia || window.matchMedia('(prefers-color-scheme: dark)').matches)) || (t === 'SYSTEM' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
        if (dark) document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
      } catch(e) { document.documentElement.classList.add('dark'); }
    })();
  </script>`;

  const clientAppScript = `
<script>
(function(){
  var ICON_LOCAL = ${JSON.stringify(ICON_LOCAL_PATH)};
  var TG_URL = ${JSON.stringify(TELEGRAM_URL)};
  var SUPPORT_URL = ${JSON.stringify(CONTACT_SUPPORT_URL)};
  var PATHNAME = ${JSON.stringify(pathname)};
  var SEARCH = ${JSON.stringify(search)};

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeGetStorage(k, fallback) {
    try { return localStorage.getItem(k) || fallback; } catch(e) { return fallback; }
  }
  function safeSetStorage(k, v) {
    try { localStorage.setItem(k, v); } catch(e) {}
  }

  function getEnrolled() {
    try {
      var arr = JSON.parse(safeGetStorage('enrolledBatches', '[]'));
      return Array.isArray(arr) ? arr : [];
    } catch(e) { return []; }
  }
  function setEnrolled(arr) {
    safeSetStorage('enrolledBatches', JSON.stringify(arr));
    try { window.dispatchEvent(new Event('batchesUpdated')); } catch(e) {}
  }

  function getHistory() {
    try {
      var arr = JSON.parse(safeGetStorage('watchHistory', '[]'));
      return Array.isArray(arr) ? arr : [];
    } catch(e) { return []; }
  }
  function addHistory(item) {
    try {
      var list = getHistory().filter(function(x){ return x && x.id !== item.id; });
      list.unshift(item);
      if (list.length > 50) list = list.slice(0, 50);
      safeSetStorage('watchHistory', JSON.stringify(list));
    } catch(e) {}
  }

  function formatDate(d) {
    if (!d) return '';
    try {
      var dt = new Date(d);
      if (isNaN(dt.getTime())) return String(d);
      return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch(e) { return ''; }
  }

  function formatDuration(sec) {
    var n = Number(sec);
    if (!Number.isFinite(n) || n <= 0) return '';
    var h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), s = Math.floor(n % 60);
    if (h > 0) return h + ':' + String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0');
    return m + ':' + String(s).padStart(2,'0');
  }

  function pdfViewHref(rawUrl) {
    if (!rawUrl) return '#';
    return '/api/pdf-viewer?url=' + encodeURIComponent(rawUrl);
  }
  function pdfDownloadHref(rawUrl, fileName) {
    if (!rawUrl) return '#';
    return '/api/pdf-viewer?url=' + encodeURIComponent(rawUrl) + '&download=1&name=' + encodeURIComponent((fileName || 'notes').replace(/[^a-zA-Z0-9._-]+/g, '_') + '.pdf');
  }

  function wireShell() {
    var sidebar = document.getElementById('gb-sidebar');
    var backdrop = document.getElementById('gb-sidebar-backdrop');
    var openBtn = document.getElementById('gb-menu-btn');
    var closeBtn = document.getElementById('gb-sidebar-close');
    function closeMenu() {
      if (sidebar) sidebar.classList.add('-translate-x-full');
      if (backdrop) backdrop.classList.add('hidden');
    }
    function openMenu() {
      if (sidebar) sidebar.classList.remove('-translate-x-full');
      if (backdrop) backdrop.classList.remove('hidden');
    }
    if (openBtn) openBtn.addEventListener('click', openMenu);
    if (closeBtn) closeBtn.addEventListener('click', closeMenu);
    if (backdrop) backdrop.addEventListener('click', closeMenu);

    var backBtn = document.getElementById('gb-back-btn');
    if (backBtn) {
      backBtn.addEventListener('click', function(){
        if (window.history.length > 1) window.history.back();
        else window.location.href = '/study/batches';
      });
    }

    var themeBtn = document.getElementById('gb-theme-btn');
    if (themeBtn) {
      themeBtn.addEventListener('click', function(){
        var isDark = document.documentElement.classList.contains('dark');
        if (isDark) {
          document.documentElement.classList.remove('dark');
          safeSetStorage('USER_THEME', 'LIGHT');
          safeSetStorage('GB_THEME', 'light');
        } else {
          document.documentElement.classList.add('dark');
          safeSetStorage('USER_THEME', 'DARK');
          safeSetStorage('GB_THEME', 'dark');
        }
      });
    }

    var logoutBtn = document.getElementById('gb-logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async function(){
        try {
          await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
        } catch(e) {}
        try { localStorage.removeItem('USER_DATA'); } catch(e) {}
        window.location.href = '/';
      });
    }
  }

  function toast(msg, isError) {
    var el = document.getElementById('gb-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'fixed bottom-4 right-4 z-[9999] px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium text-white ' + (isError ? 'bg-red-600' : 'bg-green-600');
    el.style.display = 'block';
    clearTimeout(window.__gbToastTimer);
    window.__gbToastTimer = setTimeout(function(){ el.style.display = 'none'; }, 3000);
  }

  function openPdfModal(title, rawUrl) {
    var modal = document.getElementById('gb-pdf-modal');
    if (!modal || !rawUrl) return;
    var viewerUrl = pdfViewHref(rawUrl);
    var dlUrl = pdfDownloadHref(rawUrl, title || 'notes');
    document.getElementById('gb-pdf-title').textContent = title || 'Document';
    document.getElementById('gb-pdf-frame').src = viewerUrl;
    var dl = document.getElementById('gb-pdf-download');
    dl.href = dlUrl;
    dl.setAttribute('download', (title || 'notes').replace(/[^a-zA-Z0-9._-]+/g, '_') + '.pdf');
    document.getElementById('gb-pdf-newtab').href = viewerUrl;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
  window.__gbOpenPdf = openPdfModal;

  function wireModals() {
    var pdfClose = document.getElementById('gb-pdf-close');
    var pdfModal = document.getElementById('gb-pdf-modal');
    if (pdfClose && pdfModal) {
      pdfClose.addEventListener('click', function(){
        pdfModal.classList.add('hidden');
        pdfModal.classList.remove('flex');
        document.getElementById('gb-pdf-frame').src = 'about:blank';
      });
    }
    var quizClose = document.getElementById('gb-quiz-close');
    var quizModal = document.getElementById('gb-quiz-modal');
    if (quizClose && quizModal) {
      quizClose.addEventListener('click', function(){
        quizModal.classList.add('hidden');
        quizModal.classList.remove('flex');
      });
    }
  }

  async function fetchJson(url) {
    var r = await fetch(url, { credentials: 'include', cache: 'no-store' });
    var j = await r.json().catch(function(){ return null; });
    if (r.status === 401 && j && j.code === 'AUTH_REQUIRED') {
      window.location.replace('/?redirect=' + encodeURIComponent(window.location.pathname + window.location.search));
      return { ok: false, status: 401, data: j };
    }
    return { ok: r.ok, status: r.status, data: j };
  }

  function renderInteractiveQuizInto(container, payload, testMeta) {
    var questions = [];
    if (Array.isArray(payload.sections) && payload.sections.length > 0) {
      payload.sections.forEach(function(sec){
        (sec.questions || []).forEach(function(q){ questions.push(q); });
      });
    } else if (Array.isArray(payload.questions)) {
      questions = payload.questions;
    }

    if (!questions.length) {
      renderTestDetailsInto(container, payload, testMeta);
      return;
    }

    var answers = {};
    var submitted = false;
    var timeLeftSec = (Number(payload.maxDuration || (testMeta && testMeta.durMin)) || 30) * 60;
    var timerEl = document.getElementById('gb-test-timer');
    if (window.__gbQuizInterval) clearInterval(window.__gbQuizInterval);
    if (timerEl) {
      window.__gbQuizInterval = setInterval(function(){
        if (submitted) return;
        timeLeftSec = Math.max(0, timeLeftSec - 1);
        var mm = Math.floor(timeLeftSec / 60), ss = timeLeftSec % 60;
        timerEl.textContent = String(mm).padStart(2,'0') + ':' + String(ss).padStart(2,'0');
        if (timeLeftSec <= 0) {
          submitted = true;
          clearInterval(window.__gbQuizInterval);
          draw();
        }
      }, 1000);
    }

    function getQCorrectIds(q) {
      if (Array.isArray(q.correctOptionIds) && q.correctOptionIds.length) return q.correctOptionIds.map(String);
      if (q.correctOptionId) return [String(q.correctOptionId)];
      if (Array.isArray(q.correctOptions) && q.correctOptions.length) return q.correctOptions.map(String);
      if (Array.isArray(q.solutions) && q.solutions.length) return q.solutions.map(String);
      return [];
    }

    function draw() {
      var html = '<div class="space-y-5">';
      if (submitted) {
        var correctCount = 0, wrongCount = 0, totalMarks = 0;
        questions.forEach(function(q, idx){
          var picked = answers[idx];
          if (!picked) return;
          var pos = Number(q.positiveMarks != null ? q.positiveMarks : 4);
          var neg = Number(q.negativeMarks != null ? q.negativeMarks : 0);
          var rightIds = getQCorrectIds(q);
          if (rightIds.length && rightIds.indexOf(String(picked)) >= 0) {
            correctCount++;
            totalMarks += pos;
          } else if (rightIds.length) {
            wrongCount++;
            totalMarks -= neg;
          }
        });
        html += '<div class="p-4 rounded-xl border border-green-500/40 bg-green-500/10 flex flex-wrap items-center justify-between gap-3">';
        html += '<div><div class="font-bold text-base">Test Submitted</div><div class="text-xs text-muted-foreground">Attempted ' + Object.keys(answers).length + ' / ' + questions.length + ' • Correct: ' + correctCount + ' • Wrong: ' + wrongCount + '</div></div>';
        html += '<div class="text-lg font-bold text-green-600 dark:text-green-400">Score: ' + totalMarks + '</div></div>';
      }

      questions.forEach(function(q, idx){
        var qImg = (q.imageIds && q.imageIds.en && q.imageIds.en.baseUrl) ? (q.imageIds.en.baseUrl + q.imageIds.en.key) : ((q.imageIds && q.imageIds.hi && q.imageIds.hi.baseUrl) ? (q.imageIds.hi.baseUrl + q.imageIds.hi.key) : '');
        var qText = (q.texts && (q.texts.en || q.texts.hi)) || q.text || '';
        var rightIds = submitted ? getQCorrectIds(q) : [];
        html += '<div class="p-4 rounded-xl border bg-background space-y-3">';
        html += '<div class="flex items-center justify-between text-xs text-muted-foreground"><span class="font-semibold">Question ' + (idx + 1) + ' of ' + questions.length + '</span><span>+' + esc(q.positiveMarks != null ? q.positiveMarks : 4) + ' / -' + esc(q.negativeMarks != null ? q.negativeMarks : 0) + '</span></div>';
        if (qText) html += '<div class="text-sm font-medium">' + qText + '</div>';
        if (qImg) html += '<img src="' + esc(qImg) + '" alt="Question" class="max-w-full rounded-lg border bg-white p-1"/>';

        var opts = q.options || [];
        html += '<div class="space-y-2">';
        opts.forEach(function(opt, oi){
          var oid = String(opt._id || oi);
          var oText = (opt.texts && (opt.texts.en || opt.texts.hi)) || opt.text || ('Option ' + String.fromCharCode(65 + oi));
          var selected = String(answers[idx] || '') === oid;
          var isRight = submitted && rightIds.indexOf(oid) >= 0;
          var isWrongPicked = submitted && selected && rightIds.length && rightIds.indexOf(oid) < 0;
          var cls = 'hover:bg-muted/50';
          if (isRight) cls = 'border-green-500/40 bg-green-500/10 font-medium';
          else if (isWrongPicked) cls = 'border bg-red-600 text-white font-medium';
          else if (selected) cls = 'border-[#5a4bda] bg-[#5a4bda]/10 font-medium';
          html += '<button type="button" data-q="' + idx + '" data-opt="' + esc(oid) + '" class="gb-quiz-opt w-full text-left p-3 rounded-lg border text-sm flex items-center gap-3 transition ' + cls + '">';
          html += '<span class="w-6 h-6 rounded-full border flex items-center justify-center text-xs shrink-0 ' + (selected ? 'bg-[#5a4bda] text-white border-[#5a4bda]' : '') + '">' + String.fromCharCode(65 + oi) + '</span>';
          html += '<span>' + oText + '</span></button>';
        });
        html += '</div>';
        var solDesc = q.solutionDescription && (q.solutionDescription.en || q.solutionDescription.hi);
        if (submitted && solDesc) {
          html += '<div class="p-3 rounded-lg bg-muted/40 text-xs"><strong>Solution:</strong> ' + solDesc + '</div>';
        }
        html += '</div>';
      });

      if (!submitted) {
        html += '<div class="sticky bottom-0 bg-background py-3 border-t flex justify-end"><button type="button" id="gb-quiz-submit" class="px-5 py-2.5 rounded-lg bg-[#5a4bda] text-white text-sm font-medium hover:opacity-90">Submit Answers</button></div>';
      }
      html += '</div>';
      container.innerHTML = html;

      container.querySelectorAll('.gb-quiz-opt').forEach(function(btn){
        btn.addEventListener('click', function(){
          if (submitted) return;
          var qi = Number(btn.getAttribute('data-q'));
          answers[qi] = btn.getAttribute('data-opt');
          draw();
        });
      });
      var subBtn = document.getElementById('gb-quiz-submit');
      if (subBtn) subBtn.addEventListener('click', function(){
        submitted = true;
        if (window.__gbQuizInterval) clearInterval(window.__gbQuizInterval);
        draw();
      });
    }
    draw();
  }

  function renderTestDetailsInto(body, info, testMeta) {
    var html = '<div class="space-y-4 text-sm">';
    html += '<div class="grid grid-cols-2 sm:grid-cols-3 gap-3">';
    html += '<div class="p-3 rounded-lg border bg-muted/30"><div class="text-xs text-muted-foreground">Questions</div><div class="font-bold text-lg">' + esc(info.totalQuestions || (testMeta && testMeta.totalQuestions) || '-') + '</div></div>';
    html += '<div class="p-3 rounded-lg border bg-muted/30"><div class="text-xs text-muted-foreground">Total Marks</div><div class="font-bold text-lg">' + esc(info.totalMarks || (testMeta && testMeta.totalMarks) || '-') + '</div></div>';
    html += '<div class="p-3 rounded-lg border bg-muted/30"><div class="text-xs text-muted-foreground">Duration</div><div class="font-bold text-lg">' + esc(info.maxDuration || (testMeta && testMeta.durMin) || '-') + ' min</div></div>';
    html += '</div>';
    var instrHtml = (info.multiGeneralInstructions && (info.multiGeneralInstructions.en || info.multiGeneralInstructions.hi)) || info.generalInstructions || '';
    if (instrHtml) {
      html += '<div class="p-4 rounded-lg border bg-background text-xs">' + instrHtml + '</div>';
    }
    html += '</div>';
    body.innerHTML = html;
  }

  async function openQuizModal(title, testId, batchId, isBatchTest, extraIds) {
    var modal = document.getElementById('gb-quiz-modal');
    var body = document.getElementById('gb-quiz-body');
    document.getElementById('gb-quiz-title').textContent = title || 'DPP Quiz';
    body.innerHTML = '<div class="flex justify-center py-12"><div class="gb-spinner"></div></div>';
    modal.classList.remove('hidden');
    modal.classList.add('flex');

    try {
      var res = null;
      if (isBatchTest) {
        res = await fetchJson('/api/tests/start?testId=' + encodeURIComponent(testId) + '&batchId=' + encodeURIComponent(batchId) + '&testSource=BATCH_TEST_SERIES');
        if (!res.ok || !res.data || !res.data.success) {
          res = await fetchJson('/api/tests/instructions?testId=' + encodeURIComponent(testId) + '&batchId=' + encodeURIComponent(batchId));
        }
      } else {
        var qs = new URLSearchParams({ testId: testId, batchId: batchId });
        if (extraIds && extraIds.subjectId) qs.set('subjectId', extraIds.subjectId);
        if (extraIds && extraIds.scheduleId) {
          qs.set('batchScheduleId', extraIds.scheduleId);
          qs.set('exerciseId', extraIds.scheduleId);
        }
        if (extraIds && extraIds.contentId) qs.set('contentId', extraIds.contentId);
        res = await fetchJson('/api/dpp-tests?' + qs.toString());
        if (!res.ok || !res.data || !res.data.success) {
          qs.set('testSource', 'BATCH_QUIZ');
          res = await fetchJson('/api/tests/start-dpp?' + qs.toString());
        }
        if (!res.ok || !res.data || !res.data.success) {
          res = await fetchJson('/api/tests/instructions?testId=' + encodeURIComponent(testId) + '&batchId=' + encodeURIComponent(batchId));
        }
      }

      if (!res || !res.ok || !res.data || !res.data.data) {
        body.innerHTML = '<div class="text-center py-8 text-sm text-muted-foreground">Unable to load quiz questions right now. Please try again.</div>';
        return;
      }

      renderInteractiveQuizInto(body, res.data.data, { title: title });
    } catch(e) {
      body.innerHTML = '<div class="text-center py-8 text-sm">Error loading quiz.</div>';
    }
  }
  window.__gbOpenQuiz = openQuizModal;

  function renderBatchCard(b, enrolledSet) {
    var id = b.batchId || b._id || '';
    var title = b.batchName || b.name || 'Batch';
    var img = b.batchImage || (b.previewImage && b.previewImage.baseUrl ? b.previewImage.baseUrl + b.previewImage.key : '') || ICON_LOCAL;
    var isEnrolled = enrolledSet.has(id);
    var html = '<div class="border rounded-xl overflow-hidden hover:shadow-lg dark:border-gray-700 transition-shadow bg-white dark:bg-gray-900 flex flex-col justify-between p-4 space-y-3">';
    html += '<div class="flex items-start justify-between gap-2"><h2 class="line-clamp-2 text-lg font-bold">' + esc(title) + '</h2>' + (isEnrolled ? '<span class="bg-yellow-400 text-black text-xs px-2 py-1 rounded font-medium shrink-0">Enrolled</span>' : '') + '</div>';
    html += '<div class="w-full rounded-lg overflow-hidden relative aspect-video bg-muted"><img src="' + esc(img) + '" alt="' + esc(title) + '" class="w-full h-full object-contain" onerror="this.src=\\'' + ICON_LOCAL + '\\'"/><span class="absolute bottom-2 left-2 rounded-md bg-pink-500/80 px-2 py-1 text-xs font-medium text-white">' + esc(b.language || 'Hinglish') + '</span></div>';
    html += '<div class="text-xs text-muted-foreground">' + (b.startDate ? 'Starts ' + esc(formatDate(b.startDate)) : '') + (b.endDate ? ' | Ends ' + esc(formatDate(b.endDate)) : '') + '</div>';
    html += '<div class="flex gap-2 pt-1"><a href="/study/batches/' + encodeURIComponent(id) + '" class="flex-1 text-center py-2 px-3 rounded-md bg-[#5a4bda] text-white text-sm font-medium hover:opacity-90">Let\\'s Study</a><button type="button" data-enroll-id="' + esc(id) + '" data-enroll-title="' + esc(title) + '" data-enroll-img="' + esc(img) + '" data-enroll-lang="' + esc(b.language || 'Hinglish') + '" class="gb-toggle-enroll py-2 px-3 rounded-md border text-sm font-medium hover:bg-muted">' + (isEnrolled ? 'Saved' : 'Save') + '</button></div>';
    html += '</div>';
    return html;
  }

  function wireEnrollButtons(root, onAfterChange) {
    root.querySelectorAll('.gb-toggle-enroll').forEach(function(btn){
      btn.addEventListener('click', function(){
        var id = btn.getAttribute('data-enroll-id');
        var cur = getEnrolled();
        var exists = cur.some(function(x){ return (x.batchId || x._id) === id; });
        if (exists) {
          setEnrolled(cur.filter(function(x){ return (x.batchId || x._id) !== id; }));
          toast('Removed from My Batches');
        } else {
          cur.push({
            batchId: id,
            name: btn.getAttribute('data-enroll-title') || 'Batch',
            batchName: btn.getAttribute('data-enroll-title') || 'Batch',
            batchImage: btn.getAttribute('data-enroll-img') || ICON_LOCAL,
            language: btn.getAttribute('data-enroll-lang') || 'Hinglish',
            batchPrice: 0
          });
          setEnrolled(cur);
          toast('Saved to My Batches');
        }
        if (onAfterChange) onAfterChange();
      });
    });
  }

  // ==================== PAGE: / or /study ====================
  async function renderStudyHome() {
    var root = document.getElementById('gb-main-content');
    var enrolled = getEnrolled();
    var hist = getHistory();
    var res = await fetchJson('/api/AllBatches?page=1');
    var catalog = (res.data && (res.data.batches || res.data.data)) || [];
    var enrolledSet = new Set(enrolled.map(function(x){ return x.batchId || x._id; }));

    var html = '<div class="container mx-auto px-4 py-6 space-y-6 gb-fade-up">';
    html += '<div class="border rounded-xl p-6 bg-white dark:bg-gray-900 dark:border-gray-700 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">';
    html += '<div class="space-y-2"><h1 class="text-2xl font-bold">Welcome to ' + esc(${JSON.stringify(BRAND_NAME)}) + '</h1><p class="text-sm text-muted-foreground">Access Live &amp; Recorded Lectures, Notes PDFs, DPP Quizzes, and Test Series seamlessly.</p></div>';
    html += '<div class="flex flex-wrap gap-2"><a href="/study/batches" class="px-4 py-2 rounded-md bg-[#5a4bda] text-white text-sm font-medium hover:opacity-90">Browse All Batches</a><a href="/study/mybatches" class="px-4 py-2 rounded-md border text-sm font-medium hover:bg-muted">My Batches (' + enrolled.length + ')</a></div>';
    html += '</div>';

    if (hist.length > 0) {
      html += '<div class="space-y-3"><div class="flex items-center justify-between"><h2 class="text-lg font-bold">Continue Watching</h2><a href="/history" class="text-xs text-[#5a4bda] hover:underline">View All</a></div>';
      html += '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">';
      hist.slice(0, 3).forEach(function(item){
        html += '<a href="' + esc(item.url || '/study/batches') + '" class="border rounded-xl p-4 bg-white dark:bg-gray-900 dark:border-gray-700 hover:shadow-lg flex items-center gap-3">';
        html += '<img src="' + esc(item.image || ICON_LOCAL) + '" alt="" class="w-16 h-12 rounded-md object-cover shrink-0" onerror="this.src=\\'' + ICON_LOCAL + '\\'"/>';
        html += '<div class="min-w-0"><div class="font-semibold text-sm truncate">' + esc(item.title || 'Lecture') + '</div><div class="text-xs text-muted-foreground mt-0.5">' + esc(formatDate(item.watchedAt)) + '</div></div></a>';
      });
      html += '</div></div>';
    }

    if (catalog.length > 0) {
      html += '<div class="space-y-3"><div class="flex items-center justify-between"><h2 class="text-lg font-bold">Featured Batches</h2><a href="/study/batches" class="text-xs text-[#5a4bda] hover:underline">Explore All</a></div>';
      html += '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">';
      catalog.slice(0, 6).forEach(function(b){ html += renderBatchCard(b, enrolledSet); });
      html += '</div></div>';
    }
    html += '</div>';
    root.innerHTML = html;
    wireEnrollButtons(root, renderStudyHome);
  }

  // ==================== PAGE: /study/batches ====================
  async function renderAllBatches() {
    var root = document.getElementById('gb-main-content');
    root.innerHTML = '<div class="container mx-auto px-4 py-6"><div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">' + Array(6).fill('<div class="skeleton-shimmer h-40 rounded-xl"></div>').join('') + '</div></div>';

    var page = 1;
    var totalPages = 1;
    var items = [];
    var searchQ = '';
    var loadingMore = false;

    async function load(reset) {
      if (reset) {
        page = 1;
        items = [];
      }
      var url = searchQ.trim()
        ? '/api/searchBatch?name=' + encodeURIComponent(searchQ.trim()) + '&page=' + page
        : '/api/AllBatches?page=' + page;
      var res = await fetchJson(url);
      var payload = res.data || {};
      var chunk = Array.isArray(payload.batches) ? payload.batches : (Array.isArray(payload.data) ? payload.data : []);
      if (reset) items = chunk;
      else items = items.concat(chunk);
      totalPages = Number(payload.totalPages || 1);
      draw();
    }

    function draw() {
      var enrolledSet = new Set(getEnrolled().map(function(x){ return x.batchId || x._id; }));
      var html = '<div class="container mx-auto px-4 py-6 space-y-5 gb-fade-up">';
      html += '<div class="flex flex-wrap items-center justify-between gap-4">';
      html += '<h1 class="text-2xl font-bold">All Batches</h1>';
      html += '<div class="flex gap-2 w-full sm:w-auto"><input id="gb-batch-search" type="text" value="' + esc(searchQ) + '" placeholder="Search batches..." class="px-3 py-2 text-sm border rounded-lg bg-background w-full sm:w-64"/><button type="button" id="gb-batch-search-btn" class="px-4 py-2 rounded-lg bg-[#5a4bda] text-white text-sm font-medium shrink-0">Search</button></div>';
      html += '</div>';

      if (!items.length) {
        html += '<div class="text-center py-12 text-muted-foreground border rounded-xl">No batches found.</div>';
      } else {
        html += '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">';
        items.forEach(function(b){ html += renderBatchCard(b, enrolledSet); });
        html += '</div>';
      }

      html += '<div class="flex flex-col items-center justify-center gap-3 mt-4">';
      if (page < totalPages) {
        html += '<button type="button" id="gb-load-more" class="px-5 py-2.5 rounded-md border text-sm font-medium hover:bg-muted"' + (loadingMore ? ' disabled' : '') + '>' + (loadingMore ? 'Loading...' : 'Load More') + '</button>';
      }
      html += '<p data-gb-powered="1" class="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground text-center">POWERED BY GB STUDY</p>';
      html += '</div></div>';
      root.innerHTML = html;

      var inp = document.getElementById('gb-batch-search');
      var sBtn = document.getElementById('gb-batch-search-btn');
      if (sBtn && inp) {
        sBtn.addEventListener('click', function(){ searchQ = inp.value; load(true); });
        inp.addEventListener('keydown', function(e){ if (e.key === 'Enter') { searchQ = inp.value; load(true); } });
      }
      var lmBtn = document.getElementById('gb-load-more');
      if (lmBtn) {
        lmBtn.addEventListener('click', async function(){
          if (loadingMore) return;
          loadingMore = true;
          draw();
          page += 1;
          await load(false);
          loadingMore = false;
          draw();
        });
      }
      wireEnrollButtons(root, draw);
    }

    await load(true);
  }

  // ==================== PAGE: /study/mybatches ====================
  function renderMyBatches() {
    var root = document.getElementById('gb-main-content');
    var list = getEnrolled();
    var html = '<div class="container mx-auto px-4 py-6 gb-fade-up"><div class="bg-background border rounded-lg p-6">';
    html += '<div class="flex flex-wrap items-center justify-between gap-3 mb-6"><h1 class="text-2xl font-semibold">My Batches</h1><a href="/study/batches" class="inline-flex items-center px-4 py-2 rounded-md border text-sm font-medium hover:bg-accent">Browse All Batches</a></div>';
    if (!list.length) {
      html += '<div class="text-center py-12 space-y-3"><p class="text-muted-foreground">You have not enrolled in any batches yet.</p><a href="/study/batches" class="inline-flex items-center px-4 py-2 rounded-md bg-[#5a4bda] text-white text-sm font-medium">Explore Batches</a></div>';
    } else {
      html += '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">';
      list.forEach(function(b){
        var id = b.batchId || b._id;
        var title = b.batchName || b.name || 'Batch';
        var img = b.batchImage || ICON_LOCAL;
        html += '<div class="border rounded-xl overflow-hidden hover:shadow-lg dark:border-gray-700 transition-shadow bg-white dark:bg-gray-900 flex flex-col justify-between p-4 space-y-3">';
        html += '<div class="flex items-start justify-between gap-2"><h2 class="line-clamp-2 text-lg font-bold">' + esc(title) + '</h2><span class="bg-yellow-400 text-black text-xs px-2 py-1 rounded font-medium shrink-0">Enrolled</span></div>';
        html += '<div class="w-full rounded-lg overflow-hidden relative aspect-video bg-muted"><img src="' + esc(img) + '" alt="' + esc(title) + '" class="w-full h-full object-contain" onerror="this.src=\\'' + ICON_LOCAL + '\\'"/><span class="absolute bottom-2 left-2 rounded-md bg-pink-500/80 px-2 py-1 text-xs font-medium text-white">' + esc(b.language || 'Hinglish') + '</span></div>';
        html += '<div class="text-xs text-muted-foreground">' + (b.startDate ? 'Starts ' + esc(b.startDate) : '') + (b.endDate ? ' | Ends ' + esc(b.endDate) : '') + '</div>';
        html += '<div class="flex gap-2 pt-1"><a href="/study/batches/' + encodeURIComponent(id) + '" class="flex-1 text-center py-2 px-3 rounded-md border text-sm font-medium hover:bg-accent">Study</a><button type="button" data-unenroll="' + esc(id) + '" class="gb-unenroll-btn flex-1 py-2 px-3 rounded-md bg-red-600 hover:bg-red-700 text-white text-sm font-medium">Unenroll</button></div>';
        html += '</div>';
      });
      html += '</div>';
    }
    html += '</div></div>';
    root.innerHTML = html;
    root.querySelectorAll('.gb-unenroll-btn').forEach(function(btn){
      btn.addEventListener('click', function(){
        var id = btn.getAttribute('data-unenroll');
        setEnrolled(getEnrolled().filter(function(x){ return (x.batchId || x._id) !== id; }));
        toast('Unenrolled from batch.');
        renderMyBatches();
      });
    });
  }

  // ==================== PAGE: /study/batches/:batchId ====================
  async function renderBatchOverview(batchId) {
    var root = document.getElementById('gb-main-content');
    root.innerHTML = '<div class="container mx-auto px-4 py-6"><div class="bg-background border rounded-lg p-6 space-y-4"><div class="skeleton-shimmer h-8 w-1/2 rounded"></div><div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">' + Array(6).fill('<div class="skeleton-shimmer h-28 rounded-xl"></div>').join('') + '</div></div></div>';

    var res = await fetchJson('/api/BatchInfo?BatchId=' + encodeURIComponent(batchId) + '&Type=details');
    if (!res.ok || !res.data || !res.data.data) {
      res = await fetchJson('/api/BatchInfo?BatchId=' + encodeURIComponent(batchId));
    }
    var batch = res.data && res.data.data ? res.data.data : null;
    if (!batch) {
      root.innerHTML = '<div class="container mx-auto px-4 py-12 text-center space-y-3"><p class="text-lg font-semibold">Batch details unavailable</p><a href="/study/batches" class="inline-flex px-4 py-2 rounded-md bg-[#5a4bda] text-white text-sm">Back to Batches</a></div>';
      return;
    }

    var bName = batch.name || batch.batchName || 'Batch';
    var bImg = (batch.previewImage && batch.previewImage.baseUrl ? batch.previewImage.baseUrl + batch.previewImage.key : '') || batch.batchImage || ICON_LOCAL;
    var subjects = Array.isArray(batch.subjects) ? batch.subjects : [];
    var enrolled = getEnrolled().some(function(x){ return (x.batchId || x._id) === batchId; });
    var activeTab = 'subjects';
    var testsCache = null;
    var schedCache = null;
    var annCache = null;

    function drawBatch(tabContentHtml) {
      var html = '<div class="container mx-auto px-4 py-6 space-y-6 gb-fade-up">';
      html += '<div class="flex items-center gap-2 text-xs text-muted-foreground"><a href="/study/batches" class="hover:underline">Batches</a><span>/</span><span class="text-foreground font-medium truncate">' + esc(bName) + '</span></div>';
      html += '<div class="bg-white dark:bg-gray-900 border dark:border-gray-700 rounded-xl p-5 flex flex-col md:flex-row gap-5 items-start md:items-center justify-between">';
      html += '<div class="flex items-center gap-4 min-w-0">';
      html += '<img src="' + esc(bImg) + '" alt="' + esc(bName) + '" class="w-28 h-16 object-cover rounded-lg border shrink-0" onerror="this.src=\\'' + ICON_LOCAL + '\\'"/>';
      html += '<div class="min-w-0"><h1 class="text-xl sm:text-2xl font-bold">' + esc(bName) + '</h1><div class="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-muted-foreground"><span class="px-2 py-0.5 rounded bg-pink-500/80 text-white">' + esc(batch.language || 'Hinglish') + '</span>' + (batch.startDate ? '<span>Starts ' + esc(formatDate(batch.startDate)) + '</span>' : '') + (batch.endDate ? '<span>| Ends ' + esc(formatDate(batch.endDate)) + '</span>' : '') + '</div></div></div>';
      html += '<button type="button" id="gb-batch-enroll" class="px-4 py-2 rounded-md text-sm font-medium shrink-0 ' + (enrolled ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-green-500 text-white hover:bg-green-600') + '">' + (enrolled ? 'Unenroll' : 'Enroll Now') + '</button>';
      html += '</div>';

      html += '<div class="flex flex-wrap gap-2 border-b pb-3">';
      html += '<button type="button" data-tab="subjects" class="gb-batch-tab px-4 py-2 rounded-lg border text-sm font-medium transition ' + (activeTab === 'subjects' ? 'gb-tab-active' : 'bg-background hover:bg-muted') + '">All Subjects (' + subjects.length + ')</button>';
      html += '<button type="button" data-tab="schedule" class="gb-batch-tab px-4 py-2 rounded-lg border text-sm font-medium transition ' + (activeTab === 'schedule' ? 'gb-tab-active' : 'bg-background hover:bg-muted') + '">Schedule</button>';
      html += '<button type="button" data-tab="tests" class="gb-batch-tab px-4 py-2 rounded-lg border text-sm font-medium transition ' + (activeTab === 'tests' ? 'gb-tab-active' : 'bg-background hover:bg-muted') + '">Tests</button>';
      html += '<button type="button" data-tab="announcements" class="gb-batch-tab px-4 py-2 rounded-lg border text-sm font-medium transition ' + (activeTab === 'announcements' ? 'gb-tab-active' : 'bg-background hover:bg-muted') + '">Announcements</button>';
      html += '</div>';
      html += '<div id="gb-batch-tab-body">' + tabContentHtml + '</div>';
      html += '</div>';
      root.innerHTML = html;

      document.getElementById('gb-batch-enroll').addEventListener('click', function(){
        var cur = getEnrolled();
        if (enrolled) {
          setEnrolled(cur.filter(function(x){ return (x.batchId || x._id) !== batchId; }));
          enrolled = false;
          toast('Unenrolled from ' + bName);
        } else {
          cur.push({ batchId: batchId, name: bName, batchName: bName, batchImage: bImg, language: batch.language || 'Hinglish', startDate: formatDate(batch.startDate), endDate: formatDate(batch.endDate), batchPrice: 0 });
          setEnrolled(cur);
          enrolled = true;
          toast('Enrolled in ' + bName);
        }
        renderTab(activeTab);
      });

      root.querySelectorAll('.gb-batch-tab').forEach(function(btn){
        btn.addEventListener('click', function(){
          activeTab = btn.getAttribute('data-tab');
          renderTab(activeTab);
        });
      });
    }

    async function renderTab(tab) {
      if (tab === 'subjects') {
        var sHtml = '';
        if (!subjects.length) {
          sHtml = '<div class="text-center py-10 text-muted-foreground border rounded-xl">No subjects found in this batch.</div>';
        } else {
          sHtml = '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">';
          subjects.forEach(function(sub){
            var sid = sub._id || sub.batchSubjectId || sub.subjectId;
            var sName = sub.subject || sub.subjectName || 'Subject';
            var sIcon = (sub.imageId && sub.imageId.baseUrl) ? (sub.imageId.baseUrl + sub.imageId.key) : ICON_LOCAL;
            sHtml += '<a href="/study/batches/' + encodeURIComponent(batchId) + '/' + encodeURIComponent(sid) + '" class="group border rounded-xl p-4 bg-white dark:bg-gray-900 dark:border-gray-700 hover:shadow-lg transition-all flex items-center gap-4">';
            sHtml += '<div class="w-12 h-12 rounded-lg bg-[#5a4bda]/10 flex items-center justify-center overflow-hidden shrink-0"><img src="' + esc(sIcon) + '" alt="' + esc(sName) + '" class="w-9 h-9 object-contain" onerror="this.src=\\'' + ICON_LOCAL + '\\'"/></div>';
            sHtml += '<div class="min-w-0 flex-1"><h2 class="font-semibold text-base truncate">' + esc(sName) + '</h2><p class="text-xs text-muted-foreground mt-0.5">' + esc(sub.tagCount || 0) + ' Chapters • ' + esc(sub.lectureCount || 0) + ' Lectures</p></div>';
            sHtml += '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-muted-foreground shrink-0"><path d="m9 18 6-6-6-6"/></svg>';
            sHtml += '</a>';
          });
          sHtml += '</div>';
        }
        drawBatch(sHtml);
      } else if (tab === 'schedule') {
        drawBatch('<div class="flex justify-center py-10"><div class="gb-spinner"></div></div>');
        if (!schedCache) {
          var endDt = new Date();
          var startDt = new Date(Date.now() - 6 * 86400000);
          var fmt = function(d){ return d.toISOString().slice(0, 10); };
          var sr = await fetchJson('/api/weekly-schedule?BatchId=' + encodeURIComponent(batchId) + '&StartDate=' + fmt(startDt) + '&EndDate=' + fmt(endDt) + '&page=1');
          schedCache = (sr.data && Array.isArray(sr.data.data)) ? sr.data.data : [];
        }
        var scHtml = '';
        if (!schedCache.length) {
          scHtml = '<div class="text-center py-10 text-muted-foreground border rounded-xl">No recent classes in schedule.</div>';
        } else {
          scHtml = '<div class="grid grid-cols-1 md:grid-cols-2 gap-4">';
          schedCache.forEach(function(item){
            var vid = item._id || (item.videoDetails && item.videoDetails._id) || '';
            var sid = (item.subjectId && (item.subjectId._id || item.subjectId)) || (subjects[0] && subjects[0]._id) || '';
            var isLive = String(item.status || '').toUpperCase() === 'LIVE' || String(item.urlType || '') === 'awsVideo';
            var watchUrl = (isLive ? '/live' : '/watch') + '?batchId=' + encodeURIComponent(batchId) + '&SubjectId=' + encodeURIComponent(sid) + '&ChildId=' + encodeURIComponent(vid) + '&Type=' + encodeURIComponent(item.urlType || 'penpencilvdo');
            scHtml += '<a href="' + watchUrl + '" class="border rounded-xl p-4 bg-white dark:bg-gray-900 dark:border-gray-700 hover:shadow-lg flex items-center justify-between gap-3">';
            scHtml += '<div class="min-w-0"><div class="text-xs font-semibold text-[#5a4bda]">' + esc(item.tag || item.status || 'LECTURE') + '</div><h3 class="font-semibold text-sm line-clamp-2 mt-1">' + esc(item.topic || (item.videoDetails && item.videoDetails.name) || 'Class') + '</h3><p class="text-xs text-muted-foreground mt-1">' + esc(formatDate(item.startTime || item.date)) + '</p></div>';
            scHtml += '<span class="px-3 py-1.5 rounded-md bg-[#5a4bda] text-white text-xs font-medium shrink-0">Watch</span></a>';
          });
          scHtml += '</div>';
        }
        drawBatch(scHtml);
      } else if (tab === 'tests') {
        drawBatch('<div class="flex justify-center py-10"><div class="gb-spinner"></div></div>');
        if (!testsCache) {
          var tr = await fetchJson('/api/tests/list?batchId=' + encodeURIComponent(batchId));
          if (!tr.ok || !tr.data || !Array.isArray(tr.data.data)) {
            tr = await fetchJson('/api/batch-tests?batchId=' + encodeURIComponent(batchId));
          }
          testsCache = (tr.data && Array.isArray(tr.data.data)) ? tr.data.data : [];
        }
        var tHtml = '';
        if (!testsCache.length) {
          tHtml = '<div class="text-center py-10 text-muted-foreground border rounded-xl">No tests available in this batch yet.</div>';
        } else {
          tHtml = '<div class="grid grid-cols-1 md:grid-cols-2 gap-4">';
          testsCache.forEach(function(t){
            var testHref = '/test/' + encodeURIComponent(batchId) + '?testId=' + encodeURIComponent(t._id) + '&testName=' + encodeURIComponent(t.name || 'Test') + '&testSource=' + encodeURIComponent(t.testSource || 'BATCH_TEST_SERIES') + '&durMin=' + encodeURIComponent(t.maxDuration || 60);
            tHtml += '<div class="border rounded-xl p-4 bg-white dark:bg-gray-900 dark:border-gray-700 flex items-center justify-between gap-4">';
            tHtml += '<div class="min-w-0"><h3 class="font-semibold text-sm truncate">' + esc(t.name || 'Test') + '</h3><p class="text-xs text-muted-foreground mt-1">' + esc(t.totalQuestions || 0) + ' Questions • ' + esc(t.totalMarks || 0) + ' Marks • ' + esc(t.maxDuration || 0) + ' min</p></div>';
            tHtml += '<div class="flex gap-2 shrink-0"><a href="' + testHref + '" class="px-3 py-2 rounded-md bg-[#5a4bda] text-white text-xs font-medium hover:opacity-90">Start Test</a><button type="button" data-test-id="' + esc(t._id) + '" data-test-name="' + esc(t.name || 'Test') + '" class="gb-test-btn px-3 py-2 rounded-md border text-xs font-medium hover:bg-muted">Quick View</button></div>';
            tHtml += '</div>';
          });
          tHtml += '</div>';
        }
        drawBatch(tHtml);
        root.querySelectorAll('.gb-test-btn').forEach(function(btn){
          btn.addEventListener('click', function(){
            openQuizModal(btn.getAttribute('data-test-name'), btn.getAttribute('data-test-id'), batchId, true);
          });
        });
      } else if (tab === 'announcements') {
        drawBatch('<div class="flex justify-center py-10"><div class="gb-spinner"></div></div>');
        if (!annCache) {
          var ar = await fetchJson('/api/BatchInfo?BatchId=' + encodeURIComponent(batchId) + '&Type=announcement&page=1');
          annCache = (ar.data && Array.isArray(ar.data.data)) ? ar.data.data : [];
        }
        var aHtml = '';
        if (!annCache.length) {
          aHtml = '<div class="text-center py-10 text-muted-foreground border rounded-xl">No announcements posted yet.</div>';
        } else {
          aHtml = '<div class="space-y-3">';
          annCache.forEach(function(a){
            var attUrl = (a.attachment && a.attachment.baseUrl && a.attachment.key) ? (a.attachment.baseUrl + a.attachment.key) : '';
            aHtml += '<div class="border rounded-xl p-4 bg-white dark:bg-gray-900 dark:border-gray-700 space-y-2">';
            aHtml += '<div class="text-xs text-muted-foreground">' + esc(formatDate(a.createdAt)) + '</div>';
            aHtml += '<div class="text-sm">' + esc(a.announcement || '') + '</div>';
            if (attUrl) aHtml += '<button type="button" data-pdf-url="' + esc(attUrl) + '" data-pdf-title="Announcement PDF" class="gb-pdf-view px-3 py-1.5 rounded-md bg-[#5a4bda] text-white text-xs font-medium">View Attachment</button>';
            aHtml += '</div>';
          });
          aHtml += '</div>';
        }
        drawBatch(aHtml);
        root.querySelectorAll('.gb-pdf-view').forEach(function(btn){
          btn.addEventListener('click', function(){ openPdfModal(btn.getAttribute('data-pdf-title'), btn.getAttribute('data-pdf-url')); });
        });
      }
    }

    renderTab('subjects');
  }

  // ==================== PAGE: /study/batches/:batchId/:subjectId ====================
  async function renderSubjectChapters(batchId, subjectId) {
    var root = document.getElementById('gb-main-content');
    root.innerHTML = '<div class="container mx-auto px-4 py-6"><div class="bg-background border rounded-lg p-6 space-y-4"><div class="skeleton-shimmer h-8 w-1/3 rounded"></div><div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">' + Array(6).fill('<div class="skeleton-shimmer h-24 rounded-xl"></div>').join('') + '</div></div></div>';

    var biPromise = fetchJson('/api/BatchInfo?BatchId=' + encodeURIComponent(batchId));
    var chapters = [];
    for (var p = 1; p <= 5; p++) {
      var si = await fetchJson('/api/SubjectInfo?BatchId=' + encodeURIComponent(batchId) + '&SubjectId=' + encodeURIComponent(subjectId) + '&page=' + p);
      var chunk = si.data && Array.isArray(si.data.data) ? si.data.data : [];
      if (!chunk.length) break;
      chapters = chapters.concat(chunk);
      if (chunk.length < 15) break;
    }
    var bi = await biPromise;
    var batch = bi.data && bi.data.data ? bi.data.data : {};
    var subj = (batch.subjects || []).find(function(s){ return s._id === subjectId || s.subjectId === subjectId || s.slug === subjectId; }) || {};
    var batchTitle = batch.name || batch.batchName || 'Batch';
    var subjTitle = subj.subject || subj.subjectName || 'Subject';
    var query = '';

    function draw() {
      var filtered = chapters.filter(function(c){
        return !query || String(c.name || '').toLowerCase().indexOf(query.toLowerCase()) >= 0;
      });
      var html = '<div class="container mx-auto px-4 py-6 space-y-5 gb-fade-up">';
      html += '<div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><a href="/study/batches" class="hover:underline">Batches</a><span>/</span><a href="/study/batches/' + encodeURIComponent(batchId) + '" class="hover:underline">' + esc(batchTitle) + '</a><span>/</span><span class="text-foreground font-medium">' + esc(subjTitle) + '</span></div>';
      html += '<div class="bg-background border rounded-xl p-6 space-y-4">';
      html += '<div class="flex flex-wrap items-center justify-between gap-4"><h1 class="text-2xl font-bold">' + esc(subjTitle) + '</h1><input id="gb-ch-search" type="text" value="' + esc(query) + '" placeholder="Search chapters..." class="px-3 py-2 text-sm border rounded-lg bg-background w-full sm:w-64"/></div>';
      if (!filtered.length) {
        html += '<div class="text-center py-10 text-muted-foreground">No chapters found.</div>';
      } else {
        html += '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">';
        filtered.forEach(function(ch, idx){
          var chId = ch._id || ch.topicId || ch.slug;
          html += '<a href="/study/batches/' + encodeURIComponent(batchId) + '/' + encodeURIComponent(subjectId) + '/' + encodeURIComponent(chId) + '" class="border rounded-xl p-4 bg-white dark:bg-gray-900 dark:border-gray-700 hover:shadow-lg hover:border-[#5a4bda] transition-all flex flex-col justify-between gap-3">';
          html += '<div class="flex items-start justify-between gap-2"><span class="text-xs font-semibold px-2 py-0.5 rounded bg-[#5a4bda]/10 text-[#5a4bda]">CH - ' + String(idx + 1).padStart(2, '0') + '</span><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-muted-foreground"><path d="m9 18 6-6-6-6"/></svg></div>';
          html += '<h2 class="font-semibold text-base line-clamp-2">' + esc(ch.name || 'Chapter') + '</h2>';
          html += '<div class="flex flex-wrap gap-2 text-xs text-muted-foreground"><span>' + esc(ch.videos || ch.lectureVideos || 0) + ' Videos</span><span>•</span><span>' + esc(ch.notes || 0) + ' Notes</span><span>•</span><span>' + esc(ch.exercises || 0) + ' DPPs</span></div>';
          html += '</a>';
        });
        html += '</div>';
      }
      html += '</div></div>';
      root.innerHTML = html;
      var inp = document.getElementById('gb-ch-search');
      if (inp) {
        inp.addEventListener('input', function(){
          query = inp.value;
          draw();
          var again = document.getElementById('gb-ch-search');
          if (again) { again.focus(); again.setSelectionRange(query.length, query.length); }
        });
      }
    }
    draw();
  }

  // ==================== PAGE: /study/batches/:batchId/:subjectId/:topicId ====================
  async function renderTopicContents(batchId, subjectId, topicId) {
    var root = document.getElementById('gb-main-content');
    root.innerHTML = '<div class="container mx-auto px-4 py-6"><div class="bg-background border rounded-lg p-6 space-y-4"><div class="skeleton-shimmer h-8 w-1/2 rounded"></div><div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">' + Array(6).fill('<div class="skeleton-shimmer h-40 rounded-xl"></div>').join('') + '</div></div></div>';

    var biPromise = fetchJson('/api/BatchInfo?BatchId=' + encodeURIComponent(batchId));
    var siPromise = fetchJson('/api/SubjectInfo?BatchId=' + encodeURIComponent(batchId) + '&SubjectId=' + encodeURIComponent(subjectId) + '&page=1');

    var activeTab = 'videos';
    var cache = {};

    async function loadTab(ct) {
      if (cache[ct]) return cache[ct];
      if (ct === 'exercises') {
        var dppRes = await fetchJson('/api/tests/dpp-list?batchId=' + encodeURIComponent(batchId) + '&subjectId=' + encodeURIComponent(subjectId) + '&topicId=' + encodeURIComponent(topicId) + '&dppType=ALL&page=1&limit=30');
        var dppArr = (dppRes.ok && dppRes.data && Array.isArray(dppRes.data.data)) ? dppRes.data.data : [];
        if (dppArr.length > 0) {
          cache[ct] = dppArr;
          return dppArr;
        }
      }
      var all = [];
      for (var p = 1; p <= 5; p++) {
        var r = await fetchJson('/api/TopicInfo?BatchId=' + encodeURIComponent(batchId) + '&SubjectId=' + encodeURIComponent(subjectId) + '&TopicId=' + encodeURIComponent(topicId) + '&ContentType=' + encodeURIComponent(ct) + '&page=' + p);
        var items = r.data && Array.isArray(r.data.data) ? r.data.data : [];
        if (!items.length) break;
        all = all.concat(items);
        if (items.length < 15) break;
      }
      cache[ct] = all;
      return all;
    }

    var videosInit = await loadTab('videos');
    var bi = await biPromise;
    var si = await siPromise;
    var batch = bi.data && bi.data.data ? bi.data.data : {};
    var subj = (batch.subjects || []).find(function(s){ return s._id === subjectId || s.subjectId === subjectId; }) || {};
    var chapters = si.data && Array.isArray(si.data.data) ? si.data.data : [];
    var curChapter = chapters.find(function(c){ return c._id === topicId || c.slug === topicId; }) || {};

    async function draw(tab) {
      activeTab = tab;
      var items = cache[tab];
      if (!items) {
        renderBody('<div class="flex justify-center py-10"><div class="gb-spinner"></div></div>');
        items = await loadTab(tab);
      }

      var bodyHtml = '';
      if (!items.length) {
        bodyHtml = '<div class="text-center py-12 text-muted-foreground border rounded-xl">No items found in this section.</div>';
      } else if (tab === 'videos' || tab === 'DppVideos') {
        bodyHtml = '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">';
        items.forEach(function(v){
          var vd = v.videoDetails || {};
          var vid = v._id || v.id;
          var vTitle = v.topic || vd.name || 'Lecture';
          var vImg = vd.image || ICON_LOCAL;
          var dur = vd.duration || formatDuration(vd.durationSec);
          var isLive = String(v.status || '').toUpperCase() === 'LIVE' || String(v.urlType || '') === 'awsVideo';
          var targetUrl = (isLive ? '/live' : '/watch') + '?batchId=' + encodeURIComponent(batchId) + '&SubjectId=' + encodeURIComponent(subjectId) + '&TopicId=' + encodeURIComponent(topicId) + '&ChildId=' + encodeURIComponent(vid) + '&Type=' + encodeURIComponent(v.urlType || 'penpencilvdo');
          bodyHtml += '<div class="border rounded-xl overflow-hidden bg-white dark:bg-gray-900 dark:border-gray-700 hover:shadow-lg transition-all flex flex-col justify-between">';
          bodyHtml += '<div class="relative aspect-video bg-black/90 overflow-hidden"><img src="' + esc(vImg) + '" alt="' + esc(vTitle) + '" class="w-full h-full object-cover" onerror="this.src=\\'' + ICON_LOCAL + '\\'"/><span class="absolute top-2 left-2 px-2 py-0.5 rounded text-[11px] font-semibold text-white ' + (isLive ? 'bg-red-600' : 'bg-[#5a4bda]') + '">' + (isLive ? 'LIVE' : 'LECTURE') + '</span>' + (dur ? '<span class="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/75 text-white text-xs">' + esc(dur) + '</span>' : '') + '</div>';
          bodyHtml += '<div class="p-4 space-y-3 flex-1 flex flex-col justify-between"><div><h3 class="font-semibold text-sm line-clamp-2">' + esc(vTitle) + '</h3><p class="text-xs text-muted-foreground mt-1">' + esc(formatDate(v.date || v.startTime)) + '</p></div>';
          bodyHtml += '<a href="' + targetUrl + '" data-watch-id="' + esc(vid) + '" data-watch-title="' + esc(vTitle) + '" data-watch-img="' + esc(vImg) + '" class="gb-watch-link w-full py-2 px-3 rounded-md bg-[#5a4bda] hover:opacity-90 text-white text-sm font-medium text-center block">Watch</a>';
          bodyHtml += '</div></div>';
        });
        bodyHtml += '</div>';
      } else if (tab === 'notes' || tab === 'DppNotes') {
        bodyHtml = '<div class="grid grid-cols-1 md:grid-cols-2 gap-4">';
        items.forEach(function(item){
          var hws = Array.isArray(item.homeworkIds) ? item.homeworkIds : [];
          hws.forEach(function(hw){
            var atts = Array.isArray(hw.attachmentIds) ? hw.attachmentIds : [];
            atts.forEach(function(att){
              var pdfUrl = (att.baseUrl || '') + (att.key || '');
              var title = hw.topic || att.name || 'PDF Notes';
              bodyHtml += '<div class="border rounded-xl p-4 bg-white dark:bg-gray-900 dark:border-gray-700 flex items-center justify-between gap-3">';
              bodyHtml += '<div class="min-w-0 flex-1"><h3 class="font-semibold text-sm line-clamp-2">' + esc(title) + '</h3><p class="text-xs text-muted-foreground mt-1">' + esc(formatDate(item.date)) + '</p></div>';
              bodyHtml += '<div class="flex gap-2 shrink-0"><button type="button" data-pdf-url="' + esc(pdfUrl) + '" data-pdf-title="' + esc(title) + '" class="gb-pdf-view px-3 py-2 rounded-md bg-[#5a4bda] text-white text-xs font-medium hover:opacity-90">View PDF</button><a href="' + esc(pdfDownloadHref(pdfUrl, title)) + '" download class="px-3 py-2 rounded-md border text-xs font-medium hover:bg-muted">Download</a></div>';
              bodyHtml += '</div>';
            });
          });
        });
        if (!bodyHtml.includes('gb-pdf-view')) {
          bodyHtml = '<div class="text-center py-12 text-muted-foreground border rounded-xl">No PDFs available in this section.</div>';
        } else {
          bodyHtml += '</div>';
        }
      } else if (tab === 'exercises') {
        bodyHtml = '<div class="grid grid-cols-1 md:grid-cols-2 gap-4">';
        items.forEach(function(item){
          if (item.dppQuizDetails && item.dppQuizDetails.test) {
            var dq = item.dppQuizDetails;
            var t = dq.test;
            var qHref = '/test/' + encodeURIComponent(batchId) + '?testId=' + encodeURIComponent(t._id) + '&testName=' + encodeURIComponent(t.name || 'DPP Quiz') + '&source=dpp&testSource=BATCH_QUIZ&batchScheduleId=' + encodeURIComponent(dq.scheduleId || '') + '&exerciseId=' + encodeURIComponent(dq.scheduleId || dq.contentId || '') + '&contentId=' + encodeURIComponent(dq.contentId || '') + '&subjectId=' + encodeURIComponent(subjectId) + '&durMin=' + encodeURIComponent(t.maxDuration || 30);
            bodyHtml += '<div class="border rounded-xl p-4 bg-white dark:bg-gray-900 dark:border-gray-700 flex items-center justify-between gap-3">';
            bodyHtml += '<div class="min-w-0 flex-1"><h3 class="font-semibold text-sm line-clamp-2">' + esc(t.name || 'DPP Quiz') + '</h3><p class="text-xs text-muted-foreground mt-1">' + esc(t.totalQuestions || 0) + ' Questions • ' + esc(t.totalMarks || 0) + ' Marks • ' + esc(t.maxDuration || 0) + ' min</p></div>';
            bodyHtml += '<div class="flex gap-2 shrink-0"><a href="' + qHref + '" class="px-3 py-2 rounded-md bg-green-600 hover:bg-green-700 text-white text-xs font-medium">Attempt Quiz</a><button type="button" data-quiz-id="' + esc(t._id) + '" data-quiz-title="' + esc(t.name || 'DPP Quiz') + '" data-sched-id="' + esc(dq.scheduleId || '') + '" data-content-id="' + esc(dq.contentId || '') + '" class="gb-dpp-quiz-btn px-3 py-2 rounded-md border text-xs font-medium hover:bg-muted">Quick</button></div>';
            bodyHtml += '</div>';
          } else {
            var exs = Array.isArray(item.exerciseIds) ? item.exerciseIds : [];
            exs.forEach(function(ex){
              var content = Array.isArray(ex.content) ? ex.content[0] : null;
              var det = (content && content.exerciseDetails) || {};
              var exId = (content && content.exerciseId) || det._id || ex._id || '';
              var title = ex.title || 'DPP Quiz';
              var qHref = '/test/' + encodeURIComponent(batchId) + '?testId=' + encodeURIComponent(exId) + '&testName=' + encodeURIComponent(title) + '&source=dpp&testSource=BATCH_QUIZ&batchScheduleId=' + encodeURIComponent(item._id || '') + '&exerciseId=' + encodeURIComponent(item._id || '') + '&contentId=' + encodeURIComponent((content && content._id) || '') + '&subjectId=' + encodeURIComponent(subjectId) + '&durMin=' + encodeURIComponent(det.maxDuration || 30);
              bodyHtml += '<div class="border rounded-xl p-4 bg-white dark:bg-gray-900 dark:border-gray-700 flex items-center justify-between gap-3">';
              bodyHtml += '<div class="min-w-0 flex-1"><h3 class="font-semibold text-sm line-clamp-2">' + esc(title) + '</h3><p class="text-xs text-muted-foreground mt-1">' + esc(det.totalQuestions || 0) + ' Questions • ' + esc(det.totalMarks || 0) + ' Marks • ' + esc(det.maxDuration || 0) + ' min</p></div>';
              bodyHtml += '<div class="flex gap-2 shrink-0"><a href="' + qHref + '" class="px-3 py-2 rounded-md bg-green-600 hover:bg-green-700 text-white text-xs font-medium">Attempt Quiz</a><button type="button" data-quiz-id="' + esc(exId) + '" data-quiz-title="' + esc(title) + '" data-sched-id="' + esc(item._id || '') + '" data-content-id="' + esc((content && content._id) || '') + '" class="gb-dpp-quiz-btn px-3 py-2 rounded-md border text-xs font-medium hover:bg-muted">Quick</button></div>';
              bodyHtml += '</div>';
            });
          }
        });
        if (!bodyHtml.includes('gb-dpp-quiz-btn')) {
          bodyHtml = '<div class="text-center py-12 text-muted-foreground border rounded-xl">No DPP Quizzes available in this chapter.</div>';
        } else {
          bodyHtml += '</div>';
        }
      }
      renderBody(bodyHtml);
    }

    function renderBody(bodyHtml) {
      var html = '<div class="container mx-auto px-4 py-6 space-y-5 gb-fade-up">';
      html += '<div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><a href="/study/batches" class="hover:underline">Batches</a><span>/</span><a href="/study/batches/' + encodeURIComponent(batchId) + '" class="hover:underline">' + esc(batch.name || batch.batchName || 'Batch') + '</a><span>/</span><a href="/study/batches/' + encodeURIComponent(batchId) + '/' + encodeURIComponent(subjectId) + '" class="hover:underline">' + esc(subj.subject || subj.subjectName || 'Subject') + '</a><span>/</span><span class="text-foreground font-medium">' + esc(curChapter.name || 'Chapter') + '</span></div>';
      html += '<div class="bg-background border rounded-xl p-5 space-y-4">';
      html += '<div class="flex flex-wrap items-center justify-between gap-3"><h1 class="text-xl sm:text-2xl font-bold">' + esc(curChapter.name || 'Chapter Content') + '</h1>';
      if (chapters.length > 1) {
        html += '<select id="gb-ch-switch" class="px-3 py-2 text-sm border rounded-lg bg-background max-w-xs">';
        chapters.forEach(function(c){
          html += '<option value="' + esc(c._id) + '"' + (c._id === topicId ? ' selected' : '') + '>' + esc(c.name) + '</option>';
        });
        html += '</select>';
      }
      html += '</div>';

      html += '<div class="flex flex-wrap gap-2 border-b pb-3">';
      var tabs = [
        ['videos', 'Lectures'],
        ['notes', 'Notes'],
        ['DppNotes', 'DPP PDFs'],
        ['exercises', 'DPP Quiz'],
        ['DppVideos', 'DPP Videos'],
      ];
      tabs.forEach(function(pair){
        html += '<button type="button" data-ct="' + pair[0] + '" class="gb-topic-tab px-4 py-2 rounded-lg border text-sm font-medium transition ' + (activeTab === pair[0] ? 'gb-tab-active' : 'bg-background hover:bg-muted') + '">' + pair[1] + '</button>';
      });
      html += '</div>';
      html += bodyHtml;
      html += '</div></div>';
      root.innerHTML = html;

      var sw = document.getElementById('gb-ch-switch');
      if (sw) {
        sw.addEventListener('change', function(){
          window.location.href = '/study/batches/' + encodeURIComponent(batchId) + '/' + encodeURIComponent(subjectId) + '/' + encodeURIComponent(sw.value);
        });
      }
      root.querySelectorAll('.gb-topic-tab').forEach(function(btn){
        btn.addEventListener('click', function(){ draw(btn.getAttribute('data-ct')); });
      });
      root.querySelectorAll('.gb-pdf-view').forEach(function(btn){
        btn.addEventListener('click', function(){
          openPdfModal(btn.getAttribute('data-pdf-title'), btn.getAttribute('data-pdf-url'));
        });
      });
      root.querySelectorAll('.gb-dpp-quiz-btn').forEach(function(btn){
        btn.addEventListener('click', function(){
          openQuizModal(btn.getAttribute('data-quiz-title'), btn.getAttribute('data-quiz-id'), batchId, false, {
            subjectId: subjectId,
            scheduleId: btn.getAttribute('data-sched-id') || '',
            contentId: btn.getAttribute('data-content-id') || ''
          });
        });
      });
      root.querySelectorAll('.gb-watch-link').forEach(function(a){
        a.addEventListener('click', function(){
          addHistory({
            id: a.getAttribute('data-watch-id'),
            title: a.getAttribute('data-watch-title'),
            image: a.getAttribute('data-watch-img'),
            url: a.getAttribute('href'),
            batchId: batchId,
            subjectId: subjectId,
            watchedAt: Date.now()
          });
        });
      });
    }

    cache.videos = videosInit;
    draw('videos');
  }

  // ==================== PAGE: /watch and /live ====================
  function extractYoutubeId(u) {
    if (!u) return '';
    var m = String(u).match(/(?:youtu\\.be\\/|youtube\\.com\\/(?:watch\\?v=|embed\\/|live\\/|shorts\\/))([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : (/^[a-zA-Z0-9_-]{11}$/.test(u) ? u : '');
  }

  function loadScriptOnce(src) {
    return new Promise(function(resolve, reject){
      var existing = document.querySelector('script[src="' + src + '"]');
      if (existing) {
        if (existing.getAttribute('data-loaded') === '1') return resolve();
        existing.addEventListener('load', resolve);
        existing.addEventListener('error', reject);
        return;
      }
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = function(){ s.setAttribute('data-loaded', '1'); resolve(); };
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  async function renderWatchPage() {
    var root = document.getElementById('gb-main-content');
    var q = new URLSearchParams(SEARCH);
    var batchId = q.get('batchId') || q.get('batch_id') || '';
    var subjectId = q.get('SubjectId') || q.get('subjectId') || q.get('subject_id') || '';
    var childId = q.get('ChildId') || q.get('childId') || q.get('ContentId') || q.get('video_id') || q.get('id') || '';
    var urlType = q.get('Type') || q.get('type') || '';

    root.innerHTML = '<div class="min-h-[85vh] bg-black text-white flex flex-col"><div class="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3"><div class="flex items-center gap-3 min-w-0"><button type="button" id="gb-w-back" class="px-3 py-1.5 rounded-lg bg-white/10 text-xs font-medium shrink-0">Back</button><h1 id="gb-w-title" class="text-sm sm:text-base font-semibold truncate">Loading lecture...</h1></div></div><div id="gb-w-stage" class="relative w-full aspect-video max-h-[75vh] bg-black flex items-center justify-center"><div class="gb-spinner"></div></div><div id="gb-w-meta" class="container mx-auto px-4 py-5 space-y-4"></div></div>';

    document.getElementById('gb-w-back').addEventListener('click', function(){
      if (window.history.length > 1) window.history.back();
      else window.location.href = batchId ? ('/study/batches/' + encodeURIComponent(batchId)) : '/study/batches';
    });

    if (!batchId || !childId) {
      document.getElementById('gb-w-stage').innerHTML = '<div class="text-sm text-white/75 p-6 text-center">Missing lecture parameters. <a href="/study/batches" class="underline text-[#5a4bda]">Return to Batches</a></div>';
      return;
    }

    var schedRes = await fetchJson('/api/Schedule?BatchId=' + encodeURIComponent(batchId) + '&SubjectId=' + encodeURIComponent(subjectId || childId) + '&ContentId=' + encodeURIComponent(childId));
    var rawSched = schedRes.data && schedRes.data.data ? schedRes.data.data : null;
    var item = Array.isArray(rawSched) ? (rawSched.find(function(x){ return x && x._id === childId; }) || rawSched[0]) : rawSched;

    var rawSub = subjectId || (item && ((item.batchSubjectId && (item.batchSubjectId._id || (typeof item.batchSubjectId === 'string' ? item.batchSubjectId : ''))) || (item.subjectId && (item.subjectId._id || (typeof item.subjectId === 'string' ? item.subjectId : ''))))) || '';
    var resolvedSubjectId = typeof rawSub === 'string' ? rawSub : '';
    var titleEl = document.getElementById('gb-w-title');
    var lectureTitle = (item && (item.topic || (item.videoDetails && item.videoDetails.name))) || q.get('title') || 'Video Lecture';
    titleEl.textContent = lectureTitle;

    var attachments = [];
    if (item && Array.isArray(item.homeworkIds)) {
      item.homeworkIds.forEach(function(hw){
        (hw.attachmentIds || []).forEach(function(att){
          attachments.push({ title: hw.topic || att.name || 'Class Notes', url: (att.baseUrl || '') + (att.key || '') });
        });
      });
    }
    var isLiveRoute = PATHNAME === '/live' || Boolean(item && (item.urlType === 'awsVideo' || item.tag === 'Live' || (item.lectureType === 'LIVE' && item.status !== 'COMPLETED')));
    var metaEl = document.getElementById('gb-w-meta');
    var metaHtml = '<div class="flex flex-wrap items-center justify-between gap-3"><div class="space-y-1"><div class="text-xs text-white/60">' + esc(item && item.date ? formatDate(item.date) : '') + '</div><h2 class="text-lg font-bold">' + esc(lectureTitle) + '</h2></div>';
    metaHtml += '<div class="flex items-center gap-2">' + (isLiveRoute ? '<button type="button" id="gb-jump-live" class="hidden px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white text-xs font-semibold">Go Live</button>' : '') + '<label class="text-xs text-white/70">Speed</label><select id="gb-speed" class="bg-white/10 text-white text-xs rounded px-2 py-1 border border-white/20"><option value="0.75">0.75x</option><option value="1" selected>1x</option><option value="1.25">1.25x</option><option value="1.5">1.5x</option><option value="2">2x</option></select></div></div>';
    if (attachments.length) {
      metaHtml += '<div class="space-y-2"><h3 class="text-sm font-semibold text-white/80">Lecture Notes &amp; Attachments</h3><div class="grid grid-cols-1 sm:grid-cols-2 gap-3">';
      attachments.forEach(function(att){
        metaHtml += '<div class="p-3 rounded-lg bg-white/5 border border-white/10 flex items-center justify-between gap-2"><span class="text-xs truncate">' + esc(att.title) + '</span><div class="flex gap-2 shrink-0"><button type="button" data-pdf-url="' + esc(att.url) + '" data-pdf-title="' + esc(att.title) + '" class="gb-pdf-view px-3 py-1.5 rounded bg-[#5a4bda] text-white text-xs font-medium">Open PDF</button><a href="' + esc(pdfDownloadHref(att.url, att.title)) + '" download class="px-3 py-1.5 rounded border border-white/20 text-xs font-medium">Download</a></div></div>';
      });
      metaHtml += '</div></div>';
    }
    metaEl.innerHTML = metaHtml;
    metaEl.querySelectorAll('.gb-pdf-view').forEach(function(btn){
      btn.addEventListener('click', function(){ openPdfModal(btn.getAttribute('data-pdf-title'), btn.getAttribute('data-pdf-url')); });
    });

    var stage = document.getElementById('gb-w-stage');
    var resolvedType = (item && item.urlType) || urlType || '';
    var ytId = resolvedType === 'youtube' ? extractYoutubeId((item && (item.url || (item.videoDetails && item.videoDetails.videoUrl))) || q.get('VideoUrl') || '') : '';
    if (ytId) {
      stage.innerHTML = '<iframe class="w-full h-full border-0" src="https://www.youtube.com/embed/' + encodeURIComponent(ytId) + '?autoplay=1&rel=0" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe>';
      return;
    }

    var streamSrc = '';
    var isHls = false;
    var liveParam = isLiveRoute ? '&live=1' : '';
    var hlsUrl = '/api/stream/' + encodeURIComponent(childId) + '/index.m3u8?batchId=' + encodeURIComponent(batchId) + (resolvedSubjectId ? '&subjectId=' + encodeURIComponent(resolvedSubjectId) : '') + liveParam;
    try {
      var hr = await fetch(hlsUrl, { cache: 'no-store' });
      if (hr.ok) {
        var htxt = await hr.text();
        if (htxt.trim().indexOf('#EXTM3U') === 0) {
          streamSrc = hlsUrl;
          isHls = true;
        }
      }
    } catch(e) {}

    var lastErrMsg = '';
    if (!streamSrc) {
      for (var attempt = 0; attempt < 2; attempt++) {
        var vr = await fetchJson('/api/video-url?video_id=' + encodeURIComponent(childId) + '&batch_id=' + encodeURIComponent(batchId) + '&subject_id=' + encodeURIComponent(resolvedSubjectId || '') + liveParam);
        if (vr.ok && vr.data && vr.data.success && vr.data.data && vr.data.data.url) {
          streamSrc = vr.data.data.url + (vr.data.data.signedUrl ? (vr.data.data.url.indexOf('?') >= 0 ? '&' : '?') + String(vr.data.data.signedUrl).replace(/^[?&]/, '') : '');
          isHls = /\\.m3u8(?:[?#]|$)|\/api\/gb-media\?/i.test(streamSrc);
          break;
        }
        if (vr.data && vr.data.message) lastErrMsg = String(vr.data.message);
        if (vr.status === 401 || (vr.data && vr.data.code === 'PW_AUTH_REQUIRED')) break;
      }
    }

    if (!streamSrc) {
      stage.innerHTML = '<div class="text-center space-y-3 p-6 max-w-md"><p class="text-sm text-white/85">' + esc(lastErrMsg || 'Stream is temporarily unavailable for this lecture.') + '</p><div class="flex items-center justify-center gap-2"><button type="button" id="gb-retry-v" class="px-4 py-2 rounded-full bg-white text-black text-xs font-semibold">Retry</button><button type="button" id="gb-pw-login-v" class="px-4 py-2 rounded-full bg-[#5a4bda] text-white text-xs font-semibold">Sign in (PW OTP)</button></div></div>';
      document.getElementById('gb-retry-v').addEventListener('click', renderWatchPage);
      var pwBtn = document.getElementById('gb-pw-login-v');
      if (pwBtn) {
        pwBtn.addEventListener('click', function(){
          if (typeof window.__gbOpenPwAuth === 'function') window.__gbOpenPwAuth();
          else window.location.href = '/auth?redirect=' + encodeURIComponent(window.location.pathname + window.location.search);
        });
      }
      return;
    }

    stage.innerHTML = '<video id="gb-video" class="w-full h-full bg-black" controls playsinline autoplay></video>';
    var video = document.getElementById('gb-video');
    var speedSel = document.getElementById('gb-speed');
    if (speedSel) {
      speedSel.addEventListener('change', function(){ video.playbackRate = Number(speedSel.value) || 1; });
    }
    var liveBtn = document.getElementById('gb-jump-live');
    if (liveBtn) {
      liveBtn.classList.remove('hidden');
      liveBtn.addEventListener('click', function(){
        if (video.seekable && video.seekable.length > 0) {
          video.currentTime = Math.max(video.seekable.start(0), video.seekable.end(video.seekable.length - 1) - 4);
        } else if (Number.isFinite(video.duration) && video.duration > 0) {
          video.currentTime = Math.max(0, video.duration - 4);
        }
        video.play().catch(function(){});
      });
    }

    if (isHls) {
      try {
        await loadScriptOnce('https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js');
        if (window.Hls && window.Hls.isSupported()) {
          var hls = new window.Hls({
            enableWorker: false,
            lowLatencyMode: false,
            backBufferLength: 14400,
            maxBufferLength: 120,
            maxMaxBufferLength: 600,
            maxBufferSize: 268435456,
            liveSyncDurationCount: 4,
            liveMaxLatencyDurationCount: Infinity
          });
          hls.loadSource(streamSrc);
          hls.attachMedia(video);
        } else {
          video.src = streamSrc;
        }
      } catch(e) { video.src = streamSrc; }
    } else {
      try {
        await loadScriptOnce('https://cdn.jsdelivr.net/npm/shaka-player@4.12.6/dist/shaka-player.compiled.min.js');
        if (window.shaka) {
          window.shaka.polyfill.installAll();
          var player = new window.shaka.Player(video);
          if (streamSrc.indexOf('/api/play?') < 0 && streamSrc.indexOf('/api/stream-proxy') >= 0) {
            streamSrc = '/api/play?url=' + encodeURIComponent(streamSrc);
          }
          await player.load(streamSrc);
        } else {
          video.src = streamSrc;
        }
      } catch(e) {
        video.src = streamSrc;
      }
    }
  }

  // ==================== PAGE: /test/:batchId & /practice-v2/test/:testId ====================
  async function renderTestPlayerPage(batchIdFromPath) {
    var root = document.getElementById('gb-main-content');
    var q = new URLSearchParams(SEARCH);
    var testId = q.get('testId') || '';
    if (!testId && PATHNAME.startsWith('/practice-v2/test/')) {
      var segs = PATHNAME.split('/').filter(Boolean);
      testId = segs[2] || '';
    }
    var batchId = q.get('batchId') || batchIdFromPath || '';
    var testName = q.get('testName') || 'Online Test';
    var isDpp = q.get('source') === 'dpp' || q.get('testSource') === 'BATCH_QUIZ';
    var durMin = Number(q.get('durMin') || 0);

    root.innerHTML = '<div class="container mx-auto px-4 py-6 gb-fade-up"><div class="border rounded-xl bg-background p-5 space-y-4"><div class="flex flex-wrap items-center justify-between gap-3 border-b pb-3"><div><div class="text-xs font-semibold text-[#5a4bda]">' + (isDpp ? 'DPP QUIZ' : 'TEST SERIES') + '</div><h1 class="text-xl font-bold">' + esc(testName) + '</h1></div><div class="flex items-center gap-3"><span id="gb-test-timer" class="px-3 py-1.5 rounded-lg border text-sm font-bold">' + (durMin ? String(durMin).padStart(2,'0') + ':00' : '--:--') + '</span></div></div><div id="gb-test-stage"><div class="flex justify-center py-12"><div class="gb-spinner"></div></div></div></div></div>';

    var stage = document.getElementById('gb-test-stage');
    if (!testId) {
      stage.innerHTML = '<div class="text-center py-10 text-muted-foreground">Missing test ID.</div>';
      return;
    }

    var res = null;
    if (isDpp) {
      var dQs = new URLSearchParams({ testId: testId, batchId: batchId });
      if (q.get('subjectId')) dQs.set('subjectId', q.get('subjectId'));
      if (q.get('batchScheduleId')) dQs.set('batchScheduleId', q.get('batchScheduleId'));
      if (q.get('exerciseId')) dQs.set('exerciseId', q.get('exerciseId'));
      if (q.get('contentId')) dQs.set('contentId', q.get('contentId'));
      res = await fetchJson('/api/dpp-tests?' + dQs.toString());
      if (!res.ok || !res.data || !res.data.success) {
        dQs.set('testSource', 'BATCH_QUIZ');
        res = await fetchJson('/api/tests/start-dpp?' + dQs.toString());
      }
    } else {
      res = await fetchJson('/api/tests/start?testId=' + encodeURIComponent(testId) + '&batchId=' + encodeURIComponent(batchId) + '&testSource=' + encodeURIComponent(q.get('testSource') || 'BATCH_TEST_SERIES'));
    }

    if (!res || !res.ok || !res.data || !res.data.data) {
      res = await fetchJson('/api/tests/instructions?testId=' + encodeURIComponent(testId) + '&batchId=' + encodeURIComponent(batchId));
    }

    if (!res || !res.ok || !res.data || !res.data.data) {
      stage.innerHTML = '<div class="text-center py-10 text-muted-foreground">Test data is temporarily unavailable.</div>';
      return;
    }

    renderInteractiveQuizInto(stage, res.data.data, { title: testName, durMin: durMin });
  }

  // ==================== PAGE: /pdf-viewer ====================
  function renderPdfViewerPage() {
    var root = document.getElementById('gb-main-content');
    var q = new URLSearchParams(SEARCH);
    var rawUrl = q.get('url') || '';
    var title = q.get('name') || q.get('title') || 'PDF Document';
    if (!rawUrl) {
      root.innerHTML = '<div class="container mx-auto px-4 py-12 text-center text-muted-foreground">Missing PDF URL.</div>';
      return;
    }
    var viewSrc = pdfViewHref(rawUrl);
    var dlSrc = pdfDownloadHref(rawUrl, title);
    root.innerHTML = '<div class="container mx-auto px-4 py-4 space-y-3 gb-fade-up"><div class="flex flex-wrap items-center justify-between gap-3 border rounded-xl p-3 bg-background"><h1 class="font-semibold text-base truncate">' + esc(title) + '</h1><a href="' + esc(dlSrc) + '" download class="px-4 py-2 rounded-md bg-[#5a4bda] text-white text-xs font-medium">Download PDF</a></div><iframe src="' + esc(viewSrc) + '" class="w-full h-[88vh] border rounded-xl bg-white"></iframe></div>';
  }

  // ==================== PAGE: /history ====================
  function renderHistoryPage() {
    var root = document.getElementById('gb-main-content');
    var list = getHistory();
    var html = '<div class="container mx-auto px-4 py-6 gb-fade-up"><div class="bg-background border rounded-xl p-6 space-y-4">';
    html += '<div class="flex items-center justify-between gap-3"><h1 class="text-2xl font-bold">Watch History</h1>' + (list.length ? '<button type="button" id="gb-clear-hist" class="px-3 py-1.5 rounded-md border text-xs font-medium hover:bg-muted">Clear History</button>' : '') + '</div>';
    if (!list.length) {
      html += '<div class="text-center py-12 text-muted-foreground">No watch history yet.</div>';
    } else {
      html += '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">';
      list.forEach(function(item){
        html += '<a href="' + esc(item.url || '/study/batches') + '" class="border rounded-xl overflow-hidden bg-white dark:bg-gray-900 dark:border-gray-700 hover:shadow-lg flex flex-col justify-between p-4 space-y-3">';
        html += '<div class="aspect-video rounded-lg overflow-hidden bg-muted"><img src="' + esc(item.image || ICON_LOCAL) + '" alt="" class="w-full h-full object-cover" onerror="this.src=\\'' + ICON_LOCAL + '\\'"/></div>';
        html += '<div><h2 class="font-semibold text-sm line-clamp-2">' + esc(item.title || 'Lecture') + '</h2><p class="text-xs text-muted-foreground mt-1">' + esc(formatDate(item.watchedAt)) + '</p></div></a>';
      });
      html += '</div>';
    }
    html += '</div></div>';
    root.innerHTML = html;
    var clr = document.getElementById('gb-clear-hist');
    if (clr) clr.addEventListener('click', function(){ safeSetStorage('watchHistory', '[]'); renderHistoryPage(); });
  }

  // ==================== PAGE: /contact ====================
  function renderContactPage() {
    var root = document.getElementById('gb-main-content');
    var html = '<div class="container mx-auto px-4 py-6 gb-fade-up"><div class="border rounded-xl p-6 bg-background space-y-5">';
    html += '<h1 class="text-2xl font-bold">Contact Us — ' + esc(${JSON.stringify(BRAND_NAME)}) + '</h1>';
    html += '<p class="text-sm text-muted-foreground">Need help with batches, lectures, notes, or tests? Reach out via our official channels below.</p>';
    html += '<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">';
    html += '<a href="' + esc(TG_URL) + '" target="_blank" rel="noopener noreferrer" class="border rounded-xl p-4 hover:border-[#5a4bda] flex items-center justify-between"><div><div class="font-semibold">Telegram Channel</div><div class="text-xs text-muted-foreground mt-1">' + esc(TG_URL) + '</div></div><span class="px-3 py-1.5 rounded-md bg-[#5a4bda] text-white text-xs font-medium">Join</span></a>';
    html += '<a href="' + esc(SUPPORT_URL) + '" target="_blank" rel="noopener noreferrer" class="border rounded-xl p-4 hover:border-[#5a4bda] flex items-center justify-between"><div><div class="font-semibold">Direct Support</div><div class="text-xs text-muted-foreground mt-1">' + esc(SUPPORT_URL) + '</div></div><span class="px-3 py-1.5 rounded-md border text-xs font-medium">Message</span></a>';
    html += '</div></div></div>';
    root.innerHTML = html;
  }

  // ==================== ROUTER ====================
  wireShell();
  wireModals();

  var cleanPath = PATHNAME.replace(/\\/+$/, '') || '/';
  var parts = cleanPath.split('/').filter(Boolean);

  if (cleanPath === '/' || cleanPath === '/study') {
    renderStudyHome();
  } else if (cleanPath === '/study/batches') {
    renderAllBatches();
  } else if (cleanPath === '/study/mybatches') {
    renderMyBatches();
  } else if (cleanPath === '/watch' || cleanPath === '/live') {
    renderWatchPage();
  } else if (parts[0] === 'test' && parts[1]) {
    renderTestPlayerPage(decodeURIComponent(parts[1]));
  } else if (parts[0] === 'practice-v2' && parts[1] === 'test') {
    renderTestPlayerPage('');
  } else if (cleanPath === '/pdf-viewer') {
    renderPdfViewerPage();
  } else if (cleanPath === '/history') {
    renderHistoryPage();
  } else if (cleanPath === '/contact') {
    renderContactPage();
  } else if (parts[0] === 'study' && parts[1] === 'batches') {
    if (parts.length === 3) renderBatchOverview(decodeURIComponent(parts[2]));
    else if (parts.length === 4) renderSubjectChapters(decodeURIComponent(parts[2]), decodeURIComponent(parts[3]));
    else if (parts.length >= 5) renderTopicContents(decodeURIComponent(parts[2]), decodeURIComponent(parts[3]), decodeURIComponent(parts[4]));
    else renderAllBatches();
  } else {
    renderAllBatches();
  }
})();
</script>`;

  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(BRAND_NAME)} — online study platform for students"/>
  <link rel="icon" href="${ICON_LOCAL_PATH}"/>
  ${standaloneCss}
  ${themeInitScript}
</head>
<body class="bg-background text-foreground antialiased">
  <div class="flex min-h-screen w-full max-w-full overflow-x-hidden bg-background">
    ${renderSidebar(pathname)}
    <div class="flex min-w-0 w-full max-w-full flex-1 flex-col xl:ml-64">
      <header class="sticky top-0 z-30 flex items-center justify-between border-b bg-background/80 p-2 backdrop-blur sm:p-4">
        <div class="flex items-center gap-2 rounded-lg py-1 sm:px-2">
          <button type="button" id="gb-menu-btn" class="inline-flex items-center justify-center rounded-md text-sm font-medium hover:bg-accent h-10 w-10 xl:hidden" aria-label="Open menu">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-6 w-6"><line x1="4" x2="20" y1="12" y2="12"></line><line x1="4" x2="20" y1="6" y2="6"></line><line x1="4" x2="20" y1="18" y2="18"></line></svg>
          </button>
          <button type="button" id="gb-back-btn" class="flex items-center gap-1.5 text-sm font-medium px-2 py-1 rounded hover:bg-muted">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 18-6-6 6-6"></path></svg>Back
          </button>
        </div>
        <button type="button" id="gb-theme-btn" class="rounded-md p-2 hover:bg-muted" aria-label="Theme">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path></svg>
        </button>
      </header>
      <main id="gb-main-content" class="min-w-0 w-full max-w-full flex-1 overflow-x-hidden"></main>
    </div>
  </div>

  <!-- PDF Viewer Modal -->
  <div id="gb-pdf-modal" class="fixed inset-0 z-[100] hidden items-center justify-center bg-black/75 p-3 sm:p-6">
    <div class="bg-background border rounded-xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden shadow-2xl">
      <div class="p-3 sm:p-4 border-b flex items-center justify-between gap-3">
        <h3 id="gb-pdf-title" class="font-semibold text-sm sm:text-base truncate">PDF Viewer</h3>
        <div class="flex items-center gap-2 shrink-0">
          <a id="gb-pdf-download" href="#" download class="px-3 py-1.5 rounded-md bg-[#5a4bda] text-white text-xs font-medium">Download</a>
          <a id="gb-pdf-newtab" href="#" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-md border text-xs font-medium">Open Tab</a>
          <button type="button" id="gb-pdf-close" class="px-3 py-1.5 rounded-md bg-muted text-xs font-medium">Close</button>
        </div>
      </div>
      <iframe id="gb-pdf-frame" src="about:blank" class="flex-1 w-full border-0 bg-white"></iframe>
    </div>
  </div>

  <!-- Quiz / Test Modal -->
  <div id="gb-quiz-modal" class="fixed inset-0 z-[100] hidden items-center justify-center bg-black/75 p-3 sm:p-6">
    <div class="bg-background border rounded-xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
      <div class="p-3 sm:p-4 border-b flex items-center justify-between gap-3">
        <h3 id="gb-quiz-title" class="font-semibold text-sm sm:text-base truncate">Quiz</h3>
        <button type="button" id="gb-quiz-close" class="px-3 py-1.5 rounded-md bg-muted text-xs font-medium">Close</button>
      </div>
      <div id="gb-quiz-body" class="flex-1 overflow-y-auto p-4 sm:p-6"></div>
    </div>
  </div>

  <div id="gb-toast" style="display:none"></div>
  ${clientAppScript}
</body>
</html>`;
}

export function renderLoginGateHtml(redirectTarget = '/study/batches'): string {
  const safeRedirect = sanitizeRedirectPath(redirectTarget);
  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${escapeHtml(BRAND_NAME)} — Student Login</title>
  <meta name="description" content="Sign in with your PW mobile number to access ${escapeHtml(BRAND_NAME)} lectures, notes, and tests."/>
  <link rel="icon" href="${ICON_LOCAL_PATH}"/>
  <style>
    :root {
      --bg: #ffffff;
      --fg: #09090b;
      --card: #ffffff;
      --muted: #f4f4f5;
      --muted-fg: #71717a;
      --border: #e4e4e7;
      --input-bg: #fafafa;
      --accent: #5a4bda;
      --accent-hover: #4c3ec7;
    }
    html.dark {
      --bg: #09090b;
      --fg: #fafafa;
      --card: #11131a;
      --muted: #18181b;
      --muted-fg: #a1a1aa;
      --border: #27272a;
      --input-bg: #181b25;
      --accent: #5a4bda;
      --accent-hover: #6c5ce7;
    }
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      min-height: 100%;
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--fg);
      line-height: 1.5;
    }
    body {
      display: flex;
      flex-direction: column;
      min-height: 100vh;
      background-image: radial-gradient(circle at 50% 0%, rgba(90, 75, 218, 0.14), transparent 55%);
    }
    a { color: inherit; text-decoration: none; }
    button, input { font: inherit; color: inherit; }
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 24px;
      border-bottom: 1px solid var(--border);
      background: rgba(17, 19, 26, 0.6);
      backdrop-filter: blur(10px);
    }
    html:not(.dark) .topbar {
      background: rgba(255, 255, 255, 0.85);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      font-weight: 700;
      font-size: 16px;
      letter-spacing: -0.01em;
    }
    .brand-icon {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      overflow: hidden;
      flex-shrink: 0;
      border: 1px solid var(--border);
      background: #000;
    }
    .brand-icon img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .theme-btn {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--card);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .theme-btn:hover { background: var(--muted); }
    .main-wrap {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px 16px;
    }
    .card {
      width: 100%;
      max-width: 420px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 28px 24px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.25);
    }
    .card-header {
      text-align: center;
      margin-bottom: 24px;
    }
    .card-logo {
      width: 68px;
      height: 68px;
      border-radius: 14px;
      overflow: hidden;
      margin: 0 auto 14px;
      border: 1px solid var(--border);
      box-shadow: 0 8px 24px rgba(90, 75, 218, 0.22);
      background: #000;
    }
    .card-logo img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .card-title {
      margin: 0;
      font-size: 22px;
      font-weight: 700;
    }
    .card-sub {
      margin: 6px 0 0;
      font-size: 13px;
      color: var(--muted-fg);
    }
    .field-label {
      display: block;
      font-size: 12px;
      font-weight: 600;
      color: var(--muted-fg);
      margin-bottom: 8px;
    }
    .phone-row {
      display: flex;
      align-items: stretch;
      border: 1px solid var(--border);
      border-radius: 11px;
      overflow: hidden;
      background: var(--input-bg);
      margin-bottom: 14px;
    }
    .phone-row:focus-within, .otp-input:focus {
      border-color: var(--accent);
      outline: none;
    }
    .country-code {
      padding: 12px 14px;
      font-size: 14px;
      font-weight: 600;
      border-right: 1px solid var(--border);
      color: var(--muted-fg);
      display: flex;
      align-items: center;
      user-select: none;
    }
    .phone-input {
      flex: 1;
      border: 0;
      background: transparent;
      padding: 12px 14px;
      font-size: 15px;
      letter-spacing: 0.04em;
      min-width: 0;
    }
    .phone-input:focus { outline: none; }
    .otp-input {
      width: 100%;
      border: 1px solid var(--border);
      border-radius: 11px;
      background: var(--input-bg);
      padding: 12px 14px;
      font-size: 18px;
      font-weight: 600;
      letter-spacing: 0.25em;
      text-align: center;
      margin-bottom: 14px;
    }
    .btn-primary {
      width: 100%;
      padding: 12px 16px;
      border-radius: 11px;
      border: 0;
      background: var(--accent);
      color: #ffffff;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s ease, opacity 0.15s ease;
    }
    .btn-primary:hover:not(:disabled) { background: var(--accent-hover); }
    .btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }
    .btn-verify { background: #16a34a; }
    .btn-verify:hover:not(:disabled) { background: #15803d; }
    .step2-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--muted);
      font-size: 13px;
      margin-bottom: 14px;
    }
    .link-btn {
      background: transparent;
      border: 0;
      color: var(--accent);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      padding: 2px 4px;
    }
    .link-btn:hover { text-decoration: underline; }
    .link-btn:disabled { opacity: 0.5; cursor: not-allowed; text-decoration: none; }
    .resend-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-top: 12px;
      flex-wrap: wrap;
    }
    .msg-box {
      margin-top: 14px;
      min-height: 20px;
      font-size: 13px;
      text-align: center;
      border-radius: 9px;
      padding: 0;
    }
    .msg-box.active { padding: 9px 12px; }
    .msg-err { background: rgba(220, 38, 38, 0.14); color: #f87171; border: 1px solid rgba(220, 38, 38, 0.35); }
    .msg-ok { background: rgba(22, 163, 74, 0.14); color: #4ade80; border: 1px solid rgba(22, 163, 74, 0.35); }
    .msg-info { background: rgba(90, 75, 218, 0.14); color: #a5b4fc; border: 1px solid rgba(90, 75, 218, 0.35); }
    html:not(.dark) .msg-err { color: #b91c1c; }
    html:not(.dark) .msg-ok { color: #15803d; }
    html:not(.dark) .msg-info { color: #4338ca; }
    .hidden { display: none; }
    .footer-links {
      margin-top: 22px;
      padding-top: 16px;
      border-top: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 16px;
      font-size: 12px;
      color: var(--muted-fg);
    }
    .footer-links a:hover { color: var(--fg); text-decoration: underline; }
    .powered {
      margin-top: 12px;
      text-align: center;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--muted-fg);
    }
  </style>
  <script>
    (function(){
      try {
        var t = localStorage.getItem('USER_THEME') || localStorage.getItem('GB_THEME');
        var dark = t === 'DARK' || t === 'dark' || (!t && (!window.matchMedia || window.matchMedia('(prefers-color-scheme: dark)').matches)) || (t === 'SYSTEM' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
        if (dark) document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
      } catch(e) { document.documentElement.classList.add('dark'); }
    })();
  </script>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <div class="brand-icon"><img src="${ICON_LOCAL_PATH}" alt="${escapeHtml(BRAND_NAME)} logo" width="40" height="40"/></div>
      <span>${escapeHtml(BRAND_NAME)}</span>
    </div>
    <button type="button" id="gb-login-theme" class="theme-btn" aria-label="Toggle theme">
      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path></svg>
    </button>
  </header>

  <main class="main-wrap">
    <section class="card" aria-label="Student Sign In">
      <div class="card-header">
        <div class="card-logo"><img src="${ICON_LOCAL_PATH}" alt="${escapeHtml(BRAND_NAME)}" width="68" height="68"/></div>
        <h1 class="card-title">Welcome to ${escapeHtml(BRAND_NAME)}</h1>
        <p class="card-sub">Sign in with your PW registered mobile number to unlock Batches, Live &amp; Recorded Lectures, Notes PDFs &amp; Tests.</p>
      </div>

      <form id="gb-login-step1" autocomplete="on">
        <label for="gb-login-phone" class="field-label">Mobile Number</label>
        <div class="phone-row">
          <span class="country-code">+91</span>
          <input id="gb-login-phone" name="phoneNumber" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel-national" placeholder="Enter 10-digit mobile number" class="phone-input" required autofocus/>
        </div>
        <button id="gb-send-otp-btn" type="submit" class="btn-primary">Send OTP</button>
      </form>

      <form id="gb-login-step2" class="hidden" autocomplete="one-time-code">
        <div class="step2-meta">
          <span>OTP sent to <strong id="gb-phone-display">+91</strong></span>
          <button id="gb-change-phone-btn" type="button" class="link-btn">Change number</button>
        </div>
        <label id="gb-otp-label" for="gb-login-otp" class="field-label">Enter OTP</label>
        <input id="gb-login-otp" name="otp" type="text" inputmode="numeric" maxlength="8" autocomplete="one-time-code" placeholder="••••••" class="otp-input" required/>
        <button id="gb-verify-otp-btn" type="submit" class="btn-primary btn-verify">Verify &amp; Enter</button>
        <div class="resend-row">
          <button id="gb-resend-sms-btn" type="button" class="link-btn">Resend SMS OTP</button>
          <button id="gb-resend-wa-btn" type="button" class="link-btn">WhatsApp / App OTP</button>
        </div>
      </form>

      <div id="gb-login-msg" class="msg-box" role="status" aria-live="polite"></div>

      <div class="footer-links">
        <a href="${TELEGRAM_URL}" target="_blank" rel="noopener noreferrer">Join Telegram</a>
        <span>•</span>
        <a href="${CONTACT_SUPPORT_URL}" target="_blank" rel="noopener noreferrer">Contact Support</a>
      </div>
      <div class="powered">POWERED BY GB STUDY</div>
    </section>
  </main>

  <script>
    (function(){
      var REDIRECT_TO = ${JSON.stringify(safeRedirect)};
      var step1 = document.getElementById('gb-login-step1');
      var step2 = document.getElementById('gb-login-step2');
      var phoneInput = document.getElementById('gb-login-phone');
      var otpInput = document.getElementById('gb-login-otp');
      var otpLabel = document.getElementById('gb-otp-label');
      var sendBtn = document.getElementById('gb-send-otp-btn');
      var verifyBtn = document.getElementById('gb-verify-otp-btn');
      var changeBtn = document.getElementById('gb-change-phone-btn');
      var resendSmsBtn = document.getElementById('gb-resend-sms-btn');
      var resendWaBtn = document.getElementById('gb-resend-wa-btn');
      var phoneDisplay = document.getElementById('gb-phone-display');
      var msgBox = document.getElementById('gb-login-msg');
      var themeBtn = document.getElementById('gb-login-theme');
      var currentPhone = '';
      var expectedOtpLen = 6;
      var inFlight = false;
      var cooldownLeft = 0;
      var cooldownTimer = null;

      if (themeBtn) {
        themeBtn.addEventListener('click', function(){
          var isDark = document.documentElement.classList.contains('dark');
          if (isDark) {
            document.documentElement.classList.remove('dark');
            try { localStorage.setItem('USER_THEME', 'LIGHT'); localStorage.setItem('GB_THEME', 'light'); } catch(e) {}
          } else {
            document.documentElement.classList.add('dark');
            try { localStorage.setItem('USER_THEME', 'DARK'); localStorage.setItem('GB_THEME', 'dark'); } catch(e) {}
          }
        });
      }

      function setMsg(text, kind) {
        if (!text) {
          msgBox.textContent = '';
          msgBox.className = 'msg-box';
          return;
        }
        msgBox.textContent = text;
        msgBox.className = 'msg-box active ' + (kind === 'ok' ? 'msg-ok' : kind === 'info' ? 'msg-info' : 'msg-err');
      }

      function applyOtpMeta(payload) {
        var len = Number(payload && payload.codeLength);
        if (!len || len < 4 || len > 8) {
          len = payload && payload.otpFlow === 'app' ? 4 : 6;
        }
        expectedOtpLen = len;
        if (otpLabel) otpLabel.textContent = 'Enter ' + len + '-Digit OTP';
        otpInput.placeholder = '•'.repeat(len);
      }

      async function readAuthJson(res) {
        var raw = '';
        try { raw = await res.text(); } catch(e) {}
        try {
          var parsed = raw ? JSON.parse(raw) : {};
          if (parsed && typeof parsed === 'object') return parsed;
        } catch(e) {}
        return { success: false, message: res.status >= 500 ? 'Server error (' + res.status + '). Please try again.' : 'Unexpected server response.' };
      }

      function startCooldown(sec) {
        cooldownLeft = sec || 30;
        clearInterval(cooldownTimer);
        function updateLabels() {
          if (cooldownLeft > 0) {
            resendSmsBtn.disabled = true;
            resendWaBtn.disabled = true;
            resendSmsBtn.textContent = 'Resend SMS (' + cooldownLeft + 's)';
            resendWaBtn.textContent = 'WhatsApp / App (' + cooldownLeft + 's)';
          } else {
            resendSmsBtn.disabled = false;
            resendWaBtn.disabled = false;
            resendSmsBtn.textContent = 'Resend SMS OTP';
            resendWaBtn.textContent = 'WhatsApp / App OTP';
            clearInterval(cooldownTimer);
          }
        }
        updateLabels();
        cooldownTimer = setInterval(function(){
          cooldownLeft = Math.max(0, cooldownLeft - 1);
          updateLabels();
        }, 1000);
      }

      function normalizePhone(raw) {
        return String(raw || '').replace(/\\D/g, '').slice(-10);
      }

      step1.addEventListener('submit', async function(e){
        e.preventDefault();
        if (inFlight) return;
        var ph = normalizePhone(phoneInput.value);
        if (!/^[6-9]\\d{9}$/.test(ph)) {
          setMsg('Please enter a valid 10-digit Indian mobile number.', 'err');
          phoneInput.focus();
          return;
        }
        inFlight = true;
        sendBtn.disabled = true;
        sendBtn.textContent = 'Sending OTP...';
        setMsg('Sending OTP to +91 ' + ph + '...', 'info');
        try {
          var r = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ phoneNumber: ph, smsType: 0 })
          });
          var j = await readAuthJson(r);
          if (!r.ok || !j.success) {
            throw new Error(j.message || 'Unable to send OTP. Please check your number.');
          }
          currentPhone = ph;
          applyOtpMeta(j);
          phoneDisplay.textContent = '+91 ' + ph;
          step1.classList.add('hidden');
          step2.classList.remove('hidden');
          var flowHint = j.otpFlow === 'app'
            ? 'Check your PW App / WhatsApp or SMS for your ' + expectedOtpLen + '-digit OTP.'
            : (j.message || 'OTP sent! Check your mobile messages.');
          setMsg(flowHint, 'ok');
          startCooldown(30);
          otpInput.value = '';
          otpInput.focus();
        } catch(err) {
          setMsg((err && err.message) || 'Failed to send OTP.', 'err');
        } finally {
          inFlight = false;
          sendBtn.disabled = false;
          sendBtn.textContent = 'Send OTP';
        }
      });

      changeBtn.addEventListener('click', function(){
        if (inFlight) return;
        clearInterval(cooldownTimer);
        step2.classList.add('hidden');
        step1.classList.remove('hidden');
        setMsg('', '');
        phoneInput.focus();
      });

      async function handleResend(smsType) {
        if (!currentPhone || cooldownLeft > 0 || inFlight) return;
        inFlight = true;
        resendSmsBtn.disabled = true;
        resendWaBtn.disabled = true;
        setMsg(smsType === 1 ? 'Sending WhatsApp / App OTP...' : 'Resending SMS OTP...', 'info');
        try {
          var r = await fetch('/api/auth/resend-otp?smsType=' + smsType, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ phoneNumber: currentPhone })
          });
          var j = await readAuthJson(r);
          if (!r.ok || !j.success) {
            throw new Error(j.message || 'Failed to resend OTP');
          }
          applyOtpMeta(j);
          setMsg(j.message || 'OTP resent successfully!', 'ok');
          startCooldown(30);
        } catch(err) {
          resendSmsBtn.disabled = false;
          resendWaBtn.disabled = false;
          setMsg((err && err.message) || 'Unable to resend OTP.', 'err');
        } finally {
          inFlight = false;
        }
      }

      resendSmsBtn.addEventListener('click', function(){ handleResend(0); });
      resendWaBtn.addEventListener('click', function(){ handleResend(1); });

      step2.addEventListener('submit', async function(e){
        e.preventDefault();
        if (inFlight) return;
        var otp = String(otpInput.value || '').replace(/\\D/g, '').trim();
        if (otp.length < 4) {
          setMsg('Please enter the OTP received on your number.', 'err');
          otpInput.focus();
          return;
        }
        inFlight = true;
        verifyBtn.disabled = true;
        verifyBtn.textContent = 'Verifying...';
        setMsg('Verifying OTP...', 'info');
        try {
          var r = await fetch('/api/auth/verify-otp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ phoneNumber: currentPhone, otp: otp })
          });
          var j = await readAuthJson(r);
          if (!r.ok || !j.success) {
            throw new Error(j.message || 'Incorrect or expired OTP.');
          }
          if (j.user) {
            try { localStorage.setItem('USER_DATA', JSON.stringify(j.user)); } catch(ex) {}
          }
          setMsg('Login successful! Entering ' + ${JSON.stringify(BRAND_NAME)} + '...', 'ok');
          setTimeout(function(){ window.location.replace(REDIRECT_TO); }, 250);
        } catch(err) {
          setMsg((err && err.message) || 'Verification failed.', 'err');
          verifyBtn.disabled = false;
          verifyBtn.textContent = 'Verify & Enter';
        } finally {
          inFlight = false;
        }
      });
    })();
  </script>
</body>
</html>`;
}
