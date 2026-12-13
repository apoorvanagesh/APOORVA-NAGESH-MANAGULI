import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  DriveApplication,
  EngineeringBranch,
  InterviewSession,
  PlacementDrive,
  ResumeAnalysis,
  StudentProfile,
} from '../types';
import { evaluateEligibility } from '../utils/eligibility';

interface StudentPortalProps {
  activeTab: string;
  profile: StudentProfile;
  drives: PlacementDrive[];
  applications: DriveApplication[];
  resumeAnalyses: ResumeAnalysis[];
  interviewSessions: InterviewSession[];
  onSaveProfile: (updated: StudentProfile) => Promise<void>;
  onApplyToDrive: (drive: PlacementDrive) => Promise<void>;
  onWithdrawApplication: (applicationId: string) => Promise<void>;
  onSaveResumeAnalysis: (analysis: Omit<ResumeAnalysis, 'analysisId' | 'createdAt'>) => Promise<void>;
  onSaveInterviewSession: (session: Omit<InterviewSession, 'sessionId' | 'createdAt'>) => Promise<void>;
}

interface InterviewTurnMessage {
  role: 'interviewer' | 'candidate';
  text: string;
  feedback?: string;
  technicalDepthRating?: number;
  clarityRating?: number;
  followUpHint?: string;
}

interface SkillGapPlan {
  gapSummary: string;
  priorityTopics: { topic: string; reason: string; practiceTask: string }[];
}

export function StudentPortal({
  activeTab,
  profile,
  drives,
  applications,
  resumeAnalyses,
  interviewSessions,
  onSaveProfile,
  onApplyToDrive,
  onWithdrawApplication,
  onSaveResumeAnalysis,
  onSaveInterviewSession,
}: StudentPortalProps) {
  // Profile edit state
  const [draft, setDraft] = useState<StudentProfile>(profile);
  const [skillsInput, setSkillsInput] = useState(profile.skills.join(', '));
  const [rolesInput, setRolesInput] = useState(profile.targetRoles.join(', '));
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraft(profile);
    setSkillsInput(profile.skills.join(', '));
    setRolesInput(profile.targetRoles.join(', '));
    setResumeText(profile.resumeSummary);
  }, [profile]);

  // Drives filter state
  const [driveFilter, setDriveFilter] = useState<'all' | 'eligible' | 'applied'>('all');
  const [driveSearch, setDriveSearch] = useState('');
  const [applyingDriveId, setApplyingDriveId] = useState<string | null>(null);

  // Skill-gap AI state
  const [selectedGapDriveId, setSelectedGapDriveId] = useState<string>(drives[0]?.driveId ?? '');
  const [skillGapLoading, setSkillGapLoading] = useState(false);
  const [skillGapError, setSkillGapError] = useState<string | null>(null);
  const [skillGapPlan, setSkillGapPlan] = useState<SkillGapPlan | null>(null);

  // Resume Scorer state
  const [resumeTargetRole, setResumeTargetRole] = useState(
    profile.targetRoles[0] || drives[0]?.roleTitle || 'Software Development Engineer I',
  );
  const [resumeText, setResumeText] = useState(profile.resumeSummary);
  const [scoringResume, setScoringResume] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);

  // Mock Interview state
  const [interviewRole, setInterviewRole] = useState(
    profile.targetRoles[0] || drives[0]?.roleTitle || 'Software Development Engineer I',
  );
  const [interviewRound, setInterviewRound] = useState('Technical DSA & CS Core');
  const [interviewActive, setInterviewActive] = useState(false);
  const [interviewTurns, setInterviewTurns] = useState<InterviewTurnMessage[]>([]);
  const [candidateAnswer, setCandidateAnswer] = useState('');
  const [interviewLoading, setInterviewLoading] = useState(false);
  const [interviewError, setInterviewError] = useState<string | null>(null);

  const openDrives = useMemo(() => drives.filter((d) => d.status === 'open'), [drives]);

  const eligibilityByDrive = useMemo(() => {
    const map = new Map<string, ReturnType<typeof evaluateEligibility>>();
    for (const d of drives) {
      map.set(d.driveId, evaluateEligibility(profile, d));
    }
    return map;
  }, [drives, profile]);

  const applicationByDriveId = useMemo(() => {
    const map = new Map<string, DriveApplication>();
    for (const app of applications) {
      if (app.stage !== 'withdrawn') {
        map.set(app.driveId, app);
      }
    }
    return map;
  }, [applications]);

  const eligibleDriveCount = useMemo(
    () => openDrives.filter((d) => eligibilityByDrive.get(d.driveId)?.eligible).length,
    [openDrives, eligibilityByDrive],
  );

  const activeApplicationsCount = useMemo(
    () => applications.filter((a) => a.stage !== 'withdrawn').length,
    [applications],
  );

  const latestResumeScore = resumeAnalyses[0]?.overallScore ?? null;

  const filteredDrives = useMemo(() => {
    const q = driveSearch.trim().toLowerCase();
    return drives.filter((d) => {
      if (d.status === 'archived') return false;
      const elig = eligibilityByDrive.get(d.driveId);
      const app = applicationByDriveId.get(d.driveId);
      if (driveFilter === 'eligible' && !elig?.eligible) return false;
      if (driveFilter === 'applied' && !app) return false;
      if (q) {
        const hay = `${d.companyName} ${d.roleTitle} ${d.location} ${d.requiredSkills.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [drives, driveFilter, driveSearch, eligibilityByDrive, applicationByDriveId]);

  const selectedGapDrive =
    drives.find((d) => d.driveId === selectedGapDriveId) ?? openDrives[0] ?? null;
  const selectedGapEval = selectedGapDrive ? eligibilityByDrive.get(selectedGapDrive.driveId) : null;

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------
  const handleProfileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileSavedMsg(null);
    try {
      const parsedSkills = skillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20);
      const parsedRoles = rolesInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);

      await onSaveProfile({
        ...draft,
        skills: parsedSkills,
        targetRoles: parsedRoles,
      });
      setProfileSavedMsg('Academic profile and eligibility rules updated.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleGenerateSkillGap = async () => {
    if (!selectedGapDrive) return;
    setSkillGapLoading(true);
    setSkillGapError(null);
    try {
      const res = await fetch('/api/ai/skill-gap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetRole: `${selectedGapDrive.roleTitle} at ${selectedGapDrive.companyName}`,
          currentSkills: profile.skills,
          requiredSkills: selectedGapDrive.requiredSkills,
          cgpa: profile.cgpa,
          branch: profile.branch,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to generate skill-gap plan.');
      }
      setSkillGapPlan(data);
    } catch (err) {
      setSkillGapError(err instanceof Error ? err.message : 'Unable to generate skill-gap plan.');
    } finally {
      setSkillGapLoading(false);
    }
  };

  const handleResumeUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setResumeText(reader.result.slice(0, 11500));
      }
    };
    reader.readAsText(file);
  };

  const handleScoreResume = async (e: FormEvent) => {
    e.preventDefault();
    setResumeError(null);
    if (resumeText.trim().length < 30) {
      setResumeError('Paste at least 30 characters of resume content to evaluate.');
      return;
    }
    setScoringResume(true);
    try {
      const matchedDrive = drives.find(
        (d) => d.roleTitle.toLowerCase() === resumeTargetRole.trim().toLowerCase(),
      );
      const res = await fetch('/api/ai/resume-score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resumeText: resumeText.trim(),
          targetRole: resumeTargetRole.trim(),
          requiredSkills: matchedDrive?.requiredSkills ?? [],
          studentSkills: profile.skills,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Resume evaluation failed.');
      }
      await onSaveResumeAnalysis({
        studentUid: profile.uid,
        targetRole: resumeTargetRole.trim(),
        overallScore: data.overallScore,
        technicalDepthScore: data.technicalDepthScore,
        clarityScore: data.clarityScore,
        atsCompatibilityScore: data.atsCompatibilityScore,
        matchedKeywords: data.matchedKeywords ?? [],
        missingKeywords: data.missingKeywords ?? [],
        strengths: data.strengths ?? [],
        improvements: data.improvements ?? [],
        summary: data.summary || 'Resume evaluation completed.',
      });
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : 'Resume evaluation failed.');
    } finally {
      setScoringResume(false);
    }
  };

  const handleStartInterview = async () => {
    setInterviewLoading(true);
    setInterviewError(null);
    try {
      const res = await fetch('/api/ai/interview/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetRole: interviewRole.trim(),
          roundType: interviewRound,
          history: [],
          candidateAnswer: '',
          studentSkills: profile.skills,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not start mock interview.');
      }
      setInterviewActive(true);
      setInterviewTurns([
        {
          role: 'interviewer',
          text: data.nextQuestion,
          followUpHint: data.followUpHint,
        },
      ]);
      setCandidateAnswer('');
    } catch (err) {
      setInterviewError(err instanceof Error ? err.message : 'Could not start mock interview.');
    } finally {
      setInterviewLoading(false);
    }
  };

  const handleSubmitInterviewAnswer = async (e: FormEvent) => {
    e.preventDefault();
    if (!candidateAnswer.trim() || interviewLoading) return;
    const answerText = candidateAnswer.trim();
    const updatedTurns: InterviewTurnMessage[] = [
      ...interviewTurns,
      { role: 'candidate', text: answerText },
    ];
    setInterviewTurns(updatedTurns);
    setCandidateAnswer('');
    setInterviewLoading(true);
    setInterviewError(null);

    try {
      const res = await fetch('/api/ai/interview/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetRole: interviewRole.trim(),
          roundType: interviewRound,
          history: interviewTurns.map((t) => ({ role: t.role, text: t.text })),
          candidateAnswer: answerText,
          studentSkills: profile.skills,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not process answer.');
      }
      setInterviewTurns([
        ...updatedTurns,
        {
          role: 'interviewer',
          text: data.nextQuestion,
          feedback: data.answerFeedback,
          technicalDepthRating: data.technicalDepthRating,
          clarityRating: data.clarityRating,
          followUpHint: data.followUpHint,
        },
      ]);
    } catch (err) {
      setInterviewError(err instanceof Error ? err.message : 'Could not process answer.');
    } finally {
      setInterviewLoading(false);
    }
  };

  const handleFinishAndGrade = async () => {
    const candidateTurnCount = interviewTurns.filter((t) => t.role === 'candidate').length;
    if (candidateTurnCount === 0) {
      setInterviewError('Submit at least one answer before grading the session.');
      return;
    }
    setInterviewLoading(true);
    setInterviewError(null);
    try {
      const res = await fetch('/api/ai/interview/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetRole: interviewRole.trim(),
          roundType: interviewRound,
          transcript: interviewTurns.map((t) => ({ role: t.role, text: t.text })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not grade interview.');
      }
      await onSaveInterviewSession({
        studentUid: profile.uid,
        targetRole: interviewRole.trim(),
        roundType: interviewRound,
        questionCount: candidateTurnCount,
        overallScore: data.overallScore,
        technicalDepthScore: data.technicalDepthScore,
        clarityScore: data.clarityScore,
        communicationFeedback: data.communicationFeedback || 'Mock interview evaluation completed.',
        keyStrengths: data.keyStrengths ?? [],
        focusAreas: data.focusAreas ?? [],
      });
      setInterviewActive(false);
      setInterviewTurns([]);
    } catch (err) {
      setInterviewError(err instanceof Error ? err.message : 'Could not grade interview.');
    } finally {
      setInterviewLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Tab 1: Overview & Academic Readiness
  // ---------------------------------------------------------------------------
  if (activeTab === 'overview') {
    return (
      <>
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Placement Readiness Overview
          </h1>
          <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {profile.fullName} · {profile.rollNumber} · {profile.branch} · Class of{' '}
            <span className="font-mono tabular-nums">{profile.graduationYear}</span>
          </p>
        </div>

        {/* 4-Column KPI Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-1">
            <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Eligible Open Drives
            </span>
            <span className="font-headline text-headline-lg font-mono tabular-nums text-light-primary dark:text-dark-primary">
              {eligibleDriveCount} / {openDrives.length}
            </span>
            <span className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Verified rule-engine matches
            </span>
          </div>

          <div className="p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-1">
            <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Active Applications
            </span>
            <span className="font-headline text-headline-lg font-mono tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {activeApplicationsCount}
            </span>
            <span className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Submitted to campus cell
            </span>
          </div>

          <div className="p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-1">
            <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Latest Resume Score
            </span>
            <span className="font-headline text-headline-lg font-mono tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {latestResumeScore !== null ? `${latestResumeScore}/100` : 'Not scored'}
            </span>
            <span className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Gemini ATS &amp; clarity rubric
            </span>
          </div>

          <div className="p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-1">
            <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Mock Interviews
            </span>
            <span className="font-headline text-headline-lg font-mono tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {interviewSessions.length}
            </span>
            <span className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Completed AI evaluations
            </span>
          </div>
        </section>

        {/* Academic Profile + Skill-Gap Diagnostics Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Academic Profile Form */}
          <form
            onSubmit={(e) => void handleProfileSubmit(e)}
            className="lg:col-span-7 p-6 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-5"
          >
            <div className="flex items-center justify-between gap-4 border-b border-light-outline-variant dark:border-dark-outline-variant pb-4">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Academic Credentials &amp; Skills
                </h2>
                <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Updating your CGPA, branch, or backlogs recalculates drive eligibility immediately.
                </p>
              </div>
            </div>

            {profileSavedMsg && (
              <div className="p-3 rounded border border-success/30 bg-success-container text-on-success-container text-body-md flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  check_circle
                </span>
                <span>{profileSavedMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-label-lg">Full Name</span>
                <input
                  type="text"
                  required
                  value={draft.fullName}
                  onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
                  className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md focus:border-light-primary dark:focus:border-dark-primary outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-label-lg">Roll Number</span>
                <input
                  type="text"
                  required
                  value={draft.rollNumber}
                  onChange={(e) => setDraft({ ...draft, rollNumber: e.target.value.toUpperCase() })}
                  className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md font-mono focus:border-light-primary dark:focus:border-dark-primary outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-label-lg">Engineering Branch</span>
                <select
                  value={draft.branch}
                  onChange={(e) =>
                    setDraft({ ...draft, branch: e.target.value as EngineeringBranch })
                  }
                  className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md focus:border-light-primary outline-none"
                >
                  {(['CSE', 'IT', 'AI-DS', 'ECE', 'EEE', 'ME', 'CE'] as EngineeringBranch[]).map(
                    (b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ),
                  )}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-lg">CGPA (0–10)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="10"
                    required
                    value={draft.cgpa}
                    onChange={(e) =>
                      setDraft({ ...draft, cgpa: Number.parseFloat(e.target.value) || 0 })
                    }
                    className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md font-mono tabular-nums focus:border-light-primary outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-label-lg">Active Backlogs</span>
                  <input
                    type="number"
                    min="0"
                    max="20"
                    required
                    value={draft.activeBacklogs}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        activeBacklogs: Number.parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md font-mono tabular-nums focus:border-light-primary outline-none"
                  />
                </label>
              </div>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg">Verified Technical Skills (comma-separated)</span>
              <input
                type="text"
                value={skillsInput}
                onChange={(e) => setSkillsInput(e.target.value)}
                placeholder="TypeScript, React, SQL, Data Structures, Python"
                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md focus:border-light-primary outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg">Target Roles (comma-separated)</span>
              <input
                type="text"
                value={rolesInput}
                onChange={(e) => setRolesInput(e.target.value)}
                placeholder="Software Development Engineer I, Full-Stack Platform Engineer"
                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md focus:border-light-primary outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg">Resume Summary / Project Highlights</span>
              <textarea
                rows={4}
                value={draft.resumeSummary}
                onChange={(e) => setDraft({ ...draft, resumeSummary: e.target.value })}
                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md focus:border-light-primary outline-none"
              />
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={profileSaving}
                className="px-5 py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:opacity-90 transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {profileSaving ? 'Saving Profile...' : 'Save Academic Profile'}
              </button>
            </div>
          </form>

          {/* Skill-Gap Diagnostics Panel */}
          <div className="lg:col-span-5 p-6 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-5">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Skill-Gap Diagnostics
              </h2>
              <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Compare your current skills against an active placement drive.
              </p>
            </div>

            {selectedGapDrive ? (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Target Placement Drive
                  </span>
                  <select
                    value={selectedGapDrive.driveId}
                    onChange={(e) => {
                      setSelectedGapDriveId(e.target.value);
                      setSkillGapPlan(null);
                    }}
                    className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md focus:border-light-primary outline-none"
                  >
                    {drives
                      .filter((d) => d.status !== 'archived')
                      .map((d) => (
                        <option key={d.driveId} value={d.driveId}>
                          {d.companyName} — {d.roleTitle}
                        </option>
                      ))}
                  </select>
                </label>

                {selectedGapEval && (
                  <div className="flex flex-col gap-3 py-3 border-y border-light-outline-variant dark:border-dark-outline-variant">
                    <div className="flex items-center justify-between">
                      <span className="text-label-lg">Skill Coverage</span>
                      <span className="font-mono tabular-nums font-semibold text-light-primary dark:text-dark-primary">
                        {selectedGapEval.skillMatchPercent}%
                      </span>
                    </div>
                    <div className="text-body-md">
                      <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Matched:{' '}
                      </span>
                      <span className="text-light-on-surface dark:text-dark-on-surface">
                        {selectedGapEval.matchedSkills.length > 0
                          ? selectedGapEval.matchedSkills.join(' · ')
                          : 'None yet'}
                      </span>
                    </div>
                    <div className="text-body-md">
                      <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Missing:{' '}
                      </span>
                      <span className="text-warning font-medium">
                        {selectedGapEval.missingSkills.length > 0
                          ? selectedGapEval.missingSkills.join(' · ')
                          : 'All required skills covered'}
                      </span>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={skillGapLoading}
                  onClick={() => void handleGenerateSkillGap()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:opacity-90 transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    psychology
                  </span>
                  <span>
                    {skillGapLoading ? 'Analyzing Skill Gaps...' : 'Generate AI Study Plan'}
                  </span>
                </button>

                {skillGapError && (
                  <p className="text-body-md text-light-error dark:text-dark-error">
                    {skillGapError}
                  </p>
                )}

                {skillGapPlan && (
                  <div className="flex flex-col gap-3 pt-2">
                    <p className="text-body-md text-light-on-surface dark:text-dark-on-surface">
                      {skillGapPlan.gapSummary}
                    </p>
                    <ol className="flex flex-col gap-3 divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                      {skillGapPlan.priorityTopics.map((item, idx) => (
                        <li key={item.topic} className="pt-3 first:pt-0 flex flex-col gap-1">
                          <span className="text-label-lg text-light-on-surface dark:text-dark-on-surface">
                            0{idx + 1}. {item.topic}
                          </span>
                          <span className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {item.reason}
                          </span>
                          <span className="text-body-md text-light-primary dark:text-dark-primary font-medium">
                            Action: {item.practiceTask}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </>
            ) : (
              <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No placement drives available yet.
              </p>
            )}
          </div>
        </section>
      </>
    );
  }

  // ---------------------------------------------------------------------------
  // Tab 2: Company Drives & Rule-Based Eligibility Engine
  // ---------------------------------------------------------------------------
  if (activeTab === 'drives') {
    return (
      <>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Company Drives &amp; Eligibility Engine
            </h1>
            <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Deterministic check against your CGPA (<span className="font-mono tabular-nums">{profile.cgpa.toFixed(2)}</span>), branch ({profile.branch}), and active backlogs (<span className="font-mono tabular-nums">{profile.activeBacklogs}</span>).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={driveSearch}
              onChange={(e) => setDriveSearch(e.target.value)}
              placeholder="Search company, role, skill..."
              className="w-60 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 py-2 text-body-md focus:border-light-primary outline-none"
            />
            <div className="flex items-center gap-1 p-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container">
              {(
                [
                  { id: 'all', label: 'All Drives' },
                  { id: 'eligible', label: 'Eligible Only' },
                  { id: 'applied', label: 'Applied' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDriveFilter(tab.id)}
                  className={`px-3 py-1.5 rounded text-label-sm transition-colors whitespace-nowrap shrink-0 ${
                    driveFilter === tab.id
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary border border-light-outline-variant dark:border-dark-outline-variant'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredDrives.length === 0 ? (
          <div className="p-8 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-center flex flex-col items-center gap-2">
            <p className="font-headline text-title-lg">No matching placement drives</p>
            <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Adjust your search filter or update your academic credentials to view additional drives.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {filteredDrives.map((drive) => {
              const elig = eligibilityByDrive.get(drive.driveId)!;
              const existingApp = applicationByDriveId.get(drive.driveId);
              const isApplying = applyingDriveId === drive.driveId;

              return (
                <article
                  key={drive.driveId}
                  className="p-6 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-4"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <span>{drive.companyName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{drive.location}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">Deadline {drive.deadline}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{drive.status}</span>
                      </div>
                      <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                        {drive.roleTitle}
                      </h2>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                          Compensation
                        </span>
                        <span className="font-headline text-title-lg font-mono tabular-nums text-light-on-surface dark:text-dark-on-surface">
                          {drive.ctcLpa.toFixed(1)} LPA
                        </span>
                      </div>

                      {existingApp ? (
                        <div className="flex items-center gap-2">
                          <span className="px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-info-container text-on-info-container text-label-sm capitalize whitespace-nowrap">
                            Stage: {existingApp.stage}
                          </span>
                          {existingApp.stage === 'applied' && (
                            <button
                              type="button"
                              onClick={() => void onWithdrawApplication(existingApp.applicationId)}
                              className="px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error whitespace-nowrap"
                            >
                              Withdraw
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!elig.eligible || drive.status !== 'open' || isApplying}
                          onClick={async () => {
                            setApplyingDriveId(drive.driveId);
                            try {
                              await onApplyToDrive(drive);
                            } finally {
                              setApplyingDriveId(null);
                            }
                          }}
                          className="px-4 py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                        >
                          {isApplying
                            ? 'Submitting...'
                            : drive.status !== 'open'
                              ? 'Drive Closed'
                              : elig.eligible
                                ? 'Apply to Drive'
                                : 'Ineligible'}
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {drive.description}
                  </p>

                  {/* Rule-Based Eligibility Verification Strip */}
                  <div className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body-md">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          elig.eligible
                            ? 'text-success dark:text-emerald-400'
                            : 'text-light-error dark:text-dark-error'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          {elig.eligible ? 'verified_user' : 'gpp_bad'}
                        </span>
                        <span>{elig.eligible ? 'Eligible' : 'Not Eligible'}</span>
                      </span>
                      <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono tabular-nums text-mono-md">
                        Min CGPA {drive.minCgpa.toFixed(1)} · Max Backlogs {drive.maxBacklogs} ·{' '}
                        {drive.allowedBranches.join('/')}
                      </span>
                    </div>

                    <div className="md:text-right text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span>Required: </span>
                      <span className="text-light-on-surface dark:text-dark-on-surface">
                        {drive.requiredSkills.join(' · ')}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </>
    );
  }

  // ---------------------------------------------------------------------------
  // Tab 3: Gemini AI Resume Scorer
  // ---------------------------------------------------------------------------
  if (activeTab === 'resume') {
    const latest = resumeAnalyses[0] ?? null;

    return (
      <>
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Gemini AI Resume Scorer
          </h1>
          <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Structured evaluation of technical depth, clarity, ATS alignment, and missing keywords.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Resume Input Form */}
          <form
            onSubmit={(e) => void handleScoreResume(e)}
            className="lg:col-span-5 p-6 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-4"
          >
            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg">Target Engineering Role</span>
              <input
                type="text"
                required
                value={resumeTargetRole}
                onChange={(e) => setResumeTargetRole(e.target.value)}
                placeholder="Software Development Engineer I"
                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md focus:border-light-primary outline-none"
              />
            </label>

            <div className="flex items-center justify-between gap-2">
              <span className="text-label-lg">Resume Content</span>
              <label className="text-label-sm text-light-primary dark:text-dark-primary hover:underline cursor-pointer">
                <span>Upload .txt / .md</span>
                <input
                  type="file"
                  accept=".txt,.md"
                  onChange={handleResumeUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <textarea
              rows={11}
              required
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              placeholder="Paste your resume bullets, projects, internships, and technical skills..."
              className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2.5 text-body-md focus:border-light-primary outline-none"
            />

            {resumeError && (
              <p role="alert" className="text-body-md text-light-error dark:text-dark-error">
                {resumeError}
              </p>
            )}

            <button
              type="submit"
              disabled={scoringResume}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:opacity-90 transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                analytics
              </span>
              <span>{scoringResume ? 'Scoring with Gemini AI...' : 'Evaluate Resume'}</span>
            </button>
          </form>

          {/* Evaluation Output */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            {latest ? (
              <div className="p-6 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline-variant dark:border-dark-outline-variant pb-4">
                  <div>
                    <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Latest Evaluation · {latest.targetRole}
                    </span>
                    <h2 className="font-headline text-headline-md">
                      Resume Diagnostic Report
                    </h2>
                  </div>
                  <div className="text-right">
                    <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                      Overall Score
                    </span>
                    <span className="font-headline text-headline-lg font-mono tabular-nums text-light-primary dark:text-dark-primary">
                      {latest.overallScore} / 100
                    </span>
                  </div>
                </div>

                {/* Subscores */}
                <div className="grid grid-cols-3 gap-4 py-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
                  <div>
                    <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                      Technical Depth
                    </span>
                    <span className="font-mono tabular-nums text-title-lg font-semibold">
                      {latest.technicalDepthScore}/100
                    </span>
                  </div>
                  <div>
                    <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                      Clarity
                    </span>
                    <span className="font-mono tabular-nums text-title-lg font-semibold">
                      {latest.clarityScore}/100
                    </span>
                  </div>
                  <div>
                    <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                      ATS Alignment
                    </span>
                    <span className="font-mono tabular-nums text-title-lg font-semibold">
                      {latest.atsCompatibilityScore}/100
                    </span>
                  </div>
                </div>

                <p className="text-body-md text-light-on-surface dark:text-dark-on-surface">
                  {latest.summary}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <h3 className="text-label-lg mb-1.5">Matched Keywords</h3>
                    <p className="text-body-md text-success dark:text-emerald-400">
                      {latest.matchedKeywords.length > 0
                        ? latest.matchedKeywords.join(' · ')
                        : 'None identified'}
                    </p>
                  </div>
                  <div>
                    <h3 className="text-label-lg mb-1.5">Missing Keywords</h3>
                    <p className="text-body-md text-warning">
                      {latest.missingKeywords.length > 0
                        ? latest.missingKeywords.join(' · ')
                        : 'No major gaps detected'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <div>
                    <h3 className="text-label-lg mb-2">Key Strengths</h3>
                    <ul className="list-disc pl-5 flex flex-col gap-1.5 text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {latest.strengths.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-label-lg mb-2">Actionable Improvements</h3>
                    <ul className="list-disc pl-5 flex flex-col gap-1.5 text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {latest.improvements.map((imp) => (
                        <li key={imp}>{imp}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-center">
                <p className="font-headline text-title-lg">No resume analyses yet</p>
                <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                  Submit your resume content to generate a Gemini ATS &amp; technical depth report.
                </p>
              </div>
            )}

            {resumeAnalyses.length > 1 && (
              <div className="p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-3">
                <h3 className="font-headline text-title-md">Evaluation History</h3>
                <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {resumeAnalyses.slice(1).map((item) => (
                    <div
                      key={item.analysisId}
                      className="py-2.5 flex items-center justify-between gap-4 text-body-md"
                    >
                      <span className="truncate">{item.targetRole}</span>
                      <span className="font-mono tabular-nums font-semibold shrink-0">
                        {item.overallScore}/100
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </>
    );
  }

  // ---------------------------------------------------------------------------
  // Tab 4: Gemini AI Mock Interview Studio
  // ---------------------------------------------------------------------------
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
          Gemini AI Mock Interview Studio
        </h1>
        <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Interactive technical and behavioral interview rounds with per-turn depth &amp; clarity feedback.
        </p>
      </div>

      {/* Session Configurator */}
      <div className="p-6 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col md:flex-row md:items-end gap-4">
        <label className="flex-1 flex flex-col gap-1.5">
          <span className="text-label-lg">Target Role</span>
          <input
            type="text"
            disabled={interviewActive}
            value={interviewRole}
            onChange={(e) => setInterviewRole(e.target.value)}
            className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md disabled:opacity-60 focus:border-light-primary outline-none"
          />
        </label>

        <label className="w-full md:w-64 flex flex-col gap-1.5">
          <span className="text-label-lg">Interview Round</span>
          <select
            disabled={interviewActive}
            value={interviewRound}
            onChange={(e) => setInterviewRound(e.target.value)}
            className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md disabled:opacity-60 focus:border-light-primary outline-none"
          >
            <option value="Technical DSA & CS Core">Technical DSA &amp; CS Core</option>
            <option value="System Design & Architecture">System Design &amp; Architecture</option>
            <option value="Behavioral & Hiring Manager">Behavioral &amp; Hiring Manager</option>
          </select>
        </label>

        {!interviewActive ? (
          <button
            type="button"
            disabled={interviewLoading}
            onClick={() => void handleStartInterview()}
            className="px-5 py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:opacity-90 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {interviewLoading ? 'Preparing Question...' : 'Start Mock Interview'}
          </button>
        ) : (
          <button
            type="button"
            disabled={interviewLoading}
            onClick={() => void handleFinishAndGrade()}
            className="px-5 py-2.5 rounded border border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-label text-label-lg hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            Finish &amp; Grade Session
          </button>
        )}
      </div>

      {interviewError && (
        <div
          role="alert"
          className="p-3 rounded border border-light-error/30 bg-light-error-container text-light-on-error-container text-body-md"
        >
          {interviewError}
        </div>
      )}

      {/* Active Interview Conversation */}
      {interviewActive && (
        <div className="p-6 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-5">
          <div className="flex flex-col gap-4 max-h-[460px] overflow-y-auto pr-1">
            {interviewTurns.map((turn, idx) => (
              <div
                key={`${turn.role}-${idx}`}
                className={`p-4 rounded border ${
                  turn.role === 'interviewer'
                    ? 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container'
                    : 'border-light-primary/30 dark:border-dark-primary/30 bg-light-surface-container-lowest dark:bg-dark-surface-container-low ml-6'
                } flex flex-col gap-2`}
              >
                <div className="flex items-center justify-between gap-2 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>{turn.role === 'interviewer' ? 'AI Interviewer' : 'Your Response'}</span>
                  {turn.feedback && (
                    <span className="font-mono tabular-nums">
                      Depth {turn.technicalDepthRating}/10 · Clarity {turn.clarityRating}/10
                    </span>
                  )}
                </div>

                {turn.feedback && (
                  <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <strong>Feedback:</strong> {turn.feedback}
                  </p>
                )}

                <p className="text-body-lg text-light-on-surface dark:text-dark-on-surface">
                  {turn.text}
                </p>

                {turn.followUpHint && (
                  <p className="text-label-sm text-light-primary dark:text-dark-primary">
                    Focus hint: {turn.followUpHint}
                  </p>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={(e) => void handleSubmitInterviewAnswer(e)} className="flex flex-col gap-3">
            <textarea
              rows={4}
              value={candidateAnswer}
              onChange={(e) => setCandidateAnswer(e.target.value)}
              placeholder="Write your structured engineering answer here (explain trade-offs, complexity, and edge cases)..."
              className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3.5 py-2.5 text-body-md focus:border-light-primary outline-none"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={interviewLoading || !candidateAnswer.trim()}
                className="px-5 py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
              >
                {interviewLoading ? 'Evaluating Response...' : 'Submit Answer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Past Interview Evaluations */}
      <section className="flex flex-col gap-3">
        <h2 className="font-headline text-title-lg">Completed Interview Evaluations</h2>
        {interviewSessions.length === 0 ? (
          <div className="p-6 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No graded mock interview sessions yet. Start a session above to receive structured feedback.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {interviewSessions.map((session) => (
              <article
                key={session.sessionId}
                className="p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {session.roundType} ·{' '}
                      <span className="font-mono tabular-nums">{session.questionCount} turns</span>
                    </span>
                    <h3 className="font-headline text-title-lg">{session.targetRole}</h3>
                  </div>
                  <span className="font-headline text-headline-md font-mono tabular-nums text-light-primary dark:text-dark-primary shrink-0">
                    {session.overallScore}/100
                  </span>
                </div>

                <div className="flex items-center gap-4 text-label-sm font-mono tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Technical Depth: {session.technicalDepthScore}/100</span>
                  <span>·</span>
                  <span>Clarity: {session.clarityScore}/100</span>
                </div>

                <p className="text-body-md text-light-on-surface dark:text-dark-on-surface">
                  {session.communicationFeedback}
                </p>

                <div className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <strong>Focus next:</strong> {session.focusAreas.join(' · ')}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
