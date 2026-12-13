import type { EligibilityCheckResult, PlacementDrive, StudentProfile } from '../types';

export function evaluateEligibility(
  profile: StudentProfile,
  drive: PlacementDrive,
): EligibilityCheckResult {
  const cgpaPass = profile.cgpa >= drive.minCgpa;
  const branchPass = drive.allowedBranches.includes(profile.branch);
  const backlogPass = profile.activeBacklogs <= drive.maxBacklogs;

  const normalizedStudentSkills = new Set(
    profile.skills.map((s) => s.trim().toLowerCase()).filter(Boolean),
  );

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const reqSkill of drive.requiredSkills) {
    const clean = reqSkill.trim();
    if (!clean) continue;
    if (normalizedStudentSkills.has(clean.toLowerCase())) {
      matchedSkills.push(clean);
    } else {
      missingSkills.push(clean);
    }
  }

  const totalRequired = matchedSkills.length + missingSkills.length;
  const skillMatchPercent =
    totalRequired > 0 ? Math.round((matchedSkills.length / totalRequired) * 100) : 100;

  const failureReasons: string[] = [];
  if (!cgpaPass) {
    failureReasons.push(`CGPA ${profile.cgpa.toFixed(2)} below minimum ${drive.minCgpa.toFixed(2)}`);
  }
  if (!branchPass) {
    failureReasons.push(`Branch ${profile.branch} not in ${drive.allowedBranches.join(', ')}`);
  }
  if (!backlogPass) {
    failureReasons.push(
      `Active backlogs (${profile.activeBacklogs}) exceed max allowed (${drive.maxBacklogs})`,
    );
  }

  const eligible = cgpaPass && branchPass && backlogPass;
  const summary = eligible
    ? `Eligible · CGPA ${profile.cgpa.toFixed(2)} >= ${drive.minCgpa.toFixed(2)} · Branch ${profile.branch} · Backlogs ${profile.activeBacklogs} <= ${drive.maxBacklogs}`
    : `Ineligible · ${failureReasons.join(' · ')}`;

  return {
    eligible,
    cgpaPass,
    branchPass,
    backlogPass,
    matchedSkills,
    missingSkills,
    skillMatchPercent,
    summary,
    failureReasons,
  };
}
