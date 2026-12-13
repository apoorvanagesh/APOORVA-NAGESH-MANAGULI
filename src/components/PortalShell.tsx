import type { ReactNode } from 'react';
import type { PortalRole } from '../types';

export interface NavItem {
  id: string;
  label: string;
  icon: string;
}

interface PortalShellProps {
  role: PortalRole;
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  navItems: NavItem[];
  userName: string;
  userEmail: string;
  isCloudSynced: boolean;
  onConnectGoogle: () => Promise<void>;
  onSwitchSandboxRole?: (role: PortalRole) => void;
  onSignOut: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  children: ReactNode;
}

const ROLE_LABELS: Record<PortalRole, string> = {
  student: 'Student Portal',
  tpo: 'TPO Portal',
  admin: 'Admin Portal',
};

export function PortalShell({
  role,
  activeTab,
  onSelectTab,
  navItems,
  userName,
  userEmail,
  isCloudSynced,
  onConnectGoogle,
  onSwitchSandboxRole,
  onSignOut,
  darkMode,
  onToggleDarkMode,
  children,
}: PortalShellProps) {
  const activeNav = navItems.find((item) => item.id === activeTab) ?? navItems[0];

  return (
    <div className="min-h-screen flex bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Sidebar (260px) */}
      <aside className="w-[260px] shrink-0 hidden md:flex flex-col justify-between border-r border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <div className="flex flex-col">
          {/* Brand */}
          <div className="h-16 px-5 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                school
              </span>
            </div>
            <div className="min-w-0">
              <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                Placement Bridge
              </p>
              <p className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {ROLE_LABELS[role]}
              </p>
            </div>
          </div>

          {/* Navigation */}
          <nav className="p-3 flex flex-col gap-1" aria-label="Portal navigation">
            {navItems.map((item) => {
              const active = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded text-left text-body-md font-medium transition-colors duration-120 whitespace-nowrap ${
                    active
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[19px] shrink-0" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {!isCloudSynced && onSwitchSandboxRole && (
            <div className="mx-3 mt-3 p-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container flex flex-col gap-2">
              <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Workspace Role Switcher
              </span>
              <div className="grid grid-cols-3 gap-1">
                {(['student', 'tpo', 'admin'] as PortalRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onSwitchSandboxRole(r)}
                    className={`py-1.5 px-2 rounded text-label-sm transition-colors duration-120 whitespace-nowrap ${
                      role === r
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high'
                    }`}
                  >
                    {r === 'tpo' ? 'TPO' : r === 'admin' ? 'Admin' : 'Student'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Account Footer */}
        <div className="p-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
          <div className="min-w-0">
            <p className="text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
              {userName}
            </p>
            <p className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {userEmail}
            </p>
          </div>

          {!isCloudSynced && (
            <button
              type="button"
              onClick={() => void onConnectGoogle()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-primary dark:text-dark-primary text-label-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                cloud_sync
              </span>
              <span>Connect Google SSO</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container text-label-sm transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              logout
            </span>
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 px-4 md:px-8 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 text-body-md min-w-0">
            <span className="font-headline font-semibold text-light-on-surface dark:text-dark-on-surface whitespace-nowrap md:hidden">
              Placement Bridge
            </span>
            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant hidden md:inline whitespace-nowrap">
              Placement Bridge
            </span>
            <span className="text-light-outline dark:text-dark-outline hidden md:inline">/</span>
            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant hidden md:inline whitespace-nowrap">
              {ROLE_LABELS[role]}
            </span>
            <span className="text-light-outline dark:text-dark-outline hidden sm:inline">/</span>
            <span className="font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
              {activeNav?.label}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
              {isCloudSynced ? 'Firestore Cloud Sync' : 'Local Workspace'}
            </span>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface text-label-sm transition-colors whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                {darkMode ? 'light_mode' : 'dark_mode'}
              </span>
              <span className="hidden sm:inline">{darkMode ? 'Light' : 'Dark'}</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="md:hidden inline-flex items-center gap-1 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-sm whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </div>
        </header>

        {/* Mobile Tab Strip */}
        <div className="md:hidden flex items-center gap-1 px-4 py-2 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-x-auto">
          {navItems.map((item) => {
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`px-3 py-1.5 rounded text-label-sm whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Viewport Body */}
        <main className="flex-1 p-5 md:p-8 overflow-y-auto">
          <div className="max-w-[1180px] mx-auto flex flex-col gap-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
