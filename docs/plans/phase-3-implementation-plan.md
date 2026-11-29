# Phase 3 Implementation Plan — Booking Lifecycle, Lesson Scheduling, Attendance, Student Schedule & Safety Reporting

> **Execution Handoff Document**
> **Prerequisite:** Phases 1 and 2 are complete and verified (`Vite + React + TypeScript + Tailwind CSS v4 + React Router + Lucide + Mock Store v2`).
> **Scope:** Build ONLY Phase 3 in this session. Keep Phase 4–5 routes mounted on `<PhasePlaceholderPage />`. Continue using `mockStore` behind typed service interfaces (`IBookingService`, `ISafetyService`) so Phase 6 Firebase wiring remains a clean swap.
> **Source Specifications:**
> - `Tutoring_Platform_SRS_v1_Initial_Draft.docx` (`FR-020` – `FR-026`, Section 2.1, Section 4.2)
> - `Tutoring_Platform_Engineering_Implementation_Guideline_v2.docx` (Sections 3, 5.3, 6, 9, 10 — `PO-02`, `PO-04`, `PO-05`)

---

## 1. Phase 3 Objective & Core End-to-End Loops

Phase 3 implements the complete **tutoring engagement and session execution lifecycle** across all 4 roles—Parent, Tutor, Student, and Admin—with strict state-machine validation, double-booking prevention, automatic PII unlock on acceptance, and mandatory K–12 child-safety reporting.

When finished, a reviewer must be able to execute these **four live end-to-end loops** in one browser session:

1. **Booking Request → Tutor Acceptance → Automatic PII Unlock (`FR-020`, `FR-021`, Guideline Sec 6):**
   Parent (*Selamawit*) visits *Hanna Girma*'s profile (`/parent/tutors/tut_hanna`) where phone/email are locked → submits a live tutoring request (child, subject, delivery mode, preferred slot, optional trial toggle per `PO-02`) → Tutor accepts on `/tutor/requests` (`REQUESTED → ACCEPTED`) → *Hanna*'s contact info immediately unlocks on `/parent/tutors/tut_hanna`!
2. **Lesson Scheduling (Single/Recurring) + Overlap Prevention + Online Link (`FR-022`, `FR-023`, `FR-026`, `PO-05`):**
   Tutor schedules single or recurring weekly lessons on an `ACCEPTED` or `ACTIVE` booking (auto-transitioning `ACCEPTED → ACTIVE` on first lesson), attaches an external Zoom/Google Meet/Jitsi link for `ONLINE` lessons, and is strictly blocked from creating overlapping lesson windows across bookings.
3. **Lesson Completion, Attendance & Late-Cancellation Tracking (`FR-024`, `FR-025`):**
   Tutor marks a `SCHEDULED` lesson as `COMPLETED` (with student presence & tutor punctuality minutes), `CANCELLED` (with actor + reason; `< 24h` automatically flagged as late cancellation), or `NO_SHOW`. Completed lesson counts increment cleanly (feeding Phase 4's verified-review gate!), Parent sees and can confirm completed lessons on `/parent/bookings`, and Student sees their read-only schedule & online Join links on `/student/schedule`.
4. **Global Child-Safety Guardrail → Admin Priority Queue (Guideline Sec 6):**
   Parent, Student, or Tutor clicks the prominent **"Report Conduct / Safety Issue"** button on any booking or lesson → ticket lands immediately in Admin's priority queue on `/admin/bookings`, where Admin reviews attendance logs, disputes, and resolves the safety ticket with an audit note.

---

## 2. Domain Model & Seed Data Adjustments (Phase 2 → Phase 3)

### 2.1 Backward-Compatible Additions in `src/types/domain.ts`
1. **Extend `Booking`** with optional lifecycle notes:
   ```ts
   preferredScheduleNote?: string;
   rejectionReason?: string;
   cancellationReason?: string;
   cancelledByRole?: UserRole;
   ```
2. **Extend `Lesson`** with optional parent confirmation and brief tutor summary:
   ```ts
   parentConfirmedAt?: string;
   lessonNotes?: string;
   ```
3. **Add `SafetyReport` Entity** (Guideline Sec 6):
   ```ts
   export type SafetyReportCategory =
     | 'INAPPROPRIATE_CONDUCT'
     | 'SAFETY_CONCERN'
     | 'NO_SHOW_DISPUTE'
     | 'COMMUNICATION_ISSUE'
     | 'OTHER';

   export type SafetyReportSeverity = 'HIGH' | 'MEDIUM';

   export type SafetyReportStatus = 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED';

   export interface SafetyReport {
     id: string;
     bookingId: string;
     lessonId?: string;
     reportedByUserId: string;
     reportedByRole: UserRole;
     category: SafetyReportCategory;
     severity: SafetyReportSeverity;
     description: string;
     status: SafetyReportStatus;
     adminResolutionNote?: string;
     resolvedBy?: string;
     resolvedAt?: string;
     createdAt: string;
   }
   ```

### 2.2 Enrich `src/data/seedMockData.ts` & Bump `MOCK_SCHEMA_VERSION = 3`
1. Add `safetyReports: SafetyReport[]` to `MockDatabaseState` (default `[]` in `createInitialMockState()`).
2. Update `src/services/mock/mockStore.ts` `isValidMockState()` to check `Array.isArray(candidate.safetyReports)`.
3. Bump `export const MOCK_SCHEMA_VERSION = 3;` so existing browsers cleanly hydrate the Phase 3 seed bookings/lessons.
4. Enrich initial seeded `bookings`, `lessons`, and `attendance` so every portal feels immediately alive on first visit:
   - **`bkg_kidus_abebe`** (`ACTIVE`, `par_selamawit` + `stu_kidus` + `tut_abebe`, `subj_cam_physics`, `PHYSICAL`, Bole, `850 ETB/hr`, `completedLessonsCount: 2`):
     - Keep 2 completed lessons (`les_0`, `les_1`) with matching `AttendanceRecord` entries (`studentPresent: true`, `tutorPunctualityMins: 0`, `parentConfirmedAt` on `les_0` and unconfirmed on `les_1` so Parent can test clicking "Confirm Lesson"!)
     - Keep 2 upcoming `SCHEDULED` lessons (`les_2` — future date, `PHYSICAL`; `les_3` — future date, `SCHEDULED`) so Tutor can immediately test completing or cancelling a lesson and Student sees upcoming sessions!
   - **`bkg_kidus_abebe_math_req`** (`REQUESTED`, `par_selamawit` + `stu_kidus` + `tut_abebe`, `subj_cam_math`, `ONLINE`, `isTrial: true`, `agreedRateEtb: 850`, `preferredScheduleNote: 'Saturdays 10:00–11:30 (Online Trial)'`, `completedLessonsCount: 0`):
     - Gives *Abebe Kebede* (a primary demo persona!) an incoming `REQUESTED` trial booking ready to **Accept** or **Decline** immediately on `/tutor/requests`!
   - **`bkg_maya_yonas_online`** (`ACTIVE`, `par_selamawit` + `stu_maya` + `tut_yonas`, `subj_eth_math`, `ONLINE`, `agreedRateEtb: 700`, `completedLessonsCount: 1`):
     - Attach 1 `COMPLETED` lesson (`les_4`) with attendance record + 1 upcoming `SCHEDULED` `ONLINE` lesson (`les_5`) pre-populated with `meetingUrl: 'https://meet.google.com/brp-eth-math'` so online meeting links (`PO-05`) are immediately testable across Parent & Tutor views!
   - Keep *Hanna Girma* (`tut_hanna`) with **0 bookings** initially so reviewers can still demonstrate the full PII Lock → Request Booking → Accept → PII Unlock transition cleanly!

---

## 3. Exact Service Layer Contracts (`src/services/`)

All state machine guards, overlap validation, and RBAC ownership checks MUST live inside the services so Phase 6 Firebase Cloud Functions / Transactions map 1-to-1.

### 3.1 `src/services/interfaces/bookingService.ts` + `src/services/mock/mockBookingService.ts`

```ts
export interface CreateBookingPayload {
  studentId: string;
  tutorId: string;
  subjectId: string;
  curriculumId: string;
  gradeId: string;
  deliveryMode: 'PHYSICAL' | 'ONLINE';
  locationDetails?: string;
  isTrial: boolean;
  preferredScheduleNote?: string;
}

export interface ScheduleLessonPayload {
  bookingId: string;
  scheduledStart: string; // ISO string
  scheduledEnd: string;   // ISO string
  meetingUrl?: string;
  repeatWeeks?: number;   // 1 (single) up to 4 (recurring weekly)
}

export interface CompleteLessonPayload {
  studentPresent: boolean;
  tutorPunctualityMins: number;
  lessonNotes?: string;
}

export interface CancelLessonPayload {
  reason: string;
}

export interface ResolvedBookingItem {
  booking: Booking;
  parentName: string;
  parentSubCity: string;
  student: {
    id: string;
    fullName: string;
    curriculumId: string;
    gradeId: string;
    schoolName?: string;
    learningNeeds: string;
  };
  tutor: {
    id: string;
    userId: string;
    fullName: string;
    photoUrl?: string;
    deliveryMode: DeliveryMode;
    serviceAreas: string[];
    /** Only populated when booking is ACCEPTED/ACTIVE/COMPLETED or viewer is ADMIN */
    unlockedContact: TutorProfile['privateContact'] | null;
  };
  lessons: Array<{
    lesson: Lesson;
    attendance: AttendanceRecord | null;
  }>;
}

export interface ResolvedLessonItem {
  lesson: Lesson;
  attendance: AttendanceRecord | null;
  booking: Booking;
  studentName: string;
  parentName: string;
  tutorName: string;
}

export interface IBookingService {
  // Read queries (strictly RBAC-scoped!)
  getBookingsForParent(parentUserId: string): Promise<ResolvedBookingItem[]>;
  getBookingsForTutor(tutorUserId: string): Promise<ResolvedBookingItem[]>;
  getScheduleForStudent(studentUserId: string): Promise<ResolvedLessonItem[]>;
  getAllBookingsForAdmin(statusFilter?: BookingStatus | 'ALL'): Promise<ResolvedBookingItem[]>;
  getAttendanceAuditForAdmin(): Promise<ResolvedLessonItem[]>;

  // Booking State Machine (FR-020, FR-021, Guideline Sec 5.3)
  createBooking(parentUserId: string, payload: CreateBookingPayload): Promise<Booking>;
  acceptBooking(bookingId: string, tutorUserId: string): Promise<Booking>;
  rejectBooking(bookingId: string, tutorUserId: string, reason: string): Promise<Booking>;
  cancelBooking(
    bookingId: string,
    actorUserId: string,
    actorRole: UserRole,
    reason: string,
  ): Promise<Booking>;
  completeEngagement(
    bookingId: string,
    actorUserId: string,
    actorRole: UserRole,
  ): Promise<Booking>;

  // Lesson & Attendance State Machine (FR-022 to FR-026, PO-05)
  scheduleLessons(tutorUserId: string, payload: ScheduleLessonPayload): Promise<Lesson[]>;
  updateLessonMeetingLink(
    lessonId: string,
    tutorUserId: string,
    meetingUrl: string,
  ): Promise<Lesson>;
  completeLesson(
    lessonId: string,
    tutorUserId: string,
    payload: CompleteLessonPayload,
  ): Promise<{ lesson: Lesson; attendance: AttendanceRecord }>;
  cancelLesson(
    lessonId: string,
    actorUserId: string,
    actorRole: UserRole,
    payload: CancelLessonPayload,
  ): Promise<{ lesson: Lesson; attendance: AttendanceRecord }>;
  markLessonNoShow(
    lessonId: string,
    tutorUserId: string,
    note: string,
  ): Promise<{ lesson: Lesson; attendance: AttendanceRecord }>;
  confirmLessonByParent(lessonId: string, parentUserId: string): Promise<Lesson>;
}
```

**Mandatory State-Machine & Validation Rules in `mockBookingService.ts`:**
1. **Valid Booking Transitions (strict allow-list):**
   - `REQUESTED` → `ACCEPTED` | `REJECTED` | `CANCELLED`
   - `ACCEPTED` → `ACTIVE` | `CANCELLED`
   - `ACTIVE` → `COMPLETED` | `CANCELLED`
   - `REJECTED`, `COMPLETED`, `CANCELLED` → **throw explicit error** (`Invalid booking transition from <current> to <next>`).
2. **`createBooking` Guards:**
   - Verify parent owns `payload.studentId`.
   - Verify `tutor.verificationStatus === 'VERIFIED'` (`FR-014`).
   - Verify `payload.deliveryMode` is compatible with `tutor.deliveryMode` (cannot request `PHYSICAL` from an `ONLINE`-only tutor or vice versa).
   - If `payload.deliveryMode === 'PHYSICAL'`, require non-empty `locationDetails`.
   - Snapshot `agreedRateEtb = tutor.hourlyRateEtb`, set `status = 'REQUESTED'`, `completedLessonsCount = 0`.
   - Push `AppNotification` to `tutor.userId` (`NEW_BOOKING_REQUEST`).
3. **`acceptBooking` / `rejectBooking` Guards:**
   - Verify caller owns the tutor profile linked to `booking.tutorId`.
   - Verify current status is `REQUESTED`.
   - `rejectBooking` requires `reason.trim().length >= 5`.
   - Push `AppNotification` to parent's `userId` (`BOOKING_ACCEPTED` or `BOOKING_REJECTED`).
4. **`scheduleLessons` Guards (Guideline Sec 5.3 & Sec 9):**
   - Booking MUST be `ACCEPTED` or `ACTIVE`.
   - Validate `start < end` and duration between 30 minutes and 4 hours.
   - Generate `1..repeatWeeks` (default 1, max 4) weekly ISO slot pairs (+7 days per repeat).
   - **Double-Booking Check:** For EVERY generated slot, check ALL `SCHEDULED` lessons across ALL bookings belonging to this `tutorId`. If `newStart < existingEnd && newEnd > existingStart`, throw `"Scheduling conflict: you already have a lesson scheduled during <formatted window>"`.
   - If `booking.status === 'ACCEPTED'`, automatically transition `booking.status = 'ACTIVE'`!
   - If `booking.deliveryMode === 'ONLINE'` and `meetingUrl` is provided, validate it starts with `https://` or `http://`.
   - Push `AppNotification` to parent's `userId` (`LESSON_SCHEDULED`).
5. **Valid Lesson Transitions (Guideline Sec 5.3 & Sec 9):**
   - Only `SCHEDULED` lessons can transition to `COMPLETED`, `CANCELLED`, or `NO_SHOW`! Attempting to complete a `CANCELLED` or already `COMPLETED` lesson MUST throw an error.
   - **`completeLesson`:** Sets `status = 'COMPLETED'`, `actualEnd = nowIso`, saves `AttendanceRecord`, recomputes `booking.completedLessonsCount` from actual `COMPLETED` lessons for that booking, and notifies parent (`LESSON_COMPLETED`).
   - **`cancelLesson`:** Requires `reason.trim().length >= 5`. Computes `hoursUntilStart = (new Date(lesson.scheduledStart).getTime() - Date.now()) / 3_600_000`. Sets `isLateCancellation = hoursUntilStart < 24`! Saves `AttendanceRecord` with `cancellationReason`, `cancelledByRole`, `isLateCancellation`, and notifies counterparty (`LESSON_CANCELLED`).
   - **`markLessonNoShow`:** Sets `status = 'NO_SHOW'`, saves `AttendanceRecord` with `studentPresent: false`, `cancellationReason: note`, notifies parent.
   - **`confirmLessonByParent`:** Requires `lesson.status === 'COMPLETED'` and parent owns the booking; sets `lesson.parentConfirmedAt = nowIso`.

### 3.2 `src/services/interfaces/safetyService.ts` + `src/services/mock/mockSafetyService.ts`
```ts
export interface SubmitSafetyReportPayload {
  bookingId: string;
  lessonId?: string;
  category: SafetyReportCategory;
  severity: SafetyReportSeverity;
  description: string;
}

export interface ResolvedSafetyReport {
  report: SafetyReport;
  reporterName: string;
  studentName: string;
  tutorName: string;
  parentName: string;
}

export interface ISafetyService {
  submitReport(
    actorUserId: string,
    actorRole: UserRole,
    payload: SubmitSafetyReportPayload,
  ): Promise<SafetyReport>;
  getAllReportsForAdmin(): Promise<ResolvedSafetyReport[]>;
  getOpenAlertCountForUser(userId: string, role: UserRole): Promise<number>;
  updateReportStatus(
    reportId: string,
    adminUserId: string,
    status: SafetyReportStatus,
    resolutionNote?: string,
  ): Promise<SafetyReport>;
}
```
**Rules:**
- `submitReport` requires `description.trim().length >= 15`, verifies the booking exists, creates the `SafetyReport` (`status: 'OPEN'`), and creates a priority `AppNotification` for all `ADMIN` users (`SAFETY_REPORT_FILED`).
- `updateReportStatus` when transitioning to `'RESOLVED'` requires a non-empty `resolutionNote` and stamps `resolvedBy = adminUserId`, `resolvedAt = nowIso`.

### 3.3 Update `src/services/index.ts` & `src/services/interfaces/futureServices.ts`
- Export `bookingService` and `safetyService` from `src/services/index.ts`.
- Remove the superseded `IBookingService` stub from `futureServices.ts` (keep Phase 4–5 stubs: `IProgressService`, `IFeedbackService`, `IRankingService`, `INotificationService`, `IPaymentProvider`, `IVideoRoomProvider`).

---

## 4. Detailed UI & Component Specifications

### 4.1 Shared Lifecycle & Safety Components (`src/components/shared/`)
1. **`BookingStatusStepper.tsx`**
   - Props: `status: BookingStatus`, `compact?: boolean`.
   - Renders a crisp 4-step progress strip (`Requested → Accepted → Active → Completed`) with active/done emerald/brand styling. If `status === 'REJECTED'` or `'CANCELLED'`, displays a clean red/neutral terminal status pill alongside the step where it terminated.
2. **`SafetyReportModal.tsx`**
   - Props: `isOpen`, `onClose`, `bookingId`, `lessonId?`, `contextLabel` (e.g., *"Booking: Kidus • IGCSE Physics with Abebe Kebede"*), `onSubmitted?: () => void`.
   - Category `<Select>` (`Inappropriate Conduct`, `Child Safety Concern`, `No-Show / Punctuality Dispute`, `Communication Issue`, `Other`).
   - Auto-selects `HIGH` severity for Conduct/Safety categories and `MEDIUM` for disputes (editable).
   - Description `<Textarea>` with clear safeguarding copy: *"Reports are routed immediately to Platform Administrators for priority review (SRS Sec 4.2)."*
   - Submits via `safetyService.submitReport`, calls `bumpDataVersion()`, and shows a reassuring confirmation state before closing.

### 4.2 Live Booking Request Modal (`src/components/parent/RequestBookingModal.tsx`)
- Wire into **`src/pages/parent/TutorDetailPage.tsx`** replacing the Phase 2 informational modal!
- Props: `isOpen`, `onClose`, `tutor: PublicTutorProfile`, `subjectMappings: TutorSubjectMapping[]`, `availability: TutorAvailabilitySlot[]`, `onBookingCreated: (booking: Booking) => void`.
- Form Fields:
  1. **Select Child** (loaded from `studentService.getStudentsByParentUserId`; if parent has 0 children, show an inline link to `/parent/children` to add one first).
  2. **Select Subject** (populates dynamically from `subjectMappings` with resolved curriculum & subject labels; auto-suggests a subject matching the selected child!).
  3. **Delivery Mode** (`Physical (In-Person)` vs. `Online`), respecting `tutor.deliveryMode`.
  4. **Location Details** (shown when `PHYSICAL`; pre-filled with Parent's sub-city, e.g., `"Bole — Family Residence, Parent Present"`).
  5. **Preferred Weekly Time Window** (clickable chips generated from `tutor`'s real `availability` slots + free-text fallback input).
  6. **Request Trial Lesson `<Toggle>` (`PO-02`):** Shown when `config.allowTrialLessons === true`, labeled *"Request Introductory Trial Session"*.
  7. **Rate & Payment Notice Card (`PO-04`):** Displays `Agreed Rate: {tutor.hourlyRateEtb} ETB/hr` and `Direct / Offline Settlement (MVP — automated Telebirr/Chapa payment arrives in Phase 2/5)`.
- On submit: calls `bookingService.createBooking`, bumps `dataVersion`, and shows a clean success view with **"View My Bookings"** button (`/parent/bookings`).

### 4.3 Tutor Modals (`src/components/tutor/`)
1. **`ScheduleLessonModal.tsx`**
   - Props: `isOpen`, `onClose`, `eligibleBookings: ResolvedBookingItem[]`, `defaultBookingId?: string`, `onScheduled: () => void`.
   - Fields: Booking selector (filtered to `ACCEPTED` & `ACTIVE`), Date (`type="date"`, default tomorrow), Start Time (`type="time"`, default `16:30`), End Time (`type="time"`, default `18:00`), Recurrence selector (`Single Lesson`, `Weekly × 2 weeks`, `Weekly × 4 weeks`), and if selected booking is `ONLINE`, an **Online Meeting URL** input (`PO-05`, placeholder `https://meet.google.com/...` or Zoom/Jitsi link).
   - Shows inline red `<Alert>` if `scheduleLessons` detects a double-booking overlap!
2. **`CompleteLessonModal.tsx`**
   - Props: `isOpen`, `onClose`, `lessonItem: ResolvedLessonItem`, `onUpdated: () => void`.
   - 3 clean mode tabs inside the modal:
     - **Mark Completed (`COMPLETED`):** `Student Present` `<Toggle>` (default `true`), `Tutor Punctuality` `<Select>` (`On Time — 0 mins`, `5 mins late`, `10 mins late`, `15 mins late`, `20+ mins late`), `Brief Lesson Notes` `<Textarea>` (optional).
     - **Cancel Session (`CANCELLED`):** Automatically computes hours until `lesson.scheduledStart` and displays a bold amber/red `<Alert>` if `< 24 hours` (*"Less than 24 hours before start: this will be flagged as a Late Cancellation."*), plus required `Cancellation Reason` `<Textarea>`.
     - **Student No-Show (`NO_SHOW`):** Required brief note.

### 4.4 Exact 5 Phase 3 Pages to Build

1. **Parent — Bookings & Lessons (`/parent/bookings` → `src/pages/parent/ParentBookingsPage.tsx`)**
   - Filter tabs with live counts: `All`, `Active & Accepted`, `Pending Requests`, `Completed & Cancelled`.
   - Each booking card includes:
     - Header: Child Name, Subject + Curriculum/Grade badges, `Trial` badge (if `isTrial`), Delivery Mode badge (`In-Person` / `Online`), Agreed Rate (`ETB/hr`).
     - `<BookingStatusStepper status={booking.status} />`
     - Tutor link (`/parent/tutors/${tutor.id}`) + PII status pill (`Contact Unlocked: +251...` when `ACCEPTED`/`ACTIVE`, or `Contact Protected until Accepted` when `REQUESTED`).
     - Booking Actions: `Withdraw Request` (when `REQUESTED`), `Mark Engagement Completed` (when `ACTIVE`), and prominent outline/danger-tint **"Report Conduct / Safety Issue"** button.
     - **Lessons & Attendance Accordion / List** (expanded by default on `ACTIVE` bookings):
       - Displays `completedLessonsCount` progress chip (e.g., `"2 lessons completed"` — neatly hinting toward Phase 4's verified review threshold!).
       - Upcoming `SCHEDULED` lessons: Date/Time (`EAT`), physical location or **"Join Online Lesson"** external button (`target="_blank" rel="noopener noreferrer"` when `meetingUrl` exists), plus `"Cancel Lesson"` button (shows `< 24h` late warning in confirm modal).
       - Completed/Past lessons: Attendance pills (`Student Present`, `On Time` / `+X min late`), `"Confirmed"` green pill if `parentConfirmedAt` is set, or **"Confirm Lesson"** button calling `confirmLessonByParent`!

2. **Tutor — Incoming Booking Requests (`/tutor/requests` → `src/pages/tutor/TutorRequestsPage.tsx`)**
   - Filter tabs: `Pending Requests` (default), `Accepted & Active`, `Declined & Cancelled`.
   - Each card enforces **RBAC-scoped student visibility** (shows student name, grade, curriculum, learning needs, parent sub-city, preferred schedule note, delivery mode, `Trial` badge, and agreed ETB rate).
   - Actions:
     - `REQUESTED`: **"Accept Request"** (Emerald primary) + **"Decline"** (Danger outline → inline/modal required `rejectionReason`).
     - `ACCEPTED` / `ACTIVE`: **"Schedule Lesson"** button (opens `<ScheduleLessonModal />` pre-selected to this booking!) + **"View Schedule"** link + **"Report Conduct / Safety Issue"** button.
   - If Tutor's profile is still `PENDING`, show a helpful `<Alert variant="warning">` noting they will receive requests once Admin verifies their profile.

3. **Tutor — Lesson Schedule & Attendance (`/tutor/schedule` → `src/pages/tutor/TutorSchedulePage.tsx`)**
   - Header with **"Schedule New Lesson"** primary button (opens `<ScheduleLessonModal />`, disabled with helper tooltip if tutor has no `ACCEPTED`/`ACTIVE` bookings).
   - Filter tabs: `Upcoming Scheduled`, `Completed & Attendance`, `Cancelled & No-Show`.
   - Chronological session cards:
     - Date & Time (`EAT`), Student Name, Subject & Grade, Delivery Mode badge (`Physical` with `locationDetails` or `Online` with clickable meeting link + inline **"Edit Meeting Link"** modal/popover per `PO-05`).
     - For `SCHEDULED`: **"Log Completion / Attendance"** primary button (opens `<CompleteLessonModal />`) + **"Report Safety Issue"** button.
     - For `COMPLETED`: Attendance summary strip (`Student Present/Absent`, `Punctuality`, `Parent Confirmed` badge, `lessonNotes`).
     - For `CANCELLED` / `NO_SHOW`: Cancellation actor, reason, and crimson **`Late Cancellation (< 24h)`** badge if `attendance?.isLateCancellation`.

4. **Student — My Lesson Schedule (`/student/schedule` → `src/pages/student/StudentSchedulePage.tsx`)**
   - Calm, age-appropriate, **strictly read-only** schedule view (`FR-006`, Sec 2.1):
     - Tabs: `Upcoming Lessons` and `Past Sessions`.
     - Session cards show: Subject, Date & Time (`EAT`), Assigned Tutor Name (zero tutor PII!), Delivery Mode (`In-Person` or `Online`), and a prominent **"Join Online Class"** button when `meetingUrl` is present.
     - Completed lessons show friendly emerald `"Completed"` badge + any brief tutor `lessonNotes`.
     - Zero booking creation, cancellation, or tutor-search controls.
     - Supportive **"Report a Safety or Conduct Concern"** button (`<SafetyReportModal />`) on each session/header so K–12 students always have a direct safety channel to Admins.

5. **Admin — Bookings, Attendance Audit & Safety Disputes (`/admin/bookings` → `src/pages/admin/AdminBookingsPage.tsx`)**
   - Top 4 KPI Cards: `Active Engagements`, `Pending Requests`, `Late Cancellations (< 24h)`, and **`Open Safety Reports`** (highlighted in red tint when `> 0`).
   - 3 Clean Governance Tabs:
     1. **All Bookings:** Status filter dropdown + responsive table/cards showing Parent, Student, Tutor, Subject, Delivery Mode, Completed Lessons, Status badge, and an Admin **"Resolve / Cancel Dispute"** action for non-terminal bookings.
     2. **Attendance & Reliability Audit:** Chronological audit list of all completed/cancelled/no-show lessons with attendance metadata, punctuality minutes, cancellation actor/reason, and crimson `Late (< 24h)` flags.
     3. **Priority Safety & Conduct Queue:** Displays all `SafetyReport` items with severity badge (`HIGH` / `MEDIUM`), category, reporter role & name, booking context, description, status badge (`OPEN` / `UNDER_REVIEW` / `RESOLVED`), and **"Review & Update"** modal allowing Admin to move status to `UNDER_REVIEW` or `RESOLVED` with a required `adminResolutionNote`.

---

## 5. Exact Files to Create & Modify

### Create
- `src/services/interfaces/bookingService.ts`
- `src/services/mock/mockBookingService.ts`
- `src/services/interfaces/safetyService.ts`
- `src/services/mock/mockSafetyService.ts`
- `src/components/shared/BookingStatusStepper.tsx`
- `src/components/shared/SafetyReportModal.tsx`
- `src/components/parent/RequestBookingModal.tsx`
- `src/components/tutor/ScheduleLessonModal.tsx`
- `src/components/tutor/CompleteLessonModal.tsx`
- `src/pages/parent/ParentBookingsPage.tsx`
- `src/pages/tutor/TutorRequestsPage.tsx`
- `src/pages/tutor/TutorSchedulePage.tsx`
- `src/pages/student/StudentSchedulePage.tsx`
- `src/pages/admin/AdminBookingsPage.tsx`

### Modify
- `src/types/domain.ts` (optional booking/lesson notes + `SafetyReport` types)
- `src/data/seedMockData.ts` (`safetyReports`, enriched Phase 3 bookings/lessons/attendance, `MOCK_SCHEMA_VERSION = 3`)
- `src/services/mock/mockStore.ts` (validate `safetyReports` array)
- `src/services/interfaces/futureServices.ts` (remove superseded `IBookingService` stub)
- `src/services/index.ts` (export `bookingService` and `safetyService`)
- `src/pages/parent/TutorDetailPage.tsx` (replace informational preview modal with live `<RequestBookingModal />`)
- `src/config/navigation.ts` (remove `phaseTag: 'P3'` from `/parent/bookings`, `/tutor/requests`, `/tutor/schedule`, `/student/schedule`, `/admin/bookings`)
- `src/App.tsx` (replace the 5 Phase 3 `<PhasePlaceholderPage />` routes with the real pages)
- `src/pages/parent/ParentDashboardPage.tsx` & `src/pages/admin/AdminDashboardPage.tsx` (display live open safety report count & remove `(Phase 3)` copy)

---

## 6. Step-by-Step Execution Order

1. **Step 1 — Types, Seed Data & Store Validation:** Update `src/types/domain.ts`, `src/data/seedMockData.ts` (`MOCK_SCHEMA_VERSION = 3`), and `src/services/mock/mockStore.ts`.
2. **Step 2 — Booking & Safety Services:** Implement `bookingService` (`mockBookingService.ts`) with strict state machines + overlap detection, and `safetyService` (`mockSafetyService.ts`); clean up `futureServices.ts` and export from `src/services/index.ts`.
3. **Step 3 — Shared & Role Modals:** Build `BookingStatusStepper.tsx`, `SafetyReportModal.tsx`, `RequestBookingModal.tsx`, `ScheduleLessonModal.tsx`, and `CompleteLessonModal.tsx`.
4. **Step 4 — Wire Live Booking Request on Tutor Detail:** Update `src/pages/parent/TutorDetailPage.tsx` to use `<RequestBookingModal />`.
5. **Step 5 — Parent Bookings Page:** Build `src/pages/parent/ParentBookingsPage.tsx`.
6. **Step 6 — Tutor Requests & Schedule Pages:** Build `src/pages/tutor/TutorRequestsPage.tsx` and `src/pages/tutor/TutorSchedulePage.tsx`.
7. **Step 7 — Student Schedule Page:** Build `src/pages/student/StudentSchedulePage.tsx`.
8. **Step 8 — Admin Bookings, Attendance & Safety Page:** Build `src/pages/admin/AdminBookingsPage.tsx`.
9. **Step 9 — Routing, Nav & Dashboard Updates:** Wire all 5 pages in `src/App.tsx`, remove `P3` nav tags in `src/config/navigation.ts`, and update live safety/booking copy on `ParentDashboardPage.tsx` & `AdminDashboardPage.tsx`.
10. **Step 10 — Verify & QA:** Run `npx tsc --noEmit`, `npm run build`, and every acceptance test in Section 7.

---

## 7. Phase 3 Verification & Exit Criteria (Definition of Done)

### Automated Checks
- [ ] `npx tsc --noEmit` exits with **0 errors**.
- [ ] `npm run build` exits with **0 errors**.
- [ ] Zero console errors across all 4 portals.

### Critical End-to-End Acceptance Tests
- [ ] **Request → Accept → Automatic PII Unlock (`FR-020`, `FR-021`, Guideline Sec 6):**
  - As *Selamawit*, open `/parent/tutors/tut_hanna` → verify contact info is LOCKED → click **Request Tutoring Session** → submit a trial request for *Maya* → verify it appears on `/parent/bookings` as `REQUESTED` (contact still locked).
  - Switch to *Abebe* on `/tutor/requests` → **Accept** the seeded trial request (`bkg_kidus_abebe_math_req`) → verify status moves `REQUESTED → ACCEPTED`.
  - Verify declining a request requires a reason and moves status to `REJECTED` (terminal).
- [ ] **Scheduling, Auto-Activation & Overlap Blocking (`FR-022`, `FR-023`, Guideline Sec 9):**
  - As *Abebe* on `/tutor/schedule`, schedule a lesson on the newly `ACCEPTED` booking → confirm booking auto-transitions to `ACTIVE` and online meeting URL (`PO-05`) saves cleanly.
  - Try scheduling a 2nd lesson for *Abebe* at the exact same overlapping date/time → verify the overlap guard blocks it with a clear error message!
- [ ] **Lesson Completion, Attendance & Late Cancellation (`FR-024`, `FR-025`):**
  - As *Abebe*, mark a `SCHEDULED` lesson `COMPLETED` with punctuality + student present → confirm `booking.completedLessonsCount` increments immediately.
  - Switch to *Selamawit* on `/parent/bookings` → confirm the newly completed lesson appears with attendance badges and clicking **Confirm Lesson** stamps confirmation.
  - Cancel a lesson scheduled `< 24 hours` from now (or verify the `< 24h` warning in the Cancel modal) → verify `isLateCancellation` is flagged in Admin's Attendance Audit tab.
- [ ] **Read-Only Student Schedule (`FR-006`, Sec 2.1):**
  - Switch to *Kidus* (`STUDENT`) → open `/student/schedule` → verify upcoming & completed lessons render cleanly with zero tutor PII and zero booking/search buttons.
- [ ] **Global Child-Safety Reporting → Admin Resolution (Guideline Sec 6):**
  - From Parent, Tutor, or Student view, click **Report Conduct / Safety Issue** and submit a report.
  - Switch to *Admin (Tigist)* → open `/admin/bookings` → confirm the report appears immediately in the **Priority Safety & Conduct Queue** with KPI count incremented → resolve it with a resolution note and confirm status updates to `RESOLVED`.
- [ ] **Mobile Responsiveness (`360px`):** Verify `/parent/bookings`, `/tutor/requests`, `/tutor/schedule`, `/student/schedule`, and `/admin/bookings` (including all modals) at `360px` width with zero horizontal overflow.
