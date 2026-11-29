import type { Curriculum, GradeLevel, Subject } from '@/types/domain';

export const SEED_CURRICULA: Curriculum[] = [
  {
    id: 'curr_cambridge',
    code: 'CAMBRIDGE',
    name: 'Cambridge International',
    description:
      'Globally recognized international K–12 pathway from Cambridge Early Years through IGCSE and AS & A Levels.',
    isActive: true,
  },
  {
    id: 'curr_eth_nat',
    code: 'ETH_NAT',
    name: 'Ethiopian National Curriculum',
    description:
      'Ethiopian Ministry of Education national K–12 track covering Pre-Primary through Grade 12 national examinations.',
    isActive: true,
  },
];

export const SEED_GRADES: GradeLevel[] = [
  // Cambridge International (sortOrder 1–6)
  {
    id: 'grade_cam_ey',
    curriculumId: 'curr_cambridge',
    name: 'Cambridge Early Years',
    educationLevel: 'PRESCHOOL',
    sortOrder: 1,
  },
  {
    id: 'grade_cam_pri',
    curriculumId: 'curr_cambridge',
    name: 'Cambridge Primary (Years 1–6)',
    educationLevel: 'ELEMENTARY',
    sortOrder: 2,
  },
  {
    id: 'grade_cam_low',
    curriculumId: 'curr_cambridge',
    name: 'Cambridge Lower Secondary (Years 7–9)',
    educationLevel: 'MIDDLE',
    sortOrder: 3,
  },
  {
    id: 'grade_cam_igcse',
    curriculumId: 'curr_cambridge',
    name: 'Cambridge IGCSE (Years 10–11)',
    educationLevel: 'HIGH_SCHOOL',
    sortOrder: 4,
  },
  {
    id: 'grade_cam_as',
    curriculumId: 'curr_cambridge',
    name: 'Cambridge International AS Level',
    educationLevel: 'HIGH_SCHOOL',
    sortOrder: 5,
  },
  {
    id: 'grade_cam_a',
    curriculumId: 'curr_cambridge',
    name: 'Cambridge International A Level',
    educationLevel: 'HIGH_SCHOOL',
    sortOrder: 6,
  },

  // Ethiopian National Curriculum (sortOrder 1–8)
  {
    id: 'grade_eth_kg',
    curriculumId: 'curr_eth_nat',
    name: 'Pre-Primary (KG 1–3)',
    educationLevel: 'PRESCHOOL',
    sortOrder: 1,
  },
  {
    id: 'grade_eth_g1_4',
    curriculumId: 'curr_eth_nat',
    name: 'Grades 1–4 (Lower Primary)',
    educationLevel: 'ELEMENTARY',
    sortOrder: 2,
  },
  {
    id: 'grade_eth_g5_6',
    curriculumId: 'curr_eth_nat',
    name: 'Grades 5–6 (Upper Primary)',
    educationLevel: 'ELEMENTARY',
    sortOrder: 3,
  },
  {
    id: 'grade_eth_g7_8',
    curriculumId: 'curr_eth_nat',
    name: 'Grades 7–8 (Middle School)',
    educationLevel: 'MIDDLE',
    sortOrder: 4,
  },
  {
    id: 'grade_eth_g9',
    curriculumId: 'curr_eth_nat',
    name: 'Grade 9',
    educationLevel: 'HIGH_SCHOOL',
    sortOrder: 5,
  },
  {
    id: 'grade_eth_g10',
    curriculumId: 'curr_eth_nat',
    name: 'Grade 10',
    educationLevel: 'HIGH_SCHOOL',
    sortOrder: 6,
  },
  {
    id: 'grade_eth_g11',
    curriculumId: 'curr_eth_nat',
    name: 'Grade 11',
    educationLevel: 'HIGH_SCHOOL',
    sortOrder: 7,
  },
  {
    id: 'grade_eth_g12',
    curriculumId: 'curr_eth_nat',
    name: 'Grade 12',
    educationLevel: 'HIGH_SCHOOL',
    sortOrder: 8,
  },
];

export const SEED_SUBJECTS: Subject[] = [
  // Cambridge International (10)
  {
    id: 'subj_cam_math',
    curriculumId: 'curr_cambridge',
    name: 'Mathematics',
    category: 'STEM',
    isActive: true,
  },
  {
    id: 'subj_cam_add_math',
    curriculumId: 'curr_cambridge',
    name: 'Additional Mathematics',
    category: 'STEM',
    isActive: true,
  },
  {
    id: 'subj_cam_physics',
    curriculumId: 'curr_cambridge',
    name: 'Physics',
    category: 'Sciences',
    isActive: true,
  },
  {
    id: 'subj_cam_chemistry',
    curriculumId: 'curr_cambridge',
    name: 'Chemistry',
    category: 'Sciences',
    isActive: true,
  },
  {
    id: 'subj_cam_biology',
    curriculumId: 'curr_cambridge',
    name: 'Biology',
    category: 'Sciences',
    isActive: true,
  },
  {
    id: 'subj_cam_english',
    curriculumId: 'curr_cambridge',
    name: 'English First Language',
    category: 'Languages',
    isActive: true,
  },
  {
    id: 'subj_cam_ict',
    curriculumId: 'curr_cambridge',
    name: 'ICT',
    category: 'Technology',
    isActive: true,
  },
  {
    id: 'subj_cam_cs',
    curriculumId: 'curr_cambridge',
    name: 'Computer Science',
    category: 'Technology',
    isActive: true,
  },
  {
    id: 'subj_cam_econ',
    curriculumId: 'curr_cambridge',
    name: 'Economics',
    category: 'Humanities & Business',
    isActive: true,
  },
  {
    id: 'subj_cam_bus',
    curriculumId: 'curr_cambridge',
    name: 'Business Studies',
    category: 'Humanities & Business',
    isActive: true,
  },

  // Ethiopian National Curriculum (9)
  {
    id: 'subj_eth_math',
    curriculumId: 'curr_eth_nat',
    name: 'Mathematics',
    category: 'STEM',
    isActive: true,
  },
  {
    id: 'subj_eth_gensci',
    curriculumId: 'curr_eth_nat',
    name: 'General Science',
    category: 'Sciences',
    isActive: true,
  },
  {
    id: 'subj_eth_physics',
    curriculumId: 'curr_eth_nat',
    name: 'Physics',
    category: 'Sciences',
    isActive: true,
  },
  {
    id: 'subj_eth_chemistry',
    curriculumId: 'curr_eth_nat',
    name: 'Chemistry',
    category: 'Sciences',
    isActive: true,
  },
  {
    id: 'subj_eth_biology',
    curriculumId: 'curr_eth_nat',
    name: 'Biology',
    category: 'Sciences',
    isActive: true,
  },
  {
    id: 'subj_eth_english',
    curriculumId: 'curr_eth_nat',
    name: 'English',
    category: 'Languages',
    isActive: true,
  },
  {
    id: 'subj_eth_amharic',
    curriculumId: 'curr_eth_nat',
    name: 'Amharic',
    category: 'Languages',
    isActive: true,
  },
  {
    id: 'subj_eth_civics',
    curriculumId: 'curr_eth_nat',
    name: 'Civics & Ethical Education',
    category: 'Humanities & Social',
    isActive: true,
  },
  {
    id: 'subj_eth_econ',
    curriculumId: 'curr_eth_nat',
    name: 'Economics',
    category: 'Humanities & Social',
    isActive: true,
  },
];
