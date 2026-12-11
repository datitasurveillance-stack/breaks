import React, { useMemo, useState } from 'react';
import {
  Calendar,
  FileDown,
  Search,
  ChevronDown,
  ChevronRight,
  Clock,
  AlertTriangle,
  LogIn,
  LogOut as LogOutIcon,
  ExternalLink,
  Download,
} from 'lucide-react';
import type {
  EmployeeDaySummary,
  EmployeePeriodReportRow,
  GlobalBreakSettings,
  UserAccount,
} from '../types/workforce.ts';
import {
  formatMinutesToDuration,
  generatePeriodicEmployeeReport,
} from '../lib/breakCalculator.ts';
import { exportPeriodicReportPdf } from '../lib/pdfExport.ts';

interface PeriodicReportsViewProps {
  account: UserAccount;
  summaries: EmployeeDaySummary[];
  settings: Omit<GlobalBreakSettings, 'updatedBy'>;
  onSelectEmployeeDay: (summary: EmployeeDaySummary) => void;
}

export const PeriodicReportsView: React.FC<PeriodicReportsViewProps> = ({
  account,
  summaries,
  settings,
  onSelectEmployeeDay,
}) => {
  const defaultMonth = useMemo(() => {
    if (summaries.length > 0) return summaries[0].date.slice(0, 7);
    return new Date().toISOString().slice(0, 7);
  }, [summaries]);

  const [periodMode, setPeriodMode] = useState<'monthly' | 'custom'>('monthly');
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [startDate, setStartDate] = useState(`${defaultMonth}-01`);
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));

  const [deptFilter, setDeptFilter] = useState('');
  const [shiftFilter, setShiftFilter] = useState('');
  const [search, setSearch] = useState('');

  // Optional ad-hoc schedule override for analyzing specific shifts
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [ovStart, setOvStart] = useState(settings.expectedShiftStart);
  const [ovEnd, setOvEnd] = useState(settings.expectedShiftEnd);
  const [ovLateGrace, setOvLateGrace] = useState(settings.lateShiftGraceMinutes);
  const [ovEarlyGrace, setOvEarlyGrace] = useState(settings.earlyOutGraceMinutes);

  const [expandedEmpId, setExpandedEmpId] = useState<string | null>(null);

  const departments = useMemo(
    () => Array.from(new Set(summaries.map((s) => s.department))).sort(),
    [summaries],
  );
  const shifts = useMemo(
    () => Array.from(new Set(summaries.map((s) => s.shiftName))).sort(),
    [summaries],
  );

  const { rows, matchedDaysCount } = useMemo(
    () =>
      generatePeriodicEmployeeReport(summaries, {
        periodMode,
        month: selectedMonth,
        startDate,
        endDate,
        department: deptFilter,
        shiftName: shiftFilter,
        search,
        overrideSchedule: overrideEnabled
          ? {
              enabled: true,
              expectedShiftStart: ovStart,
              expectedShiftEnd: ovEnd,
              lateShiftGraceMinutes: ovLateGrace,
              earlyOutGraceMinutes: ovEarlyGrace,
            }
          : undefined,
      }),
    [
      summaries,
      periodMode,
      selectedMonth,
      startDate,
      endDate,
      deptFilter,
      shiftFilter,
      search,
      overrideEnabled,
      ovStart,
      ovEnd,
      ovLateGrace,
      ovEarlyGrace,
    ],
  );

  const aggregate = useMemo(() => {
    const totalDays = rows.reduce((a, r) => a + r.daysAnalyzed, 0);
    const totalBreak = rows.reduce((a, r) => a + r.totalBreakMinutes, 0);
    const avgBreakTiming = totalDays > 0 ? Math.round(totalBreak / totalDays) : 0;

    const lateBreakEvents = rows.reduce((a, r) => a + r.lateInBreakCount, 0);
    const lateBreakTotalMin = rows.reduce((a, r) => a + r.totalLateInBreakMinutes, 0);

    const lateShiftEvents = rows.reduce((a, r) => a + r.lateShiftCount, 0);
    const lateShiftTotalMin = rows.reduce((a, r) => a + r.totalLateShiftMinutes, 0);

    const earlyOutEvents = rows.reduce((a, r) => a + r.earlyOutCount, 0);
    const earlyOutTotalMin = rows.reduce((a, r) => a + r.totalEarlyOutMinutes, 0);

    return {
      avgBreakTiming,
      lateBreakEvents,
      avgLateBreakMin: lateBreakEvents > 0 ? Math.round(lateBreakTotalMin / lateBreakEvents) : 0,
      lateShiftEvents,
      avgLateShiftMin: lateShiftEvents > 0 ? Math.round(lateShiftTotalMin / lateShiftEvents) : 0,
      earlyOutEvents,
      avgEarlyOutMin: earlyOutEvents > 0 ? Math.round(earlyOutTotalMin / earlyOutEvents) : 0,
    };
  }, [rows]);

  const periodLabel =
    periodMode === 'monthly' ? `Month ${selectedMonth}` : `${startDate} to ${endDate}`;

  const scheduleSummary = overrideEnabled
    ? `Custom ${ovStart}-${ovEnd} (Late grace ${ovLateGrace}m, Early grace ${ovEarlyGrace}m)`
    : `Policy ${settings.expectedShiftStart}-${settings.expectedShiftEnd} (Late grace ${settings.lateShiftGraceMinutes}m, Early grace ${settings.earlyOutGraceMinutes}m)`;

  const handleExportCsv = (reportRows: EmployeePeriodReportRow[]) => {
    const headers = [
      'Employee ID',
      'Employee Name',
      'Department',
      'Shift',
      'Days Analyzed',
      'Avg Work (min)',
      'Avg Break Timing (min)',
      'Late-In Break Count',
      'Total Late-In Break (min)',
      'Late Shift Count',
      'Total Late Shift (min)',
      'Early Out Punch Count',
      'Total Early Out (min)',
      'Total Overtime (min)',
      'Punctuality %',
    ];
    const csvLines = [
      headers.join(','),
      ...reportRows.map((r) =>
        [
          r.employeeId,
          `"${r.employeeName.replace(/"/g, '""')}"`,
          `"${r.department.replace(/"/g, '""')}"`,
          `"${r.shiftName.replace(/"/g, '""')}"`,
          r.daysAnalyzed,
          r.averageWorkMinutes,
          r.averageBreakMinutes,
          r.lateInBreakCount,
          r.totalLateInBreakMinutes,
          r.lateShiftCount,
          r.totalLateShiftMinutes,
          r.earlyOutCount,
          r.totalEarlyOutMinutes,
          r.totalOvertimeMinutes,
          r.complianceRatePct,
        ].join(','),
      ),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BreakPulse_Periodic_Report_${periodLabel.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-white">
            Monthly &amp; Custom Attendance Reports
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Analyze all daily employee records for average break timing, late-in break returns, late shift arrivals, and early-out punches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => handleExportCsv(rows)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#161F30] border border-slate-700 rounded-lg hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() =>
              exportPeriodicReportPdf(rows, {
                periodLabel,
                department: deptFilter,
                shiftName: shiftFilter,
                scheduleSummary,
                generatedBy: account.email,
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" /> Export Report PDF
          </button>
        </div>
      </div>

      {/* Period & Schedule Configuration Bar */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex p-1 bg-[#0B111E] border border-slate-800 rounded-lg gap-1">
            <button
              type="button"
              onClick={() => setPeriodMode('monthly')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                periodMode === 'monthly'
                  ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              Monthly Basis
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('custom')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                periodMode === 'custom'
                  ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              Custom Date Range
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {periodMode === 'monthly' ? (
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-300">
                <Calendar className="w-4 h-4 text-sky-400" />
                <span>Month:</span>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="px-3 py-1.5 font-mono text-xs border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 focus:border-teal-400 focus:outline-none"
                />
              </label>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-300">
                <Calendar className="w-4 h-4 text-sky-400" />
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="px-3 py-1.5 font-mono text-xs border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 focus:border-teal-400 focus:outline-none"
                />
                <span className="text-slate-500">to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="px-3 py-1.5 font-mono text-xs border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 focus:border-teal-400 focus:outline-none"
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-800">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter employee ID or name..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 placeholder:text-slate-500 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium border border-slate-700 rounded-lg bg-[#0B111E] text-slate-200 focus:border-teal-400 focus:outline-none"
          >
            <option value="" className="bg-slate-900">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d} className="bg-slate-900">{d}</option>
            ))}
          </select>

          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium border border-slate-700 rounded-lg bg-[#0B111E] text-slate-200 focus:border-teal-400 focus:outline-none"
          >
            <option value="" className="bg-slate-900">All Shifts</option>
            {shifts.map((sh) => (
              <option key={sh} value={sh} className="bg-slate-900">{sh}</option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 ml-auto cursor-pointer">
            <input
              type="checkbox"
              checked={overrideEnabled}
              onChange={(e) => setOverrideEnabled(e.target.checked)}
              className="accent-teal-400"
            />
            Custom shift timing benchmark
          </label>
        </div>

        {overrideEnabled && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-800 bg-[#0B111E] p-3 rounded-lg">
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Expected Shift Start
              </label>
              <input
                type="time"
                value={ovStart}
                onChange={(e) => setOvStart(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-700 rounded bg-[#111827] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Expected Shift End
              </label>
              <input
                type="time"
                value={ovEnd}
                onChange={(e) => setOvEnd(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-700 rounded bg-[#111827] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Late Shift Grace (m)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={ovLateGrace}
                onChange={(e) => setOvLateGrace(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-700 rounded bg-[#111827] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Early Out Grace (m)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={ovEarlyGrace}
                onChange={(e) => setOvEarlyGrace(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-700 rounded bg-[#111827] text-slate-100"
              />
            </div>
          </div>
        )}
      </div>

      {/* 4-Column Periodic Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-teal-500/30 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Average Break Timing</span>
            <Clock className="w-4 h-4 text-teal-400" />
          </div>
          <div className="font-mono text-2xl font-semibold text-teal-300 mt-2 tabular-nums">
            {aggregate.avgBreakTiming}m / day
          </div>
          <div className="text-xs text-slate-400 mt-1">
            Across {matchedDaysCount} daily logs · {rows.length} employees
          </div>
        </div>

        <div className="bg-[#111827] border border-amber-500/30 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Late-In Break Timing</span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div
            className={`font-mono text-2xl font-semibold mt-2 tabular-nums ${
              aggregate.lateBreakEvents > 0 ? 'text-amber-300' : 'text-emerald-300'
            }`}
          >
            {aggregate.lateBreakEvents} events
          </div>
          <div className="text-xs text-slate-400 mt-1 tabular-nums">
            Avg +{aggregate.avgLateBreakMin}m over break allowance
          </div>
        </div>

        <div className="bg-[#111827] border border-rose-500/30 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Late Shift Arrivals</span>
            <LogIn className="w-4 h-4 text-rose-400" />
          </div>
          <div
            className={`font-mono text-2xl font-semibold mt-2 tabular-nums ${
              aggregate.lateShiftEvents > 0 ? 'text-rose-300' : 'text-emerald-300'
            }`}
          >
            {aggregate.lateShiftEvents} shifts
          </div>
          <div className="text-xs text-slate-400 mt-1 tabular-nums">
            Avg +{aggregate.avgLateShiftMin}m after expected start
          </div>
        </div>

        <div className="bg-[#111827] border border-violet-500/30 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Early Out Punches</span>
            <LogOutIcon className="w-4 h-4 text-violet-400" />
          </div>
          <div
            className={`font-mono text-2xl font-semibold mt-2 tabular-nums ${
              aggregate.earlyOutEvents > 0 ? 'text-violet-300' : 'text-emerald-300'
            }`}
          >
            {aggregate.earlyOutEvents} punches
          </div>
          <div className="text-xs text-slate-400 mt-1 tabular-nums">
            Avg -{aggregate.avgEarlyOutMin}m before shift end
          </div>
        </div>
      </div>

      {/* Periodic Employee Breakdown Table */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Employee Periodic Analysis ({periodLabel})
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">{scheduleSummary}</p>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {rows.length} employees · {matchedDaysCount} daily records
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No employee daily records match {periodLabel}. Adjust the month/date range or filters above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0E1422] text-xs font-medium text-slate-400">
                  <th className="py-3 px-4 w-8"></th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Dept / Shift</th>
                  <th className="py-3 px-4 text-right">Days</th>
                  <th className="py-3 px-4 text-right">Avg Work</th>
                  <th className="py-3 px-4 text-right">Avg Break Timing</th>
                  <th className="py-3 px-4 text-right">Late-In Break</th>
                  <th className="py-3 px-4 text-right">Late Shift</th>
                  <th className="py-3 px-4 text-right">Early Out Punch</th>
                  <th className="py-3 px-4 text-right">Punctuality</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {rows.map((r) => {
                  const isExpanded = expandedEmpId === r.employeeId;
                  return (
                    <React.Fragment key={r.employeeId}>
                      <tr
                        onClick={() =>
                          setExpandedEmpId(isExpanded ? null : r.employeeId)
                        }
                        className="hover:bg-[#161F30] transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 text-slate-500">
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-teal-400" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-white">{r.employeeName}</div>
                          <div className="text-xs font-mono text-sky-400">{r.employeeId}</div>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <div className="text-slate-200 font-medium">{r.department}</div>
                          <div className="text-slate-400">{r.shiftName}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-300">
                          {r.daysAnalyzed}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-200">
                          {formatMinutesToDuration(r.averageWorkMinutes)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums font-medium text-teal-300">
                          {r.averageBreakMinutes}m/day
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                          {r.lateInBreakCount > 0 ? (
                            <span className="text-rose-300 font-semibold">
                              {r.lateInBreakCount}x (+{r.totalLateInBreakMinutes}m)
                            </span>
                          ) : (
                            <span className="text-slate-500">0</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                          {r.lateShiftCount > 0 ? (
                            <span className="text-amber-300 font-semibold">
                              {r.lateShiftCount}x (+{r.totalLateShiftMinutes}m)
                            </span>
                          ) : (
                            <span className="text-slate-500">0</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                          {r.earlyOutCount > 0 ? (
                            <span className="text-violet-300 font-semibold">
                              {r.earlyOutCount}x (-{r.totalEarlyOutMinutes}m)
                            </span>
                          ) : (
                            <span className="text-slate-500">0</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                          <span
                            className={
                              r.complianceRatePct >= 90
                                ? 'text-emerald-300 font-semibold'
                                : r.complianceRatePct >= 70
                                  ? 'text-amber-300 font-semibold'
                                  : 'text-rose-300 font-semibold'
                            }
                          >
                            {r.complianceRatePct}%
                          </span>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[#0B111E]">
                          <td colSpan={10} className="px-6 py-4">
                            <div className="border border-slate-800 bg-[#111827] rounded-lg overflow-hidden">
                              <div className="px-4 py-2.5 border-b border-slate-800 bg-[#161F30] flex items-center justify-between text-xs">
                                <span className="font-semibold text-white">
                                  Daily Records for {r.employeeName} ({r.employeeId})
                                </span>
                                <span className="font-mono text-slate-400">
                                  Click any day to open Interactive Employee Panel
                                </span>
                              </div>
                              <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                  <tr className="border-b border-slate-800 text-slate-400">
                                    <th className="py-2 px-3">Date</th>
                                    <th className="py-2 px-3">In Punch</th>
                                    <th className="py-2 px-3">Out Punch</th>
                                    <th className="py-2 px-3 text-right">Break Timing</th>
                                    <th className="py-2 px-3 text-right">Late-In Break</th>
                                    <th className="py-2 px-3 text-right">Late Shift</th>
                                    <th className="py-2 px-3 text-right">Early Out</th>
                                    <th className="py-2 px-3 text-right">Panel</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/70">
                                  {r.dailyRecords.map((day) => (
                                    <tr
                                      key={day.key}
                                      onClick={() => onSelectEmployeeDay(day)}
                                      className="hover:bg-[#161F30] cursor-pointer"
                                    >
                                      <td className="py-2 px-3 font-mono tabular-nums text-slate-200">
                                        {day.date}
                                      </td>
                                      <td className="py-2 px-3 font-mono tabular-nums text-slate-300">
                                        {day.firstInTime}
                                        <span className="text-slate-500 ml-1">({day.expectedShiftStart})</span>
                                      </td>
                                      <td className="py-2 px-3 font-mono tabular-nums text-slate-300">
                                        {day.lastOutTime}
                                        <span className="text-slate-500 ml-1">({day.expectedShiftEnd})</span>
                                      </td>
                                      <td className="py-2 px-3 text-right font-mono tabular-nums text-teal-300">
                                        {day.totalBreakMinutes}m / {day.breakLimitMinutes}m
                                      </td>
                                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                                        {day.isLateInBreak ? (
                                          <span className="text-rose-300 font-semibold">
                                            +{day.lateInBreakMinutes}m
                                          </span>
                                        ) : (
                                          <span className="text-emerald-300">On time</span>
                                        )}
                                      </td>
                                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                                        {day.isLateShift ? (
                                          <span className="text-amber-300 font-semibold">
                                            +{day.lateShiftMinutes}m
                                          </span>
                                        ) : (
                                          <span className="text-emerald-300">On time</span>
                                        )}
                                      </td>
                                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                                        {day.isEarlyOut ? (
                                          <span className="text-violet-300 font-semibold">
                                            -{day.earlyOutMinutes}m
                                          </span>
                                        ) : (
                                          <span className="text-emerald-300">Full shift</span>
                                        )}
                                      </td>
                                      <td className="py-2 px-3 text-right">
                                        <span className="inline-flex items-center gap-1 text-sky-400 font-medium">
                                          Open <ExternalLink className="w-3 h-3" />
                                        </span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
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
