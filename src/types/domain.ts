import type { UserRole } from './rbac';

export type AccountStatus = 'ACTIVE' | 'SUSPENDED';

export type EducationLevel = 'PRESCHOOL' | 'ELEMENTARY' | 'MIDDLE' | 'HIGH_SCHOOL';

export type PreferredContact = 'PHONE' | 'EMAIL' | 'SMS';

export type TutorVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export type DeliveryMode = 'PHYSICAL' | 'ONLINE' | 'BOTH';

export type BookingStatus =
  | 'REQUESTED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'ACTIVE'
  | 'COMPLETED'
  | 'CANCELLED';

export type LessonStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'SMS';

/**
 * 1. Central User account entity (FR-001 to FR-005).
 */
export interface User {
  id: string;
  email: string;
  phone: string;
  role: UserRole;
  status: AccountStatus;
  fullName: string;
  avatarUrl?: string;
  createdAt: string;
}

/**
 * 2. Role permission lookup entity (RBAC backing table).
 */
export interface RoleDefinition {
  id: string;
  name: UserRole;
  permissions: string[];
}

/**
 * 3. Parent profile entity (1:1 with User where role = PARENT).
 */
export interface ParentProfile {
  id: string;
  userId: string;
  fullName: string;
  city: string;
  subCity: string;
  preferredContact: PreferredContact;
}

/**
 * 4. Student profile entity (userId nullable per FR-006 / PO-01).
 */
export interface StudentProfile {
  id: string;
  parentId: string;
  userId: string | null;
  fullName: string;
  dateOfBirth: string;
  educationLevel: EducationLevel;
  curriculumId: string;
  gradeId: string;
  schoolName?: string;
  requiredSubjectIds: string[];
  learningNeeds: string;
}

/**
 * 5. Tutor profile entity with isolated PII (FR-010 to FR-014).
 */
export interface TutorProfile {
  id: string;
  userId: string;
  fullName: string;
  photoUrl?: string;
  bio: string;
  yearsExperience: number;
  deliveryMode: DeliveryMode;
  serviceAreas: string[];
  hourlyRateEtb: number;
  verificationStatus: TutorVerificationStatus;
  rejectionReason?: string;
  curriculumIds: string[];
  subjectIds: string[];
  isNewTutor: boolean;
  /**
   * Never displayed to parents until a booking is ACCEPTED.
   */
  privateContact: {
    phone: string;
    email: string;
    exactAddress?: string;
  };
}

/**
 * 6. Tutor academic qualification document entity (FR-011, FR-013).
 */
export interface Qualification {
  id: string;
  tutorId: string;
  degreeTitle: string;
  institution: string;
  graduationYear: number;
  documentName: string;
  documentUrl: string;
  verifiedBy?: string;
  verifiedAt?: string;
}

/**
 * 7. Curriculum taxonomy entity (Cambridge, Ethiopian National, extensible).
 */
export interface Curriculum {
  id: string;
  code: 'CAMBRIDGE' | 'ETH_NAT' | string;
  name: string;
  description: string;
  isActive: boolean;
}

/**
 * 8. Grade level taxonomy entity linked to a Curriculum.
 */
export interface GradeLevel {
  id: string;
  curriculumId: string;
  name: string;
  educationLevel: EducationLevel;
  sortOrder: number;
}

/**
 * 9. Subject catalog entity linked to a Curriculum.
 */
export interface Subject {
  id: string;
  curriculumId: string;
  name: string;
  category: string;
  isActive: boolean;
}

/**
 * 10. Tutor subject and grade-range capability mapping.
 */
export interface TutorSubjectMapping {
  id: string;
  tutorId: string;
  curriculumId: string;
  subjectId: string;
  minGradeId: string;
  maxGradeId: string;
}

/**
 * 11. Tutor recurring weekly availability slot.
 */
export interface TutorAvailabilitySlot {
  id: string;
  tutorId: string;
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  startTime: string;
  endTime: string;
  timezone: 'Africa/Addis_Ababa';
}

/**
 * 12. Tutoring engagement booking entity (FR-020, PO-02).
 */
export interface Booking {
  id: string;
  parentId: string;
  studentId: string;
  tutorId: string;
  subjectId: string;
  curriculumId: string;
  gradeId: string;
  deliveryMode: 'PHYSICAL' | 'ONLINE';
  locationDetails?: string;
  agreedRateEtb: number;
  isTrial: boolean;
  status: BookingStatus;
  completedLessonsCount: number;
  preferredScheduleNote?: string;
  rejectionReason?: string;
  cancellationReason?: string;
  cancelledByRole?: UserRole;
  createdAt: string;
}

/**
 * 13. Scheduled lesson instance entity (FR-022 to FR-026, PO-05).
 */
export interface Lesson {
  id: string;
  bookingId: string;
  scheduledStart: string;
  scheduledEnd: string;
  actualEnd?: string;
  meetingUrl?: string;
  status: LessonStatus;
  parentConfirmedAt?: string;
  lessonNotes?: string;
}

/**
 * 14. Lesson attendance & punctuality record (FR-025).
 */
export interface AttendanceRecord {
  id: string;
  lessonId: string;
  studentPresent: boolean;
  tutorPunctualityMins: number;
  cancellationReason?: string;
  cancelledByRole?: UserRole;
  isLateCancellation?: boolean;
  recordedBy: string;
  recordedAt: string;
}

export type SafetyReportCategory =
  | 'INAPPROPRIATE_CONDUCT'
  | 'SAFETY_CONCERN'
  | 'NO_SHOW_DISPUTE'
  | 'COMMUNICATION_ISSUE'
  | 'OTHER';

export type SafetyReportSeverity = 'HIGH' | 'MEDIUM';

export type SafetyReportStatus = 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED';

/**
 * 14b. K-12 Child-safety and conduct report entity (Guideline Sec 6, SRS Sec 4.2).
 */
export interface SafetyReport {
  id: string;
  bookingId: string;
  lessonId?: string;
  reportedByUserId: string;
  reportedByRole: UserRole;
  category: SafetyReportCategory;
  severity: SafetyReportSeverity;
  description: string;
  status: SafetyReportStatus;
  adminResolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
}

/**
 * 15. Structured student progress report entity (FR-027 to FR-032).
 */
export interface ProgressReport {
  id: string;
  bookingId: string;
  studentId: string;
  tutorId: string;
  periodStart: string;
  periodEnd: string;
  topicsCovered: string;
  masteryScore: number;
  assessmentPercent?: number;
  isBaseline: boolean;
  areasOfImprovement: string;
  attentionAreas: string;
  recommendations: string;
  /**
   * Educational engagement observations only — never clinical or psychological diagnoses (FR-032).
   */
  behavioralNotes: {
    participation: number;
    motivation: number;
    confidence: number;
    engagement: number;
    comment?: string;
  };
  createdAt: string;
}

/**
 * 16. Verified parent feedback entity (FR-033 to FR-037).
 */
export interface ParentFeedback {
  id: string;
  bookingId: string;
  parentId: string;
  tutorId: string;
  ratings: {
    effectiveness: number;
    punctuality: number;
    communication: number;
    professionalism: number;
    engagement: number;
    improvement: number;
  };
  comment: string;
  isFlagged: boolean;
  isHiddenByAdmin: boolean;
  flagReason?: string;
  flaggedByUserId?: string;
  moderatedBy?: string;
  moderatedAt?: string;
  moderationNote?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * 17. Materialized anti-gaming tutor performance score entity (FR-038 to FR-045).
 */
export interface TutorScore {
  tutorId: string;
  overallScore: number;
  componentScores: {
    bayesianRating: number;
    completionReliability: number;
    punctualityRate: number;
    studentProgressDelta: number;
    profileConsistency: number;
  };
  completedLessonsCount: number;
  verifiedReviewsCount: number;
  rankPosition: number;
  calculatedAt: string;
}

/**
 * 18. Multi-channel notification entity (SRS Sec 3.9).
 */
export interface AppNotification {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  referenceId?: string;
  isRead: boolean;
  channel: NotificationChannel;
  createdAt: string;
}

/**
 * 19. Booking-scoped supervised chat message (SRS Sec 3.9 & 4.2, Guideline Sec 6).
 */
export interface ChatMessage {
  id: string;
  bookingId: string;
  senderUserId: string;
  senderRole: UserRole;
  senderName: string;
  body: string;
  /** True for all K-12 student-accessible threads (Guideline Sec 6 Parent CC). */
  isParentSupervised: boolean;
  createdAt: string;
}

export type LearningMaterialType = 'WORKSHEET' | 'PAST_PAPER' | 'ASSIGNMENT' | 'LINK';

/**
 * 20. Tutor-shared learning material & assignment entity (SRS Sec 2.1 & 3.10).
 */
export interface LearningMaterial {
  id: string;
  bookingId: string;
  studentId: string;
  tutorId: string;
  title: string;
  type: LearningMaterialType;
  description: string;
  resourceLabel: string; // e.g., PDF filename or external URL
  dueDate?: string;
  completedByStudent: boolean;
  createdAt: string;
}

/**
 * 21. Offline/manual payment confirmation record (PO-04).
 */
export interface ManualPaymentRecord {
  id: string;
  bookingId: string;
  parentId: string;
  amountEtb: number;
  lessonsCovered: number;
  referenceNote: string;
  method: 'OFFLINE_MANUAL';
  confirmedAt: string;
}

/**
 * 22. Per-user notification delivery channel preferences (SRS Sec 3.9).
 */
export interface NotificationPreferences {
  userId: string;
  inApp: boolean;
  email: boolean;
  sms: boolean;
}

/**
 * 23. Platform governance & safeguarding audit log entry (PO-06).
 */
export interface AuditLogEntry {
  id: string;
  actorUserId: string;
  actorRole: UserRole;
  actorName: string;
  action: string;
  targetType: 'TUTOR' | 'BOOKING' | 'FEEDBACK' | 'SAFETY' | 'CONFIG' | 'PAYMENT';
  targetId: string;
  summary: string;
  createdAt: string;
}

/**
 * Configurable Product-Owner policy and scoring parameters (PO-01 to PO-06).
 */
export interface SystemConfig {
  minLessonsForReview: number;
  allowIndependentStudentLogin: boolean;
  allowTrialLessons: boolean;
  dataRetentionDays?: number;
  rankingWeights: {
    w1BayesianRating: number;
    w2Completion: number;
    w3Punctuality: number;
    w4ProgressDelta: number;
    w5Consistency: number;
    priorMeanC: number;
    minReviewsM: number;
  };
}
