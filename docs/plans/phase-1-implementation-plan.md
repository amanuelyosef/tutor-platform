# Phase 1 Implementation Plan — Foundation, Design System, Auth UI & Multi-Role Shell

> **Execution Handoff Document**
> **Target Stack:** Vite + React + TypeScript + Tailwind CSS + React Router + Lucide Icons + Firebase SDK (pre-wired, passive in prototype mode)
> **Scope:** Phase 1 of 5 (UI Prototype) — Build ONLY Phase 1 in this session. Do NOT build Phase 2–5 feature screens yet (render clean `<PhasePlaceholderPage />` views for Phase 2–5 nav links).
> **Source Specifications:**
> - `Tutoring_Platform_SRS_v1_Initial_Draft.docx` (`FR-001` – `FR-006`, Sections 1, 2, 4, 6)
> - `Tutoring_Platform_Engineering_Implementation_Guideline_v2.docx` (Sections 1, 2, 3, 4, 6, 10)

---

## 1. Phase 1 Objective & Strict Boundaries

### What Phase 1 Delivers
1. A clean **Vite + React + TypeScript** project scaffolded in the workspace root (`c:\Users\amanu\Desktop\Nisr Solution projects\Tutoring platform`).
2. A cohesive, academic **Design System & Color Palette** built for trust, focus, and Ethiopian mobile-first low-bandwidth usability (`360px–414px` through desktop `1440px`).
3. **Firebase SDK pre-wired** in `src/lib/firebase.ts` using environment variables (`VITE_FIREBASE_*`), while keeping `VITE_DATA_PROVIDER=mock` active so Phases 1–5 run 100% interactively using seeded `localStorage` state with zero backend/Firestore rule blockers.
4. **Complete TypeScript Domain Types** for all 18 SRS entities (`src/types/domain.ts`) and RBAC permissions (`src/types/rbac.ts`), modeled for clean future Firestore migration.
5. **Data-Driven Seed Taxonomies** (never hardcoded in JSX):
   - **Cambridge International Curriculum** (Early Years → AS & A Levels) + subjects
   - **Ethiopian National Curriculum** (Pre-Primary → Grade 12) + subjects
   - **Addis Ababa Service Areas / Sub-Cities**
   - **5 Demo Personas** (Parent, Verified Tutor, Pending Tutor, Student, Admin) + extra tutors for realistic previews
6. **Public & Authentication UI** (`FR-001` – `FR-004`):
   - Landing Page (`/`), Sign In (`/login`), Register (`/register`), Forgot Password (`/forgot-password`), Access Restricted (`/unauthorized`).
7. **Four Role-Guarded Application Shells & Starter Dashboards** (`FR-005`, `FR-006`):
   - Parent Portal (`/parent/*`), Tutor Portal (`/tutor/*`), Student Portal (`/student/*`), Admin Console (`/admin/*`), enforced by strict RBAC route guards and equipped with a toggleable **Prototype Demo Role Switcher**.

### Out of Scope for Phase 1 (Reserved for Phases 2–5)
- Full Child CRUD modals, Multi-Step Tutor Onboarding Wizard, Admin KYC document approval UI, and Faceted Tutor Search *(Phase 2)*
- Booking creation, Accept/Reject state transitions, Lesson Calendar, Attendance logging *(Phase 3)*
- Progress Report forms, Recharts analytics, Verified Feedback forms, Bayesian Ranking calculator *(Phase 4)*
- Messaging threads, full Notification history, Payment/Video stubs *(Phase 5)*
- Live Firestore / Firebase Auth calls *(Phase 6)*

---

## 2. Locked Technical Stack & Setup Commands

Run these commands from the workspace root (`c:\Users\amanu\Desktop\Nisr Solution projects\Tutoring platform`). Note that the root currently contains the two `.docx` files and `docs/`, so scaffold cleanly without deleting existing files.

### 2.1 Initialize Vite + React + TypeScript
If `npm create vite@latest .` prompts about non-empty directory, scaffold into a temp folder or create `package.json` cleanly, then install dependencies:

```bash
npm install react react-dom react-router-dom lucide-react firebase
npm install -D vite @vitejs/plugin-react typescript @types/react @types/react-dom tailwindcss @tailwindcss/vite
```

### 2.2 `vite.config.ts`
```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
```

### 2.3 `tsconfig.app.json` / `tsconfig.json`
Ensure `"strict": true`, `"jsx": "react-jsx"`, and path alias:
```json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"]
    }
  }
}
```

### 2.4 Environment Files & Firebase SDK Setup
Create **both** `.env.example` (safe template) and `.env.local` (ignored by Git — add `.env.local` to `.gitignore`).

**`.env.example`**:
```env
VITE_DATA_PROVIDER=mock
VITE_ENABLE_DEMO_SWITCHER=true

VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_FIREBASE_MEASUREMENT_ID=your_measurement_id
```

**`.env.local`** (populate with the user's provided Firebase project config):
```env
VITE_DATA_PROVIDER=mock
VITE_ENABLE_DEMO_SWITCHER=true

VITE_FIREBASE_API_KEY=AIzaSyAL-JZI5XtHs3CJiTehgzmifzLCyrPBfjE
VITE_FIREBASE_AUTH_DOMAIN=tutoring-platform-a226d.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=tutoring-platform-a226d
VITE_FIREBASE_STORAGE_BUCKET=tutoring-platform-a226d.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=506667587219
VITE_FIREBASE_APP_ID=1:506667587219:web:902f4148ec8a5c27f6df66
VITE_FIREBASE_MEASUREMENT_ID=G-FJKPFKEV3W
```

**`src/lib/firebase.ts`**:
- Initialize Firebase via `initializeApp(firebaseConfig)` ONLY if `VITE_FIREBASE_API_KEY` is present (so the app never crashes if someone forgets `.env.local`).
- Lazily initialize `getAnalytics(app)` inside an `isSupported()` check so it never throws in unsupported/headless environments.
- Export `firebaseApp`, `isFirebaseConfigured`, and `DATA_PROVIDER` (`'mock' | 'firebase'`, defaulting to `'mock'`).

---

## 3. Brand Identity, Color System & Typography

Because the SRS states **Project Name: To Be Determined**, all brand text MUST read from `src/config/brand.ts` so renaming takes 10 seconds later.

### 3.1 `src/config/brand.ts`
- **Working Placeholder Name:** `BrightPath` (Full: `BrightPath Tutoring`)
- **Tagline:** `Verified Home & Online Tutoring for Every Milestone`
- **Market / Currency:** `Ethiopia`, `ETB` (`Birr`), Phone Prefix `+251`

### 3.2 Academic Color Palette (`src/index.css` with Tailwind v4 `@theme`)
Chosen specifically for K–12 education: calm, trustworthy, high-contrast, and warm rather than sterile corporate blue.

| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--color-brand-900` | `#09323D` | Deep headers, primary dark accents |
| `--color-brand-700` | `#0F4C5C` | **Primary Brand** — primary buttons, active nav, parent portal identity |
| `--color-brand-600` | `#156175` | Primary hover states |
| `--color-brand-100` | `#E6F2F5` | Active nav pill backgrounds, soft callout fills |
| `--color-brand-50` | `#F2F8FA` | Subtle hero gradients |
| `--color-accent-600` | `#B45309` | Amber hover / dark text on amber tint |
| `--color-accent-500` | `#D97706` | **Warm Ochre Accent** — achievement stars, ratings, highlights, pending badges |
| `--color-accent-100` | `#FEF3C7` | Pending verification / highlight badge backgrounds |
| `--color-surface-canvas` | `#F8FAFC` | Page background (warm light slate) |
| `--color-surface-card` | `#FFFFFF` | Cards, panels, modals |
| `--color-border-subtle` | `#E2E8F0` | Card borders, dividers |
| `--color-text-primary` | `#0F172A` | Primary headings & body text |
| `--color-text-secondary` | `#475569` | Labels, metadata, helper descriptions |
| `--color-status-verified` | `#059669` | Verified tutor badges, completed lessons |
| `--color-status-danger` | `#DC2626` | Rejected status, validation errors, safety report actions |
| `--color-status-info` | `#2563EB` | Online tutoring badges, informational alerts |

### 3.3 Role Visual Accents (Portal Identity)
Each role shell displays a subtle colored role pill in the sidebar/top bar so reviewers immediately recognize which portal is active:
- **Parent:** Deep Teal (`#0F4C5C` / bg `#E6F2F5`)
- **Tutor:** Academic Indigo (`#3730A3` / bg `#EEF2FF`)
- **Student:** Learning Emerald (`#047857` / bg `#ECFDF5`)
- **Admin:** Governance Slate (`#334155` / bg `#F1F5F9`)

### 3.4 Typography (`index.html` + `src/index.css`)
- Load `Plus Jakarta Sans` (weights 600, 700, 800) for headings and `Inter` (weights 400, 500, 600) for UI/body via `<link>` in `index.html` with `display=swap` and clean system fallbacks (`system-ui, -apple-system, sans-serif`) for slow 3G connections.

---

## 4. Exact Project Folder Structure

Create this exact directory tree in Phase 1:

```text
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── .env.example
├── .env.local                       # gitignored
├── .gitignore
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── index.css                    # Tailwind v4 @import + @theme tokens + base styles
    ├── lib/
    │   ├── firebase.ts              # Pre-wired Firebase app + safe analytics init
    │   └── cn.ts                    # Lightweight className merge helper
    ├── config/
    │   ├── brand.ts                 # Configurable platform name, currency, phone prefix
    │   ├── policyDefaults.ts        # PO-01..PO-06 defaults & Bayesian weights (w1..w5, C, m)
    │   └── navigation.ts            # Role-specific sidebar & mobile bottom nav items
    ├── types/
    │   ├── rbac.ts                  # UserRole, Permission, ROLE_CAPABILITIES matrix
    │   └── domain.ts                # All 18 SRS entities (Firestore-ready interfaces)
    ├── data/
    │   ├── seedCurricula.ts         # Cambridge International & Ethiopian National taxonomies
    │   ├── seedLocations.ts         # Addis Ababa sub-cities & neighborhood areas
    │   └── seedMockData.ts          # 5 demo personas + extra verified tutors + sample students
    ├── services/
    │   ├── interfaces/
    │   │   ├── authService.ts       # IAuthService
    │   │   ├── curriculumService.ts # ICurriculumService
    │   │   ├── configService.ts     # ISystemConfigService
    │   │   └── futureServices.ts    # Clean interface stubs for Phases 2-5
    │   ├── mock/
    │   │   ├── mockStore.ts         # Versioned localStorage state manager + resetDemoData()
    │   │   ├── mockAuthService.ts
    │   │   ├── mockCurriculumService.ts
    │   │   └── mockConfigService.ts
    │   └── index.ts                 # Service registry (selects mock vs future firebase)
    ├── context/
    │   └── AuthContext.tsx          # React AuthProvider + useAuth() hook
    ├── components/
    │   ├── ui/
    │   │   ├── Button.tsx
    │   │   ├── Input.tsx
    │   │   ├── Select.tsx
    │   │   ├── Card.tsx
    │   │   ├── Badge.tsx
    │   │   ├── Avatar.tsx
    │   │   ├── Alert.tsx
    │   │   └── Skeleton.tsx
    │   ├── layout/
    │   │   ├── PublicNavbar.tsx
    │   │   ├── AppShell.tsx         # Desktop sidebar + TopHeader + MobileBottomNav
    │   │   ├── PrototypeRoleSwitcher.tsx
    │   │   └── PhasePlaceholderPage.tsx
    │   └── routing/
    │       ├── ProtectedRoute.tsx   # Requires login
    │       └── RoleRoute.tsx        # Enforces allowedRoles -> /unauthorized
    └── pages/
        ├── public/
        │   ├── LandingPage.tsx
        │   ├── LoginPage.tsx
        │   ├── RegisterPage.tsx
        │   ├── ForgotPasswordPage.tsx
        │   └── UnauthorizedPage.tsx
        ├── parent/
        │   └── ParentDashboardPage.tsx
        ├── tutor/
        │   └── TutorDashboardPage.tsx
        ├── student/
        │   └── StudentDashboardPage.tsx
        └── admin/
            └── AdminDashboardPage.tsx
```

---

## 5. Complete Data Contracts & Domain Types (`src/types/`)

### 5.1 `src/types/rbac.ts`
Define exact types matching Guideline v2 Section 3:
- `UserRole = 'PARENT' | 'STUDENT' | 'TUTOR' | 'ADMIN'`
- `ROLE_HOME_PATH: Record<UserRole, string>`:
  - `PARENT` -> `'/parent/dashboard'`
  - `STUDENT` -> `'/student/dashboard'`
  - `TUTOR` -> `'/tutor/dashboard'`
  - `ADMIN` -> `'/admin/dashboard'`
- `ROLE_METADATA`: Label, description, badge color classes, and whether self-registration is allowed (`PARENT: true`, `TUTOR: true`, `STUDENT: false`, `ADMIN: false`).

### 5.2 `src/types/domain.ts`
Model all **18 SRS entities** cleanly so Phases 2–5 plug right in without type churn. Use string IDs and ISO 8601 date strings (Firestore-compatible):

1. `User`: `id`, `email`, `phone`, `role: UserRole`, `status: 'ACTIVE' | 'SUSPENDED'`, `fullName`, `avatarUrl?`, `createdAt`
2. `ParentProfile`: `id`, `userId`, `fullName`, `city`, `subCity`, `preferredContact: 'PHONE' | 'EMAIL' | 'SMS'`
3. `StudentProfile`: `id`, `parentId`, `userId: string | null` *(nullable per `FR-006` / `PO-01`)*, `fullName`, `dateOfBirth`, `educationLevel: 'PRESCHOOL' | 'ELEMENTARY' | 'MIDDLE' | 'HIGH_SCHOOL'`, `curriculumId`, `gradeId`, `schoolName?`, `requiredSubjectIds: string[]`, `learningNeeds: string`
4. `TutorVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED'`
5. `DeliveryMode = 'PHYSICAL' | 'ONLINE' | 'BOTH'`
6. `TutorProfile`:
   - Public fields: `id`, `userId`, `fullName`, `photoUrl?`, `bio`, `yearsExperience`, `deliveryMode: DeliveryMode`, `serviceAreas: string[]`, `hourlyRateEtb: number`, `verificationStatus: TutorVerificationStatus`, `rejectionReason?`, `curriculumIds: string[]`, `subjectIds: string[]`, `isNewTutor: boolean`
   - Isolated PII (`privateContact`): `{ phone: string; email: string; exactAddress?: string }` *(never displayed to parents until a booking is `ACCEPTED`)*
7. `Qualification`: `id`, `tutorId`, `degreeTitle`, `institution`, `graduationYear`, `documentName`, `documentUrl`, `verifiedBy?`, `verifiedAt?`
8. `Curriculum`: `id`, `code: 'CAMBRIDGE' | 'ETH_NAT' | string`, `name`, `description`, `isActive: boolean`
9. `GradeLevel`: `id`, `curriculumId`, `name`, `educationLevel`, `sortOrder: number`
10. `Subject`: `id`, `curriculumId`, `name`, `category: string`, `isActive: boolean`
11. `TutorSubjectMapping`: `id`, `tutorId`, `curriculumId`, `subjectId`, `minGradeId`, `maxGradeId`
12. `TutorAvailabilitySlot`: `id`, `tutorId`, `dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6`, `startTime: string`, `endTime: string`, `timezone: 'Africa/Addis_Ababa'`
13. `BookingStatus = 'REQUESTED' | 'ACCEPTED' | 'REJECTED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED'`
14. `Booking`: `id`, `parentId`, `studentId`, `tutorId`, `subjectId`, `curriculumId`, `gradeId`, `deliveryMode: 'PHYSICAL' | 'ONLINE'`, `locationDetails?`, `agreedRateEtb: number`, `isTrial: boolean` *(PO-02)*, `status: BookingStatus`, `completedLessonsCount: number`, `createdAt`
15. `LessonStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW'`
16. `Lesson`: `id`, `bookingId`, `scheduledStart`, `scheduledEnd`, `actualEnd?`, `meetingUrl?` *(PO-05)*, `status: LessonStatus`
17. `AttendanceRecord`: `id`, `lessonId`, `studentPresent: boolean`, `tutorPunctualityMins: number`, `cancellationReason?`, `cancelledByRole?: UserRole`, `isLateCancellation?: boolean`, `recordedBy`, `recordedAt`
18. `ProgressReport`: `id`, `bookingId`, `studentId`, `tutorId`, `periodStart`, `periodEnd`, `topicsCovered`, `masteryScore: number` (1–5), `assessmentPercent?: number`, `isBaseline: boolean`, `areasOfImprovement`, `attentionAreas`, `recommendations`, `behavioralNotes: { participation: number; motivation: number; confidence: number; engagement: number; comment?: string }` *(requires non-clinical disclaimer per `FR-032`)*, `createdAt`
19. `ParentFeedback`: `id`, `bookingId`, `parentId`, `tutorId`, `ratings: { effectiveness: number; punctuality: number; communication: number; professionalism: number; engagement: number; improvement: number }`, `comment`, `isFlagged: boolean`, `isHiddenByAdmin: boolean`, `createdAt`, `updatedAt`
20. `TutorScore`: `tutorId`, `overallScore: number` (0–100), `componentScores: { bayesianRating: number; completionReliability: number; punctualityRate: number; studentProgressDelta: number; profileConsistency: number }`, `completedLessonsCount: number`, `verifiedReviewsCount: number`, `rankPosition: number`, `calculatedAt`
21. `AppNotification`: `id`, `userId`, `type`, `title`, `body`, `referenceId?`, `isRead: boolean`, `channel: 'IN_APP' | 'EMAIL' | 'SMS'`, `createdAt`
22. `SystemConfig`: `minLessonsForReview: number` (default `2`), `allowIndependentStudentLogin: boolean` (`PO-01`, default `true` for Grade 9+/IGCSE+), `allowTrialLessons: boolean` (`PO-02`, default `true`), `rankingWeights: { w1BayesianRating: number; w2Completion: number; w3Punctuality: number; w4ProgressDelta: number; w5Consistency: number; priorMeanC: number; minReviewsM: number }` (`PO-03`).

---

## 6. Seed Data Specifications (`src/data/`)

### 6.1 `src/data/seedCurricula.ts` (Data-Driven Taxonomy)
Seed **two active curricula** with rich, accurate Ethiopian + international school structures:

1. **Cambridge International (`curr_cambridge`, code: `CAMBRIDGE`)**
   - **Grades (`sortOrder` 1–6):**
     1. `Cambridge Early Years` (`PRESCHOOL`)
     2. `Cambridge Primary (Years 1–6)` (`ELEMENTARY`)
     3. `Cambridge Lower Secondary (Years 7–9)` (`MIDDLE`)
     4. `Cambridge IGCSE (Years 10–11)` (`HIGH_SCHOOL`)
     5. `Cambridge International AS Level` (`HIGH_SCHOOL`)
     6. `Cambridge International A Level` (`HIGH_SCHOOL`)
   - **Subjects (10):** Mathematics, Additional Mathematics, Physics, Chemistry, Biology, English First Language, ICT, Computer Science, Economics, Business Studies.

2. **Ethiopian National Curriculum (`curr_eth_nat`, code: `ETH_NAT`)**
   - **Grades (`sortOrder` 1–8):**
     1. `Pre-Primary (KG 1–3)` (`PRESCHOOL`)
     2. `Grades 1–4 (Lower Primary)` (`ELEMENTARY`)
     3. `Grades 5–6 (Upper Primary)` (`ELEMENTARY`)
     4. `Grades 7–8 (Middle School)` (`MIDDLE`)
     5. `Grade 9` (`HIGH_SCHOOL`)
     6. `Grade 10` (`HIGH_SCHOOL`)
     7. `Grade 11` (`HIGH_SCHOOL`)
     8. `Grade 12` (`HIGH_SCHOOL`)
   - **Subjects (9):** Mathematics, General Science, Physics, Chemistry, Biology, English, Amharic, Civics & Ethical Education, Economics.

### 6.2 `src/data/seedLocations.ts`
Addis Ababa sub-cities & prominent neighborhoods:
`Bole`, `Yeka`, `CMC / Summit`, `Old Airport`, `Sarbet / Bisrate Gabriel`, `Kazanchis / Kirkos`, `Nifas Silk-Lafto`, `Arada`, `Lideta`, `Kolfe Keranio`, `Gulele`, `Akaky Kaliti`.

### 6.3 `src/data/seedMockData.ts` (Demo Personas & Sample Records)
All demo accounts use password `Password123!` in the mock auth service (clearly shown on Login quick-fill buttons):
1. **Parent — Selamawit Tadesse** (`selamawit@demo.et`, `+251 911 234 567`, Bole)
   - Child 1: **Kidus Tadesse** (Cambridge IGCSE, Sandford International School, needs Math & Physics, has linked student login `usr_student_kidus`)
   - Child 2: **Maya Tadesse** (Ethiopian National Grade 5, Gibson Youth Academy, needs English & Math, `userId: null` — parent-managed only!)
2. **Verified Tutor — Abebe Kebede** (`abebe@demo.et`, MSc Physics — Addis Ababa University, 6 yrs exp, `VERIFIED`, `BOTH`, Bole / CMC / Yeka, `850 ETB/hr`, Score `91.4`, Rank `#1`)
3. **Pending Tutor — Dawit Hailu** (`dawit@demo.et`, BSc Mathematics — Bahir Dar University, 3 yrs exp, `PENDING`, `PHYSICAL`, Old Airport / Sarbet, `600 ETB/hr`)
4. **Student — Kidus Tadesse** (`kidus@demo.et`, linked to Selamawit's Child 1 profile)
5. **Admin — Tigist Bekele** (`admin@demo.et`, Platform Administrator)
6. **Extra Seeded Verified Tutors** (not required in top 5 switcher, but present in `mockStore` so Admin overview counts look realistic and Phase 2 search is pre-populated):
   - **Hanna Girma** (Cambridge Primary & Lower Secondary English/Biology, `VERIFIED`, Old Airport / Bole, `750 ETB/hr`, `isNewTutor: true`)
   - **Yonas Alemayehu** (Ethiopian National Grades 9–12 Math/Chemistry & Cambridge IGCSE Chemistry, `VERIFIED`, Yeka / Kazanchis, `700 ETB/hr`, Score `88.2`, Rank `#2`)

---

## 7. Service Layer Specification (`src/services/`)

### 7.1 `src/services/mock/mockStore.ts`
- Persists the entire prototype state under `localStorage` key `'brightpath_proto_state_v1'`.
- Exports:
  - `loadMockState(): MockDatabaseState` (hydrates from `localStorage` or initializes with `seedMockData` if empty/corrupted)
  - `saveMockState(state: MockDatabaseState): void`
  - `resetMockState(): MockDatabaseState` (clears key and re-seeds cleanly)

### 7.2 `src/services/interfaces/authService.ts` & `mockAuthService.ts`
- `getCurrentUser(): Promise<User | null>`
- `login(email: string, password: string): Promise<User>`
- `register(payload: RegisterPayload): Promise<User>`
  - Only permits `'PARENT'` or `'TUTOR'` registration (throws if `'STUDENT'` or `'ADMIN'` passed).
  - If `'PARENT'`, creates both `User` and `ParentProfile`.
  - If `'TUTOR'`, creates both `User` and `TutorProfile` with `verificationStatus: 'PENDING'`!
- `logout(): Promise<void>`
- `requestPasswordReset(email: string): Promise<{ message: string }>`
- `switchDemoPersona(userId: string): Promise<User>` *(used by PrototypeRoleSwitcher)*

### 7.3 `src/services/interfaces/curriculumService.ts` & `mockCurriculumService.ts`
- `getCurricula(activeOnly?: boolean): Promise<Curriculum[]>`
- `getGradesByCurriculum(curriculumId: string): Promise<GradeLevel[]>`
- `getSubjectsByCurriculum(curriculumId: string): Promise<Subject[]>`
- `getLocations(): Promise<string[]>`

---

## 8. Detailed UI & Screen Specifications

### 8.1 Public Landing Page (`/`)
- **Top Navbar (`PublicNavbar.tsx`):** Brand logo + name (from `brand.ts`), anchor links (`How It Works`, `Curricula`, `Safety`), `Sign In` ghost button, `Get Started` primary button. If already logged in, show `Go to Dashboard` button.
- **Hero Section:**
  - Clean 2-column layout (stacks cleanly on mobile).
  - Headline focused on Ethiopian K–12 families (*"Trusted, Verified Tutors for Cambridge & Ethiopian National Students"*).
  - Two primary CTAs: `Find a Tutor` (routes to `/register?role=PARENT`) and `Become a Tutor` (routes to `/register?role=TUTOR`), plus a quick `Explore Interactive Demo` link (routes to `/login`).
  - Right visual card: An illustrative UI preview card showing a verified tutor match in Bole, Addis Ababa (with Verified badge, IGCSE Physics tag, and Progress Trend spark indicator — styled purely in clean React/Tailwind, zero broken image URLs).
- **Interactive Curriculum Explorer Strip (Dynamic from `ICurriculumService`!):**
  - Toggle pill between **Cambridge International** and **Ethiopian National Curriculum** showing live grade stages and subject chips loaded from `mockCurriculumService` (proves data-driven taxonomy on Page 1!).
- **Trust & Child-Safety Pillar Grid (3–4 cards):**
  - Admin-Verified Credentials (`FR-013`)
  - Physical-First Across Addis Ababa + Online Support (`FR-026`)
  - Structured Progress & Non-Clinical Observations (`FR-027`–`FR-032`)
  - Parent-Controlled K–12 Safety & Anti-Gaming Rankings (`FR-006`, `FR-045`)

### 8.2 Authentication Pages (`/login`, `/register`, `/forgot-password`)
- Centered card layout over a subtle warm alabaster canvas (`#F8FAFC`) with Brand header and back-to-home link.
- **`LoginPage.tsx` (`/login`):**
  - Email & Password fields with inline error feedback.
  - **"Quick Demo Sign-In"** collapsible box below the form with 5 one-click persona buttons (`Parent`, `Verified Tutor`, `Pending Tutor`, `Student`, `Admin`) that fill or immediately authenticate via `useAuth()` and route to that role's dashboard.
- **`RegisterPage.tsx` (`/register`):**
  - Prominent 2-tab role selector: **I'm a Parent** (`PARENT`) vs. **I'm a Tutor** (`TUTOR`), initialized from `?role=` query param if present.
  - Subtle informational callout: *"Students do not register independently. Parents create and manage student profiles safely from the Parent Portal."*
  - Fields: Full Name, Email, Phone Number (`+251` prefix input), Sub-City dropdown (loaded from `getLocations()`), Password + Confirm Password + live password strength bar, and Child Safeguarding / Terms checkbox.
  - Submitting as a Tutor creates a `PENDING` tutor account and routes straight to `/tutor/dashboard` where the amber verification banner is visible!
- **`ForgotPasswordPage.tsx` (`/forgot-password`):**
  - Email input → submits to `authService.requestPasswordReset` → renders clear success confirmation card with link back to `/login`.

### 8.3 Role-Guarded Routing (`ProtectedRoute.tsx` & `RoleRoute.tsx`)
- `ProtectedRoute`: Checks `useAuth()`. If loading, shows a clean centered spinner/skeleton. If unauthenticated, redirects to `/login` preserving `state.from`.
- `RoleRoute({ allowedRoles })`: Wraps each portal route group (`/parent/*`, `/tutor/*`, `/student/*`, `/admin/*`). If `user.role` is not in `allowedRoles`, redirects immediately to `/unauthorized`.
- `UnauthorizedPage.tsx` (`/unauthorized`): Explains the RBAC boundary clearly (shows current role + button back to `ROLE_HOME_PATH[user.role]`).

### 8.4 Responsive Multi-Role App Shell (`AppShell.tsx`)
- **Desktop (`>= 1024px`):** Fixed left sidebar (`w-64`, white surface with subtle right border) showing:
  - Brand mark + active **Role Pill** (e.g., `Parent Portal`, `Tutor Portal`, `Student Space`, `Admin Console`).
  - Role-specific navigation items from `src/config/navigation.ts` (each item has Lucide icon, label, and optional tiny `P2`/`P3`/`P4`/`P5` muted tag if it's a placeholder route, or clean active highlight for implemented routes).
  - Bottom user card with Avatar, Name, Email, and Logout button.
- **Top Header Bar:**
  - Page title, mobile menu drawer trigger (on `< 1024px`), Notification Bell button (with subtle badge count placeholder), and current user avatar.
- **Mobile (`< 1024px`):**
  - Sticky bottom navigation bar with up to 4–5 primary role tabs (`min-h-[56px]`, comfortable tap targets for `360px–414px` screens) + slide-over drawer for secondary nav items & logout.
- **`PrototypeRoleSwitcher.tsx`:**
  - Rendered when `import.meta.env.VITE_ENABLE_DEMO_SWITCHER !== 'false'`.
  - Compact floating button in bottom-right (`Demo Mode: [Current Role]`) that opens a neat popover allowing instant switching among the 5 seeded personas + a **"Reset Demo Data"** button (calls `resetMockState()` and refreshes cleanly).

### 8.5 Starter Dashboards (All 4 Roles)
Each starter dashboard must look polished, display real data from `mockStore`, and clearly preview the Phase 2–5 roadmap without dead links:

1. **`ParentDashboardPage.tsx` (`/parent/dashboard`):**
   - Greeting (`Welcome back, Selamawit`) + Sub-city badge (`Bole, Addis Ababa`).
   - **"My Children" Section:** Renders cards for Selamawit's seeded children (`Kidus` — Cambridge IGCSE; `Maya` — Ethiopian National Grade 5) dynamically resolving curriculum/grade/subject names via `ICurriculumService`, and visually distinguishing `Parent-Managed Only` vs. `Student Login Enabled`.
   - **Quick Actions Row:** `Add Child` (`/parent/children`), `Find Verified Tutors` (`/parent/discover`), `View Progress` (`/parent/progress`).
   - **Platform Readiness Strip:** Clean summary cards showing 0 active alerts, Upcoming Lessons preview, and Child Safety guarantee note.

2. **`TutorDashboardPage.tsx` (`/tutor/dashboard`):**
   - **Dynamic Verification Status Banner (Critical `FR-014` behavior!):**
     - If `verificationStatus === 'VERIFIED'` (Abebe): Emerald verified banner (*"Verified Tutor — Your profile is live and visible to parents in Bole, CMC & Yeka"*).
     - If `verificationStatus === 'PENDING'` (Dawit or newly registered tutor): Prominent Amber alert banner (*"Verification Pending — Your profile is currently hidden from parent search until an Administrator verifies your credentials"*).
     - If `verificationStatus === 'REJECTED'`: Crimson alert banner displaying `rejectionReason`.
   - **Starter Profile Summary Card:** Delivery mode, hourly rate (`ETB/hr`), service areas, experience, and Composite Score preview (`91.4 / 100` for Abebe vs. `Pending Verification` for Dawit).
   - **Quick Actions:** `Complete Profile & Upload Credentials` (`/tutor/profile`), `View Booking Requests` (`/tutor/requests`), `My Schedule` (`/tutor/schedule`).

3. **`StudentDashboardPage.tsx` (`/student/dashboard`):**
   - Friendly, calm, age-appropriate greeting (`Hi Kidus! Ready to learn?`).
   - Academic badge strip (`Cambridge IGCSE • Sandford International School`) + subtle `Parent-Supervised Account` trust pill (`FR-006`).
   - **Starter Learning Cards:** `Upcoming Lessons` preview, `Assigned Tutor` card preview, `Shared Learning Materials`, and `My Progress Milestones`.
   - **Strict RBAC Enforcement Check:** Zero links to Tutor Marketplace Search, Feedback submission, or Admin pages.

4. **`AdminDashboardPage.tsx` (`/admin/dashboard`):**
   - Platform KPI Cards computed live from `mockStore`:
     - `Pending Tutor Verifications` (highlights `1` pending tutor — Dawit)
     - `Verified Active Tutors` (`3`)
     - `Active Curricula` (`2` — Cambridge & Ethiopian National)
     - `Registered Parents & Students` (`1 Parent / 2 Students`)
   - **Curriculum Taxonomy Snapshot Table:** Lists active curricula, grade counts, and subject counts from `ICurriculumService`.
   - **Quick Governance Links:** `Review Pending Tutors` (`/admin/verifications`), `Manage Curricula` (`/admin/curricula`), `Ranking Formula Config` (`/admin/ranking`).

5. **`PhasePlaceholderPage.tsx`:**
   - Reusable component mounted on all Phase 2–5 routes (e.g., `/parent/children`, `/parent/discover`, `/tutor/profile`, `/admin/verifications`, etc.).
   - Shows: Clean icon, Page Title, `Scheduled for Phase X` badge, bullet list of the exact SRS `FR-xxx` requirements that will live on this page, and a `Back to Dashboard` button.

---

## 9. Step-by-Step Execution Order for the Implementation Session

Follow this exact sequence to minimize errors:

1. **Step 1 — Scaffold Project & Dependencies:** Set up Vite + React + TypeScript + Tailwind CSS v4 (`@tailwindcss/vite`), `react-router-dom`, `lucide-react`, `firebase`, `.gitignore`, `.env.example`, and `.env.local`.
2. **Step 2 — Configure Styling & Brand Constants:** Configure `index.html` (Google Fonts + title), `src/index.css` (color palette `@theme` tokens), `src/lib/cn.ts`, `src/lib/firebase.ts`, `src/config/brand.ts`, and `src/config/policyDefaults.ts`.
3. **Step 3 — Create Types & RBAC Matrix:** Implement `src/types/rbac.ts` and `src/types/domain.ts` covering all 18 SRS entities.
4. **Step 4 — Create Seed Data & Mock Store:** Implement `src/data/seedCurricula.ts`, `src/data/seedLocations.ts`, `src/data/seedMockData.ts`, and `src/services/mock/mockStore.ts`.
5. **Step 5 — Implement Services & AuthContext:** Implement `src/services/interfaces/*`, `src/services/mock/*`, `src/services/index.ts`, and `src/context/AuthContext.tsx`.
6. **Step 6 — Build Reusable UI Primitives:** Implement `Button`, `Input`, `Select`, `Card`, `Badge`, `Avatar`, `Alert`, and `Skeleton` in `src/components/ui/`.
7. **Step 7 — Build Routing Guards & App Shell:** Implement `ProtectedRoute`, `RoleRoute`, `PublicNavbar`, `AppShell` (desktop sidebar + mobile bottom nav), `PrototypeRoleSwitcher`, and `PhasePlaceholderPage`.
8. **Step 8 — Build Public & Auth Pages:** Implement `LandingPage`, `LoginPage`, `RegisterPage`, `ForgotPasswordPage`, and `UnauthorizedPage`.
9. **Step 9 — Build the 4 Starter Dashboards & Wire `App.tsx`:** Implement `ParentDashboardPage`, `TutorDashboardPage`, `StudentDashboardPage`, `AdminDashboardPage`, and complete route map in `src/App.tsx`.
10. **Step 10 — Verify & Polish:** Run full TypeScript check, production build, and interactive UI verification checklist below.

---

## 10. Phase 1 Verification & Exit Criteria (Definition of Done)

Before declaring Phase 1 complete, verify every item below:

### Automated Checks
- [ ] `npx tsc --noEmit` exits with **0 errors**.
- [ ] `npm run build` completes cleanly with **0 errors** and produces `dist/`.
- [ ] Zero console errors or uncaught promise rejections when opening the app in browser (`npm run dev`).

### Functional & RBAC Acceptance Tests
- [ ] **Landing Page (`/`):** Loads cleanly, switches between Cambridge International & Ethiopian National curriculum tabs dynamically (data from `ICurriculumService`), and links cleanly to `/register` and `/login`.
- [ ] **Registration (`FR-001`–`FR-002`):** Registering as a new **Parent** creates a persisted parent account and lands on `/parent/dashboard`. Registering as a new **Tutor** creates a `PENDING` tutor account and lands on `/tutor/dashboard` showing the amber **"Verification Pending — Hidden from search"** banner.
- [ ] **Login, Logout & Password Recovery (`FR-003`–`FR-004`):** Logging in with demo credentials works; refreshing the page preserves the session; logging out returns to `/login`; `/forgot-password` shows confirmation feedback.
- [ ] **RBAC Route Enforcement (`FR-005`):**
  - Logged in as `STUDENT` (`kidus@demo.et`), manually navigating to `/admin/dashboard` or `/parent/dashboard` redirects to `/unauthorized`.
  - Logged in as `PARENT`, manually navigating to `/admin/dashboard` or `/tutor/dashboard` redirects to `/unauthorized`.
- [ ] **Demo Switcher & Reset:** Switching across all 5 personas via `PrototypeRoleSwitcher` updates the portal, sidebar nav, theme badge, and dashboard data immediately. Clicking **"Reset Demo Data"** restores the original seeded state cleanly.
- [ ] **Mobile & Low-Bandwidth UX (`360px` & `1280px`):** No horizontal scrolling on `360px` mobile width; bottom navigation bar is clearly legible and tappable; desktop sidebar collapses gracefully.
- [ ] **Firebase Pre-Wiring Check:** `src/lib/firebase.ts` initializes cleanly with `.env.local` without breaking offline/mock prototype mode.
