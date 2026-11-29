# Phase 4 Implementation Plan — Student Progress Analytics, Verified Parent Feedback & Anti-Gaming Bayesian Ranking

> **Execution Handoff Document**
> **Prerequisite:** Phases 1, 2, and 3 are complete and verified (`Vite + React 19 + TypeScript + Tailwind CSS v4 + React Router + Lucide + Mock Store v3`).
> **Scope:** Build ONLY Phase 4 in this session. Keep Phase 5 routes (`/parent/messages`, `/tutor/messages`, `/student/materials`, `/admin/safety`) mounted on `<PhasePlaceholderPage />`. Continue using `mockStore` behind typed service interfaces (`IProgressService`, `IFeedbackService`, `IRankingService`) so Phase 6 Firebase Cloud Functions wiring remains a clean swap.
> **Source Specifications:**
> - `Tutoring_Platform_SRS_v1_Initial_Draft.docx` (`FR-027` – `FR-045`)
> - `Tutoring_Platform_Engineering_Implementation_Guideline_v2.docx` (Sections 2, 3, 5.4, 5.5, 6, 9, 10 — `PO-03`)

---

## 1. Phase 4 Objective & Core End-to-End Loops

Phase 4 builds the platform's core educational intelligence and trust engines across all 4 portals: **structured progress reporting with Recharts visualizations**, **verified-only parent feedback**, and an **anti-gaming Bayesian tutor ranking system** governed by Administrators.

When finished, a reviewer must be able to execute these **four live end-to-end loops** in one browser session:

1. **Tutor Structured Report → Parent Charts & Student Milestones (`FR-027` – `FR-032`):**
   Tutor (*Abebe Kebede*) submits a new structured progress report for an assigned student (*Kidus Tadesse*) on `/tutor/reports` — capturing topics, `1–5` mastery, assessment `%`, improvement areas, recommendations, and structured classroom behavioral rubrics paired with the **mandatory non-clinical educational observation disclaimer (`FR-032`)**. Switching to *Selamawit* (`/parent/progress`) immediately updates Kidus's lazy-loaded **Recharts mastery/assessment trend line** relative to his baseline and attendance donut chart; switching to *Kidus* (`/student/progress`) displays an age-appropriate progress summary.
2. **Verified-Only Feedback Gate & One-Review-Per-Booking Edit (`FR-033` – `FR-036`):**
   On `/parent/progress`, *Selamawit* sees **two live states**:
   - *Kidus × Abebe* (`2 completed lessons >= 2`) → **Unlocked**: submits a 6-dimension rating + review comment; after saving, the button switches to **"Edit Your Review"** (preventing duplicate review spam).
   - *Maya × Yonas* (`1 completed lesson < 2`) → **Locked**: displays a clear `1 of 2 lessons completed` progress lock.
3. **Dynamic Anti-Gaming Bayesian Score Recalculation (`FR-038` – `FR-045`):**
   Submitting a progress report or verified parent review automatically recalculates the tutor's **Bayesian Composite Score (0–100)** and updates their **Rank Position** across `/tutor/performance`, `/admin/ranking`, and `/parent/discover`!
4. **Admin Ranking Configurator, Anti-Gaming Simulator & Feedback Moderation (`FR-037`, `FR-043`, `PO-03`):**
   Admin (*Tigist*) adjusts `w1..w5`, Bayesian prior `C`, min review threshold `m`, and `minLessonsForReview` on `/admin/ranking`, tests anti-gaming resistance on the built-in **Synthetic Tutor Simulator** (verifying a 1-review 5.0★ tutor cannot outrank a consistent 25-review 4.8★ veteran), and moderates flagged reviews (`Hide` / `Restore`) without altering lesson logs.

---

## 2. Package Installation & Low-Bandwidth Chart Strategy

Install **Recharts** for interactive progress charts (`FR-031`, Guideline Sec 2 & Sec 6):

```bash
npm install recharts
```

> **Low-Bandwidth Ethiopia Mobile Rule (Guideline Sec 6):**
> Wrap all Recharts chart components inside a dedicated lazy-loaded module (`src/components/charts/ProgressChartsPanel.tsx`) loaded via `React.lazy()` + `<Suspense fallback={<SkeletonCard />}>` so the main app bundle stays fast on 3G networks and Recharts only downloads when opening progress analytics!

---

## 3. Domain Model & Seed Data Adjustments (Phase 3 → Phase 4)

### 3.1 Backward-Compatible Additions in `src/types/domain.ts`
Extend `ParentFeedback` with optional moderation metadata (all existing fields stay unchanged):
```ts
flagReason?: string;
flaggedByUserId?: string;
moderatedBy?: string;
moderatedAt?: string;
moderationNote?: string;
```

### 3.2 Enrich `src/data/seedMockData.ts` & Bump `MOCK_SCHEMA_VERSION = 4`
1. Bump `export const MOCK_SCHEMA_VERSION = 4;` so existing browsers hydrate the enriched Phase 4 multi-point progress timeline cleanly.
2. **Enrich `progressReports`** so Recharts time-series charts immediately show compelling multi-week growth trends on first load:
   - Keep `bkg_kidus_abebe` (*Kidus — Cambridge IGCSE Physics*) with **3 chronological reports**:
     1. `prg_1` (`isBaseline: true`, 3 weeks ago): Topics `"Diagnostic Baseline: Kinematics & Speed–Time Graphs"`, `masteryScore: 3`, `assessmentPercent: 68`.
     2. `prg_2` (`isBaseline: false`, 2 weeks ago): Topics `"Forces, Newton's Laws & Vector Resolution"`, `masteryScore: 4`, `assessmentPercent: 79`.
     3. `prg_3` (`isBaseline: false`, 4 days ago): Topics `"Momentum Conservation & Timed Paper 4 Problems"`, `masteryScore: 4.5` (or `5` integer — keep `1–5` integers: `3 → 4 → 5`!), `assessmentPercent: 88`.
   - Add 1 baseline report (`prg_maya_1`) for `bkg_maya_yonas_online` (*Maya — Ethiopian National Grade 5 Math*, `isBaseline: true`, `masteryScore: 3`, `assessmentPercent: 72`) so switching between children on `/parent/progress` works richly for both children!
3. **Seed Realistic `feedback` for Moderation & Tutor Performance Preview:**
   - Leave `bkg_kidus_abebe` **unreviewed by Selamawit** so Selamawit can immediately test submitting her own verified review (`2/2 lessons completed`)!
   - Add 1 historical `COMPLETED` booking (`bkg_hist_yonas_1`, `completedLessonsCount: 6`) with 1 seeded `ParentFeedback` (`fb_hist_1`) that is **flagged (`isFlagged: true`, `flagReason: 'Contains off-topic personal remark unrelated to teaching'`)** so Admin's Moderation Queue on `/admin/ranking` immediately demonstrates a real flagged review ready to inspect/hide/dismiss!
   - Add 1 historical `COMPLETED` booking (`bkg_hist_abebe_1`, `completedLessonsCount: 8`) with 1 positive verified `ParentFeedback` (`fb_hist_2`, all 5s/4s, `"Exceptionally clear IGCSE Physics explanations and always punctual."`) so Abebe's `/tutor/performance` immediately shows real anonymized review cards alongside his Bayesian score breakdown!

---

## 4. Pure Deterministic Ranking Engine (`src/lib/rankingEngine.ts`)

Create a pure, side-effect-free module `src/lib/rankingEngine.ts` that implements Guideline v2 Section 5.5 (`FR-038` – `FR-045`) so both `mockRankingService` and the Admin Synthetic Simulator use the exact same math!

### 4.1 Exact Formula Specification
Given `weights = systemConfig.rankingWeights` (`w1BayesianRating`, `w2Completion`, `w3Punctuality`, `w4ProgressDelta`, `w5Consistency`, `priorMeanC`, `minReviewsM`) and tutor metrics:

1. **Bayesian Rating (`0–100`):**
   - Let `R` = mean of all 6 rating dimensions across non-hidden verified reviews (`1.0 – 5.0`), `v` = count of non-hidden verified reviews. (If tutor has prior historical baseline from seed data, include `historicalReviewsCount` & `historicalAverageStars` so Abebe/Yonas/Hanna start at realistic standings while responding smoothly to every new live review.)
   - `bayesianStars = (v / (v + m)) * R + (m / (v + m)) * C` *(when `v === 0`, `bayesianStars = C`)*
   - `bayesianRating = clamp((bayesianStars / 5) * 100, 0, 100)`
2. **Completion Reliability (`0–100`):**
   - Compute from tutor's finished lessons: `completed / (completed + tutorCancelled + lateCancellationsPenalty)`. Default neutral prior `90` when a newly verified tutor has 0 finished lessons.
3. **Punctuality Rate (`0–100`):**
   - From `AttendanceRecord.tutorPunctualityMins` across tutor's completed lessons: average `clamp(100 - tutorPunctualityMins * 3, 40, 100)`. Default neutral prior `90` when 0 completed lessons.
4. **Baseline-Adjusted Student Progress Delta (`0–100`, `FR-044`):**
   - For each booking with a baseline report (`isBaseline === true`) and at least one follow-up report:
     - `masteryDelta = latest.masteryScore - baseline.masteryScore` (scale `-4` to `+4`)
     - `assessmentDelta = (latest.assessmentPercent ?? 75) - (baseline.assessmentPercent ?? 75)`
     - Map growth fairly regardless of starting level: `score = clamp(75 + masteryDelta * 8 + assessmentDelta * 0.6, 40, 100)`.
   - Default neutral prior `80` when a tutor has no follow-up progress pairs yet.
5. **Profile & Teaching Consistency (`0–100`):**
   - Rewards verified qualifications (`+30`), complete bio + service areas + availability (`+30`), and submitting regular progress reports for active bookings (`+40`).
6. **Composite Overall Score (`0–100`):**
   - Normalize weights by `weightSum = w1 + w2 + w3 + w4 + w5` (fallback to `1` if `0`):
     `overallScore = round1((w1*bayesianRating + w2*completionReliability + w3*punctualityRate + w4*studentProgressDelta + w5*profileConsistency) / weightSum)`

### 4.2 Built-In Synthetic Anti-Gaming Dataset (`SYNTHETIC_RANKING_PROFILES`)
Export 4 deterministic synthetic profiles for Admin's Anti-Gaming Verification Simulator (Guideline Sec 9):
1. **Consistent Veteran (`syn_veteran`):** 25 reviews @ `4.8★`, 97% completion, 96% punctuality, `+14%` baseline growth, 95% consistency.
2. **1-Review 5.0★ Gaming Attempt (`syn_one_review`):** 1 review @ `5.0★`, 100% completion, 100% punctuality, `0%` growth, 70% consistency.
3. **High-Volume Unreliable Tutor (`syn_unreliable`):** 40 reviews @ `4.7★`, 68% completion (frequent `<24h` late cancellations), 65% punctuality, `+4%` growth, 72% consistency.
4. **High-Growth Specialist — Low-Baseline Student (`syn_growth`):** 8 reviews @ `4.6★`, 95% completion, 94% punctuality, `+24%` growth (student improved from 52% → 76%), 92% consistency.

Export helper `runSyntheticSimulation(weights)` returning ranked results + boolean assertions:
- `veteranOutranksOneReview: boolean`
- `veteranOutranksUnreliable: boolean`
- `growthSpecialistRewarded: boolean`

---

## 5. Exact Service Layer Contracts (`src/services/`)

### 5.1 `src/services/interfaces/progressService.ts` + `src/services/mock/mockProgressService.ts`
```ts
export const NON_CLINICAL_OBSERVATION_DISCLAIMER =
  'Educational Observations Only (FR-032): These indicators capture classroom participation, motivation, confidence, and engagement during tutoring sessions. They are not psychological, behavioral, or medical diagnoses.';

export interface SubmitProgressReportPayload {
  bookingId: string;
  periodStart: string;
  periodEnd: string;
  topicsCovered: string;
  masteryScore: number; // 1..5
  assessmentPercent?: number; // 0..100
  areasOfImprovement: string;
  attentionAreas: string;
  recommendations: string;
  behavioralNotes: {
    participation: number; // 1..5
    motivation: number;    // 1..5
    confidence: number;    // 1..5
    engagement: number;    // 1..5
    comment?: string;
  };
}

export interface ResolvedProgressReport {
  report: ProgressReport;
  studentName: string;
  tutorName: string;
  subjectId: string;
  curriculumId: string;
  gradeId: string;
}

export interface StudentAnalyticsSummary {
  studentId: string;
  totalReports: number;
  latestMastery: number | null;
  baselineMastery: number | null;
  masteryDelta: number | null;
  latestAssessment: number | null;
  baselineAssessment: number | null;
  attendanceCounts: {
    completed: number;
    scheduled: number;
    cancelled: number;
    noShow: number;
  };
  reports: ResolvedProgressReport[];
}

export interface IProgressService {
  getAssignedBookingsForTutorReporting(tutorUserId: string): Promise<Array<{
    booking: Booking;
    studentName: string;
    existingReportsCount: number;
  }>>;
  getReportsByTutor(tutorUserId: string): Promise<ResolvedProgressReport[]>;
  getStudentAnalyticsForParent(parentUserId: string, studentId: string): Promise<StudentAnalyticsSummary>;
  getStudentAnalyticsForStudent(studentUserId: string): Promise<StudentAnalyticsSummary | null>;
  submitReport(tutorUserId: string, payload: SubmitProgressReportPayload): Promise<ProgressReport>;
}
```
**Rules in `mockProgressService.ts`:**
- **Strict RBAC (`Guideline Sec 3`):** `submitReport` MUST verify the booking belongs to `tutorUserId` AND `booking.status === 'ACTIVE' || booking.status === 'COMPLETED'`.
- **Automatic Baseline Tagging (`FR-044`):** Automatically sets `isBaseline = existingReportsForBooking.length === 0`.
- Validates `masteryScore` in `1..5`, `assessmentPercent` (if provided) in `0..100`, all 4 behavioral rubric scores in `1..5`, and non-empty `topicsCovered` & `recommendations`.
- Appends `AppNotification` for parent (`NEW_PROGRESS_REPORT`) AND triggers `recalculateAllTutorScoresSync(state)` so rankings reflect the new baseline-adjusted progress delta immediately!

### 5.2 `src/services/interfaces/feedbackService.ts` + `src/services/mock/mockFeedbackService.ts`
```ts
export interface FeedbackEligibility {
  bookingId: string;
  tutorId: string;
  tutorName: string;
  studentName: string;
  subjectId: string;
  completedLessonsCount: number;
  minLessonsRequired: number;
  isEligible: boolean;
  existingFeedback: ParentFeedback | null;
}

export interface SubmitFeedbackPayload {
  bookingId: string;
  ratings: ParentFeedback['ratings'];
  comment: string;
}

export interface AnonymizedTutorFeedback {
  id: string;
  ratings: ParentFeedback['ratings'];
  averageRating: number;
  comment: string;
  curriculumId: string;
  subjectId: string;
  isFlagged: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminModerationFeedbackItem {
  feedback: ParentFeedback;
  parentName: string;
  tutorName: string;
  studentName: string;
  averageRating: number;
  bookingCompletedLessons: number;
}

export interface IFeedbackService {
  getFeedbackEligibilitiesForParent(parentUserId: string): Promise<FeedbackEligibility[]>;
  submitOrUpdateFeedback(parentUserId: string, payload: SubmitFeedbackPayload): Promise<ParentFeedback>;
  getAnonymizedFeedbackForTutor(tutorUserId: string): Promise<{
    reviews: AnonymizedTutorFeedback[];
    dimensionAverages: ParentFeedback['ratings'] | null;
  }>;
  flagFeedback(feedbackId: string, actorUserId: string, reason: string): Promise<ParentFeedback>;
  getAllFeedbackForAdmin(): Promise<AdminModerationFeedbackItem[]>;
  moderateFeedback(
    feedbackId: string,
    adminUserId: string,
    action: 'HIDE' | 'RESTORE' | 'DISMISS_FLAG',
    note?: string,
  ): Promise<ParentFeedback>;
}
```
**Rules in `mockFeedbackService.ts`:**
- **Verified Gate (`FR-035`):** `submitOrUpdateFeedback` checks `booking.parentId === parent.id` AND `booking.completedLessonsCount >= state.systemConfig.minLessonsForReview`. If not met, throws an explicit error.
- **One Review Per Booking (`FR-036`):** If a `ParentFeedback` already exists for `(bookingId, parentId)`, updates `ratings`, `comment`, and `updatedAt` in place rather than inserting a duplicate!
- **Auto-Recalculate Rankings:** Submitting, updating, hiding, or restoring feedback immediately calls `recalculateAllTutorScoresSync(state)` and creates a tutor notification (`NEW_VERIFIED_FEEDBACK`).
- **Admin Moderation (`FR-037`):** Hiding a review sets `isHiddenByAdmin = true` (removing it from public/Bayesian rating calculation) while NEVER touching `booking.completedLessonsCount` or `attendance` records!

### 5.3 `src/services/interfaces/rankingService.ts` + `src/services/mock/mockRankingService.ts`
```ts
export interface TutorRankingRow {
  tutor: Omit<TutorProfile, 'privateContact'>;
  score: TutorScore;
}

export interface IRankingService {
  getLeaderboard(): Promise<TutorRankingRow[]>;
  getTutorScoreDetail(tutorUserId: string): Promise<{
    tutor: TutorProfile;
    score: TutorScore | null;
    totalVerifiedTutors: number;
  } | null>;
  recalculateAllScores(): Promise<TutorScore[]>;
  updateRankingConfigAndRecalculate(
    rankingWeights: SystemConfig['rankingWeights'],
    minLessonsForReview: number,
  ): Promise<{ config: SystemConfig; leaderboard: TutorRankingRow[] }>;
}
```
- Also wire `recalculateAllTutorScoresSync(state)` inside `mockBookingService.ts` on `completeLesson` / `cancelLesson` so attendance & completion reliability update Tutor Scores dynamically!
- Export `progressService`, `feedbackService`, and `rankingService` from `src/services/index.ts`, and remove those 3 superseded stubs from `src/services/interfaces/futureServices.ts` (leaving only Phase 5 stubs: `INotificationService`, `IPaymentProvider`, `IVideoRoomProvider`).

---

## 6. Detailed UI & Component Specifications

### 6.1 Shared Safeguarding & Rating Components (`src/components/shared/`)
1. **`NonClinicalDisclaimerBanner.tsx`** (`FR-032`)
   - Non-dismissible subtle info/shield callout rendering `NON_CLINICAL_OBSERVATION_DISCLAIMER`. Mounted on **Tutor Report Composer**, **Parent Progress Reports**, and **Student Progress View**!
2. **`StarRatingInput.tsx`**
   - Reusable accessible `1–5` star/pill selector (`label`, `value`, `onChange`, `readOnly?`, `helperText?`) used across the 6-dimension Parent Feedback form and the 4-dimension Behavioral Observation rubric.
3. **`src/components/charts/ProgressChartsPanel.tsx`** *(Lazy-loaded via `React.lazy`!)*
   - Uses `recharts` (`ResponsiveContainer`, `AreaChart`/`LineChart`, `Area`/`Line`, `XAxis`, `YAxis`, `CartesianGrid`, `Tooltip`, `ReferenceLine`, `PieChart`, `Pie`, `Cell`).
   - **Chart 1 — Academic Mastery & Assessment Trend:** Plots `assessmentPercent` (0–100%) and/or `masteryScore` (1–5) chronologically across reports, with a dashed amber **`Baseline`** `ReferenceLine` (`FR-044`) and toggleable metric pill (`Assessment %` vs `Mastery 1–5`).
   - **Chart 2 — Attendance & Lesson Completion Donut Ring:** Displays `Completed` (Emerald), `Scheduled` (Brand Teal), `Cancelled` (Amber), and `No-Show` (Crimson) counts + center completion percentage.
   - Graceful fallback if `< 2` data points exist (shows single baseline bar/card + friendly note explaining trend lines plot after the 2nd report).

### 6.2 Modals (`src/components/tutor/` & `src/components/parent/`)
1. **`src/components/tutor/SubmitProgressReportModal.tsx`**
   - Booking selector (strictly Tutor's `ACTIVE`/`COMPLETED` bookings — shows `"Baseline Report"` badge automatically when `existingReportsCount === 0`!).
   - Period Start / Period End dates, Topics Covered, Mastery Score (`1–5` interactive pills), Assessment Score (`0–100%`, optional), Areas of Improvement, Areas Requiring Attention, Tutor Recommendations.
   - **Classroom Engagement Rubrics Section:** Mandatory `<NonClinicalDisclaimerBanner />` right above the 4 `1–5` rubric selectors (`Participation`, `Motivation`, `Confidence`, `Engagement`) + optional brief educational comment.
2. **`src/components/parent/VerifiedFeedbackModal.tsx`**
   - Displays tutor name, subject, and verified lesson badge (`Verified: X completed lessons`).
   - All **6 rating dimensions (`FR-034`)** via `<StarRatingInput />`:
     - Teaching Effectiveness
     - Punctuality
     - Communication
     - Professionalism
     - Student Engagement
     - Perceived Student Improvement
   - Live average star preview + Written Review `<Textarea>`.
   - Supports both **Submit New Review** and **Update Existing Review** (`FR-036`) seamlessly!

### 6.3 Exact 5 Phase 4 Pages to Build

1. **Parent — Progress Reports & Verified Feedback (`/parent/progress` → `src/pages/parent/ParentProgressPage.tsx`)**
   - **Child Selector Pills** at top (`Kidus Tadesse — Cambridge IGCSE`, `Maya Tadesse — Grade 5`) + optional Subject filter.
   - **2 Clean Tabs:** `Academic Progress & Charts` and `Verified Tutor Feedback`.
   - **Tab 1 — Academic Progress & Charts (`FR-029` – `FR-032`):**
     - 4 KPI cards: `Latest Mastery (X/5)`, `Growth vs Baseline (+X%)`, `Completed Lessons`, `Reports Received`.
     - Lazy-loaded `<Suspense fallback={<SkeletonCard />}><ProgressChartsPanel ... /></Suspense>` showing time-series trend + attendance donut ring.
     - **Periodic Reports Timeline:** Expandable/readable report cards displaying Topics Covered, Mastery & Assessment badges, Strengths/Attention Areas, Tutor Recommendations, 4-dimension Behavioral Engagement bars + mandatory `<NonClinicalDisclaimerBanner />`, and a **"Print / Save Summary"** button (`window.print()`).
   - **Tab 2 — Verified Tutor Feedback (`FR-033` – `FR-036`):**
     - Lists every parent booking with its live eligibility state:
       - **Unlocked (`completedLessonsCount >= minLessonsRequired`):** Green `"Verified Eligible"` badge + **"Submit Verified Feedback"** (or **"Edit Your Review"** + preview of existing 6-dimension scores if already submitted!).
       - **Locked (`completedLessonsCount < minLessonsRequired`):** Visual progress bar (`1 / 2 lessons completed`) + locked button explaining why feedback is gated to genuine tutoring relationships (`FR-035`).

2. **Tutor — Student Progress Reports (`/tutor/reports` → `src/pages/tutor/TutorReportsPage.tsx`)**
   - Header with **"New Progress Report"** primary button (opens `<SubmitProgressReportModal />`).
   - Assigned Students Summary strip (strictly Tutor's `ACTIVE`/`COMPLETED` bookings — shows report count and quick `"Write Report"` CTA per student).
   - Filterable list of submitted reports showing Student Name, Subject, Period, `Baseline` tag if `isBaseline`, Mastery/Assessment badges, Topics Covered, Recommendations, and behavioral scores with `<NonClinicalDisclaimerBanner />`.

3. **Tutor — Performance Score & Reviews (`/tutor/performance` → `src/pages/tutor/TutorPerformancePage.tsx`)**
   - **Composite Standing Hero Card (`FR-038` – `FR-042`):**
     - Large Composite Score (`91.4 / 100`), Rank Position badge (`Rank #1 of 3 Verified Tutors`), Completed Lessons & Verified Reviews count.
     - If tutor is still `PENDING`, shows clean pending verification explanation.
   - **5-Component Score Breakdown Card:** Visual horizontal progress bars for:
     1. Bayesian Parent Rating (`w1`)
     2. Lesson Completion Reliability (`w2`)
     3. Punctuality Rate (`w3`)
     4. Baseline-Adjusted Student Progress Delta (`w4`)
     5. Profile & Teaching Consistency (`w5`)
     + concise fairness callout explaining Bayesian smoothing (`C`, `m`) and baseline-adjusted growth (`FR-044`, `FR-045`).
   - **Anonymized Parent Feedback Section (`Guideline Sec 3`):**
     - 6-dimension average rating strip (`Effectiveness`, `Punctuality`, `Communication`, `Professionalism`, `Engagement`, `Improvement`).
     - List of anonymized verified reviews (`"Verified Parent • Cambridge IGCSE Physics"` — zero parent names/emails!) with a **"Flag Review for Admin Review"** button (`FR-037`) opening a compact reason modal.

4. **Student — My Academic Progress (`/student/progress` → `src/pages/student/StudentProgressPage.tsx`)**
   - Calm, encouraging, **read-only** K–12 view:
     - Milestone Banner: *"Great progress, Kidus! You improved by +20% since your baseline report."*
     - Lazy-loaded `<ProgressChartsPanel />` (mastery/assessment line + attendance donut).
     - Study Recommendations & Recent Reports list (showing Topics Covered, Mastery badge, Tutor Study Tips, and `<NonClinicalDisclaimerBanner />`).
     - Strictly NO feedback forms, NO tutor ranking tables, NO admin controls.

5. **Admin — Ranking Formula, Anti-Gaming Simulator & Moderation (`/admin/ranking` → `src/pages/admin/AdminRankingPage.tsx`)**
   - 3 Governance Tabs:
     1. **Formula Weights & Live Leaderboard (`PO-03`, `FR-043`):**
        - Interactive weight sliders/number inputs for `w1..w5` with live sum badge (must equal `100%` to save!), Bayesian prior mean `C`, minimum review threshold `m`, and `minLessonsForReview`.
        - **"Save & Recalculate Rankings"** + **"Reset to Defaults"** buttons.
        - Live Verified Tutor Leaderboard table showing Rank `#`, Tutor Name, Composite Score, and all 5 component scores updating in real time.
     2. **Anti-Gaming Verification Simulator (`FR-045`, Guideline Sec 9):**
        - Runs `runSyntheticSimulation(currentDraftWeights)` live as Admin moves sliders!
        - Shows 3 Pass/Warn invariant pills (`Veteran > 1-Review 5.0★`, `Veteran > Unreliable High-Volume`, `Low-Baseline High-Growth Rewarded`) + ranked comparison table of the 4 synthetic tutor profiles.
     3. **Parent Feedback Moderation Queue (`FR-037`):**
        - Filter pills (`Flagged Only`, `All Reviews`, `Hidden`).
        - Cards showing Parent Name, Tutor Name, Student Name, 6-dimension average + breakdown, Review Comment, Flag Reason (if flagged), Status badge (`Published` / `Flagged` / `Hidden by Admin`), and Admin actions: **"Hide Review"** (with note), **"Restore Review"**, or **"Dismiss Flag"**. Explicitly displays a safeguarding banner: *"Hiding a review removes abusive text and excludes it from rating calculations without altering verified lesson or attendance records."*

---

## 7. Exact Files to Create & Modify

### Create
- `src/lib/rankingEngine.ts`
- `src/services/interfaces/progressService.ts`
- `src/services/mock/mockProgressService.ts`
- `src/services/interfaces/feedbackService.ts`
- `src/services/mock/mockFeedbackService.ts`
- `src/services/interfaces/rankingService.ts`
- `src/services/mock/mockRankingService.ts`
- `src/components/shared/NonClinicalDisclaimerBanner.tsx`
- `src/components/shared/StarRatingInput.tsx`
- `src/components/charts/ProgressChartsPanel.tsx`
- `src/components/tutor/SubmitProgressReportModal.tsx`
- `src/components/parent/VerifiedFeedbackModal.tsx`
- `src/pages/parent/ParentProgressPage.tsx`
- `src/pages/tutor/TutorReportsPage.tsx`
- `src/pages/tutor/TutorPerformancePage.tsx`
- `src/pages/student/StudentProgressPage.tsx`
- `src/pages/admin/AdminRankingPage.tsx`

### Modify
- `package.json` & `package-lock.json` (install `recharts`)
- `src/types/domain.ts` (optional moderation fields on `ParentFeedback`)
- `src/data/seedMockData.ts` (multi-point progress timeline, historical feedback + 1 flagged review, `MOCK_SCHEMA_VERSION = 4`)
- `src/services/mock/mockBookingService.ts` (trigger tutor score recalculation on lesson completion/cancellation)
- `src/services/interfaces/futureServices.ts` (remove superseded `IProgressService`, `IFeedbackService`, `IRankingService` stubs)
- `src/services/index.ts` (export `progressService`, `feedbackService`, `rankingService`)
- `src/config/navigation.ts` (remove `phaseTag: 'P4'` from `/parent/progress`, `/tutor/reports`, `/tutor/performance`, `/student/progress`, `/admin/ranking`)
- `src/App.tsx` (mount all 5 Phase 4 pages in place of their `<PhasePlaceholderPage />` stubs)
- `src/pages/parent/ParentDashboardPage.tsx`, `src/pages/tutor/TutorDashboardPage.tsx`, `src/pages/admin/AdminDashboardPage.tsx` (remove `(Phase 4)` copy)

---

## 8. Step-by-Step Execution Order

1. **Step 1 — Install Recharts:** Run `npm install recharts` and verify install succeeds cleanly.
2. **Step 2 — Types, Seed Data & Pure Ranking Engine:** Update `src/types/domain.ts`, enrich `src/data/seedMockData.ts` (`MOCK_SCHEMA_VERSION = 4`), and build `src/lib/rankingEngine.ts` (Bayesian formula + synthetic anti-gaming simulator).
3. **Step 3 — Phase 4 Services:** Implement `rankingService`, `progressService`, and `feedbackService` (plus sync recalculation hook in `mockBookingService.ts`), clean up `futureServices.ts`, and export from `src/services/index.ts`.
4. **Step 4 — Shared Components & Lazy Charts:** Build `NonClinicalDisclaimerBanner.tsx`, `StarRatingInput.tsx`, and lazy-loadable `ProgressChartsPanel.tsx` (Recharts line/area + attendance donut).
5. **Step 5 — Feature Modals:** Build `SubmitProgressReportModal.tsx` and `VerifiedFeedbackModal.tsx`.
6. **Step 6 — Parent Progress & Feedback Page:** Build `src/pages/parent/ParentProgressPage.tsx`.
7. **Step 7 — Tutor Reports & Performance Pages:** Build `src/pages/tutor/TutorReportsPage.tsx` and `src/pages/tutor/TutorPerformancePage.tsx`.
8. **Step 8 — Student Progress Page:** Build `src/pages/student/StudentProgressPage.tsx`.
9. **Step 9 — Admin Ranking & Moderation Page:** Build `src/pages/admin/AdminRankingPage.tsx`.
10. **Step 10 — Routing, Nav & Verification:** Wire all 5 routes in `src/App.tsx`, remove `P4` tags in `src/config/navigation.ts`, polish dashboard copy, and run every check in Section 9.

---

## 9. Phase 4 Verification & Exit Criteria (Definition of Done)

### Automated Checks
- [ ] `npx tsc --noEmit` exits with **0 errors**.
- [ ] `npm run build` exits with **0 errors** (and confirm Recharts splits into a separate async chunk via `React.lazy` in Vite build output!).
- [ ] Zero console errors across all 4 portals.

### Critical End-to-End Acceptance Tests
- [ ] **Progress Report + Non-Clinical Disclaimer (`FR-027` – `FR-032`):**
  - As *Abebe* on `/tutor/reports`, submit a new progress report for *Kidus* → confirm the non-clinical disclaimer banner (`FR-032`) is clearly visible and cannot be dismissed.
  - Switch to *Selamawit* on `/parent/progress` → confirm the Recharts mastery/assessment chart plots the new data point against Kidus's baseline line and displays the report + disclaimer cleanly.
  - Switch to *Kidus* on `/student/progress` → confirm the read-only student chart and study tips update immediately.
- [ ] **Verified Feedback Gate & Duplicate Prevention (`FR-033` – `FR-036`):**
  - As *Selamawit* on `/parent/progress` (Feedback tab):
    - Confirm *Maya × Yonas* (`1/2 lessons`) is **LOCKED** with a progress bar.
    - Confirm *Kidus × Abebe* (`2/2 lessons`) is **UNLOCKED** → submit a 6-dimension review → verify the button immediately switches to **"Edit Your Review"** (editing updates the same record, never creates a duplicate!).
- [ ] **Live Bayesian Ranking & Anonymized Tutor View (`FR-038` – `FR-045`):**
  - Switch to *Abebe* on `/tutor/performance` → confirm his 5-component score breakdown and anonymized reviews render cleanly with zero parent names exposed, and test flagging a review.
- [ ] **Admin Weight Config, Anti-Gaming Simulator & Moderation (`FR-037`, `FR-043`, `PO-03`):**
  - Switch to *Admin (Tigist)* on `/admin/ranking`:
    - Adjust `w1..w5` (e.g., boost `Student Progress Delta`), click **Save & Recalculate**, and confirm leaderboard scores update live.
    - Open **Anti-Gaming Simulator** tab → verify the Consistent Veteran outranks the 1-Review 5.0★ tutor and the Unreliable High-Volume tutor is penalized.
    - Open **Moderation Queue** tab → hide the seeded flagged review (`fb_hist_1`) → verify it disappears from public scoring while underlying lesson completion counts remain intact.
- [ ] **Mobile Responsiveness (`360px`):** Verify Recharts `ResponsiveContainer`, star selectors, weight sliders, and moderation cards render cleanly at `360px` width with zero horizontal overflow.
