import { calculateBreakSummaries, formatMinutesToDuration } from './breakCalculator.ts';
import {
  CURRENT_RULE_GLOBAL_SETTINGS,
  CURRENT_RULE_POLICIES,
  generateThirtyDayDemoRows,
} from './demoDataset.ts';
import type { BreakPolicy, BreakRecord, EmployeeDaySummary } from '../types/workforce.ts';

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadBlob(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function buildThirtyDaySampleSummaries(referenceEndDate?: string): EmployeeDaySummary[] {
  const rows = generateThirtyDayDemoRows(referenceEndDate);
  const syntheticRecords: BreakRecord[] = rows.map((r, i) => ({
    id: `sample_${i}`,
    ...r,
    source: 'text_file',
    calculationMode: 'shift_gaps',
    createdBy: 'sample_export',
  }));
  const policyModels: BreakPolicy[] = CURRENT_RULE_POLICIES.map((p, idx) => ({
    id: `sample_pol_${idx}`,
    ...p,
    createdBy: 'sample_export',
  }));

  return calculateBreakSummaries(syntheticRecords, CURRENT_RULE_GLOBAL_SETTINGS, policyModels, []);
}

export function exportThirtyDaySampleCsv(referenceEndDate?: string): number {
  const summaries = buildThirtyDaySampleSummaries(referenceEndDate);

  const headers = [
    'Date',
    'EmployeeID',
    'EmployeeName',
    'Department',
    'ShiftName',
    'ShiftPunchIn',
    'ShiftPunchOut',
    'NetWorkDuration',
    'Break1_Out',
    'Break1_In',
    'Break1_Min',
    'Break2_Out',
    'Break2_In',
    'Break2_Min',
    'Break3_Out',
    'Break3_In',
    'Break3_Min',
    'Break4_Out',
    'Break4_In',
    'Break4_Min',
    'WashroomExclCount',
    'TotalBreakMin',
    'DailyBreakLimitMin',
    'LateBreakInMin',
    'LateBreakOutMin',
    'LateShiftMin',
    'EarlyOutMin',
    'BreakComplianceStatus',
  ];

  const lines = [headers.join(',')];

  for (const s of summaries) {
    const scheduled = s.breakIntervals.filter((b) => !b.isWashroomExcluded);
    const bCell = (idx: number) => {
      const b = scheduled[idx];
      return b ? [b.start, b.end, b.durationMinutes] : ['', '', 0];
    };

    const statusLabel = s.breakCountExceeded
      ? 'Pit 4th-Break Breach'
      : s.isLateInBreak && s.isLateBreakOut
        ? 'Late Break In & Out'
        : s.isLateInBreak
          ? 'Late Break In'
          : s.isLateBreakOut
            ? 'Late Break Out'
            : 'On Time';

    const row = [
      s.date,
      s.employeeId,
      s.employeeName,
      s.department,
      s.shiftName,
      s.firstInTime,
      s.lastOutTime,
      formatMinutesToDuration(s.totalWorkMinutes),
      ...bCell(0),
      ...bCell(1),
      ...bCell(2),
      ...bCell(3),
      s.washroomBreaksExcludedCount,
      s.totalBreakMinutes,
      s.breakLimitMinutes,
      s.lateInBreakMinutes,
      s.lateBreakOutMinutes,
      s.lateShiftMinutes,
      s.earlyOutMinutes,
      statusLabel,
    ];

    lines.push(row.map(escapeCsvCell).join(','));
  }

  const tag = new Date().toISOString().slice(0, 10);
  downloadBlob(
    lines.join('\n'),
    `BreakPulse_Sample_30Employees_30Days_ClientRef_${tag}.csv`,
    'text/csv;charset=utf-8',
  );
  return summaries.length;
}

export function exportThirtyDayRawPunchesTxt(referenceEndDate?: string): number {
  const rows = generateThirtyDayDemoRows(referenceEndDate);
  const lines = ['EmployeeID,Date,InTime,OutTime,Department,ShiftName,EmployeeName'];
  for (const r of rows) {
    lines.push(
      [r.employeeId, r.date, r.inTime, r.outTime, r.department, r.shiftName, r.employeeName]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  const tag = new Date().toISOString().slice(0, 10);
  downloadBlob(
    lines.join('\n'),
    `BreakPulse_Sample_30Employees_30Days_RawPunches_${tag}.txt`,
    'text/plain;charset=utf-8',
  );
  return rows.length;
}
