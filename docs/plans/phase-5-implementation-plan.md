# Phase 5 Implementation Plan — Notifications, Parent-Oversight Messaging, Learning Materials, Safeguarding Audit & Final Prototype Polish

> **Execution Handoff Document**
> **Prerequisite:** Phases 1, 2, 3, and 4 are complete and verified (`Vite + React 19 + TypeScript + Tailwind CSS v4 + React Router + Lucide + Recharts + Mock Store v4`).
> **Scope:** Complete the **final 4 interactive UI screens**, light up the **global header Notification Bell**, wire clean **PO-04 (Payment)** and **PO-05 (Online Classroom)** adapter stubs, and remove all remaining `<PhasePlaceholderPage />` stubs so the entire 4-portal UI prototype is 100% live and ready for stakeholder demos & Phase 6 Firebase backend wiring.
> **Source Specifications:**
> - `Tutoring_Platform_SRS_v1_Initial_Draft.docx` (Sections 2.1, 3.9, 3.10, 4.2, 4.3, 4.4)
> - `Tutoring_Platform_Engineering_Implementation_Guideline_v2.docx` (Sections 3, 6, 8, 9, 10 — `PO-01` through `PO-06`)

---

## 1. Phase 5 Objective & Core End-to-End Loops

Phase 5 closes every remaining placeholder across Parent, Tutor, Student, and Admin portals. When finished, **zero** placeholder screens remain and a reviewer can demo these **five live end-to-end loops**:

1. **Live Event-Driven Notification Center (`SRS Sec 3.9`):**
   Actions across Phases 2–4 (tutor verification, booking request/acceptance, lesson scheduling/completion, progress reports, verified feedback, safety reports) surface immediately inside the **Header Notification Bell** in `AppShell.tsx` with accurate unread count, one-click deep-link navigation, mark-read / mark-all-read, and channel preferences (`In-App`, `Email`, and Ethiopia `SMS` toggle).
2. **Child-Safe Parent-Oversight Messaging (`SRS Sec 3.9 & 4.2`, `Guideline Sec 6`):**
   Messaging is strictly scoped to active/requested bookings (no unsolicited cold-messaging). Any message sent between **Student (*Kidus*)** and **Tutor (*Abebe*)** carries a mandatory **`Parent Visible (CC)`** banner and appears live in **Parent (*Selamawit*)**'s inbox where she can monitor and reply directly!
3. **Tutor → Student Shared Learning Materials & Assignments (`SRS Sec 2.1 & 3.10`):**
   Tutor shares a worksheet, past paper, or assignment on `/tutor/messages` → it immediately appears on *Kidus*'s `/student/materials` (and live on `/student/dashboard`), where *Kidus* can filter materials and check off completed assignments.
4. **Clean Adapter Previews for `PO-04` (Payments) & `PO-05` (Online Classroom):**
   Parents view ETB billing summaries and record manual/offline payment confirmations via `paymentProvider` alongside clear preview badges for *"Telebirr"* and *"Chapa"*; Tutors & Students access a clean pre-session **Online Lesson Lobby** for Zoom / Google Meet / Jitsi links alongside an *"Integrated Whiteboard (Post-MVP)"* preview.
5. **Admin Safeguarding, Policy Gates (`PO-01`–`PO-06`) & Audit Logs (`/admin/safety`):**
   Admin manages all safeguarding reports, toggles live Product-Owner policy switches (`allowIndependentStudentLogin`, `allowTrialLessons`, `dataRetentionDays`), and audits a chronological platform governance log.

---

## 2. Domain Model & Seed Data Adjustments (Phase 4 → Phase 5)

### 2.1 Backward-Compatible Additions in `src/types/domain.ts`
Add these 5 Firestore-compatible types and optional `dataRetentionDays` on `SystemConfig`:

```ts
export interface ChatMessage {
  id: string;
  bookingId: string;
  senderUserId: string;
  senderRole: UserRole;
  senderName: string;
  body: string;
  /** True for all K-12 student-accessible threads (Guideline Sec 6 Parent CC). */
  isParentSupervised: boolean;
  createdAt: string;
}

export type LearningMaterialType = 'WORKSHEET' | 'PAST_PAPER' | 'ASSIGNMENT' | 'LINK';

export interface LearningMaterial {
  id: string;
  bookingId: string;
  studentId: string;
  tutorId: string;
  title: string;
  type: LearningMaterialType;
  description: string;
  resourceLabel: string; // e.g., PDF filename or external URL
  dueDate?: string;
  completedByStudent: boolean;
  createdAt: string;
}

export interface ManualPaymentRecord {
  id: string;
  bookingId: string;
  parentId: string;
  amountEtb: number;
  lessonsCovered: number;
  referenceNote: string;
  method: 'OFFLINE_MANUAL';
  confirmedAt: string;
}

export interface NotificationPreferences {
  userId: string;
  inApp: boolean;
  email: boolean;
  sms: boolean;
}

export interface AuditLogEntry {
  id: string;
  actorUserId: string;
  actorRole: UserRole;
  actorName: string;
  action: string;
  targetType: 'TUTOR' | 'BOOKING' | 'FEEDBACK' | 'SAFETY' | 'CONFIG' | 'PAYMENT';
  targetId: string;
  summary: string;
  createdAt: string;
}
```
Also add optional `dataRetentionDays?: number;` to `SystemConfig` (default `1095` in `DEFAULT_SYSTEM_CONFIG`).

### 2.2 Enrich `src/data/seedMockData.ts` & `src/services/mock/mockStore.ts` (`MOCK_SCHEMA_VERSION = 5`)
1. Add to `MockDatabaseState`:
   - `messages: ChatMessage[]`
   - `learningMaterials: LearningMaterial[]`
   - `manualPayments: ManualPaymentRecord[]`
   - `notificationPreferences: NotificationPreferences[]`
   - `auditLogs: AuditLogEntry[]`
2. Update `isValidMockState` in `src/services/mock/mockStore.ts` to validate these arrays.
3. Bump `export const MOCK_SCHEMA_VERSION = 5;`.
4. Seed realistic Phase 5 demo records so every new tab is immediately rich:
   - **`notifications` (5 seeded items across roles):**
     - For `usr_parent_selamawit`: `"New Progress Report Available for Kidus"` (unread), `"Lesson Confirmed: IGCSE Physics"` (read).
     - For `usr_tutor_abebe`: `"New Trial Request: IGCSE Mathematics"` (unread), `"New Verified Parent Review Received"` (unread).
     - For `usr_admin_tigist`: `"1 Pending Tutor Verification: Dawit Hailu"` (unread), `"1 Flagged Review Awaiting Moderation"` (unread).
   - **`messages` (4 seeded messages on `bkg_kidus_abebe` & `bkg_maya_yonas_online`):**
     - A realistic 3-message supervised thread on `bkg_kidus_abebe` involving *Abebe* (Tutor), *Kidus* (Student), and *Selamawit* (Parent CC!) discussing the upcoming Kinematics past paper.
     - A 1-message coordination note on `bkg_maya_yonas_online` from *Yonas* to *Selamawit* confirming the Google Meet link.
   - **`learningMaterials` (3 seeded items on `bkg_kidus_abebe` & `bkg_maya_yonas_online`):**
     - `mat_1`: `"IGCSE Physics Paper 4 — Kinematics & Graphs"` (`PAST_PAPER`, `completedByStudent: true`)
     - `mat_2`: `"Forces & Momentum Practice Worksheet"` (`ASSIGNMENT`, due in 2 days, `completedByStudent: false`)
     - `mat_3`: `"Grade 5 Fractions Visual Study Guide"` (`WORKSHEET`, for Maya)
   - **`manualPayments` (1 seeded record on `bkg_kidus_abebe`):**
     - `pay_1`: `1700 ETB` covering 2 completed lessons (`referenceNote: 'CBE Mobile Transfer Ref #FT2611982'`).
   - **`auditLogs` (4 seeded governance entries):**
     - Tutor KYC verification of *Abebe Kebede*, *Hanna Girma*, *Yonas Alemayehu*, and initial `PO-03` Bayesian config baseline.

---

## 3. Exact Service Layer Contracts (`src/services/`)

### 3.1 `src/services/interfaces/notificationService.ts` + `src/services/mock/mockNotificationService.ts`
```ts
export interface INotificationService {
  getNotificationsForUser(userId: string): Promise<AppNotification[]>;
  getUnreadCount(userId: string): Promise<number>;
  markAsRead(notificationId: string): Promise<void>;
  markAllAsRead(userId: string): Promise<void>;
  getPreferences(userId: string): Promise<NotificationPreferences>;
  updatePreferences(
    userId: string,
    patch: Partial<Omit<NotificationPreferences, 'userId'>>,
  ): Promise<NotificationPreferences>;
}
```
Include a helper `resolveNotificationRoute(notification: AppNotification, role: UserRole): string` so clicking any notification in the bell popover routes cleanly to the right page (`/parent/progress`, `/tutor/requests`, `/admin/verifications`, `/admin/bookings`, etc.)!

### 3.2 `src/services/interfaces/messagingService.ts` + `src/services/mock/mockMessagingService.ts`
```ts
export interface MessageThreadSummary {
  bookingId: string;
  bookingStatus: BookingStatus;
  studentName: string;
  parentName: string;
  tutorName: string;
  subjectId: string;
  isStudentEnabled: boolean; // true when student has login -> Parent CC active
  lastMessage: ChatMessage | null;
  messageCount: number;
}

export interface IMessagingService {
  getThreadsForUser(userId: string, role: UserRole): Promise<MessageThreadSummary[]>;
  getMessagesByBooking(bookingId: string, actorUserId: string, actorRole: UserRole): Promise<ChatMessage[]>;
  sendMessage(
    bookingId: string,
    senderUserId: string,
    senderRole: UserRole,
    body: string,
  ): Promise<ChatMessage>;
}
```
**Child-Safety Rules (`Guideline Sec 6`):**
- Only participants linked to the booking (`parent`, `tutor`, or the booking's `student` when `student.userId === userId`) can read or send messages on `bookingId`.
- All messages automatically set `isParentSupervised = true`.
- Sending a message creates an `AppNotification` (`NEW_MESSAGE`) for the other participant(s) — whenever a Student or Tutor posts on a student-enabled booking, the Parent ALSO receives visibility/notification!

### 3.3 `src/services/interfaces/materialsService.ts` + `src/services/mock/mockMaterialsService.ts`
```ts
export interface CreateMaterialPayload {
  bookingId: string;
  title: string;
  type: LearningMaterialType;
  description: string;
  resourceLabel: string;
  dueDate?: string;
}

export interface IMaterialsService {
  getMaterialsForTutor(tutorUserId: string): Promise<LearningMaterial[]>;
  getMaterialsForStudent(studentUserId: string): Promise<LearningMaterial[]>;
  createMaterial(tutorUserId: string, payload: CreateMaterialPayload): Promise<LearningMaterial>;
  toggleMaterialCompleted(materialId: string, studentUserId: string): Promise<LearningMaterial>;
  deleteMaterial(materialId: string, tutorUserId: string): Promise<void>;
}
```

### 3.4 `src/services/interfaces/adapters.ts` + `src/services/mock/mockAdapters.ts` (`PO-04`, `PO-05`, Audit)
- **`paymentProvider: IPaymentProvider` (`PO-04`):**
  - `mode: 'OFFLINE_MANUAL'`
  - `getPaymentsForParent(parentUserId: string): Promise<ManualPaymentRecord[]>`
  - `recordManualConfirmation(parentUserId: string, bookingId: string, amountEtb: number, lessonsCovered: number, referenceNote: string): Promise<ManualPaymentRecord>` (also appends an `AuditLogEntry` + tutor notification!).
- **`videoRoomProvider: IVideoRoomProvider` (`PO-05`):**
  - `mode: 'EXTERNAL_MEETING_URL'`
  - `attachMeetingLink(lessonId: string, tutorUserId: string, meetingUrl: string): Promise<Lesson>`
- **`auditService: IAuditService` (`PO-06`):**
  - `getAuditLogsForAdmin(): Promise<AuditLogEntry[]>`
  - `appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): Promise<AuditLogEntry>`

Update `src/services/index.ts` to export `notificationService`, `messagingService`, `materialsService`, `paymentProvider`, `videoRoomProvider`, and `auditService`. Remove `src/services/interfaces/futureServices.ts` (all adapters now have dedicated real interface files!).

---

## 4. Detailed UI & Component Specifications

### 4.1 Live Global Notification Bell (`src/components/layout/NotificationBell.tsx`)
- Wire directly into `src/components/layout/AppShell.tsx` (replacing lines 177–201 static placeholder!).
- Subscribes to `user` & `dataVersion` from `useAuth()`.
- Displays unread badge count (hidden or muted when `0`, crimson/brand pill when `> 0`).
- Popover (`w-80 max-w-[calc(100vw-2rem)]` so it fits `360px` screens cleanly!):
  - Header with `Notifications` + `"Mark all read"` button.
  - Scrollable list of up to 8 recent items with unread dot, relative timestamp, title, body preview, and click handler that marks read + navigates to the relevant route.
  - Footer link to full notifications view (`/parent/messages?tab=notifications` for Parent, `/tutor/messages` for Tutor, `/admin/safety` for Admin).

### 4.2 Reusable Supervised Messaging Panel (`src/components/shared/SupervisedMessagingPanel.tsx`)
- Shared cleanly by Parent (`/parent/messages`), Tutor (`/tutor/messages`), and Student (`/student/materials`)!
- Responsive split-pane: Thread list on left (`w-full md:w-72`), active chat window on right (mobile toggles cleanly between list and active conversation with a Back button!).
- **Persistent Child-Safety Banner inside every thread (`Guideline Sec 6`):**
  - Badge + notice: **`Parent Oversight Active (CC)`** — *"For K–12 child safeguarding, supervising parents have full visibility into all tutoring conversations."*
- Message bubbles show Sender Name, Role Badge (`Parent`, `Tutor`, `Student`), Timestamp, and message body.
- Composer input + Send button persists immediately via `messagingService.sendMessage` and bumps `dataVersion`.

### 4.3 Exact 4 Final Pages to Build

1. **Parent — Messages, Notifications & Billing (`/parent/messages` → `src/pages/parent/ParentMessagesPage.tsx`)**
   - 3 Clean Tabs (supports `?tab=messages|notifications|billing`):
     - **Tab 1 — Messages (Parent Oversight CC):** Mounts `<SupervisedMessagingPanel />`. Shows *Kidus ↔ Abebe* (with `Parent CC` badge so Selamawit sees Kidus's messages and can reply!) and *Maya ↔ Yonas*.
     - **Tab 2 — Notifications & Channel Preferences (`SRS Sec 3.9`):**
       - Notification Channel Preferences card with `<Toggle>` switches: `In-App Notifications` (always active), `Email Alerts`, and **`Ethiopian SMS Gateway Alerts (+251)`** (labeled *"SMS delivery activates in Backend Phase"*).
       - Full notification feed with `Unread Only` / `All` filter and `"Mark all read"`.
     - **Tab 3 — Billing & Offline Settlement (`PO-04`):**
       - Summary of active bookings (`completedLessonsCount × agreedRateEtb`).
       - **"Log Manual / Offline Payment"** modal (Select Booking, Lessons Covered, Amount ETB, Bank/Cash Reference Note) backed by `paymentProvider`.
       - Payment History list (`pay_1` + any new confirmations).
       - **Phase 2 Payment Gateway Adapter Preview Card:** Displays clean disabled preview chips for **`Telebirr`**, **`Chapa`**, and **`Bank Receipt Verification`** noting clean `IPaymentProvider` readiness.

2. **Tutor — Messages, Shared Materials & Online Lobby (`/tutor/messages` → `src/pages/tutor/TutorMessagesPage.tsx`)**
   - 3 Clean Tabs:
     - **Tab 1 — Parent & Supervised Student Messages:** Mounts `<SupervisedMessagingPanel />` with K–12 Parent-CC visibility banner.
     - **Tab 2 — Shared Learning Materials (`SRS Sec 2.1 / 3.10`):**
       - **"Share Study Material"** button opening a clean `<Modal>` (Select Active Booking, Title, Type: `Worksheet | Past Paper | Assignment | Link`, Description, File Name / URL, optional Due Date).
       - List of shared materials showing student completion status (`Completed by Student` emerald pill vs. `Assigned`) and Delete button.
     - **Tab 3 — Online Lesson Lobby (`PO-05`):**
       - Lists Tutor's upcoming `ONLINE` lessons with one-click Copy Link / Join button (`Zoom / Google Meet / Jitsi`) + pre-lesson audio/bandwidth checklist + *"Integrated Whiteboard Classroom (Post-MVP)"* preview banner.

3. **Student — Learning Materials, Assignments & Supervised Updates (`/student/materials` → `src/pages/student/StudentMaterialsPage.tsx`)**
   - 3 Student-Friendly Tabs:
     - **Tab 1 — Study Materials & Assignments:**
       - Filter chips (`All`, `Worksheets`, `Past Papers`, `Assignments`).
       - Cards showing material title, type badge, tutor note, due date, resource label, and interactive **"Mark as Completed"** checkbox toggle (`materialsService.toggleMaterialCompleted`).
     - **Tab 2 — Supervised Tutor Messages:**
       - Mounts `<SupervisedMessagingPanel />` with prominent non-dismissible banner: **`Parent Visible (CC): Your parent can see all messages in this conversation for your safety.`**
     - **Tab 3 — Online Study Room (`PO-05`):**
       - Friendly pre-session checklist + direct `"Join Online Lesson"` button for any scheduled online session with a `meetingUrl`.

4. **Admin — Child Safeguarding, Policy Gates & Audit Logs (`/admin/safety` → `src/pages/admin/AdminSafetyPage.tsx`)**
   - 3 Governance Tabs:
     - **Tab 1 — Child Safeguarding Queue (`SRS Sec 4.2`):**
       - Live safeguarding metrics (`Open Priority Reports`, `Resolved Reports`, `Parent-Supervised Student Accounts`) + embedded safety report review list connected to `safetyService` (allowing Admin to review/resolve right here too!).
     - **Tab 2 — Product-Owner Policy Gates (`PO-01` – `PO-06`):**
       - Interactive persisted controls using `configService.updateSystemConfig`:
         - `PO-01`: `Allow Independent Student Logins (Grades 9–12 / IGCSE+)` `<Toggle>`
         - `PO-02`: `Allow Trial Lesson Requests` `<Toggle>`
         - `PO-06`: `Data Retention Period (Days)` numeric input (default `1095` days / 3 years) + Soft-Delete policy badge
         - Read-only Adapter Status Cards for `PO-03` (link to `/admin/ranking`), `PO-04` (`OFFLINE_MANUAL` active / Telebirr & Chapa ready), and `PO-05` (`EXTERNAL_MEETING_URL` active / WebRTC ready).
       - Saving appends an `AuditLogEntry` (`CONFIG_UPDATED`).
     - **Tab 3 — Platform Audit Log:**
       - Filterable chronological table/cards of `AuditLogEntry` records (`ALL`, `TUTOR`, `BOOKING`, `FEEDBACK`, `SAFETY`, `CONFIG`, `PAYMENT`) with Actor, Role badge, Action, Summary, and Timestamp.

---

## 5. Final Prototype Polish & Zero-Placeholder Cleanup

1. **Update `src/config/navigation.ts`:** Remove `phaseTag: 'P5'` from `/parent/messages`, `/tutor/messages`, `/student/materials`, and `/admin/safety`. **No nav item should display a phase tag anymore!**
2. **Update `src/App.tsx`:** Replace all 4 remaining `<PhasePlaceholderPage />` routes with `ParentMessagesPage`, `TutorMessagesPage`, `StudentMaterialsPage`, and `AdminSafetyPage`. Remove unused placeholder imports.
3. **Update `src/pages/student/StudentDashboardPage.tsx`:** Replace the static preview text in Card 3 (`Shared Learning Materials`) with live materials loaded from `materialsService.getMaterialsForStudent(user.id)` showing count & latest worksheet!
4. **Mobile `360px` & Low-Bandwidth Polish Pass:**
   - Verify NotificationBell popover stays strictly inside viewport on `360px`.
   - Verify `SupervisedMessagingPanel` collapses gracefully into a 1-column thread-list → chat view on `< 768px`.
   - Confirm zero dead links, zero placeholder screens, and zero console errors across all 4 roles.

---

## 6. Exact Files to Create & Modify

### Create
- `src/services/interfaces/notificationService.ts`
- `src/services/mock/mockNotificationService.ts`
- `src/services/interfaces/messagingService.ts`
- `src/services/mock/mockMessagingService.ts`
- `src/services/interfaces/materialsService.ts`
- `src/services/mock/mockMaterialsService.ts`
- `src/services/interfaces/adapters.ts`
- `src/services/mock/mockAdapters.ts`
- `src/components/layout/NotificationBell.tsx`
- `src/components/shared/SupervisedMessagingPanel.tsx`
- `src/pages/parent/ParentMessagesPage.tsx`
- `src/pages/tutor/TutorMessagesPage.tsx`
- `src/pages/student/StudentMaterialsPage.tsx`
- `src/pages/admin/AdminSafetyPage.tsx`

### Modify / Clean Up
- `src/types/domain.ts` (add `ChatMessage`, `LearningMaterial`, `ManualPaymentRecord`, `NotificationPreferences`, `AuditLogEntry`, `dataRetentionDays`)
- `src/data/seedMockData.ts` (seed Phase 5 data + bump `MOCK_SCHEMA_VERSION = 5`)
- `src/services/mock/mockStore.ts` (validate new Phase 5 arrays)
- `src/services/index.ts` (export `notificationService`, `messagingService`, `materialsService`, `paymentProvider`, `videoRoomProvider`, `auditService`)
- Delete `src/services/interfaces/futureServices.ts` (if nothing imports it anymore — verify with `tsc --noEmit`)
- `src/components/layout/AppShell.tsx` (mount live `<NotificationBell />`)
- `src/config/navigation.ts` (remove all remaining `phaseTag: 'P5'` badges)
- `src/App.tsx` (mount all 4 Phase 5 pages, removing all `<PhasePlaceholderPage />` usages)
- `src/pages/student/StudentDashboardPage.tsx` (wire live shared learning materials preview)

---

## 7. Step-by-Step Execution Order

1. **Step 1 — Types, Seed Data & Store Validation:** Update `src/types/domain.ts`, `src/data/seedMockData.ts` (`MOCK_SCHEMA_VERSION = 5`), and `src/services/mock/mockStore.ts`.
2. **Step 2 — Phase 5 Services & Adapters:** Implement `notificationService`, `messagingService`, `materialsService`, `paymentProvider`, `videoRoomProvider`, and `auditService`; export from `src/services/index.ts` and remove superseded `futureServices.ts`.
3. **Step 3 — Live Notification Bell & Supervised Messaging Panel:** Build `NotificationBell.tsx` (wire into `AppShell.tsx`) and `SupervisedMessagingPanel.tsx`.
4. **Step 4 — Parent Messages, Notifications & Billing Page:** Build `src/pages/parent/ParentMessagesPage.tsx`.
5. **Step 5 — Tutor Messages, Materials & Online Lobby Page:** Build `src/pages/tutor/TutorMessagesPage.tsx`.
6. **Step 6 — Student Materials & Supervised Messages Page:** Build `src/pages/student/StudentMaterialsPage.tsx` and update `StudentDashboardPage.tsx`.
7. **Step 7 — Admin Safeguarding, PO Gates & Audit Log Page:** Build `src/pages/admin/AdminSafetyPage.tsx`.
8. **Step 8 — Routing & Navigation Finalization:** Wire all 4 routes in `src/App.tsx` and remove all `P5` tags in `src/config/navigation.ts`.
9. **Step 9 — Full End-to-End Prototype QA:** Run `npx tsc --noEmit`, `npm run build`, and every checklist item in Section 8.

---

## 8. Phase 5 Verification & Exit Criteria (Complete UI Prototype Sign-Off)

### Automated Checks
- [ ] `npx tsc --noEmit` exits with **0 errors**.
- [ ] `npm run build` exits with **0 errors**.
- [ ] Zero console errors across all routes of all 4 roles.

### Critical End-to-End Acceptance Tests
- [ ] **Live Header Notification Bell (`SRS Sec 3.9`):** Log in as *Selamawit*, *Abebe*, or *Tigist* → confirm unread badge count reflects real notifications → click a notification → verify it marks read, decrements the badge, and routes to the relevant screen.
- [ ] **Parent-CC Supervised Messaging (`SRS Sec 4.2`, `Guideline Sec 6`):**
  - Switch to *Kidus* (`STUDENT`) → open `/student/materials` (Messages tab) → confirm prominent **`Parent Visible (CC)`** banner is displayed → send a message to *Abebe*.
  - Switch to *Selamawit* (`PARENT`) → open `/parent/messages` → confirm *Kidus*'s message is immediately visible in the thread and *Selamawit* can reply directly!
- [ ] **Tutor → Student Learning Materials Sync (`SRS Sec 2.1`):**
  - Switch to *Abebe* (`TUTOR`) → open `/tutor/messages` (Materials tab) → share a new assignment for *Kidus*.
  - Switch to *Kidus* (`STUDENT`) → open `/student/materials` → verify the new assignment appears immediately and clicking **"Mark as Completed"** toggles completion status cleanly (visible back on *Abebe*'s view too!).
- [ ] **Manual Payment Confirmation (`PO-04`) & Online Lobby (`PO-05`):**
  - As *Selamawit* on `/parent/messages` (Billing tab), log an offline payment reference for `bkg_kidus_abebe` → verify it saves to billing history and logs an audit entry.
  - As *Abebe* and *Kidus*, inspect the Online Lesson Lobby tab and verify external meeting URL links render cleanly.
- [ ] **Admin Policy Gates & Audit Trail (`PO-01`–`PO-06`):**
  - Switch to *Admin (Tigist)* → open `/admin/safety` → update `dataRetentionDays` or toggle `allowTrialLessons` → verify the setting persists and appends an entry in the **Audit Log** tab.
- [ ] **Zero Placeholders & Mobile `360px` Pass:** Confirm EVERY navigation item across Parent, Tutor, Student, and Admin renders a full live page with zero `<PhasePlaceholderPage />` screens remaining and zero horizontal overflow on `360px` viewports.
