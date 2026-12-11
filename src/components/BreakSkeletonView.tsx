import React, { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Lightbulb, AlertTriangle, Users, ChevronLeft, ChevronRight } from 'lucide-react';
import type { EmployeeDaySummary, GlobalBreakSettings } from '../types/workforce.ts';

interface BreakSkeletonViewProps {
  summaries: EmployeeDaySummary[];
  settings: Omit<GlobalBreakSettings, 'updatedBy'>;
  onSelectEmployee: (summary: EmployeeDaySummary) => void;
  onSeedDemo: () => Promise<void>;
  seedingDemo: boolean;
}

export const BreakSkeletonView: React.FC<BreakSkeletonViewProps> = ({
  summaries,
  settings,
  onSelectEmployee,
  onSeedDemo,
  seedingDemo,
}) => {
  const dates = useMemo(
    () => Array.from(new Set(summaries.map((s) => s.date))).sort().reverse(),
    [summaries],
  );
  const departments = useMemo(
    () => Array.from(new Set(summaries.map((s) => s.department))).sort(),
    [summaries],
  );
  const shifts = useMemo(
    () => Array.from(new Set(summaries.map((s) => s.shiftName))).sort(),
    [summaries],
  );

  const [selectedDate, setSelectedDate] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [shiftFilter, setShiftFilter] = useState('');

  const activeDate = selectedDate || dates[0] || '';

  const rows = useMemo(() => {
    return summaries
      .filter((s) => {
        if (activeDate && s.date !== activeDate) return false;
        if (deptFilter && s.department !== deptFilter) return false;
        if (shiftFilter && s.shiftName !== shiftFilter) return false;
        return true;
      })
      .sort((a, b) => a.employeeId.localeCompare(b.employeeId));
  }, [summaries, activeDate, deptFilter, shiftFilter]);

  const formatWorkSeg = (s: EmployeeDaySummary, idx: number) => {
    const seg = s.workSegments[idx];
    if (!seg) return '—';
    return `${seg.inTime} – ${seg.outTime}`;
  };

  const renderBreakCell = (s: EmployeeDaySummary, breakIdx: number) => {
    const scheduled = s.breakIntervals.filter((b) => !b.isWashroomExcluded);
    if (breakIdx === 3 && s.maxBreaksPerShift === 3 && !scheduled[3]) {
      return <span className="text-[11px] text-violet-300/80">N/A (3-break max)</span>;
    }
    const brk = scheduled[breakIdx];
    if (!brk) return <span className="text-slate-600">—</span>;
    const isFourthPitViolation = breakIdx === 3 && s.maxBreaksPerShift === 3;
    const hasLateIn = brk.isLateIn || brk.exceededCap;
    const hasLateOut = brk.isLateOut;

    return (
      <div
        className={`rounded-md px-2 py-1 border ${
          isFourthPitViolation
            ? 'bg-violet-500/15 border-violet-500/40 text-violet-200'
            : hasLateIn
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
              : hasLateOut
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                : 'bg-sky-500/10 border-sky-500/20 text-sky-200'
        }`}
      >
        <div className="font-mono tabular-nums text-[11px] font-semibold">
          {brk.start} – {brk.end}
        </div>
        <div className="text-[10px] font-mono tabular-nums mt-0.5 flex flex-wrap items-center gap-1.5">
          <span>{brk.durationMinutes}m</span>
          {hasLateIn && <span className="text-rose-300 font-semibold">+{brk.lateInMinutes}m In</span>}
          {hasLateOut && <span className="text-amber-300 font-semibold">+{brk.lateOutMinutes}m Out</span>}
          {isFourthPitViolation && <span className="text-violet-300 font-semibold">4th!</span>}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-white">
            Current Break Time Skeleton &amp; Rules
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Live cycle-by-cycle schedule matrix enforcing Current Break System rules (90m continuous work / 30m break, washroom gaps &le;{settings.washroomExclusionMinutes}m excluded).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {dates.length > 0 && (
            <div className="inline-flex items-center gap-1 bg-[#111827] border border-slate-700 rounded-lg px-1.5 py-1">
              <button
                type="button"
                aria-label="Previous day"
                onClick={() => {
                  const idx = dates.indexOf(activeDate);
                  if (idx >= 0 && idx < dates.length - 1) setSelectedDate(dates[idx + 1]);
                }}
                disabled={dates.indexOf(activeDate) >= dates.length - 1}
                className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <input
                type="date"
                value={activeDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
                className="px-1.5 py-0.5 text-xs font-mono text-slate-100 bg-transparent focus:outline-none cursor-pointer"
              />
              <button
                type="button"
                aria-label="Next day"
                onClick={() => {
                  const idx = dates.indexOf(activeDate);
                  if (idx > 0) setSelectedDate(dates[idx - 1]);
                }}
                disabled={dates.indexOf(activeDate) <= 0}
                className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <select
                value={activeDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-2 py-0.5 text-xs font-mono border-l border-slate-700 bg-transparent text-teal-300 focus:outline-none cursor-pointer"
              >
                {dates.map((dt) => (
                  <option key={dt} value={dt} className="bg-slate-900">
                    {dt}
                  </option>
                ))}
              </select>
            </div>
          )}
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium border border-slate-700 rounded-lg bg-[#111827] text-slate-200 focus:border-teal-400 focus:outline-none"
          >
            <option value="" className="bg-slate-900">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d} className="bg-slate-900">
                {d}
              </option>
            ))}
          </select>
          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium border border-slate-700 rounded-lg bg-[#111827] text-slate-200 focus:border-teal-400 focus:outline-none"
          >
            <option value="" className="bg-slate-900">All Shifts</option>
            {shifts.map((sh) => (
              <option key={sh} value={sh} className="bg-slate-900">
                {sh}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Break Time Skeleton Matrix */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-teal-400" />
            <h3 className="font-display text-base font-semibold text-white">
              Break Time Skeleton {activeDate ? `(${activeDate})` : ''}
            </h3>
          </div>
          <span className="text-xs font-mono text-slate-400">
            Click any employee row to inspect punch edits &amp; washroom exclusions
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Users className="w-8 h-8 text-slate-600 mx-auto" />
            <div className="text-sm font-medium text-white">No shift logs loaded for Break Skeleton</div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Load the 30-employee × 30-day rotational dataset (Vishal, Karan, Suhas, Naman, plus 26 more Dealer, DI, Inspector, and Pit Staff records) to view the live Current Break Time Skeleton.
            </p>
            <button
              type="button"
              disabled={seedingDemo}
              onClick={() => void onSeedDemo()}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 disabled:opacity-50 cursor-pointer"
            >
              {seedingDemo ? 'Loading 30 Employees (30 Days)...' : 'Load 30 Demo Employees (30 Days)'}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1160px]">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0E1422] text-[11px] font-semibold">
                  <th className="py-3 px-3 text-slate-400">Emp</th>
                  <th className="py-3 px-3 bg-emerald-500/10 text-emerald-300">Punch IN</th>
                  <th className="py-3 px-3 bg-amber-500/10 text-amber-300">Work 1 (90m)</th>
                  <th className="py-3 px-3 bg-sky-500/10 text-sky-300">1st Break</th>
                  <th className="py-3 px-3 bg-amber-500/10 text-amber-300">Work 2 (90m)</th>
                  <th className="py-3 px-3 bg-sky-500/10 text-sky-300">2nd Break</th>
                  <th className="py-3 px-3 bg-amber-500/10 text-amber-300">Work 3 (90m)</th>
                  <th className="py-3 px-3 bg-sky-500/10 text-sky-300">3rd Break</th>
                  <th className="py-3 px-3 bg-amber-500/10 text-amber-300">Work 4 (90m)</th>
                  <th className="py-3 px-3 bg-sky-500/10 text-sky-300">4th Break</th>
                  <th className="py-3 px-3 bg-amber-500/10 text-amber-300">Final Work</th>
                  <th className="py-3 px-3 bg-emerald-500/10 text-emerald-300">Punch OUT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs">
                {rows.map((s) => {
                  const lastSegIdx = s.workSegments.length - 1;
                  return (
                    <tr
                      key={s.key}
                      onClick={() => onSelectEmployee(s)}
                      className="hover:bg-[#161F30] transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-3">
                        <div className="font-medium text-white">{s.employeeName}</div>
                        <div className="text-[11px] text-slate-400">
                          {s.department} · {s.shiftName.split(' ')[0]} {s.shiftName.split(' ')[1] ?? ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums font-semibold text-emerald-300 bg-emerald-500/5">
                        {s.firstInTime}
                        {s.isLateShift && (
                          <div className="text-[10px] text-rose-400 font-normal">+{s.lateShiftMinutes}m late</div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-300">{formatWorkSeg(s, 0)}</td>
                      <td className="py-3 px-2">{renderBreakCell(s, 0)}</td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-300">{formatWorkSeg(s, 1)}</td>
                      <td className="py-3 px-2">{renderBreakCell(s, 1)}</td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-300">{formatWorkSeg(s, 2)}</td>
                      <td className="py-3 px-2">{renderBreakCell(s, 2)}</td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-300">
                        {s.workSegments.length > 4 ? formatWorkSeg(s, 3) : '—'}
                      </td>
                      <td className="py-3 px-2">{renderBreakCell(s, 3)}</td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-300">
                        {lastSegIdx >= 0 ? formatWorkSeg(s, lastSegIdx) : '—'}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums font-semibold text-emerald-300 bg-emerald-500/5">
                        {s.lastOutTime}
                        {s.isEarlyOut && (
                          <div className="text-[10px] text-amber-300 font-normal">-{s.earlyOutMinutes}m early</div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Active Rules & Operational Suggestions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <CheckCircle2 className="w-4 h-4 text-teal-400" />
            <h3 className="font-display text-base font-semibold text-white">
              Active Current Break System Rules
            </h3>
          </div>
          <ul className="space-y-2.5 text-sm text-slate-300">
            <li className="flex items-start gap-2.5">
              <span className="font-mono text-xs font-semibold text-teal-400 mt-0.5">01</span>
              <span>
                <strong className="text-white">90m Work / 30m Break Cycle:</strong> Rotational 9-hour shifts (Shift A 10:00–19:00, Shift B 16:00–01:00, Shift C 22:00–07:00). Legacy 80m/20m rules are excluded.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-mono text-xs font-semibold text-teal-400 mt-0.5">02</span>
              <span>
                <strong className="text-white">Dealers, DI &amp; Inspectors:</strong> Up to <strong className="text-white">4 scheduled breaks</strong> (30m each = 120m total allowance; 7h net duty).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-mono text-xs font-semibold text-teal-400 mt-0.5">03</span>
              <span>
                <strong className="text-white">Pit Staff Restriction:</strong> Strictly capped at <strong className="text-white">3 breaks only</strong> (90m total break allowance; 7h 30m net duty). Taking a 4th break triggers an automatic compliance breach.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-mono text-xs font-semibold text-teal-400 mt-0.5">04</span>
              <span>
                <strong className="text-white">Washroom Exclusion:</strong> Short gaps &le; {settings.washroomExclusionMinutes} minutes are automatically excluded from scheduled break totals and break counts.
              </span>
            </li>
          </ul>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <Lightbulb className="w-4 h-4 text-amber-400" />
            <h3 className="font-display text-base font-semibold text-white">
              Operational Suggestions for Casino Floor Managers
            </h3>
          </div>
          <ul className="space-y-2.5 text-sm text-slate-300">
            <li className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
              <span>
                <strong className="text-white">Overnight Midnight Rollover (Shift B &amp; C):</strong> Shift B ends at 01:00 AM (not 1:00 PM as printed on the paper skeleton). The calculator automatically rolls post-midnight punches forward so 23:30–00:00 breaks compute accurately.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
              <span>
                <strong className="text-white">Pit Staff 3-Break Pacing:</strong> Space Pit Staff rotations to ~110–115m blocks rather than 90m so all 3 breaks remain evenly distributed across the 9-hour window without leaving tables uncovered in the final 2 hours.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
              <span>
                <strong className="text-white">Short Washroom vs. Meal Breaks:</strong> Keep biometric terminals tagged cleanly—any gap &le; {settings.washroomExclusionMinutes}m is ignored for break limits, whereas 11–30m counts toward the 3 or 4 break quota.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
              <span>
                <strong className="text-white">30-Day Trend Audits:</strong> Open <em className="text-slate-100">Monthly &amp; Custom Reports</em> to review 30-day averages for Late-In Break overruns (30m+), Late Shift arrivals, and Early Out punches before payroll close.
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
