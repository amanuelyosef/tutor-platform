# Phase 2 Implementation Plan — Profiles, Tutor KYC Onboarding, Admin Verification & Discovery Marketplace

> **Execution Handoff Document**
> **Prerequisite:** Phase 1 is complete and verified (`Vite + React + TypeScript + Tailwind CSS v4 + React Router + Lucide + Mock Store`).
> **Scope:** Build ONLY Phase 2 in this session. Keep Phase 3–5 routes mounted on `<PhasePlaceholderPage />`. Do NOT wire live Firestore yet (continue using `mockStore` behind typed service interfaces so Phase 6 remains a clean swap).
> **Source Specifications:**
> - `Tutoring_Platform_SRS_v1_Initial_Draft.docx` (`FR-006` – `FR-019`)
> - `Tutoring_Platform_Engineering_Implementation_Guideline_v2.docx` (Sections 1.1, 3, 4, 5.1, 5.2, 6, 10)

---

## 1. Phase 2 Objective & Core End-to-End Loops

Phase 2 turns the Phase 1 shell into a live, interactive two-sided marketplace across **Parent**, **Tutor**, and **Admin** portals. When finished, a reviewer must be able to execute these **three real end-to-end loops** in one browser session:

1. **Multi-Child Parent Management (`FR-006` – `FR-009`, `PO-01`):**
   Parent creates/edits multiple children with dynamically loaded Cambridge / Ethiopian National curricula, grades, subjects, learning needs, and optional supervised student login toggle.
2. **Tutor KYC Onboarding → Admin Verification → Visibility Gate (`FR-010` – `FR-014`):**
   A `PENDING` tutor (e.g., *Dawit Hailu* or a newly registered tutor) completes the 4-step profile & credential wizard → remains **strictly hidden** from Parent Search → Admin inspects credentials in `/admin/verifications` and clicks **Approve** → Tutor immediately flips to `VERIFIED` and appears in Parent Search! (If Admin **Rejects** with a reason, Tutor sees the exact feedback on `/tutor/profile` and can resubmit.)
3. **Data-Driven Curriculum Extensibility + Faceted Discovery (`FR-015` – `FR-019`):**
   Admin adds a new curriculum (e.g., `IB`) or subject/location in `/admin/curricula` → it immediately appears in Parent Child Setup, Tutor Teaching Matrix, and Parent Discovery filters without touching code. Parents filter verified tutors by child match, curriculum, grade, subject, Addis Ababa sub-city, delivery mode, ETB rate, experience, and day availability, and inspect public profiles with **strict PII masking** until a booking is `ACCEPTED`.

---

## 2. Phase 1 Codebase Audit & Necessary Clean Adjustments

Before building new pages, make these exact targeted refinements to existing Phase 1 files:

1. **Enrich `src/data/seedMockData.ts` & bump `MOCK_SCHEMA_VERSION = 2`:**
   - Currently `tutorAvailability` only has slots for `tut_abebe` and `tut_dawit`, and `tutorSubjectMappings` is missing a few subjects listed in `tutors[].subjectIds`.
   - Add realistic `tutorAvailability` slots for `tut_hanna` (e.g., Tue/Thu `15:30–18:30`, Sat `10:00–13:00`) and `tut_yonas` (e.g., Mon/Wed/Fri `16:00–19:00`).
   - Complete `tutorSubjectMappings` so every tutor's `subjectIds` has a matching `TutorSubjectMapping` row:
     - `tut_abebe`: add `curr_eth_nat / subj_eth_physics (grade_eth_g9 .. grade_eth_g12)`
     - `tut_dawit`: add `curr_cambridge / subj_cam_math (grade_cam_low .. grade_cam_igcse)`
     - `tut_hanna`: add `curr_cambridge / subj_cam_biology (grade_cam_pri .. grade_cam_low)`
     - `tut_yonas`: add `curr_eth_nat / subj_eth_math (grade_eth_g9 .. grade_eth_g12)` and `curr_cambridge / subj_cam_chemistry (grade_cam_low .. grade_cam_igcse)`
   - Increment `export const MOCK_SCHEMA_VERSION = 2;` so existing browsers with Phase 1 `localStorage` automatically re-hydrate the enriched seed data cleanly via `mockStore.ts`.
2. **Update `src/config/navigation.ts`:**
   - Remove `phaseTag: 'P2'` from these 5 nav items (they are now live!):
     - `/parent/children`
     - `/parent/discover`
     - `/tutor/profile`
     - `/admin/verifications`
     - `/admin/curricula`
   - Leave `P3`, `P4`, `P5` tags intact.
3. **Update `src/context/AuthContext.tsx`:**
   - Add `bumpDataVersion: () => void` to `AuthContextValue` (`setDataVersion((v) => v + 1)`) so any mutation (verifying a tutor, adding a child, adding a curriculum) can notify mounted dashboards/headers cleanly.
4. **Update Phase 1 Dashboard Card Copy:**
   - In `ParentDashboardPage.tsx`, `TutorDashboardPage.tsx`, and `AdminDashboardPage.tsx`, remove `(Phase 2)` suffixes from quick-action card descriptions so the UI reads cleanly as live functionality.

---

## 3. New Reusable UI Primitives (`src/components/ui/`)

Phase 1 already provides `Alert`, `Avatar`, `Badge`, `Button`, `Card`, `Input`, `Select`, and `Skeleton`. Add these **4 lightweight primitives** matching the existing Tailwind v4 tokens (`brand-700`, `border-subtle`, `surface-card`, `surface-canvas`, `text-primary`, `text-secondary`):

1. **`src/components/ui/Modal.tsx`**
   - Props: `isOpen: boolean`, `onClose: () => void`, `title: string`, `description?: string`, `size?: 'sm' | 'md' | 'lg' | 'xl'`, `children: ReactNode`, `footer?: ReactNode`.
   - Behavior: Closes on Escape key or backdrop click; locks body scroll while open; sticky header & footer with scrollable body so tall forms work cleanly on `360px` mobile screens.
2. **`src/components/ui/Textarea.tsx`**
   - ForwardRef component matching `Input.tsx` props (`label`, `helperText`, `error`, `required`, `maxLength`, `showCount?: boolean`).
3. **`src/components/ui/Toggle.tsx`**
   - Accessible `role="switch"` toggle button (`checked`, `onChange`, `label`, `description?`, `disabled?`). Used for `PO-01` student login toggle and Admin curriculum/subject active toggles.
4. **`src/components/ui/EmptyState.tsx`**
   - Props: `icon: LucideIcon`, `title: string`, `description: string`, `action?: ReactNode`, `className?: string`.

---

## 4. Exact New & Expanded Services (`src/services/`)

All business logic and RBAC/visibility rules MUST live inside the service layer (`src/services/mock/*`), never ad-hoc inside page JSX, so Phase 6 Firebase wiring stays drop-in clean.

### 4.1 `src/services/interfaces/studentService.ts` + `src/services/mock/mockStudentService.ts`
Implement `IStudentService`:
```ts
export interface StudentFormPayload {
  fullName: string;
  dateOfBirth: string;
  educationLevel: EducationLevel;
  curriculumId: string;
  gradeId: string;
  schoolName?: string;
  requiredSubjectIds: string[];
  learningNeeds: string;
  enableStudentLogin: boolean;
  studentEmail?: string; // Optional when enableStudentLogin = true
}

export interface StudentWithAccountInfo {
  student: StudentProfile;
  studentLoginEmail: string | null;
}

export interface IStudentService {
  getStudentsByParentUserId(parentUserId: string): Promise<StudentWithAccountInfo[]>;
  createStudent(parentUserId: string, payload: StudentFormPayload): Promise<StudentWithAccountInfo>;
  updateStudent(
    parentUserId: string,
    studentId: string,
    payload: StudentFormPayload,
  ): Promise<StudentWithAccountInfo>;
  deleteStudent(parentUserId: string, studentId: string): Promise<void>;
}
```
**Mock Implementation Rules:**
- Resolve `parent = state.parents.find(p => p.userId === parentUserId)`. Throw if missing.
- On `createStudent` / `updateStudent`:
  - Validate `fullName.trim().length >= 2`, `curriculumId`, `gradeId`, and at least 1 `requiredSubjectIds`.
  - **K–12 Supervised Login (`FR-006`, `PO-01`):**
    - If `payload.enableStudentLogin` is `true` and `student.userId === null`: create a new `User` with `role: 'STUDENT'`, `status: 'ACTIVE'`, email either `payload.studentEmail` or auto-generated `${slug(fullName)}.student@demo.et`, password `DEMO_PASSWORD`, and link `student.userId = newUser.id`.
    - If `payload.enableStudentLogin` is `false` and `student.userId !== null`: unlink (`student.userId = null`) and set that student `User.status = 'SUSPENDED'` (soft-disable rather than destructive delete).
- On `updateStudent` / `deleteStudent`:
  - **Ownership Guard:** Verify `student.parentId === parent.id` before mutating.
  - On `deleteStudent`: block deletion if any booking with `status === 'ACTIVE' || status === 'REQUESTED' || status === 'ACCEPTED'` references `studentId`, throwing a user-friendly error.

### 4.2 `src/services/interfaces/tutorService.ts` + `src/services/mock/mockTutorService.ts`
Implement `ITutorService` covering Tutor Onboarding, Admin Verification, and Parent Discovery:

```ts
export interface TutorFullBundle {
  tutor: TutorProfile;
  qualifications: Qualification[];
  subjectMappings: TutorSubjectMapping[];
  availability: TutorAvailabilitySlot[];
  score: TutorScore | null;
}

export interface TutorProfileUpdatePayload {
  fullName: string;
  photoUrl?: string;
  bio: string;
  yearsExperience: number;
  deliveryMode: DeliveryMode;
  serviceAreas: string[];
  hourlyRateEtb: number;
  privateContact: {
    phone: string;
    email: string;
    exactAddress?: string;
  };
}

export interface AddQualificationPayload {
  degreeTitle: string;
  institution: string;
  graduationYear: number;
  documentName: string;
  documentUrl: string;
}

export interface TutorSearchFilters {
  searchQuery?: string;
  curriculumId?: string;
  gradeId?: string;
  subjectId?: string;
  deliveryMode?: DeliveryMode | 'ALL';
  subCity?: string;
  maxHourlyRateEtb?: number;
  minYearsExperience?: number;
  dayOfWeek?: number; // 0..6
  childId?: string;   // Enables tailored recommendation scoring (FR-017)
  sortBy?: 'RECOMMENDED' | 'HIGHEST_SCORE' | 'LOWEST_RATE' | 'MOST_EXPERIENCED';
}

/**
 * Sanitized public tutor model — privateContact is strictly omitted!
 */
export type PublicTutorProfile = Omit<TutorProfile, 'privateContact'>;

export interface TutorDiscoveryItem {
  tutor: PublicTutorProfile;
  score: TutorScore | null;
  subjectMappings: TutorSubjectMapping[];
  availability: TutorAvailabilitySlot[];
  verifiedQualificationCount: number;
  matchScore: number;       // 0..100 composite match + performance score
  matchReasons: string[];   // e.g., ["Matches IGCSE Physics", "Serves Bole", "Rank #1 Verified"]
}

export interface TutorPublicDetail {
  tutor: PublicTutorProfile;
  score: TutorScore | null;
  subjectMappings: TutorSubjectMapping[];
  availability: TutorAvailabilitySlot[];
  /**
   * Public summary of verified credentials — raw documentUrl is NEVER exposed to parents!
   */
  verifiedCredentials: Array<{
    id: string;
    degreeTitle: string;
    institution: string;
    graduationYear: number;
    verifiedAt?: string;
  }>;
  hasAcceptedBooking: boolean;
  /**
   * Strictly null unless current parent has an ACCEPTED/ACTIVE/COMPLETED booking with this tutor.
   */
  unlockedContact: TutorProfile['privateContact'] | null;
}

export interface ITutorService {
  // Tutor Self-Service (FR-010 to FR-012)
  getTutorBundleByUserId(userId: string): Promise<TutorFullBundle | null>;
  updateTutorProfile(userId: string, payload: TutorProfileUpdatePayload): Promise<TutorProfile>;
  resubmitForVerification(userId: string): Promise<TutorProfile>;
  addQualification(userId: string, payload: AddQualificationPayload): Promise<Qualification>;
  removeQualification(userId: string, qualificationId: string): Promise<void>;
  saveSubjectMappings(
    userId: string,
    mappings: Array<Omit<TutorSubjectMapping, 'id' | 'tutorId'>>,
  ): Promise<TutorSubjectMapping[]>;
  saveAvailabilitySlots(
    userId: string,
    slots: Array<Omit<TutorAvailabilitySlot, 'id' | 'tutorId'>>,
  ): Promise<TutorAvailabilitySlot[]>;

  // Admin KYC Queue (FR-013 to FR-014)
  getTutorsForAdmin(statusFilter?: TutorVerificationStatus | 'ALL'): Promise<TutorFullBundle[]>;
  verifyTutor(tutorId: string, adminUserId: string): Promise<TutorProfile>;
  rejectTutor(tutorId: string, adminUserId: string, reason: string): Promise<TutorProfile>;

  // Parent Discovery & Public Detail (FR-014 to FR-019)
  searchVerifiedTutors(
    filters: TutorSearchFilters,
    parentUserId?: string,
  ): Promise<TutorDiscoveryItem[]>;
  getVerifiedTutorPublicDetail(
    tutorId: string,
    parentUserId?: string,
  ): Promise<TutorPublicDetail | null>;
}
```

**Critical Business Logic Rules in `mockTutorService.ts`:**
1. **Sync Denormalized Arrays on `saveSubjectMappings`:** Whenever a tutor saves `TutorSubjectMapping[]`, automatically recompute and persist `tutor.curriculumIds = unique(mappings.map(m => m.curriculumId))` and `tutor.subjectIds = unique(mappings.map(m => m.subjectId))` so Firestore-compatible discovery filters stay accurate.
2. **Availability Validation (`saveAvailabilitySlots`):** Validate `startTime < endTime` and reject overlapping time intervals on the same `dayOfWeek`.
3. **Admin `verifyTutor`:**
   - Sets `tutor.verificationStatus = 'VERIFIED'` and clears `tutor.rejectionReason`.
   - Stamps `verifiedBy = adminUserId` and `verifiedAt = nowIso` on all qualifications belonging to that tutor.
   - If the tutor has no entry in `state.tutorScores`, creates an initial cold-start `TutorScore` (or leaves `score: null` while keeping `tutor.isNewTutor = true`) — recommended: leave `score: null` when `completedLessonsCount === 0` so the **"New Verified Tutor"** cold-start badge renders cleanly!
   - Appends an `AppNotification` for `tutor.userId` (`type: 'TUTOR_VERIFIED'`).
4. **Admin `rejectTutor`:**
   - Requires `reason.trim().length >= 10`.
   - Sets `tutor.verificationStatus = 'REJECTED'` and `tutor.rejectionReason = reason.trim()`.
   - Appends an `AppNotification` for `tutor.userId` (`type: 'TUTOR_REJECTED'`).
5. **Discovery Hard Visibility Gate (`FR-014`):**
   - `searchVerifiedTutors` MUST start with `state.tutors.filter((t) => t.verificationStatus === 'VERIFIED')`. `PENDING` and `REJECTED` tutors MUST NEVER be returned.
   - Grade filtering (`filters.gradeId`): Look up selected `GradeLevel.sortOrder` and check if the tutor has at least one `TutorSubjectMapping` where `mapping.curriculumId === grade.curriculumId` AND `minGrade.sortOrder <= grade.sortOrder <= maxGrade.sortOrder` (and `mapping.subjectId === filters.subjectId` if `subjectId` is also selected).
   - Delivery mode filtering:
     - If `filters.deliveryMode === 'PHYSICAL'`: allow tutors with `deliveryMode === 'PHYSICAL' || deliveryMode === 'BOTH'`.
     - If `filters.deliveryMode === 'ONLINE'`: allow tutors with `deliveryMode === 'ONLINE' || deliveryMode === 'BOTH'`.
     - If `filters.deliveryMode === 'BOTH'`: require `deliveryMode === 'BOTH'`.
   - Recommendation Scoring (`FR-017`, `FR-018`, Guideline 5.2):
     - Base performance points (max 50): `score ? (score.overallScore / 100) * 50 : 41` *(gives newly verified tutors a fair cold-start boost so they are discoverable alongside established tutors!)*.
     - Requirement fit points (max 50):
       - Curriculum match (`+15`)
       - Subject match (`+15`, or proportional to child's `requiredSubjectIds`)
       - Grade range match (`+10`)
       - Sub-city proximity match (`+10` when tutor serves selected `subCity` or parent's `subCity`)
     - Build human-readable `matchReasons` (up to 3 concise chips, e.g., `"Matches Kidus's IGCSE Physics"`, `"Serves Bole"`, `"Rank #1 Verified"`, `"New Verified Tutor"`).
   - **PII Stripping (Guideline Sec 6):** Destructure `const { privateContact: _hidden, ...publicTutor } = tutor;` so `privateContact` is NEVER present on `TutorDiscoveryItem` or unbooked `TutorPublicDetail`.

### 4.3 Expand `ICurriculumService` & `mockCurriculumService.ts`
Keep all 4 Phase 1 read methods unchanged, and add Admin Catalog CRUD methods:
```ts
export interface ICurriculumService {
  // Existing Phase 1 reads
  getCurricula(activeOnly?: boolean): Promise<Curriculum[]>;
  getGradesByCurriculum(curriculumId: string): Promise<GradeLevel[]>;
  getSubjectsByCurriculum(curriculumId: string, activeOnly?: boolean): Promise<Subject[]>;
  getLocations(): Promise<string[]>;

  // New Phase 2 Admin taxonomy mutations
  createCurriculum(payload: Omit<Curriculum, 'id'>): Promise<Curriculum>;
  toggleCurriculumActive(curriculumId: string, isActive: boolean): Promise<Curriculum>;
  createGrade(payload: Omit<GradeLevel, 'id'>): Promise<GradeLevel>;
  createSubject(payload: Omit<Subject, 'id'>): Promise<Subject>;
  toggleSubjectActive(subjectId: string, isActive: boolean): Promise<Subject>;
  addLocation(areaName: string): Promise<string[]>;
}
```

### 4.4 Update `src/services/index.ts` & `src/services/interfaces/futureServices.ts`
- Export `studentService` and `tutorService` from `src/services/index.ts` using the same `DATA_PROVIDER === 'mock'` pattern.
- Remove the superseded Phase 2 stubs (`IStudentService`, `ITutorDiscoveryService`, `TutorSearchFilters`) from `futureServices.ts` so there are zero duplicate type names.

---

## 5. Detailed Screen & Component Specifications

### 5.1 Parent — My Children & Student Profiles (`/parent/children`)
- **Files:**
  - `src/pages/parent/ParentChildrenPage.tsx`
  - `src/components/parent/ChildProfileModal.tsx`
- **Layout & Features:**
  - Page header with title *"My Children"*, count badge, and primary **"Add Child Profile"** button.
  - Child Cards Grid (1 col mobile, 2 cols desktop):
    - Student full name, computed age (from `dateOfBirth`), school name, `Student Login Enabled` (shows student login email) vs. `Parent-Managed Only` badge (`FR-006`).
    - Curriculum badge, Grade badge, Education Level pill, Required Subject chips, and Learning Needs summary.
    - Card action bar:
      - **"Find Tutors"** primary/secondary button → navigates to `/parent/discover?childId=${student.id}`.
      - **"Edit"** outline button → opens `ChildProfileModal` pre-populated.
      - **"Remove"** ghost danger button → inline confirm modal calling `deleteStudent` (gracefully shows error if active booking exists, e.g., Kidus has an active booking with Abebe!).
  - **`ChildProfileModal.tsx`:**
    - Full Name, Date of Birth (`type="date"`), School Name (optional).
    - **Dynamic Cascading Selectors (Never Hardcoded!):**
      1. `Curriculum` `<Select>` from `curriculumService.getCurricula(true)`. Changing curriculum resets `gradeId` and `requiredSubjectIds` and re-fetches grades & subjects!
      2. `Grade / Stage` `<Select>` from `getGradesByCurriculum(curriculumId)`. Selecting a grade automatically sets `educationLevel = selectedGrade.educationLevel`!
      3. `Required Subjects` interactive multi-select chip grid from `getSubjectsByCurriculum(curriculumId, true)`.
    - `Learning Needs` `<Textarea>` (`FR-008`).
    - **Supervised Student Login Section (`PO-01`):**
      - Uses `<Toggle>` bound to `enableStudentLogin` (checks `configService.getConfig().allowIndependentStudentLogin`).
      - Displays a child-safety helper banner: *"For K–12 safety, student logins are read-only and supervised. Recommended for IGCSE, A-Level, and Grades 9–12."*
      - When toggled ON, displays an optional Student Email input (or auto-generated preview).

### 5.2 Parent — Verified Tutor Discovery (`/parent/discover`)
- **Files:**
  - `src/pages/parent/TutorDiscoveryPage.tsx`
  - `src/components/parent/TutorCard.tsx`
- **Layout & Features:**
  - **Child Quick-Match Strip (`FR-017`):**
    - Horizontal pill bar at the top: `All Verified Tutors` + one pill per parent child (e.g., `Match for Kidus (IGCSE)`, `Match for Maya (Grade 5)`).
    - Selecting a child (or arriving via `?childId=...`) automatically sets `childId`, pre-fills `curriculumId` and `gradeId`, and prioritizes tutors matching that child's subjects & parent's sub-city!
  - **Search & Faceted Filter Controls (`FR-016`):**
    - Search input (name/bio) + Sort dropdown (`Recommended`, `Highest Score`, `Lowest Rate (ETB)`, `Most Experienced`) + Mobile **"Filters (N)"** button that opens a clean slide-over/modal filter panel on `< 1024px`.
    - Desktop sticky left filter sidebar (`w-72`) with:
      - Curriculum dropdown (dynamic)
      - Grade dropdown (cascades from selected curriculum)
      - Subject dropdown (cascades from selected curriculum)
      - Delivery Mode segmented buttons (`All`, `Physical`, `Online`, `Both`)
      - Addis Ababa Sub-City dropdown (dynamic from `getLocations()`)
      - Max Hourly Rate slider + ETB display (`400` – `2000 ETB/hr`)
      - Min Experience dropdown (`Any`, `2+ yrs`, `4+ yrs`, `6+ yrs`)
      - Day Availability dropdown (`Any Day`, `Monday`–`Sunday`)
      - **"Reset Filters"** button.
  - **Tutor Results Grid (`TutorCard.tsx`):**
    - Displays result count (`Showing X verified tutors`) + subtle info badge *"Only Admin-verified tutors are shown (FR-014)"*.
    - Each `TutorCard` shows:
      - Avatar, Full Name, Emerald `Verified` badge, and if `tutor.isNewTutor` → Amber **`New Verified Tutor`** badge (Guideline 5.2 cold-start boost!).
      - Score pill (`91.4 / 100 • Rank #1`) or `"New Verified"` if `score === null`.
      - Match Reason chips (e.g., `"Matches IGCSE Physics"`, `"Serves Bole"`).
      - Hourly Rate (`850 ETB/hr`), Years Experience, Delivery Mode (`Physical & Online`), Sub-City tags, Subject chips, and 2-line bio excerpt.
      - **"View Full Profile"** button → `/parent/tutors/${tutor.id}`.
    - When 0 tutors match filters → render `<EmptyState />` with `"Clear Filters"` button.

### 5.3 Parent — Public Tutor Profile Detail (`/parent/tutors/:tutorId`)
- **File:** `src/pages/parent/TutorDetailPage.tsx`
- **Route:** Add `<Route path="tutors/:tutorId" element={<TutorDetailPage />} />` under `/parent` in `src/App.tsx`.
- **Layout & Features (`FR-019`, Guideline Sec 6):**
  - Back link to `/parent/discover`.
  - If `getVerifiedTutorPublicDetail` returns `null` (unverified or unknown ID), show clean `<EmptyState />` stating *"Tutor Profile Unavailable — Only verified tutors can be viewed."*
  - **2-Column Detail Layout (stacks on mobile):**
    - **Main Column:**
      - Profile Hero Card: Large Avatar, Name, `Verified Tutor` badge, optional `New Verified Tutor` badge, Experience, Delivery Mode, Bio.
      - **Subjects & Grade Ranges Table:** Resolved from `subjectMappings` showing `Curriculum | Subject | Supported Grade Range`.
      - **Verified Academic Credentials Card:** Lists each verified degree (`degreeTitle`, `institution`, `graduationYear`, `"Verified by Admin"` date stamp). **Strictly NO raw certificate download URLs.**
      - **Weekly Availability Schedule:** Clean visual 7-day grid (`Mon`–`Sun`) showing available time slots in `EAT (Africa/Addis_Ababa)`.
    - **Right Sticky Action Column:**
      - Rate & Standing Card: `850 ETB / hour`, Composite Score (`91.4 / 100`) & Rank badge (or cold-start explanation), Service Areas (`Bole`, `CMC / Summit`, `Yeka`).
      - **Primary CTA:** `"Request Tutoring Session"` button → opens a clean informational `<Modal>` summarizing the tutor + selected rate and noting *"Interactive Booking & Scheduling launches in Phase 3"* (with a link to `/parent/bookings`).
      - **Contact & Child-Safety PII Card (Guideline Sec 6):**
        - If `detail.hasAcceptedBooking && detail.unlockedContact`: Emerald card showing *"Contact Unlocked (Active Booking)"* with `Phone` & `Email`. (Test this with *Selamawit → Abebe*!)
        - If `!detail.hasAcceptedBooking`: Shielded slate card showing *"Contact Details Protected"* explaining that phone numbers and exact addresses stay hidden until the tutor accepts a booking request. (Test this with *Selamawit → Hanna* or *Yonas*!)

### 5.4 Tutor — Multi-Step Profile & Credential Onboarding (`/tutor/profile`)
- **File:** `src/pages/tutor/TutorProfilePage.tsx`
- **Layout & Features (`FR-010` – `FR-012`, Guideline 5.1):**
  - **Persistent Status Header Banner:**
    - `VERIFIED`: Emerald alert (*"Verified & Live — Your profile is visible to parents"*).
    - `PENDING`: Amber alert (*"Pending Admin Review — Complete all 4 steps below. Your profile stays hidden from parent search until verified."*).
    - `REJECTED`: Crimson alert showing `tutor.rejectionReason` + **"Resubmit for Verification"** button (calls `resubmitForVerification(user.id)` → sets back to `PENDING`!).
  - **4-Step Clickable Stepper Bar** (responsive horizontally scrollable pills on mobile, clean step bar on desktop):
    - **Step 1: Personal Profile & Bio**
      - Full Name, Profile Photo uploader preview (accepts image file via `FileReader` data URL or optional URL, falls back to `<Avatar />` initials), Years of Experience, Bio `<Textarea>`.
      - Private Contact fieldset (`Phone`, `Email`, `Exact Address`) with lock note: *"Kept private until a booking is accepted."*
    - **Step 2: Academic Qualifications (Private KYC)**
      - Explicit privacy banner: *"Uploaded certificates are stored privately and visible ONLY to Platform Administrators for verification."*
      - List of existing qualifications with status badge (`Verified by Admin` vs. `Awaiting Verification`) and Delete button (disabled/warned if it's the only verified credential).
      - **"Add Qualification" Form:** Degree Title, Institution, Graduation Year, and File Picker (`accept=".pdf,.png,.jpg,.jpeg"`) that captures the file name and simulates upload into `addQualification`.
    - **Step 3: Teaching Matrix (Curriculum → Subject → Grade Range)**
      - Table/list of current `TutorSubjectMapping` rows with resolved names + Delete button.
      - **"Add Teaching Capability" Row Builder:**
        1. Select `Curriculum` (from `curriculumService.getCurricula(true)`)
        2. Select `Subject` (cascades from curriculum)
        3. Select `Min Grade` and `Max Grade` (cascades from curriculum; enforces `minGrade.sortOrder <= maxGrade.sortOrder`)
        4. Click **"Add to Matrix"** → then **"Save Teaching Matrix"** persists via `saveSubjectMappings` (automatically syncing `curriculumIds` and `subjectIds`).
    - **Step 4: Delivery Mode, Service Areas, Rate & Weekly Availability**
      - Delivery Mode radio/card selector (`PHYSICAL`, `ONLINE`, `BOTH`).
      - Addis Ababa Service Areas multi-select tag grid (loaded from `curriculumService.getLocations()`; validated non-empty when `PHYSICAL` or `BOTH`).
      - Proposed Hourly Rate (`ETB/hr` number input, min `100`).
      - **Weekly Availability Slot Builder:** Day of Week (`Mon`–`Sun`), Start Time (`HH:mm`), End Time (`HH:mm`), Add Slot button, visual grouped slot chips with delete button, overlap validation, and **"Save Availability & Settings"**.
  - Inline success/error feedback banner whenever any step is saved, calling `bumpDataVersion()` so Dashboard reflects changes immediately.

### 5.5 Admin — Tutor KYC Verification Queue (`/admin/verifications`)
- **Files:**
  - `src/pages/admin/AdminVerificationsPage.tsx`
  - `src/components/admin/TutorReviewModal.tsx`
- **Layout & Features (`FR-013`, `FR-014`, Guideline 5.1):**
  - Filter Tabs with live badge counts: `Pending`, `Verified`, `Rejected`, `All` (defaults to `Pending` if any pending exist, otherwise `All`).
  - Applicant Cards / Responsive Table showing: Avatar, Full Name, Status badge, Degree summary, Experience, Service Areas, Hourly Rate (`ETB/hr`), Qualification count, and **"Inspect & Review"** button.
  - **`TutorReviewModal.tsx`:**
    - Displays full tutor profile including Admin-only Private Contact (`phone`, `email`, `exactAddress`).
    - Displays Teaching Matrix & Weekly Availability summary.
    - **Credential Document Inspector:** Lists every `Qualification` with an expandable **"Preview Document"** mock certificate sheet (renders a clean visual certificate preview card displaying Degree Title, Institution, Graduation Year, File Name, and Audit Status).
    - **Verification Decision Footer:**
      - If status is `PENDING` or `REJECTED`: **"Approve & Verify Tutor"** Emerald button → calls `verifyTutor(tutor.id, user.id)`, closes modal, shows success toast (*"Dawit Hailu is now VERIFIED and live in parent search"*).
      - If status is `PENDING` or `VERIFIED`: **"Reject / Revoke"** Danger outline button → reveals required `Rejection Reason` `<Textarea>` + **"Confirm Rejection"** button → calls `rejectTutor(tutor.id, user.id, reason)`.

### 5.6 Admin — Curricula, Grades, Subjects & Locations Catalog (`/admin/curricula`)
- **File:** `src/pages/admin/AdminCurriculaPage.tsx`
- **Layout & Features (Guideline Sec 1.1 & Sec 4):**
  - Top banner highlighting data-driven multi-curriculum architecture (*"Add new curricula such as IB or American, grade stages, subjects, or Ethiopian service areas without code changes."*).
  - **Section 1 — Curricula Selector & Creator:**
    - Horizontal/vertical list of all curricula (active & inactive) showing Name, Code badge (`CAMBRIDGE`, `ETH_NAT`, etc.), Grade/Subject counts, and an `Active` `<Toggle>` switch.
    - **"Add Curriculum"** button opening a compact `<Modal>` (Name, Code e.g. `IB`, Description).
  - **Section 2 — Selected Curriculum Details (2-column grid on desktop):**
    - **Grade Stages Card:** Ordered list by `sortOrder` showing Stage Name & `EducationLevel` badge + **"Add Grade Stage"** inline form/modal (Name, Education Level dropdown, auto-incremented `sortOrder`).
    - **Subjects Card:** List of subjects with Category badge and `Active` `<Toggle>` switch + **"Add Subject"** inline form/modal (Subject Name, Category e.g., `STEM`, `Languages`, `Humanities`).
  - **Section 3 — Service Areas (Addis Ababa & Expansion Cities):**
    - Tag cloud of all locations from `curriculumService.getLocations()` + inline **"Add Area / City"** input & button (calling `curriculumService.addLocation(name)`).

---

## 6. Exact Files to Create & Modify (Summary Checklist)

### Create
- `src/components/ui/Modal.tsx`
- `src/components/ui/Textarea.tsx`
- `src/components/ui/Toggle.tsx`
- `src/components/ui/EmptyState.tsx`
- `src/services/interfaces/studentService.ts`
- `src/services/interfaces/tutorService.ts`
- `src/services/mock/mockStudentService.ts`
- `src/services/mock/mockTutorService.ts`
- `src/components/parent/ChildProfileModal.tsx`
- `src/components/parent/TutorCard.tsx`
- `src/components/admin/TutorReviewModal.tsx`
- `src/pages/parent/ParentChildrenPage.tsx`
- `src/pages/parent/TutorDiscoveryPage.tsx`
- `src/pages/parent/TutorDetailPage.tsx`
- `src/pages/tutor/TutorProfilePage.tsx`
- `src/pages/admin/AdminVerificationsPage.tsx`
- `src/pages/admin/AdminCurriculaPage.tsx`

### Modify
- `src/data/seedMockData.ts` (complete availability & mappings for Hanna/Yonas/Abebe/Dawit + bump `MOCK_SCHEMA_VERSION = 2`)
- `src/context/AuthContext.tsx` (expose `bumpDataVersion`)
- `src/services/interfaces/curriculumService.ts` (add Admin taxonomy mutation methods)
- `src/services/mock/mockCurriculumService.ts` (implement Admin taxonomy mutation methods)
- `src/services/interfaces/futureServices.ts` (remove superseded Phase 2 stubs)
- `src/services/index.ts` (export `studentService` and `tutorService`)
- `src/config/navigation.ts` (remove `phaseTag: 'P2'` on the 5 implemented nav items)
- `src/App.tsx` (wire all 5 Phase 2 pages + `/parent/tutors/:tutorId`)
- `src/pages/parent/ParentDashboardPage.tsx`, `src/pages/tutor/TutorDashboardPage.tsx`, `src/pages/admin/AdminDashboardPage.tsx` (clean up `(Phase 2)` wording)

---

## 7. Step-by-Step Execution Order

1. **Step 1 — UI Primitives:** Create `Modal.tsx`, `Textarea.tsx`, `Toggle.tsx`, and `EmptyState.tsx`.
2. **Step 2 — Seed Data & Context Update:** Enrich `seedMockData.ts` (`MOCK_SCHEMA_VERSION = 2`) and expose `bumpDataVersion` in `AuthContext.tsx`.
3. **Step 3 — Service Layer:** Expand `curriculumService`, implement `studentService` (`mockStudentService.ts`) and `tutorService` (`mockTutorService.ts`), clean up `futureServices.ts`, and export from `src/services/index.ts`.
4. **Step 4 — Parent Children Manager:** Build `ChildProfileModal.tsx` and `ParentChildrenPage.tsx`.
5. **Step 5 — Tutor Onboarding Wizard:** Build `TutorProfilePage.tsx` (4 steps: Bio/PII, Qualifications, Teaching Matrix, Delivery/Areas/Rate/Availability).
6. **Step 6 — Admin Verification Queue & Curricula Catalog:** Build `TutorReviewModal.tsx`, `AdminVerificationsPage.tsx`, and `AdminCurriculaPage.tsx`.
7. **Step 7 — Parent Discovery & Public Tutor Profile:** Build `TutorCard.tsx`, `TutorDiscoveryPage.tsx`, and `TutorDetailPage.tsx`.
8. **Step 8 — Routing & Nav Cleanup:** Wire routes in `src/App.tsx`, remove `P2` tags in `src/config/navigation.ts`, and polish dashboard quick-action copy.
9. **Step 9 — Verify & QA:** Run TypeScript check, production build, and every acceptance test in Section 8.

---

## 8. Phase 2 Verification & Exit Criteria (Definition of Done)

### Automated Checks
- [ ] `npx tsc --noEmit` exits with **0 errors**.
- [ ] `npm run build` exits with **0 errors**.
- [ ] Zero console errors when navigating all Parent, Tutor, Student, and Admin routes.

### Critical End-to-End Acceptance Tests
- [ ] **Parent Multi-Child CRUD (`FR-006`–`FR-009`):** As *Selamawit*, add a 3rd child, verify curriculum dropdown cascades into grades & subjects dynamically, toggle supervised student login ON/OFF, edit the child, and verify the new child appears immediately on `/parent/dashboard` and `/parent/discover`.
- [ ] **Visibility Gate (`FR-014`):** As *Selamawit* on `/parent/discover`, verify *Abebe*, *Yonas*, and *Hanna* (`VERIFIED`) appear, while *Dawit Hailu* (`PENDING`) does **NOT** appear. Confirm *Hanna* displays the **"New Verified Tutor"** cold-start badge.
- [ ] **PII Masking (`Guideline Sec 6`):**
  - Open *Abebe Kebede*'s profile (`/parent/tutors/tut_abebe`) as *Selamawit* → contact details ARE unlocked because of active booking `bkg_kidus_abebe`.
  - Open *Hanna Girma*'s profile (`/parent/tutors/tut_hanna`) as *Selamawit* → phone number & email are **strictly hidden** behind the Child-Safety Contact Protection card, and no raw certificate URL is exposed.
- [ ] **Tutor Onboarding → Admin Approve → Live Discovery (`FR-010`–`FR-014`):**
  - Switch to *Dawit Hailu* → open `/tutor/profile` → update bio, add a qualification, edit teaching matrix & availability, and save.
  - Switch to *Admin (Tigist)* → open `/admin/verifications` → inspect *Dawit*'s credentials → click **Approve & Verify Tutor**.
  - Switch back to *Selamawit* → open `/parent/discover` → confirm *Dawit Hailu* now immediately appears in verified search results!
- [ ] **Admin Reject → Tutor Resubmit Loop:**
  - Register a fresh Tutor account (or reject a tutor from Admin) with a rejection note → switch to that Tutor → confirm crimson banner shows the exact Admin feedback → click **Resubmit for Verification** → confirm status returns to `PENDING`.
- [ ] **Dynamic Multi-Curriculum Extensibility:**
  - As *Admin* on `/admin/curricula`, add a new curriculum (`IB` — `International Baccalaureate`) with 1 grade (`IB Diploma`) and 1 subject (`IB Mathematics`), plus a new service area (`Megenagna`).
  - Switch to *Parent* → open **Add Child** modal → confirm `International Baccalaureate` and its grade/subject immediately appear in the dropdowns without any code changes!
- [ ] **Mobile Responsiveness (`360px`):** Test `/parent/children`, `/parent/discover` (mobile filter drawer), `/parent/tutors/:tutorId`, `/tutor/profile` (4-step stepper), and `/admin/verifications` at `360px` width with zero horizontal overflow.
