import { DATA_PROVIDER } from '@/lib/firebase';
import {
  firebaseAuditService,
  firebasePaymentProvider,
  firebaseVideoRoomProvider,
} from './firebase/firebaseAdapters';
import { firebaseAuthService } from './firebase/firebaseAuthService';
import { firebaseBookingService } from './firebase/firebaseBookingService';
import { firebaseConfigService } from './firebase/firebaseConfigService';
import { firebaseCurriculumService } from './firebase/firebaseCurriculumService';
import { firebaseFeedbackService } from './firebase/firebaseFeedbackService';
import { firebaseMaterialsService } from './firebase/firebaseMaterialsService';
import { firebaseMessagingService } from './firebase/firebaseMessagingService';
import { firebaseNotificationService } from './firebase/firebaseNotificationService';
import { firebaseProgressService } from './firebase/firebaseProgressService';
import { firebaseRankingService } from './firebase/firebaseRankingService';
import { firebaseSafetyService } from './firebase/firebaseSafetyService';
import { firebaseStudentService } from './firebase/firebaseStudentService';
import { firebaseTutorService } from './firebase/firebaseTutorService';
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
 * Service registry selecting either live Firebase adapters (Stage 6A) or
 * localStorage mock implementations behind VITE_DATA_PROVIDER.
 */
export const authService: IAuthService =
  DATA_PROVIDER === 'firebase' ? firebaseAuthService : mockAuthService;

export const curriculumService: ICurriculumService =
  DATA_PROVIDER === 'firebase' ? firebaseCurriculumService : mockCurriculumService;

export const configService: ISystemConfigService =
  DATA_PROVIDER === 'firebase' ? firebaseConfigService : mockConfigService;

export const studentService: IStudentService =
  DATA_PROVIDER === 'firebase' ? firebaseStudentService : mockStudentService;

export const tutorService: ITutorService =
  DATA_PROVIDER === 'firebase' ? firebaseTutorService : mockTutorService;

export const bookingService: IBookingService =
  DATA_PROVIDER === 'firebase' ? firebaseBookingService : mockBookingService;

export const safetyService: ISafetyService =
  DATA_PROVIDER === 'firebase' ? firebaseSafetyService : mockSafetyService;

export const progressService: IProgressService =
  DATA_PROVIDER === 'firebase' ? firebaseProgressService : mockProgressService;

export const feedbackService: IFeedbackService =
  DATA_PROVIDER === 'firebase' ? firebaseFeedbackService : mockFeedbackService;

export const rankingService: IRankingService =
  DATA_PROVIDER === 'firebase' ? firebaseRankingService : mockRankingService;

export const notificationService: INotificationService =
  DATA_PROVIDER === 'firebase' ? firebaseNotificationService : mockNotificationService;

export const messagingService: IMessagingService =
  DATA_PROVIDER === 'firebase' ? firebaseMessagingService : mockMessagingService;

export const materialsService: IMaterialsService =
  DATA_PROVIDER === 'firebase' ? firebaseMaterialsService : mockMaterialsService;

export const paymentProvider: IPaymentProvider =
  DATA_PROVIDER === 'firebase' ? firebasePaymentProvider : mockPaymentProvider;

export const videoRoomProvider: IVideoRoomProvider =
  DATA_PROVIDER === 'firebase' ? firebaseVideoRoomProvider : mockVideoRoomProvider;

export const auditService: IAuditService =
  DATA_PROVIDER === 'firebase' ? firebaseAuditService : mockAuditService;
