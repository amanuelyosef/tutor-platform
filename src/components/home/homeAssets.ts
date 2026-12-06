export const HOME_IMAGES = {
  hero: {
    src: '/images/home/hero-home-tutoring.jpg',
    alt: 'Verified Ethiopian tutor mentoring a focused high-school student in a sunlit Addis Ababa home with a smiling mother nearby',
  },
  inHome: {
    src: '/images/home/learning-in-home.jpg',
    alt: 'One-on-one in-home tutoring session at a bright wooden study table with notebooks and calm mentorship',
  },
  online: {
    src: '/images/home/learning-online.jpg',
    alt: 'Smiling K–12 student attending an interactive online lesson with headphones and laptop in a sunlit study room',
  },
} as const;

export interface ParentStoryItem {
  id: string;
  outcome: string;
  quote: string;
  parentName: string;
  initials: string;
  neighborhood: string;
  studentTrack: string;
}

/**
 * Representative Addis Ababa family outcomes highlighting parent confidence & transparency.
 */
export const PARENT_STORIES: ParentStoryItem[] = [
  {
    id: 'story_bole_igcse',
    outcome: 'IGCSE Physics Confidence',
    quote:
      'Within four lessons, my son moved from avoiding physics homework to explaining kinematics at the dinner table. Knowing his tutor’s MSc degree was checked gave us immediate peace of mind.',
    parentName: 'Selamawit T.',
    initials: 'ST',
    neighborhood: 'Bole',
    studentTrack: 'Cambridge IGCSE Parent',
  },
  {
    id: 'story_cmc_primary',
    outcome: 'Grade 5 Reading & Math',
    quote:
      'Having a gentle, vetted tutor come to our home in CMC twice a week transformed study time. Every Friday I read a clear summary of what improved and what comes next.',
    parentName: 'Rahel M.',
    initials: 'RM',
    neighborhood: 'CMC / Summit',
    studentTrack: 'Primary School Parent',
  },
  {
    id: 'story_old_airport_g12',
    outcome: 'Structured Exam Readiness',
    quote:
      'Between school and exam stress, we needed structure—not guesswork. Transparent hourly rates in ETB and weekly mastery notes helped our daughter stay calm and consistent.',
    parentName: 'Dawit B.',
    initials: 'DB',
    neighborhood: 'Old Airport',
    studentTrack: 'Grade 12 Parent',
  },
];
