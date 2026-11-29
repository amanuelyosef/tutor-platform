import { DEFAULT_SYSTEM_CONFIG } from '@/config/policyDefaults';
import { recalculateAllTutorScoresSync } from '@/lib/rankingEngine';
import type {
  AppNotification,
  AttendanceRecord,
  AuditLogEntry,
  Booking,
  ChatMessage,
  Curriculum,
  GradeLevel,
  LearningMaterial,
  Lesson,
  ManualPaymentRecord,
  NotificationPreferences,
  ParentFeedback,
  ParentProfile,
  ProgressReport,
  Qualification,
  SafetyReport,
  StudentProfile,
  Subject,
  SystemConfig,
  TutorAvailabilitySlot,
  TutorProfile,
  TutorScore,
  TutorSubjectMapping,
  User,
} from '@/types/domain';
import type { UserRole } from '@/types/rbac';
import { SEED_CURRICULA, SEED_GRADES, SEED_SUBJECTS } from './seedCurricula';
import { SEED_ADDIS_ABABA_LOCATIONS } from './seedLocations';

export const DEMO_PASSWORD = 'Password123!';

export interface DemoPersona {
  userId: string;
  label: string;
  sublabel: string;
  role: UserRole;
  email: string;
  password: string;
  badgeText: string;
}

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    userId: 'usr_parent_selamawit',
    label: 'Selamawit Tadesse',
    sublabel: 'Parent • Bole (2 children)',
    role: 'PARENT',
    email: 'selamawit@demo.et',
    password: DEMO_PASSWORD,
    badgeText: 'Parent',
  },
  {
    userId: 'usr_tutor_abebe',
    label: 'Abebe Kebede',
    sublabel: 'Verified Tutor • Rank #1',
    role: 'TUTOR',
    email: 'abebe@demo.et',
    password: DEMO_PASSWORD,
    badgeText: 'Verified Tutor',
  },
  {
    userId: 'usr_tutor_dawit',
    label: 'Dawit Hailu',
    sublabel: 'Pending Tutor • Verification Queue',
    role: 'TUTOR',
    email: 'dawit@demo.et',
    password: DEMO_PASSWORD,
    badgeText: 'Pending Tutor',
  },
  {
    userId: 'usr_student_kidus',
    label: 'Kidus Tadesse',
    sublabel: 'Student • Cambridge IGCSE',
    role: 'STUDENT',
    email: 'kidus@demo.et',
    password: DEMO_PASSWORD,
    badgeText: 'Student',
  },
  {
    userId: 'usr_admin_tigist',
    label: 'Tigist Bekele',
    sublabel: 'Platform Administrator',
    role: 'ADMIN',
    email: 'admin@demo.et',
    password: DEMO_PASSWORD,
    badgeText: 'Admin',
  },
];

export interface MockDatabaseState {
  schemaVersion: number;
  currentUserId: string | null;
  users: User[];
  credentials: Record<string, string>;
  parents: ParentProfile[];
  students: StudentProfile[];
  tutors: TutorProfile[];
  qualifications: Qualification[];
  curricula: Curriculum[];
  grades: GradeLevel[];
  subjects: Subject[];
  tutorSubjectMappings: TutorSubjectMapping[];
  tutorAvailability: TutorAvailabilitySlot[];
  bookings: Booking[];
  lessons: Lesson[];
  attendance: AttendanceRecord[];
  safetyReports: SafetyReport[];
  progressReports: ProgressReport[];
  feedback: ParentFeedback[];
  tutorScores: TutorScore[];
  notifications: AppNotification[];
  messages: ChatMessage[];
  learningMaterials: LearningMaterial[];
  manualPayments: ManualPaymentRecord[];
  notificationPreferences: NotificationPreferences[];
  auditLogs: AuditLogEntry[];
  locations: string[];
  systemConfig: SystemConfig;
}

export const MOCK_SCHEMA_VERSION = 5;

function makeEatDate(daysOffset: number): string {
  const eatNow = new Date(Date.now() + 3 * 3_600_000);
  eatNow.setUTCDate(eatNow.getUTCDate() + daysOffset);
  const yyyy = eatNow.getUTCFullYear();
  const mm = String(eatNow.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(eatNow.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function makeEatIso(daysOffset: number, hour: number, minute: number): string {
  const eatNow = new Date(Date.now() + 3 * 3_600_000);
  eatNow.setUTCDate(eatNow.getUTCDate() + daysOffset);
  const yyyy = eatNow.getUTCFullYear();
  const mm = String(eatNow.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(eatNow.getUTCDate()).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  const mi = String(minute).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:00+03:00`;
}

function makeNearTermEatWindow(): { start: string; end: string } {
  const eatNow = new Date(Date.now() + 3 * 3_600_000);
  const hour = eatNow.getUTCHours();
  if (hour < 17) {
    const startHour = Math.max(10, hour + 2);
    return {
      start: makeEatIso(0, startHour, 0),
      end: makeEatIso(0, startHour + 1, 30),
    };
  }
  return {
    start: makeEatIso(1, 10, 0),
    end: makeEatIso(1, 11, 30),
  };
}

export function createInitialMockState(): MockDatabaseState {
  const users: User[] = [
    {
      id: 'usr_parent_selamawit',
      email: 'selamawit@demo.et',
      phone: '+251 911 234 567',
      role: 'PARENT',
      status: 'ACTIVE',
      fullName: 'Selamawit Tadesse',
      createdAt: '2026-09-10T08:30:00.000Z',
    },
    {
      id: 'usr_tutor_abebe',
      email: 'abebe@demo.et',
      phone: '+251 912 345 678',
      role: 'TUTOR',
      status: 'ACTIVE',
      fullName: 'Abebe Kebede',
      createdAt: '2026-08-18T10:00:00.000Z',
    },
    {
      id: 'usr_tutor_dawit',
      email: 'dawit@demo.et',
      phone: '+251 913 456 789',
      role: 'TUTOR',
      status: 'ACTIVE',
      fullName: 'Dawit Hailu',
      createdAt: '2026-11-24T13:15:00.000Z',
    },
    {
      id: 'usr_student_kidus',
      email: 'kidus@demo.et',
      phone: '+251 911 234 567',
      role: 'STUDENT',
      status: 'ACTIVE',
      fullName: 'Kidus Tadesse',
      createdAt: '2026-09-10T09:00:00.000Z',
    },
    {
      id: 'usr_admin_tigist',
      email: 'admin@demo.et',
      phone: '+251 910 100 200',
      role: 'ADMIN',
      status: 'ACTIVE',
      fullName: 'Tigist Bekele',
      createdAt: '2026-08-01T07:00:00.000Z',
    },
    {
      id: 'usr_tutor_hanna',
      email: 'hanna@demo.et',
      phone: '+251 914 567 890',
      role: 'TUTOR',
      status: 'ACTIVE',
      fullName: 'Hanna Girma',
      createdAt: '2026-11-12T11:20:00.000Z',
    },
    {
      id: 'usr_tutor_yonas',
      email: 'yonas@demo.et',
      phone: '+251 915 678 901',
      role: 'TUTOR',
      status: 'ACTIVE',
      fullName: 'Yonas Alemayehu',
      createdAt: '2026-09-05T09:45:00.000Z',
    },
    {
      id: 'usr_parent_bereket',
      email: 'bereket.hist@demo.et',
      phone: '+251 916 111 222',
      role: 'PARENT',
      status: 'ACTIVE',
      fullName: 'Bereket Mekonnen',
      createdAt: '2026-08-12T08:00:00.000Z',
    },
    {
      id: 'usr_parent_rahel',
      email: 'rahel.hist@demo.et',
      phone: '+251 917 333 444',
      role: 'PARENT',
      status: 'ACTIVE',
      fullName: 'Rahel Tesfaye',
      createdAt: '2026-08-22T09:00:00.000Z',
    },
  ];

  const credentials: Record<string, string> = Object.fromEntries(
    users.map((user) => [user.email.toLowerCase(), DEMO_PASSWORD]),
  );

  const parents: ParentProfile[] = [
    {
      id: 'par_selamawit',
      userId: 'usr_parent_selamawit',
      fullName: 'Selamawit Tadesse',
      city: 'Addis Ababa',
      subCity: 'Bole',
      preferredContact: 'PHONE',
    },
    {
      id: 'par_hist_bereket',
      userId: 'usr_parent_bereket',
      fullName: 'Bereket Mekonnen',
      city: 'Addis Ababa',
      subCity: 'Yeka',
      preferredContact: 'PHONE',
    },
    {
      id: 'par_hist_rahel',
      userId: 'usr_parent_rahel',
      fullName: 'Rahel Tesfaye',
      city: 'Addis Ababa',
      subCity: 'CMC / Summit',
      preferredContact: 'EMAIL',
    },
  ];

  const students: StudentProfile[] = [
    {
      id: 'stu_kidus',
      parentId: 'par_selamawit',
      userId: 'usr_student_kidus',
      fullName: 'Kidus Tadesse',
      dateOfBirth: '2011-04-14',
      educationLevel: 'HIGH_SCHOOL',
      curriculumId: 'curr_cambridge',
      gradeId: 'grade_cam_igcse',
      schoolName: 'Sandford International School',
      requiredSubjectIds: ['subj_cam_math', 'subj_cam_physics'],
      learningNeeds:
        'Structured IGCSE past-paper practice in Kinematics, Electricity, and Additional Algebraic problem solving.',
    },
    {
      id: 'stu_maya',
      parentId: 'par_selamawit',
      userId: null,
      fullName: 'Maya Tadesse',
      dateOfBirth: '2016-08-22',
      educationLevel: 'ELEMENTARY',
      curriculumId: 'curr_eth_nat',
      gradeId: 'grade_eth_g5_6',
      schoolName: 'Gibson Youth Academy',
      requiredSubjectIds: ['subj_eth_english', 'subj_eth_math'],
      learningNeeds:
        'Reading comprehension fluency, structured vocabulary building, and Grade 5 fractions mastery.',
    },
    {
      id: 'stu_hist_liya',
      parentId: 'par_hist_bereket',
      userId: null,
      fullName: 'Liya Mekonnen',
      dateOfBirth: '2009-10-03',
      educationLevel: 'HIGH_SCHOOL',
      curriculumId: 'curr_eth_nat',
      gradeId: 'grade_eth_g11',
      schoolName: 'School of Tomorrow',
      requiredSubjectIds: ['subj_eth_chemistry'],
      learningNeeds: 'Grade 11 stoichiometry and chemical equilibrium preparation.',
    },
    {
      id: 'stu_hist_noah',
      parentId: 'par_hist_rahel',
      userId: null,
      fullName: 'Noah Tesfaye',
      dateOfBirth: '2010-06-19',
      educationLevel: 'HIGH_SCHOOL',
      curriculumId: 'curr_cambridge',
      gradeId: 'grade_cam_igcse',
      schoolName: 'International Community School',
      requiredSubjectIds: ['subj_cam_physics'],
      learningNeeds: 'IGCSE Thermal Physics and Waves revision.',
    },
  ];

  const tutors: TutorProfile[] = [
    {
      id: 'tut_abebe',
      userId: 'usr_tutor_abebe',
      fullName: 'Abebe Kebede',
      bio: 'MSc Physics graduate from Addis Ababa University with 6 years of tailored Cambridge IGCSE, AS/A Level, and Grade 11–12 coaching across Bole, CMC, and Yeka.',
      yearsExperience: 6,
      deliveryMode: 'BOTH',
      serviceAreas: ['Bole', 'CMC / Summit', 'Yeka'],
      hourlyRateEtb: 850,
      verificationStatus: 'VERIFIED',
      curriculumIds: ['curr_cambridge', 'curr_eth_nat'],
      subjectIds: ['subj_cam_physics', 'subj_cam_math', 'subj_eth_physics'],
      isNewTutor: false,
      privateContact: {
        phone: '+251 912 345 678',
        email: 'abebe@demo.et',
        exactAddress: 'Bole Medhanialem, House 214, Addis Ababa',
      },
    },
    {
      id: 'tut_dawit',
      userId: 'usr_tutor_dawit',
      fullName: 'Dawit Hailu',
      bio: 'BSc Mathematics educator focused on diagnostic concept checks and clear problem-solving strategies for middle and high school learners.',
      yearsExperience: 3,
      deliveryMode: 'PHYSICAL',
      serviceAreas: ['Old Airport', 'Sarbet / Bisrate Gabriel'],
      hourlyRateEtb: 600,
      verificationStatus: 'PENDING',
      curriculumIds: ['curr_cambridge', 'curr_eth_nat'],
      subjectIds: ['subj_cam_math', 'subj_eth_math'],
      isNewTutor: true,
      privateContact: {
        phone: '+251 913 456 789',
        email: 'dawit@demo.et',
        exactAddress: 'Old Airport Area, Addis Ababa',
      },
    },
    {
      id: 'tut_hanna',
      userId: 'usr_tutor_hanna',
      fullName: 'Hanna Girma',
      bio: 'Bilingual Cambridge Primary & Lower Secondary English and Biology specialist helping young learners build confident study habits.',
      yearsExperience: 4,
      deliveryMode: 'BOTH',
      serviceAreas: ['Old Airport', 'Bole'],
      hourlyRateEtb: 750,
      verificationStatus: 'VERIFIED',
      curriculumIds: ['curr_cambridge'],
      subjectIds: ['subj_cam_english', 'subj_cam_biology'],
      isNewTutor: true,
      privateContact: {
        phone: '+251 914 567 890',
        email: 'hanna@demo.et',
      },
    },
    {
      id: 'tut_yonas',
      userId: 'usr_tutor_yonas',
      fullName: 'Yonas Alemayehu',
      bio: 'Senior STEM mentor covering Ethiopian National Grades 9–12 Mathematics & Chemistry and Cambridge IGCSE Chemistry.',
      yearsExperience: 5,
      deliveryMode: 'BOTH',
      serviceAreas: ['Yeka', 'Kazanchis / Kirkos'],
      hourlyRateEtb: 700,
      verificationStatus: 'VERIFIED',
      curriculumIds: ['curr_eth_nat', 'curr_cambridge'],
      subjectIds: ['subj_eth_math', 'subj_eth_chemistry', 'subj_cam_chemistry'],
      isNewTutor: false,
      privateContact: {
        phone: '+251 915 678 901',
        email: 'yonas@demo.et',
      },
    },
  ];

  const qualifications: Qualification[] = [
    {
      id: 'qual_abebe_1',
      tutorId: 'tut_abebe',
      degreeTitle: 'MSc in Physics',
      institution: 'Addis Ababa University',
      graduationYear: 2019,
      documentName: 'AAU_MSc_Physics_Certificate.pdf',
      documentUrl: '/mock-docs/aau-msc-physics.pdf',
      verifiedBy: 'usr_admin_tigist',
      verifiedAt: '2026-08-20T09:15:00.000Z',
    },
    {
      id: 'qual_dawit_1',
      tutorId: 'tut_dawit',
      degreeTitle: 'BSc in Mathematics',
      institution: 'Bahir Dar University',
      graduationYear: 2021,
      documentName: 'BDU_BSc_Mathematics_Transcript.pdf',
      documentUrl: '/mock-docs/bdu-bsc-math.pdf',
    },
    {
      id: 'qual_hanna_1',
      tutorId: 'tut_hanna',
      degreeTitle: 'BA in English Literature & Applied Biology Minor',
      institution: 'Addis Ababa University',
      graduationYear: 2020,
      documentName: 'AAU_BA_English_Verified.pdf',
      documentUrl: '/mock-docs/aau-ba-english.pdf',
      verifiedBy: 'usr_admin_tigist',
      verifiedAt: '2026-11-15T14:00:00.000Z',
    },
    {
      id: 'qual_yonas_1',
      tutorId: 'tut_yonas',
      degreeTitle: 'BSc in Chemical Engineering',
      institution: 'Addis Ababa Science & Technology University',
      graduationYear: 2019,
      documentName: 'AASTU_Chemical_Eng_Verified.pdf',
      documentUrl: '/mock-docs/aastu-chem-eng.pdf',
      verifiedBy: 'usr_admin_tigist',
      verifiedAt: '2026-09-08T11:30:00.000Z',
    },
  ];

  const tutorSubjectMappings: TutorSubjectMapping[] = [
    {
      id: 'tsm_abebe_phys',
      tutorId: 'tut_abebe',
      curriculumId: 'curr_cambridge',
      subjectId: 'subj_cam_physics',
      minGradeId: 'grade_cam_low',
      maxGradeId: 'grade_cam_a',
    },
    {
      id: 'tsm_abebe_math',
      tutorId: 'tut_abebe',
      curriculumId: 'curr_cambridge',
      subjectId: 'subj_cam_math',
      minGradeId: 'grade_cam_low',
      maxGradeId: 'grade_cam_igcse',
    },
    {
      id: 'tsm_abebe_eth_phys',
      tutorId: 'tut_abebe',
      curriculumId: 'curr_eth_nat',
      subjectId: 'subj_eth_physics',
      minGradeId: 'grade_eth_g9',
      maxGradeId: 'grade_eth_g12',
    },
    {
      id: 'tsm_dawit_math',
      tutorId: 'tut_dawit',
      curriculumId: 'curr_eth_nat',
      subjectId: 'subj_eth_math',
      minGradeId: 'grade_eth_g7_8',
      maxGradeId: 'grade_eth_g12',
    },
    {
      id: 'tsm_dawit_cam_math',
      tutorId: 'tut_dawit',
      curriculumId: 'curr_cambridge',
      subjectId: 'subj_cam_math',
      minGradeId: 'grade_cam_low',
      maxGradeId: 'grade_cam_igcse',
    },
    {
      id: 'tsm_hanna_eng',
      tutorId: 'tut_hanna',
      curriculumId: 'curr_cambridge',
      subjectId: 'subj_cam_english',
      minGradeId: 'grade_cam_pri',
      maxGradeId: 'grade_cam_low',
    },
    {
      id: 'tsm_hanna_bio',
      tutorId: 'tut_hanna',
      curriculumId: 'curr_cambridge',
      subjectId: 'subj_cam_biology',
      minGradeId: 'grade_cam_pri',
      maxGradeId: 'grade_cam_low',
    },
    {
      id: 'tsm_yonas_chem',
      tutorId: 'tut_yonas',
      curriculumId: 'curr_eth_nat',
      subjectId: 'subj_eth_chemistry',
      minGradeId: 'grade_eth_g9',
      maxGradeId: 'grade_eth_g12',
    },
    {
      id: 'tsm_yonas_math',
      tutorId: 'tut_yonas',
      curriculumId: 'curr_eth_nat',
      subjectId: 'subj_eth_math',
      minGradeId: 'grade_eth_g9',
      maxGradeId: 'grade_eth_g12',
    },
    {
      id: 'tsm_yonas_cam_chem',
      tutorId: 'tut_yonas',
      curriculumId: 'curr_cambridge',
      subjectId: 'subj_cam_chemistry',
      minGradeId: 'grade_cam_low',
      maxGradeId: 'grade_cam_igcse',
    },
  ];

  const tutorAvailability: TutorAvailabilitySlot[] = [
    {
      id: 'avail_abebe_1',
      tutorId: 'tut_abebe',
      dayOfWeek: 1,
      startTime: '16:00',
      endTime: '19:30',
      timezone: 'Africa/Addis_Ababa',
    },
    {
      id: 'avail_abebe_2',
      tutorId: 'tut_abebe',
      dayOfWeek: 3,
      startTime: '16:00',
      endTime: '19:30',
      timezone: 'Africa/Addis_Ababa',
    },
    {
      id: 'avail_abebe_3',
      tutorId: 'tut_abebe',
      dayOfWeek: 6,
      startTime: '09:00',
      endTime: '13:00',
      timezone: 'Africa/Addis_Ababa',
    },
    {
      id: 'avail_dawit_1',
      tutorId: 'tut_dawit',
      dayOfWeek: 2,
      startTime: '16:30',
      endTime: '19:00',
      timezone: 'Africa/Addis_Ababa',
    },
    {
      id: 'avail_dawit_2',
      tutorId: 'tut_dawit',
      dayOfWeek: 4,
      startTime: '16:30',
      endTime: '19:00',
      timezone: 'Africa/Addis_Ababa',
    },
    {
      id: 'avail_hanna_1',
      tutorId: 'tut_hanna',
      dayOfWeek: 2,
      startTime: '15:30',
      endTime: '18:30',
      timezone: 'Africa/Addis_Ababa',
    },
    {
      id: 'avail_hanna_2',
      tutorId: 'tut_hanna',
      dayOfWeek: 4,
      startTime: '15:30',
      endTime: '18:30',
      timezone: 'Africa/Addis_Ababa',
    },
    {
      id: 'avail_hanna_3',
      tutorId: 'tut_hanna',
      dayOfWeek: 6,
      startTime: '10:00',
      endTime: '13:00',
      timezone: 'Africa/Addis_Ababa',
    },
    {
      id: 'avail_yonas_1',
      tutorId: 'tut_yonas',
      dayOfWeek: 1,
      startTime: '16:00',
      endTime: '19:00',
      timezone: 'Africa/Addis_Ababa',
    },
    {
      id: 'avail_yonas_2',
      tutorId: 'tut_yonas',
      dayOfWeek: 3,
      startTime: '16:00',
      endTime: '19:00',
      timezone: 'Africa/Addis_Ababa',
    },
    {
      id: 'avail_yonas_3',
      tutorId: 'tut_yonas',
      dayOfWeek: 5,
      startTime: '16:00',
      endTime: '19:00',
      timezone: 'Africa/Addis_Ababa',
    },
  ];

  const nearTerm = makeNearTermEatWindow();

  const bookings: Booking[] = [
    {
      id: 'bkg_kidus_abebe',
      parentId: 'par_selamawit',
      studentId: 'stu_kidus',
      tutorId: 'tut_abebe',
      subjectId: 'subj_cam_physics',
      curriculumId: 'curr_cambridge',
      gradeId: 'grade_cam_igcse',
      deliveryMode: 'PHYSICAL',
      locationDetails: 'Bole Atlas, Family Residence (Parent Present)',
      agreedRateEtb: 850,
      isTrial: false,
      status: 'ACTIVE',
      completedLessonsCount: 2,
      preferredScheduleNote: 'Mon & Wed 16:30–18:00 (In-Person, Bole)',
      createdAt: makeEatIso(-14, 10, 0),
    },
    {
      id: 'bkg_kidus_abebe_math_req',
      parentId: 'par_selamawit',
      studentId: 'stu_kidus',
      tutorId: 'tut_abebe',
      subjectId: 'subj_cam_math',
      curriculumId: 'curr_cambridge',
      gradeId: 'grade_cam_igcse',
      deliveryMode: 'ONLINE',
      agreedRateEtb: 850,
      isTrial: true,
      status: 'REQUESTED',
      completedLessonsCount: 0,
      preferredScheduleNote: 'Saturdays 10:00–11:30 (Online Trial)',
      createdAt: makeEatIso(-1, 14, 30),
    },
    {
      id: 'bkg_maya_yonas_online',
      parentId: 'par_selamawit',
      studentId: 'stu_maya',
      tutorId: 'tut_yonas',
      subjectId: 'subj_eth_math',
      curriculumId: 'curr_eth_nat',
      gradeId: 'grade_eth_g5_6',
      deliveryMode: 'ONLINE',
      agreedRateEtb: 700,
      isTrial: false,
      status: 'ACTIVE',
      completedLessonsCount: 1,
      preferredScheduleNote: 'Mon & Fri 17:00–18:00 (Online Google Meet)',
      createdAt: makeEatIso(-9, 11, 15),
    },
    {
      id: 'bkg_hist_yonas_1',
      parentId: 'par_hist_bereket',
      studentId: 'stu_hist_liya',
      tutorId: 'tut_yonas',
      subjectId: 'subj_eth_chemistry',
      curriculumId: 'curr_eth_nat',
      gradeId: 'grade_eth_g11',
      deliveryMode: 'PHYSICAL',
      locationDetails: 'Yeka Signal Area, Addis Ababa',
      agreedRateEtb: 700,
      isTrial: false,
      status: 'COMPLETED',
      completedLessonsCount: 6,
      preferredScheduleNote: 'Completed Term 1 Grade 11 Chemistry Intensive',
      createdAt: makeEatIso(-45, 10, 0),
    },
    {
      id: 'bkg_hist_abebe_1',
      parentId: 'par_hist_rahel',
      studentId: 'stu_hist_noah',
      tutorId: 'tut_abebe',
      subjectId: 'subj_cam_physics',
      curriculumId: 'curr_cambridge',
      gradeId: 'grade_cam_igcse',
      deliveryMode: 'PHYSICAL',
      locationDetails: 'CMC / Summit Residence, Addis Ababa',
      agreedRateEtb: 850,
      isTrial: false,
      status: 'COMPLETED',
      completedLessonsCount: 8,
      preferredScheduleNote: 'Completed IGCSE Mock Exam Physics Block',
      createdAt: makeEatIso(-52, 10, 0),
    },
  ];

  const lessons: Lesson[] = [
    {
      id: 'les_0',
      bookingId: 'bkg_kidus_abebe',
      scheduledStart: makeEatIso(-10, 16, 30),
      scheduledEnd: makeEatIso(-10, 18, 0),
      actualEnd: makeEatIso(-10, 18, 2),
      status: 'COMPLETED',
      parentConfirmedAt: makeEatIso(-10, 19, 10),
      lessonNotes:
        'Diagnostic baseline on IGCSE Kinematics, speed–time graphs, and unit conversion fluency.',
    },
    {
      id: 'les_1',
      bookingId: 'bkg_kidus_abebe',
      scheduledStart: makeEatIso(-4, 16, 30),
      scheduledEnd: makeEatIso(-4, 18, 0),
      actualEnd: makeEatIso(-4, 18, 3),
      status: 'COMPLETED',
      lessonNotes:
        'Worked through Forces, Momentum conservation, and two timed IGCSE Paper 4 problems.',
    },
    {
      id: 'les_2',
      bookingId: 'bkg_kidus_abebe',
      scheduledStart: nearTerm.start,
      scheduledEnd: nearTerm.end,
      status: 'SCHEDULED',
    },
    {
      id: 'les_3',
      bookingId: 'bkg_kidus_abebe',
      scheduledStart: makeEatIso(3, 16, 30),
      scheduledEnd: makeEatIso(3, 18, 0),
      status: 'SCHEDULED',
    },
    {
      id: 'les_4',
      bookingId: 'bkg_maya_yonas_online',
      scheduledStart: makeEatIso(-5, 17, 0),
      scheduledEnd: makeEatIso(-5, 18, 0),
      actualEnd: makeEatIso(-5, 18, 0),
      meetingUrl: 'https://meet.google.com/brp-eth-math',
      status: 'COMPLETED',
      parentConfirmedAt: makeEatIso(-5, 19, 0),
      lessonNotes:
        'Reviewed Grade 5 fractions, equivalent denominators, and guided word-problem steps.',
    },
    {
      id: 'les_5',
      bookingId: 'bkg_maya_yonas_online',
      scheduledStart: makeEatIso(2, 17, 0),
      scheduledEnd: makeEatIso(2, 18, 0),
      meetingUrl: 'https://meet.google.com/brp-eth-math',
      status: 'SCHEDULED',
    },
  ];

  const attendance: AttendanceRecord[] = [
    {
      id: 'att_0',
      lessonId: 'les_0',
      studentPresent: true,
      tutorPunctualityMins: 0,
      recordedBy: 'usr_tutor_abebe',
      recordedAt: makeEatIso(-10, 18, 5),
    },
    {
      id: 'att_1',
      lessonId: 'les_1',
      studentPresent: true,
      tutorPunctualityMins: 0,
      recordedBy: 'usr_tutor_abebe',
      recordedAt: makeEatIso(-4, 18, 5),
    },
    {
      id: 'att_4',
      lessonId: 'les_4',
      studentPresent: true,
      tutorPunctualityMins: 0,
      recordedBy: 'usr_tutor_yonas',
      recordedAt: makeEatIso(-5, 18, 4),
    },
  ];

  const safetyReports: SafetyReport[] = [];

  const progressReports: ProgressReport[] = [
    {
      id: 'prg_1',
      bookingId: 'bkg_kidus_abebe',
      studentId: 'stu_kidus',
      tutorId: 'tut_abebe',
      periodStart: makeEatDate(-28),
      periodEnd: makeEatDate(-21),
      topicsCovered: 'Diagnostic Baseline: Kinematics & Speed–Time Graphs',
      masteryScore: 3,
      assessmentPercent: 68,
      isBaseline: true,
      areasOfImprovement: 'Unit conversions between km/h and m/s and gradient reading',
      attentionAreas: 'Remembering to calculate area under velocity–time graphs for distance',
      recommendations: 'Review SI unit prefixes and solve 4 foundational motion-graph exercises.',
      behavioralNotes: {
        participation: 4,
        motivation: 4,
        confidence: 3,
        engagement: 4,
        comment: 'Attentive during diagnostic walkthrough; gains speed with structured prompts.',
      },
      createdAt: makeEatIso(-21, 18, 30),
    },
    {
      id: 'prg_2',
      bookingId: 'bkg_kidus_abebe',
      studentId: 'stu_kidus',
      tutorId: 'tut_abebe',
      periodStart: makeEatDate(-20),
      periodEnd: makeEatDate(-14),
      topicsCovered: "Forces, Newton's Laws & Vector Resolution",
      masteryScore: 4,
      assessmentPercent: 79,
      isBaseline: false,
      areasOfImprovement: 'Drawing clear free-body diagrams before computing resultant forces',
      attentionAreas: 'Checking vector direction signs under timed exam conditions',
      recommendations: 'Practice 3 resultant-force and terminal-velocity IGCSE past questions.',
      behavioralNotes: {
        participation: 5,
        motivation: 4,
        confidence: 4,
        engagement: 5,
        comment: 'Asks thoughtful conceptual questions during force diagram exercises.',
      },
      createdAt: makeEatIso(-14, 18, 30),
    },
    {
      id: 'prg_3',
      bookingId: 'bkg_kidus_abebe',
      studentId: 'stu_kidus',
      tutorId: 'tut_abebe',
      periodStart: makeEatDate(-13),
      periodEnd: makeEatDate(-4),
      topicsCovered: 'Momentum Conservation & Timed Paper 4 Problems',
      masteryScore: 5,
      assessmentPercent: 88,
      isBaseline: false,
      areasOfImprovement: 'Sustaining precision on multi-mark impulse calculations',
      attentionAreas: 'Double-checking significant figures in final numerical answers',
      recommendations: 'Complete 2 timed IGCSE Paper 4 momentum & energy conservation sets before next session.',
      behavioralNotes: {
        participation: 5,
        motivation: 5,
        confidence: 5,
        engagement: 5,
        comment: 'Confidently walks through derivations aloud and self-corrects unit checks.',
      },
      createdAt: makeEatIso(-4, 18, 30),
    },
    {
      id: 'prg_maya_1',
      bookingId: 'bkg_maya_yonas_online',
      studentId: 'stu_maya',
      tutorId: 'tut_yonas',
      periodStart: makeEatDate(-11),
      periodEnd: makeEatDate(-5),
      topicsCovered: 'Diagnostic Baseline: Fractions, Equivalent Denominators & Word Problems',
      masteryScore: 3,
      assessmentPercent: 72,
      isBaseline: true,
      areasOfImprovement: 'Finding lowest common denominators quickly for unlike fractions',
      attentionAreas: 'Translating two-step Amharic/English word problems into fraction equations',
      recommendations: 'Complete 6 visual fraction-bar comparison exercises prior to Friday online lesson.',
      behavioralNotes: {
        participation: 4,
        motivation: 5,
        confidence: 4,
        engagement: 4,
        comment: 'Enthusiastic and focused on screen sharing; enjoys step-by-step puzzles.',
      },
      createdAt: makeEatIso(-5, 18, 30),
    },
  ];

  const feedback: ParentFeedback[] = [
    {
      id: 'fb_hist_1',
      bookingId: 'bkg_hist_yonas_1',
      parentId: 'par_hist_bereket',
      tutorId: 'tut_yonas',
      ratings: {
        effectiveness: 3,
        punctuality: 3,
        communication: 2,
        professionalism: 2,
        engagement: 3,
        improvement: 3,
      },
      comment:
        'Chemistry sessions covered the syllabus, though personal schedule disagreements outside class created tension.',
      isFlagged: true,
      isHiddenByAdmin: false,
      flagReason: 'Contains off-topic personal remark unrelated to teaching',
      flaggedByUserId: 'usr_tutor_yonas',
      createdAt: makeEatIso(-18, 15, 20),
      updatedAt: makeEatIso(-18, 15, 20),
    },
    {
      id: 'fb_hist_2',
      bookingId: 'bkg_hist_abebe_1',
      parentId: 'par_hist_rahel',
      tutorId: 'tut_abebe',
      ratings: {
        effectiveness: 5,
        punctuality: 5,
        communication: 5,
        professionalism: 5,
        engagement: 5,
        improvement: 4,
      },
      comment: 'Exceptionally clear IGCSE Physics explanations and always punctual.',
      isFlagged: false,
      isHiddenByAdmin: false,
      createdAt: makeEatIso(-16, 12, 10),
      updatedAt: makeEatIso(-16, 12, 10),
    },
  ];

  const tutorScores: TutorScore[] = [];

  const notifications: AppNotification[] = [
    {
      id: 'notif_seed_1',
      userId: 'usr_parent_selamawit',
      type: 'NEW_PROGRESS_REPORT',
      title: 'New Progress Report Available for Kidus',
      body: 'Abebe Kebede posted a new IGCSE Physics progress report (Mastery 5/5).',
      referenceId: 'prg_3',
      isRead: false,
      channel: 'IN_APP',
      createdAt: makeEatIso(-4, 18, 35),
    },
    {
      id: 'notif_seed_2',
      userId: 'usr_parent_selamawit',
      type: 'LESSON_SCHEDULED',
      title: 'Lesson Confirmed: IGCSE Physics',
      body: 'Upcoming session with Abebe Kebede is scheduled in Bole Atlas.',
      referenceId: 'les_2',
      isRead: true,
      channel: 'IN_APP',
      createdAt: makeEatIso(-2, 11, 0),
    },
    {
      id: 'notif_seed_3',
      userId: 'usr_tutor_abebe',
      type: 'NEW_BOOKING_REQUEST',
      title: 'New Trial Request: IGCSE Mathematics',
      body: 'Selamawit Tadesse requested an Online Trial session for Kidus Tadesse.',
      referenceId: 'bkg_kidus_abebe_math_req',
      isRead: false,
      channel: 'IN_APP',
      createdAt: makeEatIso(-1, 14, 35),
    },
    {
      id: 'notif_seed_4',
      userId: 'usr_tutor_abebe',
      type: 'NEW_VERIFIED_FEEDBACK',
      title: 'New Verified Parent Review Received',
      body: 'Rahel Tesfaye submitted a 4.8★ verified parent evaluation for IGCSE Physics.',
      referenceId: 'fb_hist_2',
      isRead: false,
      channel: 'IN_APP',
      createdAt: makeEatIso(-16, 12, 15),
    },
    {
      id: 'notif_seed_5',
      userId: 'usr_admin_tigist',
      type: 'TUTOR_VERIFICATION_PENDING',
      title: '1 Pending Tutor Verification: Dawit Hailu',
      body: 'Dawit Hailu submitted BSc Mathematics credentials awaiting Admin KYC review.',
      referenceId: 'tut_dawit',
      isRead: false,
      channel: 'IN_APP',
      createdAt: makeEatIso(-2, 9, 30),
    },
    {
      id: 'notif_seed_6',
      userId: 'usr_admin_tigist',
      type: 'FEEDBACK_FLAGGED',
      title: '1 Flagged Review Awaiting Moderation',
      body: 'Yonas Alemayehu flagged a parent review for off-topic personal remarks.',
      referenceId: 'fb_hist_1',
      isRead: false,
      channel: 'IN_APP',
      createdAt: makeEatIso(-3, 15, 25),
    },
  ];

  const messages: ChatMessage[] = [
    {
      id: 'msg_1',
      bookingId: 'bkg_kidus_abebe',
      senderUserId: 'usr_tutor_abebe',
      senderRole: 'TUTOR',
      senderName: 'Abebe Kebede',
      body: 'Selamawit & Kidus — I uploaded the IGCSE Physics Paper 4 Kinematics & Graphs past paper. Kidus, please work through Questions 1–4 before Wednesday.',
      isParentSupervised: true,
      createdAt: makeEatIso(-3, 17, 15),
    },
    {
      id: 'msg_2',
      bookingId: 'bkg_kidus_abebe',
      senderUserId: 'usr_student_kidus',
      senderRole: 'STUDENT',
      senderName: 'Kidus Tadesse',
      body: 'Thank you Teacher Abebe! I solved Questions 1–3 and want to review the deceleration gradient in Question 4(b) during our next session.',
      isParentSupervised: true,
      createdAt: makeEatIso(-2, 18, 40),
    },
    {
      id: 'msg_3',
      bookingId: 'bkg_kidus_abebe',
      senderUserId: 'usr_parent_selamawit',
      senderRole: 'PARENT',
      senderName: 'Selamawit Tadesse',
      body: 'Thanks Abebe for sharing the practice set early. Kidus has set aside 45 minutes tonight to review Question 4(b) before your lesson.',
      isParentSupervised: true,
      createdAt: makeEatIso(-2, 19, 10),
    },
    {
      id: 'msg_4',
      bookingId: 'bkg_maya_yonas_online',
      senderUserId: 'usr_tutor_yonas',
      senderRole: 'TUTOR',
      senderName: 'Yonas Alemayehu',
      body: 'Hello Selamawit, our Google Meet room (https://meet.google.com/brp-eth-math) is confirmed for the upcoming Grade 5 Fractions online lesson.',
      isParentSupervised: true,
      createdAt: makeEatIso(-1, 16, 0),
    },
  ];

  const learningMaterials: LearningMaterial[] = [
    {
      id: 'mat_1',
      bookingId: 'bkg_kidus_abebe',
      studentId: 'stu_kidus',
      tutorId: 'tut_abebe',
      title: 'IGCSE Physics Paper 4 — Kinematics & Graphs',
      type: 'PAST_PAPER',
      description:
        'Timed Cambridge Paper 4 structured questions covering speed–time graphs, acceleration, and stopping distance.',
      resourceLabel: 'IGCSE_0625_Paper4_Kinematics.pdf',
      completedByStudent: true,
      createdAt: makeEatIso(-6, 15, 0),
    },
    {
      id: 'mat_2',
      bookingId: 'bkg_kidus_abebe',
      studentId: 'stu_kidus',
      tutorId: 'tut_abebe',
      title: 'Forces & Momentum Practice Worksheet',
      type: 'ASSIGNMENT',
      description:
        'Complete Questions 1–6 showing clear free-body diagrams, resultant forces, and SI unit conversions.',
      resourceLabel: 'Forces_Momentum_Practice_W4.pdf',
      dueDate: makeEatDate(2),
      completedByStudent: false,
      createdAt: makeEatIso(-2, 16, 30),
    },
    {
      id: 'mat_3',
      bookingId: 'bkg_maya_yonas_online',
      studentId: 'stu_maya',
      tutorId: 'tut_yonas',
      title: 'Grade 5 Fractions Visual Study Guide',
      type: 'WORKSHEET',
      description:
        'Visual fraction-bar comparison exercises for finding lowest common denominators and equivalent fractions.',
      resourceLabel: 'Grade5_Fractions_Visual_Guide.pdf',
      completedByStudent: false,
      createdAt: makeEatIso(-3, 14, 0),
    },
  ];

  const manualPayments: ManualPaymentRecord[] = [
    {
      id: 'pay_1',
      bookingId: 'bkg_kidus_abebe',
      parentId: 'par_selamawit',
      amountEtb: 1700,
      lessonsCovered: 2,
      referenceNote: 'CBE Mobile Transfer Ref #FT2611982',
      method: 'OFFLINE_MANUAL',
      confirmedAt: makeEatIso(-3, 10, 45),
    },
  ];

  const notificationPreferences: NotificationPreferences[] = [
    { userId: 'usr_parent_selamawit', inApp: true, email: true, sms: false },
    { userId: 'usr_tutor_abebe', inApp: true, email: true, sms: false },
    { userId: 'usr_tutor_dawit', inApp: true, email: true, sms: false },
    { userId: 'usr_student_kidus', inApp: true, email: false, sms: false },
    { userId: 'usr_admin_tigist', inApp: true, email: true, sms: false },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'aud_1',
      actorUserId: 'usr_admin_tigist',
      actorRole: 'ADMIN',
      actorName: 'Tigist Bekele',
      action: 'TUTOR_VERIFIED',
      targetType: 'TUTOR',
      targetId: 'tut_abebe',
      summary: 'Verified Abebe Kebede (MSc Physics, Addis Ababa University) for public discovery.',
      createdAt: '2026-08-20T09:15:00.000Z',
    },
    {
      id: 'aud_2',
      actorUserId: 'usr_admin_tigist',
      actorRole: 'ADMIN',
      actorName: 'Tigist Bekele',
      action: 'TUTOR_VERIFIED',
      targetType: 'TUTOR',
      targetId: 'tut_yonas',
      summary: 'Verified Yonas Alemayehu (BSc Chemical Engineering, AASTU) for public discovery.',
      createdAt: '2026-09-08T11:30:00.000Z',
    },
    {
      id: 'aud_3',
      actorUserId: 'usr_admin_tigist',
      actorRole: 'ADMIN',
      actorName: 'Tigist Bekele',
      action: 'TUTOR_VERIFIED',
      targetType: 'TUTOR',
      targetId: 'tut_hanna',
      summary: 'Verified Hanna Girma (BA English & Biology Minor, AAU) for public discovery.',
      createdAt: '2026-11-15T14:00:00.000Z',
    },
    {
      id: 'aud_4',
      actorUserId: 'usr_admin_tigist',
      actorRole: 'ADMIN',
      actorName: 'Tigist Bekele',
      action: 'CONFIG_BASELINE',
      targetType: 'CONFIG',
      targetId: 'system_config',
      summary:
        'Initialized PO-03 Bayesian ranking weights (35/25/15/15/10, C=4.2, m=5), minLessonsForReview=2, and PO-06 retention=1095 days.',
      createdAt: '2026-08-01T07:30:00.000Z',
    },
  ];

  const initialState: MockDatabaseState = {
    schemaVersion: MOCK_SCHEMA_VERSION,
    currentUserId: null,
    users,
    credentials,
    parents,
    students,
    tutors,
    qualifications,
    curricula: SEED_CURRICULA,
    grades: SEED_GRADES,
    subjects: SEED_SUBJECTS,
    tutorSubjectMappings,
    tutorAvailability,
    bookings,
    lessons,
    attendance,
    safetyReports,
    progressReports,
    feedback,
    tutorScores,
    notifications,
    messages,
    learningMaterials,
    manualPayments,
    notificationPreferences,
    auditLogs,
    locations: [...SEED_ADDIS_ABABA_LOCATIONS],
    systemConfig: {
      ...DEFAULT_SYSTEM_CONFIG,
      rankingWeights: { ...DEFAULT_SYSTEM_CONFIG.rankingWeights },
    },
  };

  recalculateAllTutorScoresSync(initialState);
  return initialState;
}
