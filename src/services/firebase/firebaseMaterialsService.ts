import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { assertFirebaseDb } from '@/lib/firebase';
import type {
  CreateMaterialPayload,
  IMaterialsService,
} from '@/services/interfaces/materialsService';
import type { LearningMaterial } from '@/types/domain';
import {
  findStudentByUserId,
  findTutorRecordByUserId,
  generateFirestoreId,
  pushNotificationDoc,
  stripUndefined,
  toBooking,
  toLearningMaterial,
} from './firebaseHelpers';

export const firebaseMaterialsService: IMaterialsService = {
  async getMaterialsForTutor(tutorUserId: string): Promise<LearningMaterial[]> {
    const db = assertFirebaseDb();
    const tutorRecord = await findTutorRecordByUserId(tutorUserId);
    if (!tutorRecord) {
      return [];
    }

    const snap = await getDocs(
      query(collection(db, 'learning_materials'), where('tutorUserId', '==', tutorUserId)),
    );
    return snap.docs
      .map((d) => toLearningMaterial(d.id, d.data()))
      .filter((m) => m.tutorId === tutorRecord.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async getMaterialsForStudent(studentUserId: string): Promise<LearningMaterial[]> {
    const db = assertFirebaseDb();
    const found = await findStudentByUserId(studentUserId);
    if (!found) {
      return [];
    }

    const snap = await getDocs(
      query(collection(db, 'learning_materials'), where('studentUserId', '==', studentUserId)),
    );
    return snap.docs
      .map((d) => toLearningMaterial(d.id, d.data()))
      .filter((m) => m.studentId === found.student.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async createMaterial(
    tutorUserId: string,
    payload: CreateMaterialPayload,
  ): Promise<LearningMaterial> {
    const db = assertFirebaseDb();
    const tutorRecord = await findTutorRecordByUserId(tutorUserId);
    if (!tutorRecord) {
      throw new Error('Tutor profile not found.');
    }

    const bookingSnap = await getDoc(doc(db, 'bookings', payload.bookingId));
    if (!bookingSnap.exists()) {
      throw new Error('Selected booking could not be found for this tutor.');
    }
    const bookingRaw = bookingSnap.data();
    const booking = toBooking(bookingSnap.id, bookingRaw);
    if (booking.tutorId !== tutorRecord.id) {
      throw new Error('Selected booking could not be found for this tutor.');
    }
    if (booking.status !== 'ACCEPTED' && booking.status !== 'ACTIVE') {
      throw new Error('Learning materials can only be shared on accepted or active bookings.');
    }

    const title = payload.title.trim();
    const description = payload.description.trim();
    const resourceLabel = payload.resourceLabel.trim();

    if (title.length < 3) {
      throw new Error('Material title must be at least 3 characters.');
    }
    if (description.length < 5) {
      throw new Error('Please provide a brief study note or instructions (at least 5 characters).');
    }
    if (!resourceLabel) {
      throw new Error('Please specify a file name or study resource URL.');
    }

    const studentSnap = await getDoc(doc(db, 'students', booking.studentId));
    const studentName = studentSnap.exists()
      ? String(studentSnap.data().fullName ?? 'Student')
      : 'Student';
    const studentUserId =
      studentSnap.exists() && studentSnap.data().userId
        ? String(studentSnap.data().userId)
        : bookingRaw.studentUserId
          ? String(bookingRaw.studentUserId)
          : null;
    const parentUserId = String(bookingRaw.parentUserId ?? '');

    const nowIso = new Date().toISOString();
    const materialId = generateFirestoreId('mat');
    const material: LearningMaterial = {
      id: materialId,
      bookingId: booking.id,
      studentId: booking.studentId,
      tutorId: tutorRecord.id,
      title,
      type: payload.type,
      description,
      resourceLabel,
      dueDate: payload.dueDate?.trim() || undefined,
      completedByStudent: false,
      createdAt: nowIso,
    };

    await setDoc(
      doc(db, 'learning_materials', materialId),
      stripUndefined({
        ...material,
        parentUserId,
        tutorUserId,
        studentUserId,
      }),
    );

    const notifs: Promise<unknown>[] = [];
    if (studentUserId) {
      notifs.push(
        pushNotificationDoc({
          userId: studentUserId,
          type: 'NEW_LEARNING_MATERIAL',
          title: `New Study Material: ${title}`,
          body: `${tutorRecord.tutor.fullName} shared a ${payload.type.replace(/_/g, ' ').toLowerCase()} (${resourceLabel}).`,
          referenceId: material.id,
          createdAt: nowIso,
        }),
      );
    }
    if (parentUserId) {
      notifs.push(
        pushNotificationDoc({
          userId: parentUserId,
          type: 'NEW_LEARNING_MATERIAL',
          title: `Material Shared for ${studentName}`,
          body: `${tutorRecord.tutor.fullName} shared "${title}" (${resourceLabel}).`,
          referenceId: material.id,
          createdAt: nowIso,
        }),
      );
    }

    await Promise.all(notifs);
    return material;
  },

  async toggleMaterialCompleted(
    materialId: string,
    studentUserId: string,
  ): Promise<LearningMaterial> {
    const db = assertFirebaseDb();
    const found = await findStudentByUserId(studentUserId);
    if (!found) {
      throw new Error('Student profile not found.');
    }

    const ref = doc(db, 'learning_materials', materialId);
    const snap = await getDoc(ref);
    if (!snap.exists() || String(snap.data().studentId ?? '') !== found.student.id) {
      throw new Error('Learning material not found for your account.');
    }

    const material = toLearningMaterial(snap.id, snap.data());
    const nextCompleted = !material.completedByStudent;
    await updateDoc(ref, { completedByStudent: nextCompleted });
    return { ...material, completedByStudent: nextCompleted };
  },

  async deleteMaterial(materialId: string, tutorUserId: string): Promise<void> {
    const db = assertFirebaseDb();
    const tutorRecord = await findTutorRecordByUserId(tutorUserId);
    if (!tutorRecord) {
      throw new Error('Tutor profile not found.');
    }

    const ref = doc(db, 'learning_materials', materialId);
    const snap = await getDoc(ref);
    if (!snap.exists() || String(snap.data().tutorId ?? '') !== tutorRecord.id) {
      throw new Error('Learning material not found.');
    }

    await deleteDoc(ref);
  },
};
