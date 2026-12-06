import { deleteApp } from 'firebase/app';
import { createUserWithEmailAndPassword, signOut, updateProfile } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEMO_PASSWORD } from '@/data/seedMockData';
import { assertFirebaseDb, createSecondaryAuthClient } from '@/lib/firebase';
import type {
  IStudentService,
  StudentFormPayload,
  StudentWithAccountInfo,
} from '@/services/interfaces/studentService';
import type { StudentProfile, User } from '@/types/domain';
import {
  findParentByUserId,
  generateFirestoreId,
  getSystemConfigDoc,
  stripUndefined,
  toBooking,
  toStudentProfile,
  toUser,
} from './firebaseHelpers';

function slugifyName(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return slug || 'student';
}

async function validateStudentPayloadFirestore(payload: StudentFormPayload): Promise<void> {
  if (payload.fullName.trim().length < 2) {
    throw new Error('Student full name must be at least 2 characters long.');
  }
  if (!payload.dateOfBirth.trim()) {
    throw new Error("Please enter your child's date of birth.");
  }

  const db = assertFirebaseDb();
  const [currSnap, gradeSnap, sysConfig] = await Promise.all([
    payload.curriculumId ? getDoc(doc(db, 'curricula', payload.curriculumId)) : Promise.resolve(null),
    payload.gradeId ? getDoc(doc(db, 'grades', payload.gradeId)) : Promise.resolve(null),
    getSystemConfigDoc(),
  ]);

  if (!currSnap || !currSnap.exists()) {
    throw new Error('Please select a valid curriculum.');
  }
  if (
    !gradeSnap ||
    !gradeSnap.exists() ||
    String(gradeSnap.data().curriculumId ?? '') !== payload.curriculumId
  ) {
    throw new Error('Please select a valid grade stage for the chosen curriculum.');
  }
  if (!payload.requiredSubjectIds || payload.requiredSubjectIds.length === 0) {
    throw new Error('Please select at least one required subject.');
  }
  if (payload.enableStudentLogin && !sysConfig.allowIndependentStudentLogin) {
    throw new Error('Supervised student logins are currently disabled by platform policy.');
  }
}

async function provisionStudentAuthAccount(
  fullName: string,
  explicitEmail: string | undefined,
): Promise<{ uid: string; email: string }> {
  const { app, auth } = createSecondaryAuthClient(generateFirestoreId('sec'));
  const baseSlug = slugifyName(fullName);

  try {
    if (explicitEmail) {
      try {
        const cred = await createUserWithEmailAndPassword(auth, explicitEmail, DEMO_PASSWORD);
        await updateProfile(cred.user, { displayName: fullName });
        return { uid: cred.user.uid, email: explicitEmail };
      } catch (err) {
        if (
          err &&
          typeof err === 'object' &&
          'code' in err &&
          (err as { code?: string }).code === 'auth/email-already-in-use'
        ) {
          throw new Error('That student email address is already used by another account.');
        }
        throw err instanceof Error ? err : new Error('Unable to create supervised student login.');
      }
    }

    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const candidate =
        attempt === 1
          ? `${baseSlug}.student@demo.et`
          : `${baseSlug}.student${attempt}@demo.et`;
      try {
        const cred = await createUserWithEmailAndPassword(auth, candidate, DEMO_PASSWORD);
        await updateProfile(cred.user, { displayName: fullName });
        return { uid: cred.user.uid, email: candidate };
      } catch (err) {
        if (
          err &&
          typeof err === 'object' &&
          'code' in err &&
          (err as { code?: string }).code === 'auth/email-already-in-use'
        ) {
          continue;
        }
        throw err instanceof Error ? err : new Error('Unable to create supervised student login.');
      }
    }

    const fallbackEmail = `${baseSlug}.${Date.now().toString(36)}@demo.et`;
    const cred = await createUserWithEmailAndPassword(auth, fallbackEmail, DEMO_PASSWORD);
    await updateProfile(cred.user, { displayName: fullName });
    return { uid: cred.user.uid, email: fallbackEmail };
  } finally {
    try {
      await signOut(auth);
    } catch {
      // Ignore signOut cleanup errors
    }
    try {
      await deleteApp(app);
    } catch {
      // Ignore secondary app cleanup errors
    }
  }
}

async function resolveStudentAccountInfo(
  student: StudentProfile,
  inviteEmail?: string | null,
): Promise<StudentWithAccountInfo> {
  if (!student.userId) {
    return { student, studentLoginEmail: null };
  }
  if (inviteEmail) {
    return { student, studentLoginEmail: inviteEmail };
  }
  const db = assertFirebaseDb();
  try {
    const userSnap = await getDoc(doc(db, 'users', student.userId));
    if (userSnap.exists()) {
      return { student, studentLoginEmail: String(userSnap.data().email ?? '') || null };
    }
  } catch {
    // Ignore fallback lookup errors
  }
  return { student, studentLoginEmail: null };
}

export const firebaseStudentService: IStudentService = {
  async getStudentsByParentUserId(parentUserId: string): Promise<StudentWithAccountInfo[]> {
    const db = assertFirebaseDb();
    const parent = await findParentByUserId(parentUserId);
    if (!parent) {
      throw new Error('Parent profile not found for this account.');
    }

    const snap = await getDocs(
      query(collection(db, 'students'), where('parentUserId', '==', parentUserId)),
    );

    const students = snap.docs
      .map((d) => ({
        student: toStudentProfile(d.id, d.data()),
        inviteEmail: d.data().studentInviteEmail ? String(d.data().studentInviteEmail) : null,
      }))
      .filter((item) => item.student.parentId === parent.id);

    return Promise.all(
      students.map((item) => resolveStudentAccountInfo(item.student, item.inviteEmail)),
    );
  },

  async createStudent(
    parentUserId: string,
    payload: StudentFormPayload,
  ): Promise<StudentWithAccountInfo> {
    const db = assertFirebaseDb();
    const parent = await findParentByUserId(parentUserId);
    if (!parent) {
      throw new Error('Parent profile not found for this account.');
    }

    await validateStudentPayloadFirestore(payload);

    const parentUserSnap = await getDoc(doc(db, 'users', parentUserId));
    const parentUser = parentUserSnap.exists()
      ? toUser(parentUserSnap.id, parentUserSnap.data())
      : null;

    const trimmedName = payload.fullName.trim();
    const nowIso = new Date().toISOString();

    let linkedUserId: string | null = null;
    let studentLoginEmail: string | null = null;

    if (payload.enableStudentLogin) {
      const explicitEmail = payload.studentEmail?.trim().toLowerCase();
      if (explicitEmail && !explicitEmail.includes('@')) {
        throw new Error('Please enter a valid student login email address.');
      }
      const provisioned = await provisionStudentAuthAccount(trimmedName, explicitEmail);
      linkedUserId = provisioned.uid;
      studentLoginEmail = provisioned.email;
    }

    const studentId = generateFirestoreId('stu');
    const newStudent: StudentProfile = {
      id: studentId,
      parentId: parent.id,
      userId: linkedUserId,
      fullName: trimmedName,
      dateOfBirth: payload.dateOfBirth,
      educationLevel: payload.educationLevel,
      curriculumId: payload.curriculumId,
      gradeId: payload.gradeId,
      schoolName: payload.schoolName?.trim() || undefined,
      requiredSubjectIds: Array.from(new Set(payload.requiredSubjectIds)),
      learningNeeds:
        payload.learningNeeds.trim() ||
        'General academic reinforcement and structured study habits.',
    };

    const batch = writeBatch(db);
    if (linkedUserId && studentLoginEmail) {
      const studentUserDoc: User & { parentUserId: string } = {
        id: linkedUserId,
        email: studentLoginEmail,
        phone: parentUser?.phone ?? '+251 900 000 000',
        role: 'STUDENT',
        status: 'ACTIVE',
        fullName: trimmedName,
        createdAt: nowIso,
        parentUserId,
      };
      batch.set(doc(db, 'users', linkedUserId), stripUndefined(studentUserDoc));
    }

    batch.set(
      doc(db, 'students', studentId),
      stripUndefined({
        ...newStudent,
        parentUserId,
        studentInviteEmail: studentLoginEmail ?? undefined,
        assignedTutorUserIds: [],
      }),
    );

    await batch.commit();
    return {
      student: newStudent,
      studentLoginEmail,
    };
  },

  async updateStudent(
    parentUserId: string,
    studentId: string,
    payload: StudentFormPayload,
  ): Promise<StudentWithAccountInfo> {
    const db = assertFirebaseDb();
    const parent = await findParentByUserId(parentUserId);
    if (!parent) {
      throw new Error('Parent profile not found for this account.');
    }

    const studentRef = doc(db, 'students', studentId);
    const studentSnap = await getDoc(studentRef);
    if (!studentSnap.exists()) {
      throw new Error('Student profile not found.');
    }

    const rawData = studentSnap.data();
    const current = toStudentProfile(studentSnap.id, rawData);
    if (current.parentId !== parent.id) {
      throw new Error('You do not have permission to edit this student profile.');
    }

    await validateStudentPayloadFirestore(payload);

    const parentUserSnap = await getDoc(doc(db, 'users', parentUserId));
    const parentUser = parentUserSnap.exists()
      ? toUser(parentUserSnap.id, parentUserSnap.data())
      : null;

    const trimmedName = payload.fullName.trim();
    const explicitEmail = payload.studentEmail?.trim().toLowerCase();
    if (payload.enableStudentLogin && explicitEmail && !explicitEmail.includes('@')) {
      throw new Error('Please enter a valid student login email address.');
    }

    const batch = writeBatch(db);
    let nextUserId: string | null = current.userId;
    let nextEmail: string | null = rawData.studentInviteEmail
      ? String(rawData.studentInviteEmail)
      : null;
    let lastLinkedUserId: string | undefined = rawData.lastLinkedUserId
      ? String(rawData.lastLinkedUserId)
      : undefined;

    if (payload.enableStudentLogin && current.userId === null) {
      // Check if reactivating a previously disabled supervised account with same email
      let reactivated = false;
      if (lastLinkedUserId) {
        const prevUserSnap = await getDoc(doc(db, 'users', lastLinkedUserId));
        if (prevUserSnap.exists()) {
          const prevEmail = String(prevUserSnap.data().email ?? '').toLowerCase();
          if (!explicitEmail || explicitEmail === prevEmail) {
            batch.update(doc(db, 'users', lastLinkedUserId), {
              status: 'ACTIVE',
              fullName: trimmedName,
            });
            nextUserId = lastLinkedUserId;
            nextEmail = prevEmail;
            reactivated = true;
          }
        }
      }

      if (!reactivated) {
        const provisioned = await provisionStudentAuthAccount(trimmedName, explicitEmail);
        nextUserId = provisioned.uid;
        nextEmail = provisioned.email;
        batch.set(
          doc(db, 'users', provisioned.uid),
          stripUndefined({
            id: provisioned.uid,
            email: provisioned.email,
            phone: parentUser?.phone ?? '+251 900 000 000',
            role: 'STUDENT',
            status: 'ACTIVE',
            fullName: trimmedName,
            createdAt: new Date().toISOString(),
            parentUserId,
          }),
        );
      }
    } else if (payload.enableStudentLogin && current.userId !== null) {
      const linkedSnap = await getDoc(doc(db, 'users', current.userId));
      const existingEmail = linkedSnap.exists()
        ? String(linkedSnap.data().email ?? '').toLowerCase()
        : '';

      if (explicitEmail && explicitEmail !== existingEmail) {
        // Provision fresh Auth user for new email and suspend previous user doc
        const provisioned = await provisionStudentAuthAccount(trimmedName, explicitEmail);
        batch.update(doc(db, 'users', current.userId), { status: 'SUSPENDED' });
        batch.set(
          doc(db, 'users', provisioned.uid),
          stripUndefined({
            id: provisioned.uid,
            email: provisioned.email,
            phone: parentUser?.phone ?? '+251 900 000 000',
            role: 'STUDENT',
            status: 'ACTIVE',
            fullName: trimmedName,
            createdAt: new Date().toISOString(),
            parentUserId,
          }),
        );
        nextUserId = provisioned.uid;
        nextEmail = provisioned.email;
      } else {
        if (linkedSnap.exists()) {
          batch.update(doc(db, 'users', current.userId), {
            fullName: trimmedName,
            status: 'ACTIVE',
          });
          nextEmail = existingEmail || nextEmail;
        }
      }
    } else if (!payload.enableStudentLogin && current.userId !== null) {
      batch.update(doc(db, 'users', current.userId), { status: 'SUSPENDED' });
      lastLinkedUserId = current.userId;
      nextUserId = null;
    }

    const updatedStudent: StudentProfile = {
      ...current,
      userId: nextUserId,
      fullName: trimmedName,
      dateOfBirth: payload.dateOfBirth,
      educationLevel: payload.educationLevel,
      curriculumId: payload.curriculumId,
      gradeId: payload.gradeId,
      schoolName: payload.schoolName?.trim() || undefined,
      requiredSubjectIds: Array.from(new Set(payload.requiredSubjectIds)),
      learningNeeds:
        payload.learningNeeds.trim() ||
        'General academic reinforcement and structured study habits.',
    };

    batch.set(
      studentRef,
      stripUndefined({
        ...updatedStudent,
        parentUserId,
        studentInviteEmail: nextEmail ?? undefined,
        lastLinkedUserId,
        assignedTutorUserIds: Array.isArray(rawData.assignedTutorUserIds)
          ? rawData.assignedTutorUserIds
          : [],
      }),
    );

    await batch.commit();
    return {
      student: updatedStudent,
      studentLoginEmail: nextUserId ? nextEmail : null,
    };
  },

  async deleteStudent(parentUserId: string, studentId: string): Promise<void> {
    const db = assertFirebaseDb();
    const parent = await findParentByUserId(parentUserId);
    if (!parent) {
      throw new Error('Parent profile not found for this account.');
    }

    const studentRef = doc(db, 'students', studentId);
    const studentSnap = await getDoc(studentRef);
    if (!studentSnap.exists()) {
      throw new Error('Student profile not found.');
    }

    const student = toStudentProfile(studentSnap.id, studentSnap.data());
    if (student.parentId !== parent.id) {
      throw new Error('You do not have permission to delete this student profile.');
    }

    const bookingsSnap = await getDocs(
      query(collection(db, 'bookings'), where('parentUserId', '==', parentUserId)),
    );
    const hasBlockingBooking = bookingsSnap.docs
      .map((d) => toBooking(d.id, d.data()))
      .some(
        (b) =>
          b.studentId === studentId &&
          (b.status === 'ACTIVE' || b.status === 'REQUESTED' || b.status === 'ACCEPTED'),
      );

    if (hasBlockingBooking) {
      throw new Error(
        `Cannot remove ${student.fullName} because an active or pending tutoring booking is linked to this profile.`,
      );
    }

    const batch = writeBatch(db);
    if (student.userId) {
      batch.update(doc(db, 'users', student.userId), { status: 'SUSPENDED' });
    }
    batch.delete(studentRef);
    await batch.commit();
  },
};
