import { BRAND_CONFIG } from '@/config/brand';
import {
  createInitialMockState,
  MOCK_SCHEMA_VERSION,
  type MockDatabaseState,
} from '@/data/seedMockData';

const STORAGE_KEY = BRAND_CONFIG.storageKey;

function isValidMockState(value: unknown): value is MockDatabaseState {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<MockDatabaseState>;
  return (
    candidate.schemaVersion === MOCK_SCHEMA_VERSION &&
    Array.isArray(candidate.users) &&
    Array.isArray(candidate.curricula) &&
    Array.isArray(candidate.grades) &&
    Array.isArray(candidate.subjects) &&
    Array.isArray(candidate.tutors) &&
    Array.isArray(candidate.students) &&
    Array.isArray(candidate.parents) &&
    Array.isArray(candidate.locations) &&
    Array.isArray(candidate.bookings) &&
    Array.isArray(candidate.lessons) &&
    Array.isArray(candidate.attendance) &&
    Array.isArray(candidate.safetyReports) &&
    Array.isArray(candidate.progressReports) &&
    Array.isArray(candidate.feedback) &&
    Array.isArray(candidate.tutorScores) &&
    Array.isArray(candidate.notifications) &&
    Array.isArray(candidate.messages) &&
    Array.isArray(candidate.learningMaterials) &&
    Array.isArray(candidate.manualPayments) &&
    Array.isArray(candidate.notificationPreferences) &&
    Array.isArray(candidate.auditLogs) &&
    typeof candidate.credentials === 'object' &&
    candidate.credentials !== null
  );
}

/**
 * Hydrates prototype database state from localStorage, or initializes seeded state if missing/corrupted.
 */
export function loadMockState(): MockDatabaseState {
  if (typeof window === 'undefined') {
    return createInitialMockState();
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialMockState();
      saveMockState(initial);
      return initial;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!isValidMockState(parsed)) {
      const fresh = createInitialMockState();
      saveMockState(fresh);
      return fresh;
    }

    return parsed;
  } catch {
    const fallback = createInitialMockState();
    saveMockState(fallback);
    return fallback;
  }
}

/**
 * Persists prototype database state to localStorage.
 */
export function saveMockState(state: MockDatabaseState): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota exceptions in restricted browser contexts.
  }
}

/**
 * Clears persisted prototype state and restores the clean seeded state.
 */
export function resetMockState(): MockDatabaseState {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }

  const fresh = createInitialMockState();
  saveMockState(fresh);
  return fresh;
}
