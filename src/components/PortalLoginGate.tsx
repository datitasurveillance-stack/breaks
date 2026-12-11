import React, { useState } from 'react';
import {
  ShieldCheck,
  Users,
  Eye,
  ArrowRight,
  Lock,
  Building2,
  Clock,
  FileSpreadsheet,
  AlertCircle,
} from 'lucide-react';
import type { PortalType, UserAccount } from '../types/workforce.ts';
import { logOut, signInWithGoogle } from '../lib/firebase.ts';

interface PortalLoginGateProps {
  selectedPortal: PortalType;
  onSelectPortal: (portal: PortalType) => void;
  account: UserAccount | null;
  portalError: string | null;
  onClearError: () => void;
  onSwitchPortalAfterLogin: (portal: PortalType) => void;
}

export const PortalLoginGate: React.FC<PortalLoginGateProps> = ({
  selectedPortal,
  onSelectPortal,
  account,
  portalError,
  onClearError,
  onSwitchPortalAfterLogin,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    onClearError();
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const msg =
        code === 'auth/unauthorized-domain'
          ? `This domain (${window.location.hostname}) is not authorized for Google Sign-In. Add it in Firebase Console → Authentication → Settings → Authorized domains.`
          : err instanceof Error
            ? err.message
            : 'Unable to complete sign-in.';
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  const isAdminPortal = selectedPortal === 'admin_portal';
  const isManagerPortal = selectedPortal === 'manager_portal';
  const isViewerPortal = selectedPortal === 'viewer_portal';

  const getPreferredPortalForAccount = (acc: UserAccount): PortalType => {
    if (acc.portalAccess === 'viewer_portal' || acc.role === 'viewer') return 'viewer_portal';
    if (acc.portalAccess === 'manager_portal' || acc.role === 'manager') return 'manager_portal';
    return 'admin_portal';
  };

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col justify-between">
      <header className="border-b border-slate-800 bg-[#0E1422] px-8 py-4 flex items-center justify-between gap-8">
        <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          BreakPulse Workforce
        </span>
        <div className="flex items-center gap-6 text-sm text-slate-400">
          <span className="whitespace-nowrap">Break Timing &amp; Shift Operations</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6 md:p-12">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 bg-[#111827] border border-slate-800 rounded-xl overflow-hidden shadow-2xl">
          {/* Left Context Column */}
          <div className="lg:col-span-5 bg-[#0B111E] border-b lg:border-b-0 lg:border-r border-slate-800 text-slate-100 p-8 md:p-10 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold tracking-wide text-teal-400 mb-3">
                Role-Separated Portal Access
              </p>
              <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-white mb-4 [text-wrap:balance]">
                Dedicated sign-in portals for Admins, Managers, and Viewers
              </h1>
              <p className="text-sm text-slate-400 leading-relaxed mb-8">
                Calculate employee break durations from text logs or MS SQL Server, enforce configurable 90m/30m break schedules, inspect late break returns date-wise, and export audit-ready PDF reports.
              </p>

              <div className="space-y-4 border-t border-slate-800 pt-6 text-sm">
                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-sky-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-medium text-white">Precision Break Punch Engine</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Tracks daily Break Out &amp; Break In punches, Late Break Returns, and shift cycles.
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <FileSpreadsheet className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-medium text-white">Text File &amp; MS SQL Server Sync</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Ingest CSV, TSV, pipe-delimited logs, or query MS SQL Server tables directly.
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Building2 className="w-4 h-4 text-violet-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-medium text-white">Read-Only Viewer Dashboard</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Viewer accounts open straight into a clean, read-only Break Punches Dashboard.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-8 mt-8 border-t border-slate-800 text-xs text-slate-500">
              Verified identity and role enforcement enabled.
            </div>
          </div>

          {/* Right Separate Login Selector & Auth Gate */}
          <div className="lg:col-span-7 p-8 md:p-10 flex flex-col justify-center">
            <div className="mb-6">
              <h2 className="font-display text-xl font-semibold text-white mb-1">
                Select Login Portal
              </h2>
              <p className="text-sm text-slate-400">
                Choose your operational portal before signing in.
              </p>
            </div>

            {/* 3-Portal Switcher */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 bg-[#0B111E] border border-slate-800 rounded-lg mb-8">
              <button
                type="button"
                onClick={() => {
                  onSelectPortal('admin_portal');
                  onClearError();
                  setAuthError(null);
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isAdminPortal
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                    : 'text-slate-400 border border-transparent hover:text-slate-200'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Admin Portal
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectPortal('manager_portal');
                  onClearError();
                  setAuthError(null);
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isManagerPortal
                    ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
                    : 'text-slate-400 border border-transparent hover:text-slate-200'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                Manager Portal
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectPortal('viewer_portal');
                  onClearError();
                  setAuthError(null);
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isViewerPortal
                    ? 'bg-violet-500/20 text-violet-300 border border-violet-500/40'
                    : 'text-slate-400 border border-transparent hover:text-slate-200'
                }`}
              >
                <Eye className="w-4 h-4 shrink-0" />
                Viewer Portal
              </button>
            </div>

            {/* Portal Specific Info Box */}
            <div className="border border-slate-800 rounded-lg p-5 mb-6 bg-[#161F30]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-semibold text-white">
                  {isAdminPortal
                    ? 'Executive Admin Console'
                    : isManagerPortal
                      ? 'Department Manager Portal'
                      : 'Viewer Dashboard (Read-Only)'}
                </span>
                <span
                  className={`text-xs font-mono ${
                    isAdminPortal
                      ? 'text-sky-400'
                      : isManagerPortal
                        ? 'text-teal-400'
                        : 'text-violet-400'
                  }`}
                >
                  {isAdminPortal
                    ? 'Scope: Global & RBAC'
                    : isManagerPortal
                      ? 'Scope: Assigned Departments'
                      : 'Scope: Dashboard Only'}
                </span>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                {isAdminPortal
                  ? 'Full access to break limit configuration, optional overtime alert activation, user/viewer role management, analytics, sample exports, and SQL/text ingestion.'
                  : isManagerPortal
                    ? 'Access department-scoped employee break timelines, individual employee panels, periodic punctuality reports, and operational PDF exports.'
                    : 'Dashboard-only read-only view showing daily break punches, date-wise attendance lookup, and late break return highlights with all admin/edit tools hidden.'}
              </p>
            </div>

            {/* Pending / Portal Access Restriction States */}
            {account && account.role === 'pending' && (
              <div className="border border-amber-500/30 bg-amber-500/10 rounded-lg p-4 mb-6 text-sm text-amber-200">
                <div className="font-semibold mb-1">Account Pending Role Assignment</div>
                <p className="text-amber-300/90 mb-3">
                  Signed in as <span className="font-mono text-white">{account.email}</span>. Ask an Administrator to assign your Admin, Manager, or Viewer role in User Role Management, then refresh.
                </p>
                <button
                  type="button"
                  onClick={() => void logOut()}
                  className="px-3 py-1.5 text-xs font-medium bg-[#111827] border border-amber-500/40 rounded-md text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                >
                  Sign Out &amp; Switch Account
                </button>
              </div>
            )}

            {account && account.status === 'suspended' && (
              <div className="border border-rose-500/30 bg-rose-500/10 rounded-lg p-4 mb-6 text-sm text-rose-200">
                <div className="font-semibold mb-1">Account Suspended</div>
                <p className="text-rose-300/90 mb-3">
                  Access for <span className="font-mono text-white">{account.email}</span> has been suspended by an Administrator.
                </p>
                <button
                  type="button"
                  onClick={() => void logOut()}
                  className="px-3 py-1.5 text-xs font-medium bg-[#111827] border border-rose-500/40 rounded-md text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            )}

            {(portalError || authError) && (
              <div className="border border-rose-500/30 bg-rose-500/10 rounded-lg p-4 mb-6 flex items-start gap-3 text-sm text-rose-200">
                <AlertCircle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
                <div className="flex-1">
                  <p>{portalError || authError}</p>
                  {account && account.role !== 'pending' && account.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => onSwitchPortalAfterLogin(getPreferredPortalForAccount(account))}
                      className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-400 hover:underline cursor-pointer"
                    >
                      Enter{' '}
                      {getPreferredPortalForAccount(account) === 'viewer_portal'
                        ? 'Viewer Dashboard'
                        : getPreferredPortalForAccount(account) === 'manager_portal'
                          ? 'Department Manager Portal'
                          : 'Executive Admin Console'}{' '}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {!account ? (
              <button
                type="button"
                disabled={signingIn}
                onClick={handleSignIn}
                className={`w-full flex items-center justify-center gap-2.5 py-3 px-5 rounded-lg text-sm font-semibold text-slate-950 transition-colors cursor-pointer disabled:opacity-60 ${
                  isAdminPortal
                    ? 'bg-sky-400 hover:bg-sky-300'
                    : isManagerPortal
                      ? 'bg-teal-400 hover:bg-teal-300'
                      : 'bg-violet-400 hover:bg-violet-300'
                }`}
              >
                <Lock className="w-4 h-4 shrink-0" />
                {signingIn
                  ? 'Verifying Credentials...'
                  : isAdminPortal
                    ? 'Sign In to Admin Portal'
                    : isManagerPortal
                      ? 'Sign In to Manager Portal'
                      : 'Sign In to Viewer Dashboard'}
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-400 font-mono">
                  Session: {account.email}
                </span>
                <button
                  type="button"
                  onClick={() => void logOut()}
                  className="text-xs font-medium text-slate-300 hover:text-white underline cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
