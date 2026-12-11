import type {
  BreakInterval,
  BreakPolicy,
  BreakRecord,
  ComplianceStatus,
  EmployeeDaySummary,
  EmployeePeriodReportRow,
  EmployeeProfile,
  GlobalBreakSettings,
  WorkSegment,
} from '../types/workforce.ts';

export function timeToMinutes(timeStr: string): number {
  const parts = timeStr.trim().split(':').map(Number);
  const h = parts[0] || 0;
  const m = parts[1] || 0;
  const s = parts[2] || 0;
  return h * 60 + m + Math.round(s / 60);
}

export function formatMinutesToDuration(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function resolveEffectiveLimits(
  employeeId: string,
  department: string,
  shiftName: string,
  settings: Omit<GlobalBreakSettings, 'updatedBy'>,
  policies: BreakPolicy[],
  employees: EmployeeProfile[],
) {
  const empProfile = employees.find((e) => e.employeeId.toLowerCase() === employeeId.toLowerCase());
  const policy =
    policies.find(
      (p) =>
        p.department.toLowerCase() === department.toLowerCase() &&
        p.shiftName.toLowerCase() === shiftName.toLowerCase(),
    ) ??
    policies.find((p) => p.department.toLowerCase() === department.toLowerCase() && p.shiftName === '*') ??
    policies.find((p) => p.shiftName.toLowerCase() === shiftName.toLowerCase()) ??
    null;

  // Enforce Casino Pride Current Break System role rules by department even before policies load
  const isPitStaff = department.toLowerCase().includes('pit');
  const defaultMaxBreaks = isPitStaff ? 3 : settings.maxBreaksPerShift;
  const defaultDailyBreakLimit = isPitStaff
    ? Math.min(settings.dailyBreakLimitMinutes, 90)
    : settings.dailyBreakLimitMinutes;

  const dailyBreakLimitMinutes =
    empProfile && empProfile.customBreakLimitMinutes > 0
      ? empProfile.customBreakLimitMinutes
      : policy?.dailyBreakLimitMinutes ?? defaultDailyBreakLimit;

  const singleBreakCapMinutes = policy?.singleBreakCapMinutes ?? settings.singleBreakCapMinutes;
  const shiftDurationMinutes = policy?.shiftDurationMinutes ?? settings.shiftDurationMinutes;
  const overtimeThresholdMinutes = policy?.overtimeThresholdMinutes ?? settings.overtimeThresholdMinutes;
  const maxBreaksPerShift = policy?.maxBreaksPerShift ?? defaultMaxBreaks;
  const continuousWorkLimitMinutes =
    policy?.continuousWorkLimitMinutes ?? settings.continuousWorkLimitMinutes;

  // Smart rotational shift schedule inference when no explicit policy matches
  let inferredStart = settings.expectedShiftStart;
  let inferredEnd = settings.expectedShiftEnd;
  const shiftLower = shiftName.toLowerCase();
  if (shiftLower.includes('16:00') || shiftLower.includes('evening') || shiftLower.includes('shift b')) {
    inferredStart = '16:00';
    inferredEnd = '01:00';
  } else if (shiftLower.includes('22:00') || shiftLower.includes('night') || shiftLower.includes('shift c')) {
    inferredStart = '22:00';
    inferredEnd = '07:00';
  } else if (shiftLower.includes('10:00') || shiftLower.includes('morning') || shiftLower.includes('shift a')) {
    inferredStart = '10:00';
    inferredEnd = '19:00';
  }

  const expectedShiftStart = policy?.expectedShiftStart ?? inferredStart;
  const expectedShiftEnd = policy?.expectedShiftEnd ?? inferredEnd;

  return {
    dailyBreakLimitMinutes,
    singleBreakCapMinutes,
    gracePeriodMinutes: settings.gracePeriodMinutes,
    shiftDurationMinutes,
    overtimeThresholdMinutes,
    expectedShiftStart,
    expectedShiftEnd,
    lateShiftGraceMinutes: settings.lateShiftGraceMinutes,
    earlyOutGraceMinutes: settings.earlyOutGraceMinutes,
    maxBreaksPerShift,
    continuousWorkLimitMinutes,
    washroomExclusionMinutes: settings.washroomExclusionMinutes,
  };
}

export function computeShiftAttendanceFlags(
  firstInTime: string,
  lastOutTime: string,
  expectedShiftStart: string,
  expectedShiftEnd: string,
  lateShiftGraceMinutes: number,
  earlyOutGraceMinutes: number,
) {
  const startM = timeToMinutes(expectedShiftStart);
  let endM = timeToMinutes(expectedShiftEnd);
  const isOvernight = endM <= startM;
  if (isOvernight) endM += 24 * 60;

  let actualInM = timeToMinutes(firstInTime);
  let actualOutM = timeToMinutes(lastOutTime);
  if (isOvernight && actualInM < startM - 180) actualInM += 24 * 60;
  if (actualOutM < actualInM) actualOutM += 24 * 60;

  const rawLateShift = Math.max(0, actualInM - startM);
  const isLateShift = rawLateShift > lateShiftGraceMinutes;
  const lateShiftMinutes = isLateShift ? rawLateShift : 0;

  const rawEarlyOut = Math.max(0, endM - actualOutM);
  const isEarlyOut = rawEarlyOut > earlyOutGraceMinutes;
  const earlyOutMinutes = isEarlyOut ? rawEarlyOut : 0;

  return {
    lateShiftMinutes,
    isLateShift,
    earlyOutMinutes,
    isEarlyOut,
  };
}

export function calculateBreakSummaries(
  records: BreakRecord[],
  settings: Omit<GlobalBreakSettings, 'updatedBy'>,
  policies: BreakPolicy[],
  employees: EmployeeProfile[],
): EmployeeDaySummary[] {
  const grouped = new Map<string, BreakRecord[]>();

  for (const rec of records) {
    const key = `${rec.employeeId}__${rec.date}__${rec.department}__${rec.shiftName}`;
    const list = grouped.get(key) ?? [];
    list.push(rec);
    grouped.set(key, list);
  }

  const summaries: EmployeeDaySummary[] = [];

  for (const [key, group] of grouped.entries()) {
    const sample = group[0];
    const empProfile = employees.find((e) => e.employeeId.toLowerCase() === sample.employeeId.toLowerCase());
    const employeeName =
      empProfile?.employeeName ||
      group.find((r) => r.employeeName && r.employeeName !== r.employeeId)?.employeeName ||
      sample.employeeId;

    const limits = resolveEffectiveLimits(
      sample.employeeId,
      sample.department,
      sample.shiftName,
      settings,
      policies,
      employees,
    );

    const anchorMin = timeToMinutes(limits.expectedShiftStart);
    const shiftOrderMinutes = (t: string) => {
      const m = timeToMinutes(t);
      return m < anchorMin - 180 ? m + 1440 : m;
    };
    const formatMinutesHHMM = (mins: number) => {
      const m = ((mins % 1440) + 1440) % 1440;
      const hh = Math.floor(m / 60);
      const mm = m % 60;
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    };

    const sorted = [...group].sort((a, b) => shiftOrderMinutes(a.inTime) - shiftOrderMinutes(b.inTime));

    const mode = sorted[0].calculationMode || settings.calculationMode;
    const workSegments: WorkSegment[] = [];
    const breakIntervals: BreakInterval[] = [];

    let totalWorkMinutes = 0;
    let totalBreakMinutes = 0;
    let washroomBreaksExcludedCount = 0;

    if (mode === 'direct_break') {
      let scheduledCounter = 0;
      for (const r of sorted) {
        const startM = shiftOrderMinutes(r.inTime);
        let endM = shiftOrderMinutes(r.outTime);
        if (endM < startM) endM += 24 * 60;
        const dur = Math.max(0, endM - startM);
        const isWashroom = dur > 0 && dur <= limits.washroomExclusionMinutes;
        if (isWashroom) {
          washroomBreaksExcludedCount++;
        } else {
          totalBreakMinutes += dur;
          scheduledCounter++;
        }
        const lateInMin = !isWashroom ? Math.max(0, dur - limits.singleBreakCapMinutes) : 0;
        const expectedInStr = formatMinutesHHMM(startM + limits.singleBreakCapMinutes);
        breakIntervals.push({
          start: r.inTime,
          end: r.outTime,
          durationMinutes: dur,
          exceededCap: !isWashroom && dur > limits.singleBreakCapMinutes,
          isWashroomExcluded: isWashroom,
          breakNumber: isWashroom ? 0 : scheduledCounter,
          expectedOut: r.inTime,
          expectedIn: expectedInStr,
          lateOutMinutes: 0,
          lateInMinutes: lateInMin,
          isLateOut: false,
          isLateIn: lateInMin > 0,
        });
        workSegments.push({
          id: r.id,
          inTime: r.inTime,
          outTime: r.outTime,
          durationMinutes: dur,
          source: r.source,
        });
      }
      totalWorkMinutes = Math.max(0, limits.shiftDurationMinutes - totalBreakMinutes);
    } else {
      let prevOutMin: number | null = null;
      let prevOutStr = '';
      let cycleWorkStartMin: number | null = null;
      let scheduledCounter = 0;

      for (const r of sorted) {
        const inM = shiftOrderMinutes(r.inTime);
        let outM = shiftOrderMinutes(r.outTime);
        if (outM < inM) outM += 24 * 60;

        if (prevOutMin !== null) {
          const gapDur = Math.max(0, inM - prevOutMin);
          if (gapDur > 0 && gapDur <= 360) {
            const isWashroom = gapDur <= limits.washroomExclusionMinutes;
            if (isWashroom) {
              washroomBreaksExcludedCount++;
            } else {
              totalBreakMinutes += gapDur;
              scheduledCounter++;
            }

            // Late Break Out = went out for scheduled break past continuousWorkLimitMinutes (+5m tolerance)
            const cycleWorkElapsed = cycleWorkStartMin !== null ? prevOutMin - cycleWorkStartMin : 0;
            const rawLateOut = !isWashroom ? Math.max(0, cycleWorkElapsed - limits.continuousWorkLimitMinutes) : 0;
            const lateOutMinutes = rawLateOut > 5 ? rawLateOut : 0;
            const expectedOutStr =
              cycleWorkStartMin !== null
                ? formatMinutesHHMM(cycleWorkStartMin + limits.continuousWorkLimitMinutes)
                : prevOutStr;

            // Late Break In = returned from scheduled break past singleBreakCapMinutes (30m)
            const lateInMinutes = !isWashroom ? Math.max(0, gapDur - limits.singleBreakCapMinutes) : 0;
            const expectedInStr = formatMinutesHHMM(prevOutMin + limits.singleBreakCapMinutes);

            breakIntervals.push({
              start: prevOutStr,
              end: r.inTime,
              durationMinutes: gapDur,
              exceededCap: !isWashroom && gapDur > limits.singleBreakCapMinutes,
              isWashroomExcluded: isWashroom,
              breakNumber: isWashroom ? 0 : scheduledCounter,
              expectedOut: expectedOutStr,
              expectedIn: expectedInStr,
              lateOutMinutes,
              lateInMinutes,
              isLateOut: lateOutMinutes > 0,
              isLateIn: lateInMinutes > 0,
            });

            if (!isWashroom) {
              cycleWorkStartMin = inM;
            }
          }
        } else {
          cycleWorkStartMin = inM;
        }

        const workDur = Math.max(0, outM - inM);
        totalWorkMinutes += workDur;
        workSegments.push({
          id: r.id,
          inTime: r.inTime,
          outTime: r.outTime,
          durationMinutes: workDur,
          source: r.source,
        });

        prevOutMin = outM;
        prevOutStr = r.outTime;
      }
    }

    const scheduledBreaks = breakIntervals.filter((b) => !b.isWashroomExcluded);
    const effectiveBreakAllowance = limits.dailyBreakLimitMinutes + limits.gracePeriodMinutes;
    const singleCapExcessMinutes = scheduledBreaks.reduce(
      (acc, b) => acc + Math.max(0, b.durationMinutes - limits.singleBreakCapMinutes),
      0,
    );
    const dailyExcessMinutes =
      totalBreakMinutes > effectiveBreakAllowance
        ? totalBreakMinutes - limits.dailyBreakLimitMinutes
        : 0;
    const lateInBreakMinutes = Math.max(singleCapExcessMinutes, dailyExcessMinutes);
    const isLateInBreak = lateInBreakMinutes > 0;
    const lateBreakInCount = scheduledBreaks.filter((b) => b.isLateIn).length;

    const lateBreakOutMinutes = scheduledBreaks.reduce((acc, b) => acc + (b.lateOutMinutes ?? 0), 0);
    const lateBreakOutCount = scheduledBreaks.filter((b) => b.isLateOut).length;
    const isLateBreakOut = lateBreakOutCount > 0;

    const anySingleCapExceeded = scheduledBreaks.some((b) => b.exceededCap);
    const breakCountExceeded = scheduledBreaks.length > limits.maxBreaksPerShift;
    const breakOverrunMinutes = Math.max(0, totalBreakMinutes - limits.dailyBreakLimitMinutes);
    const isBreakBreach =
      totalBreakMinutes > effectiveBreakAllowance || anySingleCapExceeded || breakCountExceeded;

    const maxContinuousWorkMinutes = workSegments.reduce(
      (max, seg) => Math.max(max, seg.durationMinutes),
      0,
    );
    const continuousWorkExceeded =
      maxContinuousWorkMinutes > limits.continuousWorkLimitMinutes + 5;

    const overtimeMinutes = Math.max(0, totalWorkMinutes - limits.shiftDurationMinutes);
    const isOvertime = totalWorkMinutes > limits.shiftDurationMinutes + limits.overtimeThresholdMinutes;

    const firstInTime = sorted[0].inTime;
    const lastOutTime = sorted[sorted.length - 1].outTime;
    const shiftFlags = computeShiftAttendanceFlags(
      firstInTime,
      lastOutTime,
      limits.expectedShiftStart,
      limits.expectedShiftEnd,
      limits.lateShiftGraceMinutes,
      limits.earlyOutGraceMinutes,
    );

    let status: ComplianceStatus = 'nominal';
    if (isBreakBreach && isOvertime) {
      status = 'critical';
    } else if (isOvertime) {
      status = 'overtime';
    } else if (isBreakBreach) {
      status = 'break_overrun';
    } else if (
      (totalBreakMinutes >= limits.dailyBreakLimitMinutes * 0.9 && totalBreakMinutes > 0) ||
      continuousWorkExceeded ||
      isLateBreakOut
    ) {
      status = 'approaching';
    }

    summaries.push({
      key,
      employeeId: sample.employeeId,
      employeeName,
      date: sample.date,
      department: sample.department,
      shiftName: sample.shiftName,
      firstInTime,
      lastOutTime,
      punchCount: sorted.length,
      calculationMode: mode,
      workSegments,
      breakIntervals,
      washroomBreaksExcludedCount,
      totalWorkMinutes,
      totalBreakMinutes,
      breakLimitMinutes: limits.dailyBreakLimitMinutes,
      singleBreakCapMinutes: limits.singleBreakCapMinutes,
      gracePeriodMinutes: limits.gracePeriodMinutes,
      maxBreaksPerShift: limits.maxBreaksPerShift,
      continuousWorkLimitMinutes: limits.continuousWorkLimitMinutes,
      maxContinuousWorkMinutes,
      continuousWorkExceeded,
      breakCountExceeded,
      shiftDurationMinutes: limits.shiftDurationMinutes,
      overtimeThresholdMinutes: limits.overtimeThresholdMinutes,
      expectedShiftStart: limits.expectedShiftStart,
      expectedShiftEnd: limits.expectedShiftEnd,
      lateInBreakMinutes,
      isLateInBreak,
      lateBreakInCount,
      lateBreakOutMinutes,
      isLateBreakOut,
      lateBreakOutCount,
      lateShiftMinutes: shiftFlags.lateShiftMinutes,
      isLateShift: shiftFlags.isLateShift,
      earlyOutMinutes: shiftFlags.earlyOutMinutes,
      isEarlyOut: shiftFlags.isEarlyOut,
      breakOverrunMinutes,
      overtimeMinutes,
      status,
      sources: Array.from(new Set(sorted.map((s) => s.source))),
    });
  }

  return summaries.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return a.employeeId.localeCompare(b.employeeId);
  });
}

export interface PeriodicReportFilterOptions {
  periodMode: 'monthly' | 'custom';
  month: string;
  startDate: string;
  endDate: string;
  department: string;
  shiftName: string;
  search: string;
  overrideSchedule?: {
    enabled: boolean;
    expectedShiftStart: string;
    expectedShiftEnd: string;
    lateShiftGraceMinutes: number;
    earlyOutGraceMinutes: number;
  };
}

export function generatePeriodicEmployeeReport(
  summaries: EmployeeDaySummary[],
  options: PeriodicReportFilterOptions,
): {
  rows: EmployeePeriodReportRow[];
  matchedDaysCount: number;
} {
  const filteredDays = summaries
    .filter((s) => {
      if (options.periodMode === 'monthly') {
        if (options.month && !s.date.startsWith(options.month)) return false;
      } else {
        if (options.startDate && s.date < options.startDate) return false;
        if (options.endDate && s.date > options.endDate) return false;
      }
      if (options.department && s.department !== options.department) return false;
      if (options.shiftName && s.shiftName !== options.shiftName) return false;
      if (options.search.trim()) {
        const q = options.search.trim().toLowerCase();
        if (
          !s.employeeId.toLowerCase().includes(q) &&
          !s.employeeName.toLowerCase().includes(q) &&
          !s.department.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    })
    .map((s) => {
      if (!options.overrideSchedule?.enabled) return s;
      const flags = computeShiftAttendanceFlags(
        s.firstInTime,
        s.lastOutTime,
        options.overrideSchedule.expectedShiftStart,
        options.overrideSchedule.expectedShiftEnd,
        options.overrideSchedule.lateShiftGraceMinutes,
        options.overrideSchedule.earlyOutGraceMinutes,
      );
      return {
        ...s,
        expectedShiftStart: options.overrideSchedule.expectedShiftStart,
        expectedShiftEnd: options.overrideSchedule.expectedShiftEnd,
        lateShiftMinutes: flags.lateShiftMinutes,
        isLateShift: flags.isLateShift,
        earlyOutMinutes: flags.earlyOutMinutes,
        isEarlyOut: flags.isEarlyOut,
      };
    });

  const byEmployee = new Map<string, EmployeeDaySummary[]>();
  for (const day of filteredDays) {
    const existing = byEmployee.get(day.employeeId) ?? [];
    existing.push(day);
    byEmployee.set(day.employeeId, existing);
  }

  const rows: EmployeePeriodReportRow[] = [];

  for (const [employeeId, days] of byEmployee.entries()) {
    const sortedDays = [...days].sort((a, b) => b.date.localeCompare(a.date));
    const latest = sortedDays[0];
    const count = sortedDays.length;

    const totalWorkMinutes = sortedDays.reduce((acc, d) => acc + d.totalWorkMinutes, 0);
    const totalBreakMinutes = sortedDays.reduce((acc, d) => acc + d.totalBreakMinutes, 0);
    const totalOvertimeMinutes = sortedDays.reduce((acc, d) => acc + d.overtimeMinutes, 0);

    const lateInBreakDays = sortedDays.filter((d) => d.isLateInBreak);
    const totalLateInBreakMinutes = lateInBreakDays.reduce((acc, d) => acc + d.lateInBreakMinutes, 0);

    const lateShiftDays = sortedDays.filter((d) => d.isLateShift);
    const totalLateShiftMinutes = lateShiftDays.reduce((acc, d) => acc + d.lateShiftMinutes, 0);

    const earlyOutDays = sortedDays.filter((d) => d.isEarlyOut);
    const totalEarlyOutMinutes = earlyOutDays.reduce((acc, d) => acc + d.earlyOutMinutes, 0);

    const compliantDays = sortedDays.filter(
      (d) => !d.isLateInBreak && !d.isLateShift && !d.isEarlyOut && !d.breakCountExceeded,
    ).length;

    rows.push({
      employeeId,
      employeeName: latest.employeeName,
      department: latest.department,
      shiftName: latest.shiftName,
      daysAnalyzed: count,
      totalWorkMinutes,
      averageWorkMinutes: Math.round(totalWorkMinutes / count),
      totalBreakMinutes,
      averageBreakMinutes: Math.round(totalBreakMinutes / count),
      lateInBreakCount: lateInBreakDays.length,
      totalLateInBreakMinutes,
      avgLateInBreakMinutes:
        lateInBreakDays.length > 0 ? Math.round(totalLateInBreakMinutes / lateInBreakDays.length) : 0,
      lateShiftCount: lateShiftDays.length,
      totalLateShiftMinutes,
      avgLateShiftMinutes:
        lateShiftDays.length > 0 ? Math.round(totalLateShiftMinutes / lateShiftDays.length) : 0,
      earlyOutCount: earlyOutDays.length,
      totalEarlyOutMinutes,
      avgEarlyOutMinutes:
        earlyOutDays.length > 0 ? Math.round(totalEarlyOutMinutes / earlyOutDays.length) : 0,
      totalOvertimeMinutes,
      complianceRatePct: Math.round((compliantDays / count) * 100),
      dailyRecords: sortedDays,
    });
  }

  rows.sort((a, b) => a.employeeId.localeCompare(b.employeeId));
  return { rows, matchedDaysCount: filteredDays.length };
}
