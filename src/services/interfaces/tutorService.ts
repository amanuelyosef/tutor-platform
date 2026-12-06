import type {
  DeliveryMode,
  Qualification,
  TutorAvailabilitySlot,
  TutorProfile,
  TutorScore,
  TutorSubjectMapping,
  TutorVerificationStatus,
} from '@/types/domain';

export interface TutorFullBundle {
  tutor: TutorProfile;
  qualifications: Qualification[];
  subjectMappings: TutorSubjectMapping[];
  availability: TutorAvailabilitySlot[];
  score: TutorScore | null;
}

export interface TutorProfileUpdatePayload {
  fullName: string;
  photoUrl?: string;
  bio: string;
  yearsExperience: number;
  deliveryMode: DeliveryMode;
  serviceAreas: string[];
  hourlyRateEtb: number;
  privateContact: {
    phone: string;
    email: string;
    exactAddress?: string;
  };
}

export interface AddQualificationPayload {
  degreeTitle: string;
  institution: string;
  graduationYear: number;
  documentName: string;
  documentUrl: string;
  file?: File;
}

export interface TutorSearchFilters {
  searchQuery?: string;
  curriculumId?: string;
  gradeId?: string;
  subjectId?: string;
  deliveryMode?: DeliveryMode | 'ALL';
  subCity?: string;
  maxHourlyRateEtb?: number;
  minYearsExperience?: number;
  dayOfWeek?: number;
  childId?: string;
  sortBy?: 'RECOMMENDED' | 'HIGHEST_SCORE' | 'LOWEST_RATE' | 'MOST_EXPERIENCED';
}

/**
 * Sanitized public tutor model — privateContact is strictly omitted!
 */
export type PublicTutorProfile = Omit<TutorProfile, 'privateContact'>;

export interface TutorDiscoveryItem {
  tutor: PublicTutorProfile;
  score: TutorScore | null;
  subjectMappings: TutorSubjectMapping[];
  availability: TutorAvailabilitySlot[];
  verifiedQualificationCount: number;
  matchScore: number;
  matchReasons: string[];
}

export interface TutorPublicDetail {
  tutor: PublicTutorProfile;
  score: TutorScore | null;
  subjectMappings: TutorSubjectMapping[];
  availability: TutorAvailabilitySlot[];
  /**
   * Public summary of verified credentials — raw documentUrl is NEVER exposed to parents!
   */
  verifiedCredentials: Array<{
    id: string;
    degreeTitle: string;
    institution: string;
    graduationYear: number;
    verifiedAt?: string;
  }>;
  hasAcceptedBooking: boolean;
  /**
   * Strictly null unless current parent has an ACCEPTED/ACTIVE/COMPLETED booking with this tutor.
   */
  unlockedContact: TutorProfile['privateContact'] | null;
}

export interface ITutorService {
  // Tutor Self-Service (FR-010 to FR-012)
  getTutorBundleByUserId(userId: string): Promise<TutorFullBundle | null>;
  updateTutorProfile(userId: string, payload: TutorProfileUpdatePayload): Promise<TutorProfile>;
  resubmitForVerification(userId: string): Promise<TutorProfile>;
  addQualification(userId: string, payload: AddQualificationPayload): Promise<Qualification>;
  removeQualification(userId: string, qualificationId: string): Promise<void>;
  saveSubjectMappings(
    userId: string,
    mappings: Array<Omit<TutorSubjectMapping, 'id' | 'tutorId'>>,
  ): Promise<TutorSubjectMapping[]>;
  saveAvailabilitySlots(
    userId: string,
    slots: Array<Omit<TutorAvailabilitySlot, 'id' | 'tutorId'>>,
  ): Promise<TutorAvailabilitySlot[]>;

  // Admin KYC Queue (FR-013 to FR-014)
  getTutorsForAdmin(statusFilter?: TutorVerificationStatus | 'ALL'): Promise<TutorFullBundle[]>;
  verifyTutor(tutorId: string, adminUserId: string): Promise<TutorProfile>;
  rejectTutor(tutorId: string, adminUserId: string, reason: string): Promise<TutorProfile>;

  // Parent Discovery & Public Detail (FR-014 to FR-019)
  searchVerifiedTutors(
    filters: TutorSearchFilters,
    parentUserId?: string,
  ): Promise<TutorDiscoveryItem[]>;
  getVerifiedTutorPublicDetail(
    tutorId: string,
    parentUserId?: string,
  ): Promise<TutorPublicDetail | null>;
}
