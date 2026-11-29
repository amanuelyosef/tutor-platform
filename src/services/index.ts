import { DATA_PROVIDER } from '@/lib/firebase';
import type { IAuthService } from './interfaces/authService';
import type { IBookingService } from './interfaces/bookingService';
import type { ISystemConfigService } from './interfaces/configService';
import type { ICurriculumService } from './interfaces/curriculumService';
import type { ISafetyService } from './interfaces/safetyService';
import type { IStudentService } from './interfaces/studentService';
import type { ITutorService } from './interfaces/tutorService';
import { mockAuthService } from './mock/mockAuthService';
import { mockBookingService } from './mock/mockBookingService';
import { mockConfigService } from './mock/mockConfigService';
import { mockCurriculumService } from './mock/mockCurriculumService';
import { mockSafetyService } from './mock/mockSafetyService';
import { mockStudentService } from './mock/mockStudentService';
import { mockTutorService } from './mock/mockTutorService';

/**
 * Service registry selecting mock implementations in prototype mode.
 * Future Phase 6 Firebase adapters plug in cleanly behind these interfaces.
 */
export const authService: IAuthService =
  DATA_PROVIDER === 'mock' ? mockAuthService : mockAuthService;

export const curriculumService: ICurriculumService =
  DATA_PROVIDER === 'mock' ? mockCurriculumService : mockCurriculumService;

export const configService: ISystemConfigService =
  DATA_PROVIDER === 'mock' ? mockConfigService : mockConfigService;

export const studentService: IStudentService =
  DATA_PROVIDER === 'mock' ? mockStudentService : mockStudentService;

export const tutorService: ITutorService =
  DATA_PROVIDER === 'mock' ? mockTutorService : mockTutorService;

export const bookingService: IBookingService =
  DATA_PROVIDER === 'mock' ? mockBookingService : mockBookingService;

export const safetyService: ISafetyService =
  DATA_PROVIDER === 'mock' ? mockSafetyService : mockSafetyService;
