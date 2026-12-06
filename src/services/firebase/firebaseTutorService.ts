import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { assertFirebaseDb, firebaseStorage } from '@/lib/firebase';
import type {
  AddQualificationPayload,
  ITutorService,
  TutorDiscoveryItem,
  TutorFullBundle,
  TutorProfileUpdatePayload,
  TutorPublicDetail,
  TutorSearchFilters,
} from '@/services/interfaces/tutorService';
import type {
  Curriculum,
  GradeLevel,
  Qualification,
  StudentProfile,
  Subject,
  TutorAvailabilitySlot,
  TutorProfile,
  TutorSubjectMapping,
  TutorVerificationStatus,
} from '@/types/domain';
import {
  appendAuditLogDoc,
  fetchRankedTutorScores,
  findParentByUserId,
  findTutorRecordByUserId,
  generateFirestoreId,
  getTutorPrivateContact,
  pushNotificationDoc,
  recalculateAllTutorScoresInFirestore,
  recomputeSingleTutorScoreByTutorUser,
  stripUndefined,
  toPublicTutorProfile,
  toQualification,
  toStudentProfile,
  toTutorAvailabilitySlot,
  toTutorProfile,
  toTutorScore,
  toTutorSubjectMapping,
  type VerifiedCredentialSummary,
} from './firebaseHelpers';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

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

async function assertAdminUserFirestore(adminUserId: string): Promise<string> {
  const db = assertFirebaseDb();
  const snap = await getDoc(doc(db, 'users', adminUserId));
  if (!snap.exists() || snap.data().role !== 'ADMIN') {
    throw new Error('Only Platform Administrators can perform tutor verification actions.');
  }
  return String(snap.data().fullName ?? 'Platform Admin');
}

export const firebaseTutorService: ITutorService = {
  async getTutorBundleByUserId(userId: string): Promise<TutorFullBundle | null> {
    const db = assertFirebaseDb();
    const record = await findTutorRecordByUserId(userId);
    if (!record) {
      return null;
    }

    const [privateContact, qualsSnap, mappingsSnap, availSnap, scoreSnap] = await Promise.all([
      getTutorPrivateContact(record.id),
      getDocs(query(collection(db, 'qualifications'), where('tutorUserId', '==', userId))),
      getDocs(query(collection(db, 'tutor_subject_mappings'), where('tutorId', '==', record.id))),
      getDocs(query(collection(db, 'tutor_availability'), where('tutorId', '==', record.id))),
      getDoc(doc(db, 'tutor_scores', record.id)),
    ]);

    const tutor: TutorProfile = {
      ...record.tutor,
      privateContact: privateContact ?? { phone: '', email: '' },
    };

    return {
      tutor,
      qualifications: qualsSnap.docs.map((d) => toQualification(d.id, d.data())),
      subjectMappings: mappingsSnap.docs.map((d) => toTutorSubjectMapping(d.id, d.data())),
      availability: availSnap.docs
        .map((d) => toTutorAvailabilitySlot(d.id, d.data()))
        .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime)),
      score: scoreSnap.exists() ? toTutorScore(scoreSnap.id, scoreSnap.data()) : null,
    };
  },

  async updateTutorProfile(
    userId: string,
    payload: TutorProfileUpdatePayload,
  ): Promise<TutorProfile> {
    const db = assertFirebaseDb();
    const record = await findTutorRecordByUserId(userId);
    if (!record) {
      throw new Error('Tutor profile not found for this account.');
    }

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

    const cleanAreas = Array.from(new Set(payload.serviceAreas.map((a) => a.trim()).filter(Boolean)));
    const cleanPhotoUrl = payload.photoUrl?.trim() || undefined;
    const cleanAddress = payload.privateContact.exactAddress?.trim() || undefined;

    const batch = writeBatch(db);
    const tutorRef = doc(db, 'tutors', record.id);
    const publicPatch: Record<string, unknown> = {
      fullName,
      bio,
      yearsExperience: Math.round(payload.yearsExperience),
      deliveryMode: payload.deliveryMode,
      serviceAreas: cleanAreas,
      hourlyRateEtb: Math.round(payload.hourlyRateEtb),
      photoUrl: cleanPhotoUrl ?? deleteField(),
    };
    batch.update(tutorRef, publicPatch);

    batch.set(
      doc(db, 'tutors', record.id, 'private', 'contact'),
      stripUndefined({
        phone,
        email,
        exactAddress: cleanAddress,
      }),
    );

    batch.update(doc(db, 'users', userId), { fullName });
    await batch.commit();

    if (record.tutor.verificationStatus === 'VERIFIED') {
      await recomputeSingleTutorScoreByTutorUser(record.id, userId);
    }

    return {
      ...record.tutor,
      fullName,
      photoUrl: cleanPhotoUrl,
      bio,
      yearsExperience: Math.round(payload.yearsExperience),
      deliveryMode: payload.deliveryMode,
      serviceAreas: cleanAreas,
      hourlyRateEtb: Math.round(payload.hourlyRateEtb),
      privateContact: {
        phone,
        email,
        exactAddress: cleanAddress,
      },
    };
  },

  async resubmitForVerification(userId: string): Promise<TutorProfile> {
    const db = assertFirebaseDb();
    const record = await findTutorRecordByUserId(userId);
    if (!record) {
      throw new Error('Tutor profile not found for this account.');
    }

    await updateDoc(doc(db, 'tutors', record.id), {
      verificationStatus: 'PENDING',
      rejectionReason: deleteField(),
    });

    const privateContact = await getTutorPrivateContact(record.id);
    const updated: TutorProfile = {
      ...record.tutor,
      verificationStatus: 'PENDING',
      privateContact: privateContact ?? { phone: '', email: '' },
    };
    delete updated.rejectionReason;
    return updated;
  },

  async addQualification(
    userId: string,
    payload: AddQualificationPayload,
  ): Promise<Qualification> {
    const db = assertFirebaseDb();
    const record = await findTutorRecordByUserId(userId);
    if (!record) {
      throw new Error('Tutor profile not found for this account.');
    }

    const degreeTitle = payload.degreeTitle.trim();
    const institution = payload.institution.trim();
    const documentName = payload.documentName.trim();
    let documentUrl = payload.documentUrl.trim();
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
    if (!documentName || (!documentUrl && !payload.file)) {
      throw new Error('Please select or attach a credential document.');
    }

    let storagePath: string | undefined;
    if (payload.file && firebaseStorage) {
      if (payload.file.size >= 5 * 1024 * 1024) {
        throw new Error('KYC document must be smaller than 5 MB.');
      }
      if (!/^(application\/pdf|image\/.+)$/i.test(payload.file.type)) {
        throw new Error('KYC document must be a PDF or image file.');
      }
      const safeFileName = payload.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      storagePath = `kyc_docs/${userId}/${Date.now()}_${safeFileName}`;
      const storageRef = ref(firebaseStorage, storagePath);
      await uploadBytes(storageRef, payload.file, {
        contentType: payload.file.type,
      });
      documentUrl = await getDownloadURL(storageRef);
    }

    const qualId = generateFirestoreId('qual');
    const qualification: Qualification = {
      id: qualId,
      tutorId: record.id,
      degreeTitle,
      institution,
      graduationYear: Math.round(payload.graduationYear),
      documentName,
      documentUrl,
    };

    await setDoc(
      doc(db, 'qualifications', qualId),
      stripUndefined({
        ...qualification,
        tutorUserId: userId,
        storagePath,
        verifiedBy: null,
        verifiedAt: null,
      }),
    );

    return qualification;
  },

  async removeQualification(userId: string, qualificationId: string): Promise<void> {
    const db = assertFirebaseDb();
    const record = await findTutorRecordByUserId(userId);
    if (!record) {
      throw new Error('Tutor profile not found for this account.');
    }

    const qualRef = doc(db, 'qualifications', qualificationId);
    const qualSnap = await getDoc(qualRef);
    if (!qualSnap.exists() || String(qualSnap.data().tutorId ?? '') !== record.id) {
      throw new Error('Qualification document not found.');
    }

    const storagePath = qualSnap.data().storagePath
      ? String(qualSnap.data().storagePath)
      : undefined;
    await deleteDoc(qualRef);

    if (storagePath && firebaseStorage) {
      try {
        await deleteObject(ref(firebaseStorage, storagePath));
      } catch {
        // Ignore missing storage object cleanup errors
      }
    }
  },

  async saveSubjectMappings(
    userId: string,
    mappings: Array<Omit<TutorSubjectMapping, 'id' | 'tutorId'>>,
  ): Promise<TutorSubjectMapping[]> {
    const db = assertFirebaseDb();
    const record = await findTutorRecordByUserId(userId);
    if (!record) {
      throw new Error('Tutor profile not found for this account.');
    }

    const [curriculaSnap, gradesSnap, subjectsSnap, existingSnap] = await Promise.all([
      getDocs(collection(db, 'curricula')),
      getDocs(collection(db, 'grades')),
      getDocs(collection(db, 'subjects')),
      getDocs(
        query(collection(db, 'tutor_subject_mappings'), where('tutorId', '==', record.id)),
      ),
    ]);

    const curriculumIdsSet = new Set(curriculaSnap.docs.map((d) => d.id));
    const gradeById = new Map<string, GradeLevel>(
      gradesSnap.docs.map((d) => [d.id, d.data() as GradeLevel]),
    );
    const subjectById = new Map<string, Subject>(
      subjectsSnap.docs.map((d) => [d.id, d.data() as Subject]),
    );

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
      id: generateFirestoreId('tsm'),
      tutorId: record.id,
      ...row,
    }));

    const batch = writeBatch(db);
    for (const oldDoc of existingSnap.docs) {
      batch.delete(oldDoc.ref);
    }
    for (const m of nextMappings) {
      batch.set(doc(db, 'tutor_subject_mappings', m.id), {
        ...m,
        tutorUserId: userId,
      });
    }
    batch.update(doc(db, 'tutors', record.id), {
      curriculumIds: Array.from(new Set(nextMappings.map((m) => m.curriculumId))),
      subjectIds: Array.from(new Set(nextMappings.map((m) => m.subjectId))),
    });
    await batch.commit();

    return nextMappings;
  },

  async saveAvailabilitySlots(
    userId: string,
    slots: Array<Omit<TutorAvailabilitySlot, 'id' | 'tutorId'>>,
  ): Promise<TutorAvailabilitySlot[]> {
    const db = assertFirebaseDb();
    const record = await findTutorRecordByUserId(userId);
    if (!record) {
      throw new Error('Tutor profile not found for this account.');
    }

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

    const existingSnap = await getDocs(
      query(collection(db, 'tutor_availability'), where('tutorId', '==', record.id)),
    );

    const nextSlots: TutorAvailabilitySlot[] = slots.map((slot) => ({
      id: generateFirestoreId('avail'),
      tutorId: record.id,
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      endTime: slot.endTime,
      timezone: 'Africa/Addis_Ababa',
    }));

    const batch = writeBatch(db);
    for (const oldDoc of existingSnap.docs) {
      batch.delete(oldDoc.ref);
    }
    for (const slot of nextSlots) {
      batch.set(doc(db, 'tutor_availability', slot.id), {
        ...slot,
        tutorUserId: userId,
      });
    }
    await batch.commit();

    if (record.tutor.verificationStatus === 'VERIFIED') {
      await recomputeSingleTutorScoreByTutorUser(record.id, userId);
    }

    return nextSlots.sort(
      (a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime),
    );
  },

  async getTutorsForAdmin(
    statusFilter: TutorVerificationStatus | 'ALL' = 'ALL',
  ): Promise<TutorFullBundle[]> {
    const db = assertFirebaseDb();
    const orderWeight: Record<TutorVerificationStatus, number> = {
      PENDING: 0,
      REJECTED: 1,
      VERIFIED: 2,
    };

    const tutorsQuery =
      statusFilter === 'ALL'
        ? collection(db, 'tutors')
        : query(collection(db, 'tutors'), where('verificationStatus', '==', statusFilter));

    const [tutorsSnap, qualsSnap, mappingsSnap, availSnap, scoresSnap] = await Promise.all([
      getDocs(tutorsQuery),
      getDocs(collection(db, 'qualifications')),
      getDocs(collection(db, 'tutor_subject_mappings')),
      getDocs(collection(db, 'tutor_availability')),
      getDocs(collection(db, 'tutor_scores')),
    ]);

    const qualsByTutor = new Map<string, Qualification[]>();
    for (const d of qualsSnap.docs) {
      const q = toQualification(d.id, d.data());
      const arr = qualsByTutor.get(q.tutorId) ?? [];
      arr.push(q);
      qualsByTutor.set(q.tutorId, arr);
    }

    const mappingsByTutor = new Map<string, TutorSubjectMapping[]>();
    for (const d of mappingsSnap.docs) {
      const m = toTutorSubjectMapping(d.id, d.data());
      const arr = mappingsByTutor.get(m.tutorId) ?? [];
      arr.push(m);
      mappingsByTutor.set(m.tutorId, arr);
    }

    const availByTutor = new Map<string, TutorAvailabilitySlot[]>();
    for (const d of availSnap.docs) {
      const a = toTutorAvailabilitySlot(d.id, d.data());
      const arr = availByTutor.get(a.tutorId) ?? [];
      arr.push(a);
      availByTutor.set(a.tutorId, arr);
    }

    const scoreByTutor = new Map(scoresSnap.docs.map((d) => [d.id, toTutorScore(d.id, d.data())]));

    const sortedTutorDocs = tutorsSnap.docs.slice().sort((a, b) => {
      const sa = (a.data().verificationStatus ?? 'PENDING') as TutorVerificationStatus;
      const sb = (b.data().verificationStatus ?? 'PENDING') as TutorVerificationStatus;
      const weightDiff = orderWeight[sa] - orderWeight[sb];
      return weightDiff !== 0
        ? weightDiff
        : String(a.data().fullName ?? '').localeCompare(String(b.data().fullName ?? ''));
    });

    const contacts = await Promise.all(
      sortedTutorDocs.map((d) => getTutorPrivateContact(d.id)),
    );

    return sortedTutorDocs.map((d, idx) => ({
      tutor: toTutorProfile(d.id, d.data(), contacts[idx]),
      qualifications: qualsByTutor.get(d.id) ?? [],
      subjectMappings: mappingsByTutor.get(d.id) ?? [],
      availability: (availByTutor.get(d.id) ?? []).sort(
        (a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime),
      ),
      score: scoreByTutor.get(d.id) ?? null,
    }));
  },

  async verifyTutor(tutorId: string, adminUserId: string): Promise<TutorProfile> {
    const db = assertFirebaseDb();
    const adminName = await assertAdminUserFirestore(adminUserId);

    const tutorRef = doc(db, 'tutors', tutorId);
    const tutorSnap = await getDoc(tutorRef);
    if (!tutorSnap.exists()) {
      throw new Error('Tutor record not found.');
    }

    const tutorPublic = toPublicTutorProfile(tutorSnap.id, tutorSnap.data());
    const nowIso = new Date().toISOString();

    const qualsSnap = await getDocs(
      query(collection(db, 'qualifications'), where('tutorId', '==', tutorId)),
    );

    const verifiedCreds: VerifiedCredentialSummary[] = [];
    const batch = writeBatch(db);

    for (const qualDoc of qualsSnap.docs) {
      const q = toQualification(qualDoc.id, qualDoc.data());
      const verifiedAt = q.verifiedAt ?? nowIso;
      batch.update(qualDoc.ref, {
        verifiedBy: adminUserId,
        verifiedAt,
      });
      verifiedCreds.push({
        id: q.id,
        degreeTitle: q.degreeTitle,
        institution: q.institution,
        graduationYear: q.graduationYear,
        verifiedAt,
      });
    }

    batch.update(tutorRef, {
      verificationStatus: 'VERIFIED',
      rejectionReason: deleteField(),
      verifiedQualificationCount: verifiedCreds.length,
      verifiedCredentials: verifiedCreds,
    });

    await batch.commit();

    await Promise.all([
      pushNotificationDoc({
        userId: tutorPublic.userId,
        type: 'TUTOR_VERIFIED',
        title: 'Credentials Verified — Profile Live',
        body: 'An Administrator verified your academic credentials. Your profile is now live in parent discovery.',
        referenceId: tutorId,
        createdAt: nowIso,
      }),
      appendAuditLogDoc(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          actorName: adminName,
          action: 'TUTOR_VERIFIED',
          targetType: 'TUTOR',
          targetId: tutorId,
          summary: `Verified ${tutorPublic.fullName}'s credentials and enabled public discovery.`,
        },
        nowIso,
      ),
      recalculateAllTutorScoresInFirestore(),
    ]);

    const contact = await getTutorPrivateContact(tutorId);
    return {
      ...tutorPublic,
      verificationStatus: 'VERIFIED',
      rejectionReason: undefined,
      privateContact: contact ?? { phone: '', email: '' },
    };
  },

  async rejectTutor(tutorId: string, adminUserId: string, reason: string): Promise<TutorProfile> {
    const db = assertFirebaseDb();
    const adminName = await assertAdminUserFirestore(adminUserId);

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 10) {
      throw new Error('Please provide a clear rejection reason (at least 10 characters).');
    }

    const tutorRef = doc(db, 'tutors', tutorId);
    const tutorSnap = await getDoc(tutorRef);
    if (!tutorSnap.exists()) {
      throw new Error('Tutor record not found.');
    }

    const tutorPublic = toPublicTutorProfile(tutorSnap.id, tutorSnap.data());
    const nowIso = new Date().toISOString();

    await updateDoc(tutorRef, {
      verificationStatus: 'REJECTED',
      rejectionReason: trimmedReason,
    });

    await Promise.all([
      pushNotificationDoc({
        userId: tutorPublic.userId,
        type: 'TUTOR_REJECTED',
        title: 'Credential Review Action Required',
        body: `Verification feedback: ${trimmedReason}`,
        referenceId: tutorId,
        createdAt: nowIso,
      }),
      appendAuditLogDoc(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          actorName: adminName,
          action: 'TUTOR_REJECTED',
          targetType: 'TUTOR',
          targetId: tutorId,
          summary: `Rejected ${tutorPublic.fullName}'s verification request: ${trimmedReason}`,
        },
        nowIso,
      ),
      recalculateAllTutorScoresInFirestore(),
    ]);

    const contact = await getTutorPrivateContact(tutorId);
    return {
      ...tutorPublic,
      verificationStatus: 'REJECTED',
      rejectionReason: trimmedReason,
      privateContact: contact ?? { phone: '', email: '' },
    };
  },

  async searchVerifiedTutors(
    filters: TutorSearchFilters,
    parentUserId?: string,
  ): Promise<TutorDiscoveryItem[]> {
    const db = assertFirebaseDb();

    const [
      { verifiedTutors, scoreByTutorId },
      tutorsRawSnap,
      mappingsSnap,
      availSnap,
      curriculaSnap,
      gradesSnap,
      subjectsSnap,
      parent,
      parentStudentsSnap,
    ] = await Promise.all([
      fetchRankedTutorScores(),
      getDocs(query(collection(db, 'tutors'), where('verificationStatus', '==', 'VERIFIED'))),
      getDocs(collection(db, 'tutor_subject_mappings')),
      getDocs(collection(db, 'tutor_availability')),
      getDocs(collection(db, 'curricula')),
      getDocs(collection(db, 'grades')),
      getDocs(collection(db, 'subjects')),
      parentUserId ? findParentByUserId(parentUserId) : Promise.resolve(null),
      parentUserId
        ? getDocs(query(collection(db, 'students'), where('parentUserId', '==', parentUserId)))
        : Promise.resolve(null),
    ]);

    const verifiedQualCountByTutor = new Map<string, number>();
    for (const d of tutorsRawSnap.docs) {
      const data = d.data();
      const count =
        typeof data.verifiedQualificationCount === 'number'
          ? data.verifiedQualificationCount
          : Array.isArray(data.verifiedCredentials)
            ? data.verifiedCredentials.length
            : 0;
      verifiedQualCountByTutor.set(d.id, count);
    }

    let selectedChild: StudentProfile | null = null;
    if (filters.childId && parent && parentStudentsSnap) {
      const matched = parentStudentsSnap.docs.find(
        (d) => d.id === filters.childId && String(d.data().parentId ?? '') === parent.id,
      );
      if (matched) {
        selectedChild = toStudentProfile(matched.id, matched.data());
      }
    }

    const curriculumById = new Map<string, Curriculum>(
      curriculaSnap.docs.map((d) => [d.id, { id: d.id, ...(d.data() as Omit<Curriculum, 'id'>) }]),
    );
    const gradeById = new Map<string, GradeLevel>(
      gradesSnap.docs.map((d) => [d.id, { id: d.id, ...(d.data() as Omit<GradeLevel, 'id'>) }]),
    );
    const gradeSortById = new Map<string, number>();
    gradeById.forEach((g, id) => gradeSortById.set(id, g.sortOrder));

    const subjectById = new Map<string, Subject>(
      subjectsSnap.docs.map((d) => [d.id, { id: d.id, ...(d.data() as Omit<Subject, 'id'>) }]),
    );

    const mappingsByTutor = new Map<string, TutorSubjectMapping[]>();
    for (const d of mappingsSnap.docs) {
      const m = toTutorSubjectMapping(d.id, d.data());
      const arr = mappingsByTutor.get(m.tutorId) ?? [];
      arr.push(m);
      mappingsByTutor.set(m.tutorId, arr);
    }

    const availByTutor = new Map<string, TutorAvailabilitySlot[]>();
    for (const d of availSnap.docs) {
      const a = toTutorAvailabilitySlot(d.id, d.data());
      const arr = availByTutor.get(a.tutorId) ?? [];
      arr.push(a);
      availByTutor.set(a.tutorId, arr);
    }

    const selectedGrade = filters.gradeId ? gradeById.get(filters.gradeId) ?? null : null;
    const normalizedQuery = filters.searchQuery?.trim().toLowerCase() ?? '';
    const results: TutorDiscoveryItem[] = [];

    for (const tutor of verifiedTutors) {
      const mappings = mappingsByTutor.get(tutor.id) ?? [];
      const availability = (availByTutor.get(tutor.id) ?? [])
        .slice()
        .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
      const score = scoreByTutorId.get(tutor.id) ?? null;
      const verifiedQualificationCount = verifiedQualCountByTutor.get(tutor.id) ?? 0;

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
        if (!haystack.includes(normalizedQuery)) continue;
      }

      if (
        filters.curriculumId &&
        !tutor.curriculumIds.includes(filters.curriculumId) &&
        !mappings.some((m) => m.curriculumId === filters.curriculumId)
      ) {
        continue;
      }

      if (selectedGrade) {
        const hasGradeMatch = mappings.some(
          (m) =>
            mappingCoversGrade(m, selectedGrade.id, gradeSortById, selectedGrade.curriculumId) &&
            (!filters.subjectId || m.subjectId === filters.subjectId),
        );
        if (!hasGradeMatch) continue;
      } else if (filters.subjectId) {
        const hasSubjectMatch =
          mappings.some(
            (m) =>
              m.subjectId === filters.subjectId &&
              (!filters.curriculumId || m.curriculumId === filters.curriculumId),
          ) || tutor.subjectIds.includes(filters.subjectId);
        if (!hasSubjectMatch) continue;
      }

      if (filters.deliveryMode && filters.deliveryMode !== 'ALL') {
        if (filters.deliveryMode === 'PHYSICAL') {
          if (tutor.deliveryMode !== 'PHYSICAL' && tutor.deliveryMode !== 'BOTH') continue;
        } else if (filters.deliveryMode === 'ONLINE') {
          if (tutor.deliveryMode !== 'ONLINE' && tutor.deliveryMode !== 'BOTH') continue;
        } else if (filters.deliveryMode === 'BOTH') {
          if (tutor.deliveryMode !== 'BOTH') continue;
        }
      }

      if (filters.subCity && !tutor.serviceAreas.includes(filters.subCity)) {
        continue;
      }

      if (
        filters.maxHourlyRateEtb !== undefined &&
        tutor.hourlyRateEtb > filters.maxHourlyRateEtb
      ) {
        continue;
      }

      if (
        filters.minYearsExperience !== undefined &&
        tutor.yearsExperience < filters.minYearsExperience
      ) {
        continue;
      }

      if (
        filters.dayOfWeek !== undefined &&
        !availability.some((slot) => slot.dayOfWeek === filters.dayOfWeek)
      ) {
        continue;
      }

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
      if (matchesCurriculum) fitPoints += 15;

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
      if (matchesGrade) fitPoints += 10;

      const matchesSubCity = Boolean(targetSubCity && tutor.serviceAreas.includes(targetSubCity));
      if (matchesSubCity) fitPoints += 10;

      const matchScore = Math.min(100, Math.round(perfPoints + fitPoints));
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
        const childCurr = curriculumById.get(selectedChild.curriculumId);
        if (childCurr) matchReasons.push(`Aligned with ${childCurr.code}`);
      }

      if (matchesSubCity && targetSubCity) matchReasons.push(`Serves ${targetSubCity}`);
      if (score && score.rankPosition <= 3) {
        matchReasons.push(`Rank #${score.rankPosition} Verified`);
      } else if (tutor.isNewTutor) {
        matchReasons.push('New Verified Tutor');
      }

      results.push({
        tutor,
        score: score ? { ...score, componentScores: { ...score.componentScores } } : null,
        subjectMappings: mappings,
        availability,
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
    const db = assertFirebaseDb();
    const tutorSnap = await getDoc(doc(db, 'tutors', tutorId));
    if (!tutorSnap.exists()) {
      return null;
    }
    const data = tutorSnap.data();
    const tutor = toPublicTutorProfile(tutorSnap.id, data);
    if (tutor.verificationStatus !== 'VERIFIED') {
      return null;
    }

    const [mappingsSnap, availSnap, rankedData, accessSnap] = await Promise.all([
      getDocs(query(collection(db, 'tutor_subject_mappings'), where('tutorId', '==', tutorId))),
      getDocs(query(collection(db, 'tutor_availability'), where('tutorId', '==', tutorId))),
      fetchRankedTutorScores(),
      parentUserId
        ? getDoc(doc(db, 'booking_access', `${parentUserId}_${tutorId}`)).catch(() => null)
        : Promise.resolve(null),
    ]);

    const hasAcceptedBooking = Boolean(accessSnap && accessSnap.exists());
    const unlockedContact = hasAcceptedBooking ? await getTutorPrivateContact(tutorId) : null;

    const verifiedCredentials: TutorPublicDetail['verifiedCredentials'] = Array.isArray(
      data.verifiedCredentials,
    )
      ? (data.verifiedCredentials as VerifiedCredentialSummary[]).map((c) => ({
          id: String(c.id),
          degreeTitle: String(c.degreeTitle),
          institution: String(c.institution),
          graduationYear: Number(c.graduationYear),
          verifiedAt: c.verifiedAt ? String(c.verifiedAt) : undefined,
        }))
      : [];

    const score = rankedData.scoreByTutorId.get(tutorId) ?? null;

    return {
      tutor,
      score: score ? { ...score, componentScores: { ...score.componentScores } } : null,
      subjectMappings: mappingsSnap.docs.map((d) => toTutorSubjectMapping(d.id, d.data())),
      availability: availSnap.docs
        .map((d) => toTutorAvailabilitySlot(d.id, d.data()))
        .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime)),
      verifiedCredentials,
      hasAcceptedBooking,
      unlockedContact,
    };
  },
};
