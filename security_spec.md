# Security Specification — Placement Bridge

## 1. Data Invariants
1. **Identity & Privilege Isolation**: No user may self-assign `'tpo'` or `'admin'` roles during `/users/{userId}` creation or profile update (except the bootstrapped admin email verified via `request.auth.token.email_verified == true`).
2. **Drive Existence & Ownership**: Every `/applications/{applicationId}` document must reference an existing `/drives/{driveId}` document (`exists(...)`) and match `studentUid == request.auth.uid` at creation.
3. **Terminal Stage Lock**: Once an application reaches `'withdrawn'`, `'offered'`, or `'rejected'`, students cannot mutate it; only admins can override terminal states.
4. **PII & Diagnostic Isolation**: `/users`, `/studentProfiles`, `/resumeAnalyses`, and `/interviewSessions` are never readable by unrelated students.
5. **Server Timestamp Integrity**: `createdAt`, `updatedAt`, `appliedAt`, and `grantedAt` must equal `request.time`.

## 2. Dirty Dozen Adversarial Payloads
1. **Self-Escalation on Signup**: Student creates `/users/u1` with `role: "admin"`. Expected: `PERMISSION_DENIED`.
2. **Role Mutation on Update**: Student updates `/users/u1` changing `role` from `"student"` to `"tpo"`. Expected: `PERMISSION_DENIED`.
3. **Email Spoofing**: Unverified token (`email_verified: false`) with bootstrapped admin email writes to `/admins/u1`. Expected: `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Student creates `/studentProfiles/u1` with extra key `isVerifiedByAdmin: true`. Expected: `PERMISSION_DENIED`.
5. **ID Poisoning**: Write to `/drives/<1500-char-invalid-id>`. Expected: `PERMISSION_DENIED`.
6. **Orphan Application**: Student creates `/applications/app1` referencing non-existent `driveId: "fake_drive"`. Expected: `PERMISSION_DENIED`.
7. **Application Impersonation**: Student A creates `/applications/app2` with `studentUid: "student_B"`. Expected: `PERMISSION_DENIED`.
8. **Stage Skipping by Student**: Student updates `/applications/app1` setting `stage: "offered"`. Expected: `PERMISSION_DENIED`.
9. **Terminal State Tampering**: Student updates an already `'offered'` application back to `'applied'`. Expected: `PERMISSION_DENIED`.
10. **PII Scraping**: Student A calls `get` on `/studentProfiles/student_B`. Expected: `PERMISSION_DENIED`.
11. **Unbounded Array Exhaustion**: Student submits `skills` list with 50 items (> 20 limit). Expected: `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Write with backdated client timestamp `createdAt != request.time`. Expected: `PERMISSION_DENIED`.
