import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import express, {type Request, type Response} from 'express';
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
  isPrivateOrReservedIp,
  isSameOriginRequest,
  isUiBlockedOrRateLimitedHtml,
  mapPwApiRequestToUiPath,
  mapUiApiRequestToPwPath,
  rewriteBrandAndOriginStrings,
  rewriteCspHeader,
  rewriteNtHtmlOrRsc,
  rewriteNtJsChunk,
  rewriteNtJsonResponse,
  sanitizeRedirectPath,
  shouldFallbackApiToPw,
  shouldFallbackPwToUi,
  shouldRouteApiToPwDirect,
} from './lib/gb-hybrid.ts';
import {
  DEFAULT_UI_CSS_PATHS,
  isFallbackUiPath,
  renderFallbackPageHtml,
  renderLoginGateHtml,
} from './lib/gb-fallback-pages.ts';

let cachedUiCssPaths: string[] = DEFAULT_UI_CSS_PATHS;
function extractAndCacheCssPaths(html: string) {
  const matches = html.match(/\/_next\/static\/css\/[a-zA-Z0-9._-]+\.css/g);
  if (matches && matches.length > 0) {
    cachedUiCssPaths = [...new Set(matches)];
  }
}

const STATIC_CACHE_MAX = 150;
const staticAssetCache = new Map<string, {buffer: Buffer; contentType: string}>();
const DPP_TEST_CACHE_MAX = 100;
const cachedDppTests = new Map<string, string>();
let cachedUiBatchPage1: unknown[] = [];
let cachedServerInfoJson = '';
let uiCooldownUntil = 0;

const PW_API_KEY = (process.env.PW_API_KEY || '').trim();
const PW_ACCESS_TOKEN = (process.env.PW_ACCESS_TOKEN || '').trim();
const PW_VERIFY_COOKIE = (process.env.PW_VERIFY_COOKIE || '').trim();
const UI_VIDEO_COOKIE = (process.env.UI_VIDEO_COOKIE || '').trim();

const PW_AUTH_MUTATING_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/verify-otp',
  '/api/auth/resend-otp',
  '/api/auth/logout',
]);

function getAuthSessionSecret(): string {
  if (!authSessionSecret) {
    authSessionSecret = process.env.MEDIA_PROXY_SECRET || crypto.randomBytes(32).toString('hex');
  }
  return authSessionSecret;
}

function signUserAuthMarker(ttlSeconds = 2592000): string {
  const expMs = Date.now() + ttlSeconds * 1000;
  const payload = `v1.${expMs}`;
  const sig = crypto.createHmac('sha256', getAuthSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyUserAuthMarker(raw: string | undefined | null): boolean {
  const val = String(raw || '').trim();
  if (!val) return false;
  const parts = val.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const expMs = Number(parts[1]);
  if (!Number.isFinite(expMs) || expMs <= Date.now() + 10_000) return false;
  const expected = crypto
    .createHmac('sha256', getAuthSessionSecret())
    .update(`${parts[0]}.${parts[1]}`)
    .digest('base64url');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(parts[2], 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isValidUserAccessToken(token?: string | null): boolean {
  return inspectUserAccessToken(token) === 'valid_jwt';
}

function isAuthenticatedUser(cookies: Map<string, string>): boolean {
  if (PW_API_KEY || PW_ACCESS_TOKEN) return true;
  const tokenKind = inspectUserAccessToken(cookies.get('accessToken'));
  if (tokenKind === 'empty' || tokenKind === 'invalid_jwt') return false;
  const marker = cookies.get('gb_user_auth');
  if (verifyUserAuthMarker(marker)) return true;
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

function markUiLimited() {
  uiCooldownUntil = Date.now() + 30_000;
}

function isUiCoolingDown(): boolean {
  return Date.now() < uiCooldownUntil;
}

function isUiBlockedStatus(status: number): boolean {
  return status === 402 || status === 403 || status === 429 || status >= 500;
}

function cacheStaticAsset(key: string, buffer: Buffer, contentType: string) {
  if (staticAssetCache.size >= STATIC_CACHE_MAX) {
    const firstKey = staticAssetCache.keys().next().value;
    if (firstKey) staticAssetCache.delete(firstKey);
  }
  staticAssetCache.set(key, {buffer, contentType});
}

function cacheDppTestJson(key: string, jsonText: string) {
  if (cachedDppTests.size >= DPP_TEST_CACHE_MAX) {
    const firstKey = cachedDppTests.keys().next().value;
    if (firstKey) cachedDppTests.delete(firstKey);
  }
  cachedDppTests.set(key, jsonText);
}

let cachedIcon: {buffer: Buffer; contentType: string} | null = null;
let iconPromise: Promise<{buffer: Buffer; contentType: string}> | null = null;

const LOCAL_GB_ICON_PATH = path.resolve(process.cwd(), 'public/assets/aistudio/GB_STUDY_84f9063c.jpeg');

async function fetchIconAsset(): Promise<{buffer: Buffer; contentType: string}> {
  if (cachedIcon) return cachedIcon;
  if (iconPromise) return iconPromise;

  iconPromise = (async () => {
    try {
      if (fs.existsSync(LOCAL_GB_ICON_PATH)) {
        const buffer = await fs.promises.readFile(LOCAL_GB_ICON_PATH);
        cachedIcon = {buffer, contentType: 'image/jpeg'};
        return cachedIcon;
      }
    } catch {
      // Fallback to remote icon URL if local file read fails
    }

    try {
      const directRes = await fetch(ICON_DIRECT_URL, {
        headers: {'User-Agent': DEFAULT_UA},
      });
      if (directRes.ok) {
        const contentType = directRes.headers.get('content-type') || 'image/png';
        if (contentType.startsWith('image/')) {
          const buffer = Buffer.from(await directRes.arrayBuffer());
          cachedIcon = {buffer, contentType};
          return cachedIcon;
        }
      }
    } catch {
      // Fallback to ibb.co viewer page og:image
    }

    const pageRes = await fetch(ICON_PAGE_URL, {
      headers: {'User-Agent': DEFAULT_UA},
    });
    const html = await pageRes.text();
    const match = html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i);
    if (!match || !match[1]) {
      throw new Error('Unable to resolve icon image URL');
    }
    const resolvedUrl = new URL(match[1]);
    if (resolvedUrl.protocol !== 'https:') {
      throw new Error('Invalid resolved icon protocol');
    }
    const imgRes = await fetch(resolvedUrl.toString(), {
      headers: {'User-Agent': DEFAULT_UA},
    });
    if (!imgRes.ok) {
      throw new Error(`Icon fetch failed with ${imgRes.status}`);
    }
    const buffer = Buffer.from(await imgRes.arrayBuffer());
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

function isHttpsRequest(req: Request): boolean {
  const protoHeader = (req.get('x-forwarded-proto') || req.protocol || '').toLowerCase();
  if (protoHeader.includes('https')) return true;
  if ((req.get('x-forwarded-ssl') || '').toLowerCase() === 'on') return true;
  const forwarded = (req.get('forwarded') || '').toLowerCase();
  if (forwarded.includes('proto=https')) return true;
  const origin = (req.get('origin') || '').toLowerCase();
  const referer = (req.get('referer') || '').toLowerCase();
  if (origin.startsWith('https://') || referer.startsWith('https://')) return true;
  const host = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim().toLowerCase();
  const hostName = host.replace(/:\d+$/, '');
  if (
    hostName &&
    hostName !== 'localhost' &&
    hostName !== '127.0.0.1' &&
    hostName !== '0.0.0.0' &&
    hostName !== '[::1]'
  ) {
    return true;
  }
  return false;
}

function getProxyOrigin(req: Request): string {
  const proto = isHttpsRequest(req) ? 'https' : 'http';
  const hostHeader = (req.get('x-forwarded-host') || req.get('host') || 'localhost:3000').split(',')[0].trim();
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
  const ua = req.get('user-agent') || '';
  if (ua.length >= 20 && /mozilla|chrome|safari|firefox|edg/i.test(ua) && !/headless/i.test(ua)) {
    return ua;
  }
  return DEFAULT_UA;
}

function buildUpstreamHeaders(
  req: Request,
  targetOrigin: string,
  targetHost: string,
  cookieOverride?: string,
): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_REQUEST_HEADERS.has(lower)) continue;
    headers[lower] = Array.isArray(value) ? value.join(', ') : value;
  }

  headers['host'] = targetHost;
  headers['user-agent'] = getUpstreamUserAgent(req);
  headers['accept-encoding'] = 'gzip, deflate';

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

  if (!headers['sec-fetch-site']) headers['sec-fetch-site'] = 'same-origin';
  if (!headers['sec-fetch-mode']) {
    headers['sec-fetch-mode'] = req.headers.accept?.includes('text/html') ? 'navigate' : 'cors';
  }
  if (!headers['sec-fetch-dest']) {
    headers['sec-fetch-dest'] = req.headers.accept?.includes('text/html') ? 'document' : 'empty';
  }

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

const RUNTIME_CACHE_PATH = path.join(os.tmpdir(), 'gb-study-proxy-runtime-cache.json');
let authSessionSecret = '';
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

function decodeJwtExpiryMs(jwt: string, fallbackMinutes = 18): number {
  try {
    const parts = jwt.split('.');
    if (parts.length >= 2) {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {exp?: number};
      if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
        return payload.exp * 1000;
      }
    }
  } catch {
    // Use fallback TTL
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
    saveRuntimeCache();
  }
}

function loadRuntimeCache(): void {
  try {
    if (!fs.existsSync(RUNTIME_CACHE_PATH)) {
      getAuthSessionSecret();
      saveRuntimeCache();
      return;
    }
    const raw = JSON.parse(fs.readFileSync(RUNTIME_CACHE_PATH, 'utf8')) as {
      authSessionSecret?: string;
      verifySession?: VerifySessionCache | null;
      guestSession?: GuestSessionCache | null;
      verifyCooldownUntil?: number;
      guestDisabledUntil?: number;
    };
    if (typeof raw.authSessionSecret === 'string' && raw.authSessionSecret.length >= 32) {
      authSessionSecret = raw.authSessionSecret;
    } else {
      getAuthSessionSecret();
      saveRuntimeCache();
    }
    const now = Date.now();
    if (raw.verifySession && raw.verifySession.expiresAt - now > 60_000) {
      cachedVerifySession = raw.verifySession;
    }
    if (raw.guestSession && raw.guestSession.expiresAt - now > 60_000) {
      const hasValidVerify =
        Boolean(raw.guestSession.verifyValue) && decodeJwtExpiryMs(raw.guestSession.verifyValue, 0) > now + 60_000;
      cachedGuestSession = {
        ...raw.guestSession,
        verifyValue: hasValidVerify ? raw.guestSession.verifyValue : '',
      };
      if (!cachedVerifySession && hasValidVerify) {
        promoteVerifyToken(raw.guestSession.verifyValue, raw.guestSession.dv);
      }
    }
    if (typeof raw.verifyCooldownUntil === 'number' && raw.verifyCooldownUntil > now) {
      verifyCooldownUntil = raw.verifyCooldownUntil;
    }
    if (typeof raw.guestDisabledUntil === 'number' && raw.guestDisabledUntil > now) {
      guestDisabledUntil = raw.guestDisabledUntil;
    }
  } catch {
    getAuthSessionSecret();
  }
}

function saveRuntimeCache(): void {
  try {
    fs.writeFileSync(
      RUNTIME_CACHE_PATH,
      JSON.stringify({
        authSessionSecret: getAuthSessionSecret(),
        verifySession: cachedVerifySession,
        guestSession: cachedGuestSession,
        verifyCooldownUntil,
        guestDisabledUntil,
      }),
      {mode: 0o600},
    );
  } catch {
    // Non-fatal
  }
}

function extractSetCookieValues(res: globalThis.Response): string[] {
  const getSetCookie = (res.headers as unknown as {getSetCookie?: () => string[]}).getSetCookie;
  return typeof getSetCookie === 'function' ? getSetCookie.call(res.headers) : [];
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

function captureUpstreamSessionCookies(
  res: globalThis.Response,
  reqCookies?: Map<string, string>,
  isGuestCreate = false,
): void {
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
      saveRuntimeCache();
    }
  }
}

async function acquireFallbackVerifySession(
  req: Request,
  existingCookies: Map<string, string>,
  forceRefresh = false,
) {
  const isHttps = isHttpsRequest(req);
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
        saveRuntimeCache();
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
          saveRuntimeCache();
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
  existingCookies: Map<string, string>,
  forceNew = false,
): Promise<{
  ok: boolean;
  cookiesToInject: Map<string, string>;
  setCookies: string[];
}> {
  const isHttps = isHttpsRequest(req);
  const cookies = new Map(existingCookies);
  const setCookies: string[] = [];

  if (!forceNew && (cookies.get('accessToken') || PW_API_KEY)) {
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
      const verify = await acquireFallbackVerifySession(req, cookies, false);
      if (verify.ok && verify.verifyCookieValue) {
        activeVerify = verify.verifyCookieValue;
        g.verifyValue = activeVerify;
        if (verify.dvValue) g.dv = verify.dvValue;
        saveRuntimeCache();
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
    const verify = await acquireFallbackVerifySession(req, cookies, forceNew);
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
        saveRuntimeCache();
        return null;
      }
      if (text.includes('HUMAN_CHECK_REQUIRED') || gcRes.headers.get('x-human-check') === 'required') {
        const refreshed = await acquireFallbackVerifySession(req, cookies, true);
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
        saveRuntimeCache();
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

const MEDIA_PROXY_SECRET = crypto.randomBytes(32);

async function resolveAndValidatePublicHost(hostname: string): Promise<boolean> {
  const cleanHost = hostname.toLowerCase().replace(/\.$/, '');
  if (!cleanHost) return false;
  if (net.isIP(cleanHost)) {
    return !isPrivateOrReservedIp(cleanHost);
  }
  try {
    const records = await dns.lookup(cleanHost, {all: true, verbatim: true});
    if (!records || records.length === 0) return false;
    return records.every((rec) => !isPrivateOrReservedIp(rec.address));
  } catch {
    return false;
  }
}

function signMediaHmac(encodedUrl: string): string {
  return crypto.createHmac('sha256', MEDIA_PROXY_SECRET).update(encodedUrl).digest('base64url');
}

function verifyMediaHmac(encodedUrl: string, sig: string): boolean {
  if (!encodedUrl || !sig) return false;
  const expected = signMediaHmac(encodedUrl);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(sig, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signMediaProxyUrl(targetUrl: string, proxyOrigin: string): string {
  const parsed = isAllowedExternalMediaUrl(targetUrl);
  if (!parsed) return targetUrl;
  const encoded = Buffer.from(parsed.toString(), 'utf8').toString('base64url');
  const sig = signMediaHmac(encoded);
  return `${proxyOrigin}${GB_MEDIA_PATH}?u=${encodeURIComponent(encoded)}&sig=${encodeURIComponent(sig)}`;
}

function signPrefixHmac(encodedPrefix: string, encodedAuth: string): string {
  return crypto
    .createHmac('sha256', MEDIA_PROXY_SECRET)
    .update(`pfx:${encodedPrefix}:${encodedAuth}`)
    .digest('base64url');
}

function verifyPrefixHmac(encodedPrefix: string, encodedAuth: string, psig: string): boolean {
  if (!encodedPrefix || !psig) return false;
  const expected = signPrefixHmac(encodedPrefix, encodedAuth);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(psig, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function rewriteHlsPlaylist(
  playlist: string,
  baseUpstreamUrl: string,
  proxyOrigin: string,
  extraAuthParams?: URLSearchParams,
): string {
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
      encodedPrefix = Buffer.from(prefixStr, 'utf8').toString('base64url');
      encodedAuth = sharedAuthParams.toString()
        ? Buffer.from(sharedAuthParams.toString(), 'utf8').toString('base64url')
        : '';
      prefixSig = signPrefixHmac(encodedPrefix, encodedAuth);
    }
  }

  const rewriteUri = (rawUri: string): string => {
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

      // Fast path: sign prefix once per playlist for media segments inside base directory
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

      return signMediaProxyUrl(resolved.toString(), proxyOrigin);
    } catch {
      return rawUri;
    }
  };

  return playlist
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/gi, (_full, uri: string) => `URI="${rewriteUri(uri)}"`);
      }
      return rewriteUri(trimmed);
    })
    .join('\n');
}

function rewriteDashManifest(manifest: string, baseUpstreamUrl: string, proxyOrigin: string): string {
  let out = manifest.replace(/https:\/\/pw\.delta-verse\.xyz/g, proxyOrigin);
  out = out.replace(/<BaseURL>([^<]+)<\/BaseURL>/gi, (_full, rawUrl: string) => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return `<BaseURL>${rawUrl}</BaseURL>`;
    try {
      const resolved = new URL(trimmed, baseUpstreamUrl);
      if (resolved.origin === proxyOrigin) return `<BaseURL>${resolved.toString()}</BaseURL>`;
      if (resolved.origin === PW_ORIGIN && resolved.pathname.startsWith('/api/')) {
        return `<BaseURL>${proxyOrigin}${resolved.pathname}${resolved.search}</BaseURL>`;
      }
      if (resolved.protocol === 'https:' || resolved.protocol === 'http:') {
        return `<BaseURL>${signMediaProxyUrl(resolved.toString(), proxyOrigin)}</BaseURL>`;
      }
    } catch {
      // Keep original on invalid BaseURL
    }
    return `<BaseURL>${rawUrl}</BaseURL>`;
  });
  return out;
}

function sniffManifestKind(headBytes: string): 'dash' | 'hls' | 'binary' {
  const head = headBytes.replace(/^\uFEFF/, '').trimStart();
  if (head.startsWith('#EXTM3U')) return 'hls';
  if (head.startsWith('<MPD') || (head.startsWith('<?xml') && head.includes('<MPD'))) return 'dash';
  return 'binary';
}

interface ScheduleMeta {
  subjectHex: string;
  urlType: string;
  startTime: string;
  classActiveTime: string;
  endTime: string;
}

const scheduleMetaCache = new Map<string, {meta: ScheduleMeta; at: number}>();

function classifyPwFailure(res: globalThis.Response, bodyText: string): 'auth' | 'throttled' | 'other' {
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
  pathWithQuery: string,
  cookies: Map<string, string>,
  extraSetCookies: string[],
  init?: {method?: string; body?: ArrayBuffer; headers?: Record<string, string>; timeoutMs?: number},
): Promise<globalThis.Response> {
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
    if (PW_VERIFY_COOKIE && !effectiveCookies.has('deltaverse_cf_verify')) {
      effectiveCookies.set('deltaverse_cf_verify', PW_VERIFY_COOKIE);
    }
    if (PW_ACCESS_TOKEN && !effectiveCookies.has('accessToken')) {
      effectiveCookies.set('accessToken', PW_ACCESS_TOKEN);
    }
  }

  if (!isAuthEndpoint && !effectiveCookies.get('accessToken') && !PW_API_KEY && Date.now() >= guestDisabledUntil) {
    const guest = await ensureGuestSession(req, effectiveCookies);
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
        host: PW_HOST,
        'user-agent': getUpstreamUserAgent(req),
        accept: 'application/json, text/plain, */*',
        'content-type': req.get('content-type') || 'application/json',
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
      hdrs = buildUpstreamHeaders(req, PW_ORIGIN, PW_HOST, serializeCookieMap(cookieMap));
    }
    if (PW_API_KEY && !hdrs['x-api-key']) {
      hdrs['x-api-key'] = PW_API_KEY;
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

  if (!isAuthEndpoint && !PW_API_KEY && (res.status === 401 || res.status === 403)) {
    const text = await res.clone().text().catch(() => '');
    const hasRealUserToken = isAuthenticatedUser(cookies);
    if (hasRealUserToken && (text.includes('HUMAN_CHECK_REQUIRED') || res.headers.get('x-human-check') === 'required')) {
      const verify = await acquireFallbackVerifySession(req, effectiveCookies, true);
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
        saveRuntimeCache();
      } else if (res.status === 401 || text.includes('HUMAN_CHECK_REQUIRED') || res.headers.get('x-human-check') === 'required') {
        const refreshed = await ensureGuestSession(req, effectiveCookies, true);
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
  batchId: string,
  subjectId: string,
  videoId: string,
  cookies: Map<string, string>,
  extraSetCookies: string[],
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
    let schedRes = await fetchPwWithAutoGuest(req, schedPath, cookies, extraSetCookies, {
      method: 'GET',
      timeoutMs: 4500,
    });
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
        subjectHex =
          extractHex24(item.batchSubjectId) ||
          extractHex24(item.subjectId) ||
          subjectHex;
        urlType = String(item.urlType || '');
        startTime = String(item.startTime || '');
        classActiveTime = String(item.classActiveTime || '');
        endTime = String(item.endTime || '');
      }
    }
  } catch {
    // Continue with BatchInfo fallback below if needed
  }

  if (!subjectHex && batchId && subjectId && subjectId !== videoId) {
    try {
      let biRes = await fetchPwWithAutoGuest(
        req,
        `/api/BatchInfo?BatchId=${encodeURIComponent(batchId)}&Type=details`,
        cookies,
        extraSetCookies,
        {method: 'GET', timeoutMs: 4500},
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

function forwardResponseHeaders(
  upstreamRes: globalThis.Response,
  res: Response,
  isHttps: boolean,
  proxyOrigin: string,
  upstreamOrigin: string,
  extraSetCookies: string[] = [],
  forwardUpstreamCookies = true,
): void {
  upstreamRes.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_RESPONSE_HEADERS.has(lower)) return;

    if (lower === 'location') {
      const rewrittenLocation = value.startsWith(upstreamOrigin)
        ? `${proxyOrigin}${value.slice(upstreamOrigin.length)}`
        : value;
      res.setHeader('location', rewrittenLocation);
      return;
    }

    if (lower === 'content-security-policy') {
      const cleaned = rewriteCspHeader(value);
      if (cleaned) res.setHeader('content-security-policy', cleaned);
      return;
    }

    res.setHeader(key, value);
  });

  const upstreamCookies = forwardUpstreamCookies
    ? extractSetCookieValues(upstreamRes).map((c) => formatSetCookieForProxy(c, isHttps))
    : [];
  const allCookies = dedupeSetCookies([...extraSetCookies, ...upstreamCookies]);
  if (allCookies.length > 0) {
    res.setHeader('set-cookie', allCookies);
  }
}

async function startServer() {
  loadRuntimeCache();
  const app = express();
  app.set('trust proxy', true);

  fetchIconAsset().catch(() => {});
  app.use(express.raw({type: '*/*', limit: '25mb'}));

  // Downloadable Cloudflare Pages deployment ZIP
  app.get('/gb-study-cloudflare-pages.zip', (_req, res) => {
    const zipPath = path.resolve(process.cwd(), 'public/gb-study-cloudflare-pages.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({success: false, message: 'Cloudflare Pages ZIP package not found'});
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="gb-study-cloudflare-pages.zip"');
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.status(200).sendFile(zipPath);
  });

  // Brand icon
  app.get([ICON_LOCAL_PATH, '/gb-icon.png', '/favicon.ico'], async (_req, res) => {
    try {
      const {buffer, contentType} = await fetchIconAsset();
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.status(200).send(buffer);
    } catch {
      res.redirect(302, ICON_DIRECT_URL);
    }
  });

  // Next.js image optimizer pass-through / icon intercept
  app.get('/_next/image', async (req, res, next) => {
    const imgUrl = String(req.query.url || '');
    if (
      imgUrl.includes('gb-icon.png') ||
      imgUrl.includes('i.ibb.co/Q3g9fGSt') ||
      imgUrl.includes('GB_STUDY_84f9063c')
    ) {
      try {
        const {buffer, contentType} = await fetchIconAsset();
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
        res.status(200).send(buffer);
        return;
      } catch {
        res.redirect(302, ICON_DIRECT_URL);
        return;
      }
    }
    next();
  });

  // Neutralize video-security Turnstile gate cleanly
  app.get('/api/video-security/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.status(200).json({success: true, enabled: false, verified: true, siteKey: ''});
  });

  app.post('/api/video-security/verify', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.status(200).json({success: true, verified: true});
  });

  // Telemetry / beacons no-op
  app.post(['/api/track-anon', '/api/origin-beacon', '/api/verify/diag', '/api/log'], (_req, res) => {
    res.status(204).end();
  });

  app.get('/api/auth/session', (req, res) => {
    const cookies = parseCookieMap(req.headers.cookie || '');
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.status(200).json({success: true, authenticated: isAuthenticatedUser(cookies)});
  });

  app.post('/api/auth/logout', (req, res) => {
    const proxyOrigin = getProxyOrigin(req);
    const reqOrigin = req.get('origin');
    if (reqOrigin && !isSameOriginRequest(reqOrigin, proxyOrigin)) {
      res.status(403).json({success: false, message: 'Forbidden origin'});
      return;
    }
    const isHttps = isHttpsRequest(req);
    res.setHeader('set-cookie', buildClearAuthCookies(isHttps));
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.status(200).json({success: true});
  });

  // Main page login gate when unauthenticated; direct Batches/redirect when signed in
  app.get('/', (req, res) => {
    const cookies = parseCookieMap(req.headers.cookie || '');
    const rawRedirect = typeof req.query.redirect === 'string' ? req.query.redirect : '';
    const redirectTarget = sanitizeRedirectPath(rawRedirect);
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    if (!isAuthenticatedUser(cookies)) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.status(200).send(renderLoginGateHtml(redirectTarget));
      return;
    }
    res.redirect(302, redirectTarget);
  });

  // Server-side hard login gate across all protected routes, media streams, PDFs & APIs
  app.use((req, res, next) => {
    const method = req.method.toUpperCase();
    if (isPublicGatePath(method, req.path)) {
      next();
      return;
    }
    const cookies = parseCookieMap(req.headers.cookie || '');
    const authed = isAuthenticatedUser(cookies);
    if (!authed) {
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      if (req.path.startsWith('/api/') || method !== 'GET') {
        res.status(401).json({
          success: false,
          code: 'AUTH_REQUIRED',
          message: 'Please sign in on the main page to continue.',
        });
        return;
      }
      const isRsc = req.query._rsc !== undefined || req.headers.rsc === '1';
      if (isRsc) {
        res.status(401).json({success: false, code: 'AUTH_REQUIRED', message: 'Authentication required'});
        return;
      }
      if (req.path === '/auth') {
        res.redirect(302, '/');
        return;
      }
      res.redirect(302, `/?redirect=${encodeURIComponent(req.originalUrl)}`);
      return;
    }
    if (method === 'GET' && req.path === '/auth') {
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.redirect(302, '/study/batches');
      return;
    }
    next();
  });

  // SSRF-guarded direct PDF viewer & download proxy (independent of UI_ORIGIN)
  app.get('/api/pdf-viewer', async (req, res) => {
    try {
      const rawUrl = String(req.query.url || '').trim();
      if (!rawUrl) {
        res.status(400).json({success: false, message: 'Missing PDF url parameter'});
        return;
      }
      const initialParsed = isAllowedExternalMediaUrl(rawUrl);
      if (!initialParsed) {
        res.status(400).json({success: false, message: 'Disallowed PDF URL'});
        return;
      }

      let currentUrl = initialParsed;
      let upstreamRes: globalThis.Response | null = null;
      for (let hop = 0; hop < 5; hop++) {
        const isPublic = await resolveAndValidatePublicHost(currentUrl.hostname);
        if (!isPublic) {
          res.status(403).json({success: false, message: 'Blocked private PDF host'});
          return;
        }
        const hdrs: Record<string, string> = {
          'user-agent': DEFAULT_UA,
          accept: 'application/pdf,*/*',
        };
        const range = req.get('range');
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
              res.status(403).json({success: false, message: 'Disallowed PDF redirect target'});
              return;
            }
            currentUrl = nextParsed;
            continue;
          }
        }
        upstreamRes = attemptRes;
        break;
      }

      if (!upstreamRes) {
        res.status(502).json({success: false, message: 'Too many PDF redirects'});
        return;
      }
      if (!upstreamRes.ok && upstreamRes.status !== 206) {
        res.status(upstreamRes.status).json({success: false, message: `PDF fetch failed (${upstreamRes.status})`});
        return;
      }

      const rawName = String(req.query.name || 'document.pdf').replace(/[^a-zA-Z0-9._-]+/g, '_');
      const safeName = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
      const isDownload = String(req.query.download || '') === '1';
      const upstreamCt = (upstreamRes.headers.get('content-type') || '').toLowerCase();
      const ct = upstreamCt && !upstreamCt.includes('text/html') && !upstreamCt.includes('octet-stream')
        ? upstreamCt
        : 'application/pdf';

      res.setHeader('Content-Type', ct);
      res.setHeader('Content-Disposition', `${isDownload ? 'attachment' : 'inline'}; filename="${safeName}"`);
      res.setHeader('Cache-Control', 'public, max-age=1800');
      const acceptRanges = upstreamRes.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      const contentRange = upstreamRes.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);

      const buffer = Buffer.from(await upstreamRes.arrayBuffer());
      res.status(upstreamRes.status).send(buffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'PDF proxy error';
      res.status(502).json({success: false, message});
    }
  });

  // HMAC-signed SSRF-guarded media proxy for HLS & DASH manifests, keys, and video segments
  app.get(GB_MEDIA_PATH, async (req, res) => {
    try {
      const encodedU = typeof req.query.u === 'string' ? req.query.u : '';
      const sig = typeof req.query.sig === 'string' ? req.query.sig : '';
      const encodedP = typeof req.query.p === 'string' ? req.query.p : '';
      const encodedA = typeof req.query.a === 'string' ? req.query.a : '';
      const psig = typeof req.query.psig === 'string' ? req.query.psig : '';
      const relFile = typeof req.query.f === 'string' ? req.query.f : '';

      let targetParsed: URL | null = null;
      const extraAuthParams = new URLSearchParams();

      if (encodedP && psig && relFile) {
        if (!verifyPrefixHmac(encodedP, encodedA, psig)) {
          res.status(403).json({success: false, message: 'Invalid media prefix signature'});
          return;
        }
        const prefixStr = Buffer.from(encodedP, 'base64url').toString('utf8');
        const prefixUrl = isAllowedExternalMediaUrl(prefixStr);
        if (!prefixUrl) {
          res.status(400).json({success: false, message: 'Disallowed media prefix URL'});
          return;
        }
        if (
          relFile.startsWith('/') ||
          relFile.includes('..') ||
          relFile.includes('@') ||
          /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(relFile)
        ) {
          res.status(400).json({success: false, message: 'Disallowed relative media path'});
          return;
        }
        try {
          const candidate = new URL(relFile, prefixUrl);
          if (candidate.origin !== prefixUrl.origin || !candidate.pathname.startsWith(prefixUrl.pathname)) {
            res.status(403).json({success: false, message: 'Media path escaped signed prefix'});
            return;
          }
          targetParsed = isAllowedExternalMediaUrl(candidate.toString());
        } catch {
          targetParsed = null;
        }
        if (targetParsed && encodedA) {
          const decodedAuth = new URLSearchParams(Buffer.from(encodedA, 'base64url').toString('utf8'));
          decodedAuth.forEach((val, k) => {
            if (val) {
              extraAuthParams.set(k, val);
              if (!targetParsed!.searchParams.has(k)) targetParsed!.searchParams.set(k, val);
            }
          });
        }
      } else {
        if (!verifyMediaHmac(encodedU, sig)) {
          res.status(403).json({success: false, message: 'Invalid media signature'});
          return;
        }
        const rawTarget = Buffer.from(encodedU, 'base64url').toString('utf8');
        targetParsed = isAllowedExternalMediaUrl(rawTarget);
      }

      if (!targetParsed) {
        res.status(400).json({success: false, message: 'Disallowed media URL'});
        return;
      }

      for (const [k, v] of Object.entries(req.query)) {
        if (k === 'u' || k === 'sig' || k === 'p' || k === 'a' || k === 'psig' || k === 'f') continue;
        const val = Array.isArray(v) ? String(v[0] ?? '') : typeof v === 'string' ? v : '';
        if (val) {
          extraAuthParams.set(k, val);
          if (!targetParsed.searchParams.has(k)) {
            targetParsed.searchParams.set(k, val);
          }
        }
      }

      const proxyOrigin = getProxyOrigin(req);
      let currentUrl = targetParsed;
      let upstreamRes: globalThis.Response | null = null;

      for (let hop = 0; hop < 5; hop++) {
        const isPublic = await resolveAndValidatePublicHost(currentUrl.hostname);
        if (!isPublic) {
          res.status(403).json({success: false, message: 'Blocked private media host'});
          return;
        }

        const headers: Record<string, string> = {
          'user-agent': DEFAULT_UA,
          accept: '*/*',
        };
        const rangeHeader = req.get('range');
        if (rangeHeader) headers['range'] = rangeHeader;
        const ifRangeHeader = req.get('if-range');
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
              res.status(403).json({success: false, message: 'Disallowed media redirect target'});
              return;
            }
            for (const [k, v] of extraAuthParams.entries()) {
              if (!nextParsed.searchParams.has(k)) nextParsed.searchParams.set(k, v);
            }
            currentUrl = nextParsed;
            continue;
          }
        }

        upstreamRes = attemptRes;
        break;
      }

      if (!upstreamRes) {
        res.status(502).json({success: false, message: 'Too many media redirects'});
        return;
      }

      for (const h of ['content-type', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
        const val = upstreamRes.headers.get(h);
        if (val) res.setHeader(h, val);
      }

      const buffer = Buffer.from(await upstreamRes.arrayBuffer());
      const manifestKind = sniffManifestKind(buffer.subarray(0, 4096).toString('utf8'));
      if (manifestKind === 'dash') {
        res.setHeader('Content-Type', 'application/dash+xml; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        res.status(upstreamRes.status).send(rewriteDashManifest(buffer.toString('utf8'), currentUrl.toString(), proxyOrigin));
        return;
      }
      if (manifestKind === 'hls') {
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        res.status(upstreamRes.status).send(
          rewriteHlsPlaylist(buffer.toString('utf8'), currentUrl.toString(), proxyOrigin, extraAuthParams),
        );
        return;
      }

      res.status(upstreamRes.status).send(buffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Media proxy error';
      res.status(502).json({success: false, message});
    }
  });

  // Smart HLS stream endpoint for BOTH Live & Recorded classes (used first by /live and /watch)
  app.get('/api/stream/:videoId/index.m3u8', async (req, res) => {
    try {
      const videoId = String(req.params.videoId || '').trim();
      const batchId = String(req.query.batchId || req.query.batch_id || req.query.BatchId || '').trim();
      const subjectId = String(req.query.subjectId || req.query.subject_id || req.query.SubjectId || '').trim();
      if (!videoId || !batchId) {
        res.status(400).json({success: false, message: 'Missing batchId or videoId'});
        return;
      }

      const proxyOrigin = getProxyOrigin(req);
      const isHttps = isHttpsRequest(req);
      const cookies = parseCookieMap(req.headers.cookie || '');
      const extraSetCookies: string[] = [];

      const meta = await resolveScheduleMeta(req, batchId, subjectId, videoId, cookies, extraSetCookies);
      const subHex = meta.subjectHex || (isHex24(subjectId) ? subjectId : '');
      if (!subHex) {
        res.status(404).json({success: false, message: 'Subject ID could not be resolved'});
        return;
      }

      const live = isLiveWindow(meta, req.get('referer') || '', String(req.query.live || ''));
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
          const r = await fetchPwWithAutoGuest(req, qs, cookies, extraSetCookies, {
            method: 'GET',
            timeoutMs: 12_000,
          });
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
          let playlistRes: globalThis.Response | null = null;
          let playlistText = '';

          if (parsedCandidate.origin === PW_ORIGIN || parsedCandidate.hostname === PW_HOST) {
            playlistRes = await fetchPwWithAutoGuest(
              req,
              `${parsedCandidate.pathname}${parsedCandidate.search}`,
              cookies,
              extraSetCookies,
              {method: 'GET', timeoutMs: 12_000},
            );
            if (playlistRes.ok) playlistText = await playlistRes.text();
          } else {
            const safeUrl = isAllowedExternalMediaUrl(parsedCandidate.toString());
            if (!safeUrl || !(await resolveAndValidatePublicHost(safeUrl.hostname))) continue;

            // Attach full-class DVR start epoch on live HLS playlists, falling back cleanly if rejected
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

          if (extraSetCookies.length > 0) {
            res.setHeader('set-cookie', dedupeSetCookies(extraSetCookies));
          }
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store, max-age=0');
          res.status(200).send(
            rewriteHlsPlaylist(
              playlistText,
              effectiveCandidateUrl.toString(),
              proxyOrigin,
              effectiveCandidateUrl.searchParams,
            ),
          );
          return;
        } catch {
          // Try next provider
        }
      }

      // Secondary fallback: UI_ORIGIN stream endpoint when configured or unlocked
      if (!isUiCoolingDown()) {
        try {
          const uiCookies = new Map(cookies);
          mergeCookieString(uiCookies, UI_VIDEO_COOKIE, true);
          if (!uiCookies.get('studymeta_access')) {
            const uiToken = await ensureUiAccessCookie(getUpstreamUserAgent(req));
            if (uiToken) uiCookies.set('studymeta_access', uiToken);
          }
          const uiStreamUrl = new URL(
            `/api/stream/${encodeURIComponent(videoId)}/index.m3u8?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(subHex)}${live ? '&live=1' : ''}`,
            UI_ORIGIN,
          );
          const uiRes = await fetch(uiStreamUrl.toString(), {
            headers: buildUpstreamHeaders(req, UI_ORIGIN, UI_HOST, serializeCookieMap(uiCookies)),
            signal: AbortSignal.timeout(10_000),
          });
          if (uiRes.ok) {
            const uiText = await uiRes.text();
            if (uiText.trimStart().startsWith('#EXTM3U')) {
              if (extraSetCookies.length > 0) {
                res.setHeader('set-cookie', dedupeSetCookies(extraSetCookies));
              }
              res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store, max-age=0');
              res.status(200).send(
                rewriteHlsPlaylist(uiText, uiStreamUrl.toString(), proxyOrigin, uiStreamUrl.searchParams),
              );
              return;
            }
          } else if (uiRes.status === 429) {
            markUiLimited();
          }
        } catch {
          // Non-fatal UI fallback failure
        }
      }

      if (extraSetCookies.length > 0) {
        res.setHeader('set-cookie', dedupeSetCookies(extraSetCookies));
      }
      void isHttps;
      if (lastPwAuthRequired) {
        res.status(401).json({
          success: false,
          code: 'PW_AUTH_REQUIRED',
          message: 'Upstream requires PW sign-in (OTP) or API key to play lectures. Click "Sign in (PW OTP)" below.',
        });
        return;
      }
      if (lastPwThrottled) {
        res.status(429).json({
          success: false,
          code: 'PW_THROTTLED',
          message: 'Upstream verification is temporarily rate-limited. Click "Sign in (PW OTP)" or try again shortly.',
        });
        return;
      }
      res.status(404).json({success: false, message: 'HLS stream unavailable; fallback to DASH'});
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Stream resolution failed';
      res.status(502).json({success: false, message});
    }
  });

  // Fallback video-url endpoint (ClearKey DASH or HLS via PW) for /watch and /live
  app.get('/api/video-url', async (req, res) => {
    try {
      const batchId = String(req.query.batch_id || req.query.batchId || req.query.BatchId || '').trim();
      const subjectId = String(req.query.subject_id || req.query.subjectId || req.query.SubjectId || '').trim();
      const videoId = String(req.query.video_id || req.query.childId || req.query.ChildId || '').trim();
      if (!batchId || !videoId) {
        res.status(400).json({success: false, message: 'Missing batch_id or video_id'});
        return;
      }

      const proxyOrigin = getProxyOrigin(req);
      const cookies = parseCookieMap(req.headers.cookie || '');
      const extraSetCookies: string[] = [];

      const meta = await resolveScheduleMeta(req, batchId, subjectId, videoId, cookies, extraSetCookies);
      const subHex = meta.subjectHex || (isHex24(subjectId) ? subjectId : '');
      if (!subHex) {
        res.status(400).json({success: false, message: 'Unable to resolve subject ID'});
        return;
      }

      const live = isLiveWindow(meta, req.get('referer') || '', String(req.query.live || ''));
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
          const r = await fetchPwWithAutoGuest(req, qs, cookies, extraSetCookies, {
            method: 'GET',
            timeoutMs: 14_000,
          });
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
              outUrl = signMediaProxyUrl(parsedExternal.toString(), proxyOrigin);
            }
          }

          if (extraSetCookies.length > 0) {
            res.setHeader('set-cookie', dedupeSetCookies(extraSetCookies));
          }
          res.setHeader('Cache-Control', 'no-store, max-age=0');
          res.status(200).json({
            success: true,
            data: {
              url: outUrl,
              signedUrl: outSignedUrl,
              session: {
                signatureExpireAt: Date.now() + 25 * 60_000,
              },
            },
          });
          return;
        } catch {
          // Try next
        }
      }

      // Secondary fallback: UI_ORIGIN video-url endpoint
      if (!isUiCoolingDown()) {
        try {
          const uiCookies = new Map(cookies);
          mergeCookieString(uiCookies, UI_VIDEO_COOKIE, true);
          if (!uiCookies.get('studymeta_access')) {
            const uiToken = await ensureUiAccessCookie(getUpstreamUserAgent(req));
            if (uiToken) uiCookies.set('studymeta_access', uiToken);
          }
          const uiVideoUrl = new URL(
            `/api/video-url?video_id=${encodeURIComponent(videoId)}&batch_id=${encodeURIComponent(batchId)}&subject_id=${encodeURIComponent(subHex || subjectId)}`,
            UI_ORIGIN,
          );
          const uiRes = await fetch(uiVideoUrl.toString(), {
            headers: buildUpstreamHeaders(req, UI_ORIGIN, UI_HOST, serializeCookieMap(uiCookies)),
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
                  outUrl = signMediaProxyUrl(parsedExternal.toString(), proxyOrigin);
                }
              }

              if (extraSetCookies.length > 0) {
                res.setHeader('set-cookie', dedupeSetCookies(extraSetCookies));
              }
              res.setHeader('Cache-Control', 'no-store, max-age=0');
              res.status(200).json({
                success: true,
                data: {
                  url: outUrl,
                  signedUrl: outSignedUrl,
                  session: {
                    signatureExpireAt: Date.now() + 25 * 60_000,
                  },
                },
              });
              return;
            }
          } else if (uiRes.status === 429) {
            markUiLimited();
          }
        } catch {
          // Non-fatal UI fallback failure
        }
      }

      if (extraSetCookies.length > 0) {
        res.setHeader('set-cookie', dedupeSetCookies(extraSetCookies));
      }
      if (lastPwAuthRequired) {
        res.status(401).json({
          success: false,
          code: 'PW_AUTH_REQUIRED',
          message: 'Upstream requires PW sign-in (OTP) or API key to play lectures. Click "Sign in (PW OTP)" below.',
        });
        return;
      }
      if (lastPwThrottled) {
        res.status(429).json({
          success: false,
          code: 'PW_THROTTLED',
          message: 'Upstream verification is temporarily rate-limited. Click "Sign in (PW OTP)" or try again shortly.',
        });
        return;
      }
      res.status(404).json({success: false, message: 'Video stream is currently unavailable'});
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Video URL resolution error';
      res.status(502).json({success: false, message});
    }
  });

  // MPD / DASH segment proxy used by /watch Shaka Player
  app.get('/api/play', async (req, res) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      if (!rawUrl) {
        res.status(400).json({success: false, message: 'Missing url parameter'});
        return;
      }

      const proxyOrigin = getProxyOrigin(req);
      const cookies = parseCookieMap(req.headers.cookie || '');
      const extraSetCookies: string[] = [];

      let targetUrl: URL;
      let isPwStreamProxy = false;
      try {
        targetUrl = new URL(rawUrl, proxyOrigin);
      } catch {
        res.status(400).json({success: false, message: 'Invalid url parameter'});
        return;
      }

      if (
        (targetUrl.origin === proxyOrigin || targetUrl.origin === PW_ORIGIN) &&
        (targetUrl.pathname === '/api/stream-proxy' || targetUrl.pathname.startsWith('/api/stream-side/'))
      ) {
        isPwStreamProxy = true;
      }

      let resolvedInternalMediaUrl: URL | null = null;
      if (!isPwStreamProxy && targetUrl.origin === proxyOrigin && targetUrl.pathname === GB_MEDIA_PATH) {
        const innerP = targetUrl.searchParams.get('p') || '';
        const innerA = targetUrl.searchParams.get('a') || '';
        const innerPsig = targetUrl.searchParams.get('psig') || '';
        const innerF = targetUrl.searchParams.get('f') || '';
        let safeInner: URL | null = null;
        if (innerP && innerPsig && innerF) {
          if (!verifyPrefixHmac(innerP, innerA, innerPsig)) {
            res.status(403).json({success: false, message: 'Invalid media prefix signature'});
            return;
          }
          const prefixUrl = isAllowedExternalMediaUrl(Buffer.from(innerP, 'base64url').toString('utf8'));
          if (
            !prefixUrl ||
            innerF.startsWith('/') ||
            innerF.includes('..') ||
            innerF.includes('@') ||
            /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(innerF)
          ) {
            res.status(403).json({success: false, message: 'Disallowed relative media path'});
            return;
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
            const decodedAuth = new URLSearchParams(Buffer.from(innerA, 'base64url').toString('utf8'));
            decodedAuth.forEach((val, k) => {
              if (val && !safeInner!.searchParams.has(k)) safeInner!.searchParams.set(k, val);
            });
          }
        } else {
          const innerU = targetUrl.searchParams.get('u') || '';
          const innerSig = targetUrl.searchParams.get('sig') || '';
          if (!verifyMediaHmac(innerU, innerSig)) {
            res.status(403).json({success: false, message: 'Invalid media signature'});
            return;
          }
          const rawInner = Buffer.from(innerU, 'base64url').toString('utf8');
          safeInner = isAllowedExternalMediaUrl(rawInner);
        }
        if (!safeInner || !(await resolveAndValidatePublicHost(safeInner.hostname))) {
          res.status(403).json({success: false, message: 'Disallowed target URL'});
          return;
        }
        targetUrl.searchParams.forEach((val, k) => {
          if (k !== 'u' && k !== 'sig' && k !== 'p' && k !== 'a' && k !== 'psig' && k !== 'f' && val && !safeInner!.searchParams.has(k)) {
            safeInner!.searchParams.set(k, val);
          }
        });
        resolvedInternalMediaUrl = safeInner;
      }

      let upstreamRes: globalThis.Response;
      if (isPwStreamProxy) {
        const extraHeaders: Record<string, string> = {};
        const range = req.get('range');
        if (range) extraHeaders['range'] = range;
        upstreamRes = await fetchPwWithAutoGuest(
          req,
          `${targetUrl.pathname}${targetUrl.search}`,
          cookies,
          extraSetCookies,
          {method: 'GET', headers: extraHeaders, timeoutMs: 25_000},
        );
      } else {
        const safe = resolvedInternalMediaUrl ?? isAllowedExternalMediaUrl(targetUrl.toString());
        if (!safe || (!resolvedInternalMediaUrl && !(await resolveAndValidatePublicHost(safe.hostname)))) {
          res.status(403).json({success: false, message: 'Disallowed target URL'});
          return;
        }
        const headers: Record<string, string> = {'user-agent': DEFAULT_UA, accept: '*/*'};
        const range = req.get('range');
        if (range) headers['range'] = range;
        upstreamRes = await fetch(safe.toString(), {
          method: 'GET',
          headers,
          redirect: 'follow',
          signal: AbortSignal.timeout(25_000),
        });
      }

      if (extraSetCookies.length > 0) {
        res.setHeader('set-cookie', dedupeSetCookies(extraSetCookies));
      }
      for (const h of ['content-type', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
        const val = upstreamRes.headers.get(h);
        if (val) res.setHeader(h, val);
      }

      const buf = Buffer.from(await upstreamRes.arrayBuffer());
      const manifestKind = sniffManifestKind(buf.subarray(0, 4096).toString('utf8'));
      const manifestUrlForRewrite = resolvedInternalMediaUrl ? resolvedInternalMediaUrl.toString() : targetUrl.toString();
      if (manifestKind === 'dash') {
        res.setHeader('Content-Type', 'application/dash+xml; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        res.status(upstreamRes.status).send(rewriteDashManifest(buf.toString('utf8'), manifestUrlForRewrite, proxyOrigin));
        return;
      }
      if (manifestKind === 'hls') {
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        res.status(upstreamRes.status).send(
          rewriteHlsPlaylist(
            buf.toString('utf8'),
            manifestUrlForRewrite,
            proxyOrigin,
            (resolvedInternalMediaUrl ?? targetUrl).searchParams,
          ),
        );
        return;
      }

      res.status(upstreamRes.status).send(buf);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Play proxy error';
      res.status(502).json({success: false, message});
    }
  });

  // Main hybrid reverse proxy:
  // - UI pages, Next.js static chunks/CSS/RSC, and NT data/tests APIs -> https://gbstudynexttopper.vercel.app
  // - PW media/DRM/test-engine APIs (and automatic fallback for PW batch APIs) -> https://pw.delta-verse.xyz
  app.all('*', async (req, res) => {
    try {
      const method = req.method.toUpperCase();
      const hasBody = !['GET', 'HEAD'].includes(method) && Buffer.isBuffer(req.body) && req.body.length > 0;
      const bodyPayload = hasBody
        ? (req.body.buffer.slice(req.body.byteOffset, req.body.byteOffset + req.body.byteLength) as ArrayBuffer)
        : undefined;
      const isHttps = isHttpsRequest(req);
      const proxyOrigin = getProxyOrigin(req);

      const cookies = parseCookieMap(req.headers.cookie || '');
      const extraSetCookies: string[] = [];

      // Serve immutable /_next/static/* chunks from memory cache even if UI_ORIGIN hits source limits
      if (method === 'GET' && req.path.startsWith('/_next/static/')) {
        const staticCacheKey = `${proxyOrigin}|${req.originalUrl}`;
        const cachedStatic = staticAssetCache.get(staticCacheKey);
        if (cachedStatic) {
          res.setHeader('Content-Type', cachedStatic.contentType);
          res.setHeader('Cache-Control', 'public, max-age=3600');
          res.status(200).send(cachedStatic.buffer);
          return;
        }
      }

      if (method === 'POST' && PW_AUTH_MUTATING_PATHS.has(req.path)) {
        const reqOrigin = req.get('origin');
        if (reqOrigin && !isSameOriginRequest(reqOrigin, proxyOrigin)) {
          res.status(403).json({success: false, message: 'Forbidden origin'});
          return;
        }
      }

      const usePwDirect = shouldRouteApiToPwDirect(req.path);
      const primaryOrigin = usePwDirect ? PW_ORIGIN : UI_ORIGIN;

      const targetUrl = new URL(req.originalUrl, primaryOrigin);
      if (targetUrl.origin !== primaryOrigin) {
        res.status(400).send('Invalid target path');
        return;
      }
      targetUrl.searchParams.delete('gbv');

      // Merge flagship page-1 batches from UI_ORIGIN (with stale cache fallback) + full live 22000+ catalog from PW_ORIGIN
      if (req.path === '/api/AllBatches' && method === 'GET' && (!req.query.page || String(req.query.page) === '1')) {
        const [pwResult, uiResult] = await Promise.allSettled([
          fetchPwWithAutoGuest(req, `${targetUrl.pathname}${targetUrl.search}`, cookies, extraSetCookies, {
            method: 'GET',
            timeoutMs: 25_000,
          }),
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

          if (extraSetCookies.length > 0) {
            res.setHeader('set-cookie', dedupeSetCookies(extraSetCookies));
          }
          res.setHeader('Cache-Control', 'no-store, max-age=0');
          res.status(200).json({
            success: true,
            batches: merged,
            data: merged,
            currentPage: 1,
            totalPages,
            totalItems: totalCount,
            total: totalCount,
          });
          return;
        }
      }

      let fellBackToPw = false;
      let fellBackToUi = false;
      let upstreamRes: globalThis.Response | null = null;
      let preReadHtmlText: string | null = null;
      let uiFailed = false;

      if (usePwDirect) {
        const pwTargetPath = mapUiApiRequestToPwPath(req.path, targetUrl.search);
        upstreamRes = await fetchPwWithAutoGuest(
          req,
          pwTargetPath,
          cookies,
          extraSetCookies,
          {method, body: bodyPayload, timeoutMs: 25_000},
        );

        if (!upstreamRes.ok && shouldFallbackPwToUi(req.path) && !isUiCoolingDown()) {
          try {
            const mappedUiPath = mapPwApiRequestToUiPath(req.path, targetUrl.search);
            const uiTarget = new URL(mappedUiPath, UI_ORIGIN);
            uiTarget.searchParams.delete('gbv');
            const hdrs = buildUpstreamHeaders(req, UI_ORIGIN, UI_HOST);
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
            if (!req.path.startsWith('/_next/')) {
              const existingUiToken = cookies.get('studymeta_access');
              if (existingUiToken && decodeJwtExpiryMs(existingUiToken, 60 * 12) > Date.now() + 60_000) {
                uiCookies.set('studymeta_access', existingUiToken);
              } else {
                const uiToken = await ensureUiAccessCookie(getUpstreamUserAgent(req));
                if (uiToken) uiCookies.set('studymeta_access', uiToken);
              }
            }
            const hdrs = buildUpstreamHeaders(req, UI_ORIGIN, UI_HOST, serializeCookieMap(uiCookies));
            if (req.path.endsWith('.js') || req.path.endsWith('.mjs') || !req.path.includes('.')) {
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

            // Refresh studymeta_access on 307 redirect once
            if (upstreamRes.status === 307 && !req.path.startsWith('/_next/')) {
              const hadUiToken = uiCookies.has('studymeta_access');
              const refreshedToken = await ensureUiAccessCookie(getUpstreamUserAgent(req), true);
              if (refreshedToken || hadUiToken) {
                if (refreshedToken) uiCookies.set('studymeta_access', refreshedToken);
                else uiCookies.delete('studymeta_access');
                const retryHdrs = buildUpstreamHeaders(req, UI_ORIGIN, UI_HOST, serializeCookieMap(uiCookies));
                if (req.path.endsWith('.js') || req.path.endsWith('.mjs') || !req.path.includes('.')) {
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
              if (req.path.startsWith('/api/') && (upstreamRes.status === 401 || upstreamRes.status === 404 || uCt.includes('text/html'))) {
                if (uCt.includes('text/html') && upstreamRes.status !== 404) markUiLimited();
                uiFailed = true;
              } else if (
                method === 'GET' &&
                !req.path.startsWith('/api/') &&
                !req.path.startsWith('/_next/') &&
                uCt.includes('text/html') &&
                req.query._rsc === undefined &&
                req.headers.rsc !== '1'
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
          // 1) DPP Quiz list failover (PW /api/tests/dpp-list -> /api/TopicInfo?ContentType=exercises)
          if (req.path === '/api/dpp-list') {
            const pwDppPath = mapUiApiRequestToPwPath('/api/dpp-list', targetUrl.search);
            const pwDppRes = await fetchPwWithAutoGuest(req, pwDppPath, cookies, extraSetCookies, {
              method: 'GET',
              timeoutMs: 15_000,
            });
            if (pwDppRes.ok) {
              upstreamRes = pwDppRes;
              fellBackToPw = true;
              uiFailed = false;
            } else {
              const batchId = String(req.query.batchId || req.query.BatchId || '');
              const subjectId = String(req.query.subjectId || req.query.batchSubjectId || req.query.SubjectId || '');
              const topicId = String(req.query.topicId || req.query.chapterId || req.query.TopicId || '');
              const tiPath = `/api/TopicInfo?BatchId=${encodeURIComponent(batchId)}&SubjectId=${encodeURIComponent(subjectId)}&TopicId=${encodeURIComponent(topicId)}&ContentType=exercises&page=1`;
              const tiRes = await fetchPwWithAutoGuest(req, tiPath, cookies, extraSetCookies, {
                method: 'GET',
                timeoutMs: 15_000,
              });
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
              res.setHeader('Cache-Control', 'no-store, max-age=0');
              res.status(200).json({success: true, data: converted});
              return;
            }
          }

          // 2) DPP Quiz questions failover (stale cache -> PW /api/tests/start-dpp -> /api/tests/start -> /api/tests/instructions)
          if (req.path === '/api/dpp-tests') {
            const cachedQuiz = cachedDppTests.get(targetUrl.search);
            if (cachedQuiz) {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store, max-age=0');
              res.status(200).send(cachedQuiz);
              return;
            }
            const dppCandidates = [
              mapUiApiRequestToPwPath('/api/dpp-tests', targetUrl.search),
              `/api/tests/start${targetUrl.search}${targetUrl.search.includes('testSource=') ? '' : (targetUrl.search ? '&' : '?') + 'testSource=BATCH_QUIZ'}`,
              `/api/tests/instructions${targetUrl.search}`,
            ];
            for (const candPath of dppCandidates) {
              try {
                const candRes = await fetchPwWithAutoGuest(req, candPath, cookies, extraSetCookies, {
                  method: 'GET',
                  timeoutMs: 12_000,
                });
                if (candRes.ok) {
                  const txt = await candRes.text();
                  const parsed = JSON.parse(txt) as {success?: boolean; data?: unknown};
                  if (parsed?.success && parsed.data) {
                    const outTxt = rewriteNtJsonResponse(req.path, txt, proxyOrigin);
                    cacheDppTestJson(targetUrl.search, outTxt);
                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.setHeader('Cache-Control', 'no-store, max-age=0');
                    res.status(200).send(outTxt);
                    return;
                  }
                }
              } catch {
                // Try next DPP endpoint
              }
            }
          }

          // 3) Generic mapped PW failover for batches, tests, slides, profile, progress, weekly-schedule
          if (shouldFallbackApiToPw(req.path)) {
            const pwMappedPath = mapUiApiRequestToPwPath(req.path, targetUrl.search);
            const pwRes = await fetchPwWithAutoGuest(req, pwMappedPath, cookies, extraSetCookies, {
              method,
              body: bodyPayload,
              timeoutMs: 25_000,
            });
            if (pwRes.ok || !upstreamRes || uiFailed || upstreamRes.status === 404 || upstreamRes.status === 403) {
              upstreamRes = pwRes;
              fellBackToPw = true;
              if (pwRes.ok) uiFailed = false;
            }
          }
        }

        // 4) Clean local JSON fallbacks so non-critical endpoints never break the client UI
        if (uiFailed || !upstreamRes || !upstreamRes.ok) {
          if (req.path === '/api/auth/serverInfo') {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store, max-age=0');
            res.status(200).send(cachedServerInfoJson || buildServerInfoFallbackJson());
            return;
          }
          if (req.path === '/api/player-notes') {
            res.status(200).json({success: true, data: []});
            return;
          }
          if (req.path === '/api/CheckTgStatus') {
            res.status(200).json({success: true, connected: true, verified: true});
            return;
          }
          if (req.path === '/api/AboutMe') {
            res.status(200).json({success: true, user: {name: 'Student', isGuest: true}, enrolledBatches: []});
            return;
          }
          if (req.path === '/api/progress') {
            res.status(200).json({success: true, items: {}});
            return;
          }
          if (req.path === '/api/enrollBatch' || req.path === '/api/UnenrollBatch') {
            res.status(200).json({success: true});
            return;
          }
        }
      }

      const isRscRequest = req.query._rsc !== undefined || req.headers.rsc === '1';

      if (
        method === 'GET' &&
        !usePwDirect &&
        !fellBackToPw &&
        !isRscRequest &&
        isFallbackUiPath(req.path) &&
        (!upstreamRes || uiFailed || upstreamRes.status >= 300)
      ) {
        const searchIdx = req.originalUrl.indexOf('?');
        const searchStr = searchIdx >= 0 ? req.originalUrl.slice(searchIdx) : '';
        res.removeHeader('location');
        res.removeHeader('etag');
        res.removeHeader('last-modified');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        res.status(200).send(renderFallbackPageHtml(req.path, searchStr, cachedUiCssPaths));
        return;
      }

      if (!upstreamRes) {
        res.status(502).json({success: false, message: 'Upstream temporarily unavailable'});
        return;
      }

      if (isRscRequest && uiFailed) {
        res.status(404).json({success: false, message: 'RSC unavailable; fallback to full load'});
        return;
      }

      const effectiveOrigin = (usePwDirect && !fellBackToUi) || fellBackToPw ? PW_ORIGIN : UI_ORIGIN;
      const contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
      const isHtml = contentType.includes('text/html');
      const isRsc = contentType.includes('text/x-component') || isRscRequest;
      const isJs = contentType.includes('javascript') || req.path.endsWith('.js') || req.path.endsWith('.mjs');
      const isJson = contentType.includes('application/json');
      const isStaticAsset = method === 'GET' && req.path.startsWith('/_next/static/');

      let preReadJsonText: string | null = null;
      if (PW_AUTH_MUTATING_PATHS.has(req.path) && !upstreamRes.ok && !isJson && upstreamRes.status >= 500) {
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        res.status(502).json({
          success: false,
          code: 'UPSTREAM_AUTH_ERROR',
          message: 'Authentication server is temporarily unavailable. Please try again in a few seconds.',
        });
        return;
      }

      if (req.path === '/api/auth/verify-otp' && method === 'POST' && upstreamRes.ok) {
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
          extraSetCookies.push(buildAuthCookieHeader('gb_user_auth', signUserAuthMarker(2592000), 2592000, isHttps));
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

      forwardResponseHeaders(
        upstreamRes,
        res,
        isHttps,
        proxyOrigin,
        effectiveOrigin,
        extraSetCookies,
        true,
      );

      if (upstreamRes.status >= 300 && upstreamRes.status < 400) {
        res.status(upstreamRes.status).end();
        return;
      }

      if (isHtml || isRsc) {
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        res.removeHeader('etag');
        res.removeHeader('last-modified');
        const text = preReadHtmlText !== null ? preReadHtmlText : await upstreamRes.text();
        if (isHtml && !isRsc) extractAndCacheCssPaths(text);
        res.status(upstreamRes.status).send(rewriteNtHtmlOrRsc(text, proxyOrigin, isHtml && !isRsc, req.path));
        return;
      }

      if (isJs) {
        res.setHeader('Cache-Control', isStaticAsset ? 'public, max-age=3600' : 'no-store, max-age=0');
        res.removeHeader('etag');
        res.removeHeader('last-modified');
        const text = await upstreamRes.text();
        const rewrittenJs = rewriteNtJsChunk(text, proxyOrigin, req.path);
        if (isStaticAsset && upstreamRes.ok) {
          cacheStaticAsset(`${proxyOrigin}|${req.originalUrl}`, Buffer.from(rewrittenJs, 'utf8'), contentType || 'application/javascript; charset=utf-8');
        }
        res.status(upstreamRes.status).send(rewrittenJs);
        return;
      }

      if (isJson) {
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        const text = preReadJsonText !== null ? preReadJsonText : await upstreamRes.text();
        if (
          req.path === '/api/player-notes' &&
          method === 'GET' &&
          upstreamRes.status >= 500 &&
          text.includes('Cast to ObjectId failed')
        ) {
          res.status(200).json({success: true, data: []});
          return;
        }
        const rewrittenJson = rewriteNtJsonResponse(req.path, text, proxyOrigin);
        if (upstreamRes.ok) {
          if (req.path === '/api/auth/serverInfo') {
            cachedServerInfoJson = rewrittenJson;
          } else if (req.path === '/api/dpp-tests') {
            cacheDppTestJson(targetUrl.search, rewrittenJson);
          }
        }
        res.status(upstreamRes.status).send(rewrittenJson);
        return;
      }

      const rawStreamInnerUrl =
        req.path === '/api/stream-proxy' && typeof req.query.url === 'string' ? req.query.url.trim() : '';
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

      const buffer = Buffer.from(await upstreamRes.arrayBuffer());
      const manifestKind = sniffManifestKind(buffer.subarray(0, 4096).toString('utf8'));
      if (manifestKind === 'hls') {
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        res.status(upstreamRes.status).send(
          rewriteHlsPlaylist(buffer.toString('utf8'), manifestBaseUrl, proxyOrigin, manifestExtraParams),
        );
        return;
      }
      if (manifestKind === 'dash') {
        res.setHeader('Content-Type', 'application/dash+xml; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        res.status(upstreamRes.status).send(rewriteDashManifest(buffer.toString('utf8'), manifestBaseUrl, proxyOrigin));
        return;
      }
      if (isStaticAsset && upstreamRes.ok) {
        res.setHeader('Cache-Control', 'public, max-age=3600');
        cacheStaticAsset(`${proxyOrigin}|${req.originalUrl}`, buffer, contentType || 'application/octet-stream');
      }
      res.status(upstreamRes.status).send(buffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Proxy error';
      res.status(502).json({success: false, message});
    }
  });

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`${BRAND_NAME} 1:1 hybrid proxy listening on http://0.0.0.0:${port}`);
  });
}

startServer();
