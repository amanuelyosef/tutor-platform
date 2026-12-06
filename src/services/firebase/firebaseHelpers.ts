import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { BRAND_CONFIG } from '@/config/brand';
import { DEFAULT_SYSTEM_CONFIG } from '@/config/policyDefaults';
import { assertFirebaseDb } from '@/lib/firebase';
import {
  computeBayesianRatingComponent,
  computeCompositeScore,
  computeTutorScoreFromInputs,
  sortAndRankTutorScores,
} from '@/lib/rankingEngine';
import type { PublicTutorProfile } from '@/services/interfaces/tutorService';
import type {
  AppNotification,
  AttendanceRecord,
  AuditLogEntry,
  Booking,
  ChatMessage,
  LearningMaterial,
  Lesson,
  ManualPaymentRecord,
  ParentFeedback,
  ParentProfile,
  ProgressReport,
  Qualification,
  SafetyReport,
  StudentProfile,
  SystemConfig,
  TutorAvailabilitySlot,
  TutorProfile,
  TutorScore,
  TutorSubjectMapping,
  User,
} from '@/types/domain';

export interface VerifiedCredentialSummary {
  id: string;
  degreeTitle: string;
  institution: string;
  graduationYear: number;
  verifiedAt?: string;
}

export interface StoredBookingDoc extends Booking {
  parentUserId: string;
  tutorUserId: string;
  studentUserId: string | null;
  parentName: string;
  parentSubCity: string;
}

export function generateFirestoreId(prefix: string): string {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomSuffix}`;
}

export function stripUndefined<T extends object>(input: T): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.getPrototypeOf(value) === Object.prototype
    ) {
      result[key] = stripUndefined(value as Record<string, unknown>);
    } else {
      result[key] = value;
    }
  }
  return result;
}

export function formatEthiopianPhone(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) {
    return `${BRAND_CONFIG.phoneCountryCode} `;
  }
  if (cleaned.startsWith('+251')) {
    return cleaned;
  }
  const digitsOnly = cleaned.replace(/\D/g, '');
  const withoutLeadingZero = digitsOnly.startsWith('0') ? digitsOnly.slice(1) : digitsOnly;
  const withoutCountry = withoutLeadingZero.startsWith('251')
    ? withoutLeadingZero.slice(3)
    : withoutLeadingZero;
  return `${BRAND_CONFIG.phoneCountryCode} ${withoutCountry}`;
}

export function validateHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error('Meeting link must start with https:// or http://');
  }
  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname) {
      throw new Error('Invalid meeting link hostname.');
    }
  } catch {
    throw new Error('Please enter a valid online meeting URL (e.g. https://meet.google.com/...).');
  }
  return trimmed;
}

export function formatWindowEat(startMs: number, endMs: number): string {
  const datePart = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(startMs));
  const timeFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Addis_Ababa',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${datePart}, ${timeFmt.format(new Date(startMs))}–${timeFmt.format(new Date(endMs))} EAT`;
}

// ---------------------------------------------------------------------------
// Clean Domain Mappers (strip internal Firestore metadata / rule fields)
// ---------------------------------------------------------------------------

export function toUser(id: string, data: DocumentData): User {
  return {
    id: (data.id as string) ?? id,
    email: String(data.email ?? ''),
    phone: String(data.phone ?? ''),
    role: data.role,
    status: data.status ?? 'ACTIVE',
    fullName: String(data.fullName ?? ''),
    avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
    createdAt: String(data.createdAt ?? new Date().toISOString()),
  };
}

export function toParentProfile(id: string, data: DocumentData): ParentProfile {
  return {
    id: (data.id as string) ?? id,
    userId: String(data.userId ?? ''),
    fullName: String(data.fullName ?? ''),
    city: String(data.city ?? BRAND_CONFIG.defaultCity),
    subCity: String(data.subCity ?? 'Bole'),
    preferredContact: data.preferredContact ?? 'PHONE',
  };
}

export function toStudentProfile(id: string, data: DocumentData): StudentProfile {
  return {
    id: (data.id as string) ?? id,
    parentId: String(data.parentId ?? ''),
    userId: data.userId ? String(data.userId) : null,
    fullName: String(data.fullName ?? ''),
    dateOfBirth: String(data.dateOfBirth ?? ''),
    educationLevel: data.educationLevel,
    curriculumId: String(data.curriculumId ?? ''),
    gradeId: String(data.gradeId ?? ''),
    schoolName: data.schoolName ? String(data.schoolName) : undefined,
    requiredSubjectIds: Array.isArray(data.requiredSubjectIds)
      ? data.requiredSubjectIds.map(String)
      : [],
    learningNeeds: String(data.learningNeeds ?? ''),
  };
}

export function toPublicTutorProfile(id: string, data: DocumentData): PublicTutorProfile {
  return {
    id: (data.id as string) ?? id,
    userId: String(data.userId ?? ''),
    fullName: String(data.fullName ?? ''),
    photoUrl: data.photoUrl ? String(data.photoUrl) : undefined,
    bio: String(data.bio ?? ''),
    yearsExperience: Number(data.yearsExperience ?? 0),
    deliveryMode: data.deliveryMode ?? 'PHYSICAL',
    serviceAreas: Array.isArray(data.serviceAreas) ? data.serviceAreas.map(String) : [],
    hourlyRateEtb: Number(data.hourlyRateEtb ?? 0),
    verificationStatus: data.verificationStatus ?? 'PENDING',
    rejectionReason: data.rejectionReason ? String(data.rejectionReason) : undefined,
    curriculumIds: Array.isArray(data.curriculumIds) ? data.curriculumIds.map(String) : [],
    subjectIds: Array.isArray(data.subjectIds) ? data.subjectIds.map(String) : [],
    isNewTutor: Boolean(data.isNewTutor),
  };
}

export function toTutorProfile(
  id: string,
  data: DocumentData,
  privateContact?: TutorProfile['privateContact'] | null,
): TutorProfile {
  return {
    ...toPublicTutorProfile(id, data),
    privateContact: privateContact
      ? {
          phone: String(privateContact.phone ?? ''),
          email: String(privateContact.email ?? ''),
          exactAddress: privateContact.exactAddress
            ? String(privateContact.exactAddress)
            : undefined,
        }
      : { phone: '', email: '' },
  };
}

export function toQualification(id: string, data: DocumentData): Qualification {
  return {
    id: (data.id as string) ?? id,
    tutorId: String(data.tutorId ?? ''),
    degreeTitle: String(data.degreeTitle ?? ''),
    institution: String(data.institution ?? ''),
    graduationYear: Number(data.graduationYear ?? new Date().getFullYear()),
    documentName: String(data.documentName ?? ''),
    documentUrl: String(data.documentUrl ?? ''),
    verifiedBy: data.verifiedBy ? String(data.verifiedBy) : undefined,
    verifiedAt: data.verifiedAt ? String(data.verifiedAt) : undefined,
  };
}

export function toTutorSubjectMapping(id: string, data: DocumentData): TutorSubjectMapping {
  return {
    id: (data.id as string) ?? id,
    tutorId: String(data.tutorId ?? ''),
    curriculumId: String(data.curriculumId ?? ''),
    subjectId: String(data.subjectId ?? ''),
    minGradeId: String(data.minGradeId ?? ''),
    maxGradeId: String(data.maxGradeId ?? ''),
  };
}

export function toTutorAvailabilitySlot(id: string, data: DocumentData): TutorAvailabilitySlot {
  return {
    id: (data.id as string) ?? id,
    tutorId: String(data.tutorId ?? ''),
    dayOfWeek: Number(data.dayOfWeek ?? 0) as TutorAvailabilitySlot['dayOfWeek'],
    startTime: String(data.startTime ?? '09:00'),
    endTime: String(data.endTime ?? '10:00'),
    timezone: 'Africa/Addis_Ababa',
  };
}

export function toBooking(id: string, data: DocumentData): Booking {
  return {
    id: (data.id as string) ?? id,
    parentId: String(data.parentId ?? ''),
    studentId: String(data.studentId ?? ''),
    tutorId: String(data.tutorId ?? ''),
    subjectId: String(data.subjectId ?? ''),
    curriculumId: String(data.curriculumId ?? ''),
    gradeId: String(data.gradeId ?? ''),
    deliveryMode: data.deliveryMode ?? 'PHYSICAL',
    locationDetails: data.locationDetails ? String(data.locationDetails) : undefined,
    agreedRateEtb: Number(data.agreedRateEtb ?? 0),
    isTrial: Boolean(data.isTrial),
    status: data.status ?? 'REQUESTED',
    completedLessonsCount: Number(data.completedLessonsCount ?? 0),
    preferredScheduleNote: data.preferredScheduleNote
      ? String(data.preferredScheduleNote)
      : undefined,
    rejectionReason: data.rejectionReason ? String(data.rejectionReason) : undefined,
    cancellationReason: data.cancellationReason ? String(data.cancellationReason) : undefined,
    cancelledByRole: data.cancelledByRole ?? undefined,
    createdAt: String(data.createdAt ?? new Date().toISOString()),
  };
}

export function toLesson(id: string, data: DocumentData): Lesson {
  return {
    id: (data.id as string) ?? id,
    bookingId: String(data.bookingId ?? ''),
    scheduledStart: String(data.scheduledStart ?? ''),
    scheduledEnd: String(data.scheduledEnd ?? ''),
    actualEnd: data.actualEnd ? String(data.actualEnd) : undefined,
    meetingUrl: data.meetingUrl ? String(data.meetingUrl) : undefined,
    status: data.status ?? 'SCHEDULED',
    parentConfirmedAt: data.parentConfirmedAt ? String(data.parentConfirmedAt) : undefined,
    lessonNotes: data.lessonNotes ? String(data.lessonNotes) : undefined,
  };
}

export function toAttendanceRecord(id: string, data: DocumentData): AttendanceRecord {
  return {
    id: (data.id as string) ?? id,
    lessonId: String(data.lessonId ?? id),
    studentPresent: Boolean(data.studentPresent),
    tutorPunctualityMins: Number(data.tutorPunctualityMins ?? 0),
    cancellationReason: data.cancellationReason ? String(data.cancellationReason) : undefined,
    cancelledByRole: data.cancelledByRole ?? undefined,
    isLateCancellation:
      typeof data.isLateCancellation === 'boolean' ? data.isLateCancellation : undefined,
    recordedBy: String(data.recordedBy ?? ''),
    recordedAt: String(data.recordedAt ?? ''),
  };
}

export function toProgressReport(id: string, data: DocumentData): ProgressReport {
  const bn = (data.behavioralNotes ?? {}) as Record<string, unknown>;
  return {
    id: (data.id as string) ?? id,
    bookingId: String(data.bookingId ?? ''),
    studentId: String(data.studentId ?? ''),
    tutorId: String(data.tutorId ?? ''),
    periodStart: String(data.periodStart ?? ''),
    periodEnd: String(data.periodEnd ?? ''),
    topicsCovered: String(data.topicsCovered ?? ''),
    masteryScore: Number(data.masteryScore ?? 3),
    assessmentPercent:
      typeof data.assessmentPercent === 'number' ? data.assessmentPercent : undefined,
    isBaseline: Boolean(data.isBaseline),
    areasOfImprovement: String(data.areasOfImprovement ?? ''),
    attentionAreas: String(data.attentionAreas ?? ''),
    recommendations: String(data.recommendations ?? ''),
    behavioralNotes: {
      participation: Number(bn.participation ?? 3),
      motivation: Number(bn.motivation ?? 3),
      confidence: Number(bn.confidence ?? 3),
      engagement: Number(bn.engagement ?? 3),
      comment: bn.comment ? String(bn.comment) : undefined,
    },
    createdAt: String(data.createdAt ?? ''),
  };
}

export function toParentFeedback(id: string, data: DocumentData): ParentFeedback {
  const r = (data.ratings ?? {}) as Record<string, unknown>;
  return {
    id: (data.id as string) ?? id,
    bookingId: String(data.bookingId ?? ''),
    parentId: String(data.parentId ?? ''),
    tutorId: String(data.tutorId ?? ''),
    ratings: {
      effectiveness: Number(r.effectiveness ?? 5),
      punctuality: Number(r.punctuality ?? 5),
      communication: Number(r.communication ?? 5),
      professionalism: Number(r.professionalism ?? 5),
      engagement: Number(r.engagement ?? 5),
      improvement: Number(r.improvement ?? 5),
    },
    comment: String(data.comment ?? ''),
    isFlagged: Boolean(data.isFlagged),
    isHiddenByAdmin: Boolean(data.isHiddenByAdmin),
    flagReason: data.flagReason ? String(data.flagReason) : undefined,
    flaggedByUserId: data.flaggedByUserId ? String(data.flaggedByUserId) : undefined,
    moderatedBy: data.moderatedBy ? String(data.moderatedBy) : undefined,
    moderatedAt: data.moderatedAt ? String(data.moderatedAt) : undefined,
    moderationNote: data.moderationNote ? String(data.moderationNote) : undefined,
    createdAt: String(data.createdAt ?? ''),
    updatedAt: String(data.updatedAt ?? ''),
  };
}

export function toTutorScore(id: string, data: DocumentData): TutorScore {
  const cs = (data.componentScores ?? {}) as Record<string, unknown>;
  return {
    tutorId: (data.tutorId as string) ?? id,
    overallScore: Number(data.overallScore ?? 0),
    componentScores: {
      bayesianRating: Number(cs.bayesianRating ?? 84),
      completionReliability: Number(cs.completionReliability ?? 90),
      punctualityRate: Number(cs.punctualityRate ?? 90),
      studentProgressDelta: Number(cs.studentProgressDelta ?? 80),
      profileConsistency: Number(cs.profileConsistency ?? 70),
    },
    completedLessonsCount: Number(data.completedLessonsCount ?? 0),
    verifiedReviewsCount: Number(data.verifiedReviewsCount ?? 0),
    rankPosition: Number(data.rankPosition ?? 1),
    calculatedAt: String(data.calculatedAt ?? ''),
  };
}

export function toAppNotification(id: string, data: DocumentData): AppNotification {
  return {
    id: (data.id as string) ?? id,
    userId: String(data.userId ?? ''),
    type: String(data.type ?? ''),
    title: String(data.title ?? ''),
    body: String(data.body ?? ''),
    referenceId: data.referenceId ? String(data.referenceId) : undefined,
    isRead: Boolean(data.isRead),
    channel: data.channel ?? 'IN_APP',
    createdAt: String(data.createdAt ?? ''),
  };
}

export function toChatMessage(id: string, data: DocumentData): ChatMessage {
  return {
    id: (data.id as string) ?? id,
    bookingId: String(data.bookingId ?? ''),
    senderUserId: String(data.senderUserId ?? ''),
    senderRole: data.senderRole,
    senderName: String(data.senderName ?? ''),
    body: String(data.body ?? ''),
    isParentSupervised: Boolean(data.isParentSupervised),
    createdAt: String(data.createdAt ?? ''),
  };
}

export function toLearningMaterial(id: string, data: DocumentData): LearningMaterial {
  return {
    id: (data.id as string) ?? id,
    bookingId: String(data.bookingId ?? ''),
    studentId: String(data.studentId ?? ''),
    tutorId: String(data.tutorId ?? ''),
    title: String(data.title ?? ''),
    type: data.type,
    description: String(data.description ?? ''),
    resourceLabel: String(data.resourceLabel ?? ''),
    dueDate: data.dueDate ? String(data.dueDate) : undefined,
    completedByStudent: Boolean(data.completedByStudent),
    createdAt: String(data.createdAt ?? ''),
  };
}

export function toManualPaymentRecord(id: string, data: DocumentData): ManualPaymentRecord {
  return {
    id: (data.id as string) ?? id,
    bookingId: String(data.bookingId ?? ''),
    parentId: String(data.parentId ?? ''),
    amountEtb: Number(data.amountEtb ?? 0),
    lessonsCovered: Number(data.lessonsCovered ?? 1),
    referenceNote: String(data.referenceNote ?? ''),
    method: 'OFFLINE_MANUAL',
    confirmedAt: String(data.confirmedAt ?? ''),
  };
}

export function toSafetyReport(id: string, data: DocumentData): SafetyReport {
  return {
    id: (data.id as string) ?? id,
    bookingId: String(data.bookingId ?? ''),
    lessonId: data.lessonId ? String(data.lessonId) : undefined,
    reportedByUserId: String(data.reportedByUserId ?? ''),
    reportedByRole: data.reportedByRole,
    category: data.category,
    severity: data.severity,
    description: String(data.description ?? ''),
    status: data.status ?? 'OPEN',
    adminResolutionNote: data.adminResolutionNote ? String(data.adminResolutionNote) : undefined,
    resolvedBy: data.resolvedBy ? String(data.resolvedBy) : undefined,
    resolvedAt: data.resolvedAt ? String(data.resolvedAt) : undefined,
    createdAt: String(data.createdAt ?? ''),
  };
}

export function toAuditLogEntry(id: string, data: DocumentData): AuditLogEntry {
  return {
    id: (data.id as string) ?? id,
    actorUserId: String(data.actorUserId ?? ''),
    actorRole: data.actorRole,
    actorName: String(data.actorName ?? ''),
    action: String(data.action ?? ''),
    targetType: data.targetType,
    targetId: String(data.targetId ?? ''),
    summary: String(data.summary ?? ''),
    createdAt: String(data.createdAt ?? ''),
  };
}

// ---------------------------------------------------------------------------
// Shared Firestore Lookups & Side-Effect Helpers
// ---------------------------------------------------------------------------

export async function getSystemConfigDoc(): Promise<SystemConfig> {
  const db = assertFirebaseDb();
  const snap = await getDoc(doc(db, 'system_configs', 'default'));
  if (!snap.exists()) {
    return {
      ...DEFAULT_SYSTEM_CONFIG,
      rankingWeights: { ...DEFAULT_SYSTEM_CONFIG.rankingWeights },
    };
  }
  const data = snap.data();
  const rw = (data.rankingWeights ?? {}) as Partial<SystemConfig['rankingWeights']>;
  return {
    minLessonsForReview: Number(data.minLessonsForReview ?? DEFAULT_SYSTEM_CONFIG.minLessonsForReview),
    allowIndependentStudentLogin: Boolean(
      data.allowIndependentStudentLogin ?? DEFAULT_SYSTEM_CONFIG.allowIndependentStudentLogin,
    ),
    allowTrialLessons: Boolean(data.allowTrialLessons ?? DEFAULT_SYSTEM_CONFIG.allowTrialLessons),
    dataRetentionDays:
      typeof data.dataRetentionDays === 'number'
        ? data.dataRetentionDays
        : DEFAULT_SYSTEM_CONFIG.dataRetentionDays,
    rankingWeights: {
      w1BayesianRating: Number(rw.w1BayesianRating ?? DEFAULT_SYSTEM_CONFIG.rankingWeights.w1BayesianRating),
      w2Completion: Number(rw.w2Completion ?? DEFAULT_SYSTEM_CONFIG.rankingWeights.w2Completion),
      w3Punctuality: Number(rw.w3Punctuality ?? DEFAULT_SYSTEM_CONFIG.rankingWeights.w3Punctuality),
      w4ProgressDelta: Number(rw.w4ProgressDelta ?? DEFAULT_SYSTEM_CONFIG.rankingWeights.w4ProgressDelta),
      w5Consistency: Number(rw.w5Consistency ?? DEFAULT_SYSTEM_CONFIG.rankingWeights.w5Consistency),
      priorMeanC: Number(rw.priorMeanC ?? DEFAULT_SYSTEM_CONFIG.rankingWeights.priorMeanC),
      minReviewsM: Number(rw.minReviewsM ?? DEFAULT_SYSTEM_CONFIG.rankingWeights.minReviewsM),
    },
  };
}

export async function findParentByUserId(userId: string): Promise<ParentProfile | null> {
  const db = assertFirebaseDb();
  const directSnap = await getDoc(doc(db, 'parents', userId));
  if (directSnap.exists()) {
    return toParentProfile(directSnap.id, directSnap.data());
  }
  const qSnap = await getDocs(query(collection(db, 'parents'), where('userId', '==', userId)));
  if (qSnap.empty) return null;
  const first = qSnap.docs[0];
  return toParentProfile(first.id, first.data());
}

export async function findTutorRecordByUserId(userId: string): Promise<{
  id: string;
  tutor: PublicTutorProfile;
  verifiedCredentials: VerifiedCredentialSummary[];
} | null> {
  const db = assertFirebaseDb();
  const directSnap = await getDoc(doc(db, 'tutors', userId));
  if (directSnap.exists()) {
    const data = directSnap.data();
    return {
      id: directSnap.id,
      tutor: toPublicTutorProfile(directSnap.id, data),
      verifiedCredentials: Array.isArray(data.verifiedCredentials)
        ? (data.verifiedCredentials as VerifiedCredentialSummary[])
        : [],
    };
  }
  const qSnap = await getDocs(query(collection(db, 'tutors'), where('userId', '==', userId)));
  if (qSnap.empty) return null;
  const first = qSnap.docs[0];
  const data = first.data();
  return {
    id: first.id,
    tutor: toPublicTutorProfile(first.id, data),
    verifiedCredentials: Array.isArray(data.verifiedCredentials)
      ? (data.verifiedCredentials as VerifiedCredentialSummary[])
      : [],
  };
}

export async function getTutorPrivateContact(
  tutorId: string,
): Promise<TutorProfile['privateContact'] | null> {
  const db = assertFirebaseDb();
  try {
    const contactSnap = await getDoc(doc(db, 'tutors', tutorId, 'private', 'contact'));
    if (!contactSnap.exists()) return null;
    const d = contactSnap.data();
    return {
      phone: String(d.phone ?? ''),
      email: String(d.email ?? ''),
      exactAddress: d.exactAddress ? String(d.exactAddress) : undefined,
    };
  } catch {
    return null;
  }
}

export async function findStudentByUserId(userId: string): Promise<{
  student: StudentProfile;
  parentUserId: string;
} | null> {
  const db = assertFirebaseDb();
  const qSnap = await getDocs(query(collection(db, 'students'), where('userId', '==', userId)));
  if (qSnap.empty) return null;
  const first = qSnap.docs[0];
  const data = first.data();
  return {
    student: toStudentProfile(first.id, data),
    parentUserId: String(data.parentUserId ?? ''),
  };
}

export async function getAdminRecipientUserIds(): Promise<string[]> {
  const db = assertFirebaseDb();
  try {
    const snap = await getDoc(doc(db, 'metadata', 'admin_recipients'));
    if (snap.exists() && Array.isArray(snap.data().adminUserIds)) {
      return snap.data().adminUserIds.map(String);
    }
  } catch {
    // Ignore if metadata doc is absent
  }
  return [];
}

export async function pushNotificationDoc(params: {
  userId: string;
  type: string;
  title: string;
  body: string;
  referenceId?: string;
  createdAt?: string;
}): Promise<AppNotification> {
  const db = assertFirebaseDb();
  const id = generateFirestoreId('notif');
  const notif: AppNotification = {
    id,
    userId: params.userId,
    type: params.type,
    title: params.title,
    body: params.body,
    referenceId: params.referenceId,
    isRead: false,
    channel: 'IN_APP',
    createdAt: params.createdAt ?? new Date().toISOString(),
  };
  await setDoc(doc(db, 'notifications', id), stripUndefined({ ...notif }));
  return notif;
}

export async function appendAuditLogDoc(
  entry: Omit<AuditLogEntry, 'id' | 'createdAt'>,
  createdAt?: string,
): Promise<AuditLogEntry> {
  const db = assertFirebaseDb();
  const id = generateFirestoreId('aud');
  const fullEntry: AuditLogEntry = {
    ...entry,
    id,
    createdAt: createdAt ?? new Date().toISOString(),
  };
  await setDoc(doc(db, 'audit_logs', id), stripUndefined({ ...fullEntry }));
  return fullEntry;
}

// ---------------------------------------------------------------------------
// Firestore Ranking Synchronization (Stage 6A)
// ---------------------------------------------------------------------------

/**
 * Full platform recalculation executed when an Admin modifies weights,
 * verifies/rejects a tutor, moderates feedback, or overrides bookings.
 */
export async function recalculateAllTutorScoresInFirestore(): Promise<TutorScore[]> {
  const db = assertFirebaseDb();
  const nowIso = new Date().toISOString();

  const [
    sysConfig,
    tutorsSnap,
    bookingsSnap,
    lessonsSnap,
    attendanceSnap,
    reportsSnap,
    feedbackSnap,
    qualsSnap,
    availSnap,
    existingScoresSnap,
  ] = await Promise.all([
    getSystemConfigDoc(),
    getDocs(collection(db, 'tutors')),
    getDocs(collection(db, 'bookings')),
    getDocs(collection(db, 'lessons')),
    getDocs(collection(db, 'attendance')),
    getDocs(collection(db, 'progress_reports')),
    getDocs(collection(db, 'feedback')),
    getDocs(collection(db, 'qualifications')),
    getDocs(collection(db, 'tutor_availability')),
    getDocs(collection(db, 'tutor_scores')),
  ]);

  const allTutors = tutorsSnap.docs.map((d) => toPublicTutorProfile(d.id, d.data()));
  const verifiedTutors = allTutors.filter((t) => t.verificationStatus === 'VERIFIED');
  const verifiedIds = new Set(verifiedTutors.map((t) => t.id));
  const tutorNameById = new Map(verifiedTutors.map((t) => [t.id, t.fullName]));

  const bookings = bookingsSnap.docs.map((d) => toBooking(d.id, d.data()));
  const lessons = lessonsSnap.docs.map((d) => toLesson(d.id, d.data()));
  const attendance = attendanceSnap.docs.map((d) => toAttendanceRecord(d.id, d.data()));
  const progressReports = reportsSnap.docs.map((d) => toProgressReport(d.id, d.data()));
  const feedback = feedbackSnap.docs.map((d) => toParentFeedback(d.id, d.data()));
  const qualifications = qualsSnap.docs.map((d) => toQualification(d.id, d.data()));
  const availability = availSnap.docs.map((d) => toTutorAvailabilitySlot(d.id, d.data()));

  const computed = verifiedTutors.map((tutor) =>
    computeTutorScoreFromInputs({
      tutor,
      bookings,
      lessons,
      attendance,
      progressReports,
      feedback,
      qualifications,
      availability,
      weights: sysConfig.rankingWeights,
      nowIso,
    }),
  );

  const ranked = sortAndRankTutorScores(computed, tutorNameById);
  const batch = writeBatch(db);

  for (const score of ranked) {
    batch.set(doc(db, 'tutor_scores', score.tutorId), score);
  }
  for (const existingDoc of existingScoresSnap.docs) {
    if (!verifiedIds.has(existingDoc.id)) {
      batch.delete(doc(db, 'tutor_scores', existingDoc.id));
    }
  }

  await batch.commit();
  return ranked;
}

/**
 * Tutor-scoped score recalculation: reads only documents belonging to `tutorUserId`
 * so Firestore Security Rules never require reading other families' data.
 */
export async function recomputeSingleTutorScoreByTutorUser(
  tutorId: string,
  tutorUserId: string,
): Promise<TutorScore | null> {
  const db = assertFirebaseDb();
  const tutorSnap = await getDoc(doc(db, 'tutors', tutorId));
  if (!tutorSnap.exists()) return null;

  const tutor = toPublicTutorProfile(tutorSnap.id, tutorSnap.data());
  if (tutor.verificationStatus !== 'VERIFIED') {
    const scoreSnap = await getDoc(doc(db, 'tutor_scores', tutorId));
    if (scoreSnap.exists()) {
      await deleteDoc(doc(db, 'tutor_scores', tutorId));
    }
    return null;
  }

  const [
    sysConfig,
    bookingsSnap,
    lessonsSnap,
    attendanceSnap,
    reportsSnap,
    feedbackSnap,
    qualsSnap,
    availSnap,
    existingScoreSnap,
  ] = await Promise.all([
    getSystemConfigDoc(),
    getDocs(query(collection(db, 'bookings'), where('tutorUserId', '==', tutorUserId))),
    getDocs(query(collection(db, 'lessons'), where('tutorUserId', '==', tutorUserId))),
    getDocs(query(collection(db, 'attendance'), where('tutorUserId', '==', tutorUserId))),
    getDocs(query(collection(db, 'progress_reports'), where('tutorUserId', '==', tutorUserId))),
    getDocs(
      query(
        collection(db, 'feedback'),
        where('tutorUserId', '==', tutorUserId),
        where('isHiddenByAdmin', '==', false),
      ),
    ),
    getDocs(query(collection(db, 'qualifications'), where('tutorUserId', '==', tutorUserId))),
    getDocs(query(collection(db, 'tutor_availability'), where('tutorId', '==', tutorId))),
    getDoc(doc(db, 'tutor_scores', tutorId)),
  ]);

  const computed = computeTutorScoreFromInputs({
    tutor,
    bookings: bookingsSnap.docs.map((d) => toBooking(d.id, d.data())),
    lessons: lessonsSnap.docs.map((d) => toLesson(d.id, d.data())),
    attendance: attendanceSnap.docs.map((d) => toAttendanceRecord(d.id, d.data())),
    progressReports: reportsSnap.docs.map((d) => toProgressReport(d.id, d.data())),
    feedback: feedbackSnap.docs.map((d) => toParentFeedback(d.id, d.data())),
    qualifications: qualsSnap.docs.map((d) => toQualification(d.id, d.data())),
    availability: availSnap.docs.map((d) => toTutorAvailabilitySlot(d.id, d.data())),
    weights: sysConfig.rankingWeights,
  });

  if (existingScoreSnap.exists()) {
    computed.rankPosition = Number(existingScoreSnap.data().rankPosition ?? 1);
  }

  await setDoc(doc(db, 'tutor_scores', tutorId), computed);
  return computed;
}

/**
 * Parent-scoped Bayesian rating refresh after submitting or editing a verified review.
 * Updates only `bayesianRating`, `verifiedReviewsCount`, and `overallScore` without
 * reading other parents' private bookings or progress reports.
 */
export async function refreshTutorBayesianScoreForParent(tutorId: string): Promise<void> {
  const db = assertFirebaseDb();
  const [sysConfig, tutorSnap, existingScoreSnap, visibleFeedbackSnap] = await Promise.all([
    getSystemConfigDoc(),
    getDoc(doc(db, 'tutors', tutorId)),
    getDoc(doc(db, 'tutor_scores', tutorId)),
    getDocs(
      query(
        collection(db, 'feedback'),
        where('tutorId', '==', tutorId),
        where('isHiddenByAdmin', '==', false),
      ),
    ),
  ]);

  if (!tutorSnap.exists()) return;
  const tutor = toPublicTutorProfile(tutorSnap.id, tutorSnap.data());
  if (tutor.verificationStatus !== 'VERIFIED') return;

  const visibleReviews = visibleFeedbackSnap.docs.map((d) => toParentFeedback(d.id, d.data()));
  const { bayesianRating, verifiedReviewsCount } = computeBayesianRatingComponent(
    tutorId,
    visibleReviews,
    sysConfig.rankingWeights,
  );

  const prev = existingScoreSnap.exists()
    ? toTutorScore(existingScoreSnap.id, existingScoreSnap.data())
    : null;

  const componentScores: TutorScore['componentScores'] = {
    bayesianRating,
    completionReliability: prev?.componentScores.completionReliability ?? 90,
    punctualityRate: prev?.componentScores.punctualityRate ?? 90,
    studentProgressDelta: prev?.componentScores.studentProgressDelta ?? 80,
    profileConsistency: prev?.componentScores.profileConsistency ?? 70,
  };

  const updated: TutorScore = {
    tutorId,
    overallScore: computeCompositeScore(componentScores, sysConfig.rankingWeights),
    componentScores,
    completedLessonsCount: prev?.completedLessonsCount ?? 0,
    verifiedReviewsCount,
    rankPosition: prev?.rankPosition ?? 1,
    calculatedAt: new Date().toISOString(),
  };

  await setDoc(doc(db, 'tutor_scores', tutorId), updated);
}

/**
 * Fetches verified tutors and scores and computes deterministic live `rankPosition`
 * values using `sortAndRankTutorScores`.
 */
export async function fetchRankedTutorScores(): Promise<{
  verifiedTutors: PublicTutorProfile[];
  scoreByTutorId: Map<string, TutorScore>;
  rankedScores: TutorScore[];
}> {
  const db = assertFirebaseDb();
  const [tutorsSnap, scoresSnap] = await Promise.all([
    getDocs(query(collection(db, 'tutors'), where('verificationStatus', '==', 'VERIFIED'))),
    getDocs(collection(db, 'tutor_scores')),
  ]);

  const verifiedTutors = tutorsSnap.docs.map((d) => toPublicTutorProfile(d.id, d.data()));
  const verifiedMap = new Map(verifiedTutors.map((t) => [t.id, t]));
  const tutorNameById = new Map(verifiedTutors.map((t) => [t.id, t.fullName]));

  const rawScores = scoresSnap.docs
    .map((d) => toTutorScore(d.id, d.data()))
    .filter((s) => verifiedMap.has(s.tutorId));

  const rankedScores = sortAndRankTutorScores(rawScores, tutorNameById);
  const scoreByTutorId = new Map(rankedScores.map((s) => [s.tutorId, s]));

  return { verifiedTutors, scoreByTutorId, rankedScores };
}
