export type UserRole = 'admin' | 'manager' | 'viewer' | 'pending';
export type PortalType = 'admin_portal' | 'manager_portal' | 'viewer_portal';
export type PortalAccess = 'admin_portal' | 'manager_portal' | 'viewer_portal' | 'both' | 'all';
export type CalculationMode = 'shift_gaps' | 'direct_break';
export type RecordSource = 'text_file' | 'mssql_server' | 'manual_entry';

export interface UserAccount {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  assignedDepartments: string[];
  portalAccess: PortalAccess;
  status: 'active' | 'suspended';
  inviteId?: string;
}

export interface RoleInvite {
  id: string;
  email: string;
  displayName: string;
  role: 'admin' | 'manager' | 'viewer';
  assignedDepartments: string[];
  portalAccess: PortalAccess;
  status: 'active' | 'revoked';
  createdBy: string;
}

export interface GlobalBreakSettings {
  dailyBreakLimitMinutes: number;
  singleBreakCapMinutes: number;
  gracePeriodMinutes: number;
  shiftDurationMinutes: number;
  overtimeThresholdMinutes: number;
  expectedShiftStart: string;
  expectedShiftEnd: string;
  lateShiftGraceMinutes: number;
  earlyOutGraceMinutes: number;
  maxBreaksPerShift: number;
  continuousWorkLimitMinutes: number;
  washroomExclusionMinutes: number;
  calculationMode: CalculationMode;
  autoAlertManagers: boolean;
  overtimeAlertsEnabled: boolean;
  adminPortalLabel: string;
  managerPortalLabel: string;
  updatedBy: string;
}

export interface BreakPolicy {
  id: string;
  department: string;
  shiftName: string;
  dailyBreakLimitMinutes: number;
  singleBreakCapMinutes: number;
  shiftDurationMinutes: number;
  overtimeThresholdMinutes: number;
  expectedShiftStart: string;
  expectedShiftEnd: string;
  maxBreaksPerShift: number;
  continuousWorkLimitMinutes: number;
  createdBy: string;
}

export interface EmployeeProfile {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  shiftName: string;
  customBreakLimitMinutes: number;
  supervisorNote: string;
  status: 'active' | 'on_break' | 'overtime_flagged' | 'inactive';
  createdBy: string;
}

export interface BreakRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string;
  inTime: string;
  outTime: string;
  department: string;
  shiftName: string;
  source: RecordSource;
  calculationMode: CalculationMode;
  createdBy: string;
}

export interface OvertimeAlert {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  shiftName: string;
  date: string;
  alertType: 'overtime' | 'break_overrun' | 'combined';
  severity: 'warning' | 'critical';
  overtimeMinutes: number;
  breakMinutes: number;
  breakLimitMinutes: number;
  message: string;
  status: 'active' | 'acknowledged' | 'resolved';
  acknowledgedBy: string;
  managerNote: string;
  createdBy: string;
}

export interface PortalSessionLog {
  id: string;
  uid: string;
  email: string;
  portal: PortalType;
  role: UserRole;
  event: 'sign_in' | 'portal_switch' | 'access_denied';
  createdAt?: unknown;
}

export interface BreakInterval {
  start: string;
  end: string;
  durationMinutes: number;
  exceededCap: boolean;
  isWashroomExcluded?: boolean;
  breakNumber?: number;
  expectedOut?: string;
  expectedIn?: string;
  lateOutMinutes?: number;
  lateInMinutes?: number;
  isLateOut?: boolean;
  isLateIn?: boolean;
}

export interface WorkSegment {
  id: string;
  inTime: string;
  outTime: string;
  durationMinutes: number;
  source: RecordSource;
}

export type ComplianceStatus = 'nominal' | 'approaching' | 'break_overrun' | 'overtime' | 'critical';

export interface EmployeeDaySummary {
  key: string;
  employeeId: string;
  employeeName: string;
  date: string;
  department: string;
  shiftName: string;
  firstInTime: string;
  lastOutTime: string;
  punchCount: number;
  calculationMode: CalculationMode;
  workSegments: WorkSegment[];
  breakIntervals: BreakInterval[];
  washroomBreaksExcludedCount: number;
  totalWorkMinutes: number;
  totalBreakMinutes: number;
  breakLimitMinutes: number;
  singleBreakCapMinutes: number;
  gracePeriodMinutes: number;
  maxBreaksPerShift: number;
  continuousWorkLimitMinutes: number;
  maxContinuousWorkMinutes: number;
  continuousWorkExceeded: boolean;
  breakCountExceeded: boolean;
  shiftDurationMinutes: number;
  overtimeThresholdMinutes: number;
  expectedShiftStart: string;
  expectedShiftEnd: string;
  lateInBreakMinutes: number;
  isLateInBreak: boolean;
  lateBreakInCount: number;
  lateBreakOutMinutes: number;
  isLateBreakOut: boolean;
  lateBreakOutCount: number;
  lateShiftMinutes: number;
  isLateShift: boolean;
  earlyOutMinutes: number;
  isEarlyOut: boolean;
  breakOverrunMinutes: number;
  overtimeMinutes: number;
  status: ComplianceStatus;
  sources: RecordSource[];
}

export interface EmployeePeriodReportRow {
  employeeId: string;
  employeeName: string;
  department: string;
  shiftName: string;
  daysAnalyzed: number;
  totalWorkMinutes: number;
  averageWorkMinutes: number;
  totalBreakMinutes: number;
  averageBreakMinutes: number;
  lateInBreakCount: number;
  totalLateInBreakMinutes: number;
  avgLateInBreakMinutes: number;
  lateShiftCount: number;
  totalLateShiftMinutes: number;
  avgLateShiftMinutes: number;
  earlyOutCount: number;
  totalEarlyOutMinutes: number;
  avgEarlyOutMinutes: number;
  totalOvertimeMinutes: number;
  complianceRatePct: number;
  dailyRecords: EmployeeDaySummary[];
}

export const DEFAULT_GLOBAL_SETTINGS: Omit<GlobalBreakSettings, 'updatedBy'> = {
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
