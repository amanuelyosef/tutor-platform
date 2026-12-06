import fs from 'node:fs';
import path from 'node:path';
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { DEFAULT_SYSTEM_CONFIG } from '../src/config/policyDefaults';
import { SEED_CURRICULA, SEED_GRADES, SEED_SUBJECTS } from '../src/data/seedCurricula';
import { SEED_ADDIS_ABABA_LOCATIONS } from '../src/data/seedLocations';
import type { User } from '../src/types/domain';

function loadEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function parseFlags(argv: string[]) {
  const flags = new Set(argv.slice(2));
  return {
    useEmulator:
      flags.has('--emulator') ||
      Boolean(process.env.FIRESTORE_EMULATOR_HOST) ||
      Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST) ||
      process.env.VITE_USE_FIREBASE_EMULATORS === 'true',
    force: flags.has('--force'),
    withDemo: flags.has('--with-demo'),
  };
}

function stripUndefined<T extends Record<string, unknown>>(input: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

async function main() {
  loadEnvFile(path.resolve(process.cwd(), '.env.local'));
  const { useEmulator, force, withDemo } = parseFlags(process.argv);

  const projectId =
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    'tutoring-platform-a226d';

  if (useEmulator) {
    process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
    process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
    process.env.FIREBASE_STORAGE_EMULATOR_HOST ||= '127.0.0.1:9199';
  }

  if (getApps().length === 0) {
    if (useEmulator) {
      initializeApp({ projectId });
    } else {
      initializeApp({
        projectId,
        credential: applicationDefault(),
      });
    }
  }

  const db = getFirestore();
  const auth = getAuth();
  const nowIso = new Date().toISOString();

  console.log(
    `[seedFirestore] Target project=${projectId} mode=${useEmulator ? 'EMULATOR' : 'LIVE'} force=${force}`,
  );

  // 1. Curricula, Grades, Subjects (idempotent: create if missing, or overwrite with --force)
  let createdTaxonomyCount = 0;
  for (const curr of SEED_CURRICULA) {
    const ref = db.collection('curricula').doc(curr.id);
    const snap = await ref.get();
    if (!snap.exists || force) {
      await ref.set(curr, { merge: true });
      createdTaxonomyCount += 1;
    }
  }
  for (const grade of SEED_GRADES) {
    const ref = db.collection('grades').doc(grade.id);
    const snap = await ref.get();
    if (!snap.exists || force) {
      await ref.set(grade, { merge: true });
      createdTaxonomyCount += 1;
    }
  }
  for (const subject of SEED_SUBJECTS) {
    const ref = db.collection('subjects').doc(subject.id);
    const snap = await ref.get();
    if (!snap.exists || force) {
      await ref.set(subject, { merge: true });
      createdTaxonomyCount += 1;
    }
  }
  console.log(
    `[seedFirestore] Taxonomy ready (${SEED_CURRICULA.length} curricula, ${SEED_GRADES.length} grades, ${SEED_SUBJECTS.length} subjects; ${createdTaxonomyCount} written).`,
  );

  // 2. Addis Ababa Locations
  const locationsRef = db.collection('metadata').doc('locations');
  const locationsSnap = await locationsRef.get();
  if (!locationsSnap.exists || force) {
    await locationsRef.set({
      items: SEED_ADDIS_ABABA_LOCATIONS,
      updatedAt: nowIso,
    });
    console.log(
      `[seedFirestore] Seeded metadata/locations (${SEED_ADDIS_ABABA_LOCATIONS.length} sub-cities).`,
    );
  } else {
    console.log('[seedFirestore] metadata/locations already exists (skipped; pass --force to overwrite).');
  }

  // 3. System Configs Default
  const configRef = db.collection('system_configs').doc('default');
  const configSnap = await configRef.get();
  if (!configSnap.exists || force) {
    await configRef.set({
      ...DEFAULT_SYSTEM_CONFIG,
      updatedAt: nowIso,
    });
    console.log('[seedFirestore] Seeded system_configs/default.');
  } else {
    console.log('[seedFirestore] system_configs/default already exists (skipped; pass --force to overwrite).');
  }

  // 4. Initial Admin Account
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@demo.et').trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Password123!';
  const adminName = process.env.SEED_ADMIN_NAME || 'Tigist Bekele';
  const adminPhone = process.env.SEED_ADMIN_PHONE || '+251 911 000 001';

  let adminUid: string;
  try {
    const existingAuthUser = await auth.getUserByEmail(adminEmail);
    adminUid = existingAuthUser.uid;
    console.log(`[seedFirestore] Auth user for Admin ${adminEmail} already exists (uid=${adminUid}).`);
  } catch {
    const createdAuthUser = await auth.createUser({
      email: adminEmail,
      password: adminPassword,
      displayName: adminName,
      emailVerified: true,
    });
    adminUid = createdAuthUser.uid;
    console.log(`[seedFirestore] Created Auth user for Admin ${adminEmail} (uid=${adminUid}).`);
  }

  await auth.setCustomUserClaims(adminUid, { role: 'ADMIN' });

  const adminUserRef = db.collection('users').doc(adminUid);
  const adminUserSnap = await adminUserRef.get();
  if (!adminUserSnap.exists || force) {
    const adminDoc: User = {
      id: adminUid,
      email: adminEmail,
      phone: adminPhone,
      role: 'ADMIN',
      status: 'ACTIVE',
      fullName: adminName,
      createdAt: adminUserSnap.exists ? (adminUserSnap.data()?.createdAt ?? nowIso) : nowIso,
    };
    await adminUserRef.set(adminDoc, { merge: true });
  }

  await db
    .collection('metadata')
    .doc('admin_recipients')
    .set(
      {
        adminUserIds: FieldValue.arrayUnion(adminUid),
        updatedAt: nowIso,
      },
      { merge: true },
    );
  console.log('[seedFirestore] Admin user document and metadata/admin_recipients ready.');

  // 5. Optional Demo Dataset (--with-demo) for local emulator testing
  if (withDemo) {
    const { createInitialMockState, DEMO_PASSWORD } = await import('../src/data/seedMockData');
    const mockState = createInitialMockState();
    const uidByMockUserId = new Map<string, string>();
    uidByMockUserId.set('usr_admin_tigist', adminUid);

    for (const user of mockState.users) {
      if (user.role === 'ADMIN') continue;
      let uid: string;
      try {
        const existing = await auth.getUserByEmail(user.email);
        uid = existing.uid;
      } catch {
        const created = await auth.createUser({
          email: user.email,
          password: DEMO_PASSWORD,
          displayName: user.fullName,
          emailVerified: true,
        });
        uid = created.uid;
      }
      await auth.setCustomUserClaims(uid, { role: user.role });
      uidByMockUserId.set(user.id, uid);
    }

    const parentUserUidByParentId = new Map<string, string>();
    for (const parent of mockState.parents) {
      const uid = uidByMockUserId.get(parent.userId) ?? parent.userId;
      parentUserUidByParentId.set(parent.id, uid);
      await db.collection('parents').doc(parent.id).set({ ...parent, userId: uid }, { merge: true });
    }

    for (const user of mockState.users) {
      if (user.role === 'ADMIN') continue;
      const uid = uidByMockUserId.get(user.id) ?? user.id;
      let extra: Record<string, unknown> = {};
      if (user.role === 'STUDENT') {
        const stu = mockState.students.find((s) => s.userId === user.id);
        const parentUid = stu ? parentUserUidByParentId.get(stu.parentId) : undefined;
        if (parentUid) {
          extra = { parentUserId: parentUid };
        }
      }
      await db
        .collection('users')
        .doc(uid)
        .set(stripUndefined({ ...user, id: uid, ...extra }), { merge: true });
    }

    const tutorUserUidByTutorId = new Map<string, string>();
    for (const tutor of mockState.tutors) {
      const tutorUid = uidByMockUserId.get(tutor.userId) ?? tutor.userId;
      tutorUserUidByTutorId.set(tutor.id, tutorUid);
      const { privateContact, ...publicFields } = tutor;
      const verifiedCreds = mockState.qualifications
        .filter((q) => q.tutorId === tutor.id && Boolean(q.verifiedBy || q.verifiedAt))
        .map((q) => ({
          id: q.id,
          degreeTitle: q.degreeTitle,
          institution: q.institution,
          graduationYear: q.graduationYear,
          verifiedAt: q.verifiedAt,
        }));
      await db
        .collection('tutors')
        .doc(tutor.id)
        .set(
          stripUndefined({
            ...publicFields,
            userId: tutorUid,
            verifiedQualificationCount: verifiedCreds.length,
            verifiedCredentials: verifiedCreds,
          }),
          { merge: true },
        );
      await db.collection('tutors').doc(tutor.id).collection('private').doc('contact').set(
        stripUndefined(privateContact),
        { merge: true },
      );
    }

    const studentUserUidByStudentId = new Map<string, string | null>();
    for (const student of mockState.students) {
      const parentUserId = parentUserUidByParentId.get(student.parentId) ?? '';
      const studentUserId = student.userId ? (uidByMockUserId.get(student.userId) ?? student.userId) : null;
      studentUserUidByStudentId.set(student.id, studentUserId);
      const assignedTutorUserIds = Array.from(
        new Set(
          mockState.bookings
            .filter((b) => b.studentId === student.id)
            .map((b) => tutorUserUidByTutorId.get(b.tutorId))
            .filter((id): id is string => Boolean(id)),
        ),
      );
      await db
        .collection('students')
        .doc(student.id)
        .set(
          stripUndefined({
            ...student,
            userId: studentUserId,
            parentUserId,
            assignedTutorUserIds,
          }),
          { merge: true },
        );
    }

    for (const qual of mockState.qualifications) {
      const tutorUserId = tutorUserUidByTutorId.get(qual.tutorId) ?? '';
      await db
        .collection('qualifications')
        .doc(qual.id)
        .set(stripUndefined({ ...qual, tutorUserId }), { merge: true });
    }

    for (const m of mockState.tutorSubjectMappings) {
      const tutorUserId = tutorUserUidByTutorId.get(m.tutorId) ?? '';
      await db
        .collection('tutor_subject_mappings')
        .doc(m.id)
        .set({ ...m, tutorUserId }, { merge: true });
    }

    for (const slot of mockState.tutorAvailability) {
      const tutorUserId = tutorUserUidByTutorId.get(slot.tutorId) ?? '';
      await db
        .collection('tutor_availability')
        .doc(slot.id)
        .set({ ...slot, tutorUserId }, { merge: true });
    }

    for (const score of mockState.tutorScores) {
      await db.collection('tutor_scores').doc(score.tutorId).set(score, { merge: true });
    }

    const bookingById = new Map(mockState.bookings.map((b) => [b.id, b]));
    for (const booking of mockState.bookings) {
      const parentUserId = parentUserUidByParentId.get(booking.parentId) ?? '';
      const tutorUserId = tutorUserUidByTutorId.get(booking.tutorId) ?? '';
      const studentUserId = studentUserUidByStudentId.get(booking.studentId) ?? null;
      const parent = mockState.parents.find((p) => p.id === booking.parentId);
      await db
        .collection('bookings')
        .doc(booking.id)
        .set(
          stripUndefined({
            ...booking,
            parentUserId,
            tutorUserId,
            studentUserId,
            parentName: parent?.fullName ?? 'Parent',
            parentSubCity: parent?.subCity ?? 'Bole',
          }),
          { merge: true },
        );

      if (
        booking.status === 'ACCEPTED' ||
        booking.status === 'ACTIVE' ||
        booking.status === 'COMPLETED'
      ) {
        await db
          .collection('booking_access')
          .doc(`${parentUserId}_${booking.tutorId}`)
          .set(
            {
              parentUserId,
              tutorId: booking.tutorId,
              tutorUserId,
              bookingId: booking.id,
              status: booking.status,
              unlockedAt: booking.createdAt,
            },
            { merge: true },
          );
      }
    }

    for (const lesson of mockState.lessons) {
      const booking = bookingById.get(lesson.bookingId);
      if (!booking) continue;
      await db
        .collection('lessons')
        .doc(lesson.id)
        .set(
          stripUndefined({
            ...lesson,
            tutorId: booking.tutorId,
            studentId: booking.studentId,
            parentUserId: parentUserUidByParentId.get(booking.parentId) ?? '',
            tutorUserId: tutorUserUidByTutorId.get(booking.tutorId) ?? '',
            studentUserId: studentUserUidByStudentId.get(booking.studentId) ?? null,
          }),
          { merge: true },
        );
    }

    for (const att of mockState.attendance) {
      const lesson = mockState.lessons.find((l) => l.id === att.lessonId);
      const booking = lesson ? bookingById.get(lesson.bookingId) : undefined;
      if (!booking) continue;
      await db
        .collection('attendance')
        .doc(att.lessonId)
        .set(
          stripUndefined({
            ...att,
            bookingId: booking.id,
            tutorId: booking.tutorId,
            parentUserId: parentUserUidByParentId.get(booking.parentId) ?? '',
            tutorUserId: tutorUserUidByTutorId.get(booking.tutorId) ?? '',
            studentUserId: studentUserUidByStudentId.get(booking.studentId) ?? null,
          }),
          { merge: true },
        );
    }

    for (const report of mockState.progressReports) {
      const booking = bookingById.get(report.bookingId);
      if (!booking) continue;
      await db
        .collection('progress_reports')
        .doc(report.id)
        .set(
          stripUndefined({
            ...report,
            parentUserId: parentUserUidByParentId.get(booking.parentId) ?? '',
            tutorUserId: tutorUserUidByTutorId.get(booking.tutorId) ?? '',
            studentUserId: studentUserUidByStudentId.get(booking.studentId) ?? null,
          }),
          { merge: true },
        );
    }

    for (const fb of mockState.feedback) {
      const docId = `${fb.bookingId}_${fb.parentId}`;
      await db
        .collection('feedback')
        .doc(docId)
        .set(
          stripUndefined({
            ...fb,
            id: docId,
            parentUserId: parentUserUidByParentId.get(fb.parentId) ?? '',
            tutorUserId: tutorUserUidByTutorId.get(fb.tutorId) ?? '',
          }),
          { merge: true },
        );
    }

    for (const notif of mockState.notifications) {
      const uid = uidByMockUserId.get(notif.userId) ?? notif.userId;
      await db
        .collection('notifications')
        .doc(notif.id)
        .set(stripUndefined({ ...notif, userId: uid }), { merge: true });
    }

    for (const msg of mockState.messages) {
      const booking = bookingById.get(msg.bookingId);
      if (!booking) continue;
      await db
        .collection('messages')
        .doc(msg.id)
        .set(
          stripUndefined({
            ...msg,
            senderUserId: uidByMockUserId.get(msg.senderUserId) ?? msg.senderUserId,
            parentUserId: parentUserUidByParentId.get(booking.parentId) ?? '',
            tutorUserId: tutorUserUidByTutorId.get(booking.tutorId) ?? '',
            studentUserId: studentUserUidByStudentId.get(booking.studentId) ?? null,
          }),
          { merge: true },
        );
    }

    for (const mat of mockState.learningMaterials) {
      const booking = bookingById.get(mat.bookingId);
      if (!booking) continue;
      await db
        .collection('learning_materials')
        .doc(mat.id)
        .set(
          stripUndefined({
            ...mat,
            parentUserId: parentUserUidByParentId.get(booking.parentId) ?? '',
            tutorUserId: tutorUserUidByTutorId.get(booking.tutorId) ?? '',
            studentUserId: studentUserUidByStudentId.get(booking.studentId) ?? null,
          }),
          { merge: true },
        );
    }

    for (const pay of mockState.manualPayments) {
      const booking = bookingById.get(pay.bookingId);
      if (!booking) continue;
      await db
        .collection('manual_payments')
        .doc(pay.id)
        .set(
          stripUndefined({
            ...pay,
            parentUserId: parentUserUidByParentId.get(booking.parentId) ?? '',
            tutorUserId: tutorUserUidByTutorId.get(booking.tutorId) ?? '',
          }),
          { merge: true },
        );
    }

    for (const sr of mockState.safetyReports) {
      const booking = bookingById.get(sr.bookingId);
      if (!booking) continue;
      await db
        .collection('safety_reports')
        .doc(sr.id)
        .set(
          stripUndefined({
            ...sr,
            reportedByUserId: uidByMockUserId.get(sr.reportedByUserId) ?? sr.reportedByUserId,
            parentUserId: parentUserUidByParentId.get(booking.parentId) ?? '',
            tutorUserId: tutorUserUidByTutorId.get(booking.tutorId) ?? '',
            studentUserId: studentUserUidByStudentId.get(booking.studentId) ?? null,
          }),
          { merge: true },
        );
    }

    for (const aud of mockState.auditLogs) {
      await db
        .collection('audit_logs')
        .doc(aud.id)
        .set(
          stripUndefined({
            ...aud,
            actorUserId: uidByMockUserId.get(aud.actorUserId) ?? aud.actorUserId,
          }),
          { merge: true },
        );
    }

    console.log('[seedFirestore] Optional demo dataset seeded cleanly.');
  }

  console.log('[seedFirestore] Done.');
}

main().catch((err) => {
  console.error('[seedFirestore] Failed:', err);
  process.exit(1);
});
