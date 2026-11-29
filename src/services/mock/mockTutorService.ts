import type { MockDatabaseState } from '@/data/seedMockData';
import { recalculateAllTutorScoresSync } from '@/lib/rankingEngine';
import type {
  AddQualificationPayload,
  ITutorService,
  PublicTutorProfile,
  TutorDiscoveryItem,
  TutorFullBundle,
  TutorProfileUpdatePayload,
  TutorPublicDetail,
  TutorSearchFilters,
} from '@/services/interfaces/tutorService';
import type {
  AppNotification,
  Qualification,
  StudentProfile,
  TutorAvailabilitySlot,
  TutorProfile,
  TutorSubjectMapping,
  TutorVerificationStatus,
} from '@/types/domain';
import { loadMockState, saveMockState } from './mockStore';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function generateId(prefix: string): string {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomSuffix}`;
}

function stripPrivateContact(tutor: TutorProfile): PublicTutorProfile {
  return {
    id: tutor.id,
    userId: tutor.userId,
    fullName: tutor.fullName,
    photoUrl: tutor.photoUrl,
    bio: tutor.bio,
    yearsExperience: tutor.yearsExperience,
    deliveryMode: tutor.deliveryMode,
    serviceAreas: [...tutor.serviceAreas],
    hourlyRateEtb: tutor.hourlyRateEtb,
    verificationStatus: tutor.verificationStatus,
    rejectionReason: tutor.rejectionReason,
    curriculumIds: [...tutor.curriculumIds],
    subjectIds: [...tutor.subjectIds],
    isNewTutor: tutor.isNewTutor,
  };
}

function cloneTutorProfile(tutor: TutorProfile): TutorProfile {
  return {
    ...stripPrivateContact(tutor),
    privateContact: { ...tutor.privateContact },
  };
}

function buildBundle(state: MockDatabaseState, tutor: TutorProfile): TutorFullBundle {
  return {
    tutor: cloneTutorProfile(tutor),
    qualifications: state.qualifications
      .filter((q) => q.tutorId === tutor.id)
      .map((q) => ({ ...q })),
    subjectMappings: state.tutorSubjectMappings
      .filter((m) => m.tutorId === tutor.id)
      .map((m) => ({ ...m })),
    availability: state.tutorAvailability
      .filter((a) => a.tutorId === tutor.id)
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))
      .map((a) => ({ ...a })),
    score: state.tutorScores.find((s) => s.tutorId === tutor.id) ?? null,
  };
}

function resolveTutorByUserIdOrThrow(state: MockDatabaseState, userId: string): TutorProfile {
  const tutor = state.tutors.find((t) => t.userId === userId);
  if (!tutor) {
    throw new Error('Tutor profile not found for this account.');
  }
  return tutor;
}

function assertAdminUser(state: MockDatabaseState, adminUserId: string): void {
  const admin = state.users.find((u) => u.id === adminUserId && u.role === 'ADMIN');
  if (!admin) {
    throw new Error('Only Platform Administrators can perform tutor verification actions.');
  }
}

function isValidTimeString(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function mappingCoversGrade(
  mapping: TutorSubjectMapping,
  targetGradeId: string,
  gradeSortById: Map<string, number>,
  targetCurriculumId: string,
): boolean {
  if (mapping.curriculumId !== targetCurriculumId) {
    return false;
  }
  const targetOrder = gradeSortById.get(targetGradeId);
  const minOrder = gradeSortById.get(mapping.minGradeId);
  const maxOrder = gradeSortById.get(mapping.maxGradeId);
  if (targetOrder === undefined || minOrder === undefined || maxOrder === undefined) {
    return false;
  }
  return minOrder <= targetOrder && targetOrder <= maxOrder;
}

export const mockTutorService: ITutorService = {
  async getTutorBundleByUserId(userId: string): Promise<TutorFullBundle | null> {
    const state = loadMockState();
    const tutor = state.tutors.find((t) => t.userId === userId);
    if (!tutor) {
      return null;
    }
    return buildBundle(state, tutor);
  },

  async updateTutorProfile(
    userId: string,
    payload: TutorProfileUpdatePayload,
  ): Promise<TutorProfile> {
    const state = loadMockState();
    const tutor = resolveTutorByUserIdOrThrow(state, userId);

    const fullName = payload.fullName.trim();
    const bio = payload.bio.trim();
    const phone = payload.privateContact.phone.trim();
    const email = payload.privateContact.email.trim().toLowerCase();

    if (fullName.length < 2) {
      throw new Error('Full name must be at least 2 characters long.');
    }
    if (bio.length < 10) {
      throw new Error('Please write a concise teaching bio of at least 10 characters.');
    }
    if (!Number.isFinite(payload.yearsExperience) || payload.yearsExperience < 0) {
      throw new Error('Years of experience must be 0 or greater.');
    }
    if (!Number.isFinite(payload.hourlyRateEtb) || payload.hourlyRateEtb < 100) {
      throw new Error('Proposed hourly rate must be at least 100 ETB.');
    }
    if (
      (payload.deliveryMode === 'PHYSICAL' || payload.deliveryMode === 'BOTH') &&
      payload.serviceAreas.length === 0
    ) {
      throw new Error(
        'Please select at least one Addis Ababa service area for in-person tutoring.',
      );
    }
    if (!phone || !email || !email.includes('@')) {
      throw new Error('Please provide valid private phone and email contact details.');
    }

    tutor.fullName = fullName;
    tutor.photoUrl = payload.photoUrl?.trim() || undefined;
    tutor.bio = bio;
    tutor.yearsExperience = Math.round(payload.yearsExperience);
    tutor.deliveryMode = payload.deliveryMode;
    tutor.serviceAreas = Array.from(new Set(payload.serviceAreas.map((a) => a.trim()).filter(Boolean)));
    tutor.hourlyRateEtb = Math.round(payload.hourlyRateEtb);
    tutor.privateContact = {
      phone,
      email,
      exactAddress: payload.privateContact.exactAddress?.trim() || undefined,
    };

    const userAccount = state.users.find((u) => u.id === userId);
    if (userAccount) {
      userAccount.fullName = fullName;
    }

    recalculateAllTutorScoresSync(state);
    saveMockState(state);
    return cloneTutorProfile(tutor);
  },

  async resubmitForVerification(userId: string): Promise<TutorProfile> {
    const state = loadMockState();
    const tutor = resolveTutorByUserIdOrThrow(state, userId);
    tutor.verificationStatus = 'PENDING';
    delete tutor.rejectionReason;
    saveMockState(state);
    return cloneTutorProfile(tutor);
  },

  async addQualification(
    userId: string,
    payload: AddQualificationPayload,
  ): Promise<Qualification> {
    const state = loadMockState();
    const tutor = resolveTutorByUserIdOrThrow(state, userId);

    const degreeTitle = payload.degreeTitle.trim();
    const institution = payload.institution.trim();
    const documentName = payload.documentName.trim();
    const documentUrl = payload.documentUrl.trim();
    const maxYear = new Date().getFullYear() + 1;

    if (degreeTitle.length < 2) {
      throw new Error('Degree or certificate title is required.');
    }
    if (institution.length < 2) {
      throw new Error('Awarding institution name is required.');
    }
    if (
      !Number.isFinite(payload.graduationYear) ||
      payload.graduationYear < 1960 ||
      payload.graduationYear > maxYear
    ) {
      throw new Error(`Graduation year must be between 1960 and ${maxYear}.`);
    }
    if (!documentName || !documentUrl) {
      throw new Error('Please select or attach a credential document.');
    }

    const qualification: Qualification = {
      id: generateId('qual'),
      tutorId: tutor.id,
      degreeTitle,
      institution,
      graduationYear: Math.round(payload.graduationYear),
      documentName,
      documentUrl,
    };

    state.qualifications.push(qualification);
    saveMockState(state);
    return { ...qualification };
  },

  async removeQualification(userId: string, qualificationId: string): Promise<void> {
    const state = loadMockState();
    const tutor = resolveTutorByUserIdOrThrow(state, userId);

    const index = state.qualifications.findIndex(
      (q) => q.id === qualificationId && q.tutorId === tutor.id,
    );
    if (index === -1) {
      throw new Error('Qualification document not found.');
    }

    state.qualifications.splice(index, 1);
    saveMockState(state);
  },

  async saveSubjectMappings(
    userId: string,
    mappings: Array<Omit<TutorSubjectMapping, 'id' | 'tutorId'>>,
  ): Promise<TutorSubjectMapping[]> {
    const state = loadMockState();
    const tutor = resolveTutorByUserIdOrThrow(state, userId);

    const gradeById = new Map(state.grades.map((g) => [g.id, g]));
    const curriculumIdsSet = new Set(state.curricula.map((c) => c.id));
    const subjectById = new Map(state.subjects.map((s) => [s.id, s]));

    const deduped = new Map<string, Omit<TutorSubjectMapping, 'id' | 'tutorId'>>();
    for (const row of mappings) {
      if (!curriculumIdsSet.has(row.curriculumId)) {
        throw new Error('One of the selected curricula no longer exists.');
      }
      const subject = subjectById.get(row.subjectId);
      if (!subject || subject.curriculumId !== row.curriculumId) {
        throw new Error('Each mapped subject must belong to its selected curriculum.');
      }
      const minGrade = gradeById.get(row.minGradeId);
      const maxGrade = gradeById.get(row.maxGradeId);
      if (
        !minGrade ||
        !maxGrade ||
        minGrade.curriculumId !== row.curriculumId ||
        maxGrade.curriculumId !== row.curriculumId
      ) {
        throw new Error('Grade bounds must belong to the selected curriculum.');
      }
      if (minGrade.sortOrder > maxGrade.sortOrder) {
        throw new Error(
          `Minimum grade (${minGrade.name}) cannot be higher than maximum grade (${maxGrade.name}).`,
        );
      }

      const key = `${row.curriculumId}:${row.subjectId}`;
      deduped.set(key, {
        curriculumId: row.curriculumId,
        subjectId: row.subjectId,
        minGradeId: row.minGradeId,
        maxGradeId: row.maxGradeId,
      });
    }

    const nextMappings: TutorSubjectMapping[] = Array.from(deduped.values()).map((row) => ({
      id: generateId('tsm'),
      tutorId: tutor.id,
      ...row,
    }));

    state.tutorSubjectMappings = state.tutorSubjectMappings
      .filter((m) => m.tutorId !== tutor.id)
      .concat(nextMappings);

    // Sync denormalized filter arrays for Firestore-compatible discovery queries
    tutor.curriculumIds = Array.from(new Set(nextMappings.map((m) => m.curriculumId)));
    tutor.subjectIds = Array.from(new Set(nextMappings.map((m) => m.subjectId)));

    saveMockState(state);
    return nextMappings.map((m) => ({ ...m }));
  },

  async saveAvailabilitySlots(
    userId: string,
    slots: Array<Omit<TutorAvailabilitySlot, 'id' | 'tutorId'>>,
  ): Promise<TutorAvailabilitySlot[]> {
    const state = loadMockState();
    const tutor = resolveTutorByUserIdOrThrow(state, userId);

    const byDay = new Map<number, Array<Omit<TutorAvailabilitySlot, 'id' | 'tutorId'>>>();

    for (const slot of slots) {
      if (slot.dayOfWeek < 0 || slot.dayOfWeek > 6) {
        throw new Error('Invalid day of week selected.');
      }
      if (!isValidTimeString(slot.startTime) || !isValidTimeString(slot.endTime)) {
        throw new Error('Time slots must use HH:mm 24-hour format.');
      }
      if (slot.startTime >= slot.endTime) {
        throw new Error(
          `Start time (${slot.startTime}) must be earlier than end time (${slot.endTime}) on ${DAY_NAMES[slot.dayOfWeek]}.`,
        );
      }

      const list = byDay.get(slot.dayOfWeek) ?? [];
      list.push(slot);
      byDay.set(slot.dayOfWeek, list);
    }

    // Reject overlapping time intervals on the same dayOfWeek
    for (const [day, daySlots] of byDay.entries()) {
      const sorted = [...daySlots].sort((a, b) => a.startTime.localeCompare(b.startTime));
      for (let i = 1; i < sorted.length; i += 1) {
        if (sorted[i - 1].endTime > sorted[i].startTime) {
          throw new Error(
            `Overlapping availability slots on ${DAY_NAMES[day]} (${sorted[i - 1].startTime}–${sorted[i - 1].endTime} overlaps with ${sorted[i].startTime}–${sorted[i].endTime}).`,
          );
        }
      }
    }

    const nextSlots: TutorAvailabilitySlot[] = slots.map((slot) => ({
      id: generateId('avail'),
      tutorId: tutor.id,
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      endTime: slot.endTime,
      timezone: 'Africa/Addis_Ababa',
    }));

    state.tutorAvailability = state.tutorAvailability
      .filter((a) => a.tutorId !== tutor.id)
      .concat(nextSlots);

    recalculateAllTutorScoresSync(state);
    saveMockState(state);
    return nextSlots
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))
      .map((s) => ({ ...s }));
  },

  async getTutorsForAdmin(
    statusFilter: TutorVerificationStatus | 'ALL' = 'ALL',
  ): Promise<TutorFullBundle[]> {
    const state = loadMockState();
    const orderWeight: Record<TutorVerificationStatus, number> = {
      PENDING: 0,
      REJECTED: 1,
      VERIFIED: 2,
    };

    return state.tutors
      .filter((t) => (statusFilter === 'ALL' ? true : t.verificationStatus === statusFilter))
      .sort((a, b) => {
        const weightDiff = orderWeight[a.verificationStatus] - orderWeight[b.verificationStatus];
        return weightDiff !== 0 ? weightDiff : a.fullName.localeCompare(b.fullName);
      })
      .map((tutor) => buildBundle(state, tutor));
  },

  async verifyTutor(tutorId: string, adminUserId: string): Promise<TutorProfile> {
    const state = loadMockState();
    assertAdminUser(state, adminUserId);

    const tutor = state.tutors.find((t) => t.id === tutorId);
    if (!tutor) {
      throw new Error('Tutor record not found.');
    }

    const nowIso = new Date().toISOString();
    tutor.verificationStatus = 'VERIFIED';
    delete tutor.rejectionReason;

    state.qualifications.forEach((qual) => {
      if (qual.tutorId === tutor.id) {
        qual.verifiedBy = adminUserId;
        qual.verifiedAt = qual.verifiedAt ?? nowIso;
      }
    });

    const notification: AppNotification = {
      id: generateId('notif'),
      userId: tutor.userId,
      type: 'TUTOR_VERIFIED',
      title: 'Credentials Verified — Profile Live',
      body: 'An Administrator verified your academic credentials. Your profile is now live in parent discovery.',
      referenceId: tutor.id,
      isRead: false,
      channel: 'IN_APP',
      createdAt: nowIso,
    };
    state.notifications.push(notification);

    const adminUser = state.users.find((u) => u.id === adminUserId);
    state.auditLogs.push({
      id: generateId('aud'),
      actorUserId: adminUserId,
      actorRole: 'ADMIN',
      actorName: adminUser?.fullName ?? 'Platform Admin',
      action: 'TUTOR_VERIFIED',
      targetType: 'TUTOR',
      targetId: tutor.id,
      summary: `Verified ${tutor.fullName}'s credentials and enabled public discovery.`,
      createdAt: nowIso,
    });

    recalculateAllTutorScoresSync(state);
    saveMockState(state);
    return cloneTutorProfile(tutor);
  },

  async rejectTutor(tutorId: string, adminUserId: string, reason: string): Promise<TutorProfile> {
    const state = loadMockState();
    assertAdminUser(state, adminUserId);

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 10) {
      throw new Error('Please provide a clear rejection reason (at least 10 characters).');
    }

    const tutor = state.tutors.find((t) => t.id === tutorId);
    if (!tutor) {
      throw new Error('Tutor record not found.');
    }

    const nowIso = new Date().toISOString();
    tutor.verificationStatus = 'REJECTED';
    tutor.rejectionReason = trimmedReason;

    const notification: AppNotification = {
      id: generateId('notif'),
      userId: tutor.userId,
      type: 'TUTOR_REJECTED',
      title: 'Credential Review Action Required',
      body: `Verification feedback: ${trimmedReason}`,
      referenceId: tutor.id,
      isRead: false,
      channel: 'IN_APP',
      createdAt: nowIso,
    };
    state.notifications.push(notification);

    const adminUser = state.users.find((u) => u.id === adminUserId);
    state.auditLogs.push({
      id: generateId('aud'),
      actorUserId: adminUserId,
      actorRole: 'ADMIN',
      actorName: adminUser?.fullName ?? 'Platform Admin',
      action: 'TUTOR_REJECTED',
      targetType: 'TUTOR',
      targetId: tutor.id,
      summary: `Rejected ${tutor.fullName}'s verification request: ${trimmedReason}`,
      createdAt: nowIso,
    });

    recalculateAllTutorScoresSync(state);
    saveMockState(state);
    return cloneTutorProfile(tutor);
  },

  async searchVerifiedTutors(
    filters: TutorSearchFilters,
    parentUserId?: string,
  ): Promise<TutorDiscoveryItem[]> {
    const state = loadMockState();

    // FR-014 Hard Visibility Gate: PENDING and REJECTED tutors must NEVER appear.
    const verifiedTutors = state.tutors.filter((t) => t.verificationStatus === 'VERIFIED');

    const parent = parentUserId
      ? state.parents.find((p) => p.userId === parentUserId) ?? null
      : null;

    let selectedChild: StudentProfile | null = null;
    if (filters.childId && parent) {
      selectedChild =
        state.students.find((s) => s.id === filters.childId && s.parentId === parent.id) ?? null;
    }

    const gradeById = new Map(state.grades.map((g) => [g.id, g]));
    const gradeSortById = new Map(state.grades.map((g) => [g.id, g.sortOrder]));
    const subjectById = new Map(state.subjects.map((s) => [s.id, s]));
    const selectedGrade = filters.gradeId ? gradeById.get(filters.gradeId) ?? null : null;
    const normalizedQuery = filters.searchQuery?.trim().toLowerCase() ?? '';

    const results: TutorDiscoveryItem[] = [];

    for (const tutor of verifiedTutors) {
      const mappings = state.tutorSubjectMappings.filter((m) => m.tutorId === tutor.id);
      const availability = state.tutorAvailability
        .filter((a) => a.tutorId === tutor.id)
        .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
      const score = state.tutorScores.find((s) => s.tutorId === tutor.id) ?? null;
      const verifiedQualificationCount = state.qualifications.filter(
        (q) => q.tutorId === tutor.id && Boolean(q.verifiedBy || q.verifiedAt),
      ).length;

      // 1. Text Search Filter
      if (normalizedQuery) {
        const subjectNames = mappings
          .map((m) => subjectById.get(m.subjectId)?.name ?? '')
          .join(' ')
          .toLowerCase();
        const haystack = [
          tutor.fullName,
          tutor.bio,
          tutor.serviceAreas.join(' '),
          subjectNames,
        ]
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(normalizedQuery)) {
          continue;
        }
      }

      // 2. Curriculum Filter
      if (
        filters.curriculumId &&
        !tutor.curriculumIds.includes(filters.curriculumId) &&
        !mappings.some((m) => m.curriculumId === filters.curriculumId)
      ) {
        continue;
      }

      // 3. Grade Range Filter (and joint Subject check when both are set)
      if (selectedGrade) {
        const hasGradeMatch = mappings.some(
          (m) =>
            mappingCoversGrade(m, selectedGrade.id, gradeSortById, selectedGrade.curriculumId) &&
            (!filters.subjectId || m.subjectId === filters.subjectId),
        );
        if (!hasGradeMatch) {
          continue;
        }
      } else if (filters.subjectId) {
        const hasSubjectMatch =
          mappings.some(
            (m) =>
              m.subjectId === filters.subjectId &&
              (!filters.curriculumId || m.curriculumId === filters.curriculumId),
          ) || tutor.subjectIds.includes(filters.subjectId);
        if (!hasSubjectMatch) {
          continue;
        }
      }

      // 4. Delivery Mode Filter
      if (filters.deliveryMode && filters.deliveryMode !== 'ALL') {
        if (filters.deliveryMode === 'PHYSICAL') {
          if (tutor.deliveryMode !== 'PHYSICAL' && tutor.deliveryMode !== 'BOTH') continue;
        } else if (filters.deliveryMode === 'ONLINE') {
          if (tutor.deliveryMode !== 'ONLINE' && tutor.deliveryMode !== 'BOTH') continue;
        } else if (filters.deliveryMode === 'BOTH') {
          if (tutor.deliveryMode !== 'BOTH') continue;
        }
      }

      // 5. Addis Ababa Sub-City Filter
      if (filters.subCity && !tutor.serviceAreas.includes(filters.subCity)) {
        continue;
      }

      // 6. Hourly Rate Filter
      if (
        filters.maxHourlyRateEtb !== undefined &&
        tutor.hourlyRateEtb > filters.maxHourlyRateEtb
      ) {
        continue;
      }

      // 7. Minimum Experience Filter
      if (
        filters.minYearsExperience !== undefined &&
        tutor.yearsExperience < filters.minYearsExperience
      ) {
        continue;
      }

      // 8. Day Availability Filter
      if (
        filters.dayOfWeek !== undefined &&
        !availability.some((slot) => slot.dayOfWeek === filters.dayOfWeek)
      ) {
        continue;
      }

      // FR-017 / FR-018 / Guideline 5.2 Recommendation Scoring (0..100)
      const perfPoints = score ? (score.overallScore / 100) * 50 : 41;
      let fitPoints = 0;

      const targetCurriculumId = filters.curriculumId || selectedChild?.curriculumId;
      const targetGradeId = filters.gradeId || selectedChild?.gradeId;
      const targetSubjectIds = filters.subjectId
        ? [filters.subjectId]
        : selectedChild?.requiredSubjectIds ?? [];
      const targetSubCity = filters.subCity || parent?.subCity;

      const matchesCurriculum = Boolean(
        targetCurriculumId &&
          (tutor.curriculumIds.includes(targetCurriculumId) ||
            mappings.some((m) => m.curriculumId === targetCurriculumId)),
      );
      if (matchesCurriculum) {
        fitPoints += 15;
      }

      const matchedSubjectIds = targetSubjectIds.filter(
        (sid) => tutor.subjectIds.includes(sid) || mappings.some((m) => m.subjectId === sid),
      );
      if (targetSubjectIds.length > 0 && matchedSubjectIds.length > 0) {
        fitPoints += Math.round((matchedSubjectIds.length / targetSubjectIds.length) * 15);
      }

      const targetGradeObj = targetGradeId ? gradeById.get(targetGradeId) : undefined;
      const matchesGrade = Boolean(
        targetGradeObj &&
          mappings.some(
            (m) =>
              mappingCoversGrade(m, targetGradeObj.id, gradeSortById, targetGradeObj.curriculumId) &&
              (targetSubjectIds.length === 0 || targetSubjectIds.includes(m.subjectId)),
          ),
      );
      if (matchesGrade) {
        fitPoints += 10;
      }

      const matchesSubCity = Boolean(targetSubCity && tutor.serviceAreas.includes(targetSubCity));
      if (matchesSubCity) {
        fitPoints += 10;
      }

      const matchScore = Math.min(100, Math.round(perfPoints + fitPoints));

      // Build concise human-readable match reasons (up to 3)
      const matchReasons: string[] = [];
      if (matchedSubjectIds.length > 0) {
        const primarySubjectName = subjectById.get(matchedSubjectIds[0])?.name;
        if (primarySubjectName) {
          const childFirstName = selectedChild?.fullName.split(' ')[0];
          matchReasons.push(
            childFirstName
              ? `Matches ${childFirstName}'s ${primarySubjectName}`
              : `Teaches ${primarySubjectName}`,
          );
        }
      } else if (selectedChild && matchesCurriculum) {
        const childCurr = state.curricula.find((c) => c.id === selectedChild.curriculumId);
        if (childCurr) {
          matchReasons.push(`Aligned with ${childCurr.code}`);
        }
      }

      if (matchesSubCity && targetSubCity) {
        matchReasons.push(`Serves ${targetSubCity}`);
      }

      if (score && score.rankPosition <= 3) {
        matchReasons.push(`Rank #${score.rankPosition} Verified`);
      } else if (tutor.isNewTutor) {
        matchReasons.push('New Verified Tutor');
      }

      results.push({
        tutor: stripPrivateContact(tutor),
        score: score ? { ...score, componentScores: { ...score.componentScores } } : null,
        subjectMappings: mappings.map((m) => ({ ...m })),
        availability: availability.map((a) => ({ ...a })),
        verifiedQualificationCount,
        matchScore,
        matchReasons: Array.from(new Set(matchReasons)).slice(0, 3),
      });
    }

    const sortBy = filters.sortBy ?? 'RECOMMENDED';
    results.sort((a, b) => {
      if (sortBy === 'HIGHEST_SCORE') {
        return (b.score?.overallScore ?? -1) - (a.score?.overallScore ?? -1);
      }
      if (sortBy === 'LOWEST_RATE') {
        return a.tutor.hourlyRateEtb - b.tutor.hourlyRateEtb;
      }
      if (sortBy === 'MOST_EXPERIENCED') {
        return b.tutor.yearsExperience - a.tutor.yearsExperience;
      }
      // RECOMMENDED
      if (b.matchScore !== a.matchScore) {
        return b.matchScore - a.matchScore;
      }
      return (b.score?.overallScore ?? 82) - (a.score?.overallScore ?? 82);
    });

    return results;
  },

  async getVerifiedTutorPublicDetail(
    tutorId: string,
    parentUserId?: string,
  ): Promise<TutorPublicDetail | null> {
    const state = loadMockState();
    const tutor = state.tutors.find(
      (t) => t.id === tutorId && t.verificationStatus === 'VERIFIED',
    );
    if (!tutor) {
      return null;
    }

    const parent = parentUserId
      ? state.parents.find((p) => p.userId === parentUserId) ?? null
      : null;

    const hasAcceptedBooking = Boolean(
      parent &&
        state.bookings.some(
          (b) =>
            b.parentId === parent.id &&
            b.tutorId === tutor.id &&
            (b.status === 'ACCEPTED' || b.status === 'ACTIVE' || b.status === 'COMPLETED'),
        ),
    );

    const verifiedCredentials = state.qualifications
      .filter((q) => q.tutorId === tutor.id && Boolean(q.verifiedBy || q.verifiedAt))
      .map((q) => ({
        id: q.id,
        degreeTitle: q.degreeTitle,
        institution: q.institution,
        graduationYear: q.graduationYear,
        verifiedAt: q.verifiedAt,
      }));

    const score = state.tutorScores.find((s) => s.tutorId === tutor.id) ?? null;

    return {
      tutor: stripPrivateContact(tutor),
      score: score ? { ...score, componentScores: { ...score.componentScores } } : null,
      subjectMappings: state.tutorSubjectMappings
        .filter((m) => m.tutorId === tutor.id)
        .map((m) => ({ ...m })),
      availability: state.tutorAvailability
        .filter((a) => a.tutorId === tutor.id)
        .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))
        .map((a) => ({ ...a })),
      verifiedCredentials,
      hasAcceptedBooking,
      unlockedContact: hasAcceptedBooking ? { ...tutor.privateContact } : null,
    };
  },
};
