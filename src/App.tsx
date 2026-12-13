import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { LoginScreen } from './components/LoginScreen';
import { PortalShell, type NavItem } from './components/PortalShell';
import { StudentPortal } from './components/StudentPortal';
import { TpoPortal } from './components/TpoPortal';
import { AdminPortal } from './components/AdminPortal';
import {
  DEFAULT_STUDENT_PROFILE,
  SEED_APPLICATIONS,
  SEED_DRIVES,
  SEED_INTERVIEW_SESSIONS,
  SEED_RESUME_ANALYSES,
  SEED_USERS,
} from './data/seedData';
import type {
  ApplicationStage,
  DriveApplication,
  DriveStatus,
  EngineeringBranch,
  InterviewSession,
  PlacementDrive,
  PortalRole,
  ResumeAnalysis,
  StudentProfile,
  UserAccount,
} from './types';
import { evaluateEligibility } from './utils/eligibility';

const STUDENT_NAV: NavItem[] = [
  { id: 'overview', label: 'Readiness & Profile', icon: 'dashboard' },
  { id: 'drives', label: 'Company Drives', icon: 'business_center' },
  { id: 'resume', label: 'AI Resume Scorer', icon: 'description' },
  { id: 'interview', label: 'AI Mock Interview', icon: 'psychology' },
];

const TPO_NAV: NavItem[] = [
  { id: 'overview', label: 'Placement Overview', icon: 'analytics' },
  { id: 'manage-drives', label: 'Manage Drives', icon: 'work' },
  { id: 'applicants', label: 'Applicant Screening', icon: 'groups' },
];

const ADMIN_NAV: NavItem[] = [
  { id: 'access', label: 'Access Control', icon: 'admin_panel_settings' },
  { id: 'drives-audit', label: 'Institutional Drives', icon: 'fact_check' },
];

function sanitizeDocId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120) || 'doc-id';
}

export default function App() {
  // Theme state
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pb_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('pb_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage failure
    }
  }, [darkMode]);

  // Auth & session state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [selectedLoginRole, setSelectedLoginRole] = useState<PortalRole>('student');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Active portal session (either cloud-synced via Firebase or local workspace)
  const [sessionActive, setSessionActive] = useState(false);
  const [accountRole, setAccountRole] = useState<PortalRole>('student');
  const [portalViewRole, setPortalViewRole] = useState<PortalRole>('student');
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [workspaceName, setWorkspaceName] = useState<string>('Arjun Mehta');
  const [workspaceEmail, setWorkspaceEmail] = useState<string>('arjun.mehta@college.edu');

  // Domain data state
  const [studentProfile, setStudentProfile] = useState<StudentProfile>(DEFAULT_STUDENT_PROFILE);
  const [studentProfiles, setStudentProfiles] = useState<StudentProfile[]>([
    DEFAULT_STUDENT_PROFILE,
  ]);
  const [drives, setDrives] = useState<PlacementDrive[]>(SEED_DRIVES);
  const [applications, setApplications] = useState<DriveApplication[]>(SEED_APPLICATIONS);
  const [resumeAnalyses, setResumeAnalyses] = useState<ResumeAnalysis[]>(SEED_RESUME_ANALYSES);
  const [interviewSessions, setInterviewSessions] = useState<InterviewSession[]>(
    SEED_INTERVIEW_SESSIONS,
  );
  const [users, setUsers] = useState<UserAccount[]>(SEED_USERS);
  const [dataLoading, setDataLoading] = useState(false);

  const isCloudSynced = Boolean(firebaseUser);

  const defaultTabForRole = (role: PortalRole) =>
    role === 'admin' ? 'access' : 'overview';

  const switchRoleView = useCallback((role: PortalRole) => {
    setPortalViewRole(role);
    setActiveTab(defaultTabForRole(role));
  }, []);

  // ---------------------------------------------------------------------------
  // Load Firestore data once authenticated
  // ---------------------------------------------------------------------------
  const loadCloudData = useCallback(async (user: User, resolvedRole: PortalRole) => {
    setDataLoading(true);
    try {
      // 1. Drives (open, closed, archived)
      const drivesPath = 'drives';
      try {
        const drivesSnap = await getDocs(
          query(
            collection(db, drivesPath),
            where('status', 'in', ['open', 'closed', 'archived']),
            limit(50),
          ),
        );
        setDrives(drivesSnap.docs.map((d) => d.data() as PlacementDrive));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, drivesPath);
      }

      // 2. Student Profile for current user
      const profilePath = `studentProfiles/${user.uid}`;
      try {
        const profSnap = await getDoc(doc(db, 'studentProfiles', user.uid));
        if (profSnap.exists()) {
          setStudentProfile(profSnap.data() as StudentProfile);
        } else {
          const initialProfile: StudentProfile = {
            ...DEFAULT_STUDENT_PROFILE,
            uid: user.uid,
            fullName: user.displayName || 'Engineering Student',
            email: user.email || 'student@college.edu',
            rollNumber: `22CSE${user.uid.slice(0, 4).toUpperCase()}`,
          };
          await setDoc(doc(db, 'studentProfiles', user.uid), {
            ...initialProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setStudentProfile(initialProfile);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, profilePath);
      }

      // 3. Applications
      const appsPath = 'applications';
      try {
        const appsQuery =
          resolvedRole === 'tpo' || resolvedRole === 'admin'
            ? query(collection(db, appsPath), limit(100))
            : query(
                collection(db, appsPath),
                where('studentUid', '==', user.uid),
                limit(50),
              );
        const appsSnap = await getDocs(appsQuery);
        setApplications(appsSnap.docs.map((d) => d.data() as DriveApplication));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, appsPath);
      }

      // 4. Resume Analyses & Interview Sessions
      const resumePath = 'resumeAnalyses';
      try {
        const resSnap = await getDocs(
          query(collection(db, resumePath), where('studentUid', '==', user.uid), limit(20)),
        );
        setResumeAnalyses(resSnap.docs.map((d) => d.data() as ResumeAnalysis));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, resumePath);
      }

      const interviewPath = 'interviewSessions';
      try {
        const intSnap = await getDocs(
          query(collection(db, interviewPath), where('studentUid', '==', user.uid), limit(20)),
        );
        setInterviewSessions(intSnap.docs.map((d) => d.data() as InterviewSession));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, interviewPath);
      }

      // 5. TPO / Admin directories
      if (resolvedRole === 'tpo' || resolvedRole === 'admin') {
        try {
          const usersSnap = await getDocs(query(collection(db, 'users'), limit(100)));
          setUsers(usersSnap.docs.map((d) => d.data() as UserAccount));
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'users');
        }

        try {
          const profilesSnap = await getDocs(
            query(collection(db, 'studentProfiles'), limit(100)),
          );
          setStudentProfiles(profilesSnap.docs.map((d) => d.data() as StudentProfile));
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'studentProfiles');
        }
      }
    } finally {
      setDataLoading(false);
    }
  }, []);

  // ---------------------------------------------------------------------------
  // Firebase Auth Subscription
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setFirebaseUser(null);
        setAuthReady(true);
        return;
      }

      setFirebaseUser(user);
      setWorkspaceName(user.displayName || 'Portal User');
      setWorkspaceEmail(user.email || '');

      const isBootstrapAdmin =
        Boolean(user.emailVerified) &&
        user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      let resolvedRole: PortalRole = isBootstrapAdmin ? 'admin' : 'student';

      const userDocPath = `users/${user.uid}`;
      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const data = snap.data() as UserAccount;
          resolvedRole = data.role;
        } else {
          const newAccount: UserAccount = {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || 'Institutional User',
            role: resolvedRole,
            department: resolvedRole === 'admin' ? 'Academic Systems' : 'CSE',
          };
          await setDoc(userRef, {
            ...newAccount,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (isBootstrapAdmin) {
          const adminRef = doc(db, 'admins', user.uid);
          const adminSnap = await getDoc(adminRef);
          if (!adminSnap.exists()) {
            await setDoc(adminRef, {
              uid: user.uid,
              email: user.email || BOOTSTRAPPED_ADMIN_EMAIL,
              grantedBy: user.uid,
              grantedAt: serverTimestamp(),
            });
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, userDocPath);
      }

      setAccountRole(resolvedRole);
      setPortalViewRole(resolvedRole);
      setActiveTab(defaultTabForRole(resolvedRole));
      setSessionActive(true);
      await loadCloudData(user, resolvedRole);
      setAuthReady(true);
    });

    return unsubscribe;
  }, [loadCloudData]);

  // ---------------------------------------------------------------------------
  // Auth Handlers
  // ---------------------------------------------------------------------------
  const handleGoogleSignIn = async (roleHint: PortalRole) => {
    setAuthLoading(true);
    setAuthError(null);
    setSelectedLoginRole(roleHint);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePortalSignIn = (payload: {
    role: PortalRole;
    email: string;
    keepSignedIn: boolean;
    fullName?: string;
    rollNumber?: string;
    branch?: EngineeringBranch;
    cgpa?: number;
  }) => {
    setAuthError(null);
    setAccountRole(payload.role);
    setPortalViewRole(payload.role);
    setActiveTab(defaultTabForRole(payload.role));

    if (payload.fullName) {
      setWorkspaceName(payload.fullName);
      setWorkspaceEmail(payload.email);
      setStudentProfile((prev) => ({
        ...prev,
        fullName: payload.fullName!,
        email: payload.email,
        rollNumber: payload.rollNumber || prev.rollNumber,
        branch: payload.branch || prev.branch,
        cgpa: payload.cgpa ?? prev.cgpa,
      }));
    } else {
      const matched = SEED_USERS.find((u) => u.role === payload.role);
      setWorkspaceName(matched?.displayName || 'Portal User');
      setWorkspaceEmail(payload.email);
    }
    setSessionActive(true);
  };

  const handleSignOut = async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    setSessionActive(false);
    setFirebaseUser(null);
    setDrives(SEED_DRIVES);
    setApplications(SEED_APPLICATIONS);
    setResumeAnalyses(SEED_RESUME_ANALYSES);
    setInterviewSessions(SEED_INTERVIEW_SESSIONS);
    setUsers(SEED_USERS);
  };

  // ---------------------------------------------------------------------------
  // Domain Mutations (Cloud Firestore + Local Sandbox)
  // ---------------------------------------------------------------------------
  const handleSaveProfile = async (updated: StudentProfile) => {
    setStudentProfile(updated);
    setStudentProfiles((prev) => {
      const idx = prev.findIndex((p) => p.uid === updated.uid);
      if (idx === -1) return [updated, ...prev];
      const next = [...prev];
      next[idx] = updated;
      return next;
    });

    if (!firebaseUser) return;
    const path = `studentProfiles/${firebaseUser.uid}`;
    try {
      await updateDoc(doc(db, 'studentProfiles', firebaseUser.uid), {
        fullName: updated.fullName,
        rollNumber: updated.rollNumber,
        branch: updated.branch,
        graduationYear: updated.graduationYear,
        cgpa: updated.cgpa,
        activeBacklogs: updated.activeBacklogs,
        skills: updated.skills.slice(0, 20),
        targetRoles: updated.targetRoles.slice(0, 10),
        resumeSummary: updated.resumeSummary.slice(0, 6000),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleApplyToDrive = async (drive: PlacementDrive) => {
    const elig = evaluateEligibility(studentProfile, drive);
    if (!elig.eligible) return;

    const applicationId = sanitizeDocId(`app-${studentProfile.uid}-${drive.driveId}`);
    const newApp: DriveApplication = {
      applicationId,
      driveId: drive.driveId,
      companyName: drive.companyName,
      roleTitle: drive.roleTitle,
      studentUid: studentProfile.uid,
      studentName: studentProfile.fullName,
      studentEmail: studentProfile.email,
      rollNumber: studentProfile.rollNumber,
      branch: studentProfile.branch,
      cgpa: studentProfile.cgpa,
      activeBacklogs: studentProfile.activeBacklogs,
      eligibilityPassed: elig.eligible,
      eligibilitySummary: elig.summary.slice(0, 300),
      stage: 'applied',
    };

    setApplications((prev) => [
      newApp,
      ...prev.filter((a) => a.applicationId !== applicationId),
    ]);

    if (!firebaseUser) return;
    const path = `applications/${applicationId}`;
    try {
      await setDoc(doc(db, 'applications', applicationId), {
        ...newApp,
        appliedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleWithdrawApplication = async (applicationId: string) => {
    setApplications((prev) =>
      prev.map((a) => (a.applicationId === applicationId ? { ...a, stage: 'withdrawn' } : a)),
    );
    if (!firebaseUser) return;
    const path = `applications/${applicationId}`;
    try {
      await updateDoc(doc(db, 'applications', applicationId), {
        stage: 'withdrawn',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSaveResumeAnalysis = async (
    payload: Omit<ResumeAnalysis, 'analysisId' | 'createdAt'>,
  ) => {
    const analysisId = sanitizeDocId(`ra-${Date.now().toString(36)}`);
    const record: ResumeAnalysis = { ...payload, analysisId };
    setResumeAnalyses((prev) => [record, ...prev]);

    if (!firebaseUser) return;
    const path = `resumeAnalyses/${analysisId}`;
    try {
      await setDoc(doc(db, 'resumeAnalyses', analysisId), {
        ...record,
        studentUid: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleSaveInterviewSession = async (
    payload: Omit<InterviewSession, 'sessionId' | 'createdAt'>,
  ) => {
    const sessionId = sanitizeDocId(`int-${Date.now().toString(36)}`);
    const record: InterviewSession = { ...payload, sessionId };
    setInterviewSessions((prev) => [record, ...prev]);

    if (!firebaseUser) return;
    const path = `interviewSessions/${sessionId}`;
    try {
      await setDoc(doc(db, 'interviewSessions', sessionId), {
        ...record,
        studentUid: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleCreateDrive = async (drive: Omit<PlacementDrive, 'createdAt' | 'updatedAt'>) => {
    const cleanId = sanitizeDocId(drive.driveId);
    const cleanDrive: PlacementDrive = { ...drive, driveId: cleanId };
    setDrives((prev) => [cleanDrive, ...prev]);

    if (!firebaseUser) return;
    const path = `drives/${cleanId}`;
    try {
      await setDoc(doc(db, 'drives', cleanId), {
        ...cleanDrive,
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleUpdateDriveStatus = async (driveId: string, status: DriveStatus) => {
    setDrives((prev) => prev.map((d) => (d.driveId === driveId ? { ...d, status } : d)));
    if (!firebaseUser) return;
    const path = `drives/${driveId}`;
    try {
      await updateDoc(doc(db, 'drives', driveId), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleUpdateApplicationStage = async (
    applicationId: string,
    stage: ApplicationStage,
  ) => {
    setApplications((prev) =>
      prev.map((a) => (a.applicationId === applicationId ? { ...a, stage } : a)),
    );
    if (!firebaseUser) return;
    const path = `applications/${applicationId}`;
    try {
      await updateDoc(doc(db, 'applications', applicationId), {
        stage,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleUpdateUserRole = async (uid: string, email: string, newRole: PortalRole) => {
    setUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, role: newRole } : u)));
    if (!firebaseUser) return;

    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      role: newRole,
      updatedAt: serverTimestamp(),
    });
    if (newRole === 'admin') {
      batch.set(doc(db, 'admins', uid), {
        uid,
        email,
        grantedBy: firebaseUser.uid,
        grantedAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'tpos', uid));
    } else if (newRole === 'tpo') {
      batch.set(doc(db, 'tpos', uid), {
        uid,
        email,
        grantedBy: firebaseUser.uid,
        grantedAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'admins', uid));
    } else {
      batch.delete(doc(db, 'admins', uid));
      batch.delete(doc(db, 'tpos', uid));
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  };

  const handleDeleteDrive = async (driveId: string) => {
    setDrives((prev) => prev.filter((d) => d.driveId !== driveId));
    if (!firebaseUser) return;
    try {
      await deleteDoc(doc(db, 'drives', driveId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `drives/${driveId}`);
    }
  };

  const handleSeedSampleDrives = async () => {
    setDrives(SEED_DRIVES);
    if (!firebaseUser) return;
    const batch = writeBatch(db);
    for (const d of SEED_DRIVES) {
      batch.set(doc(db, 'drives', d.driveId), {
        ...d,
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'drives');
    }
  };

  const activeNavItems = useMemo(() => {
    if (portalViewRole === 'tpo') return TPO_NAV;
    if (portalViewRole === 'admin') return ADMIN_NAV;
    return STUDENT_NAV;
  }, [portalViewRole]);

  // ---------------------------------------------------------------------------
  // Render Gate
  // ---------------------------------------------------------------------------
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
        <div className="flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-[28px] text-light-primary dark:text-dark-primary">
            school
          </span>
          <p className="font-headline text-title-md">Initializing Placement Bridge...</p>
        </div>
      </div>
    );
  }

  if (!sessionActive) {
    return (
      <LoginScreen
        selectedRole={selectedLoginRole}
        onSelectRole={setSelectedLoginRole}
        onGoogleSignIn={handleGoogleSignIn}
        onPortalSignIn={handlePortalSignIn}
        authLoading={authLoading}
        authError={authError}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
      />
    );
  }

  return (
    <PortalShell
      role={portalViewRole}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      navItems={activeNavItems}
      userName={workspaceName}
      userEmail={workspaceEmail}
      isCloudSynced={isCloudSynced}
      onConnectGoogle={() => handleGoogleSignIn(portalViewRole)}
      onSwitchSandboxRole={
        !isCloudSynced || accountRole === 'admin' ? switchRoleView : undefined
      }
      onSignOut={() => void handleSignOut()}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((prev) => !prev)}
    >
      {dataLoading ? (
        <div className="p-8 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex items-center gap-3">
          <span className="material-symbols-outlined text-light-primary dark:text-dark-primary">
            sync
          </span>
          <span className="text-body-md">Loading institutional placement records...</span>
        </div>
      ) : (
        <>
          {portalViewRole === 'student' && (
            <StudentPortal
              activeTab={activeTab}
              profile={studentProfile}
              drives={drives}
              applications={applications}
              resumeAnalyses={resumeAnalyses}
              interviewSessions={interviewSessions}
              onSaveProfile={handleSaveProfile}
              onApplyToDrive={handleApplyToDrive}
              onWithdrawApplication={handleWithdrawApplication}
              onSaveResumeAnalysis={handleSaveResumeAnalysis}
              onSaveInterviewSession={handleSaveInterviewSession}
            />
          )}

          {portalViewRole === 'tpo' && (
            <TpoPortal
              activeTab={activeTab}
              drives={drives}
              applications={applications}
              studentProfiles={studentProfiles}
              currentUserUid={firebaseUser?.uid || 'sandbox-tpo-1'}
              onCreateDrive={handleCreateDrive}
              onUpdateDriveStatus={handleUpdateDriveStatus}
              onUpdateApplicationStage={handleUpdateApplicationStage}
              onSeedSampleDrives={isCloudSynced ? handleSeedSampleDrives : undefined}
            />
          )}

          {portalViewRole === 'admin' && (
            <AdminPortal
              activeTab={activeTab}
              users={users}
              drives={drives}
              currentUserEmail={workspaceEmail}
              onUpdateUserRole={handleUpdateUserRole}
              onDeleteDrive={handleDeleteDrive}
              onSeedSampleDrives={isCloudSynced ? handleSeedSampleDrives : undefined}
            />
          )}
        </>
      )}
    </PortalShell>
  );
}
