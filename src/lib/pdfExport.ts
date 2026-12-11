import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  EmployeeDaySummary,
  EmployeePeriodReportRow,
  GlobalBreakSettings,
} from '../types/workforce.ts';
import { formatMinutesToDuration } from './breakCalculator.ts';

function statusLabel(status: EmployeeDaySummary['status']): string {
  switch (status) {
    case 'critical':
      return 'Overtime + Break Breach';
    case 'overtime':
      return 'Overtime Alert';
    case 'break_overrun':
      return 'Break Exceeded';
    case 'approaching':
      return 'Near Break Limit';
    default:
      return 'Within Limit';
  }
}

export function exportDashboardPdf(
  summaries: EmployeeDaySummary[],
  settings: Omit<GlobalBreakSettings, 'updatedBy'>,
  filterContext: { department: string; shift: string; dateFilter: string; generatedBy: string },
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 72, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('BreakPulse Workforce — Employee Break & Overtime Report', 36, 32);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Generated: ${nowStr} UTC   |   Operator: ${filterContext.generatedBy}   |   Department: ${filterContext.department || 'All'}   |   Shift: ${filterContext.shift || 'All'}   |   Date: ${filterContext.dateFilter || 'All Dates'}`,
    36,
    52,
  );

  const totalEmployees = new Set(summaries.map((s) => s.employeeId)).size;
  const totalBreakMins = summaries.reduce((acc, s) => acc + s.totalBreakMinutes, 0);
  const avgBreak = summaries.length > 0 ? Math.round(totalBreakMins / summaries.length) : 0;
  const breachCount = summaries.filter((s) => s.status === 'break_overrun' || s.status === 'critical').length;
  const overtimeCount = summaries.filter((s) => s.status === 'overtime' || s.status === 'critical').length;

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    `Records: ${summaries.length}   |   Employees: ${totalEmployees}   |   Avg Break: ${avgBreak}m (Default Cap: ${settings.dailyBreakLimitMinutes}m + ${settings.gracePeriodMinutes}m grace)   |   Break Breaches: ${breachCount}   |   Overtime Flags: ${overtimeCount}`,
    36,
    98,
  );

  const tableRows = summaries.map((s) => [
    s.employeeId,
    s.employeeName,
    s.date,
    s.department,
    s.shiftName,
    `${s.firstInTime} - ${s.lastOutTime}`,
    formatMinutesToDuration(s.totalWorkMinutes),
    `${s.totalBreakMinutes}m / ${s.breakLimitMinutes}m`,
    s.overtimeMinutes > 0 ? `+${s.overtimeMinutes}m` : '0m',
    statusLabel(s.status),
  ]);

  autoTable(doc, {
    startY: 114,
    head: [
      [
        'Emp ID',
        'Employee Name',
        'Date',
        'Department',
        'Shift',
        'Window (In-Out)',
        'Work Time',
        'Break / Limit',
        'Overtime',
        'Compliance Status',
      ],
    ],
    body: tableRows,
    styles: { fontSize: 8.5, cellPadding: 5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 9) {
        const val = String(data.cell.raw);
        if (val.includes('Overtime') || val.includes('Breach') || val.includes('Exceeded')) {
          data.cell.styles.textColor = [185, 28, 28];
          data.cell.styles.fontStyle = 'bold';
        } else if (val.includes('Near')) {
          data.cell.styles.textColor = [180, 83, 9];
        } else {
          data.cell.styles.textColor = [21, 128, 61];
        }
      }
    },
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  doc.save(`BreakPulse_Operations_Report_${dateTag}.pdf`);
}

export function exportEmployeePdf(
  selected: EmployeeDaySummary,
  employeeHistory: EmployeeDaySummary[],
  supervisorNote: string,
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 78, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(`Employee Break & Attendance Dossier — ${selected.employeeName}`, 36, 32);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Employee ID: ${selected.employeeId}   |   Department: ${selected.department}   |   Shift: ${selected.shiftName}   |   Generated: ${nowStr}`,
    36,
    52,
  );

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Focus Date: ${selected.date} (${statusLabel(selected.status)})`, 36, 104);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Work Duration: ${formatMinutesToDuration(selected.totalWorkMinutes)}   |   Total Break: ${selected.totalBreakMinutes}m (Limit: ${selected.breakLimitMinutes}m + ${selected.gracePeriodMinutes}m grace)   |   Overtime: ${selected.overtimeMinutes}m`,
    36,
    122,
  );

  if (supervisorNote.trim()) {
    doc.text(`Supervisor Note: ${supervisorNote.trim()}`, 36, 140, { maxWidth: 520 });
  }

  autoTable(doc, {
    startY: supervisorNote.trim() ? 162 : 142,
    head: [['Break #', 'Start Time', 'End Time', 'Duration', 'Single Break Cap Check']],
    body:
      selected.breakIntervals.length > 0
        ? selected.breakIntervals.map((b, i) => [
            `Break ${i + 1}`,
            b.start,
            b.end,
            `${b.durationMinutes} min`,
            b.exceededCap ? `Exceeded (${selected.singleBreakCapMinutes}m cap)` : 'Nominal',
          ])
        : [['—', 'No break gaps recorded', '—', '0 min', 'Nominal']],
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255] },
  });

  const afterBreaksY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 260;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Recorded Shift History', 36, afterBreaksY + 26);

  autoTable(doc, {
    startY: afterBreaksY + 36,
    head: [['Date', 'Shift', 'In - Out', 'Work Time', 'Break / Limit', 'Overtime', 'Status']],
    body: employeeHistory.map((h) => [
      h.date,
      h.shiftName,
      `${h.firstInTime} - ${h.lastOutTime}`,
      formatMinutesToDuration(h.totalWorkMinutes),
      `${h.totalBreakMinutes}m / ${h.breakLimitMinutes}m`,
      h.overtimeMinutes > 0 ? `+${h.overtimeMinutes}m` : '0m',
      statusLabel(h.status),
    ]),
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
  });

  doc.save(`BreakPulse_${selected.employeeId}_${selected.date}.pdf`);
}

export function exportPeriodicReportPdf(
  rows: EmployeePeriodReportRow[],
  context: {
    periodLabel: string;
    department: string;
    shiftName: string;
    scheduleSummary: string;
    generatedBy: string;
  },
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 76, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.text(`BreakPulse Workforce — Periodic Break & Punctuality Report (${context.periodLabel})`, 36, 30);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Generated: ${nowStr} UTC  |  Operator: ${context.generatedBy}  |  Dept: ${context.department || 'All'}  |  Shift: ${context.shiftName || 'All'}  |  Benchmark: ${context.scheduleSummary}`,
    36,
    52,
  );

  const totalDays = rows.reduce((a, r) => a + r.daysAnalyzed, 0);
  const avgBreakAll =
    rows.length > 0
      ? Math.round(rows.reduce((a, r) => a + r.totalBreakMinutes, 0) / Math.max(1, totalDays))
      : 0;
  const totalLateBreaks = rows.reduce((a, r) => a + r.lateInBreakCount, 0);
  const totalLateShifts = rows.reduce((a, r) => a + r.lateShiftCount, 0);
  const totalEarlyOuts = rows.reduce((a, r) => a + r.earlyOutCount, 0);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    `Employees: ${rows.length}   |   Daily Logs Analyzed: ${totalDays}   |   Avg Break Timing: ${avgBreakAll}m   |   Late-In Break Events: ${totalLateBreaks}   |   Late Shift Arrivals: ${totalLateShifts}   |   Early Out Punches: ${totalEarlyOuts}`,
    36,
    100,
  );

  autoTable(doc, {
    startY: 116,
    head: [
      [
        'Emp ID',
        'Employee Name',
        'Dept / Shift',
        'Days',
        'Avg Work',
        'Avg Break Timing',
        'Late-In Break',
        'Late Shift',
        'Early Out Punch',
        'Overtime',
        'Punctuality',
      ],
    ],
    body: rows.map((r) => [
      r.employeeId,
      r.employeeName,
      `${r.department} / ${r.shiftName}`,
      String(r.daysAnalyzed),
      formatMinutesToDuration(r.averageWorkMinutes),
      `${r.averageBreakMinutes}m/day`,
      r.lateInBreakCount > 0 ? `${r.lateInBreakCount}x (${r.totalLateInBreakMinutes}m)` : '0',
      r.lateShiftCount > 0 ? `${r.lateShiftCount}x (${r.totalLateShiftMinutes}m)` : '0',
      r.earlyOutCount > 0 ? `${r.earlyOutCount}x (${r.totalEarlyOutMinutes}m)` : '0',
      r.totalOvertimeMinutes > 0 ? `+${r.totalOvertimeMinutes}m` : '0m',
      `${r.complianceRatePct}%`,
    ]),
    styles: { fontSize: 8.5, cellPadding: 5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const safeSlug = context.periodLabel.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`BreakPulse_Periodic_Report_${safeSlug}.pdf`);
}
