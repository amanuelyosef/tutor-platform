import { DEFAULT_SYSTEM_CONFIG } from '@/config/policyDefaults';
import type {
  AppNotification,
  AttendanceRecord,
  Booking,
  Curriculum,
  GradeLevel,
  Lesson,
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
    sublabel: 'Verified Tutor • Rank #1 (91.4)',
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
  locations: string[];
  systemConfig: SystemConfig;
}

export const MOCK_SCHEMA_VERSION = 3;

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
      periodStart: '2026-11-02',
      periodEnd: '2026-11-23',
      topicsCovered: 'IGCSE Forces, Momentum, and Distance–Time Graphs',
      masteryScore: 4,
      assessmentPercent: 84,
      isBaseline: true,
      areasOfImprovement: 'Unit conversions in multi-step acceleration questions',
      attentionAreas: 'Checking vector direction signs under timed exam conditions',
      recommendations: 'Complete 2 timed IGCSE Paper 4 kinematics questions before Tuesday.',
      behavioralNotes: {
        participation: 5,
        motivation: 4,
        confidence: 4,
        engagement: 5,
        comment: 'Asks thoughtful conceptual questions during graph interpretation exercises.',
      },
      createdAt: '2026-11-23T18:30:00+03:00',
    },
  ];

  const feedback: ParentFeedback[] = [];

  const tutorScores: TutorScore[] = [
    {
      tutorId: 'tut_abebe',
      overallScore: 91.4,
      componentScores: {
        bayesianRating: 92,
        completionReliability: 96,
        punctualityRate: 94,
        studentProgressDelta: 86,
        profileConsistency: 90,
      },
      completedLessonsCount: 48,
      verifiedReviewsCount: 14,
      rankPosition: 1,
      calculatedAt: '2026-11-28T06:00:00.000Z',
    },
    {
      tutorId: 'tut_yonas',
      overallScore: 88.2,
      componentScores: {
        bayesianRating: 89,
        completionReliability: 93,
        punctualityRate: 91,
        studentProgressDelta: 82,
        profileConsistency: 88,
      },
      completedLessonsCount: 31,
      verifiedReviewsCount: 9,
      rankPosition: 2,
      calculatedAt: '2026-11-28T06:00:00.000Z',
    },
    {
      tutorId: 'tut_hanna',
      overallScore: 84.5,
      componentScores: {
        bayesianRating: 84,
        completionReliability: 92,
        punctualityRate: 90,
        studentProgressDelta: 78,
        profileConsistency: 82,
      },
      completedLessonsCount: 4,
      verifiedReviewsCount: 1,
      rankPosition: 3,
      calculatedAt: '2026-11-28T06:00:00.000Z',
    },
  ];

  const notifications: AppNotification[] = [];

  return {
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
    locations: [...SEED_ADDIS_ABABA_LOCATIONS],
    systemConfig: {
      ...DEFAULT_SYSTEM_CONFIG,
      rankingWeights: { ...DEFAULT_SYSTEM_CONFIG.rankingWeights },
    },
  };
}
