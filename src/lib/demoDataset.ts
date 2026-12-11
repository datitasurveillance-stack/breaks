import type { ParsedAttendanceRow } from './parser.ts';
import type { BreakPolicy, GlobalBreakSettings } from '../types/workforce.ts';

export interface DemoEmployeeDef {
  employeeId: string;
  employeeName: string;
  department: 'Dealer' | 'DI' | 'Inspector' | 'Pit Staff';
  shiftName: string;
  shiftStartHour: number;
  shiftStartMinute: number;
  maxBreaks: 3 | 4;
}

export const DEMO_EMPLOYEES: DemoEmployeeDef[] = [
  {
    employeeId: 'EMP-001',
    employeeName: 'Vishal Sharma',
    department: 'Dealer',
    shiftName: 'Shift A (10:00-19:00)',
    shiftStartHour: 10,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-002',
    employeeName: 'Karan Malhotra',
    department: 'Dealer',
    shiftName: 'Shift B (16:00-01:00)',
    shiftStartHour: 16,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-003',
    employeeName: 'Suhas Kulkarni',
    department: 'Dealer',
    shiftName: 'Shift A (10:00-19:00)',
    shiftStartHour: 10,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-004',
    employeeName: 'Naman Verma',
    department: 'Dealer',
    shiftName: 'Shift C (22:00-07:00)',
    shiftStartHour: 22,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-005',
    employeeName: 'Riya Nair',
    department: 'DI',
    shiftName: 'Shift A (10:00-19:00)',
    shiftStartHour: 10,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-006',
    employeeName: 'Arjun Desai',
    department: 'DI',
    shiftName: 'Shift B (16:00-01:00)',
    shiftStartHour: 16,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-007',
    employeeName: 'Priya Menon',
    department: 'Inspector',
    shiftName: 'Shift A (10:00-19:00)',
    shiftStartHour: 10,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-008',
    employeeName: 'Kabir Joshi',
    department: 'Inspector',
    shiftName: 'Shift C (22:00-07:00)',
    shiftStartHour: 22,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-009',
    employeeName: 'Vikram Rathore',
    department: 'Pit Staff',
    shiftName: 'Shift A (10:00-19:00)',
    shiftStartHour: 10,
    shiftStartMinute: 0,
    maxBreaks: 3,
  },
  {
    employeeId: 'EMP-010',
    employeeName: 'Ananya Rao',
    department: 'Pit Staff',
    shiftName: 'Shift B (16:00-01:00)',
    shiftStartHour: 16,
    shiftStartMinute: 0,
    maxBreaks: 3,
  },
  {
    employeeId: 'EMP-011',
    employeeName: 'Aarav Mehta',
    department: 'Dealer',
    shiftName: 'Shift B (16:00-01:00)',
    shiftStartHour: 16,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-012',
    employeeName: 'Neha Kapoor',
    department: 'Dealer',
    shiftName: 'Shift C (22:00-07:00)',
    shiftStartHour: 22,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-013',
    employeeName: 'Rohan Sawant',
    department: 'Dealer',
    shiftName: 'Shift A (10:00-19:00)',
    shiftStartHour: 10,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-014',
    employeeName: 'Ishita Chatterjee',
    department: 'Dealer',
    shiftName: 'Shift B (16:00-01:00)',
    shiftStartHour: 16,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-015',
    employeeName: 'Siddharth Iyer',
    department: 'Dealer',
    shiftName: 'Shift C (22:00-07:00)',
    shiftStartHour: 22,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-016',
    employeeName: 'Pooja Deshmukh',
    department: 'Dealer',
    shiftName: 'Shift A (10:00-19:00)',
    shiftStartHour: 10,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-017',
    employeeName: 'Aditya Verma',
    department: 'DI',
    shiftName: 'Shift C (22:00-07:00)',
    shiftStartHour: 22,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-018',
    employeeName: 'Meera Krishnan',
    department: 'DI',
    shiftName: 'Shift A (10:00-19:00)',
    shiftStartHour: 10,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-019',
    employeeName: 'Tanmay Kulkarni',
    department: 'DI',
    shiftName: 'Shift B (16:00-01:00)',
    shiftStartHour: 16,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-020',
    employeeName: 'Shreya Banerjee',
    department: 'DI',
    shiftName: 'Shift C (22:00-07:00)',
    shiftStartHour: 22,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-021',
    employeeName: 'Devansh Patel',
    department: 'DI',
    shiftName: 'Shift A (10:00-19:00)',
    shiftStartHour: 10,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-022',
    employeeName: 'Kavya Sengupta',
    department: 'Inspector',
    shiftName: 'Shift B (16:00-01:00)',
    shiftStartHour: 16,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-023',
    employeeName: 'Harshvardhan Singh',
    department: 'Inspector',
    shiftName: 'Shift A (10:00-19:00)',
    shiftStartHour: 10,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-024',
    employeeName: 'Sneha Tiwari',
    department: 'Inspector',
    shiftStartHour: 16,
    shiftStartMinute: 0,
    shiftName: 'Shift B (16:00-01:00)',
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-025',
    employeeName: 'Pranav Kulkarni',
    department: 'Inspector',
    shiftName: 'Shift C (22:00-07:00)',
    shiftStartHour: 22,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-026',
    employeeName: 'Anjali Gokhale',
    department: 'Inspector',
    shiftName: 'Shift A (10:00-19:00)',
    shiftStartHour: 10,
    shiftStartMinute: 0,
    maxBreaks: 4,
  },
  {
    employeeId: 'EMP-027',
    employeeName: 'Manish Thakur',
    department: 'Pit Staff',
    shiftName: 'Shift C (22:00-07:00)',
    shiftStartHour: 22,
    shiftStartMinute: 0,
    maxBreaks: 3,
  },
  {
    employeeId: 'EMP-028',
    employeeName: 'Divya Shetty',
    department: 'Pit Staff',
    shiftName: 'Shift A (10:00-19:00)',
    shiftStartHour: 10,
    shiftStartMinute: 0,
    maxBreaks: 3,
  },
  {
    employeeId: 'EMP-029',
    employeeName: 'Kunal Gaikwad',
    department: 'Pit Staff',
    shiftName: 'Shift B (16:00-01:00)',
    shiftStartHour: 16,
    shiftStartMinute: 0,
    maxBreaks: 3,
  },
  {
    employeeId: 'EMP-030',
    employeeName: 'Ritika Chawla',
    department: 'Pit Staff',
    shiftName: 'Shift C (22:00-07:00)',
    shiftStartHour: 22,
    shiftStartMinute: 0,
    maxBreaks: 3,
  },
];

export const CURRENT_RULE_GLOBAL_SETTINGS: Omit<GlobalBreakSettings, 'updatedBy'> = {
  dailyBreakLimitMinutes: 120,
  singleBreakCapMinutes: 30,
  gracePeriodMinutes: 5,
  shiftDurationMinutes: 420,
  overtimeThresholdMinutes: 15,
  expectedShiftStart: '10:00',
  expectedShiftEnd: '19:00',
  lateShiftGraceMinutes: 10,
  earlyOutGraceMinutes: 10,
  maxBreaksPerShift: 4,
  continuousWorkLimitMinutes: 90,
  washroomExclusionMinutes: 10,
  calculationMode: 'shift_gaps',
  autoAlertManagers: true,
  overtimeAlertsEnabled: false,
  adminPortalLabel: 'Executive Admin Console',
  managerPortalLabel: 'Department Manager Portal',
};

export const CURRENT_RULE_POLICIES: Omit<BreakPolicy, 'id' | 'createdBy'>[] = [
  {
    department: 'Dealer',
    shiftName: 'Shift A (10:00-19:00)',
    dailyBreakLimitMinutes: 120,
    singleBreakCapMinutes: 30,
    shiftDurationMinutes: 420,
    overtimeThresholdMinutes: 15,
    expectedShiftStart: '10:00',
    expectedShiftEnd: '19:00',
    maxBreaksPerShift: 4,
    continuousWorkLimitMinutes: 90,
  },
  {
    department: 'Dealer',
    shiftName: 'Shift B (16:00-01:00)',
    dailyBreakLimitMinutes: 120,
    singleBreakCapMinutes: 30,
    shiftDurationMinutes: 420,
    overtimeThresholdMinutes: 15,
    expectedShiftStart: '16:00',
    expectedShiftEnd: '01:00',
    maxBreaksPerShift: 4,
    continuousWorkLimitMinutes: 90,
  },
  {
    department: 'Dealer',
    shiftName: 'Shift C (22:00-07:00)',
    dailyBreakLimitMinutes: 120,
    singleBreakCapMinutes: 30,
    shiftDurationMinutes: 420,
    overtimeThresholdMinutes: 15,
    expectedShiftStart: '22:00',
    expectedShiftEnd: '07:00',
    maxBreaksPerShift: 4,
    continuousWorkLimitMinutes: 90,
  },
  {
    department: 'DI',
    shiftName: 'Shift A (10:00-19:00)',
    dailyBreakLimitMinutes: 120,
    singleBreakCapMinutes: 30,
    shiftDurationMinutes: 420,
    overtimeThresholdMinutes: 15,
    expectedShiftStart: '10:00',
    expectedShiftEnd: '19:00',
    maxBreaksPerShift: 4,
    continuousWorkLimitMinutes: 90,
  },
  {
    department: 'DI',
    shiftName: 'Shift B (16:00-01:00)',
    dailyBreakLimitMinutes: 120,
    singleBreakCapMinutes: 30,
    shiftDurationMinutes: 420,
    overtimeThresholdMinutes: 15,
    expectedShiftStart: '16:00',
    expectedShiftEnd: '01:00',
    maxBreaksPerShift: 4,
    continuousWorkLimitMinutes: 90,
  },
  {
    department: 'DI',
    shiftName: 'Shift C (22:00-07:00)',
    dailyBreakLimitMinutes: 120,
    singleBreakCapMinutes: 30,
    shiftDurationMinutes: 420,
    overtimeThresholdMinutes: 15,
    expectedShiftStart: '22:00',
    expectedShiftEnd: '07:00',
    maxBreaksPerShift: 4,
    continuousWorkLimitMinutes: 90,
  },
  {
    department: 'Inspector',
    shiftName: 'Shift A (10:00-19:00)',
    dailyBreakLimitMinutes: 120,
    singleBreakCapMinutes: 30,
    shiftDurationMinutes: 420,
    overtimeThresholdMinutes: 15,
    expectedShiftStart: '10:00',
    expectedShiftEnd: '19:00',
    maxBreaksPerShift: 4,
    continuousWorkLimitMinutes: 90,
  },
  {
    department: 'Inspector',
    shiftName: 'Shift B (16:00-01:00)',
    dailyBreakLimitMinutes: 120,
    singleBreakCapMinutes: 30,
    shiftDurationMinutes: 420,
    overtimeThresholdMinutes: 15,
    expectedShiftStart: '16:00',
    expectedShiftEnd: '01:00',
    maxBreaksPerShift: 4,
    continuousWorkLimitMinutes: 90,
  },
  {
    department: 'Inspector',
    shiftName: 'Shift C (22:00-07:00)',
    dailyBreakLimitMinutes: 120,
    singleBreakCapMinutes: 30,
    shiftDurationMinutes: 420,
    overtimeThresholdMinutes: 15,
    expectedShiftStart: '22:00',
    expectedShiftEnd: '07:00',
    maxBreaksPerShift: 4,
    continuousWorkLimitMinutes: 90,
  },
  {
    department: 'Pit Staff',
    shiftName: 'Shift A (10:00-19:00)',
    dailyBreakLimitMinutes: 90,
    singleBreakCapMinutes: 30,
    shiftDurationMinutes: 450,
    overtimeThresholdMinutes: 15,
    expectedShiftStart: '10:00',
    expectedShiftEnd: '19:00',
    maxBreaksPerShift: 3,
    continuousWorkLimitMinutes: 120,
  },
  {
    department: 'Pit Staff',
    shiftName: 'Shift B (16:00-01:00)',
    dailyBreakLimitMinutes: 90,
    singleBreakCapMinutes: 30,
    shiftDurationMinutes: 450,
    overtimeThresholdMinutes: 15,
    expectedShiftStart: '16:00',
    expectedShiftEnd: '01:00',
    maxBreaksPerShift: 3,
    continuousWorkLimitMinutes: 120,
  },
  {
    department: 'Pit Staff',
    shiftName: 'Shift C (22:00-07:00)',
    dailyBreakLimitMinutes: 90,
    singleBreakCapMinutes: 30,
    shiftDurationMinutes: 450,
    overtimeThresholdMinutes: 15,
    expectedShiftStart: '22:00',
    expectedShiftEnd: '07:00',
    maxBreaksPerShift: 3,
    continuousWorkLimitMinutes: 120,
  },
];

function formatClock(totalMinutesFromMidnight: number): string {
  const m = ((totalMinutesFromMidnight % 1440) + 1440) % 1440;
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function generateThirtyDayDemoRows(referenceEndDate?: string): ParsedAttendanceRow[] {
  const endDate = referenceEndDate ? new Date(`${referenceEndDate}T12:00:00Z`) : new Date();
  const rows: ParsedAttendanceRow[] = [];

  for (let dayOffset = 29; dayOffset >= 0; dayOffset--) {
    const d = new Date(endDate);
    d.setUTCDate(endDate.getUTCDate() - dayOffset);
    const dateStr = d.toISOString().slice(0, 10);

    DEMO_EMPLOYEES.forEach((emp, empIdx) => {
      const seed = (dayOffset * 13 + empIdx * 7) % 29;
      const baseStart = emp.shiftStartHour * 60 + emp.shiftStartMinute;

      // Guarantee vivid, explicit showcase scenarios on the latest day (dayOffset === 0)
      const isToday = dayOffset === 0;
      const lateShiftDelta =
        isToday && (empIdx === 2 || empIdx === 12 || empIdx === 21)
          ? 14 + (empIdx % 5)
          : seed === 3 || seed === 17
            ? 15 + ((empIdx + dayOffset) % 12)
            : seed % 5 === 0
              ? 4
              : 0;

      const isEarlyOut = isToday ? empIdx === 7 || empIdx === 16 || empIdx === 24 : seed === 7 || seed === 23;
      const earlyOutDelta = isEarlyOut ? 18 + ((empIdx * 3 + dayOffset) % 15) : 0;

      const isOvertime = isToday
        ? empIdx === 5 || empIdx === 14 || empIdx === 22
        : !isEarlyOut && (seed === 11 || seed === 26);
      const overtimeDelta = isOvertime ? 30 + ((empIdx * 5 + dayOffset) % 25) : 0;

      // Late Break In (returning late from break > 30m)
      const isLateInBreak = isToday
        ? empIdx === 1 ||
          empIdx === 3 ||
          empIdx === 5 ||
          empIdx === 9 ||
          empIdx === 11 ||
          empIdx === 15 ||
          empIdx === 19 ||
          empIdx === 25 ||
          empIdx === 28
        : seed === 5 || seed === 19 || seed === 28 || seed === 10;
      const extraBreakIn1 =
        isToday && (empIdx === 3 || empIdx === 15 || empIdx === 25)
          ? 14 + (empIdx % 4)
          : isLateInBreak && seed % 2 === 0
            ? 11 + ((empIdx + dayOffset) % 8)
            : 0;
      const extraBreakIn2 = isLateInBreak ? 12 + ((empIdx * 2 + dayOffset) % 11) : 0;

      // Late Break Out (released late onto break past 90m continuous cycle)
      const isLateOutBreak = isToday
        ? empIdx === 2 ||
          empIdx === 5 ||
          empIdx === 6 ||
          empIdx === 13 ||
          empIdx === 18 ||
          empIdx === 23 ||
          empIdx === 27
        : seed === 4 || seed === 15 || seed === 21;
      const lateBreakOutDelay1 = isLateOutBreak ? 14 + ((empIdx + dayOffset) % 9) : 0;
      const lateBreakOutDelay2 =
        isToday && (empIdx === 6 || empIdx === 18) ? 18 : isLateOutBreak && seed % 3 === 0 ? 12 : 0;

      const hasWashroomBreak = isToday
        ? empIdx === 0 || empIdx === 4 || empIdx === 10 || empIdx === 17 || empIdx === 20 || empIdx === 23
        : seed === 2 || seed === 14;
      const pitStaffTookExtra4thBreak =
        emp.department === 'Pit Staff' &&
        ((isToday && (empIdx === 8 || empIdx === 29)) || (!isToday && (seed === 9 || seed === 24)));

      const breakCount = pitStaffTookExtra4thBreak ? 4 : emp.maxBreaks;

      let cursor = baseStart + lateShiftDelta;

      if (breakCount === 4) {
        const b1 = 30 + extraBreakIn1;
        const b2 = 30 + extraBreakIn2;
        const b3 = 30;
        const b4 = 30;

        // Work 1: 90m + optional lateBreakOutDelay1 (causes Late Break Out on Break 1)
        const w1Dur = 90 - Math.min(10, Math.floor(lateShiftDelta / 2)) + lateBreakOutDelay1;
        const w1End = cursor + w1Dur;
        rows.push({
          employeeId: emp.employeeId,
          employeeName: emp.employeeName,
          date: dateStr,
          inTime: formatClock(cursor),
          outTime: formatClock(w1End),
          department: emp.department,
          shiftName: emp.shiftName,
        });

        // Break 1 -> Work 2 (90m + optional lateBreakOutDelay2)
        cursor = w1End + b1;
        const w2End = cursor + 90 + lateBreakOutDelay2;
        rows.push({
          employeeId: emp.employeeId,
          employeeName: emp.employeeName,
          date: dateStr,
          inTime: formatClock(cursor),
          outTime: formatClock(w2End),
          department: emp.department,
          shiftName: emp.shiftName,
        });

        // Break 2 -> Work 3 (90m, with optional 7m excluded washroom split)
        cursor = w2End + b2;
        if (hasWashroomBreak) {
          const splitEnd = cursor + 45;
          rows.push({
            employeeId: emp.employeeId,
            employeeName: emp.employeeName,
            date: dateStr,
            inTime: formatClock(cursor),
            outTime: formatClock(splitEnd),
            department: emp.department,
            shiftName: emp.shiftName,
          });
          cursor = splitEnd + 7; // 7m washroom break excluded!
          const w3End = cursor + 38;
          rows.push({
            employeeId: emp.employeeId,
            employeeName: emp.employeeName,
            date: dateStr,
            inTime: formatClock(cursor),
            outTime: formatClock(w3End),
            department: emp.department,
            shiftName: emp.shiftName,
          });
          cursor = w3End + b3;
        } else {
          const w3End = cursor + 90;
          rows.push({
            employeeId: emp.employeeId,
            employeeName: emp.employeeName,
            date: dateStr,
            inTime: formatClock(cursor),
            outTime: formatClock(w3End),
            department: emp.department,
            shiftName: emp.shiftName,
          });
          cursor = w3End + b3;
        }

        // Work 4 (90m)
        const w4End = cursor + 90;
        rows.push({
          employeeId: emp.employeeId,
          employeeName: emp.employeeName,
          date: dateStr,
          inTime: formatClock(cursor),
          outTime: formatClock(w4End),
          department: emp.department,
          shiftName: emp.shiftName,
        });

        // Break 4 -> Final Duty
        cursor = w4End + b4;
        const targetShiftEnd = baseStart + 540 - earlyOutDelta + overtimeDelta;
        const finalOut = Math.max(cursor + 30, targetShiftEnd);
        rows.push({
          employeeId: emp.employeeId,
          employeeName: emp.employeeName,
          date: dateStr,
          inTime: formatClock(cursor),
          outTime: formatClock(finalOut),
          department: emp.department,
          shiftName: emp.shiftName,
        });
      } else {
        // Pit Staff: 3 breaks only (30m each = 90m total) across 9h shift (450m duty)
        const b1 = 30 + extraBreakIn1;
        const b2 = 30 + extraBreakIn2;
        const b3 = 30;

        const w1End = cursor + 110 + lateBreakOutDelay1;
        rows.push({
          employeeId: emp.employeeId,
          employeeName: emp.employeeName,
          date: dateStr,
          inTime: formatClock(cursor),
          outTime: formatClock(w1End),
          department: emp.department,
          shiftName: emp.shiftName,
        });

        cursor = w1End + b1;
        const w2End = cursor + 110 + lateBreakOutDelay2;
        rows.push({
          employeeId: emp.employeeId,
          employeeName: emp.employeeName,
          date: dateStr,
          inTime: formatClock(cursor),
          outTime: formatClock(w2End),
          department: emp.department,
          shiftName: emp.shiftName,
        });

        cursor = w2End + b2;
        const w3End = cursor + 115;
        rows.push({
          employeeId: emp.employeeId,
          employeeName: emp.employeeName,
          date: dateStr,
          inTime: formatClock(cursor),
          outTime: formatClock(w3End),
          department: emp.department,
          shiftName: emp.shiftName,
        });

        cursor = w3End + b3;
        const targetShiftEnd = baseStart + 540 - earlyOutDelta + overtimeDelta;
        const finalOut = Math.max(cursor + 45, targetShiftEnd);
        rows.push({
          employeeId: emp.employeeId,
          employeeName: emp.employeeName,
          date: dateStr,
          inTime: formatClock(cursor),
          outTime: formatClock(finalOut),
          department: emp.department,
          shiftName: emp.shiftName,
        });
      }
    });
  }

  return rows;
}

