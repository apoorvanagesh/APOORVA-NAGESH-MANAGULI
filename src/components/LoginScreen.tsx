import { useState, type FormEvent } from 'react';
import type { EngineeringBranch, PortalRole } from '../types';

interface LoginScreenProps {
  selectedRole: PortalRole;
  onSelectRole: (role: PortalRole) => void;
  onGoogleSignIn: (roleHint: PortalRole) => Promise<void>;
  onPortalSignIn: (payload: {
    role: PortalRole;
    email: string;
    keepSignedIn: boolean;
    fullName?: string;
    rollNumber?: string;
    branch?: EngineeringBranch;
    cgpa?: number;
  }) => void;
  authLoading: boolean;
  authError: string | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

const ROLE_PLACEHOLDERS: Record<PortalRole, string> = {
  student: 'arjun.mehta@college.edu',
  tpo: 'tpo.placements@college.edu',
  admin: 'admin.sys@college.edu',
};

export function LoginScreen({
  selectedRole,
  onSelectRole,
  onGoogleSignIn,
  onPortalSignIn,
  authLoading,
  authError,
  darkMode,
  onToggleDarkMode,
}: LoginScreenProps) {
  const [mode, setMode] = useState<'signin' | 'register' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);

  // Student registration fields
  const [fullName, setFullName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [branch, setBranch] = useState<EngineeringBranch>('CSE');
  const [cgpa, setCgpa] = useState('8.2');

  // Inline forgot-password feedback
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (mode === 'forgot') {
      if (!email.trim() || !email.includes('@')) {
        setLocalError('Enter a valid institutional email address.');
        return;
      }
      setResetSentTo(email.trim());
      return;
    }

    if (mode === 'register') {
      const parsedCgpa = Number.parseFloat(cgpa);
      if (!fullName.trim() || !rollNumber.trim() || !email.trim()) {
        setLocalError('Complete all student registration fields.');
        return;
      }
      if (Number.isNaN(parsedCgpa) || parsedCgpa < 0 || parsedCgpa > 10) {
        setLocalError('CGPA must be between 0.00 and 10.00.');
        return;
      }
      onPortalSignIn({
        role: 'student',
        email: email.trim(),
        keepSignedIn,
        fullName: fullName.trim(),
        rollNumber: rollNumber.trim().toUpperCase(),
        branch,
        cgpa: parsedCgpa,
      });
      return;
    }

    const effectiveEmail = email.trim() || ROLE_PLACEHOLDERS[selectedRole];
    if (!effectiveEmail.includes('@')) {
      setLocalError('Enter a valid institutional email address.');
      return;
    }
    onPortalSignIn({
      role: selectedRole,
      email: effectiveEmail,
      keepSignedIn,
    });
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Left Institutional Brand Panel */}
      <aside className="lg:col-span-5 bg-light-primary text-light-on-primary p-10 lg:p-14 flex flex-col justify-between lg:min-h-screen">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded bg-light-primary-container flex items-center justify-center border border-light-on-primary-container/30 shrink-0">
            <span className="material-symbols-outlined text-light-on-primary text-[22px]" aria-hidden="true">
              school
            </span>
          </div>
          <div>
            <p className="font-headline text-title-lg text-light-on-primary">Placement Bridge</p>
            <p className="text-label-sm text-light-on-primary-container">Intelligence System</p>
          </div>
        </div>

        <div className="flex flex-col gap-6 max-w-md my-12">
          <h1 className="font-headline text-[28px] leading-[34px] lg:text-display-lg text-light-on-primary text-balance">
            Data-driven campus placement readiness.
          </h1>
          <p className="text-body-lg text-light-on-primary/85 text-pretty">
            Connect students, Training &amp; Placement Officers, and administrators with transparent
            eligibility checks, skill-gap diagnostics, and AI-guided interview preparation.
          </p>

          <div className="grid grid-cols-1 gap-4 pt-4 border-t border-light-on-primary/20">
            <div className="flex items-start gap-3">
              <span
                className="material-symbols-outlined text-light-on-primary-container text-[20px] mt-0.5 shrink-0"
                aria-hidden="true"
              >
                verified_user
              </span>
              <div>
                <p className="text-label-lg text-light-on-primary">Rule-Based Eligibility Engine</p>
                <p className="text-body-md text-light-on-primary/80">
                  Instant CGPA, branch, and backlog verification against verified company criteria.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span
                className="material-symbols-outlined text-light-on-primary-container text-[20px] mt-0.5 shrink-0"
                aria-hidden="true"
              >
                psychology
              </span>
              <div>
                <p className="text-label-lg text-light-on-primary">
                  Gemini AI Mock Interviews &amp; Resume Scoring
                </p>
                <p className="text-body-md text-light-on-primary/80">
                  Structured feedback on technical depth, clarity, and missing keywords.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-label-sm text-light-on-primary/75">
          Role-based access control · Student, TPO &amp; Admin Portals
        </p>
      </aside>

      {/* Right Sign-In Form Surface */}
      <main className="lg:col-span-7 relative flex items-center justify-center p-8 lg:p-16 bg-light-surface dark:bg-dark-surface">
        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="absolute top-6 right-6 inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface text-label-sm transition-colors duration-120 whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {darkMode ? 'light_mode' : 'dark_mode'}
          </span>
          <span>{darkMode ? 'Light' : 'Dark'}</span>
        </button>

        <div className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-8 flex flex-col gap-6">
          <header className="flex flex-col gap-1.5">
            <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              {mode === 'signin' && 'Sign in to your portal'}
              {mode === 'register' && 'Create student account'}
              {mode === 'forgot' && 'Reset portal password'}
            </h2>
            <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {mode === 'signin' && 'Enter your institutional credentials to continue.'}
              {mode === 'register' &&
                'Register your engineering profile for automated eligibility checks.'}
              {mode === 'forgot' &&
                'Enter your institutional email to receive a password reset link.'}
            </p>
          </header>

          {mode === 'signin' && (
            <div
              className="grid grid-cols-3 gap-2 p-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
              role="tablist"
              aria-label="Portal role"
            >
              {(['student', 'tpo', 'admin'] as PortalRole[]).map((role) => {
                const active = selectedRole === role;
                const label = role === 'tpo' ? 'TPO' : role === 'admin' ? 'Admin' : 'Student';
                return (
                  <button
                    key={role}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      onSelectRole(role);
                      setLocalError(null);
                    }}
                    className={`py-2 px-3 rounded font-label text-label-sm transition-colors duration-120 whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary border border-light-outline-variant dark:border-dark-outline-variant'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface border border-transparent'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {(authError || localError) && (
            <div
              role="alert"
              className="p-3 rounded border border-light-error/30 dark:border-dark-error/40 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container text-body-md flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0" aria-hidden="true">
                error
              </span>
              <span>{localError ?? authError}</span>
            </div>
          )}

          {mode === 'forgot' && resetSentTo && (
            <div className="p-3 rounded border border-success/30 bg-success-container text-on-success-container text-body-md flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0" aria-hidden="true">
                check_circle
              </span>
              <span>
                Recovery instructions prepared for <strong>{resetSentTo}</strong>. Use Institutional
                Google SSO below for immediate passwordless sign-in.
              </span>
            </div>
          )}

          <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Full Name
                  </span>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Arjun Mehta"
                    className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3.5 py-2.5 text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/20 outline-none transition-colors duration-120"
                  />
                </label>

                <div className="grid grid-cols-3 gap-3">
                  <label className="col-span-1 flex flex-col gap-1.5">
                    <span className="text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      Roll No
                    </span>
                    <input
                      type="text"
                      required
                      value={rollNumber}
                      onChange={(e) => setRollNumber(e.target.value)}
                      placeholder="22CSE104"
                      className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 py-2.5 text-body-md font-mono text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline focus:border-light-primary outline-none"
                    />
                  </label>
                  <label className="col-span-1 flex flex-col gap-1.5">
                    <span className="text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      Branch
                    </span>
                    <select
                      value={branch}
                      onChange={(e) => setBranch(e.target.value as EngineeringBranch)}
                      className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-2.5 py-2.5 text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary outline-none"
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
                  <label className="col-span-1 flex flex-col gap-1.5">
                    <span className="text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      CGPA
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="10"
                      required
                      value={cgpa}
                      onChange={(e) => setCgpa(e.target.value)}
                      className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 py-2.5 text-body-md font-mono tabular-nums text-light-on-surface dark:text-dark-on-surface focus:border-light-primary outline-none"
                    />
                  </label>
                </div>
              </>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg text-light-on-surface dark:text-dark-on-surface">
                Email Address
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={ROLE_PLACEHOLDERS[selectedRole]}
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3.5 py-2.5 text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/20 outline-none transition-colors duration-120"
              />
            </label>

            {mode !== 'forgot' && (
              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Password
                  </span>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setResetSentTo(null);
                        setLocalError(null);
                      }}
                      className="text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative flex items-center">
                  <input
                    id="password-input"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3.5 py-2.5 pr-11 text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/20 outline-none transition-colors duration-120"
                  />
                  <button
                    type="button"
                    aria-label="Toggle password visibility"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </label>
            )}

            {mode === 'signin' && (
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepSignedIn}
                    onChange={(e) => setKeepSignedIn(e.target.checked)}
                    className="rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary focus:ring-light-primary"
                  />
                  <span className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Keep me signed in
                  </span>
                </label>
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-120 disabled:opacity-60 whitespace-nowrap"
            >
              <span>
                {mode === 'signin' && 'Sign In to Portal'}
                {mode === 'register' && 'Create Student Account'}
                {mode === 'forgot' && 'Send Reset Link'}
              </span>
            </button>
          </form>

          {mode !== 'forgot' && (
            <>
              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-light-outline-variant dark:bg-dark-outline-variant" />
                <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  or
                </span>
                <div className="h-px flex-1 bg-light-outline-variant dark:bg-dark-outline-variant" />
              </div>

              <button
                type="button"
                disabled={authLoading}
                onClick={() => void onGoogleSignIn(mode === 'register' ? 'student' : selectedRole)}
                className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-lg hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-120 disabled:opacity-60 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  verified_user
                </span>
                <span>{authLoading ? 'Connecting...' : 'Continue with Google SSO'}</span>
              </button>
            </>
          )}

          <footer className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2 text-center">
            {mode === 'signin' ? (
              <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                New engineering student?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    onSelectRole('student');
                    setLocalError(null);
                  }}
                  className="text-light-primary dark:text-dark-primary font-label font-semibold hover:underline"
                >
                  Create Student Account
                </button>
              </p>
            ) : (
              <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Already registered?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setLocalError(null);
                  }}
                  className="text-light-primary dark:text-dark-primary font-label font-semibold hover:underline"
                >
                  Back to Sign In
                </button>
              </p>
            )}
            <p className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Admin &amp; TPO accounts are provisioned securely by system administrators.
            </p>
          </footer>
        </div>
      </main>
    </div>
  );
}
