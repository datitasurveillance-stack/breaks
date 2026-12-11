import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase.ts';
import {
  DEFAULT_GLOBAL_SETTINGS,
  type BreakPolicy,
  type BreakRecord,
  type EmployeeDaySummary,
  type EmployeeProfile,
  type GlobalBreakSettings,
  type OvertimeAlert,
  type PortalAccess,
  type PortalSessionLog,
  type PortalType,
  type RecordSource,
  type RoleInvite,
  type UserAccount,
  type UserRole,
} from '../types/workforce.ts';
import type { ParsedAttendanceRow } from './parser.ts';
import {
  CURRENT_RULE_GLOBAL_SETTINGS,
  CURRENT_RULE_POLICIES,
  DEMO_EMPLOYEES,
  generateThirtyDayDemoRows,
} from './demoDataset.ts';
import { calculateBreakSummaries } from './breakCalculator.ts';

export function toSafeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110);
  return cleaned || `id_${Date.now()}`;
}

export async function ensureUserAccount(
  firebaseUser: User,
  selectedPortal: PortalType,
): Promise<UserAccount> {
  const uid = firebaseUser.uid;
  const email = (firebaseUser.email || '').toLowerCase();
  const displayName = (firebaseUser.displayName || email.split('@')[0] || 'User').slice(0, 120);
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data() as Omit<UserAccount, 'id'>;
      return { id: snap.id, ...data };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  // Check if bootstrapped admin
  const isBootAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL && firebaseUser.emailVerified;
  let role: UserRole = isBootAdmin ? 'admin' : 'pending';
  let assignedDepartments: string[] = isBootAdmin
    ? ['Engineering', 'Operations', 'Warehouse', 'Customer Support']
    : [];
  let portalAccess: PortalAccess = isBootAdmin ? 'both' : 'manager_portal';
  let inviteId: string | undefined;

  if (!isBootAdmin && email) {
    try {
      const inviteQuery = query(
        collection(db, 'roleInvites'),
        where('email', '==', email),
        limit(5),
      );
      const inviteSnaps = await getDocs(inviteQuery);
      const activeInvite = inviteSnaps.docs.find((d) => d.data().status === 'active');
      if (activeInvite) {
        const inv = activeInvite.data() as Omit<RoleInvite, 'id'>;
        role = inv.role;
        assignedDepartments = inv.assignedDepartments ?? [];
        portalAccess = inv.portalAccess ?? 'manager_portal';
        inviteId = activeInvite.id;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'roleInvites');
    }
  }

  const newAccountPayload: Record<string, unknown> = {
    uid,
    email,
    displayName,
    role,
    assignedDepartments,
    portalAccess,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (inviteId) {
    newAccountPayload.inviteId = inviteId;
  }

  try {
    await setDoc(userRef, newAccountPayload);
    await recordPortalSession(uid, email, selectedPortal, role, 'sign_in');
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  }

  return {
    id: uid,
    uid,
    email,
    displayName,
    role,
    assignedDepartments,
    portalAccess,
    status: 'active',
    inviteId,
  };
}

export async function recordPortalSession(
  uid: string,
  email: string,
  portal: PortalType,
  role: UserRole,
  event: 'sign_in' | 'portal_switch' | 'access_denied',
): Promise<void> {
  try {
    await addDoc(collection(db, 'portalSessions'), {
      uid,
      email: email.slice(0, 160),
      portal,
      role,
      event,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Audit logging should not block primary flow if rules deny pending session
  }
}

function sanitizeGlobalSettings(
  settings: Partial<GlobalBreakSettings>,
): Omit<GlobalBreakSettings, 'updatedBy'> {
  return {
    dailyBreakLimitMinutes:
      Number(settings.dailyBreakLimitMinutes) || DEFAULT_GLOBAL_SETTINGS.dailyBreakLimitMinutes,
    singleBreakCapMinutes:
      Number(settings.singleBreakCapMinutes) || DEFAULT_GLOBAL_SETTINGS.singleBreakCapMinutes,
    gracePeriodMinutes:
      settings.gracePeriodMinutes ?? DEFAULT_GLOBAL_SETTINGS.gracePeriodMinutes,
    shiftDurationMinutes:
      Number(settings.shiftDurationMinutes) || DEFAULT_GLOBAL_SETTINGS.shiftDurationMinutes,
    overtimeThresholdMinutes:
      settings.overtimeThresholdMinutes ?? DEFAULT_GLOBAL_SETTINGS.overtimeThresholdMinutes,
    expectedShiftStart:
      settings.expectedShiftStart || DEFAULT_GLOBAL_SETTINGS.expectedShiftStart,
    expectedShiftEnd:
      settings.expectedShiftEnd || DEFAULT_GLOBAL_SETTINGS.expectedShiftEnd,
    lateShiftGraceMinutes:
      settings.lateShiftGraceMinutes ?? DEFAULT_GLOBAL_SETTINGS.lateShiftGraceMinutes,
    earlyOutGraceMinutes:
      settings.earlyOutGraceMinutes ?? DEFAULT_GLOBAL_SETTINGS.earlyOutGraceMinutes,
    maxBreaksPerShift:
      Number(settings.maxBreaksPerShift) || DEFAULT_GLOBAL_SETTINGS.maxBreaksPerShift,
    continuousWorkLimitMinutes:
      Number(settings.continuousWorkLimitMinutes) ||
      DEFAULT_GLOBAL_SETTINGS.continuousWorkLimitMinutes,
    washroomExclusionMinutes:
      settings.washroomExclusionMinutes ?? DEFAULT_GLOBAL_SETTINGS.washroomExclusionMinutes,
    calculationMode:
      settings.calculationMode === 'direct_break' ? 'direct_break' : 'shift_gaps',
    autoAlertManagers:
      settings.autoAlertManagers ?? DEFAULT_GLOBAL_SETTINGS.autoAlertManagers,
    overtimeAlertsEnabled: Boolean(settings.overtimeAlertsEnabled),
    adminPortalLabel:
      (settings.adminPortalLabel || DEFAULT_GLOBAL_SETTINGS.adminPortalLabel).slice(0, 80),
    managerPortalLabel:
      (settings.managerPortalLabel || DEFAULT_GLOBAL_SETTINGS.managerPortalLabel).slice(0, 80),
  };
}

export function subscribeGlobalSettings(
  onData: (settings: Omit<GlobalBreakSettings, 'updatedBy'>) => void,
): () => void {
  const ref = doc(db, 'settings', 'global');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const d = snap.data() as Partial<GlobalBreakSettings>;
        onData(sanitizeGlobalSettings(d));
      } else {
        onData(DEFAULT_GLOBAL_SETTINGS);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'settings/global');
    },
  );
}

export async function saveGlobalSettings(
  uid: string,
  settings: Omit<GlobalBreakSettings, 'updatedBy'>,
): Promise<void> {
  const ref = doc(db, 'settings', 'global');
  try {
    await setDoc(ref, {
      ...sanitizeGlobalSettings(settings),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/global');
  }
}

export async function setOvertimeAlertsEnabled(
  uid: string,
  currentSettings: Omit<GlobalBreakSettings, 'updatedBy'>,
  enabled: boolean,
): Promise<void> {
  await saveGlobalSettings(uid, {
    ...currentSettings,
    overtimeAlertsEnabled: enabled,
  });
}

export function subscribeBreakPolicies(onData: (policies: BreakPolicy[]) => void): () => void {
  const q = query(collection(db, 'breakPolicies'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const data = d.data() as Partial<BreakPolicy>;
          const isPit = (data.department ?? '').toLowerCase().includes('pit');
          return {
            id: d.id,
            department: data.department ?? '',
            shiftName: data.shiftName ?? '',
            dailyBreakLimitMinutes: data.dailyBreakLimitMinutes ?? DEFAULT_GLOBAL_SETTINGS.dailyBreakLimitMinutes,
            singleBreakCapMinutes: data.singleBreakCapMinutes ?? DEFAULT_GLOBAL_SETTINGS.singleBreakCapMinutes,
            shiftDurationMinutes: data.shiftDurationMinutes ?? DEFAULT_GLOBAL_SETTINGS.shiftDurationMinutes,
            overtimeThresholdMinutes: data.overtimeThresholdMinutes ?? DEFAULT_GLOBAL_SETTINGS.overtimeThresholdMinutes,
            expectedShiftStart: data.expectedShiftStart ?? DEFAULT_GLOBAL_SETTINGS.expectedShiftStart,
            expectedShiftEnd: data.expectedShiftEnd ?? DEFAULT_GLOBAL_SETTINGS.expectedShiftEnd,
            maxBreaksPerShift: data.maxBreaksPerShift ?? (isPit ? 3 : DEFAULT_GLOBAL_SETTINGS.maxBreaksPerShift),
            continuousWorkLimitMinutes: data.continuousWorkLimitMinutes ?? DEFAULT_GLOBAL_SETTINGS.continuousWorkLimitMinutes,
            createdBy: data.createdBy ?? '',
          };
        }),
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'breakPolicies'),
  );
}

export async function createBreakPolicy(
  uid: string,
  policy: Omit<BreakPolicy, 'id' | 'createdBy'>,
): Promise<void> {
  try {
    await addDoc(collection(db, 'breakPolicies'), {
      ...policy,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'breakPolicies');
  }
}

export async function deleteBreakPolicy(policyId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'breakPolicies', policyId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `breakPolicies/${policyId}`);
  }
}

export function subscribeEmployees(
  account: UserAccount,
  onData: (employees: EmployeeProfile[]) => void,
): () => void {
  if (account.role === 'pending' || account.status !== 'active') {
    onData([]);
    return () => {};
  }
  if (account.role === 'manager' && account.assignedDepartments.length === 0) {
    onData([]);
    return () => {};
  }

  const col = collection(db, 'employees');
  const q =
    account.role === 'admin' || (account.role === 'viewer' && account.assignedDepartments.length === 0)
      ? query(col, limit(500))
      : query(col, where('department', 'in', account.assignedDepartments.slice(0, 10)), limit(500));

  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmployeeProfile, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'employees'),
  );
}

export function subscribeBreakRecords(
  account: UserAccount,
  onData: (records: BreakRecord[]) => void,
): () => void {
  if (account.role === 'pending' || account.status !== 'active') {
    onData([]);
    return () => {};
  }
  if (account.role === 'manager' && account.assignedDepartments.length === 0) {
    onData([]);
    return () => {};
  }

  const col = collection(db, 'breakRecords');
  const q =
    account.role === 'admin' || (account.role === 'viewer' && account.assignedDepartments.length === 0)
      ? query(col, limit(8000))
      : query(col, where('department', 'in', account.assignedDepartments.slice(0, 10)), limit(8000));

  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BreakRecord, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'breakRecords'),
  );
}

export function subscribeAlerts(
  account: UserAccount,
  onData: (alerts: OvertimeAlert[]) => void,
): () => void {
  if (account.role === 'pending' || account.role === 'viewer' || account.status !== 'active') {
    onData([]);
    return () => {};
  }
  if (account.role === 'manager' && account.assignedDepartments.length === 0) {
    onData([]);
    return () => {};
  }

  const col = collection(db, 'alerts');
  const q =
    account.role === 'admin'
      ? query(col, limit(150))
      : query(col, where('department', 'in', account.assignedDepartments.slice(0, 10)), limit(150));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OvertimeAlert, 'id'>) }));
      items.sort((a, b) => {
        const order = { active: 0, acknowledged: 1, resolved: 2 };
        if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
        return b.date.localeCompare(a.date);
      });
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'alerts'),
  );
}

export async function importAttendanceRows(
  uid: string,
  rows: ParsedAttendanceRow[],
  source: RecordSource,
  calculationMode: 'shift_gaps' | 'direct_break',
  existingEmployees: EmployeeProfile[],
): Promise<number> {
  if (rows.length === 0) return 0;

  const existingEmpIds = new Set(existingEmployees.map((e) => e.employeeId.toLowerCase()));
  const missingEmpMap = new Map<string, ParsedAttendanceRow>();
  for (const row of rows) {
    const lowerEmp = row.employeeId.toLowerCase();
    if (!existingEmpIds.has(lowerEmp) && !missingEmpMap.has(lowerEmp)) {
      missingEmpMap.set(lowerEmp, row);
    }
  }

  // Verify against Firestore so we never overwrite an existing employee doc with set()
  const confirmedNewEmpIds = new Set<string>();
  for (const [lowerEmp, row] of missingEmpMap.entries()) {
    const empDocId = toSafeDocId(`emp_${row.employeeId}`);
    try {
      const snap = await getDoc(doc(db, 'employees', empDocId));
      if (!snap.exists()) {
        confirmedNewEmpIds.add(lowerEmp);
      }
    } catch {
      confirmedNewEmpIds.add(lowerEmp);
    }
  }

  const seenEmpInBatch = new Set<string>();
  const chunkSize = 400;
  let totalWritten = 0;

  for (let i = 0; i < rows.length; i += chunkSize) {
    const slice = rows.slice(i, i + chunkSize);
    const batch = writeBatch(db);

    for (const row of slice) {
      const empId = row.employeeId.slice(0, 64);
      const empName = (row.employeeName || row.employeeId).slice(0, 120);
      const dept = row.department.slice(0, 80);
      const shift = row.shiftName.slice(0, 80);

      const recRef = doc(collection(db, 'breakRecords'));
      batch.set(recRef, {
        employeeId: empId,
        employeeName: empName,
        date: row.date,
        inTime: row.inTime,
        outTime: row.outTime,
        department: dept,
        shiftName: shift,
        source,
        calculationMode,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      totalWritten++;

      const lowerEmp = row.employeeId.toLowerCase();
      if (confirmedNewEmpIds.has(lowerEmp) && !seenEmpInBatch.has(lowerEmp)) {
        seenEmpInBatch.add(lowerEmp);
        const empDocId = toSafeDocId(`emp_${empId}`);
        batch.set(doc(db, 'employees', empDocId), {
          employeeId: empId,
          employeeName: empName,
          department: dept,
          shiftName: shift,
          customBreakLimitMinutes: 0,
          supervisorNote: '',
          status: 'active',
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'breakRecords');
    }
  }

  return totalWritten;
}

export async function syncOvertimeAlertsForSummaries(
  uid: string,
  summaries: EmployeeDaySummary[],
  existingAlerts: OvertimeAlert[],
): Promise<number> {
  const existingKeys = new Set(
    existingAlerts.map((a) => `${a.employeeId}__${a.date}__${a.department}__${a.shiftName}`),
  );
  const existingIds = new Set(existingAlerts.map((a) => a.id));
  const flagged = summaries.filter(
    (s) => s.status === 'overtime' || s.status === 'break_overrun' || s.status === 'critical',
  );

  let created = 0;
  const batch = writeBatch(db);
  for (const s of flagged) {
    const key = `${s.employeeId}__${s.date}__${s.department}__${s.shiftName}`;
    const alertId = toSafeDocId(`al_${s.employeeId}_${s.date}_${s.shiftName}`);
    if (existingKeys.has(key) || existingIds.has(alertId)) continue;

    try {
      const existingSnap = await getDoc(doc(db, 'alerts', alertId));
      if (existingSnap.exists()) continue;
    } catch {
      // Proceed to create if unreadable
    }

    const alertType =
      s.status === 'critical' ? 'combined' : s.status === 'overtime' ? 'overtime' : 'break_overrun';
    const severity = s.status === 'critical' || s.overtimeMinutes >= 45 || s.breakOverrunMinutes >= 20 ? 'critical' : 'warning';
    const msgParts: string[] = [];
    if (s.overtimeMinutes > 0) msgParts.push(`${s.overtimeMinutes}m overtime beyond shift`);
    if (s.breakOverrunMinutes > 0) msgParts.push(`${s.breakOverrunMinutes}m break overrun`);
    const message = `${s.employeeName} (${s.employeeId}) logged ${msgParts.join(' and ')} on ${s.date}.`.slice(0, 300);

    batch.set(doc(db, 'alerts', alertId), {
      employeeId: s.employeeId.slice(0, 64),
      employeeName: s.employeeName.slice(0, 120),
      department: s.department.slice(0, 80),
      shiftName: s.shiftName.slice(0, 80),
      date: s.date,
      alertType,
      severity,
      overtimeMinutes: s.overtimeMinutes,
      breakMinutes: s.totalBreakMinutes,
      breakLimitMinutes: s.breakLimitMinutes,
      message,
      status: 'active',
      acknowledgedBy: '',
      managerNote: '',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    created++;
    if (created >= 100) break;
  }

  if (created > 0) {
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'alerts');
    }
  }
  return created;
}

export async function updateAlertStatus(
  alert: OvertimeAlert,
  nextStatus: 'acknowledged' | 'resolved',
  actorEmail: string,
  managerNote: string,
): Promise<void> {
  const ref = doc(db, 'alerts', alert.id);
  try {
    await updateDoc(ref, {
      status: nextStatus,
      acknowledgedBy: actorEmail.slice(0, 128),
      managerNote: managerNote.slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `alerts/${alert.id}`);
  }
}

export async function updateEmployeePanelSettings(
  employee: EmployeeProfile,
  updates: {
    supervisorNote?: string;
    status?: EmployeeProfile['status'];
    shiftName?: string;
    customBreakLimitMinutes?: number;
  },
): Promise<void> {
  const ref = doc(db, 'employees', employee.id);
  try {
    await updateDoc(ref, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `employees/${employee.id}`);
  }
}

export async function updatePunchRecord(
  recordId: string,
  updates: { inTime: string; outTime: string; shiftName: string },
): Promise<void> {
  const ref = doc(db, 'breakRecords', recordId);
  try {
    await updateDoc(ref, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `breakRecords/${recordId}`);
  }
}

export async function deletePunchRecord(recordId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'breakRecords', recordId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `breakRecords/${recordId}`);
  }
}

// --- Admin User & Login Management ---

export async function fetchAllUsersForAdmin(): Promise<UserAccount[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(150)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserAccount, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function fetchRoleInvitesForAdmin(): Promise<RoleInvite[]> {
  try {
    const snap = await getDocs(query(collection(db, 'roleInvites'), limit(150)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RoleInvite, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'roleInvites');
  }
}

export async function fetchPortalSessionsForAdmin(): Promise<PortalSessionLog[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'portalSessions'), orderBy('createdAt', 'desc'), limit(40)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PortalSessionLog, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'portalSessions');
  }
}

export async function updateUserAccountByAdmin(
  userId: string,
  updates: {
    role: UserRole;
    assignedDepartments: string[];
    portalAccess: PortalAccess;
    status: 'active' | 'suspended';
  },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', userId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
  }
}

export async function createOrUpdateRoleInvite(
  adminUid: string,
  invite: Omit<RoleInvite, 'id' | 'createdBy'>,
): Promise<void> {
  const safeId = toSafeDocId(`inv_${invite.email.toLowerCase()}`);
  const ref = doc(db, 'roleInvites', safeId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        displayName: invite.displayName,
        role: invite.role,
        assignedDepartments: invite.assignedDepartments,
        portalAccess: invite.portalAccess,
        status: invite.status,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...invite,
        email: invite.email.toLowerCase(),
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `roleInvites/${safeId}`);
  }
}

export async function deleteRoleInvite(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'roleInvites', inviteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `roleInvites/${inviteId}`);
  }
}

async function upsertBreakPoliciesBatch(uid: string): Promise<void> {
  let existingPolicyIds = new Set<string>();
  try {
    const existingSnap = await getDocs(query(collection(db, 'breakPolicies'), limit(100)));
    existingPolicyIds = new Set(existingSnap.docs.map((d) => d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'breakPolicies');
  }

  const policyBatch = writeBatch(db);
  for (const pol of CURRENT_RULE_POLICIES) {
    const polId = toSafeDocId(`pol_${pol.department}_${pol.shiftName}`);
    const ref = doc(db, 'breakPolicies', polId);
    if (existingPolicyIds.has(polId)) {
      policyBatch.update(ref, {
        ...pol,
        updatedAt: serverTimestamp(),
      });
    } else {
      policyBatch.set(ref, {
        ...pol,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }
  try {
    await policyBatch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'breakPolicies');
  }
}

export async function seedThirtyDayCasinoDemo(
  uid: string,
  isAdmin: boolean,
  existingRecords: BreakRecord[],
  existingEmployees: EmployeeProfile[],
  existingAlerts: OvertimeAlert[],
  currentSettings?: Omit<GlobalBreakSettings, 'updatedBy'>,
): Promise<{ rowsWritten: number; alertsCreated: number }> {
  // Never delete existing records, employees, or alerts when loading/reloading demo data.
  const effectiveSettings: Omit<GlobalBreakSettings, 'updatedBy'> = {
    ...CURRENT_RULE_GLOBAL_SETTINGS,
    overtimeAlertsEnabled: currentSettings?.overtimeAlertsEnabled ?? false,
  };

  if (isAdmin) {
    await saveGlobalSettings(uid, effectiveSettings);
    await upsertBreakPoliciesBatch(uid);
  }

  // Fetch authoritative employee list so we never collide on existing employee docs
  let authoritativeEmployees = existingEmployees;
  if (isAdmin) {
    try {
      const empSnap = await getDocs(query(collection(db, 'employees'), limit(500)));
      authoritativeEmployees = empSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<EmployeeProfile, 'id'>),
      }));
    } catch {
      authoritativeEmployees = existingEmployees;
    }
  }

  // Ensure any missing demo employees exist without overwriting customized profiles
  const existingEmpIds = new Set(authoritativeEmployees.map((e) => e.employeeId.toLowerCase()));
  const existingDocIds = new Set(authoritativeEmployees.map((e) => e.id));
  const missingEmployees = DEMO_EMPLOYEES.filter(
    (emp) =>
      !existingEmpIds.has(emp.employeeId.toLowerCase()) &&
      !existingDocIds.has(toSafeDocId(`emp_${emp.employeeId}`)),
  );
  if (missingEmployees.length > 0) {
    const empBatch = writeBatch(db);
    for (const emp of missingEmployees) {
      const empDocId = toSafeDocId(`emp_${emp.employeeId}`);
      empBatch.set(doc(db, 'employees', empDocId), {
        employeeId: emp.employeeId,
        employeeName: emp.employeeName,
        department: emp.department,
        shiftName: emp.shiftName,
        customBreakLimitMinutes: 0,
        supervisorNote: '',
        status: 'active',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await empBatch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'employees');
    }
  }

  const demoRows = generateThirtyDayDemoRows();
  const existingKeys = new Set(
    existingRecords.map((r) => `${r.employeeId}__${r.date}__${r.inTime}`),
  );
  const rowsToInsert = demoRows.filter(
    (r) => !existingKeys.has(`${r.employeeId}__${r.date}__${r.inTime}`),
  );

  const mergedEmployees = [
    ...authoritativeEmployees,
    ...missingEmployees.map((emp) => ({
      id: toSafeDocId(`emp_${emp.employeeId}`),
      employeeId: emp.employeeId,
      employeeName: emp.employeeName,
      department: emp.department,
      shiftName: emp.shiftName,
      customBreakLimitMinutes: 0,
      supervisorNote: '',
      status: 'active' as const,
      createdBy: uid,
    })),
  ];

  const rowsWritten = await importAttendanceRows(
    uid,
    rowsToInsert,
    'text_file',
    'shift_gaps',
    mergedEmployees,
  );

  let alertsCreated = 0;
  if (effectiveSettings.overtimeAlertsEnabled && effectiveSettings.autoAlertManagers) {
    const syntheticRecords: BreakRecord[] = [
      ...existingRecords,
      ...rowsToInsert.map((r, i) => ({
        id: `demo_${Date.now()}_${i}`,
        ...r,
        source: 'text_file' as const,
        calculationMode: 'shift_gaps' as const,
        createdBy: uid,
      })),
    ];

    const policyModels: BreakPolicy[] = CURRENT_RULE_POLICIES.map((p, idx) => ({
      id: `p_${idx}`,
      ...p,
      createdBy: uid,
    }));

    const summaries = calculateBreakSummaries(
      syntheticRecords,
      effectiveSettings,
      policyModels,
      mergedEmployees,
    );

    alertsCreated = await syncOvertimeAlertsForSummaries(uid, summaries, existingAlerts);
  }

  return { rowsWritten, alertsCreated };
}

export async function applyCurrentBreakRulesPreset(
  uid: string,
  overtimeAlertsEnabled = false,
): Promise<void> {
  await saveGlobalSettings(uid, {
    ...CURRENT_RULE_GLOBAL_SETTINGS,
    overtimeAlertsEnabled,
  });
  await upsertBreakPoliciesBatch(uid);
}

