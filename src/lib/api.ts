import type {
  AnnouncementItem,
  BatchDetail,
  BatchItem,
  BatchTestItem,
  DppQuizItem,
  LeaderboardEntry,
  ScheduleItem,
  TopicContentItem,
  TopicItem,
  UserProfile,
} from './types';

export function getBatchKey(batch: Pick<BatchItem, '_id' | 'batchId'>): string {
  return batch.batchId || batch._id;
}

export function cleanLectureTitle(raw?: string): string {
  if (!raw) return 'Untitled Session';
  return raw.split('||')[0].trim() || raw.trim();
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  let attempt = 0;
  while (true) {
    const res = await fetch(url, {
      credentials: 'include',
      cache: 'no-store',
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.headers || {}),
      },
    });
    if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt === 0) {
      attempt += 1;
      await new Promise((r) => setTimeout(r, 300));
      continue;
    }
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(errText || `Request failed (${res.status})`);
    }
    return res.json() as Promise<T>;
  }
}

export interface AboutMeResponse {
  success?: boolean;
  user?: UserProfile;
  enrolledBatches?: BatchItem[];
}

export async function getAboutMe(): Promise<AboutMeResponse> {
  return fetchJson<AboutMeResponse>('/api/AboutMe');
}

export interface BatchesResponse {
  success?: boolean;
  currentPage?: number;
  totalPages?: number;
  totalItems?: number;
  data: BatchItem[];
}

export async function getAllBatches(page = 1): Promise<BatchesResponse> {
  return fetchJson<BatchesResponse>(`/api/AllBatches?page=${page}`);
}

export async function searchBatches(query: string, page = 1): Promise<BatchesResponse> {
  const params = new URLSearchParams({name: query, page: String(page)});
  return fetchJson<BatchesResponse>(`/api/searchBatch?${params.toString()}`);
}

export async function enrollBatch(batchId: string, name: string): Promise<unknown> {
  return fetchJson('/api/enrollBatch', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({batchId, name}),
  });
}

export async function unenrollBatch(batchId: string, name: string): Promise<unknown> {
  return fetchJson('/api/UnenrollBatch', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({batchId, name}),
  });
}

export async function getBatchDetails(batchId: string): Promise<{success?: boolean; data: BatchDetail}> {
  const params = new URLSearchParams({BatchId: batchId, Type: 'details'});
  return fetchJson(`/api/BatchInfo?${params.toString()}`);
}

export async function getBatchAnnouncements(
  batchId: string,
  page = 1,
): Promise<{success?: boolean; data?: AnnouncementItem[]}> {
  const params = new URLSearchParams({BatchId: batchId, Type: 'announcement', page: String(page)});
  return fetchJson(`/api/BatchInfo?${params.toString()}`);
}

export async function getSubjectTopics(
  batchId: string,
  subjectId: string,
  page = 1,
): Promise<{success?: boolean; data?: TopicItem[]}> {
  const params = new URLSearchParams({
    BatchId: batchId,
    SubjectId: subjectId,
    page: String(page),
  });
  return fetchJson(`/api/SubjectInfo?${params.toString()}`);
}

export async function getTopicContents(
  batchId: string,
  subjectId: string,
  topicSlug: string,
  contentType: 'videos' | 'notes' | 'DppNotes' | 'DppVideos',
  page = 1,
): Promise<{success?: boolean; data?: TopicContentItem[]}> {
  const params = new URLSearchParams({
    BatchId: batchId,
    SubjectId: subjectId,
    TopicId: topicSlug,
    ContentType: contentType,
    page: String(page),
  });
  return fetchJson(`/api/TopicInfo?${params.toString()}`);
}

export async function getDppQuizzes(
  batchId: string,
  subjectId: string,
  topicSlug: string,
  page = 1,
  limit = 30,
): Promise<{
  success?: boolean;
  data?: DppQuizItem[];
  ids?: {batchSubjectId?: string; chapterId?: string};
}> {
  const params = new URLSearchParams({
    batchId,
    subjectId,
    topicId: topicSlug,
    dppType: 'ALL',
    page: String(page),
    limit: String(limit),
  });
  return fetchJson(`/api/tests/dpp-list?${params.toString()}`);
}

export async function resolvePdfUrl(args: {
  batchId: string;
  subjectId: string;
  pdfId: string;
  attachmentId?: string;
  tagId?: string;
  directBaseUrl?: string;
  directKey?: string;
  directUrl?: string;
}): Promise<string> {
  if (args.directBaseUrl && args.directKey) {
    return `${args.directBaseUrl}${args.directKey}`;
  }
  if (args.directUrl) {
    return args.directUrl;
  }

  const params = new URLSearchParams({
    BatchId: args.batchId,
    SubjectId: args.subjectId,
    PdfId: args.pdfId,
  });
  if (args.attachmentId) params.set('AttachmentId', args.attachmentId);
  if (args.tagId) params.set('TagId', args.tagId);

  const res = await fetchJson<{data?: {baseUrl?: string; key?: string; url?: string}}>(
    `/api/GetPdf?${params.toString()}`,
  );
  if (res.data?.baseUrl && res.data?.key) {
    return `${res.data.baseUrl}${res.data.key}`;
  }
  if (res.data?.url) {
    return res.data.url;
  }
  throw new Error('PDF link unavailable for this attachment');
}

export function buildPdfViewerUrl(rawUrl: string, download = false, fileName?: string): string {
  const params = new URLSearchParams({url: rawUrl});
  if (download) {
    params.set('download', '1');
    if (fileName) params.set('name', fileName);
  }
  return `/api/pdf-viewer?${params.toString()}`;
}

export async function getBatchTests(
  batchId: string,
  page = 1,
  categoryId?: string,
  attemptStatus?: string,
): Promise<{success?: boolean; data?: BatchTestItem[]; tests?: BatchTestItem[]}> {
  const params = new URLSearchParams({batchId, page: String(page)});
  if (categoryId && categoryId !== 'ALL') params.set('testCategoryId', categoryId);
  if (attemptStatus && attemptStatus !== 'ALL') params.set('attemptStatus', attemptStatus);
  return fetchJson(`/api/tests/list?${params.toString()}`);
}

export async function getBatchTestFilters(batchId: string): Promise<Record<string, unknown>> {
  const params = new URLSearchParams({batchId});
  return fetchJson(`/api/tests/filters?${params.toString()}`);
}

export async function getTodaysSchedule(batchId: string): Promise<{success?: boolean; data?: ScheduleItem[]}> {
  return fetchJson('/api/todays-schedule', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({batchId}),
  });
}

export async function getWeeklySchedule(
  batchId: string,
  startDate: string,
  endDate: string,
  page = 1,
): Promise<{success?: boolean; data?: ScheduleItem[]}> {
  const params = new URLSearchParams({
    BatchId: batchId,
    StartDate: startDate,
    EndDate: endDate,
    page: String(page),
  });
  return fetchJson(`/api/weekly-schedule?${params.toString()}`);
}

export async function getLeaderboard(): Promise<{
  success?: boolean;
  cycleDays?: number;
  daysLeft?: number;
  totalParticipants?: number;
  leaders?: LeaderboardEntry[];
}> {
  return fetchJson('/api/xp-leaderboard');
}

export async function getProgressMap(): Promise<Record<string, boolean>> {
  try {
    const res = await fetchJson<{items?: Record<string, boolean>}>('/api/progress');
    return res.items || {};
  } catch {
    return {};
  }
}

export async function toggleProgressItem(itemId: string, completed: boolean): Promise<void> {
  await fetchJson('/api/progress', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({itemId, completed}),
  });
}

export function buildLectureLaunchUrl(args: {
  batchId: string;
  subjectId: string;
  childId: string;
  subjectSlug: string;
  chapterId?: string;
  title: string;
  urlType?: string;
  tag?: string;
}): string {
  const params = new URLSearchParams({
    batchId: args.batchId,
    SubjectId: args.subjectId,
    ChildId: args.childId,
    subjectSlug: args.subjectSlug,
    Type: args.urlType || 'penpencilvdo',
    title: cleanLectureTitle(args.title).slice(0, 300),
  });
  if (args.chapterId) params.set('chapterId', args.chapterId);
  const useLiveRoute =
    args.tag === 'LIVE' ||
    args.urlType === 'vimeo' ||
    args.urlType === 'awsVideo' ||
    args.urlType === 'youtube';
  return `${useLiveRoute ? '/live' : '/watch'}?${params.toString()}`;
}

export function buildTestLaunchUrl(args: {
  batchId: string;
  testId: string;
  testName: string;
  testSource?: string;
  durMin?: number;
  batchName?: string;
  catName?: string;
}): string {
  const params = new URLSearchParams({
    testId: args.testId,
    testName: args.testName,
    testSource: args.testSource || 'BATCH_TEST_SERIES',
  });
  if (args.durMin) params.set('durMin', String(args.durMin));
  if (args.batchName) params.set('batchName', args.batchName);
  if (args.catName) params.set('catName', args.catName);
  return `/test/${encodeURIComponent(args.batchId)}?${params.toString()}`;
}

export function buildDppQuizLaunchUrl(args: {
  batchId: string;
  testId: string;
  testName: string;
  scheduleId?: string;
  contentId?: string;
  durMin?: number;
  batchName?: string;
}): string {
  const params = new URLSearchParams({
    testId: args.testId,
    testName: args.testName,
    source: 'dpp',
    testSource: 'BATCH_QUIZ',
    batchId: args.batchId,
    exerciseId: args.scheduleId || args.contentId || '',
    batchScheduleId: args.scheduleId || '',
    contentId: args.contentId || '',
  });
  if (args.durMin) params.set('durMin', String(args.durMin));
  if (args.batchName) params.set('batchName', args.batchName);
  return `/test/${encodeURIComponent(args.batchId)}?${params.toString()}`;
}

export async function getKhazanaData(programId: string): Promise<Record<string, unknown>> {
  const params = new URLSearchParams({programId});
  return fetchJson(`/api/khazana?${params.toString()}`);
}

export async function getKhazanaSubjectDetails(
  programId: string,
  subjectId: string,
  page = 1,
): Promise<Record<string, unknown>> {
  const params = new URLSearchParams({programId, subjectId, page: String(page), limit: '20'});
  return fetchJson(`/api/get-khazana-subject-details?${params.toString()}`);
}
