import { useState } from 'react';
import type { PlacementDrive, PortalRole, UserAccount } from '../types';

interface AdminPortalProps {
  activeTab: string;
  users: UserAccount[];
  drives: PlacementDrive[];
  currentUserEmail: string;
  onUpdateUserRole: (uid: string, email: string, newRole: PortalRole) => Promise<void>;
  onDeleteDrive: (driveId: string) => Promise<void>;
  onSeedSampleDrives?: () => Promise<void>;
}

export function AdminPortal({
  activeTab,
  users,
  drives,
  currentUserEmail,
  onUpdateUserRole,
  onDeleteDrive,
  onSeedSampleDrives,
}: AdminPortalProps) {
  const [search, setSearch] = useState('');
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${u.displayName} ${u.email} ${u.role} ${u.department}`.toLowerCase().includes(q);
  });

  if (activeTab === 'access') {
    return (
      <>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg">Role-Based Access Control</h1>
            <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Provision Student, TPO, and Administrator privileges across Placement Bridge portals.
            </p>
          </div>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, role..."
            className="w-64 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 py-2 text-body-md focus:border-light-primary outline-none"
          />
        </div>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low">
            <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Students
            </span>
            <p className="font-headline text-headline-lg font-mono tabular-nums mt-1">
              {users.filter((u) => u.role === 'student').length}
            </p>
          </div>
          <div className="p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low">
            <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Placement Officers (TPO)
            </span>
            <p className="font-headline text-headline-lg font-mono tabular-nums mt-1">
              {users.filter((u) => u.role === 'tpo').length}
            </p>
          </div>
          <div className="p-5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low">
            <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              System Administrators
            </span>
            <p className="font-headline text-headline-lg font-mono tabular-nums mt-1">
              {users.filter((u) => u.role === 'admin').length}
            </p>
          </div>
        </section>

        <div className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface-container-low dark:bg-dark-surface-container">
                  <th className="py-3 px-5">User</th>
                  <th className="py-3 px-5">Email</th>
                  <th className="py-3 px-5">Department</th>
                  <th className="py-3 px-5">Assigned Portal Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant text-body-md">
                {filteredUsers.map((user) => {
                  const isSelf = user.email.toLowerCase() === currentUserEmail.toLowerCase();
                  return (
                    <tr
                      key={user.uid}
                      className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors"
                    >
                      <td className="py-3 px-5 font-medium">{user.displayName}</td>
                      <td className="py-3 px-5 font-mono text-mono-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {user.email}
                      </td>
                      <td className="py-3 px-5">{user.department || 'General'}</td>
                      <td className="py-3 px-5">
                        <select
                          aria-label={`Role for ${user.displayName}`}
                          value={user.role}
                          disabled={isSelf || updatingUid === user.uid}
                          onChange={async (e) => {
                            setUpdatingUid(user.uid);
                            try {
                              await onUpdateUserRole(
                                user.uid,
                                user.email,
                                e.target.value as PortalRole,
                              );
                            } finally {
                              setUpdatingUid(null);
                            }
                          }}
                          className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-2.5 py-1 text-label-sm capitalize disabled:opacity-60 focus:border-light-primary outline-none"
                        >
                          <option value="student">Student</option>
                          <option value="tpo">TPO</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </>
    );
  }

  // Tab 2: Institutional Drives Governance
  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg">Institutional Drive Governance</h1>
          <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Audit verified company criteria, rule-engine cutoffs, and archive outdated drives.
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

      <div className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface-container-low dark:bg-dark-surface-container">
                <th className="py-3 px-5">Company &amp; Role</th>
                <th className="py-3 px-5 text-right">CTC (LPA)</th>
                <th className="py-3 px-5 text-right">Min CGPA</th>
                <th className="py-3 px-5">Branches</th>
                <th className="py-3 px-5">Status</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant text-body-md">
              {drives.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 px-5 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    No placement drives recorded yet.
                  </td>
                </tr>
              ) : (
                drives.map((d) => (
                  <tr
                    key={d.driveId}
                    className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors"
                  >
                    <td className="py-3 px-5">
                      <span className="font-medium">{d.companyName}</span>
                      <span className="block text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {d.roleTitle}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums">
                      {d.ctcLpa.toFixed(1)}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums">
                      {d.minCgpa.toFixed(1)}
                    </td>
                    <td className="py-3 px-5">{d.allowedBranches.join(' · ')}</td>
                    <td className="py-3 px-5 capitalize">{d.status}</td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => void onDeleteDrive(d.driveId)}
                        className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-error dark:text-dark-error hover:bg-light-error-container dark:hover:bg-dark-error-container whitespace-nowrap"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
