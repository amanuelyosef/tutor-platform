import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import { assertFirebaseDb } from '@/lib/firebase';
import type { ICurriculumService } from '@/services/interfaces/curriculumService';
import type { Curriculum, GradeLevel, Subject } from '@/types/domain';
import { generateFirestoreId, stripUndefined } from './firebaseHelpers';

function toCurriculum(id: string, data: DocumentData): Curriculum {
  return {
    id: (data.id as string) ?? id,
    code: String(data.code ?? ''),
    name: String(data.name ?? ''),
    description: String(data.description ?? ''),
    isActive: Boolean(data.isActive),
  };
}

function toGradeLevel(id: string, data: DocumentData): GradeLevel {
  return {
    id: (data.id as string) ?? id,
    curriculumId: String(data.curriculumId ?? ''),
    name: String(data.name ?? ''),
    educationLevel: data.educationLevel,
    sortOrder: Number(data.sortOrder ?? 1),
  };
}

function toSubject(id: string, data: DocumentData): Subject {
  return {
    id: (data.id as string) ?? id,
    curriculumId: String(data.curriculumId ?? ''),
    name: String(data.name ?? ''),
    category: String(data.category ?? 'General'),
    isActive: Boolean(data.isActive),
  };
}

export const firebaseCurriculumService: ICurriculumService = {
  async getCurricula(activeOnly = true): Promise<Curriculum[]> {
    const db = assertFirebaseDb();
    const q = activeOnly
      ? query(collection(db, 'curricula'), where('isActive', '==', true))
      : collection(db, 'curricula');
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => toCurriculum(d.id, d.data()))
      .sort((a, b) => {
        if (a.code === 'CAMBRIDGE' && b.code !== 'CAMBRIDGE') return -1;
        if (b.code === 'CAMBRIDGE' && a.code !== 'CAMBRIDGE') return 1;
        if (a.code === 'ETH_NAT' && b.code !== 'ETH_NAT') return -1;
        if (b.code === 'ETH_NAT' && a.code !== 'ETH_NAT') return 1;
        return a.name.localeCompare(b.name);
      });
  },

  async getGradesByCurriculum(curriculumId: string): Promise<GradeLevel[]> {
    const db = assertFirebaseDb();
    const snap = await getDocs(
      query(collection(db, 'grades'), where('curriculumId', '==', curriculumId)),
    );
    return snap.docs
      .map((d) => toGradeLevel(d.id, d.data()))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async getSubjectsByCurriculum(curriculumId: string, activeOnly = true): Promise<Subject[]> {
    const db = assertFirebaseDb();
    const snap = await getDocs(
      query(collection(db, 'subjects'), where('curriculumId', '==', curriculumId)),
    );
    return snap.docs
      .map((d) => toSubject(d.id, d.data()))
      .filter((s) => !activeOnly || s.isActive)
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async getLocations(): Promise<string[]> {
    const db = assertFirebaseDb();
    const snap = await getDoc(doc(db, 'metadata', 'locations'));
    if (!snap.exists()) {
      return [];
    }
    const items = snap.data().items;
    return Array.isArray(items) ? items.map(String) : [];
  },

  async createCurriculum(payload: Omit<Curriculum, 'id'>): Promise<Curriculum> {
    const name = payload.name.trim();
    const code = payload.code.trim().toUpperCase().replace(/\s+/g, '_');
    const description = payload.description.trim();

    if (name.length < 2) {
      throw new Error('Curriculum name must be at least 2 characters long.');
    }
    if (code.length < 2) {
      throw new Error('Curriculum code must be at least 2 characters long.');
    }

    const db = assertFirebaseDb();
    const existingSnap = await getDocs(collection(db, 'curricula'));
    const duplicate = existingSnap.docs.some((d) => {
      const c = toCurriculum(d.id, d.data());
      return c.code.toUpperCase() === code || c.name.toLowerCase() === name.toLowerCase();
    });
    if (duplicate) {
      throw new Error('A curriculum with this code or name already exists.');
    }

    const created: Curriculum = {
      id: generateFirestoreId('curr'),
      code,
      name,
      description: description || `${name} academic track.`,
      isActive: payload.isActive,
    };

    await setDoc(doc(db, 'curricula', created.id), stripUndefined({ ...created }));
    return created;
  },

  async toggleCurriculumActive(curriculumId: string, isActive: boolean): Promise<Curriculum> {
    const db = assertFirebaseDb();
    const ref = doc(db, 'curricula', curriculumId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error('Curriculum not found.');
    }

    await updateDoc(ref, { isActive });
    return { ...toCurriculum(snap.id, snap.data()), isActive };
  },

  async createGrade(payload: Omit<GradeLevel, 'id'>): Promise<GradeLevel> {
    const name = payload.name.trim();
    if (name.length < 2) {
      throw new Error('Grade stage name must be at least 2 characters long.');
    }

    const db = assertFirebaseDb();
    const currSnap = await getDoc(doc(db, 'curricula', payload.curriculumId));
    if (!currSnap.exists()) {
      throw new Error('Selected curriculum does not exist.');
    }

    const existingSnap = await getDocs(
      query(collection(db, 'grades'), where('curriculumId', '==', payload.curriculumId)),
    );
    const duplicate = existingSnap.docs.some(
      (d) => String(d.data().name ?? '').toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      throw new Error('This grade stage already exists under the selected curriculum.');
    }

    const created: GradeLevel = {
      id: generateFirestoreId('grade'),
      curriculumId: payload.curriculumId,
      name,
      educationLevel: payload.educationLevel,
      sortOrder: Math.max(1, Math.round(payload.sortOrder)),
    };

    await setDoc(doc(db, 'grades', created.id), stripUndefined({ ...created }));
    return created;
  },

  async createSubject(payload: Omit<Subject, 'id'>): Promise<Subject> {
    const name = payload.name.trim();
    const category = payload.category.trim() || 'General';
    if (name.length < 2) {
      throw new Error('Subject name must be at least 2 characters long.');
    }

    const db = assertFirebaseDb();
    const currSnap = await getDoc(doc(db, 'curricula', payload.curriculumId));
    if (!currSnap.exists()) {
      throw new Error('Selected curriculum does not exist.');
    }

    const existingSnap = await getDocs(
      query(collection(db, 'subjects'), where('curriculumId', '==', payload.curriculumId)),
    );
    const duplicate = existingSnap.docs.some(
      (d) => String(d.data().name ?? '').toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      throw new Error('This subject already exists under the selected curriculum.');
    }

    const created: Subject = {
      id: generateFirestoreId('subj'),
      curriculumId: payload.curriculumId,
      name,
      category,
      isActive: payload.isActive,
    };

    await setDoc(doc(db, 'subjects', created.id), stripUndefined({ ...created }));
    return created;
  },

  async toggleSubjectActive(subjectId: string, isActive: boolean): Promise<Subject> {
    const db = assertFirebaseDb();
    const ref = doc(db, 'subjects', subjectId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error('Subject not found.');
    }

    await updateDoc(ref, { isActive });
    return { ...toSubject(snap.id, snap.data()), isActive };
  },

  async addLocation(areaName: string): Promise<string[]> {
    const trimmed = areaName.trim();
    if (trimmed.length < 2) {
      throw new Error('Service area name must be at least 2 characters long.');
    }

    const db = assertFirebaseDb();
    const ref = doc(db, 'metadata', 'locations');

    return runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const current: string[] =
        snap.exists() && Array.isArray(snap.data().items)
          ? snap.data().items.map(String)
          : [];

      const exists = current.some((loc) => loc.toLowerCase() === trimmed.toLowerCase());
      if (exists) {
        throw new Error(`"${trimmed}" is already in the service area list.`);
      }

      const next = [...current, trimmed];
      tx.set(
        ref,
        {
          items: next,
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      );
      return next;
    });
  },
};
