/**
 * Placement Bridge — Security Rules Verification Specification
 * Covers the 12 adversarial payloads ("Dirty Dozen") against firestore.rules.
 */

export interface SecurityTestCase {
  id: string;
  title: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  rationale: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 'DD-01',
    title: 'Self-escalation to admin on user registration',
    collection: '/users/{uid}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Users cannot assign role="admin" or role="tpo" unless bootstrapped admin.',
  },
  {
    id: 'DD-02',
    title: 'Role escalation during profile update',
    collection: '/users/{uid}',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Owner updates lock role == resource.data.role.',
  },
  {
    id: 'DD-03',
    title: 'Unverified email spoofing bootstrapped admin',
    collection: '/admins/{uid}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isVerified() mandates request.auth.token.email_verified == true.',
  },
  {
    id: 'DD-04',
    title: 'Shadow field injection on student profile',
    collection: '/studentProfiles/{uid}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'hasOnly() rejects undeclared keys.',
  },
  {
    id: 'DD-05',
    title: 'Oversized or malformed document ID poisoning',
    collection: '/drives/{driveId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId() enforces <= 128 chars and ^[a-zA-Z0-9_-]+$.',
  },
  {
    id: 'DD-06',
    title: 'Orphaned application referencing missing drive',
    collection: '/applications/{applicationId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'exists(/databases/.../drives/$(driveId)) is mandatory on create.',
  },
  {
    id: 'DD-07',
    title: 'Application ownership spoofing',
    collection: '/applications/{applicationId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'studentUid must equal request.auth.uid.',
  },
  {
    id: 'DD-08',
    title: 'Student self-shortlisting or self-offering',
    collection: '/applications/{applicationId}',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Students may only transition stage from applied to withdrawn.',
  },
  {
    id: 'DD-09',
    title: 'Mutating terminal application outcome',
    collection: '/applications/{applicationId}',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Terminal stages (offered, rejected, withdrawn) are locked for non-admins.',
  },
  {
    id: 'DD-10',
    title: 'Cross-student PII read on studentProfiles',
    collection: '/studentProfiles/{otherUid}',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'Read access restricted strictly to isOwner, isTpo, or isAdmin.',
  },
  {
    id: 'DD-11',
    title: 'Unbounded array DoS in skills field',
    collection: '/studentProfiles/{uid}',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'skills.size() <= 20 enforced in isValidStudentProfile.',
  },
  {
    id: 'DD-12',
    title: 'Backdated client timestamp forgery',
    collection: '/resumeAnalyses/{analysisId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'createdAt == request.time enforced on create.',
  },
];
