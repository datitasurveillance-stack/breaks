/**
 * Dirty Dozen Security Invariants & Rules Verification Specification
 * Verifies that all 8 collections in firebase-blueprint.json have matching hardened rules
 * and documents the 12 adversarial payloads expected to fail with PERMISSION_DENIED.
 */

import fs from 'node:fs';
import assert from 'node:assert/strict';

export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '1. Self-Privilege Escalation on /users/{uid}',
    path: '/users/attacker_uid',
    operation: 'create',
    payload: {
      uid: 'attacker_uid',
      email: 'attacker@example.com',
      displayName: 'Attacker',
      role: 'admin',
      assignedDepartments: ['Engineering'],
      portalAccess: 'both',
      status: 'active',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Shadow Field Injection on /breakRecords/{id}',
    path: '/breakRecords/rec_001',
    operation: 'create',
    payload: {
      employeeId: 'EMP-100',
      employeeName: 'Alex Mercer',
      date: '2026-12-10',
      inTime: '09:00',
      outTime: '17:00',
      department: 'Engineering',
      shiftName: 'Morning',
      source: 'text_file',
      calculationMode: 'shift_gaps',
      isBypassed: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Email Spoofing (email_verified: false)',
    path: '/settings/global',
    operation: 'update',
    auth: { email: 'datita.surveillance@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Cross-Department Snooping by Manager',
    path: '/breakRecords/rec_warehouse',
    operation: 'get',
    auth: { role: 'manager', assignedDepartments: ['Engineering'] },
    targetResource: { department: 'Warehouse' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Oversized / Invalid Path ID Poisoning',
    path: '/employees/' + 'x'.repeat(200),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Client Timestamp Tampering',
    path: '/breakRecords/rec_002',
    operation: 'create',
    payload: { createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Identity Spoofing on /breakRecords/{id}',
    path: '/breakRecords/rec_003',
    operation: 'create',
    payload: { createdBy: 'victim_uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Manager Modifying Break Limit Settings',
    path: '/settings/global',
    operation: 'update',
    auth: { role: 'manager' },
    payload: { dailyBreakLimitMinutes: 999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Post-Resolution Alert Tampering',
    path: '/alerts/alert_001',
    operation: 'update',
    auth: { role: 'manager' },
    existingResource: { status: 'resolved' },
    payload: { status: 'active' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. PII Leakage via /users list query',
    path: '/users',
    operation: 'list',
    auth: { role: 'manager' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Unbounded Array Injection on assignedDepartments',
    path: '/users/user_001',
    operation: 'update',
    payload: { assignedDepartments: Array.from({ length: 40 }, (_, i) => `Dept-${i}`) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Portal Audit Log Spoofing',
    path: '/portalSessions/sess_001',
    operation: 'create',
    payload: { uid: 'victim_uid', portal: 'admin_portal', role: 'admin', event: 'sign_in' },
    expected: 'PERMISSION_DENIED',
  },
];

export function verifyRulesCoverage(): void {
  const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));
  const rulesText = fs.readFileSync('firestore.rules', 'utf8');
  const collections = Object.keys(blueprint.firestore || {});
  for (const colPath of collections) {
    const matchTarget = colPath.replace(/^\//, '');
    assert.ok(
      rulesText.includes(`match /${matchTarget}`),
      `Missing match block for ${colPath} in firestore.rules`,
    );
  }
  assert.ok(rulesText.includes('allow read, write: if false;'), 'Missing global default-deny block');
  assert.ok(rulesText.includes('email_verified == true'), 'Missing verified email guard');
}
