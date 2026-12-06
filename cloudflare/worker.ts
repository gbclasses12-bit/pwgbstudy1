import {
  BRAND_NAME,
  DEFAULT_UA,
  GB_MEDIA_PATH,
  HLS_DVR_QUERY_KEYS,
  HLS_SIGNING_QUERY_KEYS,
  HOP_BY_HOP_REQUEST_HEADERS,
  HOP_BY_HOP_RESPONSE_HEADERS,
  ICON_DIRECT_URL,
  ICON_LOCAL_PATH,
  ICON_PAGE_URL,
  PW_HOST,
  PW_ORIGIN,
  UI_HOST,
  UI_ORIGIN,
  buildServerInfoFallbackJson,
  computeLiveStartEpochSec,
  extractHex24,
  inspectUserAccessToken,
  isAllowedExternalMediaUrl,
  isHex24,
  isSameOriginRequest,
  isUiBlockedOrRateLimitedHtml,
  mapPwApiRequestToUiPath,
  mapUiApiRequestToPwPath,
  rewriteCspHeader,
  rewriteNtHtmlOrRsc,
  rewriteNtJsChunk,
  rewriteNtJsonResponse,
  sanitizeRedirectPath,
  shouldFallbackApiToPw,
  shouldFallbackPwToUi,
  shouldRouteApiToPwDirect,
} from '../lib/gb-hybrid.ts';
import {
  DEFAULT_UI_CSS_PATHS,
  isFallbackUiPath,
  renderFallbackPageHtml,
  renderLoginGateHtml,
} from '../lib/gb-fallback-pages.ts';

let cachedUiCssPaths: string[] = DEFAULT_UI_CSS_PATHS;
function extractAndCacheCssPaths(html: string) {
  const matches = html.match(/\/_next\/static\/css\/[a-zA-Z0-9._-]+\.css/g);
  if (matches && matches.length > 0) {
    cachedUiCssPaths = [...new Set(matches)];
  }
}

const STATIC_CACHE_MAX = 80;
const staticAssetCache = new Map<string, {bytes: Uint8Array; contentType: string}>();
const DPP_TEST_CACHE_MAX = 50;
const cachedDppTests = new Map<string, string>();
let cachedUiBatchPage1: unknown[] = [];
let cachedServerInfoJson = '';
let uiCooldownUntil = 0;

function markUiLimited() {
  uiCooldownUntil = Date.now() + 30_000;
}

function isUiCoolingDown(): boolean {
  return Date.now() < uiCooldownUntil;
}

function isUiBlockedStatus(status: number): boolean {
  return status === 402 || status === 403 || status === 429 || status >= 500;
}

function cacheStaticAsset(key: string, bytes: Uint8Array, contentType: string) {
  if (staticAssetCache.size >= STATIC_CACHE_MAX) {
    const firstKey = staticAssetCache.keys().next().value;
    if (firstKey) staticAssetCache.delete(firstKey);
  }
  staticAssetCache.set(key, {bytes, contentType});
}

function cacheDppTestJson(key: string, jsonText: string) {
  if (cachedDppTests.size >= DPP_TEST_CACHE_MAX) {
    const firstKey = cachedDppTests.keys().next().value;
    if (firstKey) cachedDppTests.delete(firstKey);
  }
  cachedDppTests.set(key, jsonText);
}

declare const __BUILD_MEDIA_SECRET__: string;
const FALLBACK_BUILD_SECRET =
  typeof __BUILD_MEDIA_SECRET__ === 'string' && __BUILD_MEDIA_SECRET__.length >= 16
    ? __BUILD_MEDIA_SECRET__
    : 'gb-study-cf-pages-default-media-key-2026';

interface CfAssetsFetcher {
  fetch(input: Request | string): Promise<Response>;
}

interface CfEnv {
  ASSETS?: CfAssetsFetcher;
  MEDIA_PROXY_SECRET?: string;
  PW_API_KEY?: string;
  PW_ACCESS_TOKEN?: string;
  PW_VERIFY_COOKIE?: string;
  UI_VIDEO_COOKIE?: string;
}

interface UpstreamCreds {
  pwApiKey: string;
  pwAccessToken: string;
  pwVerifyCookie: string;
  uiVideoCookie: string;
}

const EMPTY_CREDS: UpstreamCreds = {
  pwApiKey: '',
  pwAccessToken: '',
  pwVerifyCookie: '',
  uiVideoCookie: '',
};

const PW_AUTH_MUTATING_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/verify-otp',
  '/api/auth/resend-otp',
  '/api/auth/logout',
]);

function getUpstreamCreds(env: CfEnv): UpstreamCreds {
  return {
    pwApiKey: (env.PW_API_KEY || '').trim(),
    pwAccessToken: (env.PW_ACCESS_TOKEN || '').trim(),
    pwVerifyCookie: (env.PW_VERIFY_COOKIE || '').trim(),
    uiVideoCookie: (env.UI_VIDEO_COOKIE || '').trim(),
  };
}

async function signUserAuthMarker(secret: string, ttlSeconds = 2592000): Promise<string> {
  const expMs = Date.now() + ttlSeconds * 1000;
  const payload = `v1.${expMs}`;
  const sig = await signMediaHmac(payload, secret);
  return `${payload}.${sig}`;
}

async function verifyUserAuthMarker(raw: string | undefined | null, secret: string): Promise<boolean> {
  const val = String(raw || '').trim();
  if (!val) return false;
  const parts = val.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const expMs = Number(parts[1]);
  if (!Number.isFinite(expMs) || expMs <= Date.now() + 10_000) return false;
  return verifyMediaHmac(`${parts[0]}.${parts[1]}`, parts[2], secret);
}

function isValidUserAccessToken(token?: string | null): boolean {
  return inspectUserAccessToken(token) === 'valid_jwt';
}

async function isAuthenticatedUser(
  cookies: Map<string, string>,
  creds: UpstreamCreds,
  secret: string,
): Promise<boolean> {
  if (creds.pwApiKey || creds.pwAccessToken) return true;
  const tokenKind = inspectUserAccessToken(cookies.get('accessToken'));
  if (tokenKind === 'empty' || tokenKind === 'invalid_jwt') return false;
  const marker = cookies.get('gb_user_auth');
  if (await verifyUserAuthMarker(marker, secret)) return true;
  return tokenKind === 'valid_jwt' && marker === '1';
}

function buildClearAuthCookies(isHttps: boolean): string[] {
  return ['accessToken', 'refreshToken', 'gb_user_auth', 'deltaverse_cf_verify'].map((name) =>
    buildAuthCookieHeader(name, '', 0, isHttps),
  );
}

function isPublicGatePath(method: string, pathname: string): boolean {
  if (
    pathname === ICON_LOCAL_PATH ||
    pathname === '/gb-icon.png' ||
    pathname === '/favicon.ico' ||
    pathname === '/_next/image' ||
    pathname === '/gb-study-cloudflare-pages.zip'
  ) {
    return true;
  }
  if (
    method === 'GET' &&
    (pathname.startsWith('/_next/static/') ||
      /\.(?:css|js|mjs|png|jpg|jpeg|svg|webp|ico|woff2?)$/i.test(pathname))
  ) {
    return true;
  }
  if (
    pathname === '/api/auth/login' ||
    pathname === '/api/auth/verify-otp' ||
    pathname === '/api/auth/resend-otp' ||
    pathname === '/api/auth/logout' ||
    pathname === '/api/auth/session' ||
    pathname === '/api/auth/serverInfo' ||
    pathname === '/api/video-security/status' ||
    pathname === '/api/video-security/verify'
  ) {
    return true;
  }
  if (
    method === 'POST' &&
    (pathname === '/api/track-anon' ||
      pathname === '/api/origin-beacon' ||
      pathname === '/api/verify/diag' ||
      pathname === '/api/log')
  ) {
    return true;
  }
  return false;
}

function mergeCookieString(target: Map<string, string>, rawCookieStr: string, overwrite = false): void {
  if (!rawCookieStr) return;
  for (const part of rawCookieStr.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key && val && (overwrite || !target.has(key))) {
      target.set(key, val);
    }
  }
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64u: string): Uint8Array {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function utf8ToBase64Url(str: string): string {
  return bytesToBase64Url(textEncoder.encode(str));
}

function base64UrlToUtf8(b64u: string): string {
  return textDecoder.decode(base64UrlToBytes(b64u));
}

let cachedHmacKey: {secret: string; key: CryptoKey} | null = null;

async function getHmacKey(secret: string): Promise<CryptoKey> {
  if (cachedHmacKey && cachedHmacKey.secret === secret) {
    return cachedHmacKey.key;
  }
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    {name: 'HMAC', hash: 'SHA-256'},
    false,
    ['sign'],
  );
  cachedHmacKey = {secret, key};
  return key;
}

async function signMediaHmac(encodedUrl: string, secret: string): Promise<string> {
  const key = await getHmacKey(secret);
  const sigBuf = await crypto.subtle.sign('HMAC', key, textEncoder.encode(encodedUrl));
  return bytesToBase64Url(new Uint8Array(sigBuf));
}

async function verifyMediaHmac(encodedUrl: string, sig: string, secret: string): Promise<boolean> {
  if (!encodedUrl || !sig) return false;
  const expected = await signMediaHmac(encodedUrl, secret);
  const a = textEncoder.encode(expected);
  const b = textEncoder.encode(sig);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function signMediaProxyUrl(targetUrl: string, proxyOrigin: string, secret: string): Promise<string> {
  const parsed = isAllowedExternalMediaUrl(targetUrl);
  if (!parsed) return targetUrl;
  const encoded = utf8ToBase64Url(parsed.toString());
  const sig = await signMediaHmac(encoded, secret);
  return `${proxyOrigin}${GB_MEDIA_PATH}?u=${encodeURIComponent(encoded)}&sig=${encodeURIComponent(sig)}`;
}

async function rewriteHlsPlaylist(
  playlist: string,
  baseUpstreamUrl: string,
  proxyOrigin: string,
  secret: string,
  extraAuthParams?: URLSearchParams,
): Promise<string> {
  let baseParsed: URL | null = null;
  try {
    baseParsed = new URL(baseUpstreamUrl);
  } catch {
    baseParsed = null;
  }

  const isMasterPlaylist = /#EXT-X-STREAM-INF|#EXT-X-MEDIA/i.test(playlist);

  const sharedAuthParams = new URLSearchParams();
  for (const key of HLS_SIGNING_QUERY_KEYS) {
    const val = baseParsed?.searchParams.get(key) || extraAuthParams?.get(key);
    if (val) sharedAuthParams.set(key, val);
  }

  let prefixStr = '';
  let encodedPrefix = '';
  let encodedAuth = '';
  let prefixSig = '';
  if (baseParsed && (baseParsed.protocol === 'https:' || baseParsed.protocol === 'http:')) {
    const dirPath = baseParsed.pathname.replace(/\/[^/]*$/, '/');
    const candidatePrefix = `${baseParsed.origin}${dirPath}`;
    if (isAllowedExternalMediaUrl(candidatePrefix)) {
      prefixStr = candidatePrefix;
      encodedPrefix = utf8ToBase64Url(prefixStr);
      encodedAuth = sharedAuthParams.toString() ? utf8ToBase64Url(sharedAuthParams.toString()) : '';
      prefixSig = await signMediaHmac(`pfx:${encodedPrefix}:${encodedAuth}`, secret);
    }
  }

  const rewriteUri = async (rawUri: string): Promise<string> => {
    const trimmed = rawUri.trim();
    if (!trimmed || trimmed.startsWith('#')) return rawUri;
    if (/^(?:data|blob|skd|mailto|javascript):/i.test(trimmed)) return rawUri;
    try {
      const resolved = new URL(trimmed, baseUpstreamUrl);
      if (resolved.origin === proxyOrigin) return resolved.toString();
      if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return rawUri;

      if ((resolved.origin === PW_ORIGIN || resolved.origin === UI_ORIGIN) && resolved.pathname.startsWith('/api/')) {
        return `${proxyOrigin}${resolved.pathname}${resolved.search}`;
      }

      const isSubPlaylist = isMasterPlaylist || /\.m3u8(?:[?#]|$)/i.test(resolved.pathname);

      // Fast path: 1 HMAC for all media segments inside base directory (keeps CF CPU < 2ms on 2h+ streams)
      if (!isSubPlaylist && prefixStr && prefixSig) {
        const resolvedStr = resolved.toString();
        if (resolvedStr.startsWith(prefixStr)) {
          const rel = resolvedStr.slice(prefixStr.length);
          if (rel && !rel.startsWith('/') && !rel.includes('..') && !rel.includes('@')) {
            const authQ = encodedAuth ? `&a=${encodeURIComponent(encodedAuth)}` : '';
            return `${proxyOrigin}${GB_MEDIA_PATH}?p=${encodeURIComponent(encodedPrefix)}${authQ}&psig=${encodeURIComponent(prefixSig)}&f=${encodeURIComponent(rel)}`;
          }
        }
      }

      for (const key of HLS_SIGNING_QUERY_KEYS) {
        if (
          baseParsed &&
          resolved.origin === baseParsed.origin &&
          baseParsed.searchParams.has(key) &&
          !resolved.searchParams.has(key)
        ) {
          resolved.searchParams.set(key, baseParsed.searchParams.get(key)!);
        }
        if (extraAuthParams && extraAuthParams.has(key) && !resolved.searchParams.has(key)) {
          resolved.searchParams.set(key, extraAuthParams.get(key)!);
        }
      }

      if (isSubPlaylist) {
        for (const key of HLS_DVR_QUERY_KEYS) {
          if (
            baseParsed &&
            resolved.origin === baseParsed.origin &&
            baseParsed.searchParams.has(key) &&
            !resolved.searchParams.has(key)
          ) {
            resolved.searchParams.set(key, baseParsed.searchParams.get(key)!);
          }
          if (extraAuthParams && extraAuthParams.has(key) && !resolved.searchParams.has(key)) {
            resolved.searchParams.set(key, extraAuthParams.get(key)!);
          }
        }
      }

      return await signMediaProxyUrl(resolved.toString(), proxyOrigin, secret);
    } catch {
      return rawUri;
    }
  };

  const lines = playlist.split(/\r?\n/);
  const outLines = await Promise.all(
    lines.map(async (line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        const uriMatches = [...line.matchAll(/URI="([^"]+)"/gi)];
        if (uriMatches.length === 0) return line;
        let rebuilt = line;
        for (const m of uriMatches) {
          const replacement = await rewriteUri(m[1]);
          rebuilt = rebuilt.replace(m[0], `URI="${replacement}"`);
        }
        return rebuilt;
      }
      return rewriteUri(trimmed);
    }),
  );
  return outLines.join('\n');
}

async function rewriteDashManifest(
  manifest: string,
  baseUpstreamUrl: string,
  proxyOrigin: string,
  secret: string,
): Promise<string> {
  let out = manifest.replace(/https:\/\/pw\.delta-verse\.xyz/g, proxyOrigin);
  const matches = [...out.matchAll(/<BaseURL>([^<]+)<\/BaseURL>/gi)];
  for (const m of matches) {
    const rawUrl = m[1];
    const trimmed = rawUrl.trim();
    if (!trimmed) continue;
    try {
      const resolved = new URL(trimmed, baseUpstreamUrl);
      if (resolved.origin === proxyOrigin) {
        out = out.replace(m[0], `<BaseURL>${resolved.toString()}</BaseURL>`);
      } else if (resolved.origin === PW_ORIGIN && resolved.pathname.startsWith('/api/')) {
        out = out.replace(m[0], `<BaseURL>${proxyOrigin}${resolved.pathname}${resolved.search}</BaseURL>`);
      } else if (resolved.protocol === 'https:' || resolved.protocol === 'http:') {
        const signed = await signMediaProxyUrl(resolved.toString(), proxyOrigin, secret);
        out = out.replace(m[0], `<BaseURL>${signed}</BaseURL>`);
      }
    } catch {
      // Leave invalid BaseURL untouched
    }
  }
  return out;
}

function sniffManifestKind(headBytes: string): 'dash' | 'hls' | 'binary' {
  const head = headBytes.replace(/^\uFEFF/, '').trimStart();
  if (head.startsWith('#EXTM3U')) return 'hls';
  if (head.startsWith('<MPD') || (head.startsWith('<?xml') && head.includes('<MPD'))) return 'dash';
  return 'binary';
}

let cachedIcon: {buffer: ArrayBuffer; contentType: string} | null = null;
let iconPromise: Promise<{buffer: ArrayBuffer; contentType: string}> | null = null;

async function fetchIconAsset(): Promise<{buffer: ArrayBuffer; contentType: string}> {
  if (cachedIcon) return cachedIcon;
  if (iconPromise) return iconPromise;

  iconPromise = (async () => {
    try {
      const directRes = await fetch(ICON_DIRECT_URL, {headers: {'User-Agent': DEFAULT_UA}});
      if (directRes.ok) {
        const contentType = directRes.headers.get('content-type') || 'image/png';
        if (contentType.startsWith('image/')) {
          const buffer = await directRes.arrayBuffer();
          cachedIcon = {buffer, contentType};
          return cachedIcon;
        }
      }
    } catch {
      // Fallback to ibb.co page
    }

    const pageRes = await fetch(ICON_PAGE_URL, {headers: {'User-Agent': DEFAULT_UA}});
    const html = await pageRes.text();
    const match = html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i);
    if (!match || !match[1]) throw new Error('Unable to resolve icon URL');
    const resolvedUrl = new URL(match[1]);
    if (resolvedUrl.protocol !== 'https:') throw new Error('Invalid icon protocol');
    const imgRes = await fetch(resolvedUrl.toString(), {headers: {'User-Agent': DEFAULT_UA}});
    if (!imgRes.ok) throw new Error(`Icon fetch failed with ${imgRes.status}`);
    const buffer = await imgRes.arrayBuffer();
    const contentType = imgRes.headers.get('content-type') || 'image/png';
    cachedIcon = {buffer, contentType};
    return cachedIcon;
  })();

  try {
    return await iconPromise;
  } finally {
    iconPromise = null;
  }
}

function isHttpsRequest(req: Request, url: URL): boolean {
  if (url.protocol === 'https:') return true;
  const protoHeader = (req.headers.get('x-forwarded-proto') || '').toLowerCase();
  if (protoHeader.includes('https')) return true;
  if ((req.headers.get('x-forwarded-ssl') || '').toLowerCase() === 'on') return true;
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host)
    .split(',')[0]
    .trim()
    .toLowerCase();
  const hostName = host.replace(/:\d+$/, '');
  return Boolean(
    hostName &&
      hostName !== 'localhost' &&
      hostName !== '127.0.0.1' &&
      hostName !== '0.0.0.0' &&
      hostName !== '[::1]',
  );
}

function getProxyOrigin(req: Request, url: URL): string {
  const proto = isHttpsRequest(req, url) ? 'https' : 'http';
  const hostHeader = (req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host || 'localhost')
    .split(',')[0]
    .trim();
  return `${proto}://${hostHeader}`;
}

function parseCookieMap(cookieHeader: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) map.set(key, val);
  }
  return map;
}

function serializeCookieMap(map: Map<string, string>): string {
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function formatSetCookieForProxy(rawCookie: string, isHttps: boolean): string {
  const parts = rawCookie
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return rawCookie;

  const [nameValue, ...attrs] = parts;
  const filtered: string[] = [nameValue];
  let hasPath = false;

  for (const attr of attrs) {
    const lower = attr.toLowerCase();
    if (lower.startsWith('domain=')) continue;
    if (lower.startsWith('samesite=')) continue;
    if (lower === 'secure') continue;
    if (lower === 'partitioned') continue;
    if (lower.startsWith('path=')) hasPath = true;
    filtered.push(attr);
  }

  if (!hasPath) filtered.push('Path=/');
  if (isHttps) {
    filtered.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    filtered.push('SameSite=Lax');
  }
  return filtered.join('; ');
}

function buildCookieHeaderValue(name: string, value: string, maxAgeSeconds: number, isHttps: boolean): string {
  const attrs = [`${name}=${encodeURIComponent(value)}`, 'Path=/', `Max-Age=${maxAgeSeconds}`];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  return attrs.join('; ');
}

function buildVerifyCookieHeader(verifyValue: string, maxAgeSeconds: number, isHttps: boolean): string {
  const attrs = [`deltaverse_cf_verify=${verifyValue}`, 'Path=/', 'HttpOnly', `Max-Age=${maxAgeSeconds}`];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  return attrs.join('; ');
}

function buildAuthCookieHeader(name: string, value: string, maxAgeSeconds: number, isHttps: boolean): string {
  const attrs = [`${name}=${value}`, 'Path=/', 'HttpOnly', `Max-Age=${maxAgeSeconds}`];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  return attrs.join('; ');
}

function getUpstreamUserAgent(req: Request): string {
  const ua = req.headers.get('user-agent') || '';
  if (ua.length >= 20 && /mozilla|chrome|safari|firefox|edg/i.test(ua) && !/headless/i.test(ua)) {
    return ua;
  }
  return DEFAULT_UA;
}

function buildUpstreamHeaders(
  req: Request,
  targetOrigin: string,
  cookieOverride?: string,
): Record<string, string> {
  const headers: Record<string, string> = {};
  req.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_REQUEST_HEADERS.has(lower)) return;
    headers[lower] = value;
  });

  headers['user-agent'] = getUpstreamUserAgent(req);

  if (cookieOverride !== undefined) {
    if (cookieOverride) {
      headers['cookie'] = cookieOverride;
    } else {
      delete headers['cookie'];
    }
  }

  if (headers['origin'] || !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) {
    headers['origin'] = targetOrigin;
  }

  const clientReferer = headers['referer'];
  if (clientReferer) {
    try {
      const refUrl = new URL(clientReferer);
      headers['referer'] = `${targetOrigin}${refUrl.pathname}${refUrl.search}`;
    } catch {
      headers['referer'] = `${targetOrigin}/study/batches`;
    }
  } else {
    headers['referer'] = `${targetOrigin}/study/batches`;
  }

  const accept = req.headers.get('accept') || '';
  if (!headers['sec-fetch-site']) headers['sec-fetch-site'] = 'same-origin';
  if (!headers['sec-fetch-mode']) headers['sec-fetch-mode'] = accept.includes('text/html') ? 'navigate' : 'cors';
  if (!headers['sec-fetch-dest']) headers['sec-fetch-dest'] = accept.includes('text/html') ? 'document' : 'empty';

  return headers;
}

interface VerifySessionCache {
  dv: string;
  verifyValue: string;
  expiresAt: number;
  minutes: number;
}

interface GuestSessionCache {
  dv: string;
  verifyValue: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

interface ScheduleMeta {
  subjectHex: string;
  urlType: string;
  startTime: string;
  classActiveTime: string;
  endTime: string;
}

let cachedVerifySession: VerifySessionCache | null = null;
let cachedGuestSession: GuestSessionCache | null = null;
let verifyCooldownUntil = 0;
let guestDisabledUntil = 0;
let verifyInFlightPromise: Promise<{
  ok: boolean;
  dvCookieSetHeader: string | null;
  verifyCookieSetHeader: string | null;
  verifyCookieValue: string | null;
  dvValue: string | null;
  minutes: number;
}> | null = null;
let guestInFlightPromise: Promise<GuestSessionCache | null> | null = null;
const scheduleMetaCache = new Map<string, {meta: ScheduleMeta; at: number}>();

function decodeJwtExpiryMs(jwt: string, fallbackMinutes = 18): number {
  try {
    const parts = jwt.split('.');
    if (parts.length >= 2) {
      const payload = JSON.parse(base64UrlToUtf8(parts[1])) as {exp?: number};
      if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
        return payload.exp * 1000;
      }
    }
  } catch {
    // Fallback TTL
  }
  return Date.now() + fallbackMinutes * 60 * 1000;
}

function promoteVerifyToken(verifyValue: string, dvValue?: string): void {
  if (!verifyValue) return;
  const now = Date.now();
  const expiresAt = decodeJwtExpiryMs(verifyValue, 20);
  if (expiresAt - now <= 60_000) return;
  if (!cachedVerifySession || expiresAt > cachedVerifySession.expiresAt) {
    cachedVerifySession = {
      dv: dvValue || cachedVerifySession?.dv || crypto.randomUUID(),
      verifyValue,
      expiresAt,
      minutes: Math.max(1, Math.round((expiresAt - now) / 60_000)),
    };
  }
}

function extractSetCookieValues(res: Response): string[] {
  const hdrs = res.headers as unknown as {getSetCookie?: () => string[]};
  if (typeof hdrs.getSetCookie === 'function') {
    return hdrs.getSetCookie();
  }
  const single = res.headers.get('set-cookie');
  return single ? [single] : [];
}

function extractCookieByName(cookies: string[], name: string): string | null {
  const prefix = `${name.toLowerCase()}=`;
  let match: string | null = null;
  for (const raw of cookies) {
    if (raw.trim().toLowerCase().startsWith(prefix)) {
      match = raw.trim();
    }
  }
  return match;
}

function parseCookieValueFromSetHeader(rawCookie: string, name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = rawCookie.match(new RegExp(`^${escaped}=([^;]*)`, 'i'));
  if (!match) return null;
  const val = match[1].trim();
  if (!val) return null;
  if (/max-age=0(?:;|$)/i.test(rawCookie)) return null;
  return val;
}

function dedupeSetCookies(cookies: string[]): string[] {
  const byName = new Map<string, string>();
  for (const cookie of cookies) {
    const eqIdx = cookie.indexOf('=');
    const name = eqIdx > 0 ? cookie.slice(0, eqIdx).trim() : cookie;
    byName.set(name, cookie);
  }
  return Array.from(byName.values());
}

function captureUpstreamSessionCookies(res: Response, reqCookies?: Map<string, string>, isGuestCreate = false): void {
  const dvValue = reqCookies?.get('dv');
  const reqVerify = reqCookies?.get('deltaverse_cf_verify');
  if (reqVerify && res.ok) {
    promoteVerifyToken(reqVerify, dvValue);
  }

  const rawList = extractSetCookieValues(res);
  if (rawList.length === 0) return;

  const rawVerify = extractCookieByName(rawList, 'deltaverse_cf_verify');
  if (rawVerify) {
    const verifyValue = parseCookieValueFromSetHeader(rawVerify, 'deltaverse_cf_verify');
    if (verifyValue) promoteVerifyToken(verifyValue, dvValue);
  }

  if (isGuestCreate && res.ok) {
    const accessRaw = extractCookieByName(rawList, 'accessToken');
    const refreshRaw = extractCookieByName(rawList, 'refreshToken');
    const accessToken = accessRaw ? parseCookieValueFromSetHeader(accessRaw, 'accessToken') : null;
    const refreshToken = refreshRaw ? parseCookieValueFromSetHeader(refreshRaw, 'refreshToken') : '';
    if (accessToken) {
      cachedGuestSession = {
        dv: dvValue || cachedVerifySession?.dv || crypto.randomUUID(),
        verifyValue: reqVerify || cachedVerifySession?.verifyValue || '',
        accessToken,
        refreshToken: refreshToken || '',
        expiresAt: Math.min(decodeJwtExpiryMs(accessToken, 60 * 12), Date.now() + 6 * 60 * 60 * 1000),
      };
    }
  }
}

async function acquireFallbackVerifySession(
  req: Request,
  url: URL,
  existingCookies: Map<string, string>,
  forceRefresh = false,
): Promise<{
  ok: boolean;
  dvCookieSetHeader: string | null;
  verifyCookieSetHeader: string | null;
  verifyCookieValue: string | null;
  dvValue: string | null;
  minutes: number;
}> {
  const isHttps = isHttpsRequest(req, url);
  const now = Date.now();

  if (!forceRefresh && cachedVerifySession && cachedVerifySession.expiresAt - now > 60_000) {
    const dvValue = existingCookies.get('dv') || cachedVerifySession.dv;
    const ttlSeconds = Math.max(60, Math.floor((cachedVerifySession.expiresAt - now) / 1000));
    return {
      ok: true,
      dvCookieSetHeader: existingCookies.get('dv') ? null : buildCookieHeaderValue('dv', dvValue, 63072000, isHttps),
      verifyCookieSetHeader: buildVerifyCookieHeader(cachedVerifySession.verifyValue, ttlSeconds, isHttps),
      verifyCookieValue: cachedVerifySession.verifyValue,
      dvValue,
      minutes: cachedVerifySession.minutes,
    };
  }

  if (now < verifyCooldownUntil) {
    return {
      ok: false,
      dvCookieSetHeader: null,
      verifyCookieSetHeader: null,
      verifyCookieValue: null,
      dvValue: existingCookies.get('dv') || null,
      minutes: 20,
    };
  }

  if (verifyInFlightPromise) {
    const shared = await verifyInFlightPromise;
    if (shared.ok && shared.verifyCookieValue && shared.dvValue) {
      const dvValue = existingCookies.get('dv') || shared.dvValue;
      return {
        ok: true,
        dvCookieSetHeader: existingCookies.get('dv') ? null : buildCookieHeaderValue('dv', dvValue, 63072000, isHttps),
        verifyCookieSetHeader: buildVerifyCookieHeader(shared.verifyCookieValue, shared.minutes * 60, isHttps),
        verifyCookieValue: shared.verifyCookieValue,
        dvValue,
        minutes: shared.minutes,
      };
    }
    return shared;
  }

  const ua = getUpstreamUserAgent(req);
  const cookies = new Map(existingCookies);
  let dvValue = !forceRefresh && cookies.get('dv') ? cookies.get('dv')! : crypto.randomUUID();
  let dvCreated = dvValue !== existingCookies.get('dv');
  cookies.set('dv', dvValue);

  verifyInFlightPromise = (async () => {
    const attemptFallback = async (attemptDv: string) => {
      const attemptCookies = new Map(cookies);
      attemptCookies.set('dv', attemptDv);
      const commonHeaders = {
        'content-type': 'application/json',
        'user-agent': ua,
        origin: PW_ORIGIN,
        referer: `${PW_ORIGIN}/study`,
        cookie: serializeCookieMap(attemptCookies),
        'sec-fetch-site': 'same-origin',
        'sec-fetch-mode': 'cors',
        'sec-fetch-dest': 'empty',
      };

      for (const reason of ['script', 'widget-timeout']) {
        await fetch(`${PW_ORIGIN}/api/verify/diag`, {
          method: 'POST',
          headers: commonHeaders,
          body: JSON.stringify({reason, code: '', host: PW_HOST}),
        });
      }

      return fetch(`${PW_ORIGIN}/api/verify/fallback`, {
        method: 'POST',
        headers: commonHeaders,
        body: JSON.stringify({attempts: 2, reason: 'widget-timeout', host: PW_HOST}),
      });
    };

    try {
      let fallbackRes = await attemptFallback(dvValue);
      if (fallbackRes.status === 429) {
        const data429 = (await fallbackRes.clone().json().catch(() => ({}))) as {
          code?: string;
          retryAfter?: number;
        };
        if (data429.code !== 'THROTTLED' && existingCookies.get('dv') === dvValue) {
          dvValue = crypto.randomUUID();
          dvCreated = true;
          fallbackRes = await attemptFallback(dvValue);
        }
      }

      const rawVerifyCookie = extractCookieByName(extractSetCookieValues(fallbackRes), 'deltaverse_cf_verify');
      const data = (await fallbackRes.json().catch(() => ({}))) as {
        ok?: boolean;
        minutes?: number;
        retryAfter?: number;
      };

      if (fallbackRes.status === 429) {
        const retrySec = Math.min(3600, Math.max(30, Number(data.retryAfter) || 120));
        verifyCooldownUntil = Date.now() + retrySec * 1000;
      }

      if (fallbackRes.ok && data.ok && rawVerifyCookie) {
        const verifyCookieValue = parseCookieValueFromSetHeader(rawVerifyCookie, 'deltaverse_cf_verify');
        if (verifyCookieValue) {
          const minutes = Number(data.minutes) || 20;
          cachedVerifySession = {
            dv: dvValue,
            verifyValue: verifyCookieValue,
            expiresAt: decodeJwtExpiryMs(verifyCookieValue, minutes),
            minutes,
          };
          verifyCooldownUntil = 0;
          return {
            ok: true,
            dvCookieSetHeader: dvCreated ? buildCookieHeaderValue('dv', dvValue, 63072000, isHttps) : null,
            verifyCookieSetHeader: formatSetCookieForProxy(rawVerifyCookie, isHttps),
            verifyCookieValue,
            dvValue,
            minutes,
          };
        }
      }
    } catch {
      // Fallback failed
    }

    return {
      ok: false,
      dvCookieSetHeader: dvCreated ? buildCookieHeaderValue('dv', dvValue, 63072000, isHttps) : null,
      verifyCookieSetHeader: null,
      verifyCookieValue: null,
      dvValue,
      minutes: 20,
    };
  })();

  try {
    return await verifyInFlightPromise;
  } finally {
    verifyInFlightPromise = null;
  }
}

async function ensureGuestSession(
  req: Request,
  url: URL,
  existingCookies: Map<string, string>,
  forceNew = false,
  creds: UpstreamCreds = EMPTY_CREDS,
): Promise<{
  ok: boolean;
  cookiesToInject: Map<string, string>;
  setCookies: string[];
}> {
  const isHttps = isHttpsRequest(req, url);
  const cookies = new Map(existingCookies);
  const setCookies: string[] = [];

  if (!forceNew && (cookies.get('accessToken') || creds.pwApiKey)) {
    return {ok: true, cookiesToInject: cookies, setCookies};
  }

  const isTokenAlive = (jwt?: string | null) => Boolean(jwt && decodeJwtExpiryMs(jwt, 0) > Date.now() + 30_000);

  if (!forceNew && cachedGuestSession && cachedGuestSession.expiresAt - Date.now() > 60_000) {
    const g = cachedGuestSession;
    let activeVerify = isTokenAlive(g.verifyValue)
      ? g.verifyValue
      : cachedVerifySession && cachedVerifySession.expiresAt - Date.now() > 30_000
        ? cachedVerifySession.verifyValue
        : '';
    if (!activeVerify) {
      const verify = await acquireFallbackVerifySession(req, url, cookies, false);
      if (verify.ok && verify.verifyCookieValue) {
        activeVerify = verify.verifyCookieValue;
        g.verifyValue = activeVerify;
        if (verify.dvValue) g.dv = verify.dvValue;
      }
    }
    if (activeVerify) {
      cookies.set('dv', g.dv);
      cookies.set('deltaverse_cf_verify', activeVerify);
      cookies.set('accessToken', g.accessToken);
      if (g.refreshToken) cookies.set('refreshToken', g.refreshToken);
      setCookies.push(buildCookieHeaderValue('dv', g.dv, 63072000, isHttps));
      setCookies.push(buildVerifyCookieHeader(activeVerify, 1200, isHttps));
      setCookies.push(buildAuthCookieHeader('accessToken', g.accessToken, 1296000, isHttps));
      if (g.refreshToken) setCookies.push(buildAuthCookieHeader('refreshToken', g.refreshToken, 2592000, isHttps));
      return {ok: true, cookiesToInject: cookies, setCookies};
    }
  }

  if (Date.now() < guestDisabledUntil) {
    return {ok: false, cookiesToInject: cookies, setCookies};
  }

  if (forceNew || !isTokenAlive(cookies.get('deltaverse_cf_verify'))) {
    cookies.delete('deltaverse_cf_verify');
    const verify = await acquireFallbackVerifySession(req, url, cookies, forceNew);
    if (verify.ok && verify.verifyCookieValue && verify.dvValue) {
      cookies.set('dv', verify.dvValue);
      cookies.set('deltaverse_cf_verify', verify.verifyCookieValue);
      if (verify.dvCookieSetHeader) setCookies.push(verify.dvCookieSetHeader);
      if (verify.verifyCookieSetHeader) setCookies.push(verify.verifyCookieSetHeader);
    }
  }

  const runCreateGuest = async (): Promise<GuestSessionCache | null> => {
    const ua = getUpstreamUserAgent(req);
    const attemptCreate = async (baseCookies: Map<string, string>) => {
      const attemptCookies = new Map(baseCookies);
      attemptCookies.delete('accessToken');
      attemptCookies.delete('refreshToken');
      return fetch(`${PW_ORIGIN}/api/guest/create`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': ua,
          origin: PW_ORIGIN,
          referer: `${PW_ORIGIN}/guest?redirect=%2Fstudy`,
          cookie: serializeCookieMap(attemptCookies),
          'sec-fetch-site': 'same-origin',
          'sec-fetch-mode': 'cors',
          'sec-fetch-dest': 'empty',
        },
        body: JSON.stringify({userName: 'Guest User'}),
      });
    };

    let gcRes = await attemptCreate(cookies);
    if (gcRes.status === 403) {
      const text = await gcRes.clone().text().catch(() => '');
      if (text.includes('LOGIN_REQUIRED')) {
        guestDisabledUntil = Date.now() + 15 * 60_000;
        cachedGuestSession = null;
        return null;
      }
      if (text.includes('HUMAN_CHECK_REQUIRED') || gcRes.headers.get('x-human-check') === 'required') {
        const refreshed = await acquireFallbackVerifySession(req, url, cookies, true);
        if (refreshed.ok && refreshed.verifyCookieValue && refreshed.dvValue) {
          cookies.set('dv', refreshed.dvValue);
          cookies.set('deltaverse_cf_verify', refreshed.verifyCookieValue);
          gcRes = await attemptCreate(cookies);
        }
      }
    }

    if (gcRes.ok) {
      const rawCookies = extractSetCookieValues(gcRes);
      const accessRaw = extractCookieByName(rawCookies, 'accessToken');
      const refreshRaw = extractCookieByName(rawCookies, 'refreshToken');
      const accessToken = accessRaw ? parseCookieValueFromSetHeader(accessRaw, 'accessToken') : null;
      const refreshToken = refreshRaw ? parseCookieValueFromSetHeader(refreshRaw, 'refreshToken') : '';
      if (accessToken) {
        guestDisabledUntil = 0;
        const session: GuestSessionCache = {
          dv: cookies.get('dv') || cachedVerifySession?.dv || crypto.randomUUID(),
          verifyValue: cookies.get('deltaverse_cf_verify') || cachedVerifySession?.verifyValue || '',
          accessToken,
          refreshToken: refreshToken || '',
          expiresAt: Math.min(decodeJwtExpiryMs(accessToken, 60 * 12), Date.now() + 6 * 60 * 60 * 1000),
        };
        cachedGuestSession = session;
        return session;
      }
    }
    return null;
  };

  let guest: GuestSessionCache | null = null;
  if (cookies.get('deltaverse_cf_verify')) {
    if (!guestInFlightPromise) {
      guestInFlightPromise = runCreateGuest().finally(() => {
        guestInFlightPromise = null;
      });
    }
    guest = await guestInFlightPromise;
  }

  if (!guest && cachedGuestSession && cachedGuestSession.expiresAt - Date.now() > 60_000) {
    guest = cachedGuestSession;
  }

  if (!guest) {
    return {ok: false, cookiesToInject: cookies, setCookies};
  }

  cookies.set('dv', guest.dv);
  if (guest.verifyValue) cookies.set('deltaverse_cf_verify', guest.verifyValue);
  cookies.set('accessToken', guest.accessToken);
  if (guest.refreshToken) cookies.set('refreshToken', guest.refreshToken);

  setCookies.push(buildCookieHeaderValue('dv', guest.dv, 63072000, isHttps));
  if (guest.verifyValue) setCookies.push(buildVerifyCookieHeader(guest.verifyValue, 1200, isHttps));
  setCookies.push(buildAuthCookieHeader('accessToken', guest.accessToken, 1296000, isHttps));
  if (guest.refreshToken) setCookies.push(buildAuthCookieHeader('refreshToken', guest.refreshToken, 2592000, isHttps));

  return {ok: true, cookiesToInject: cookies, setCookies};
}

let cachedUiAccess: {value: string; expiresAt: number} | null = null;
let uiAccessPromise: Promise<string> | null = null;

async function ensureUiAccessCookie(ua: string, forceRefresh = false): Promise<string> {
  if (isUiCoolingDown()) return '';
  if (!forceRefresh && cachedUiAccess && cachedUiAccess.expiresAt - Date.now() > 60_000) {
    return cachedUiAccess.value;
  }
  if (uiAccessPromise) return uiAccessPromise;

  uiAccessPromise = (async () => {
    try {
      const r = await fetch(`${UI_ORIGIN}/study/batches`, {
        headers: {'user-agent': ua, accept: 'text/html'},
        redirect: 'manual',
        signal: AbortSignal.timeout(6000),
      });
      if (isUiBlockedStatus(r.status)) {
        markUiLimited();
        return '';
      }
      const raw = extractCookieByName(extractSetCookieValues(r), 'studymeta_access');
      const val = raw ? parseCookieValueFromSetHeader(raw, 'studymeta_access') : null;
      if (val) {
        const expMs = decodeJwtExpiryMs(val, 60 * 12);
        if (expMs > Date.now() + 60_000) {
          cachedUiAccess = {
            value: val,
            expiresAt: Math.min(expMs, Date.now() + 12 * 60 * 60 * 1000),
          };
          return val;
        }
      }
      cachedUiAccess = null;
    } catch {
      markUiLimited();
    }
    return '';
  })().finally(() => {
    uiAccessPromise = null;
  });

  return uiAccessPromise;
}

function classifyPwFailure(res: Response, bodyText: string): 'auth' | 'throttled' | 'other' {
  if (res.status === 429 || bodyText.includes('THROTTLED')) return 'throttled';
  if (res.status === 401) return 'auth';
  if (
    res.status === 403 &&
    (bodyText.includes('LOGIN_REQUIRED') ||
      bodyText.includes('API_KEY_REQUIRED') ||
      bodyText.includes('Access denied') ||
      bodyText.includes('HUMAN_CHECK_REQUIRED') ||
      res.headers.get('x-human-check') === 'required')
  ) {
    return 'auth';
  }
  return 'other';
}

async function fetchPwWithAutoGuest(
  req: Request,
  url: URL,
  pathWithQuery: string,
  cookies: Map<string, string>,
  extraSetCookies: string[],
  init?: {method?: string; body?: ArrayBuffer; headers?: Record<string, string>; timeoutMs?: number},
  creds: UpstreamCreds = EMPTY_CREDS,
): Promise<Response> {
  const isAuthEndpoint = pathWithQuery.startsWith('/api/auth/');
  const effectiveCookies = new Map(cookies);
  if (isAuthEndpoint) {
    effectiveCookies.delete('accessToken');
    effectiveCookies.delete('refreshToken');
    effectiveCookies.delete('studymeta_access');
    effectiveCookies.delete('gb_user_auth');
    if (cachedVerifySession && cachedVerifySession.expiresAt - Date.now() > 60_000) {
      if (!effectiveCookies.has('dv') && cachedVerifySession.dv) {
        effectiveCookies.set('dv', cachedVerifySession.dv);
      }
      if (!effectiveCookies.has('deltaverse_cf_verify') && cachedVerifySession.verifyValue) {
        effectiveCookies.set('deltaverse_cf_verify', cachedVerifySession.verifyValue);
      }
    }
  } else {
    if (creds.pwVerifyCookie && !effectiveCookies.has('deltaverse_cf_verify')) {
      effectiveCookies.set('deltaverse_cf_verify', creds.pwVerifyCookie);
    }
    if (creds.pwAccessToken && !effectiveCookies.has('accessToken')) {
      effectiveCookies.set('accessToken', creds.pwAccessToken);
    }
  }

  if (!isAuthEndpoint && !effectiveCookies.get('accessToken') && !creds.pwApiKey && Date.now() >= guestDisabledUntil) {
    const guest = await ensureGuestSession(req, url, effectiveCookies, false, creds);
    if (guest.ok) {
      guest.cookiesToInject.forEach((v, k) => effectiveCookies.set(k, v));
      extraSetCookies.push(...guest.setCookies);
    }
  }

  const doFetch = async (cookieMap: Map<string, string>) => {
    let hdrs: Record<string, string>;
    if (isAuthEndpoint) {
      const cookieStr = serializeCookieMap(cookieMap);
      hdrs = {
        'user-agent': getUpstreamUserAgent(req),
        accept: 'application/json, text/plain, */*',
        'content-type': req.headers.get('content-type') || 'application/json',
        origin: PW_ORIGIN,
        referer: `${PW_ORIGIN}/auth`,
        'sec-fetch-site': 'same-origin',
        'sec-fetch-mode': 'cors',
        'sec-fetch-dest': 'empty',
      };
      if (cookieStr) {
        hdrs['cookie'] = cookieStr;
      }
    } else {
      hdrs = buildUpstreamHeaders(req, PW_ORIGIN, serializeCookieMap(cookieMap));
    }
    if (creds.pwApiKey && !hdrs['x-api-key']) {
      hdrs['x-api-key'] = creds.pwApiKey;
    }
    if (init?.headers) {
      Object.assign(hdrs, init.headers);
    }
    return fetch(new URL(pathWithQuery, PW_ORIGIN).toString(), {
      method: init?.method || req.method.toUpperCase(),
      headers: hdrs,
      body: init?.body,
      redirect: 'manual',
      signal: AbortSignal.timeout(init?.timeoutMs ?? 25_000),
    });
  };

  let res = await doFetch(effectiveCookies);
  captureUpstreamSessionCookies(res, effectiveCookies, pathWithQuery.startsWith('/api/guest/create'));

  if (isAuthEndpoint && res.status >= 500 && effectiveCookies.has('deltaverse_cf_verify')) {
    const cleanCookies = new Map(effectiveCookies);
    cleanCookies.delete('deltaverse_cf_verify');
    res = await doFetch(cleanCookies);
  }

  if (!isAuthEndpoint && !creds.pwApiKey && (res.status === 401 || res.status === 403)) {
    const text = await res.clone().text().catch(() => '');
    const tokenKind = inspectUserAccessToken(cookies.get('accessToken'));
    const hasRealUserToken =
      tokenKind === 'valid_jwt' || (tokenKind === 'opaque' && Boolean(cookies.get('gb_user_auth')));
    if (hasRealUserToken && (text.includes('HUMAN_CHECK_REQUIRED') || res.headers.get('x-human-check') === 'required')) {
      const verify = await acquireFallbackVerifySession(req, url, effectiveCookies, true);
      if (verify.ok && verify.verifyCookieValue && verify.dvValue) {
        effectiveCookies.set('dv', verify.dvValue);
        effectiveCookies.set('deltaverse_cf_verify', verify.verifyCookieValue);
        if (verify.dvCookieSetHeader) extraSetCookies.push(verify.dvCookieSetHeader);
        if (verify.verifyCookieSetHeader) extraSetCookies.push(verify.verifyCookieSetHeader);
        res = await doFetch(effectiveCookies);
      }
    } else if (!hasRealUserToken && Date.now() >= guestDisabledUntil) {
      if (text.includes('LOGIN_REQUIRED')) {
        guestDisabledUntil = Date.now() + 15 * 60_000;
        cachedGuestSession = null;
      } else if (res.status === 401 || text.includes('HUMAN_CHECK_REQUIRED') || res.headers.get('x-human-check') === 'required') {
        const refreshed = await ensureGuestSession(req, url, effectiveCookies, true, creds);
        if (refreshed.ok) {
          refreshed.cookiesToInject.forEach((v, k) => effectiveCookies.set(k, v));
          extraSetCookies.push(...refreshed.setCookies);
          res = await doFetch(effectiveCookies);
        }
      }
    }
  }

  return res;
}

async function resolveScheduleMeta(
  req: Request,
  url: URL,
  batchId: string,
  subjectId: string,
  videoId: string,
  cookies: Map<string, string>,
  extraSetCookies: string[],
  creds: UpstreamCreds = EMPTY_CREDS,
): Promise<ScheduleMeta> {
  const cacheKey = `${batchId}|${videoId}`;
  const cached = scheduleMetaCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 5 * 60_000) {
    return cached.meta;
  }

  let subjectHex = isHex24(subjectId) && subjectId !== videoId ? subjectId : '';
  let urlType = '';
  let startTime = '';
  let classActiveTime = '';
  let endTime = '';

  try {
    const schedPath = `/api/Schedule?BatchId=${encodeURIComponent(batchId)}&SubjectId=${encodeURIComponent(subjectId || videoId)}&ContentId=${encodeURIComponent(videoId)}`;
    let schedRes = await fetchPwWithAutoGuest(req, url, schedPath, cookies, extraSetCookies, {
      method: 'GET',
      timeoutMs: 4500,
    }, creds);
    if (!schedRes.ok && !isUiCoolingDown()) {
      schedRes = await fetch(`${UI_ORIGIN}${schedPath}`, {
        headers: {'user-agent': DEFAULT_UA, origin: UI_ORIGIN, referer: `${UI_ORIGIN}/study`},
        signal: AbortSignal.timeout(4000),
      });
      if (isUiBlockedStatus(schedRes.status)) markUiLimited();
    }
    if (schedRes.ok) {
      const json = (await schedRes.json().catch(() => null)) as {data?: unknown} | null;
      const raw = json?.data;
      const item = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | undefined;
      if (item) {
        subjectHex = extractHex24(item.batchSubjectId) || extractHex24(item.subjectId) || subjectHex;
        urlType = String(item.urlType || '');
        startTime = String(item.startTime || '');
        classActiveTime = String(item.classActiveTime || '');
        endTime = String(item.endTime || '');
      }
    }
  } catch {
    // Continue with BatchInfo fallback
  }

  if (!subjectHex && batchId && subjectId && subjectId !== videoId) {
    try {
      let biRes = await fetchPwWithAutoGuest(
        req,
        url,
        `/api/BatchInfo?BatchId=${encodeURIComponent(batchId)}&Type=details`,
        cookies,
        extraSetCookies,
        {method: 'GET', timeoutMs: 4500},
        creds,
      );
      if (!biRes.ok && !isUiCoolingDown()) {
        biRes = await fetch(`${UI_ORIGIN}/api/BatchInfo?BatchId=${encodeURIComponent(batchId)}&Type=details`, {
          headers: {'user-agent': DEFAULT_UA},
          signal: AbortSignal.timeout(4000),
        });
        if (isUiBlockedStatus(biRes.status)) markUiLimited();
      }
      if (biRes.ok) {
        const bi = (await biRes.json().catch(() => null)) as {
          data?: {subjects?: Array<Record<string, unknown>>};
        } | null;
        const subs = bi?.data?.subjects || [];
        const matched = subs.find(
          (s) =>
            String(s.slug || '') === subjectId ||
            String(s._id || '') === subjectId ||
            String(s.subjectId || '') === subjectId,
        );
        if (matched) {
          subjectHex = extractHex24(matched.batchSubjectId) || extractHex24(matched._id) || subjectHex;
        }
      }
    } catch {
      // Non-fatal
    }
  }

  const meta: ScheduleMeta = {subjectHex, urlType, startTime, classActiveTime, endTime};
  if (subjectHex || urlType) {
    if (scheduleMetaCache.size > 400) scheduleMetaCache.clear();
    scheduleMetaCache.set(cacheKey, {meta, at: Date.now()});
  }
  return meta;
}

function isLiveWindow(meta: ScheduleMeta, referer: string, liveQueryFlag = ''): boolean {
  if (liveQueryFlag === '1' || referer.includes('/live')) return true;
  if (meta.urlType === 'awsVideo') return true;
  const startMs = Date.parse(meta.startTime || meta.classActiveTime || '');
  const endMs = Date.parse(meta.endTime || '');
  const now = Date.now();
  if (Number.isFinite(startMs) && startMs > 0) {
    if (now >= startMs - 15 * 60_000 && (!Number.isFinite(endMs) || endMs <= 0 || now <= endMs + 45 * 60_000)) {
      return true;
    }
  }
  return false;
}

function rewritePwStreamUrlForProxy(rawUrl: string, proxyOrigin: string): string {
  if (!rawUrl) return rawUrl;
  if (rawUrl.startsWith(PW_ORIGIN)) {
    return `${proxyOrigin}${rawUrl.slice(PW_ORIGIN.length)}`;
  }
  if (rawUrl.startsWith('/api/')) {
    return `${proxyOrigin}${rawUrl}`;
  }
  return rawUrl;
}

function buildForwardedHeaders(
  upstreamRes: Response,
  isHttps: boolean,
  proxyOrigin: string,
  upstreamOrigin: string,
  extraSetCookies: string[] = [],
  forwardUpstreamCookies = true,
): Headers {
  const outHeaders = new Headers();

  upstreamRes.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_RESPONSE_HEADERS.has(lower)) return;

    if (lower === 'location') {
      const rewrittenLocation = value.startsWith(upstreamOrigin)
        ? `${proxyOrigin}${value.slice(upstreamOrigin.length)}`
        : value;
      outHeaders.set('location', rewrittenLocation);
      return;
    }

    if (lower === 'content-security-policy') {
      const cleaned = rewriteCspHeader(value);
      if (cleaned) outHeaders.set('content-security-policy', cleaned);
      return;
    }

    outHeaders.append(key, value);
  });

  const upstreamCookies = forwardUpstreamCookies
    ? extractSetCookieValues(upstreamRes).map((c) => formatSetCookieForProxy(c, isHttps))
    : [];
  const allCookies = dedupeSetCookies([...extraSetCookies, ...upstreamCookies]);
  for (const cookie of allCookies) {
    outHeaders.append('set-cookie', cookie);
  }

  return outHeaders;
}

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, max-age=0',
  });
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) headers.set(k, v);
  }
  return new Response(JSON.stringify(data), {status, headers});
}

async function handlePdfViewer(req: Request, url: URL): Promise<Response> {
  try {
    const rawUrl = (url.searchParams.get('url') || '').trim();
    if (!rawUrl) {
      return jsonResponse({success: false, message: 'Missing PDF url parameter'}, 400);
    }
    const initialParsed = isAllowedExternalMediaUrl(rawUrl);
    if (!initialParsed) {
      return jsonResponse({success: false, message: 'Disallowed PDF URL'}, 400);
    }

    let currentUrl = initialParsed;
    let upstreamRes: Response | null = null;
    for (let hop = 0; hop < 5; hop++) {
      const hdrs: Record<string, string> = {
        'user-agent': DEFAULT_UA,
        accept: 'application/pdf,*/*',
      };
      const range = req.headers.get('range');
      if (range) hdrs['range'] = range;
      const attemptRes = await fetch(currentUrl.toString(), {
        method: 'GET',
        headers: hdrs,
        redirect: 'manual',
        signal: AbortSignal.timeout(25_000),
      });
      if (attemptRes.status >= 300 && attemptRes.status < 400) {
        const loc = attemptRes.headers.get('location');
        if (loc) {
          const nextParsed = isAllowedExternalMediaUrl(new URL(loc, currentUrl).toString());
          if (!nextParsed) {
            return jsonResponse({success: false, message: 'Disallowed PDF redirect target'}, 403);
          }
          currentUrl = nextParsed;
          continue;
        }
      }
      upstreamRes = attemptRes;
      break;
    }

    if (!upstreamRes) {
      return jsonResponse({success: false, message: 'Too many PDF redirects'}, 502);
    }
    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      return jsonResponse({success: false, message: `PDF fetch failed (${upstreamRes.status})`}, upstreamRes.status);
    }

    const rawName = (url.searchParams.get('name') || 'document.pdf').replace(/[^a-zA-Z0-9._-]+/g, '_');
    const safeName = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
    const isDownload = (url.searchParams.get('download') || '') === '1';
    const upstreamCt = (upstreamRes.headers.get('content-type') || '').toLowerCase();
    const ct = upstreamCt && !upstreamCt.includes('text/html') && !upstreamCt.includes('octet-stream')
      ? upstreamCt
      : 'application/pdf';

    const outHeaders = new Headers({
      'Content-Type': ct,
      'Content-Disposition': `${isDownload ? 'attachment' : 'inline'}; filename="${safeName}"`,
      'Cache-Control': 'public, max-age=1800',
    });
    const acceptRanges = upstreamRes.headers.get('accept-ranges');
    if (acceptRanges) outHeaders.set('Accept-Ranges', acceptRanges);
    const contentRange = upstreamRes.headers.get('content-range');
    if (contentRange) outHeaders.set('Content-Range', contentRange);

    const buf = new Uint8Array(await upstreamRes.arrayBuffer());
    return new Response(buf, {status: upstreamRes.status, headers: outHeaders});
  } catch (err) {
    const message = err instanceof Error ? err.message : 'PDF proxy error';
    return jsonResponse({success: false, message}, 502);
  }
}

async function handleGbMedia(req: Request, url: URL, proxyOrigin: string, secret: string): Promise<Response> {
  try {
    const encodedU = url.searchParams.get('u') || '';
    const sig = url.searchParams.get('sig') || '';
    const encodedP = url.searchParams.get('p') || '';
    const encodedA = url.searchParams.get('a') || '';
    const psig = url.searchParams.get('psig') || '';
    const relFile = url.searchParams.get('f') || '';

    let targetParsed: URL | null = null;
    const extraAuthParams = new URLSearchParams();

    if (encodedP && psig && relFile) {
      if (!(await verifyMediaHmac(`pfx:${encodedP}:${encodedA}`, psig, secret))) {
        return jsonResponse({success: false, message: 'Invalid media prefix signature'}, 403);
      }
      const prefixStr = base64UrlToUtf8(encodedP);
      const prefixUrl = isAllowedExternalMediaUrl(prefixStr);
      if (!prefixUrl) {
        return jsonResponse({success: false, message: 'Disallowed media prefix URL'}, 400);
      }
      if (
        relFile.startsWith('/') ||
        relFile.includes('..') ||
        relFile.includes('@') ||
        /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(relFile)
      ) {
        return jsonResponse({success: false, message: 'Disallowed relative media path'}, 400);
      }
      try {
        const candidate = new URL(relFile, prefixUrl);
        if (candidate.origin !== prefixUrl.origin || !candidate.pathname.startsWith(prefixUrl.pathname)) {
          return jsonResponse({success: false, message: 'Media path escaped signed prefix'}, 403);
        }
        targetParsed = isAllowedExternalMediaUrl(candidate.toString());
      } catch {
        targetParsed = null;
      }
      if (targetParsed && encodedA) {
        const decodedAuth = new URLSearchParams(base64UrlToUtf8(encodedA));
        decodedAuth.forEach((val, k) => {
          if (val) {
            extraAuthParams.set(k, val);
            if (!targetParsed!.searchParams.has(k)) targetParsed!.searchParams.set(k, val);
          }
        });
      }
    } else {
      if (!(await verifyMediaHmac(encodedU, sig, secret))) {
        return jsonResponse({success: false, message: 'Invalid media signature'}, 403);
      }
      const rawTarget = base64UrlToUtf8(encodedU);
      targetParsed = isAllowedExternalMediaUrl(rawTarget);
    }

    if (!targetParsed) {
      return jsonResponse({success: false, message: 'Disallowed media URL'}, 400);
    }

    url.searchParams.forEach((val, k) => {
      if (k === 'u' || k === 'sig' || k === 'p' || k === 'a' || k === 'psig' || k === 'f' || !val) return;
      extraAuthParams.set(k, val);
      if (!targetParsed!.searchParams.has(k)) {
        targetParsed!.searchParams.set(k, val);
      }
    });

    let currentUrl = targetParsed;
    let upstreamRes: Response | null = null;

    for (let hop = 0; hop < 5; hop++) {
      const headers: Record<string, string> = {'user-agent': DEFAULT_UA, accept: '*/*'};
      const rangeHeader = req.headers.get('range');
      if (rangeHeader) headers['range'] = rangeHeader;
      const ifRangeHeader = req.headers.get('if-range');
      if (ifRangeHeader) headers['if-range'] = ifRangeHeader;

      const attemptRes = await fetch(currentUrl.toString(), {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal: AbortSignal.timeout(25_000),
      });

      if (attemptRes.status >= 300 && attemptRes.status < 400) {
        const loc = attemptRes.headers.get('location');
        if (loc) {
          const nextParsed = isAllowedExternalMediaUrl(new URL(loc, currentUrl).toString());
          if (!nextParsed) {
            return jsonResponse({success: false, message: 'Disallowed media redirect target'}, 403);
          }
          extraAuthParams.forEach((v, k) => {
            if (!nextParsed.searchParams.has(k)) nextParsed.searchParams.set(k, v);
          });
          currentUrl = nextParsed;
          continue;
        }
      }

      upstreamRes = attemptRes;
      break;
    }

    if (!upstreamRes) {
      return jsonResponse({success: false, message: 'Too many media redirects'}, 502);
    }

    const outHeaders = new Headers();
    for (const h of ['content-type', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
      const val = upstreamRes.headers.get(h);
      if (val) outHeaders.set(h, val);
    }

    const buf = new Uint8Array(await upstreamRes.arrayBuffer());
    const manifestKind = sniffManifestKind(textDecoder.decode(buf.subarray(0, 4096)));
    if (manifestKind === 'dash') {
      outHeaders.set('Content-Type', 'application/dash+xml; charset=utf-8');
      outHeaders.set('Cache-Control', 'no-store, max-age=0');
      return new Response(
        await rewriteDashManifest(textDecoder.decode(buf), currentUrl.toString(), proxyOrigin, secret),
        {status: upstreamRes.status, headers: outHeaders},
      );
    }
    if (manifestKind === 'hls') {
      outHeaders.set('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      outHeaders.set('Cache-Control', 'no-store, max-age=0');
      return new Response(
        await rewriteHlsPlaylist(textDecoder.decode(buf), currentUrl.toString(), proxyOrigin, secret, extraAuthParams),
        {status: upstreamRes.status, headers: outHeaders},
      );
    }

    return new Response(buf, {status: upstreamRes.status, headers: outHeaders});
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Media proxy error';
    return jsonResponse({success: false, message}, 502);
  }
}

async function handleStreamM3u8(
  req: Request,
  url: URL,
  videoId: string,
  proxyOrigin: string,
  secret: string,
  creds: UpstreamCreds = EMPTY_CREDS,
): Promise<Response> {
  try {
    const batchId = (url.searchParams.get('batchId') || url.searchParams.get('batch_id') || url.searchParams.get('BatchId') || '').trim();
    const subjectId = (url.searchParams.get('subjectId') || url.searchParams.get('subject_id') || url.searchParams.get('SubjectId') || '').trim();
    if (!videoId || !batchId) {
      return jsonResponse({success: false, message: 'Missing batchId or videoId'}, 400);
    }

    const cookies = parseCookieMap(req.headers.get('cookie') || '');
    const extraSetCookies: string[] = [];
    const meta = await resolveScheduleMeta(req, url, batchId, subjectId, videoId, cookies, extraSetCookies, creds);
    const subHex = meta.subjectHex || (isHex24(subjectId) ? subjectId : '');
    if (!subHex) {
      return jsonResponse({success: false, message: 'Subject ID could not be resolved'}, 404);
    }

    const live = isLiveWindow(meta, req.headers.get('referer') || '', url.searchParams.get('live') || '');
    const effectiveStartTime = meta.startTime || meta.classActiveTime;
    const startTimeParam = effectiveStartTime ? `&startTime=${encodeURIComponent(effectiveStartTime)}` : '';
    const endTimeParam = meta.endTime ? `&endTime=${encodeURIComponent(meta.endTime)}` : '';
    const liveStartSec = live ? computeLiveStartEpochSec(meta.startTime, meta.classActiveTime) : '';

    const queries = live
      ? [
          `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&Type=awsVideo&live_probe=1${startTimeParam}${endTimeParam}`,
          `/api/get-video-url?browser=1&marco=1&batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&live=1${startTimeParam}${endTimeParam}`,
          `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&provider=samfygros&live=1${startTimeParam}${endTimeParam}`,
          `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&provider=vidcloud&live=1${startTimeParam}${endTimeParam}`,
          `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&provider=vidcloud`,
          `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&provider=samfygros`,
        ]
      : [
          `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&provider=vidcloud`,
          `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&provider=samfygros`,
          `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&provider=aryavidya`,
          `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&provider=studyratna`,
        ];

    let lastPwAuthRequired = false;
    let lastPwThrottled = false;

    for (const qs of queries) {
      try {
        const r = await fetchPwWithAutoGuest(req, url, qs, cookies, extraSetCookies, {
          method: 'GET',
          timeoutMs: 12_000,
        }, creds);
        if (!r.ok) {
          const errText = await r.text().catch(() => '');
          const kind = classifyPwFailure(r, errText);
          if (kind === 'auth') {
            lastPwAuthRequired = true;
            break;
          }
          if (kind === 'throttled') {
            lastPwThrottled = true;
            break;
          }
          continue;
        }
        const j = (await r.json().catch(() => null)) as {
          success?: boolean;
          data?: {manifest_url?: string; m3u8_url?: string; hls_url?: string; url?: string};
        } | null;
        if (!j?.success || !j.data) continue;

        const candidate = String(j.data.hls_url || j.data.m3u8_url || j.data.manifest_url || j.data.url || '').trim();
        if (!candidate) continue;
        if (/\.mpd(?:[?#]|$)/i.test(candidate) && !j.data.hls_url && !j.data.m3u8_url) continue;

        const parsedCandidate = new URL(candidate, PW_ORIGIN);
        let effectiveCandidateUrl = parsedCandidate;
        let playlistRes: Response | null = null;
        let playlistText = '';

        if (parsedCandidate.origin === PW_ORIGIN || parsedCandidate.hostname === PW_HOST) {
          playlistRes = await fetchPwWithAutoGuest(
            req,
            url,
            `${parsedCandidate.pathname}${parsedCandidate.search}`,
            cookies,
            extraSetCookies,
            {method: 'GET', timeoutMs: 12_000},
            creds,
          );
          if (playlistRes.ok) playlistText = await playlistRes.text();
        } else {
          const safeUrl = isAllowedExternalMediaUrl(parsedCandidate.toString());
          if (!safeUrl) continue;

          if (live && liveStartSec && !safeUrl.searchParams.has('start')) {
            const dvrUrl = new URL(safeUrl.toString());
            dvrUrl.searchParams.set('start', liveStartSec);
            try {
              const dvrRes = await fetch(dvrUrl.toString(), {
                headers: {'user-agent': DEFAULT_UA, accept: '*/*'},
                signal: AbortSignal.timeout(12_000),
              });
              if (dvrRes.ok) {
                const dvrTxt = await dvrRes.text();
                if (dvrTxt.trimStart().startsWith('#EXTM3U')) {
                  playlistRes = dvrRes;
                  playlistText = dvrTxt;
                  effectiveCandidateUrl = dvrUrl;
                }
              }
            } catch {
              // Fall back to plain manifest below
            }
          }

          if (!playlistText) {
            playlistRes = await fetch(safeUrl.toString(), {
              headers: {'user-agent': DEFAULT_UA, accept: '*/*'},
              signal: AbortSignal.timeout(12_000),
            });
            if (playlistRes.ok) playlistText = await playlistRes.text();
          }
        }

        if (!playlistRes || !playlistRes.ok) continue;
        if (!playlistText.trimStart().startsWith('#EXTM3U')) continue;

        const headers = new Headers({
          'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
          'Cache-Control': 'no-store, max-age=0',
        });
        for (const c of dedupeSetCookies(extraSetCookies)) {
          headers.append('set-cookie', c);
        }
        return new Response(
          await rewriteHlsPlaylist(
            playlistText,
            effectiveCandidateUrl.toString(),
            proxyOrigin,
            secret,
            effectiveCandidateUrl.searchParams,
          ),
          {status: 200, headers},
        );
      } catch {
        // Try next provider
      }
    }

    if (!isUiCoolingDown()) {
      try {
        const uiCookies = new Map(cookies);
        mergeCookieString(uiCookies, creds.uiVideoCookie, true);
        if (!uiCookies.get('studymeta_access')) {
          const uiToken = await ensureUiAccessCookie(getUpstreamUserAgent(req));
          if (uiToken) uiCookies.set('studymeta_access', uiToken);
        }
        const uiStreamUrl = new URL(
          `/api/stream/${encodeURIComponent(videoId)}/index.m3u8?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}${live ? '&live=1' : ''}`,
          UI_ORIGIN,
        );
        const uiRes = await fetch(uiStreamUrl.toString(), {
          headers: buildUpstreamHeaders(req, UI_ORIGIN, serializeCookieMap(uiCookies)),
          signal: AbortSignal.timeout(10_000),
        });
        if (uiRes.ok) {
          const uiText = await uiRes.text();
          if (uiText.trimStart().startsWith('#EXTM3U')) {
            const headers = new Headers({
              'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
              'Cache-Control': 'no-store, max-age=0',
            });
            for (const c of dedupeSetCookies(extraSetCookies)) {
              headers.append('set-cookie', c);
            }
            return new Response(
              await rewriteHlsPlaylist(uiText, uiStreamUrl.toString(), proxyOrigin, secret, uiStreamUrl.searchParams),
              {status: 200, headers},
            );
          }
        } else if (uiRes.status === 429) {
          markUiLimited();
        }
      } catch {
        // Non-fatal UI fallback
      }
    }

    const headers = new Headers({'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, max-age=0'});
    for (const c of dedupeSetCookies(extraSetCookies)) {
      headers.append('set-cookie', c);
    }
    if (lastPwAuthRequired) {
      return new Response(
        JSON.stringify({
          success: false,
          code: 'PW_AUTH_REQUIRED',
          message: 'Upstream requires PW sign-in (OTP) or API key to play lectures. Click "Sign in (PW OTP)" below.',
        }),
        {status: 401, headers},
      );
    }
    if (lastPwThrottled) {
      return new Response(
        JSON.stringify({
          success: false,
          code: 'PW_THROTTLED',
          message: 'Upstream verification is temporarily rate-limited. Click "Sign in (PW OTP)" or try again shortly.',
        }),
        {status: 429, headers},
      );
    }
    return new Response(JSON.stringify({success: false, message: 'HLS stream unavailable; fallback to DASH'}), {
      status: 404,
      headers,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Stream resolution failed';
    return jsonResponse({success: false, message}, 502);
  }
}

async function handleVideoUrl(
  req: Request,
  url: URL,
  proxyOrigin: string,
  secret: string,
  creds: UpstreamCreds = EMPTY_CREDS,
): Promise<Response> {
  try {
    const batchId = (url.searchParams.get('batch_id') || url.searchParams.get('batchId') || url.searchParams.get('BatchId') || '').trim();
    const subjectId = (url.searchParams.get('subject_id') || url.searchParams.get('subjectId') || url.searchParams.get('SubjectId') || '').trim();
    const videoId = (url.searchParams.get('video_id') || url.searchParams.get('childId') || url.searchParams.get('ChildId') || '').trim();
    if (!batchId || !videoId) {
      return jsonResponse({success: false, message: 'Missing batch_id or video_id'}, 400);
    }

    const cookies = parseCookieMap(req.headers.get('cookie') || '');
    const extraSetCookies: string[] = [];
    const meta = await resolveScheduleMeta(req, url, batchId, subjectId, videoId, cookies, extraSetCookies, creds);
    const subHex = meta.subjectHex || (isHex24(subjectId) ? subjectId : '');
    if (!subHex) {
      return jsonResponse({success: false, message: 'Unable to resolve subject ID'}, 400);
    }

    const live = isLiveWindow(meta, req.headers.get('referer') || '', url.searchParams.get('live') || '');
    const effectiveStartTime = meta.startTime || meta.classActiveTime;
    const startTimeParam = effectiveStartTime ? `&startTime=${encodeURIComponent(effectiveStartTime)}` : '';
    const endTimeParam = meta.endTime ? `&endTime=${encodeURIComponent(meta.endTime)}` : '';
    const liveStartSec = live ? computeLiveStartEpochSec(meta.startTime, meta.classActiveTime) : '';

    const queries = live
      ? [
          `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&Type=awsVideo&live_probe=1${startTimeParam}${endTimeParam}`,
          `/api/get-video-url?browser=1&marco=1&batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&live=1${startTimeParam}${endTimeParam}`,
          `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&provider=samfygros&live=1${startTimeParam}${endTimeParam}`,
        ]
      : [
          `/api/get-video-url?browser=1&marco=1&batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}`,
          `/api/get-video-url?browser=1&marco=1&batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&Type=penpencilvdo`,
          `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&provider=vidcloud`,
          `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}&childId=${encodeURIComponent(videoId)}&provider=samfygros`,
        ];

    let lastPwAuthRequired = false;
    let lastPwThrottled = false;

    for (const qs of queries) {
      try {
        const r = await fetchPwWithAutoGuest(req, url, qs, cookies, extraSetCookies, {
          method: 'GET',
          timeoutMs: 14_000,
        }, creds);
        if (!r.ok) {
          const errText = await r.text().catch(() => '');
          const kind = classifyPwFailure(r, errText);
          if (kind === 'auth') {
            lastPwAuthRequired = true;
            break;
          }
          if (kind === 'throttled') {
            lastPwThrottled = true;
            break;
          }
          continue;
        }
        const j = (await r.json().catch(() => null)) as {
          success?: boolean;
          data?: {manifest_url?: string; url?: string; signedUrl?: string};
        } | null;
        if (!j?.success || !j.data) continue;
        const rawManifest = String(j.data.manifest_url || j.data.url || '').trim();
        if (!rawManifest) continue;

        let outUrl = rewritePwStreamUrlForProxy(rawManifest, proxyOrigin);
        let outSignedUrl = String(j.data.signedUrl || '');

        if (live && liveStartSec && /\.m3u8(?:[?#]|$)/i.test(rawManifest)) {
          const parsedExternal = isAllowedExternalMediaUrl(rawManifest);
          if (parsedExternal && parsedExternal.origin !== PW_ORIGIN && parsedExternal.origin !== proxyOrigin) {
            if (outSignedUrl) {
              const extraParams = new URLSearchParams(outSignedUrl.replace(/^[?&]/, ''));
              extraParams.forEach((v, k) => {
                if (v && !parsedExternal.searchParams.has(k)) parsedExternal.searchParams.set(k, v);
              });
              outSignedUrl = '';
            }
            if (!parsedExternal.searchParams.has('start')) {
              parsedExternal.searchParams.set('start', liveStartSec);
            }
            outUrl = await signMediaProxyUrl(parsedExternal.toString(), proxyOrigin, secret);
          }
        }

        const headers = new Headers({'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, max-age=0'});
        for (const c of dedupeSetCookies(extraSetCookies)) {
          headers.append('set-cookie', c);
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              url: outUrl,
              signedUrl: outSignedUrl,
              session: {
                signatureExpireAt: Date.now() + 25 * 60_000,
              },
            },
          }),
          {status: 200, headers},
        );
      } catch {
        // Try next
      }
    }

    if (!isUiCoolingDown()) {
      try {
        const uiCookies = new Map(cookies);
        mergeCookieString(uiCookies, creds.uiVideoCookie, true);
        if (!uiCookies.get('studymeta_access')) {
          const uiToken = await ensureUiAccessCookie(getUpstreamUserAgent(req));
          if (uiToken) uiCookies.set('studymeta_access', uiToken);
        }
        const uiVideoUrl = new URL(
          `/api/video-url?video_id=${encodeURIComponent(videoId)}&batch_id=${encodeURIComponent(batchId)}&subject_id=${encodeURIComponent(subHex || subjectId)}`,
          UI_ORIGIN,
        );
        const uiRes = await fetch(uiVideoUrl.toString(), {
          headers: buildUpstreamHeaders(req, UI_ORIGIN, serializeCookieMap(uiCookies)),
          signal: AbortSignal.timeout(10_000),
        });
        if (uiRes.ok) {
          const uj = (await uiRes.json().catch(() => null)) as {
            success?: boolean;
            data?: {manifest_url?: string; url?: string; signedUrl?: string};
          } | null;
          const rawManifest = String(uj?.data?.manifest_url || uj?.data?.url || '').trim();
          if (uj?.success && rawManifest) {
            let outUrl = rawManifest.startsWith(UI_ORIGIN)
              ? `${proxyOrigin}${rawManifest.slice(UI_ORIGIN.length)}`
              : rewritePwStreamUrlForProxy(rawManifest, proxyOrigin);
            let outSignedUrl = String(uj.data?.signedUrl || '');

            if (live && liveStartSec && /\.m3u8(?:[?#]|$)/i.test(rawManifest)) {
              const parsedExternal = isAllowedExternalMediaUrl(rawManifest);
              if (parsedExternal && parsedExternal.origin !== UI_ORIGIN && parsedExternal.origin !== PW_ORIGIN && parsedExternal.origin !== proxyOrigin) {
                if (outSignedUrl) {
                  const extraParams = new URLSearchParams(outSignedUrl.replace(/^[?&]/, ''));
                  extraParams.forEach((v, k) => {
                    if (v && !parsedExternal.searchParams.has(k)) parsedExternal.searchParams.set(k, v);
                  });
                  outSignedUrl = '';
                }
                if (!parsedExternal.searchParams.has('start')) {
                  parsedExternal.searchParams.set('start', liveStartSec);
                }
                outUrl = await signMediaProxyUrl(parsedExternal.toString(), proxyOrigin, secret);
              }
            }

            const headers = new Headers({'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, max-age=0'});
            for (const c of dedupeSetCookies(extraSetCookies)) {
              headers.append('set-cookie', c);
            }
            return new Response(
              JSON.stringify({
                success: true,
                data: {
                  url: outUrl,
                  signedUrl: outSignedUrl,
                  session: {
                    signatureExpireAt: Date.now() + 25 * 60_000,
                  },
                },
              }),
              {status: 200, headers},
            );
          }
        } else if (uiRes.status === 429) {
          markUiLimited();
        }
      } catch {
        // Non-fatal UI fallback
      }
    }

    const headers = new Headers({'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, max-age=0'});
    for (const c of dedupeSetCookies(extraSetCookies)) {
      headers.append('set-cookie', c);
    }
    if (lastPwAuthRequired) {
      return new Response(
        JSON.stringify({
          success: false,
          code: 'PW_AUTH_REQUIRED',
          message: 'Upstream requires PW sign-in (OTP) or API key to play lectures. Click "Sign in (PW OTP)" below.',
        }),
        {status: 401, headers},
      );
    }
    if (lastPwThrottled) {
      return new Response(
        JSON.stringify({
          success: false,
          code: 'PW_THROTTLED',
          message: 'Upstream verification is temporarily rate-limited. Click "Sign in (PW OTP)" or try again shortly.',
        }),
        {status: 429, headers},
      );
    }
    return new Response(JSON.stringify({success: false, message: 'Video stream is currently unavailable'}), {
      status: 404,
      headers,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Video URL resolution error';
    return jsonResponse({success: false, message}, 502);
  }
}

async function handlePlayProxy(
  req: Request,
  url: URL,
  proxyOrigin: string,
  secret: string,
  creds: UpstreamCreds = EMPTY_CREDS,
): Promise<Response> {
  try {
    const rawUrl = (url.searchParams.get('url') || '').trim();
    if (!rawUrl) {
      return jsonResponse({success: false, message: 'Missing url parameter'}, 400);
    }

    const cookies = parseCookieMap(req.headers.get('cookie') || '');
    const extraSetCookies: string[] = [];

    let targetUrl: URL;
    try {
      targetUrl = new URL(rawUrl, proxyOrigin);
    } catch {
      return jsonResponse({success: false, message: 'Invalid url parameter'}, 400);
    }

    const isPwStreamProxy =
      (targetUrl.origin === proxyOrigin || targetUrl.origin === PW_ORIGIN) &&
      (targetUrl.pathname === '/api/stream-proxy' || targetUrl.pathname.startsWith('/api/stream-side/'));

    let resolvedInternalMediaUrl: URL | null = null;
    if (!isPwStreamProxy && targetUrl.origin === proxyOrigin && targetUrl.pathname === GB_MEDIA_PATH) {
      const innerP = targetUrl.searchParams.get('p') || '';
      const innerA = targetUrl.searchParams.get('a') || '';
      const innerPsig = targetUrl.searchParams.get('psig') || '';
      const innerF = targetUrl.searchParams.get('f') || '';
      let safeInner: URL | null = null;
      if (innerP && innerPsig && innerF) {
        if (!(await verifyMediaHmac(`pfx:${innerP}:${innerA}`, innerPsig, secret))) {
          return jsonResponse({success: false, message: 'Invalid media prefix signature'}, 403);
        }
        const prefixUrl = isAllowedExternalMediaUrl(base64UrlToUtf8(innerP));
        if (
          !prefixUrl ||
          innerF.startsWith('/') ||
          innerF.includes('..') ||
          innerF.includes('@') ||
          /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(innerF)
        ) {
          return jsonResponse({success: false, message: 'Disallowed relative media path'}, 403);
        }
        try {
          const candidate = new URL(innerF, prefixUrl);
          if (candidate.origin === prefixUrl.origin && candidate.pathname.startsWith(prefixUrl.pathname)) {
            safeInner = isAllowedExternalMediaUrl(candidate.toString());
          }
        } catch {
          safeInner = null;
        }
        if (safeInner && innerA) {
          const decodedAuth = new URLSearchParams(base64UrlToUtf8(innerA));
          decodedAuth.forEach((val, k) => {
            if (val && !safeInner!.searchParams.has(k)) safeInner!.searchParams.set(k, val);
          });
        }
      } else {
        const innerU = targetUrl.searchParams.get('u') || '';
        const innerSig = targetUrl.searchParams.get('sig') || '';
        if (!(await verifyMediaHmac(innerU, innerSig, secret))) {
          return jsonResponse({success: false, message: 'Invalid media signature'}, 403);
        }
        const rawInner = base64UrlToUtf8(innerU);
        safeInner = isAllowedExternalMediaUrl(rawInner);
      }
      if (!safeInner) {
        return jsonResponse({success: false, message: 'Disallowed target URL'}, 403);
      }
      targetUrl.searchParams.forEach((val, k) => {
        if (k !== 'u' && k !== 'sig' && k !== 'p' && k !== 'a' && k !== 'psig' && k !== 'f' && val && !safeInner!.searchParams.has(k)) {
          safeInner!.searchParams.set(k, val);
        }
      });
      resolvedInternalMediaUrl = safeInner;
    }

    let upstreamRes: Response;
    if (isPwStreamProxy) {
      const extraHeaders: Record<string, string> = {};
      const range = req.headers.get('range');
      if (range) extraHeaders['range'] = range;
      upstreamRes = await fetchPwWithAutoGuest(
        req,
        url,
        `${targetUrl.pathname}${targetUrl.search}`,
        cookies,
        extraSetCookies,
        {method: 'GET', headers: extraHeaders, timeoutMs: 25_000},
        creds,
      );
    } else {
      const safe = resolvedInternalMediaUrl ?? isAllowedExternalMediaUrl(targetUrl.toString());
      if (!safe) {
        return jsonResponse({success: false, message: 'Disallowed target URL'}, 403);
      }
      const headers: Record<string, string> = {'user-agent': DEFAULT_UA, accept: '*/*'};
      const range = req.headers.get('range');
      if (range) headers['range'] = range;
      upstreamRes = await fetch(safe.toString(), {
        method: 'GET',
        headers,
        redirect: 'follow',
        signal: AbortSignal.timeout(25_000),
      });
    }

    const outHeaders = new Headers();
    for (const c of dedupeSetCookies(extraSetCookies)) {
      outHeaders.append('set-cookie', c);
    }
    for (const h of ['content-type', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
      const val = upstreamRes.headers.get(h);
      if (val) outHeaders.set(h, val);
    }

    const buf = new Uint8Array(await upstreamRes.arrayBuffer());
    const manifestKind = sniffManifestKind(textDecoder.decode(buf.subarray(0, 4096)));
    const manifestUrlForRewrite = resolvedInternalMediaUrl ? resolvedInternalMediaUrl.toString() : targetUrl.toString();
    if (manifestKind === 'dash') {
      outHeaders.set('Content-Type', 'application/dash+xml; charset=utf-8');
      outHeaders.set('Cache-Control', 'no-store, max-age=0');
      return new Response(await rewriteDashManifest(textDecoder.decode(buf), manifestUrlForRewrite, proxyOrigin, secret), {
        status: upstreamRes.status,
        headers: outHeaders,
      });
    }
    if (manifestKind === 'hls') {
      outHeaders.set('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      outHeaders.set('Cache-Control', 'no-store, max-age=0');
      return new Response(
        await rewriteHlsPlaylist(
          textDecoder.decode(buf),
          manifestUrlForRewrite,
          proxyOrigin,
          secret,
          (resolvedInternalMediaUrl ?? targetUrl).searchParams,
        ),
        {status: upstreamRes.status, headers: outHeaders},
      );
    }

    return new Response(buf, {status: upstreamRes.status, headers: outHeaders});
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Play proxy error';
    return jsonResponse({success: false, message}, 502);
  }
}

export default {
  async fetch(req: Request, env: CfEnv): Promise<Response> {
    const url = new URL(req.url);
    const pathname = url.pathname;
    const proxyOrigin = getProxyOrigin(req, url);
    const isHttps = isHttpsRequest(req, url);
    const mediaSecret = env.MEDIA_PROXY_SECRET || FALLBACK_BUILD_SECRET;
    const creds = getUpstreamCreds(env);

    if (pathname === ICON_LOCAL_PATH || pathname === '/gb-icon.png' || pathname === '/favicon.ico') {
      if (env.ASSETS) {
        try {
          const assetRes = await env.ASSETS.fetch(new URL(ICON_LOCAL_PATH, url.origin).toString());
          if (assetRes.ok) return assetRes;
        } catch {
          // Fall through to remote fetch
        }
      }
      try {
        const {buffer, contentType} = await fetchIconAsset();
        return new Response(buffer, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Cache-Control': 'no-store, max-age=0',
          },
        });
      } catch {
        return Response.redirect(ICON_DIRECT_URL, 302);
      }
    }

    if (pathname === '/_next/image') {
      const imgUrl = url.searchParams.get('url') || '';
      if (
        imgUrl.includes('gb-icon.png') ||
        imgUrl.includes('i.ibb.co/Q3g9fGSt') ||
        imgUrl.includes('GB_STUDY_84f9063c')
      ) {
        if (env.ASSETS) {
          try {
            const assetRes = await env.ASSETS.fetch(new URL(ICON_LOCAL_PATH, url.origin).toString());
            if (assetRes.ok) return assetRes;
          } catch {
            // Fall through to remote fetch
          }
        }
        try {
          const {buffer, contentType} = await fetchIconAsset();
          return new Response(buffer, {
            status: 200,
            headers: {
              'Content-Type': contentType,
              'Cache-Control': 'no-store, max-age=0',
            },
          });
        } catch {
          return Response.redirect(ICON_DIRECT_URL, 302);
        }
      }
    }

    if (pathname === '/api/video-security/status') {
      return jsonResponse({success: true, enabled: false, verified: true, siteKey: ''});
    }

    if (pathname === '/api/video-security/verify') {
      return jsonResponse({success: true, verified: true});
    }

    if (
      req.method.toUpperCase() === 'POST' &&
      (pathname === '/api/track-anon' ||
        pathname === '/api/origin-beacon' ||
        pathname === '/api/verify/diag' ||
        pathname === '/api/log')
    ) {
      return new Response(null, {status: 204});
    }

    const method = req.method.toUpperCase();
    const cookies = parseCookieMap(req.headers.get('cookie') || '');
    const authed = await isAuthenticatedUser(cookies, creds, mediaSecret);

    if (pathname === '/api/auth/session' && method === 'GET') {
      return jsonResponse({success: true, authenticated: authed}, 200);
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      const reqOrigin = req.headers.get('origin');
      if (reqOrigin && !isSameOriginRequest(reqOrigin, proxyOrigin)) {
        return jsonResponse({success: false, message: 'Forbidden origin'}, 403);
      }
      const headers = new Headers({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
      });
      for (const c of buildClearAuthCookies(isHttps)) {
        headers.append('set-cookie', c);
      }
      return new Response(JSON.stringify({success: true}), {status: 200, headers});
    }

    if (method === 'GET' && pathname === '/') {
      const redirectTarget = sanitizeRedirectPath(url.searchParams.get('redirect'));
      if (!authed) {
        return new Response(renderLoginGateHtml(redirectTarget), {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store, max-age=0',
          },
        });
      }
      return new Response(null, {
        status: 302,
        headers: {
          Location: `${proxyOrigin}${redirectTarget}`,
          'Cache-Control': 'no-store, max-age=0',
        },
      });
    }

    if (!isPublicGatePath(method, pathname)) {
      if (!authed) {
        if (pathname.startsWith('/api/') || method !== 'GET') {
          return jsonResponse(
            {
              success: false,
              code: 'AUTH_REQUIRED',
              message: 'Please sign in on the main page to continue.',
            },
            401,
          );
        }
        const isRsc = url.searchParams.has('_rsc') || req.headers.get('rsc') === '1';
        if (isRsc) {
          return jsonResponse({success: false, code: 'AUTH_REQUIRED', message: 'Authentication required'}, 401);
        }
        if (pathname === '/auth') {
          return new Response(null, {
            status: 302,
            headers: {
              Location: `${proxyOrigin}/`,
              'Cache-Control': 'no-store, max-age=0',
            },
          });
        }
        return new Response(null, {
          status: 302,
          headers: {
            Location: `${proxyOrigin}/?redirect=${encodeURIComponent(`${pathname}${url.search}`)}`,
            'Cache-Control': 'no-store, max-age=0',
          },
        });
      }
      if (method === 'GET' && pathname === '/auth') {
        return new Response(null, {
          status: 302,
          headers: {
            Location: `${proxyOrigin}/study/batches`,
            'Cache-Control': 'no-store, max-age=0',
          },
        });
      }
    }

    if (pathname === '/api/pdf-viewer' && req.method.toUpperCase() === 'GET') {
      return handlePdfViewer(req, url);
    }

    if (pathname === GB_MEDIA_PATH && req.method.toUpperCase() === 'GET') {
      return handleGbMedia(req, url, proxyOrigin, mediaSecret);
    }

    const streamMatch = pathname.match(/^\/api\/stream\/([^/]+)\/index\.m3u8$/);
    if (streamMatch && req.method.toUpperCase() === 'GET') {
      return handleStreamM3u8(req, url, decodeURIComponent(streamMatch[1]), proxyOrigin, mediaSecret, creds);
    }

    if (pathname === '/api/video-url' && req.method.toUpperCase() === 'GET') {
      return handleVideoUrl(req, url, proxyOrigin, mediaSecret, creds);
    }

    if (pathname === '/api/play' && req.method.toUpperCase() === 'GET') {
      return handlePlayProxy(req, url, proxyOrigin, mediaSecret, creds);
    }

    try {
      const method = req.method.toUpperCase();
      if (method === 'POST' && PW_AUTH_MUTATING_PATHS.has(pathname)) {
        const reqOrigin = req.headers.get('origin');
        if (reqOrigin && !isSameOriginRequest(reqOrigin, proxyOrigin)) {
          return jsonResponse({success: false, message: 'Forbidden origin'}, 403);
        }
      }
      const bodyPayload = !['GET', 'HEAD'].includes(method) ? await req.arrayBuffer() : undefined;
      const cookies = parseCookieMap(req.headers.get('cookie') || '');
      const extraSetCookies: string[] = [];

      // Serve immutable /_next/static/* chunks from isolate cache even if UI_ORIGIN hits source limits
      if (method === 'GET' && pathname.startsWith('/_next/static/')) {
        const staticCacheKey = `${proxyOrigin}|${pathname}${url.search}`;
        const cachedStatic = staticAssetCache.get(staticCacheKey);
        if (cachedStatic) {
          return new Response(new Uint8Array(cachedStatic.bytes), {
            status: 200,
            headers: {
              'Content-Type': cachedStatic.contentType,
              'Cache-Control': 'public, max-age=3600',
            },
          });
        }
      }

      const usePwDirect = shouldRouteApiToPwDirect(pathname);
      const primaryOrigin = usePwDirect ? PW_ORIGIN : UI_ORIGIN;
      const targetUrl = new URL(`${pathname}${url.search}`, primaryOrigin);
      targetUrl.searchParams.delete('gbv');

      // Merge flagship page-1 batches from UI_ORIGIN (with stale cache fallback) + full live 22000+ catalog from PW_ORIGIN
      if (pathname === '/api/AllBatches' && method === 'GET' && (!url.searchParams.get('page') || url.searchParams.get('page') === '1')) {
        const [pwResult, uiResult] = await Promise.allSettled([
          fetchPwWithAutoGuest(req, url, `${targetUrl.pathname}${targetUrl.search}`, cookies, extraSetCookies, {
            method: 'GET',
            timeoutMs: 25_000,
          }, creds),
          isUiCoolingDown()
            ? Promise.reject(new Error('UI origin cooling down'))
            : fetch(`${UI_ORIGIN}/api/AllBatches?page=1`, {
                headers: {'user-agent': DEFAULT_UA, origin: UI_ORIGIN, referer: `${UI_ORIGIN}/study/batches`},
                signal: AbortSignal.timeout(6500),
              }),
        ]);

        if (uiResult.status === 'fulfilled' && isUiBlockedStatus(uiResult.value.status)) {
          markUiLimited();
        }

        const pwRes = pwResult.status === 'fulfilled' && pwResult.value.ok ? pwResult.value : null;
        const uiRes = uiResult.status === 'fulfilled' && uiResult.value.ok ? uiResult.value : null;
        const pwJson = pwRes
          ? ((await pwRes.json().catch(() => null)) as Record<string, unknown> | null)
          : null;
        const uiJson = uiRes
          ? ((await uiRes.json().catch(() => null)) as Record<string, unknown> | null)
          : null;

        const freshUiList = Array.isArray(uiJson?.batches)
          ? uiJson.batches
          : Array.isArray(uiJson?.data)
            ? uiJson.data
            : [];
        if (freshUiList.length > 0) {
          cachedUiBatchPage1 = freshUiList;
        }
        const effectiveUiList = freshUiList.length > 0 ? freshUiList : cachedUiBatchPage1;

        if (pwJson || effectiveUiList.length > 0) {
          const pwList = Array.isArray(pwJson?.data)
            ? pwJson.data
            : Array.isArray(pwJson?.batches)
              ? pwJson.batches
              : [];
          const seen = new Set<string>();
          const merged: unknown[] = [];
          for (const rawItem of [...effectiveUiList, ...pwList]) {
            if (!rawItem || typeof rawItem !== 'object') continue;
            const rec = rawItem as Record<string, unknown>;
            const bid = String(rec.batchId || rec._id || rec.id || '');
            const oid = String(rec._id || rec.id || rec.batchId || '');
            if (!bid || seen.has(bid) || (oid && seen.has(oid))) continue;
            seen.add(bid);
            if (oid) seen.add(oid);
            merged.push(rawItem);
          }

          const totalCount =
            typeof pwJson?.totalItems === 'number'
              ? pwJson.totalItems
              : typeof pwJson?.total === 'number'
                ? pwJson.total
                : typeof uiJson?.total === 'number'
                  ? uiJson.total
                  : merged.length;
          const totalPages =
            typeof pwJson?.totalPages === 'number'
              ? pwJson.totalPages
              : typeof uiJson?.totalPages === 'number'
                ? uiJson.totalPages
                : 1;

          const headers = new Headers({
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store, max-age=0',
          });
          for (const c of dedupeSetCookies(extraSetCookies)) {
            headers.append('set-cookie', c);
          }
          return new Response(
            JSON.stringify({
              success: true,
              batches: merged,
              data: merged,
              currentPage: 1,
              totalPages,
              totalItems: totalCount,
              total: totalCount,
            }),
            {status: 200, headers},
          );
        }
      }

      let upstreamRes: Response | null = null;
      let fellBackToPw = false;
      let fellBackToUi = false;
      let preReadHtmlText: string | null = null;
      let uiFailed = false;

      if (usePwDirect) {
        const pwTargetPath = mapUiApiRequestToPwPath(pathname, targetUrl.search);
        upstreamRes = await fetchPwWithAutoGuest(
          req,
          url,
          pwTargetPath,
          cookies,
          extraSetCookies,
          {method, body: bodyPayload, timeoutMs: 25_000},
          creds,
        );

        if (!upstreamRes.ok && shouldFallbackPwToUi(pathname) && !isUiCoolingDown()) {
          try {
            const mappedUiPath = mapPwApiRequestToUiPath(pathname, targetUrl.search);
            const uiTarget = new URL(mappedUiPath, UI_ORIGIN);
            uiTarget.searchParams.delete('gbv');
            const hdrs = buildUpstreamHeaders(req, UI_ORIGIN);
            const uiRes = await fetch(uiTarget.toString(), {
              method,
              headers: hdrs,
              body: bodyPayload,
              redirect: 'manual',
              signal: AbortSignal.timeout(12_000),
            });
            if (uiRes.ok) {
              upstreamRes = uiRes;
              fellBackToUi = true;
            } else if (isUiBlockedStatus(uiRes.status)) {
              markUiLimited();
            }
          } catch {
            markUiLimited();
          }
        }
      } else {
        if (!isUiCoolingDown()) {
          try {
            const uiCookies = new Map<string, string>();
            if (!pathname.startsWith('/_next/')) {
              const existingUiToken = cookies.get('studymeta_access');
              if (existingUiToken && decodeJwtExpiryMs(existingUiToken, 60 * 12) > Date.now() + 60_000) {
                uiCookies.set('studymeta_access', existingUiToken);
              } else {
                const uiToken = await ensureUiAccessCookie(getUpstreamUserAgent(req));
                if (uiToken) uiCookies.set('studymeta_access', uiToken);
              }
            }
            const hdrs = buildUpstreamHeaders(req, UI_ORIGIN, serializeCookieMap(uiCookies));
            if (pathname.endsWith('.js') || pathname.endsWith('.mjs') || !pathname.includes('.')) {
              delete hdrs['if-none-match'];
              delete hdrs['if-modified-since'];
            }
            upstreamRes = await fetch(targetUrl.toString(), {
              method,
              headers: hdrs,
              body: bodyPayload,
              redirect: 'manual',
              signal: AbortSignal.timeout(12_000),
            });

            if (upstreamRes.status === 307 && !pathname.startsWith('/_next/')) {
              const hadUiToken = uiCookies.has('studymeta_access');
              const refreshedToken = await ensureUiAccessCookie(getUpstreamUserAgent(req), true);
              if (refreshedToken || hadUiToken) {
                if (refreshedToken) uiCookies.set('studymeta_access', refreshedToken);
                else uiCookies.delete('studymeta_access');
                const retryHdrs = buildUpstreamHeaders(req, UI_ORIGIN, serializeCookieMap(uiCookies));
                if (pathname.endsWith('.js') || pathname.endsWith('.mjs') || !pathname.includes('.')) {
                  delete retryHdrs['if-none-match'];
                  delete retryHdrs['if-modified-since'];
                }
                upstreamRes = await fetch(targetUrl.toString(), {
                  method,
                  headers: retryHdrs,
                  body: bodyPayload,
                  redirect: 'manual',
                  signal: AbortSignal.timeout(12_000),
                });
              }
            }

            if (isUiBlockedStatus(upstreamRes.status)) {
              markUiLimited();
              uiFailed = true;
            } else {
              const uCt = (upstreamRes.headers.get('content-type') || '').toLowerCase();
              if (pathname.startsWith('/api/') && (upstreamRes.status === 401 || upstreamRes.status === 404 || uCt.includes('text/html'))) {
                if (uCt.includes('text/html') && upstreamRes.status !== 404) markUiLimited();
                uiFailed = true;
              } else if (
                method === 'GET' &&
                !pathname.startsWith('/api/') &&
                !pathname.startsWith('/_next/') &&
                uCt.includes('text/html') &&
                !url.searchParams.has('_rsc') &&
                req.headers.get('rsc') !== '1'
              ) {
                preReadHtmlText = await upstreamRes.text();
                if (isUiBlockedOrRateLimitedHtml(preReadHtmlText)) {
                  markUiLimited();
                  uiFailed = true;
                }
              }
            }
          } catch {
            markUiLimited();
            uiFailed = true;
          }
        } else {
          uiFailed = true;
        }

        // Handle UI_ORIGIN failures/source limits for APIs & pages seamlessly
        if (uiFailed || !upstreamRes || upstreamRes.status === 404) {
          if (pathname === '/api/dpp-list') {
            const pwDppPath = mapUiApiRequestToPwPath('/api/dpp-list', targetUrl.search);
            const pwDppRes = await fetchPwWithAutoGuest(req, url, pwDppPath, cookies, extraSetCookies, {
              method: 'GET',
              timeoutMs: 15_000,
            }, creds);
            if (pwDppRes.ok) {
              upstreamRes = pwDppRes;
              fellBackToPw = true;
              uiFailed = false;
            } else {
              const batchId = url.searchParams.get('batchId') || url.searchParams.get('BatchId') || '';
              const subjectId = url.searchParams.get('subjectId') || url.searchParams.get('batchSubjectId') || url.searchParams.get('SubjectId') || '';
              const topicId = url.searchParams.get('topicId') || url.searchParams.get('chapterId') || url.searchParams.get('TopicId') || '';
              const tiPath = `/api/TopicInfo?BatchId=${encodeURIComponent(batchId)}&SubjectId=${encodeURIComponent(subjectId)}&TopicId=${encodeURIComponent(topicId)}&ContentType=exercises&page=1`;
              const tiRes = await fetchPwWithAutoGuest(req, url, tiPath, cookies, extraSetCookies, {
                method: 'GET',
                timeoutMs: 15_000,
              }, creds);
              const tiJson = tiRes.ok ? ((await tiRes.json().catch(() => null)) as {data?: Array<Record<string, unknown>>} | null) : null;
              const converted: unknown[] = [];
              if (tiJson && Array.isArray(tiJson.data)) {
                for (const item of tiJson.data) {
                  if (item.dppQuizDetails) {
                    converted.push(item);
                    continue;
                  }
                  const exList = Array.isArray(item.exerciseIds) ? (item.exerciseIds as Array<Record<string, unknown>>) : [];
                  for (const ex of exList) {
                    const contents = Array.isArray(ex.content) ? (ex.content as Array<Record<string, unknown>>) : [];
                    const content = contents[0] || {};
                    const det = (content.exerciseDetails as Record<string, unknown> | undefined) || {};
                    const exId = String(content.exerciseId || det._id || ex._id || '');
                    if (!exId) continue;
                    converted.push({
                      _id: item._id,
                      topic: item.topic || ex.title,
                      dppQuizDetails: {
                        scheduleId: item._id,
                        contentId: content._id || '',
                        test: {
                          _id: exId,
                          name: ex.title || item.topic || 'DPP Quiz',
                          totalQuestions: det.totalQuestions || 0,
                          totalMarks: det.totalMarks || 0,
                          maxDuration: det.maxDuration || 30,
                        },
                      },
                    });
                  }
                }
              }
              return jsonResponse({success: true, data: converted}, 200);
            }
          }

          if (pathname === '/api/dpp-tests') {
            const cachedQuiz = cachedDppTests.get(targetUrl.search);
            if (cachedQuiz) {
              return new Response(cachedQuiz, {
                status: 200,
                headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, max-age=0'},
              });
            }
            const dppCandidates = [
              mapUiApiRequestToPwPath('/api/dpp-tests', targetUrl.search),
              `/api/tests/start${targetUrl.search}${targetUrl.search.includes('testSource=') ? '' : (targetUrl.search ? '&' : '?') + 'testSource=BATCH_QUIZ'}`,
              `/api/tests/instructions${targetUrl.search}`,
            ];
            for (const candPath of dppCandidates) {
              try {
                const candRes = await fetchPwWithAutoGuest(req, url, candPath, cookies, extraSetCookies, {
                  method: 'GET',
                  timeoutMs: 12_000,
                }, creds);
                if (candRes.ok) {
                  const txt = await candRes.text();
                  const parsed = JSON.parse(txt) as {success?: boolean; data?: unknown};
                  if (parsed?.success && parsed.data) {
                    const outTxt = rewriteNtJsonResponse(pathname, txt, proxyOrigin);
                    cacheDppTestJson(targetUrl.search, outTxt);
                    return new Response(outTxt, {
                      status: 200,
                      headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, max-age=0'},
                    });
                  }
                }
              } catch {
                // Try next
              }
            }
          }

          if (shouldFallbackApiToPw(pathname)) {
            const pwMappedPath = mapUiApiRequestToPwPath(pathname, targetUrl.search);
            const pwRes = await fetchPwWithAutoGuest(req, url, pwMappedPath, cookies, extraSetCookies, {
              method,
              body: bodyPayload,
              timeoutMs: 25_000,
            }, creds);
            if (pwRes.ok || !upstreamRes || uiFailed || upstreamRes.status === 404 || upstreamRes.status === 403) {
              upstreamRes = pwRes;
              fellBackToPw = true;
              if (pwRes.ok) uiFailed = false;
            }
          }
        }

        if (uiFailed || !upstreamRes || !upstreamRes.ok) {
          if (pathname === '/api/auth/serverInfo') {
            return new Response(cachedServerInfoJson || buildServerInfoFallbackJson(), {
              status: 200,
              headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, max-age=0'},
            });
          }
          if (pathname === '/api/player-notes') {
            return jsonResponse({success: true, data: []}, 200);
          }
          if (pathname === '/api/CheckTgStatus') {
            return jsonResponse({success: true, connected: true, verified: true}, 200);
          }
          if (pathname === '/api/AboutMe') {
            return jsonResponse({success: true, user: {name: 'Student', isGuest: true}, enrolledBatches: []}, 200);
          }
          if (pathname === '/api/progress') {
            return jsonResponse({success: true, items: {}}, 200);
          }
          if (pathname === '/api/enrollBatch' || pathname === '/api/UnenrollBatch') {
            return jsonResponse({success: true}, 200);
          }
        }
      }

      const isRscRequest = url.searchParams.has('_rsc') || req.headers.get('rsc') === '1';

      if (
        method === 'GET' &&
        !usePwDirect &&
        !fellBackToPw &&
        !isRscRequest &&
        isFallbackUiPath(pathname) &&
        (!upstreamRes || uiFailed || upstreamRes.status >= 300)
      ) {
        return new Response(renderFallbackPageHtml(pathname, url.search, cachedUiCssPaths), {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store, max-age=0',
          },
        });
      }

      if (!upstreamRes) {
        return jsonResponse({success: false, message: 'Upstream temporarily unavailable'}, 502);
      }

      if (isRscRequest && uiFailed) {
        return jsonResponse({success: false, message: 'RSC unavailable; fallback to full load'}, 404);
      }

      const effectiveOrigin = (usePwDirect && !fellBackToUi) || fellBackToPw ? PW_ORIGIN : UI_ORIGIN;
      const contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
      const isHtml = contentType.includes('text/html');
      const isRsc = contentType.includes('text/x-component') || isRscRequest;
      const isJs = contentType.includes('javascript') || pathname.endsWith('.js') || pathname.endsWith('.mjs');
      const isJson = contentType.includes('application/json');
      const isStaticAsset = method === 'GET' && pathname.startsWith('/_next/static/');

      let preReadJsonText: string | null = null;
      if (PW_AUTH_MUTATING_PATHS.has(pathname) && !upstreamRes.ok && !isJson && upstreamRes.status >= 500) {
        return jsonResponse(
          {
            success: false,
            code: 'UPSTREAM_AUTH_ERROR',
            message: 'Authentication server is temporarily unavailable. Please try again in a few seconds.',
          },
          502,
        );
      }

      if (pathname === '/api/auth/verify-otp' && method === 'POST' && upstreamRes.ok) {
        const upstreamCookieList = extractSetCookieValues(upstreamRes);
        const rawAccessCookie = extractCookieByName(upstreamCookieList, 'accessToken');
        const cookieAccessVal = rawAccessCookie ? parseCookieValueFromSetHeader(rawAccessCookie, 'accessToken') : null;
        let verifySucceeded = true;
        let jsonAccessTok = '';
        let jsonRefreshTok = '';
        if (isJson) {
          preReadJsonText = await upstreamRes.text();
          try {
            const parsedVerify = JSON.parse(preReadJsonText) as {
              success?: boolean;
              ok?: boolean;
              accessToken?: string;
              access_token?: string;
              token?: string;
              refreshToken?: string;
              refresh_token?: string;
              data?: {
                accessToken?: string;
                access_token?: string;
                token?: string;
                refreshToken?: string;
                refresh_token?: string;
                user?: {accessToken?: string; access_token?: string};
              };
            };
            if (parsedVerify && (parsedVerify.success === false || parsedVerify.ok === false)) {
              verifySucceeded = false;
            }
            const rawAccess = String(
              parsedVerify?.accessToken ||
                parsedVerify?.access_token ||
                parsedVerify?.token ||
                parsedVerify?.data?.accessToken ||
                parsedVerify?.data?.access_token ||
                parsedVerify?.data?.token ||
                parsedVerify?.data?.user?.accessToken ||
                parsedVerify?.data?.user?.access_token ||
                '',
            ).trim();
            jsonAccessTok = rawAccess.replace(/^Bearer\s+/i, '').trim();
            const rawRefresh = String(
              parsedVerify?.refreshToken ||
                parsedVerify?.refresh_token ||
                parsedVerify?.data?.refreshToken ||
                parsedVerify?.data?.refresh_token ||
                '',
            ).trim();
            jsonRefreshTok = rawRefresh.replace(/^Bearer\s+/i, '').trim();
          } catch {
            // Keep verifySucceeded=true if upstream returned HTTP 2xx non-JSON
          }
        }
        if (verifySucceeded) {
          const authMarker = await signUserAuthMarker(mediaSecret, 2592000);
          extraSetCookies.push(buildAuthCookieHeader('gb_user_auth', authMarker, 2592000, isHttps));
          if (!cookieAccessVal && jsonAccessTok) {
            extraSetCookies.push(buildAuthCookieHeader('accessToken', jsonAccessTok, 1296000, isHttps));
          }
          const rawRefreshCookie = extractCookieByName(upstreamCookieList, 'refreshToken');
          const cookieRefreshVal = rawRefreshCookie ? parseCookieValueFromSetHeader(rawRefreshCookie, 'refreshToken') : null;
          if (!cookieRefreshVal && jsonRefreshTok) {
            extraSetCookies.push(buildAuthCookieHeader('refreshToken', jsonRefreshTok, 2592000, isHttps));
          }
        }
      }

      const outHeaders = buildForwardedHeaders(
        upstreamRes,
        isHttps,
        proxyOrigin,
        effectiveOrigin,
        extraSetCookies,
        true,
      );

      if (upstreamRes.status >= 300 && upstreamRes.status < 400) {
        return new Response(null, {status: upstreamRes.status, headers: outHeaders});
      }

      if (isHtml || isRsc) {
        outHeaders.set('Cache-Control', 'no-store, max-age=0');
        outHeaders.delete('etag');
        outHeaders.delete('last-modified');
        const text = preReadHtmlText !== null ? preReadHtmlText : await upstreamRes.text();
        if (isHtml && !isRsc) extractAndCacheCssPaths(text);
        return new Response(rewriteNtHtmlOrRsc(text, proxyOrigin, isHtml && !isRsc, pathname), {
          status: upstreamRes.status,
          headers: outHeaders,
        });
      }

      if (isJs) {
        outHeaders.set('Cache-Control', isStaticAsset ? 'public, max-age=3600' : 'no-store, max-age=0');
        outHeaders.delete('etag');
        outHeaders.delete('last-modified');
        const text = await upstreamRes.text();
        const rewrittenJs = rewriteNtJsChunk(text, proxyOrigin, pathname);
        if (isStaticAsset && upstreamRes.ok) {
          cacheStaticAsset(
            `${proxyOrigin}|${pathname}${url.search}`,
            textEncoder.encode(rewrittenJs),
            contentType || 'application/javascript; charset=utf-8',
          );
        }
        return new Response(rewrittenJs, {
          status: upstreamRes.status,
          headers: outHeaders,
        });
      }

      if (isJson) {
        outHeaders.set('Cache-Control', 'no-store, max-age=0');
        const text = preReadJsonText !== null ? preReadJsonText : await upstreamRes.text();
        if (
          pathname === '/api/player-notes' &&
          method === 'GET' &&
          upstreamRes.status >= 500 &&
          text.includes('Cast to ObjectId failed')
        ) {
          return jsonResponse({success: true, data: []}, 200);
        }
        const rewrittenJson = rewriteNtJsonResponse(pathname, text, proxyOrigin);
        if (upstreamRes.ok) {
          if (pathname === '/api/auth/serverInfo') {
            cachedServerInfoJson = rewrittenJson;
          } else if (pathname === '/api/dpp-tests') {
            cacheDppTestJson(targetUrl.search, rewrittenJson);
          }
        }
        return new Response(rewrittenJson, {
          status: upstreamRes.status,
          headers: outHeaders,
        });
      }

      const rawStreamInnerUrl =
        pathname === '/api/stream-proxy' ? (url.searchParams.get('url') || '').trim() : '';
      let manifestBaseUrl = targetUrl.toString();
      let manifestExtraParams: URLSearchParams | undefined;
      if (rawStreamInnerUrl) {
        try {
          const parsedInner = new URL(rawStreamInnerUrl);
          manifestBaseUrl = parsedInner.toString();
          manifestExtraParams = parsedInner.searchParams;
        } catch {
          // Keep targetUrl
        }
      }

      const buf = new Uint8Array(await upstreamRes.arrayBuffer());
      const manifestKind = sniffManifestKind(textDecoder.decode(buf.subarray(0, 4096)));
      if (manifestKind === 'hls') {
        outHeaders.set('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        outHeaders.set('Cache-Control', 'no-store, max-age=0');
        return new Response(
          await rewriteHlsPlaylist(textDecoder.decode(buf), manifestBaseUrl, proxyOrigin, mediaSecret, manifestExtraParams),
          {status: upstreamRes.status, headers: outHeaders},
        );
      }
      if (manifestKind === 'dash') {
        outHeaders.set('Content-Type', 'application/dash+xml; charset=utf-8');
        outHeaders.set('Cache-Control', 'no-store, max-age=0');
        return new Response(
          await rewriteDashManifest(textDecoder.decode(buf), manifestBaseUrl, proxyOrigin, mediaSecret),
          {status: upstreamRes.status, headers: outHeaders},
        );
      }
      if (isStaticAsset && upstreamRes.ok) {
        outHeaders.set('Cache-Control', 'public, max-age=3600');
        cacheStaticAsset(
          `${proxyOrigin}|${pathname}${url.search}`,
          buf,
          contentType || 'application/octet-stream',
        );
      }

      return new Response(buf, {status: upstreamRes.status, headers: outHeaders});
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Proxy error';
      return jsonResponse({success: false, message}, 502);
    }
  },
};
