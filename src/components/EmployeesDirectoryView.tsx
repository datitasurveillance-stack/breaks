import React, { useMemo, useState } from 'react';
import { Search, ChevronRight, Users } from 'lucide-react';
import type { EmployeeDaySummary, EmployeeProfile } from '../types/workforce.ts';
import { formatMinutesToDuration } from '../lib/breakCalculator.ts';

interface EmployeesDirectoryViewProps {
  employees: EmployeeProfile[];
  summaries: EmployeeDaySummary[];
  onSelectEmployee: (summary: EmployeeDaySummary) => void;
}

export const EmployeesDirectoryView: React.FC<EmployeesDirectoryViewProps> = ({
  employees,
  summaries,
  onSelectEmployee,
}) => {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');

  const departments = useMemo(
    () => Array.from(new Set([...employees.map((e) => e.department), ...summaries.map((s) => s.department)])).sort(),
    [employees, summaries],
  );

  // Build one card per unique Employee ID combining latest summary + profile
  const directoryCards = useMemo(() => {
    const map = new Map<
      string,
      {
        employeeId: string;
        employeeName: string;
        department: string;
        shiftName: string;
        status: EmployeeProfile['status'];
        customLimit: number;
        latestSummary: EmployeeDaySummary | undefined;
        daysTracked: number;
        totalOvertime: number;
      }
    >();

    for (const emp of employees) {
      map.set(emp.employeeId, {
        employeeId: emp.employeeId,
        employeeName: emp.employeeName,
        department: emp.department,
        shiftName: emp.shiftName,
        status: emp.status,
        customLimit: emp.customBreakLimitMinutes,
        latestSummary: undefined,
        daysTracked: 0,
        totalOvertime: 0,
      });
    }

    for (const s of summaries) {
      const existing = map.get(s.employeeId);
      if (!existing) {
        map.set(s.employeeId, {
          employeeId: s.employeeId,
          employeeName: s.employeeName,
          department: s.department,
          shiftName: s.shiftName,
          status: s.overtimeMinutes > 0 ? 'overtime_flagged' : 'active',
          customLimit: 0,
          latestSummary: s,
          daysTracked: 1,
          totalOvertime: s.overtimeMinutes,
        });
      } else {
        existing.daysTracked += 1;
        existing.totalOvertime += s.overtimeMinutes;
        if (!existing.latestSummary || s.date > existing.latestSummary.date) {
          existing.latestSummary = s;
        }
      }
    }

    return Array.from(map.values())
      .filter((item) => {
        if (deptFilter && item.department !== deptFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            item.employeeId.toLowerCase().includes(q) ||
            item.employeeName.toLowerCase().includes(q) ||
            item.department.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => a.employeeId.localeCompare(b.employeeId));
  }, [employees, summaries, deptFilter, search]);

  const handleOpenPanel = (item: (typeof directoryCards)[number]) => {
    if (item.latestSummary) {
      onSelectEmployee(item.latestSummary);
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const isPit = item.department.toLowerCase().includes('pit');
    onSelectEmployee({
      key: `${item.employeeId}__${today}`,
      employeeId: item.employeeId,
      employeeName: item.employeeName,
      date: today,
      department: item.department,
      shiftName: item.shiftName,
      firstInTime: '10:00',
      lastOutTime: '19:00',
      punchCount: 0,
      calculationMode: 'shift_gaps',
      workSegments: [],
      breakIntervals: [],
      washroomBreaksExcludedCount: 0,
      totalWorkMinutes: 0,
      totalBreakMinutes: 0,
      breakLimitMinutes: item.customLimit || (isPit ? 90 : 120),
      singleBreakCapMinutes: 30,
      gracePeriodMinutes: 5,
      maxBreaksPerShift: isPit ? 3 : 4,
      continuousWorkLimitMinutes: isPit ? 120 : 90,
      maxContinuousWorkMinutes: 0,
      continuousWorkExceeded: false,
      breakCountExceeded: false,
      shiftDurationMinutes: isPit ? 450 : 420,
      overtimeThresholdMinutes: 15,
      expectedShiftStart: '10:00',
      expectedShiftEnd: '19:00',
      lateInBreakMinutes: 0,
      isLateInBreak: false,
      lateBreakInCount: 0,
      lateBreakOutMinutes: 0,
      isLateBreakOut: false,
      lateBreakOutCount: 0,
      lateShiftMinutes: 0,
      isLateShift: false,
      earlyOutMinutes: 0,
      isEarlyOut: false,
      breakOverrunMinutes: 0,
      overtimeMinutes: 0,
      status: 'nominal',
      sources: [],
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-100">
            Employee Interactive Panels
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Select any employee to inspect Break Out / Break In punches, late return delays, supervisor notes, and PDF dossier.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find employee..."
              className="pl-9 pr-3 py-1.5 text-sm border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 placeholder:text-slate-500"
            />
          </div>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium border border-slate-700 rounded-lg bg-[#0B111E] text-slate-200"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
      </div>

      {directoryCards.length === 0 ? (
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-10 text-center">
          <Users className="w-8 h-8 text-slate-600 mx-auto mb-3" />
          <div className="text-sm font-medium text-slate-200">No employees found</div>
          <p className="text-xs text-slate-400 mt-1">
            Import attendance punch records to automatically populate employee interactive panels.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {directoryCards.map((item) => {
            const latest = item.latestSummary;
            return (
              <button
                key={item.employeeId}
                type="button"
                onClick={() => handleOpenPanel(item)}
                className="text-left bg-[#111827] border border-slate-800 rounded-xl p-5 hover:border-teal-500/60 transition-colors cursor-pointer flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400 font-mono">
                    <span className="text-sky-300">{item.employeeId}</span>
                    <span>{item.department}</span>
                  </div>
                  <div className="font-display text-base font-semibold text-slate-100 mt-1">
                    {item.employeeName}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {item.shiftName} · {item.daysTracked} {item.daysTracked === 1 ? 'shift' : 'shifts'} logged
                  </div>
                </div>

                <div className="border-t border-slate-800 pt-3 flex items-center justify-between text-xs">
                  {latest ? (
                    <div className="font-mono tabular-nums text-slate-300">
                      Break <span className={latest.isLateInBreak ? 'text-rose-400' : 'text-teal-300'}>{latest.totalBreakMinutes}m</span>/{latest.breakLimitMinutes}m · Work{' '}
                      {formatMinutesToDuration(latest.totalWorkMinutes)}
                    </div>
                  ) : (
                    <div className="text-slate-500">No shifts logged</div>
                  )}
                  <span className="inline-flex items-center gap-1 font-medium text-teal-300 whitespace-nowrap">
                    Open Panel <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
