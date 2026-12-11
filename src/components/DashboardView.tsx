import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  FileDown,
  Clock,
  AlertTriangle,
  Users,
  Timer,
  Database,
  ChevronLeft,
  ChevronRight,
  BellRing,
  BellOff,
  Sparkles,
  RotateCcw,
  ArrowUpRight,
  ArrowDownLeft,
  Calendar,
  FileSpreadsheet,
  Eye,
  ShieldCheck,
} from 'lucide-react';
import type {
  BreakInterval,
  ComplianceStatus,
  EmployeeDaySummary,
  GlobalBreakSettings,
  OvertimeAlert,
  UserAccount,
} from '../types/workforce.ts';
import { formatMinutesToDuration } from '../lib/breakCalculator.ts';
import { exportDashboardPdf } from '../lib/pdfExport.ts';
import { exportThirtyDaySampleCsv } from '../lib/sampleExport.ts';

interface DashboardViewProps {
  account: UserAccount;
  summaries: EmployeeDaySummary[];
  settings: Omit<GlobalBreakSettings, 'updatedBy'>;
  alerts: OvertimeAlert[];
  loading: boolean;
  seedingDemo: boolean;
  readOnly?: boolean;
  togglingOvertimeAlerts?: boolean;
  onToggleOvertimeAlerts?: (enabled: boolean) => Promise<void>;
  onSeedDemo: () => Promise<void>;
  onSelectEmployee: (summary: EmployeeDaySummary) => void;
  onNavigateIngest: () => void;
  onNavigateAlerts: () => void;
}

function statusDisplay(
  status: ComplianceStatus,
  overtimeAlertsEnabled: boolean,
): {
  label: string;
  textClass: string;
  surfaceClass: string;
} {
  switch (status) {
    case 'critical':
      return {
        label: overtimeAlertsEnabled ? 'Overtime + Breach' : 'Break Cap Exceeded',
        textClass: 'text-rose-300 font-semibold',
        surfaceClass: 'bg-rose-500/15 border-rose-500/30 text-rose-300',
      };
    case 'overtime':
      if (!overtimeAlertsEnabled) {
        return {
          label: 'On Time',
          textClass: 'text-emerald-300',
          surfaceClass: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300',
        };
      }
      return {
        label: 'Overtime Alert',
        textClass: 'text-rose-300 font-medium',
        surfaceClass: 'bg-rose-500/15 border-rose-500/30 text-rose-300',
      };
    case 'break_overrun':
      return {
        label: 'Late / Exceeded',
        textClass: 'text-amber-300 font-medium',
        surfaceClass: 'bg-amber-500/15 border-amber-500/30 text-amber-300',
      };
    case 'approaching':
      return {
        label: 'Late Out / Watch',
        textClass: 'text-amber-300',
        surfaceClass: 'bg-amber-500/10 border-amber-500/25 text-amber-300',
      };
    default:
      return {
        label: 'On Time',
        textClass: 'text-emerald-300',
        surfaceClass: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300',
      };
  }
}

function renderBreakPunchSlot(
  summary: EmployeeDaySummary,
  slotIndex: number,
  scheduledBreaks: BreakInterval[],
) {
  const brk = scheduledBreaks[slotIndex];
  const isPitRestrictedSlot = slotIndex === 3 && summary.maxBreaksPerShift === 3;

  if (!brk) {
    if (isPitRestrictedSlot) {
      return (
        <div className="rounded-md border border-violet-500/25 bg-violet-500/10 px-2.5 py-1.5 text-[11px] text-violet-300">
          Pit Cap (3 Max)
        </div>
      );
    }
    return <span className="text-xs font-mono text-slate-600">—</span>;
  }

  const isFourthPitViolation = isPitRestrictedSlot;
  const lateIn = brk.lateInMinutes ?? 0;
  const lateOut = brk.lateOutMinutes ?? 0;
  const isLateIn = lateIn > 0 || isFourthPitViolation;
  const isLateOut = lateOut > 0;

  let containerStyle = 'border-emerald-500/25 bg-emerald-500/10';
  let statusText = 'On Time';
  let statusColor = 'text-emerald-300';

  if (isLateIn && isLateOut) {
    containerStyle = 'border-rose-500/40 bg-rose-500/15';
    statusText = `Out +${lateOut}m · In +${lateIn}m`;
    statusColor = 'text-rose-300 font-semibold';
  } else if (isFourthPitViolation) {
    containerStyle = 'border-rose-500/40 bg-rose-500/15';
    statusText = '4th Break Breach';
    statusColor = 'text-rose-300 font-semibold';
  } else if (isLateIn) {
    containerStyle = 'border-rose-500/35 bg-rose-500/12';
    statusText = `Late In +${lateIn}m`;
    statusColor = 'text-rose-300 font-semibold';
  } else if (isLateOut) {
    containerStyle = 'border-amber-500/35 bg-amber-500/12';
    statusText = `Late Out +${lateOut}m`;
    statusColor = 'text-amber-300 font-semibold';
  }

  return (
    <div className={`rounded-md border px-2.5 py-1.5 min-w-[138px] ${containerStyle}`}>
      <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-slate-100">
        <span className="inline-flex items-center gap-0.5 text-sky-300">
          <ArrowUpRight className="w-3 h-3 shrink-0" />
          {brk.start}
        </span>
        <span className="text-slate-500">→</span>
        <span className="inline-flex items-center gap-0.5 text-teal-300">
          <ArrowDownLeft className="w-3 h-3 shrink-0" />
          {brk.end}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 mt-1 text-[10px] font-mono tabular-nums">
        <span className="text-slate-400">{brk.durationMinutes}m</span>
        <span className={statusColor}>{statusText}</span>
      </div>
    </div>
  );
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  account,
  summaries,
  settings,
  alerts,
  loading,
  seedingDemo,
  readOnly = false,
  togglingOvertimeAlerts = false,
  onToggleOvertimeAlerts,
  onSeedDemo,
  onSelectEmployee,
  onNavigateIngest,
  onNavigateAlerts,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [shiftFilter, setShiftFilter] = useState('');
  const [dateFilter, setDateFilter] = useState<string>('LATEST');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'late_in' | 'late_out' | 'nominal' | 'overtime'
  >('all');
  const [showAllLate, setShowAllLate] = useState(false);

  const overtimeAlertsEnabled = Boolean(settings.overtimeAlertsEnabled);

  useEffect(() => {
    if (!overtimeAlertsEnabled && statusFilter === 'overtime') {
      setStatusFilter('all');
    }
  }, [overtimeAlertsEnabled, statusFilter]);

  const departments = useMemo(
    () => Array.from(new Set(summaries.map((s) => s.department))).sort(),
    [summaries],
  );
  const shifts = useMemo(
    () => Array.from(new Set(summaries.map((s) => s.shiftName))).sort(),
    [summaries],
  );
  const dates = useMemo(
    () => Array.from(new Set(summaries.map((s) => s.date))).sort().reverse(),
    [summaries],
  );

  const resolvedDate =
    dateFilter === 'ALL' ? '' : dateFilter === 'LATEST' ? (dates[0] ?? '') : dateFilter;

  const currentDateIdx = resolvedDate ? dates.indexOf(resolvedDate) : -1;

  const handleStepDate = (direction: 'prev' | 'next') => {
    if (dates.length === 0) return;
    if (!resolvedDate) {
      setDateFilter('LATEST');
      return;
    }
    if (currentDateIdx === -1) {
      setDateFilter('LATEST');
      return;
    }
    if (direction === 'prev' && currentDateIdx < dates.length - 1) {
      setDateFilter(dates[currentDateIdx + 1]);
    } else if (direction === 'next' && currentDateIdx > 0) {
      setDateFilter(dates[currentDateIdx - 1]);
    }
  };

  const dateScoped = useMemo(() => {
    return summaries.filter((s) => {
      if (resolvedDate && s.date !== resolvedDate) return false;
      if (deptFilter && s.department !== deptFilter) return false;
      if (shiftFilter && s.shiftName !== shiftFilter) return false;
      return true;
    });
  }, [summaries, resolvedDate, deptFilter, shiftFilter]);

  const filtered = useMemo(() => {
    return dateScoped.filter((s) => {
      if (statusFilter === 'late_in' && !s.isLateInBreak && !s.breakCountExceeded) return false;
      if (statusFilter === 'late_out' && !s.isLateBreakOut) return false;
      if (
        statusFilter === 'nominal' &&
        (s.isLateInBreak ||
          s.isLateBreakOut ||
          (overtimeAlertsEnabled && (s.status === 'overtime' || s.status === 'critical')))
      ) {
        return false;
      }
      if (
        overtimeAlertsEnabled &&
        statusFilter === 'overtime' &&
        s.status !== 'overtime' &&
        s.status !== 'critical'
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !s.employeeId.toLowerCase().includes(q) &&
          !s.employeeName.toLowerCase().includes(q) &&
          !s.department.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [dateScoped, statusFilter, searchQuery, overtimeAlertsEnabled]);

  const lateFromBreakEmployees = useMemo(() => {
    return dateScoped
      .filter((s) => s.isLateInBreak || s.isLateBreakOut || s.breakCountExceeded)
      .sort(
        (a, b) =>
          b.lateInBreakMinutes + b.lateBreakOutMinutes - (a.lateInBreakMinutes + a.lateBreakOutMinutes),
      );
  }, [dateScoped]);

  const kpis = useMemo(() => {
    const uniqueEmployees = new Set(dateScoped.map((s) => s.employeeId)).size;
    const totalBreakPunches = dateScoped.reduce(
      (sum, s) => sum + s.breakIntervals.filter((b) => !b.isWashroomExcluded).length,
      0,
    );
    const lateInCount = dateScoped.filter((s) => s.isLateInBreak).length;
    const lateInAvg =
      lateInCount > 0
        ? Math.round(
            dateScoped
              .filter((s) => s.isLateInBreak)
              .reduce((sum, s) => sum + s.lateInBreakMinutes, 0) / lateInCount,
          )
        : 0;
    const lateOutCount = dateScoped.filter((s) => s.isLateBreakOut).length;
    const avgBreak =
      dateScoped.length > 0
        ? Math.round(dateScoped.reduce((sum, s) => sum + s.totalBreakMinutes, 0) / dateScoped.length)
        : 0;
    const washroomTotal = dateScoped.reduce((sum, s) => sum + s.washroomBreaksExcludedCount, 0);
    const overtimeFlags = dateScoped.filter(
      (s) => s.status === 'overtime' || s.status === 'critical' || s.breakCountExceeded,
    ).length;
    const breakCapBreaches = dateScoped.filter(
      (s) => s.breakOverrunMinutes > 0 || s.breakCountExceeded || s.isLateInBreak,
    ).length;
    const onTimePct =
      dateScoped.length > 0
        ? Math.round(
            (dateScoped.filter((s) => !s.isLateInBreak && !s.isLateBreakOut && !s.breakCountExceeded)
              .length /
              dateScoped.length) *
              100,
          )
        : 100;

    return {
      uniqueEmployees,
      totalBreakPunches,
      lateInCount,
      lateInAvg,
      lateOutCount,
      avgBreak,
      washroomTotal,
      overtimeFlags,
      breakCapBreaches,
      onTimePct,
    };
  }, [dateScoped]);

  const activeAlerts = alerts.filter((a) => a.status === 'active');

  return (
    <div className="space-y-6">
      {/* Viewer Mode Read-Only Banner */}
      {readOnly && (
        <div className="border border-violet-500/30 bg-violet-950/25 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-violet-200">
            <Eye className="w-4 h-4 text-violet-400 shrink-0" />
            <span>
              <strong className="text-white">Viewer Dashboard (Read-Only):</strong> Displaying live daily break punches, date-wise lookup, and late break return highlights.
            </span>
          </div>
          <span className="text-[11px] font-mono text-violet-300">
            {account.assignedDepartments.length > 0
              ? `Scope: ${account.assignedDepartments.join(', ')}`
              : 'Scope: All Departments'}
          </span>
        </div>
      )}

      {/* Real-Time Overtime & Break Alert Strip (Only when Admin activates Overtime Alerts) */}
      {!readOnly && overtimeAlertsEnabled && activeAlerts.length > 0 && (
        <div className="border border-rose-500/35 bg-rose-950/40 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BellRing className="w-5 h-5 text-rose-400 shrink-0" />
            <div>
              <div className="text-sm font-semibold text-rose-100">
                {activeAlerts.length} active overtime &amp; break breach{' '}
                {activeAlerts.length === 1 ? 'alert' : 'alerts'}
              </div>
              <div className="text-xs text-rose-300">Latest: {activeAlerts[0].message}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onNavigateAlerts}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-500 cursor-pointer whitespace-nowrap"
          >
            Review Alerts
          </button>
        </div>
      )}

      {/* Multi-Color 5-Card Semantic KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-[#111827] border border-sky-500/25 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Daily Break Punches</span>
            <Users className="w-4 h-4 text-sky-400" />
          </div>
          <div className="font-mono text-2xl font-semibold text-sky-300 mt-2 tabular-nums">
            {kpis.totalBreakPunches}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {kpis.uniqueEmployees} staff · {resolvedDate || 'All Dates'}
          </div>
        </div>

        <div className="bg-[#111827] border border-rose-500/30 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Late From Break (In)</span>
            <ArrowDownLeft className="w-4 h-4 text-rose-400" />
          </div>
          <div className="font-mono text-2xl font-semibold text-rose-400 mt-2 tabular-nums">
            {kpis.lateInCount} staff
          </div>
          <div className="text-xs text-rose-300/80 mt-1 tabular-nums">
            Avg +{kpis.lateInAvg}m over {settings.singleBreakCapMinutes}m cap
          </div>
        </div>

        <div className="bg-[#111827] border border-amber-500/30 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Late Break Out</span>
            <ArrowUpRight className="w-4 h-4 text-amber-400" />
          </div>
          <div className="font-mono text-2xl font-semibold text-amber-400 mt-2 tabular-nums">
            {kpis.lateOutCount} staff
          </div>
          <div className="text-xs text-amber-300/80 mt-1">
            Released past {settings.continuousWorkLimitMinutes}m cycle
          </div>
        </div>

        <div className="bg-[#111827] border border-teal-500/25 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Avg Daily Break</span>
            <Clock className="w-4 h-4 text-teal-400" />
          </div>
          <div className="font-mono text-2xl font-semibold text-teal-300 mt-2 tabular-nums">
            {kpis.avgBreak}m
          </div>
          <div className="text-xs text-violet-300 mt-1">
            {kpis.washroomTotal} washroom gaps (&le;{settings.washroomExclusionMinutes}m) excl.
          </div>
        </div>

        {overtimeAlertsEnabled ? (
          <div className="bg-[#111827] border border-violet-500/25 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Overtime / Cap Breach</span>
              <AlertTriangle className="w-4 h-4 text-violet-400" />
            </div>
            <div className="font-mono text-2xl font-semibold text-violet-300 mt-2 tabular-nums">
              {kpis.overtimeFlags}
            </div>
            <div className="text-xs text-slate-400 mt-1">Shift OT or Pit 4th-break flags</div>
          </div>
        ) : (
          <div className="bg-[#111827] border border-emerald-500/25 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Break Punctuality Rate</span>
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="font-mono text-2xl font-semibold text-emerald-300 mt-2 tabular-nums">
              {kpis.onTimePct}%
            </div>
            <div className="text-xs text-slate-400 mt-1 tabular-nums">
              {kpis.breakCapBreaches} break/Pit-cap breach{kpis.breakCapBreaches === 1 ? '' : 'es'}
            </div>
          </div>
        )}
      </div>

      {/* Date-Wise Selection, Filters & Actions Toolbar */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Date-Wise Selection Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 bg-[#0B111E] border border-teal-500/35 rounded-lg px-2 py-1">
              <Calendar className="w-3.5 h-3.5 text-teal-400 mr-1 shrink-0" />
              <button
                type="button"
                aria-label="Previous day"
                title="Previous day"
                onClick={() => handleStepDate('prev')}
                disabled={dates.length === 0 || (currentDateIdx !== -1 && currentDateIdx >= dates.length - 1)}
                className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <input
                type="date"
                aria-label="Select date"
                value={resolvedDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setDateFilter(val || 'LATEST');
                }}
                className="px-1.5 py-0.5 text-xs font-mono text-slate-100 bg-transparent focus:outline-none cursor-pointer"
              />

              <button
                type="button"
                aria-label="Next day"
                title="Next day"
                onClick={() => handleStepDate('next')}
                disabled={dates.length === 0 || currentDateIdx <= 0}
                className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <select
                aria-label="Quick date selection"
                value={
                  dateFilter === 'LATEST' || dateFilter === 'ALL' || dates.includes(dateFilter)
                    ? dateFilter
                    : 'CUSTOM'
                }
                onChange={(e) => {
                  if (e.target.value !== 'CUSTOM') setDateFilter(e.target.value);
                }}
                className="pl-2 pr-1 py-0.5 text-xs font-mono border-l border-slate-700 text-teal-300 bg-transparent focus:outline-none cursor-pointer"
              >
                {dates.length > 0 && (
                  <option value="LATEST" className="bg-slate-900">
                    Latest Day ({dates[0]})
                  </option>
                )}
                <option value="ALL" className="bg-slate-900">
                  All Days ({summaries.length})
                </option>
                {!dates.includes(dateFilter) && dateFilter !== 'LATEST' && dateFilter !== 'ALL' && (
                  <option value="CUSTOM" className="bg-slate-900">
                    {dateFilter} (0 logs)
                  </option>
                )}
                {dates.map((dt) => (
                  <option key={dt} value={dt} className="bg-slate-900">
                    {dt}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setDateFilter(dateFilter === 'ALL' ? 'LATEST' : 'ALL')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                dateFilter === 'ALL'
                  ? 'bg-teal-500/20 text-teal-300 border-teal-500/40'
                  : 'bg-[#0B111E] text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              {dateFilter === 'ALL' ? 'Showing All Days' : 'View All 30 Days'}
            </button>
          </div>

          {/* Admin / Operator Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {account.role === 'admin' && !readOnly && onToggleOvertimeAlerts && (
              <button
                type="button"
                disabled={togglingOvertimeAlerts}
                onClick={() => void onToggleOvertimeAlerts(!overtimeAlertsEnabled)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                  overtimeAlertsEnabled
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/40 hover:bg-rose-500/25'
                    : 'bg-[#0B111E] text-slate-300 border-slate-700 hover:border-slate-500 hover:text-white'
                }`}
              >
                {overtimeAlertsEnabled ? (
                  <>
                    <BellRing className="w-3.5 h-3.5 text-rose-400" />
                    Overtime Alerts: ON
                  </>
                ) : (
                  <>
                    <BellOff className="w-3.5 h-3.5 text-slate-400" />
                    Overtime Alerts: OFF
                  </>
                )}
              </button>
            )}

            {account.role === 'admin' && !readOnly && (
              <button
                type="button"
                disabled={seedingDemo}
                onClick={() => void onSeedDemo()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-300 bg-teal-500/15 border border-teal-500/30 rounded-lg hover:bg-teal-500/25 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {summaries.length > 0 ? (
                  <RotateCcw className="w-3.5 h-3.5 text-teal-400" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                )}
                {seedingDemo
                  ? 'Loading 30-Day Demo...'
                  : summaries.length > 0
                    ? 'Reload 30 Emp (Keep Data)'
                    : 'Load 30 Demo Employees (30d)'}
              </button>
            )}

            {!readOnly && (
              <button
                type="button"
                onClick={() => exportThirtyDaySampleCsv()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-sky-300 bg-sky-500/15 border border-sky-500/30 rounded-lg hover:bg-sky-500/25 cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-sky-400" />
                Export 30×30 Sample (CSV)
              </button>
            )}

            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() =>
                exportDashboardPdf(filtered, settings, {
                  department: deptFilter,
                  shift: shiftFilter,
                  dateFilter: resolvedDate || 'All Dates',
                  generatedBy: account.email,
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" /> Export PDF
            </button>
          </div>
        </div>

        {/* Search, Department, Shift & Status Filters */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-800/80">
          <div className="relative min-w-[180px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Employee ID or name..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#0B111E] border border-slate-700 text-slate-100 placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium border border-slate-700 rounded-lg bg-[#0B111E] text-slate-200"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium border border-slate-700 rounded-lg bg-[#0B111E] text-slate-200"
          >
            <option value="">All Shifts</option>
            {shifts.map((sh) => (
              <option key={sh} value={sh}>
                {sh}
              </option>
            ))}
          </select>

          <div className="inline-flex p-1 bg-[#0B111E] border border-slate-800 rounded-lg gap-0.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'late_in', label: 'Late Break In' },
                { id: 'late_out', label: 'Late Break Out' },
                ...(overtimeAlertsEnabled ? [{ id: 'overtime', label: 'Overtime' } as const] : []),
                { id: 'nominal', label: 'On Time' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Color Legend Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#111827] border border-slate-800 rounded-xl text-xs text-slate-300">
        <span className="font-medium text-slate-200">Break Punch Indicators:</span>
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-emerald-300">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" /> On Time (&le;30m break)
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-300">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" /> Late Break In (Returned late &gt;30m)
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" /> Late Break Out (Left late &gt;90m cycle)
          </span>
          <span className="inline-flex items-center gap-1.5 text-violet-300">
            <span className="w-2.5 h-2.5 rounded-xs bg-violet-500 inline-block" /> Pit Staff 3-Break Cap / WR Excluded
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-300">
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-500 inline-block" /> Break Out Punch ·{' '}
            <span className="text-teal-300">Break In Punch</span>
          </span>
        </div>
      </div>

      {/* Spotlight Section: Employees Getting Late From Break */}
      {lateFromBreakEmployees.length > 0 && (
        <div className="bg-[#111827] border border-rose-500/30 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Timer className="w-4 h-4 text-rose-400" />
              <div>
                <h3 className="font-display text-base font-semibold text-slate-100">
                  Employees Getting Late From Break ({resolvedDate || 'Selected Period'})
                </h3>
                <p className="text-xs text-slate-400">
                  Detailed breakdown of staff with Late Break In (late return from break) or Late Break Out (delayed floor release).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono text-rose-300 tabular-nums">
                {lateFromBreakEmployees.length} employee{lateFromBreakEmployees.length === 1 ? '' : 's'} flagged
              </span>
              {lateFromBreakEmployees.length > 9 && (
                <button
                  type="button"
                  onClick={() => setShowAllLate((v) => !v)}
                  className="px-2.5 py-1 text-xs font-medium text-rose-200 bg-rose-500/15 border border-rose-500/30 rounded-md hover:bg-rose-500/25 cursor-pointer"
                >
                  {showAllLate ? 'Show Top 9' : `Show All ${lateFromBreakEmployees.length}`}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 p-5">
            {(showAllLate ? lateFromBreakEmployees : lateFromBreakEmployees.slice(0, 9)).map((emp) => {
              const offendingBreaks = emp.breakIntervals.filter(
                (b) => !b.isWashroomExcluded && (b.isLateIn || b.isLateOut),
              );
              return (
                <button
                  key={`late_${emp.key}`}
                  type="button"
                  onClick={() => onSelectEmployee(emp)}
                  className="text-left bg-[#161F30] border border-slate-700/80 hover:border-rose-400/60 rounded-xl p-4 transition-colors cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs font-mono">
                      <span className="text-sky-300">{emp.employeeId}</span>
                      <span className="text-slate-400">
                        {emp.department} · {emp.date}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <span className="font-display text-base font-semibold text-white">
                        {emp.employeeName}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-300">
                        {emp.totalBreakMinutes}m / {emp.breakLimitMinutes}m
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {emp.shiftName} · Shift {emp.firstInTime}–{emp.lastOutTime}
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t border-slate-800 pt-2.5">
                    {offendingBreaks.length > 0 ? (
                      offendingBreaks.map((brk, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums"
                        >
                          <span className="text-slate-300">
                            Break {brk.breakNumber}: {brk.start} → {brk.end} ({brk.durationMinutes}m)
                          </span>
                          <span
                            className={
                              brk.isLateIn ? 'text-rose-400 font-semibold' : 'text-amber-300 font-semibold'
                            }
                          >
                            {brk.isLateIn ? `+${brk.lateInMinutes}m Late In` : `+${brk.lateOutMinutes}m Late Out`}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="text-xs font-mono text-rose-300">
                        Pit Staff 4th-Break Breach ({emp.breakIntervals.filter((b) => !b.isWashroomExcluded).length}/3)
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <div className="flex items-center gap-2 font-mono">
                      {emp.isLateInBreak && (
                        <span className="text-rose-300">Late In +{emp.lateInBreakMinutes}m</span>
                      )}
                      {emp.isLateBreakOut && (
                        <span className="text-amber-300">Late Out +{emp.lateBreakOutMinutes}m</span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-teal-300 font-medium">
                      Inspect <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Daily Break Out & Break In Punches Ledger */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-100">
              Daily Break In &amp; Break Out Punches Ledger {resolvedDate ? `· ${resolvedDate}` : ''}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Side-by-side Break Out → Break In punch timestamps, durations, and color-coded delay indicators for every shift.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            Showing {filtered.length} of {dateScoped.length}
          </span>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-12 bg-slate-800/60 rounded animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Database className="w-8 h-8 text-slate-600 mx-auto" />
            <div className="text-sm font-medium text-slate-200">
              {summaries.length > 0 && resolvedDate
                ? `No break punch logs found for ${resolvedDate}`
                : 'No daily break punch records match'}
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              {summaries.length > 0 && resolvedDate
                ? 'Choose another logged date from the calendar picker or switch to Latest Logged Day / All 30 Days.'
                : readOnly
                  ? 'Ask an Administrator to load or import employee punch logs.'
                  : 'Import employee punch logs from a text file or MS SQL Server, or load the 30-employee × 30-day demo dataset featuring Late Break In and Late Break Out examples.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {summaries.length > 0 && resolvedDate && dates.length > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => setDateFilter('LATEST')}
                    className="px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 cursor-pointer"
                  >
                    Jump to Latest Day ({dates[0]})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDateFilter('ALL')}
                    className="px-4 py-2 text-xs font-medium text-slate-200 border border-slate-700 bg-[#161F30] rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    Show All 30 Days
                  </button>
                </>
              ) : (
                !readOnly && (
                  <>
                    <button
                      type="button"
                      onClick={onNavigateIngest}
                      className="px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 cursor-pointer"
                    >
                      Import Text / MS SQL Data
                    </button>
                    {account.role === 'admin' && (
                      <button
                        type="button"
                        disabled={seedingDemo}
                        onClick={() => void onSeedDemo()}
                        className="px-4 py-2 text-xs font-medium text-teal-300 border border-teal-500/30 bg-teal-500/10 rounded-lg hover:bg-teal-500/20 cursor-pointer disabled:opacity-50"
                      >
                        {seedingDemo ? 'Loading 30 Employees (30 Days)...' : 'Load 30 Demo Employees (30 Days)'}
                      </button>
                    )}
                  </>
                )
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1180px]">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0D1320] text-xs font-medium text-slate-400">
                  <th className="py-3 px-4">Employee &amp; Shift</th>
                  <th className="py-3 px-3">Break 1 (Out → In)</th>
                  <th className="py-3 px-3">Break 2 (Out → In)</th>
                  <th className="py-3 px-3">Break 3 (Out → In)</th>
                  <th className="py-3 px-3">Break 4 (Out → In)</th>
                  <th className="py-3 px-4 text-right">Break / Work Summary</th>
                  <th className="py-3 px-4">Status Indicator</th>
                  <th className="py-3 px-4 text-right">Panel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-sm">
                {filtered.map((s) => {
                  const st = statusDisplay(s.status, overtimeAlertsEnabled);
                  const scheduledBreaks = s.breakIntervals.filter((b) => !b.isWashroomExcluded);
                  return (
                    <tr
                      key={s.key}
                      onClick={() => onSelectEmployee(s)}
                      className="hover:bg-[#161F30] transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 align-top">
                        <div className="font-medium text-slate-100">{s.employeeName}</div>
                        <div className="text-xs font-mono text-sky-300 mt-0.5">
                          {s.employeeId} <span className="text-slate-500">·</span>{' '}
                          <span className="text-slate-300">{s.department}</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                          {s.date} · {s.firstInTime}–{s.lastOutTime}
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top">
                        {renderBreakPunchSlot(s, 0, scheduledBreaks)}
                      </td>
                      <td className="py-3 px-3 align-top">
                        {renderBreakPunchSlot(s, 1, scheduledBreaks)}
                      </td>
                      <td className="py-3 px-3 align-top">
                        {renderBreakPunchSlot(s, 2, scheduledBreaks)}
                      </td>
                      <td className="py-3 px-3 align-top">
                        {renderBreakPunchSlot(s, 3, scheduledBreaks)}
                      </td>
                      <td className="py-3 px-4 text-right align-top font-mono text-xs tabular-nums">
                        <div>
                          <span
                            className={
                              s.breakOverrunMinutes > 0
                                ? 'text-rose-400 font-semibold'
                                : 'text-teal-300 font-semibold'
                            }
                          >
                            {s.totalBreakMinutes}m
                          </span>
                          <span className="text-slate-500"> / {s.breakLimitMinutes}m</span>
                        </div>
                        <div className="text-slate-300 mt-0.5">
                          Work {formatMinutesToDuration(s.totalWorkMinutes)}
                        </div>
                        <div className="text-[11px] mt-0.5">
                          <span className={s.breakCountExceeded ? 'text-rose-400 font-semibold' : 'text-slate-400'}>
                            {scheduledBreaks.length}/{s.maxBreaksPerShift} breaks
                          </span>
                          {s.washroomBreaksExcludedCount > 0 && (
                            <span className="text-violet-300 ml-1.5">
                              +{s.washroomBreaksExcludedCount} WR
                            </span>
                          )}
                          {overtimeAlertsEnabled && s.overtimeMinutes > 0 && (
                            <span className="text-rose-400 font-semibold ml-1.5">
                              +{s.overtimeMinutes}m OT
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top">
                        <div className={`inline-block px-2.5 py-1 rounded-md border text-xs ${st.surfaceClass}`}>
                          {st.label}
                        </div>
                        <div className="text-[11px] font-mono mt-1 space-y-0.5">
                          {s.isLateInBreak && (
                            <div className="text-rose-400">Late In +{s.lateInBreakMinutes}m</div>
                          )}
                          {s.isLateBreakOut && (
                            <div className="text-amber-300">Late Out +{s.lateBreakOutMinutes}m</div>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right align-top">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-300 hover:underline whitespace-nowrap">
                          {readOnly ? 'View' : 'Open'} <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
