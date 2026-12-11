import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  LayoutDashboard,
  Users,
  Bell,
  Upload,
  Sliders,
  ShieldCheck,
  LogOut,
  ArrowLeftRight,
  Menu,
  X,
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import { auth, logOut } from './lib/firebase.ts';
import {
  DEFAULT_GLOBAL_SETTINGS,
  type BreakPolicy,
  type BreakRecord,
  type EmployeeDaySummary,
  type EmployeeProfile,
  type GlobalBreakSettings,
  type OvertimeAlert,
  type PortalType,
  type UserAccount,
} from './types/workforce.ts';
import { calculateBreakSummaries } from './lib/breakCalculator.ts';
import {
  ensureUserAccount,
  recordPortalSession,
  seedThirtyDayCasinoDemo,
  setOvertimeAlertsEnabled,
  subscribeAlerts,
  subscribeBreakPolicies,
  subscribeBreakRecords,
  subscribeEmployees,
  subscribeGlobalSettings,
} from './lib/workforceService.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { PortalLoginGate } from './components/PortalLoginGate.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { EmployeesDirectoryView } from './components/EmployeesDirectoryView.tsx';
import { AlertsPanelView } from './components/AlertsPanelView.tsx';
import { DataIngestionView } from './components/DataIngestionView.tsx';
import { BreakSettingsView } from './components/BreakSettingsView.tsx';
import { UserRoleManagementView } from './components/UserRoleManagementView.tsx';
import { EmployeePanelDrawer } from './components/EmployeePanelDrawer.tsx';
import { PeriodicReportsView } from './components/PeriodicReportsView.tsx';
import { BreakSkeletonView } from './components/BreakSkeletonView.tsx';

type NavTab =
  | 'dashboard'
  | 'skeleton'
  | 'reports'
  | 'employees'
  | 'alerts'
  | 'ingest'
  | 'settings'
  | 'roles';

function canAccessPortal(acc: UserAccount, portal: PortalType): boolean {
  if (acc.portalAccess === 'all') return true;
  if (acc.portalAccess === 'both') {
    return (
      portal === 'admin_portal' ||
      portal === 'manager_portal' ||
      (acc.role === 'admin' && portal === 'viewer_portal')
    );
  }
  return acc.portalAccess === portal;
}

function WorkforceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [selectedPortal, setSelectedPortal] = useState<PortalType>('admin_portal');
  const [portalAuthorized, setPortalAuthorized] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<Omit<GlobalBreakSettings, 'updatedBy'>>(
    DEFAULT_GLOBAL_SETTINGS,
  );
  const [policies, setPolicies] = useState<BreakPolicy[]>([]);
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [records, setRecords] = useState<BreakRecord[]>([]);
  const [alerts, setAlerts] = useState<OvertimeAlert[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [selectedSummaryKey, setSelectedSummaryKey] = useState<string | null>(null);
  const [fallbackSummary, setFallbackSummary] = useState<EmployeeDaySummary | null>(null);
  const [realtimeToast, setRealtimeToast] = useState<OvertimeAlert | null>(null);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [togglingOvertimeAlerts, setTogglingOvertimeAlerts] = useState(false);
  const [demoNotice, setDemoNotice] = useState<string | null>(null);
  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const initialAlertsLoadedRef = useRef(false);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setAccount(null);
        setPortalAuthorized(false);
        setAuthReady(true);
        return;
      }

      try {
        const acc = await ensureUserAccount(user, selectedPortal);
        setAccount(acc);

        if (acc.role === 'pending' || acc.status !== 'active') {
          setPortalAuthorized(false);
        } else {
          const canEnter = canAccessPortal(acc, selectedPortal);
          if (!canEnter) {
            setPortalAuthorized(false);
            setPortalError(
              `Your account is authorized for the ${
                acc.portalAccess === 'viewer_portal'
                  ? 'Viewer Dashboard'
                  : acc.portalAccess === 'manager_portal'
                    ? 'Department Manager Portal'
                    : 'Executive Admin Portal'
              }. Switch portals below to enter.`,
            );
            await recordPortalSession(acc.uid, acc.email, selectedPortal, acc.role, 'access_denied');
          } else {
            setPortalAuthorized(true);
            setPortalError(null);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [selectedPortal]);

  // Firestore real-time subscriptions once authorized
  useEffect(() => {
    if (!authReady || !firebaseUser || !account || !portalAuthorized) {
      return;
    }

    setDataLoading(true);
    const unsubSettings = subscribeGlobalSettings(setSettings);
    const unsubPolicies = subscribeBreakPolicies(setPolicies);
    const unsubEmployees = subscribeEmployees(account, setEmployees);
    const unsubRecords = subscribeBreakRecords(account, (recs) => {
      setRecords(recs);
      setDataLoading(false);
    });
    const unsubAlerts = subscribeAlerts(account, (incomingAlerts) => {
      setAlerts(incomingAlerts);

      if (!initialAlertsLoadedRef.current) {
        incomingAlerts.forEach((a) => seenAlertIdsRef.current.add(a.id));
        initialAlertsLoadedRef.current = true;
      } else {
        const newestActive = incomingAlerts.find(
          (a) => a.status === 'active' && !seenAlertIdsRef.current.has(a.id),
        );
        if (newestActive) {
          seenAlertIdsRef.current.add(newestActive.id);
          setRealtimeToast(newestActive);
        }
        incomingAlerts.forEach((a) => seenAlertIdsRef.current.add(a.id));
      }
    });

    return () => {
      unsubSettings();
      unsubPolicies();
      unsubEmployees();
      unsubRecords();
      unsubAlerts();
    };
  }, [authReady, firebaseUser, account, portalAuthorized]);

  // Reset active tab when Overtime Alerts are deactivated or when entering Viewer Mode
  useEffect(() => {
    if (selectedPortal === 'viewer_portal' || account?.role === 'viewer') {
      if (activeTab !== 'dashboard') setActiveTab('dashboard');
      return;
    }
    if (!settings.overtimeAlertsEnabled && activeTab === 'alerts') {
      setActiveTab('dashboard');
    }
  }, [settings.overtimeAlertsEnabled, activeTab, selectedPortal, account?.role]);

  const summaries = useMemo(
    () => calculateBreakSummaries(records, settings, policies, employees),
    [records, settings, policies, employees],
  );

  const selectedSummary = useMemo(() => {
    if (!selectedSummaryKey) return null;
    return summaries.find((s) => s.key === selectedSummaryKey) ?? fallbackSummary;
  }, [summaries, selectedSummaryKey, fallbackSummary]);

  const availableDepartments = useMemo(
    () => Array.from(new Set([...employees.map((e) => e.department), ...records.map((r) => r.department)])),
    [employees, records],
  );

  const activeAlertsCount = alerts.filter((a) => a.status === 'active').length;

  const handlePortalSwitch = async (nextPortal: PortalType) => {
    if (!account) return;
    setSelectedPortal(nextPortal);
    if (canAccessPortal(account, nextPortal)) {
      setPortalError(null);
      setPortalAuthorized(true);
      await recordPortalSession(account.uid, account.email, nextPortal, account.role, 'portal_switch');
      if (nextPortal === 'viewer_portal') {
        setActiveTab('dashboard');
      } else if (nextPortal === 'manager_portal' && activeTab === 'roles') {
        setActiveTab('dashboard');
      }
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#090D16] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-300">Loading workspace credentials...</div>
      </div>
    );
  }

  if (!firebaseUser || !account || !portalAuthorized) {
    return (
      <PortalLoginGate
        selectedPortal={selectedPortal}
        onSelectPortal={setSelectedPortal}
        account={account}
        portalError={portalError}
        onClearError={() => setPortalError(null)}
        onSwitchPortalAfterLogin={(portal) => void handlePortalSwitch(portal)}
      />
    );
  }

  const isViewerMode = selectedPortal === 'viewer_portal' || account.role === 'viewer';
  const isAdminPortalActive = selectedPortal === 'admin_portal' && account.role === 'admin';
  const overtimeAlertsActive = Boolean(settings.overtimeAlertsEnabled);

  const handleSeedDemo = async () => {
    setSeedingDemo(true);
    setDemoNotice(null);
    try {
      const res = await seedThirtyDayCasinoDemo(
        account.uid,
        account.role === 'admin',
        records,
        employees,
        alerts,
        settings,
      );
      if (res.rowsWritten > 0) {
        setDemoNotice(
          `Reloaded 30 demo employees (30 days) without deleting existing data (${res.rowsWritten} missing punch segments synced${
            overtimeAlertsActive ? `, ${res.alertsCreated} alerts dispatched` : ''
          }).`,
        );
      } else {
        setDemoNotice(
          `All 30 demo employees across 30 days are already loaded and preserved (${records.length} existing punch records kept intact).`,
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to load demo employees.';
      setDemoNotice(`Error loading demo data: ${msg}`);
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleToggleOvertimeAlerts = async (enabled: boolean) => {
    if (account.role !== 'admin') return;
    setTogglingOvertimeAlerts(true);
    setDemoNotice(null);
    try {
      await setOvertimeAlertsEnabled(account.uid, settings, enabled);
      setDemoNotice(
        enabled
          ? 'Overtime Alerts ACTIVATED across Admin and Manager portals.'
          : 'Overtime Alerts DEACTIVATED and hidden from dashboards.',
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to update overtime alert setting.';
      setDemoNotice(`Error updating alert setting: ${msg}`);
    } finally {
      setTogglingOvertimeAlerts(false);
    }
  };

  // Dedicated Dashboard-Only Layout for Viewer Portal / Viewer Role
  if (isViewerMode) {
    return (
      <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col">
        <header className="bg-[#0E1422] border-b border-slate-800 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Eye className="w-5 h-5 text-violet-400 shrink-0" />
            <div>
              <div className="font-display text-base font-bold tracking-tight text-white">
                BreakPulse Workforce
              </div>
              <div className="text-xs text-violet-300 font-medium">
                Viewer Dashboard (Read-Only)
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-right hidden sm:block">
              <div className="text-xs font-medium text-slate-100">{account.displayName}</div>
              <div className="text-[11px] font-mono text-slate-400">{account.email}</div>
            </div>

            {account.role === 'admin' && (
              <button
                type="button"
                onClick={() => void handlePortalSwitch('admin_portal')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-300 bg-sky-500/15 border border-sky-500/30 rounded-lg hover:bg-sky-500/25 cursor-pointer whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                Admin Portal
              </button>
            )}

            <button
              type="button"
              onClick={() => void logOut()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-[#161F30] border border-slate-700 hover:text-rose-300 hover:border-rose-500/40 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 md:p-8 max-w-[1440px] w-full mx-auto">
          <DashboardView
            account={account}
            summaries={summaries}
            settings={settings}
            alerts={[]}
            loading={dataLoading}
            seedingDemo={false}
            readOnly={true}
            onSeedDemo={handleSeedDemo}
            onSelectEmployee={(s) => {
              setFallbackSummary(s);
              setSelectedSummaryKey(s.key);
            }}
            onNavigateIngest={() => {}}
            onNavigateAlerts={() => {}}
          />
        </main>

        {selectedSummary && (
          <EmployeePanelDrawer
            account={account}
            selectedSummary={selectedSummary}
            allEmployeeSummaries={summaries.filter(
              (s) => s.employeeId === selectedSummary.employeeId,
            )}
            employeeProfile={employees.find(
              (e) => e.employeeId.toLowerCase() === selectedSummary.employeeId.toLowerCase(),
            )}
            employeeAlerts={[]}
            readOnly={true}
            overtimeAlertsEnabled={false}
            onClose={() => {
              setSelectedSummaryKey(null);
              setFallbackSummary(null);
            }}
          />
        )}
      </div>
    );
  }

  const navItems: {
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    adminOnly?: boolean;
    hidden?: boolean;
  }[] = [
    { id: 'dashboard', label: 'Break Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'skeleton', label: 'Break Skeleton & Rules', icon: <CalendarClock className="w-4 h-4" /> },
    { id: 'reports', label: 'Monthly & Custom Reports', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'employees', label: 'Employee Panels', icon: <Users className="w-4 h-4" /> },
    {
      id: 'alerts',
      label: 'Overtime Alerts',
      icon: <Bell className="w-4 h-4" />,
      badge: activeAlertsCount,
      hidden: !overtimeAlertsActive,
    },
    { id: 'ingest', label: 'Import Data', icon: <Upload className="w-4 h-4" /> },
    { id: 'settings', label: 'Break Limits', icon: <Sliders className="w-4 h-4" /> },
    { id: 'roles', label: 'Roles & Logins', icon: <ShieldCheck className="w-4 h-4" />, adminOnly: true },
  ];

  const visibleNav = navItems.filter(
    (item) => !item.hidden && (!item.adminOnly || isAdminPortalActive),
  );

  const openEmployeeByIdAndDate = (employeeId: string, date: string) => {
    const found =
      summaries.find((s) => s.employeeId === employeeId && s.date === date) ??
      summaries.find((s) => s.employeeId === employeeId);
    if (found) {
      setFallbackSummary(found);
      setSelectedSummaryKey(found.key);
    }
  };

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-[#0E1422] border-r border-slate-800 shrink-0">
        <div className="px-6 py-5 border-b border-slate-800">
          <div className="font-display text-base font-bold tracking-tight text-white">
            BreakPulse Workforce
          </div>
          <div className="text-xs text-teal-400 mt-0.5 font-medium">
            {isAdminPortalActive ? settings.adminPortalLabel : settings.managerPortalLabel}
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {visibleNav.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer border ${
                  active
                    ? 'bg-teal-500/15 text-teal-300 border-teal-500/30'
                    : 'text-slate-400 border-transparent hover:bg-slate-800/60 hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums px-1.5 py-0.5 rounded border ${
                      active
                        ? 'bg-rose-500 text-white border-rose-400'
                        : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2.5">
          {(account.portalAccess === 'both' || account.portalAccess === 'all') && (
            <button
              type="button"
              onClick={() =>
                void handlePortalSwitch(
                  selectedPortal === 'admin_portal' ? 'manager_portal' : 'admin_portal',
                )
              }
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-[#161F30] border border-slate-700 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" />
              Switch to {selectedPortal === 'admin_portal' ? 'Manager Portal' : 'Admin Portal'}
            </button>
          )}

          {account.role === 'admin' && (
            <button
              type="button"
              onClick={() => void handlePortalSwitch('viewer_portal')}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-violet-300 bg-violet-500/10 border border-violet-500/30 rounded-lg hover:bg-violet-500/20 cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5 text-violet-400" />
              Preview Viewer Dashboard
            </button>
          )}

          <div className="px-2 pt-1">
            <div className="text-xs font-medium text-slate-100 truncate">{account.displayName}</div>
            <div className="text-[11px] font-mono text-slate-400 truncate">{account.email}</div>
            <div className="text-[11px] text-teal-400 font-medium mt-0.5 capitalize">
              {isAdminPortalActive ? 'Admin Session' : 'Manager Session'}
              {account.role === 'manager' && account.assignedDepartments.length > 0
                ? ` · ${account.assignedDepartments.join(', ')}`
                : ''}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void logOut()}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-400 hover:text-rose-300 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Nav */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-64 bg-[#0E1422] h-full border-r border-slate-800 flex flex-col p-4">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-3">
              <span className="font-display text-base font-bold text-white">BreakPulse</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1 flex-1">
              {visibleNav.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium border ${
                    activeTab === item.id
                      ? 'bg-teal-500/15 text-teal-300 border-teal-500/30'
                      : 'text-slate-300 border-transparent hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {item.icon}
                    {item.label}
                  </span>
                  {item.badge ? (
                    <span className="text-xs font-mono text-rose-300">{item.badge}</span>
                  ) : null}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void logOut()}
              className="flex items-center gap-2 px-3 py-2 text-xs text-rose-300 hover:bg-rose-500/10 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
          <div className="flex-1 bg-slate-950/75" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-[#0E1422] border-b border-slate-800 px-6 py-4 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="md:hidden p-1.5 text-slate-300 border border-slate-700 bg-[#161F30] rounded-lg"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display text-base font-semibold text-white truncate">
              {visibleNav.find((n) => n.id === activeTab)?.label ?? 'Dashboard'}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('ingest')}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Import Punches
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 md:p-8 max-w-[1440px] w-full mx-auto">
          {demoNotice && (
            <div className="mb-6 border border-emerald-500/30 bg-emerald-500/10 text-emerald-200 rounded-xl px-4 py-3 text-xs flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                {demoNotice}
              </span>
              <button
                type="button"
                onClick={() => setDemoNotice(null)}
                className="text-emerald-300 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              account={account}
              summaries={summaries}
              settings={settings}
              alerts={alerts}
              loading={dataLoading}
              seedingDemo={seedingDemo}
              togglingOvertimeAlerts={togglingOvertimeAlerts}
              onToggleOvertimeAlerts={handleToggleOvertimeAlerts}
              onSeedDemo={handleSeedDemo}
              onSelectEmployee={(s) => {
                setFallbackSummary(s);
                setSelectedSummaryKey(s.key);
              }}
              onNavigateIngest={() => setActiveTab('ingest')}
              onNavigateAlerts={() => setActiveTab('alerts')}
            />
          )}

          {activeTab === 'skeleton' && (
            <BreakSkeletonView
              summaries={summaries}
              settings={settings}
              seedingDemo={seedingDemo}
              onSeedDemo={handleSeedDemo}
              onSelectEmployee={(s) => {
                setFallbackSummary(s);
                setSelectedSummaryKey(s.key);
              }}
            />
          )}

          {activeTab === 'reports' && (
            <PeriodicReportsView
              account={account}
              summaries={summaries}
              settings={settings}
              onSelectEmployeeDay={(s) => {
                setFallbackSummary(s);
                setSelectedSummaryKey(s.key);
              }}
            />
          )}

          {activeTab === 'employees' && (
            <EmployeesDirectoryView
              employees={employees}
              summaries={summaries}
              onSelectEmployee={(s) => {
                setFallbackSummary(s);
                setSelectedSummaryKey(s.key);
              }}
            />
          )}

          {activeTab === 'alerts' && overtimeAlertsActive && (
            <AlertsPanelView
              account={account}
              alerts={alerts}
              onInspectEmployee={(empId, dt) => openEmployeeByIdAndDate(empId, dt)}
            />
          )}

          {activeTab === 'ingest' && (
            <DataIngestionView
              account={account}
              settings={settings}
              policies={policies}
              employees={employees}
              existingRecords={records}
              existingAlerts={alerts}
              onImported={() => {}}
            />
          )}

          {activeTab === 'settings' && (
            <BreakSettingsView account={account} settings={settings} policies={policies} />
          )}

          {activeTab === 'roles' && isAdminPortalActive && (
            <UserRoleManagementView
              currentUser={account}
              availableDepartments={availableDepartments}
            />
          )}
        </main>
      </div>

      {/* Employee Dedicated Interactive Panel Drawer */}
      {selectedSummary && (
        <EmployeePanelDrawer
          account={account}
          selectedSummary={selectedSummary}
          allEmployeeSummaries={summaries.filter(
            (s) => s.employeeId === selectedSummary.employeeId,
          )}
          employeeProfile={employees.find(
            (e) => e.employeeId.toLowerCase() === selectedSummary.employeeId.toLowerCase(),
          )}
          employeeAlerts={alerts.filter(
            (a) => a.employeeId.toLowerCase() === selectedSummary.employeeId.toLowerCase(),
          )}
          overtimeAlertsEnabled={overtimeAlertsActive}
          onClose={() => {
            setSelectedSummaryKey(null);
            setFallbackSummary(null);
          }}
        />
      )}

      {/* Real-Time Overtime Alert Toast (Only when Activated by Admin) */}
      {overtimeAlertsActive && realtimeToast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#111827] text-slate-100 border border-rose-500/40 rounded-xl p-4 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-rose-300">
                  Real-Time Manager Alert · {realtimeToast.department}
                </div>
                <div className="text-xs text-slate-300 mt-1">{realtimeToast.message}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRealtimeToast(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('alerts');
                setRealtimeToast(null);
              }}
              className="px-3 py-1 text-xs font-semibold text-white bg-rose-600 rounded hover:bg-rose-500 cursor-pointer"
            >
              View Alert
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkforceApp />
    </ErrorBoundary>
  );
}
