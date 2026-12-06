export interface UserProfile {
  userId?: string;
  name?: string;
  PhotoUrl?: string | null;
  photoUrl?: string | null;
  isGuest?: boolean;
}

export interface BatchItem {
  _id: string;
  batchId?: string;
  batchName: string;
  batchPrice?: number;
  batchImage?: string;
  BatchType?: string;
  language?: string;
  byName?: string;
  startDate?: string;
  endDate?: string;
  template?: string;
  slug?: string;
}

export interface SubjectItem {
  _id: string;
  subject: string;
  subjectId?: string;
  slug: string;
  description?: string;
  tagCount?: number;
  lectureCount?: number;
  teacherIds?: Array<{
    _id?: string;
    firstName?: string;
    lastName?: string;
    qualification?: string;
    experience?: string;
    imageId?: {
      baseUrl?: string;
      key?: string;
    };
  }>;
  imageId?: {
    baseUrl?: string;
    key?: string;
  } | null;
}

export interface BatchDetail {
  _id: string;
  name?: string;
  batchName?: string;
  batchImage?: string;
  previewImage?: {
    baseUrl?: string;
    key?: string;
  };
  byName?: string;
  startDate?: string;
  endDate?: string;
  batchPdfUrl?: string;
  description?: string;
  shortDescription?: string;
  khazanaProgramId?: string;
  programId?: string;
  subjects: SubjectItem[];
  meta?: Array<{ key?: string; value?: string }>;
}

export interface TopicItem {
  _id: string;
  name: string;
  slug: string;
  notes: number;
  exercises: number;
  videos: number;
  lectureVideos: number;
  displayOrder?: number;
  type?: string;
}

export interface AttachmentItem {
  _id: string;
  name?: string;
  baseUrl?: string;
  key?: string;
  url?: string;
}

export interface HomeworkItem {
  _id: string;
  topic?: string;
  note?: string;
  attachmentIds?: AttachmentItem[];
}

export interface TopicContentItem {
  _id: string;
  topic: string;
  urlType?: string;
  tag?: string;
  status?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  isFree?: boolean;
  isDPPNotes?: boolean;
  isDPPVideos?: boolean;
  teachers?: Array<{
    _id?: string;
    firstName?: string;
    lastName?: string;
    name?: string;
  }>;
  videoDetails?: {
    _id?: string;
    id?: string;
    name?: string;
    image?: string;
    duration?: string;
    videoUrl?: string;
  };
  homeworkIds?: HomeworkItem[];
  url?: string;
  findKey?: string;
}

export interface DppQuizItem {
  type?: string;
  _id?: string;
  homeworkIds?: HomeworkItem[];
  dppQuizDetails?: {
    _id?: string;
    tag?: string;
    scheduleId?: string;
    contentId?: string;
    status?: string;
    test?: {
      _id: string;
      name: string;
      totalMarks?: number;
      totalQuestions?: number;
      maxDuration?: number;
      type?: string;
    };
  };
  test?: {
    _id: string;
    name: string;
    totalMarks?: number;
    totalQuestions?: number;
    maxDuration?: number;
  };
}

export interface BatchTestItem {
  _id: string;
  name: string;
  type?: string;
  currentType?: string;
  totalQuestions?: number;
  totalMarks?: number;
  maxDuration?: number;
  startTime?: string;
  endTime?: string;
  testActivityStatus?: string;
  testSource?: string;
  testStudentMappingId?: string;
  tag1?: string | null;
  tag2?: string | null;
  isFree?: boolean;
  attempts?: number;
}

export interface AnnouncementItem {
  _id: string;
  announcement: string;
  createdAt?: string;
  attachment?: {
    baseUrl?: string;
    key?: string;
    name?: string;
  };
}

export interface ScheduleItem {
  _id: string;
  topic?: string;
  subjectId?: { _id?: string; name?: string } | string;
  subjectName?: string;
  startTime?: string;
  endTime?: string;
  tag?: string;
  status?: string;
  urlType?: string;
  teachers?: Array<{ firstName?: string; lastName?: string; name?: string }>;
  videoDetails?: {
    name?: string;
    image?: string;
    duration?: string;
  };
}

export interface LeaderboardEntry {
  rank: number;
  _id: string;
  name: string;
  photoUrl?: string | null;
  isGuest?: boolean;
  xp: number;
  level: number;
}

export interface WatchHistoryEntry {
  id: string;
  title: string;
  batchId: string;
  batchName: string;
  subjectId: string;
  subjectName: string;
  topicSlug: string;
  launchUrl: string;
  thumbnail?: string;
  duration?: string;
  watchedAt: number;
}

export interface TheaterSession {
  kind: 'video' | 'test' | 'pdf';
  title: string;
  subtitle?: string;
  url: string;
  downloadUrl?: string;
}
