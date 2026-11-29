# Phase 6 Implementation Plan — Firebase Backend Integration (Auth, Firestore, Storage, Security Rules & Cloud Functions)

> **Execution Handoff Document**
> **Prerequisite:** Phases 1–5 (Complete Interactive UI Prototype) are finished, verified (`tsc --noEmit && vite build` green), and pushed to `origin/master`.
> **Target Firebase Project:** `tutoring-platform-a226d` (Auth, Cloud Firestore, Firebase Storage, Hosting, and optional Cloud Functions v2)
> **Architectural Guarantee:** Because all 16 domain services are already isolated behind typed interfaces in `src/services/index.ts`, switching from prototype mode to live Firebase happens cleanly by implementing `src/services/firebase/*` and setting `VITE_DATA_PROVIDER=firebase`—with **zero rewrites to UI pages**.

---

## 1. Two-Stage Firebase Rollout Strategy

To keep costs predictable and allow immediate testing even before enabling Firebase's Blaze plan:

- **Stage 6A — Core Cloud Backend (Works on Local Emulator Suite & Spark/Blaze Plans):**
  - Firebase CLI configuration (`firebase.json`, `firestore.rules`, `firestore.indexes.json`, `storage.rules`)
  - Expand `src/lib/firebase.ts` (`getAuth`, `getFirestore`, `getStorage`, Emulator connection toggle)
  - Implement all **16 Firebase adapters** in `src/services/firebase/*` and register them in `src/services/index.ts`
  - Seed Cambridge International + Ethiopian National curricula, Addis Ababa locations, `system_configs/default`, and initial Admin account
  - Deploy SPA to Firebase Hosting (`firebase deploy --only hosting,firestore,storage`)
- **Stage 6B — Server-Side Hardening via Cloud Functions v2 (Requires Blaze Plan):**
  - Tamper-proof Firebase Auth Custom Claims (`role`, `parentId`, `tutorId`, `studentId`)
  - Server-side Firestore triggers (`onDocumentWritten` on `lessons`, `progress_reports`, `feedback`) running `src/lib/rankingEngine.ts` so `tutor_scores` are strictly read-only from clients
  - Transactional callable functions for `completeLesson`, `submitOrUpdateFeedback`, and `verifyTutor`
  - Scheduled lesson reminders & external Email / Ethiopian SMS gateway adapter hooks

---

## 2. Firebase SDK & Local Emulator Setup (`src/lib/firebase.ts`)

### 2.1 Environment Variables (`.env.example` & `.env.local`)
Add two optional flags to `.env.example` and `.env.local`:
```env
# Set to 'firebase' once Stage 6A adapters are ready; keep 'mock' for offline UI demos
VITE_DATA_PROVIDER=firebase
VITE_USE_FIREBASE_EMULATORS=true
VITE_ENABLE_DEMO_SWITCHER=false
```

### 2.2 Expand `src/lib/firebase.ts`
Export singleton SDK instances cleanly guarded by `firebaseApp`:
- `firebaseAuth = firebaseApp ? getAuth(firebaseApp) : null`
- `firebaseDb = firebaseApp ? getFirestore(firebaseApp) : null`
- `firebaseStorage = firebaseApp ? getStorage(firebaseApp) : null`
- When `import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true'` and in dev mode, automatically connect:
  - `connectAuthEmulator(firebaseAuth, 'http://127.0.0.1:9099')`
  - `connectFirestoreEmulator(firebaseDb, '127.0.0.1', 8080)`
  - `connectStorageEmulator(firebaseStorage, '127.0.0.1', 9199)`

---

## 3. Firestore Collection Architecture & Indexes

Every interface in `src/types/domain.ts` maps 1-to-1 to Firestore documents (no relational joins needed on the hot path):

| Collection / Document Path | Domain Entity | Key Indexing & Privacy Notes |
| :--- | :--- | :--- |
| `users/{uid}` | `User` | Keyed by Firebase Auth `uid`. Holds `role`, `status`, `fullName`, `email`, `phone`. |
| `parents/{parentId}` | `ParentProfile` | `userId == uid`. |
| `students/{studentId}` | `StudentProfile` | `parentId`, nullable `userId`. Readable only by owning parent, linked student, Admin, or tutor with active/requested booking. |
| `tutors/{tutorId}` | `Omit<TutorProfile, 'privateContact'>` | **Public-safe fields only** (`verificationStatus`, `curriculumIds[]`, `subjectIds[]`, `serviceAreas[]`, `deliveryMode`, `hourlyRateEtb`). |
| `tutors/{tutorId}/private/contact` | `TutorProfile['privateContact']` | **Isolated PII sub-doc!** Readable ONLY by owning tutor, Admin, or a parent with an `ACCEPTED`/`ACTIVE`/`COMPLETED` booking (`Guideline Sec 6`). |
| `qualifications/{qualId}` | `Qualification` | Private `storagePath` for KYC certificate; parents read only verified summary fields (`degreeTitle`, `institution`, `graduationYear`, `verifiedAt`). |
| `curricula/{id}`, `grades/{id}`, `subjects/{id}` | Taxonomy | Publicly readable (`isActive` filterable); write restricted strictly to `ADMIN`. |
| `metadata/locations` | `{ items: string[] }` | Addis Ababa sub-cities & expansion areas; `ADMIN` write only. |
| `tutor_subject_mappings/{id}` | `TutorSubjectMapping` | Indexed by `tutorId` and `(curriculumId, subjectId)`. |
| `tutor_availability/{id}` | `TutorAvailabilitySlot` | Indexed by `tutorId` and `dayOfWeek`. |
| `bookings/{bookingId}` | `Booking` | Indexed by `parentId`, `tutorId`, `studentId`, and `status`. |
| `lessons/{lessonId}` | `Lesson` | Indexed by `(bookingId, scheduledStart)` and `(tutorId, status, scheduledStart)` for overlap detection! |
| `attendance/{attendanceId}` | `AttendanceRecord` | 1:1 with `lessonId` (use `lessonId` as document ID for uniqueness). |
| `progress_reports/{reportId}` | `ProgressReport` | Indexed by `(studentId, createdAt DESC)` and `(bookingId, createdAt ASC)`. |
| `feedback/{bookingId}_{parentId}` | `ParentFeedback` | **Deterministic composite doc ID enforces 1 review per booking (`FR-036`)!** |
| `tutor_scores/{tutorId}` | `TutorScore` | Publicly readable for verified tutors; written by Cloud Function (Stage 6B) or Admin/service transaction. |
| `notifications/{notifId}` | `AppNotification` | Indexed by `(userId, createdAt DESC)` and `(userId, isRead)`. |
| `notification_preferences/{uid}` | `NotificationPreferences` | Owned strictly by `uid`. |
| `messages/{messageId}` | `ChatMessage` | Indexed by `(bookingId, createdAt ASC)`; stores participant UIDs (`parentUserId`, `tutorUserId`, `studentUserId`) for fast Security Rules checks! |
| `learning_materials/{materialId}` | `LearningMaterial` | Indexed by `(bookingId, createdAt DESC)` and `(studentId, createdAt DESC)`. |
| `manual_payments/{paymentId}` | `ManualPaymentRecord` | Indexed by `(parentId, confirmedAt DESC)`. |
| `safety_reports/{reportId}` | `SafetyReport` | Write by authenticated booking participants; read/update by `ADMIN` (or reporter viewing own open count). |
| `audit_logs/{logId}` | `AuditLogEntry` | Append-only governance trail; read strictly by `ADMIN`. |
| `system_configs/default` | `SystemConfig` | Readable by authenticated users; write strictly by `ADMIN` (`PO-01`–`PO-06`). |

### Required Composite Indexes (`firestore.indexes.json`)
Create `firestore.indexes.json` defining composite indexes for:
1. `tutors`: `verificationStatus ASC`, `hourlyRateEtb ASC`
2. `bookings`: `parentId ASC`, `createdAt DESC` and `tutorId ASC`, `createdAt DESC`
3. `lessons`: `bookingId ASC`, `scheduledStart ASC`
4. `progress_reports`: `studentId ASC`, `createdAt DESC`
5. `notifications`: `userId ASC`, `createdAt DESC`
6. `messages`: `bookingId ASC`, `createdAt ASC`
7. `audit_logs`: `createdAt DESC`

---

## 4. Security Rules Specification (`firestore.rules` & `storage.rules`)

### 4.1 `firestore.rules` Core Guards (Enforcing Guideline v2 Sec 3 & Sec 6)
- Helper functions:
  - `isSignedIn()` → `request.auth != null`
  - `userRole()` → `request.auth.token.role` (Stage 6B Custom Claim) falling back to `get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role` (Stage 6A)
  - `isAdmin()` → `isSignedIn() && userRole() == 'ADMIN'`
- **Visibility Gate (`FR-014`):** `tutors/{tutorId}` allows `read` if `resource.data.verificationStatus == 'VERIFIED' || resource.data.userId == request.auth.uid || isAdmin()`.
- **PII Protection (`Guideline Sec 6`):** `tutors/{tutorId}/private/contact` allows `read` ONLY if owner, `isAdmin()`, or an authorized parent with an accepted booking flag doc (`booking_access/{parentUid}_{tutorId}`).
- **K–12 Child Protection (`FR-006`):** `students/{studentId}` allows write ONLY by owning parent (`parentUserId == request.auth.uid`) or `isAdmin()`; read allowed for owner, linked student (`userId == request.auth.uid`), assigned tutor, or `isAdmin()`.
- **Verified Feedback Gate (`FR-035` / `FR-036`):** `feedback/{docId}` enforces `docId == bookingId + '_' + parentId` and checks `get(/databases/$(database)/documents/bookings/$(bookingId)).data.completedLessonsCount >= get(/databases/$(database)/documents/system_configs/default).data.minLessonsForReview`.
- **Parent-CC Messaging (`Guideline Sec 6`):** `messages/{msgId}` enforces `request.resource.data.isParentSupervised == true` and requires `request.auth.uid` to be one of `[parentUserId, tutorUserId, studentUserId]`.
- **Catalog & Config Governance:** `curricula`, `grades`, `subjects`, `metadata/locations`, `system_configs/default`, and `audit_logs` allow write ONLY by `isAdmin()`.

### 4.2 `storage.rules` (KYC Certificates & Study Materials)
- **`kyc_docs/{tutorUserId}/{fileName}`:**
  - `write`: `request.auth.uid == tutorUserId && request.resource.size < 5 * 1024 * 1024 && request.resource.contentType.matches('application/pdf|image/.*')`
  - `read`: `request.auth.uid == tutorUserId || isAdmin()` (strictly blocks parents & students from accessing raw tutor IDs/degrees!)
- **`materials/{bookingId}/{fileName}`:**
  - `write`: authenticated booking tutor (`< 15 MB`)
  - `read`: authenticated booking participants (`parent`, `tutor`, `student`) or `isAdmin()`

---

## 5. Stage 6A — Exact Firebase Adapters to Create (`src/services/firebase/`)

Implement one clean adapter per interface matching the exact signatures in `src/services/interfaces/*`:

1. `src/services/firebase/firebaseAuthService.ts` (`IAuthService`)
   - Uses `createUserWithEmailAndPassword`, `signInWithEmailAndPassword`, `signOut`, `sendPasswordResetEmail`, and `onAuthStateChanged`.
   - Creates `users/{uid}` + `parents/{uid}` or `tutors/{uid}` (with `verificationStatus: 'PENDING'`) in a Firestore batch on registration.
2. `src/services/firebase/firebaseCurriculumService.ts` (`ICurriculumService`)
3. `src/services/firebase/firebaseConfigService.ts` (`ISystemConfigService`)
4. `src/services/firebase/firebaseStudentService.ts` (`IStudentService`)
   - Note on `PO-01` independent student login creation: in Stage 6A, store `studentInviteEmail` and let a secondary Auth app instance or Stage 6B Callable Function create the student Auth user without signing out the parent!
5. `src/services/firebase/firebaseTutorService.ts` (`ITutorService`)
   - Uploads KYC certificate files to Firebase Storage (`kyc_docs/{uid}/...`) via `uploadBytes` + `getDownloadURL` (Admin-only preview).
   - Splits `privateContact` writes into `tutors/{tutorId}/private/contact`.
   - Implements verified-only search (`where('verificationStatus', '==', 'VERIFIED')`) + client-side secondary filtering & recommendation scoring matching `mockTutorService.ts`.
6. `src/services/firebase/firebaseBookingService.ts` (`IBookingService`)
   - Uses `runTransaction` for state transitions (`acceptBooking`, `scheduleLessons` overlap checks, `completeLesson` incrementing `completedLessonsCount`) and writes `booking_access/{parentUid}_{tutorId}` on acceptance so Firestore Security Rules immediately unlock tutor PII!
7. `src/services/firebase/firebaseSafetyService.ts` (`ISafetyService`)
8. `src/services/firebase/firebaseProgressService.ts` (`IProgressService`)
9. `src/services/firebase/firebaseFeedbackService.ts` (`IFeedbackService`)
   - Writes to deterministic path `feedback/${bookingId}_${parentId}`.
10. `src/services/firebase/firebaseRankingService.ts` (`IRankingService`)
    - Reuses pure `src/lib/rankingEngine.ts`!
11. `src/services/firebase/firebaseNotificationService.ts` (`INotificationService`)
    - Optional real-time `onSnapshot` listener for live header bell updates!
12. `src/services/firebase/firebaseMessagingService.ts` (`IMessagingService`)
    - Optional real-time `onSnapshot` subscription on active booking thread!
13. `src/services/firebase/firebaseMaterialsService.ts` (`IMaterialsService`)
14. `src/services/firebase/firebaseAdapters.ts` (`IPaymentProvider`, `IVideoRoomProvider`, `IAuditService`)

### Update `src/services/index.ts`
Swap every ternary line cleanly:
```ts
export const authService: IAuthService =
  DATA_PROVIDER === 'firebase' ? firebaseAuthService : mockAuthService;
// ... repeat for all 16 services
```
And in `src/components/layout/PrototypeRoleSwitcher.tsx`: hide automatically whenever `DATA_PROVIDER === 'firebase'`.

---

## 6. Stage 6B — Cloud Functions v2 Blueprint (`functions/`)

Once upgraded to Firebase Blaze (or using the local Functions Emulator):
1. **`setCustomUserClaims` (`onDocumentCreated('users/{uid}')`):** Syncs `{ role }` onto Firebase Auth Custom Claims so Security Rules verify roles with zero extra Firestore reads.
2. **`createSupervisedStudentAccount` (`onCall`):** Allows an authenticated Parent to securely create a Firebase Auth login for their Grade 9–12 / IGCSE child without affecting the parent's active session (`PO-01`).
3. **`recomputeTutorRankingsOnWrite` (`onDocumentWritten` on `lessons/{id}`, `progress_reports/{id}`, `feedback/{id}`):** Runs the exact Bayesian formula from `rankingEngine.ts` server-side using Admin SDK and writes read-only `tutor_scores/{tutorId}`.
4. **`sendExternalNotifications` (`onDocumentCreated('notifications/{id}')`):** Checks `notification_preferences/{userId}` and dispatches Email (Resend/SendGrid) and Ethiopian SMS (AfroMessage / Ethio Telecom SMS API) when enabled.
5. **`sendUpcomingLessonReminders` (`onSchedule('every 60 minutes')`):** Queries `lessons` starting within 24h / 1h and creates reminder notifications for Parent, Tutor, and Student.

---

## 7. Step-by-Step Execution Order

1. **Step 1 — Firebase Project Initialization:** Install `firebase-tools`, run `firebase login` & `firebase use tutoring-platform-a226d`, create `firebase.json`, `firestore.rules`, `firestore.indexes.json`, and `storage.rules`.
2. **Step 2 — Expand `src/lib/firebase.ts`:** Add Auth, Firestore, Storage, and Emulator connections.
3. **Step 3 — Seed Script (`scripts/seedFirestore.ts`):** Write an idempotent Node/TS seed script that populates Cambridge & Ethiopian National curricula, grades, subjects, Addis Ababa locations, `system_configs/default`, and initial Admin account into Emulator or live Firestore.
4. **Step 4 — Implement Stage 6A Core Adapters:** Build `firebaseAuthService`, `firebaseCurriculumService`, `firebaseConfigService`, `firebaseStudentService`, and `firebaseTutorService`.
5. **Step 5 — Implement Stage 6A Lifecycle & Analytics Adapters:** Build `firebaseBookingService`, `firebaseSafetyService`, `firebaseProgressService`, `firebaseFeedbackService`, and `firebaseRankingService`.
6. **Step 6 — Implement Stage 6A Comms & Governance Adapters:** Build `firebaseNotificationService`, `firebaseMessagingService`, `firebaseMaterialsService`, and `firebaseAdapters`.
7. **Step 7 — Wire Registry & Hide Demo Switcher in Live Mode:** Update `src/services/index.ts`, `AuthContext.tsx` (sync `onAuthStateChanged` when `DATA_PROVIDER === 'firebase'`), and `PrototypeRoleSwitcher.tsx`.
8. **Step 8 — Local Emulator End-to-End Verification:** Start `firebase emulators:start`, set `VITE_DATA_PROVIDER=firebase` + `VITE_USE_FIREBASE_EMULATORS=true`, run full end-to-end tests across all 4 roles and verify Security Rules block unauthorized reads/writes.
9. **Step 9 — Stage 6B Cloud Functions (When Ready for Production):** Scaffold `functions/` with TypeScript, deploy Custom Claims + server-side ranking triggers + lesson reminder scheduler.
10. **Step 10 — Deploy to Firebase Hosting:** Run `npm run build && firebase deploy --only hosting,firestore,storage`.

---

## 8. Phase 6 Verification & Production Readiness Checklist

- [ ] `npx tsc --noEmit` and `npm run build` exit with **0 errors** in both `VITE_DATA_PROVIDER=mock` AND `VITE_DATA_PROVIDER=firebase` modes.
- [ ] **Auth & RBAC:** Registering as Parent/Tutor creates real Firebase Auth users + Firestore profile docs; attempting to access `/admin/*` as a Parent is blocked by both Route Guards AND Firestore Security Rules.
- [ ] **Visibility & PII Security Rules Test:** Direct Firestore read of a `PENDING` tutor or an unbooked tutor's `private/contact` doc from a Parent account returns `PERMISSION_DENIED`.
- [ ] **KYC Storage Rules Test:** Parent account attempting to download a tutor's `kyc_docs/{uid}/*` file returns `PERMISSION_DENIED`; Admin account succeeds.
- [ ] **End-to-End Persistence Test:** Create a child → verify a tutor → request & accept booking → schedule & complete 2 lessons → submit progress report & verified review → send a parent-CC message → reload browser → confirm 100% of state persists in Cloud Firestore!
- [ ] **Hosting Deployment:** Live SPA loads cleanly on `https://tutoring-platform-a226d.web.app` with SPA rewrite (`** -> /index.html`) configured in `firebase.json`.
