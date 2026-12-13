export type PortalRole = 'student' | 'tpo' | 'admin';

export type EngineeringBranch = 'CSE' | 'IT' | 'ECE' | 'EEE' | 'ME' | 'CE' | 'AI-DS';

export type DriveStatus = 'open' | 'closed' | 'archived';

export type ApplicationStage =
  | 'applied'
  | 'shortlisted'
  | 'interviewing'
  | 'offered'
  | 'rejected'
  | 'withdrawn';

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: PortalRole;
  department: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentProfile {
  uid: string;
  fullName: string;
  email: string;
  rollNumber: string;
  branch: EngineeringBranch;
  graduationYear: number;
  cgpa: number;
  activeBacklogs: number;
  skills: string[];
  targetRoles: string[];
  resumeSummary: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlacementDrive {
  driveId: string;
  companyName: string;
  roleTitle: string;
  ctcLpa: number;
  location: string;
  deadline: string;
  description: string;
  minCgpa: number;
  maxBacklogs: number;
  allowedBranches: EngineeringBranch[];
  requiredSkills: string[];
  status: DriveStatus;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DriveApplication {
  applicationId: string;
  driveId: string;
  companyName: string;
  roleTitle: string;
  studentUid: string;
  studentName: string;
  studentEmail: string;
  rollNumber: string;
  branch: EngineeringBranch;
  cgpa: number;
  activeBacklogs: number;
  eligibilityPassed: boolean;
  eligibilitySummary: string;
  stage: ApplicationStage;
  appliedAt?: unknown;
  updatedAt?: unknown;
}

export interface ResumeAnalysis {
  analysisId: string;
  studentUid: string;
  targetRole: string;
  overallScore: number;
  technicalDepthScore: number;
  clarityScore: number;
  atsCompatibilityScore: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  strengths: string[];
  improvements: string[];
  summary: string;
  createdAt?: unknown;
}

export interface InterviewSession {
  sessionId: string;
  studentUid: string;
  targetRole: string;
  roundType: string;
  questionCount: number;
  overallScore: number;
  technicalDepthScore: number;
  clarityScore: number;
  communicationFeedback: string;
  keyStrengths: string[];
  focusAreas: string[];
  createdAt?: unknown;
}

export interface EligibilityCheckResult {
  eligible: boolean;
  cgpaPass: boolean;
  branchPass: boolean;
  backlogPass: boolean;
  matchedSkills: string[];
  missingSkills: string[];
  skillMatchPercent: number;
  summary: string;
  failureReasons: string[];
}
