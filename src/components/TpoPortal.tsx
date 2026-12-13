import { useMemo, useState, type FormEvent } from 'react';
import type {
  ApplicationStage,
  DriveApplication,
  DriveStatus,
  EngineeringBranch,
  PlacementDrive,
  StudentProfile,
} from '../types';

interface TpoPortalProps {
  activeTab: string;
  drives: PlacementDrive[];
  applications: DriveApplication[];
  studentProfiles: StudentProfile[];
  currentUserUid: string;
  onCreateDrive: (drive: Omit<PlacementDrive, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateDriveStatus: (driveId: string, status: DriveStatus) => Promise<void>;
  onUpdateApplicationStage: (applicationId: string, stage: ApplicationStage) => Promise<void>;
  onSeedSampleDrives?: () => Promise<void>;
}

const ALL_BRANCHES: EngineeringBranch[] = ['CSE', 'IT', 'AI-DS', 'ECE', 'EEE', 'ME', 'CE'];

export function TpoPortal({
  activeTab,
  drives,
  applications,
  studentProfiles,
  currentUserUid,
  onCreateDrive,
  onUpdateDriveStatus,
  onUpdateApplicationStage,
  onSeedSampleDrives,
}: TpoPortalProps) {
  // New drive form
  const [companyName, setCompanyName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [ctcLpa, setCtcLpa] = useState('15.0');
  const [location, setLocation] = useState('Bengaluru');
  const [deadline, setDeadline] = useState('2027-01-20');
  const [minCgpa, setMinCgpa] = useState('7.5');
  const [maxBacklogs, setMaxBacklogs] = useState('0');
  const [allowedBranches, setAllowedBranches] = useState<EngineeringBranch[]>([
    'CSE',
    'IT',
    'AI-DS',
  ]);
  const [requiredSkills, setRequiredSkills] = useState('TypeScript, Data Structures, SQL');
  const [description, setDescription] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Applicant filtering
  const [filterDriveId, setFilterDriveId] = useState<string>('all');
  const [filterStage, setFilterStage] = useState<string>('all');
  const [applicantSearch, setApplicantSearch] = useState('');

  const openDrives = useMemo(() => drives.filter((d) => d.status === 'open'), [drives]);
  const shortlistedCount = useMemo(
    () =>
      applications.filter((a) => a.stage === 'shortlisted' || a.stage === 'interviewing').length,
    [applications],
  );
  const offeredCount = useMemo(
    () => applications.filter((a) => a.stage === 'offered').length,
    [applications],
  );
  const avgCtc = useMemo(() => {
    if (openDrives.length === 0) return 0;
    return openDrives.reduce((sum, d) => sum + d.ctcLpa, 0) / openDrives.length;
  }, [openDrives]);

  const filteredApplications = useMemo(() => {
    const q = applicantSearch.trim().toLowerCase();
    return applications.filter((app) => {
      if (filterDriveId !== 'all' && app.driveId !== filterDriveId) return false;
      if (filterStage !== 'all' && app.stage !== filterStage) return false;
      if (q) {
        const hay = `${app.studentName} ${app.rollNumber} ${app.companyName} ${app.branch}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [applications, filterDriveId, filterStage, applicantSearch]);

  const toggleBranch = (branch: EngineeringBranch) => {
    setAllowedBranches((prev) =>
      prev.includes(branch) ? prev.filter((b) => b !== branch) : [...prev, branch],
    );
  };

  const handlePublishDrive = async (e: FormEvent) => {
    e.preventDefault();
    setDriveError(null);
    if (allowedBranches.length === 0) {
      setDriveError('Select at least one allowed engineering branch.');
      return;
    }
    const slug = `${companyName}-${roleTitle}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    const driveId = `drive-${slug || 'campus'}-${Date.now().toString(36)}`;

    setPublishing(true);
    try {
      await onCreateDrive({
        driveId,
        companyName: companyName.trim(),
        roleTitle: roleTitle.trim(),
        ctcLpa: Number.parseFloat(ctcLpa) || 0,
        location: location.trim(),
        deadline: deadline.trim(),
        description: description.trim(),
        minCgpa: Number.parseFloat(minCgpa) || 0,
        maxBacklogs: Number.parseInt(maxBacklogs, 10) || 0,
        allowedBranches,
        requiredSkills: requiredSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 15),
        status: 'open',
        createdBy: currentUserUid,
      });
      setCompanyName('');
      setRoleTitle('');
      setDescription('');
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Unable to publish drive.');
    } finally {
      setPublishing(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Student Name',
      'Roll Number',
      'Branch',
      'CGPA',
      'Backlogs',
      'Company',
      'Role',
      'Eligibility',
      'Stage',
    ];
    const rows = filteredApplications.map((a) => [
      a.studentName,
      a.rollNumber,
      a.branch,
      a.cgpa.toFixed(2),
      String(a.activeBacklogs),
      a.companyName,
      a.roleTitle,
      a.eligibilityPassed ? 'Eligible' : 'Ineligible',
      a.stage,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'placement-bridge-applicants.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  // ---------------------------------------------------------------------------
  // Tab 1: TPO Overview
  // ---------------------------------------------------------------------------
  if (activeTab === 'overview') {
    const branchCounts = ALL_BRANCHES.map((branch) => {
      const apps = applications.filter((a) => a.branch === branch && a.stage !== 'withdrawn');
      const offers = apps.filter((a) => a.stage === 'offered').length;
      return { branch, totalApps: apps.length, offers };
    });

    return (
      <>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg">Training &amp; Placement Overview</h1>
            <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Live campus recruitment funnel, eligibility thresholds, and offer progression.
            </p>
          </div>
          {onSeedSampleDrives && drives.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  await onSeedSampleDrives();
                } finally {
                  setSeeding(false);
                }
              }}
              className="px-4 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm whitespace-nowrap shrink-0"
            >
              {seeding ? 'Seeding Drives...' : 'Seed Sample Campus Drives'}
            </button>
          )}
        </div>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-1">
            <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Open Drives
            </span>
            <span className="font-headline text-headline-lg font-mono tabular-nums text-light-primary dark:text-dark-primary">
              {openDrives.length}
            </span>
            <span className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Avg CTC {avgCtc.toFixed(1)} LPA
            </span>
          </div>

          <div className="p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-1">
            <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total Applications
            </span>
            <span className="font-headline text-headline-lg font-mono tabular-nums">
              {applications.filter((a) => a.stage !== 'withdrawn').length}
            </span>
            <span className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {studentProfiles.length} registered profiles
            </span>
          </div>

          <div className="p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-1">
            <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Shortlisted &amp; Interviewing
            </span>
            <span className="font-headline text-headline-lg font-mono tabular-nums">
              {shortlistedCount}
            </span>
            <span className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Active pipeline candidates
            </span>
          </div>

          <div className="p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-1">
            <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Offers Extended
            </span>
            <span className="font-headline text-headline-lg font-mono tabular-nums text-success dark:text-emerald-400">
              {offeredCount}
            </span>
            <span className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Confirmed campus selections
            </span>
          </div>
        </section>

        <section className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low overflow-hidden">
          <div className="px-6 py-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
            <h2 className="font-headline text-title-lg">Department Pipeline Breakdown</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface-container-low dark:bg-dark-surface-container">
                  <th className="py-3 px-6">Branch</th>
                  <th className="py-3 px-6 text-right">Active Applications</th>
                  <th className="py-3 px-6 text-right">Offers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant text-body-md">
                {branchCounts.map((row) => (
                  <tr
                    key={row.branch}
                    className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors"
                  >
                    <td className="py-2.5 px-6 font-medium">{row.branch}</td>
                    <td className="py-2.5 px-6 text-right font-mono tabular-nums">
                      {row.totalApps}
                    </td>
                    <td className="py-2.5 px-6 text-right font-mono tabular-nums">{row.offers}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </>
    );
  }

  // ---------------------------------------------------------------------------
  // Tab 2: Manage Company Drives
  // ---------------------------------------------------------------------------
  if (activeTab === 'manage-drives') {
    return (
      <>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg">Manage Company Drives</h1>
            <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Configure verified eligibility thresholds (min CGPA, branch, max backlogs) for campus recruiters.
            </p>
          </div>
          {onSeedSampleDrives && drives.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  await onSeedSampleDrives();
                } finally {
                  setSeeding(false);
                }
              }}
              className="px-4 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm whitespace-nowrap shrink-0"
            >
              {seeding ? 'Seeding...' : 'Seed Sample Drives'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Publish Drive Form */}
          <form
            onSubmit={(e) => void handlePublishDrive(e)}
            className="lg:col-span-5 p-6 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-4"
          >
            <h2 className="font-headline text-title-lg">Publish New Drive</h2>

            {driveError && (
              <p role="alert" className="text-body-md text-light-error dark:text-dark-error">
                {driveError}
              </p>
            )}

            <label className="flex flex-col gap-1">
              <span className="text-label-lg">Company Name</span>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Northstar Compute Inc."
                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md focus:border-light-primary outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-label-lg">Role Title</span>
              <input
                type="text"
                required
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="Systems Software Engineer"
                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md focus:border-light-primary outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-label-lg">CTC (LPA)</span>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="200"
                  required
                  value={ctcLpa}
                  onChange={(e) => setCtcLpa(e.target.value)}
                  className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md font-mono tabular-nums focus:border-light-primary outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-label-lg">Location</span>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md focus:border-light-primary outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-label-lg">Min CGPA</span>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="10"
                  required
                  value={minCgpa}
                  onChange={(e) => setMinCgpa(e.target.value)}
                  className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md font-mono tabular-nums focus:border-light-primary outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-label-lg">Max Backlogs</span>
                <input
                  type="number"
                  min="0"
                  max="10"
                  required
                  value={maxBacklogs}
                  onChange={(e) => setMaxBacklogs(e.target.value)}
                  className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md font-mono tabular-nums focus:border-light-primary outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-label-lg">Deadline</span>
                <input
                  type="date"
                  required
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-2.5 py-2 text-body-md font-mono focus:border-light-primary outline-none"
                />
              </label>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-label-lg">Allowed Branches</span>
              <div className="flex flex-wrap gap-2">
                {ALL_BRANCHES.map((b) => {
                  const selected = allowedBranches.includes(b);
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => toggleBranch(b)}
                      className={`px-2.5 py-1 rounded text-label-sm border transition-colors ${
                        selected
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                          : 'border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {b}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-label-lg">Required Skills (comma-separated)</span>
              <input
                type="text"
                value={requiredSkills}
                onChange={(e) => setRequiredSkills(e.target.value)}
                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md focus:border-light-primary outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-label-lg">Role Description</span>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe technical responsibilities and interview rounds..."
                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 text-body-md focus:border-light-primary outline-none"
              />
            </label>

            <button
              type="submit"
              disabled={publishing}
              className="w-full px-5 py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
            >
              {publishing ? 'Publishing Drive...' : 'Publish Recruitment Drive'}
            </button>
          </form>

          {/* Existing Drives List */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {drives.map((drive) => (
              <div
                key={drive.driveId}
                className="p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {drive.companyName} · {drive.location} ·{' '}
                      <span className="font-mono tabular-nums">{drive.ctcLpa.toFixed(1)} LPA</span>
                    </p>
                    <h3 className="font-headline text-title-lg">{drive.roleTitle}</h3>
                  </div>

                  <select
                    aria-label={`Status for ${drive.companyName}`}
                    value={drive.status}
                    disabled={drive.status === 'archived'}
                    onChange={(e) =>
                      void onUpdateDriveStatus(drive.driveId, e.target.value as DriveStatus)
                    }
                    className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2.5 py-1.5 text-label-sm capitalize focus:border-light-primary outline-none"
                  >
                    <option value="open">Open</option>
                    <option value="closed">Closed</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono tabular-nums">
                  Min CGPA {drive.minCgpa.toFixed(1)} · Max Backlogs {drive.maxBacklogs} ·{' '}
                  {drive.allowedBranches.join('/')} · Deadline {drive.deadline}
                </p>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  }

  // ---------------------------------------------------------------------------
  // Tab 3: Applicant Screening & Shortlisting
  // ---------------------------------------------------------------------------
  return (
    <>
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg">Applicant Screening &amp; Shortlisting</h1>
          <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Filter verified student applications, advance interview stages, and export rosters.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-label-lg hover:bg-light-surface-container dark:hover:bg-dark-surface-container whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            download
          </span>
          <span>Download CSV</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={applicantSearch}
          onChange={(e) => setApplicantSearch(e.target.value)}
          placeholder="Search student, roll no, branch..."
          className="w-64 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 py-2 text-body-md focus:border-light-primary outline-none"
        />

        <select
          value={filterDriveId}
          onChange={(e) => setFilterDriveId(e.target.value)}
          className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 py-2 text-body-md focus:border-light-primary outline-none"
        >
          <option value="all">All Drives</option>
          {drives.map((d) => (
            <option key={d.driveId} value={d.driveId}>
              {d.companyName} — {d.roleTitle}
            </option>
          ))}
        </select>

        <select
          value={filterStage}
          onChange={(e) => setFilterStage(e.target.value)}
          className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 py-2 text-body-md focus:border-light-primary outline-none"
        >
          <option value="all">All Stages</option>
          <option value="applied">Applied</option>
          <option value="shortlisted">Shortlisted</option>
          <option value="interviewing">Interviewing</option>
          <option value="offered">Offered</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {/* High-Density Data Table */}
      <div className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface-container-low dark:bg-dark-surface-container">
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Roll No</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4 text-right">CGPA</th>
                <th className="py-3 px-4">Drive</th>
                <th className="py-3 px-4">Rule Check</th>
                <th className="py-3 px-4">Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant text-body-md">
              {filteredApplications.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 px-4 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    No applications match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredApplications.map((app) => {
                  const isTerminal =
                    app.stage === 'withdrawn' ||
                    app.stage === 'offered' ||
                    app.stage === 'rejected';
                  return (
                    <tr
                      key={app.applicationId}
                      className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors"
                    >
                      <td className="py-2.5 px-4 font-medium">{app.studentName}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums">{app.rollNumber}</td>
                      <td className="py-2.5 px-4">{app.branch}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {app.cgpa.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="font-medium">{app.companyName}</span>
                        <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant block text-label-sm">
                          {app.roleTitle}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={
                            app.eligibilityPassed
                              ? 'text-success dark:text-emerald-400 font-medium'
                              : 'text-light-error dark:text-dark-error font-medium'
                          }
                        >
                          {app.eligibilityPassed ? 'Verified' : 'Failed'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          aria-label={`Stage for ${app.studentName}`}
                          value={app.stage}
                          disabled={isTerminal}
                          onChange={(e) =>
                            void onUpdateApplicationStage(
                              app.applicationId,
                              e.target.value as ApplicationStage,
                            )
                          }
                          className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-2.5 py-1 text-label-sm capitalize disabled:opacity-60 focus:border-light-primary outline-none"
                        >
                          <option value="applied">Applied</option>
                          <option value="shortlisted">Shortlisted</option>
                          <option value="interviewing">Interviewing</option>
                          <option value="offered">Offered</option>
                          <option value="rejected">Rejected</option>
                          {app.stage === 'withdrawn' && <option value="withdrawn">Withdrawn</option>}
                        </select>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
