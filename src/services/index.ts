import { DATA_PROVIDER } from '@/lib/firebase';
import type {
  IAuditService,
  IPaymentProvider,
  IVideoRoomProvider,
} from './interfaces/adapters';
import type { IAuthService } from './interfaces/authService';
import type { IBookingService } from './interfaces/bookingService';
import type { ISystemConfigService } from './interfaces/configService';
import type { ICurriculumService } from './interfaces/curriculumService';
import type { IFeedbackService } from './interfaces/feedbackService';
import type { IMaterialsService } from './interfaces/materialsService';
import type { IMessagingService } from './interfaces/messagingService';
import type { INotificationService } from './interfaces/notificationService';
import type { IProgressService } from './interfaces/progressService';
import type { IRankingService } from './interfaces/rankingService';
import type { ISafetyService } from './interfaces/safetyService';
import type { IStudentService } from './interfaces/studentService';
import type { ITutorService } from './interfaces/tutorService';
import {
  mockAuditService,
  mockPaymentProvider,
  mockVideoRoomProvider,
} from './mock/mockAdapters';
import { mockAuthService } from './mock/mockAuthService';
import { mockBookingService } from './mock/mockBookingService';
import { mockConfigService } from './mock/mockConfigService';
import { mockCurriculumService } from './mock/mockCurriculumService';
import { mockFeedbackService } from './mock/mockFeedbackService';
import { mockMaterialsService } from './mock/mockMaterialsService';
import { mockMessagingService } from './mock/mockMessagingService';
import { mockNotificationService } from './mock/mockNotificationService';
import { mockProgressService } from './mock/mockProgressService';
import { mockRankingService } from './mock/mockRankingService';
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

export const progressService: IProgressService =
  DATA_PROVIDER === 'mock' ? mockProgressService : mockProgressService;

export const feedbackService: IFeedbackService =
  DATA_PROVIDER === 'mock' ? mockFeedbackService : mockFeedbackService;

export const rankingService: IRankingService =
  DATA_PROVIDER === 'mock' ? mockRankingService : mockRankingService;

export const notificationService: INotificationService =
  DATA_PROVIDER === 'mock' ? mockNotificationService : mockNotificationService;

export const messagingService: IMessagingService =
  DATA_PROVIDER === 'mock' ? mockMessagingService : mockMessagingService;

export const materialsService: IMaterialsService =
  DATA_PROVIDER === 'mock' ? mockMaterialsService : mockMaterialsService;

export const paymentProvider: IPaymentProvider =
  DATA_PROVIDER === 'mock' ? mockPaymentProvider : mockPaymentProvider;

export const videoRoomProvider: IVideoRoomProvider =
  DATA_PROVIDER === 'mock' ? mockVideoRoomProvider : mockVideoRoomProvider;

export const auditService: IAuditService =
  DATA_PROVIDER === 'mock' ? mockAuditService : mockAuditService;
