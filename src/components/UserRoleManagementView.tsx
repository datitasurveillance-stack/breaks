import React, { useEffect, useState } from 'react';
import { UserPlus, Trash2, Shield, RefreshCw, Check, X } from 'lucide-react';
import type {
  PortalAccess,
  PortalSessionLog,
  RoleInvite,
  UserAccount,
  UserRole,
} from '../types/workforce.ts';
import {
  createOrUpdateRoleInvite,
  deleteRoleInvite,
  fetchAllUsersForAdmin,
  fetchPortalSessionsForAdmin,
  fetchRoleInvitesForAdmin,
  updateUserAccountByAdmin,
} from '../lib/workforceService.ts';

interface UserRoleManagementViewProps {
  currentUser: UserAccount;
  availableDepartments: string[];
}

export const UserRoleManagementView: React.FC<UserRoleManagementViewProps> = ({
  currentUser,
  availableDepartments,
}) => {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [invites, setInvites] = useState<RoleInvite[]>([]);
  const [sessions, setSessions] = useState<PortalSessionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<'manager' | 'admin' | 'viewer'>('viewer');
  const [invitePortal, setInvitePortal] = useState<PortalAccess>('viewer_portal');
  const [inviteDepts, setInviteDepts] = useState<string[]>([]);
  const [customDept, setCustomDept] = useState('');
  const [saving, setSaving] = useState(false);

  // Editing user state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState<UserRole>('manager');
  const [editPortal, setEditPortal] = useState<PortalAccess>('manager_portal');
  const [editStatus, setEditStatus] = useState<'active' | 'suspended'>('active');
  const [editDepts, setEditDepts] = useState<string[]>([]);

  const deptChoices = Array.from(
    new Set([...availableDepartments, 'Dealer', 'DI', 'Inspector', 'Pit Staff', 'Operations']),
  );

  const loadData = async () => {
    setLoading(true);
    try {
      const [u, inv, sess] = await Promise.all([
        fetchAllUsersForAdmin(),
        fetchRoleInvitesForAdmin(),
        fetchPortalSessionsForAdmin(),
      ]);
      setUsers(u);
      setInvites(inv);
      setSessions(sess);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const toggleDept = (list: string[], setList: (next: string[]) => void, dept: string) => {
    if (list.includes(dept)) {
      setList(list.filter((d) => d !== dept));
    } else {
      setList([...list, dept]);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const depts = customDept.trim()
        ? Array.from(new Set([...inviteDepts, customDept.trim()]))
        : inviteDepts;
      const normalizedPortal: PortalAccess =
        inviteRole === 'viewer'
          ? 'viewer_portal'
          : inviteRole === 'admin'
            ? invitePortal
            : invitePortal === 'viewer_portal'
              ? 'manager_portal'
              : invitePortal;
      await createOrUpdateRoleInvite(currentUser.uid, {
        email: inviteEmail.trim().toLowerCase(),
        displayName: inviteName.trim() || inviteEmail.split('@')[0],
        role: inviteRole,
        assignedDepartments: depts,
        portalAccess: normalizedPortal,
        status: 'active',
      });
      setInviteEmail('');
      setInviteName('');
      setCustomDept('');
      setFeedback('Portal role invitation saved. The user will receive these permissions upon signing in.');
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteInvite = async (id: string) => {
    await deleteRoleInvite(id);
    await loadData();
  };

  const startEditUser = (u: UserAccount) => {
    setEditingUserId(u.id);
    setEditRole(u.role);
    setEditPortal(u.portalAccess);
    setEditStatus(u.status);
    setEditDepts(u.assignedDepartments);
  };

  const saveEditUser = async (userId: string) => {
    await updateUserAccountByAdmin(userId, {
      role: editRole,
      portalAccess: editPortal,
      status: editStatus,
      assignedDepartments: editDepts,
    });
    setEditingUserId(null);
    setFeedback('User role and portal access updated.');
    await loadData();
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-white">
            User Role &amp; Portal Login Management
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Provision Admin, Manager, and Viewer (Dashboard-Only) accounts, assign department scopes, and audit portal sign-ins.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#161F30] border border-slate-700 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Directory
        </button>
      </div>

      {feedback && (
        <div className="border border-teal-500/30 bg-teal-500/10 text-teal-200 rounded-lg px-4 py-3 text-sm flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-teal-300 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Provision Manager / Admin Invite Form */}
      <form onSubmit={handleCreateInvite} className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <UserPlus className="w-4 h-4 text-teal-400" />
          <h3 className="font-display text-base font-semibold text-white">
            Provision Portal Access (Admin, Manager, or Viewer)
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Work Email</label>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="manager@company.com"
              className="w-full px-3 py-2 text-sm border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Display Name</label>
            <input
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Sarah Jenkins"
              className="w-full px-3 py-2 text-sm border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Role</label>
            <select
              value={inviteRole}
              onChange={(e) => {
                const r = e.target.value as 'manager' | 'admin' | 'viewer';
                setInviteRole(r);
                if (r === 'admin') {
                  setInvitePortal('all');
                } else if (r === 'viewer') {
                  setInvitePortal('viewer_portal');
                  setInviteDepts([]);
                } else {
                  setInvitePortal('manager_portal');
                  if (inviteDepts.length === 0) setInviteDepts(['Dealer', 'DI', 'Inspector', 'Pit Staff']);
                }
              }}
              className="w-full px-3 py-2 text-sm border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 focus:outline-none focus:border-teal-400"
            >
              <option value="viewer" className="bg-slate-900">Viewer (Dashboard Only)</option>
              <option value="manager" className="bg-slate-900">Department Manager</option>
              <option value="admin" className="bg-slate-900">System Administrator</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Allowed Login Portal</label>
            <select
              value={invitePortal}
              onChange={(e) => setInvitePortal(e.target.value as PortalAccess)}
              disabled={inviteRole === 'viewer'}
              className="w-full px-3 py-2 text-sm border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-60 focus:outline-none focus:border-teal-400"
            >
              <option value="viewer_portal" className="bg-slate-900">Viewer Dashboard Only</option>
              <option value="manager_portal" className="bg-slate-900">Manager Portal Only</option>
              <option value="admin_portal" className="bg-slate-900">Admin Portal Only</option>
              <option value="both" className="bg-slate-900">Admin &amp; Manager Portals</option>
              <option value="all" className="bg-slate-900">All Portals (Admin / Manager / Viewer)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-400 mb-2">
            {inviteRole === 'viewer'
              ? 'Department Filter (Leave empty to allow Viewer Dashboard to see ALL departments)'
              : 'Assigned Departments (Scoped for Manager Panels)'}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {deptChoices.map((dept) => {
              const active = inviteDepts.includes(dept);
              return (
                <button
                  key={dept}
                  type="button"
                  onClick={() => toggleDept(inviteDepts, setInviteDepts, dept)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-teal-500/20 text-teal-300 border-teal-500/40'
                      : 'bg-[#0B111E] text-slate-400 border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {dept}
                </button>
              );
            })}
            <input
              type="text"
              value={customDept}
              onChange={(e) => setCustomDept(e.target.value)}
              placeholder="+ Custom department"
              className="px-3 py-1.5 text-xs border border-slate-700 rounded-md bg-[#0B111E] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-400"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {saving ? 'Saving Provision...' : 'Grant Portal Access'}
          </button>
        </div>
      </form>

      {/* Active Accounts Table */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-white">
            Registered Admin, Manager &amp; Viewer Accounts
          </h3>
          <span className="text-xs font-mono text-slate-400 tabular-nums">{users.length} accounts</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0E1422] text-xs font-medium text-slate-400">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Portal Access</th>
                <th className="py-3 px-4">Departments</th>
                <th className="py-3 px-4">Account Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {users.map((u) => {
                const isEditing = editingUserId === u.id;
                return (
                  <tr key={u.id} className="hover:bg-[#161F30]">
                    <td className="py-3 px-4">
                      <div className="font-medium text-white">{u.displayName}</div>
                      <div className="text-xs font-mono text-slate-400">{u.email}</div>
                    </td>
                    <td className="py-3 px-4">
                      {isEditing ? (
                        <select
                          value={editRole}
                          onChange={(e) => {
                            const r = e.target.value as UserRole;
                            setEditRole(r);
                            if (r === 'viewer') setEditPortal('viewer_portal');
                          }}
                          className="px-2.5 py-1 text-xs border border-slate-700 rounded-md bg-[#0B111E] text-slate-100"
                        >
                          <option value="admin" className="bg-slate-900">Admin</option>
                          <option value="manager" className="bg-slate-900">Manager</option>
                          <option value="viewer" className="bg-slate-900">Viewer (Dashboard Only)</option>
                          <option value="pending" className="bg-slate-900">Pending</option>
                        </select>
                      ) : (
                        <span
                          className={`font-medium capitalize ${
                            u.role === 'viewer'
                              ? 'text-violet-300'
                              : u.role === 'admin'
                                ? 'text-sky-300'
                                : 'text-teal-300'
                          }`}
                        >
                          {u.role}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-300">
                      {isEditing ? (
                        <select
                          value={editPortal}
                          onChange={(e) => setEditPortal(e.target.value as PortalAccess)}
                          className="px-2.5 py-1 text-xs border border-slate-700 rounded-md bg-[#0B111E] text-slate-100"
                        >
                          <option value="all" className="bg-slate-900">All Portals</option>
                          <option value="both" className="bg-slate-900">Admin &amp; Manager</option>
                          <option value="admin_portal" className="bg-slate-900">Admin Portal</option>
                          <option value="manager_portal" className="bg-slate-900">Manager Portal</option>
                          <option value="viewer_portal" className="bg-slate-900">Viewer Dashboard</option>
                        </select>
                      ) : (
                        u.portalAccess.replace('_', ' ')
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-300">
                      {isEditing ? (
                        <div className="flex flex-wrap gap-1.5">
                          {deptChoices.map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => toggleDept(editDepts, setEditDepts, d)}
                              className={`px-2 py-0.5 rounded border text-xs cursor-pointer ${
                                editDepts.includes(d)
                                  ? 'bg-teal-500/20 text-teal-300 border-teal-500/40'
                                  : 'bg-[#0B111E] text-slate-400 border-slate-700'
                              }`}
                            >
                              {d}
                            </button>
                          ))}
                        </div>
                      ) : u.assignedDepartments.length > 0 ? (
                        u.assignedDepartments.join(' · ')
                      ) : (
                        'None'
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {isEditing ? (
                        <select
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value as 'active' | 'suspended')}
                          className="px-2.5 py-1 text-xs border border-slate-700 rounded-md bg-[#0B111E] text-slate-100"
                        >
                          <option value="active" className="bg-slate-900">Active</option>
                          <option value="suspended" className="bg-slate-900">Suspended</option>
                        </select>
                      ) : (
                        <span className={u.status === 'active' ? 'text-emerald-300 font-medium' : 'text-rose-300 font-medium'}>
                          {u.status === 'active' ? 'Active' : 'Suspended'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void saveEditUser(u.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingUserId(null)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-300 border border-slate-700 rounded-md hover:bg-slate-800 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditUser(u)}
                          className="px-3 py-1 text-xs font-medium text-sky-300 bg-[#161F30] border border-slate-700 rounded-md hover:bg-slate-800 cursor-pointer"
                        >
                          Edit Role
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pending / Active Invitations & Portal Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-white">
              Pre-Authorized Portal Invites
            </h3>
            <span className="text-xs font-mono text-slate-400 tabular-nums">{invites.length}</span>
          </div>
          {invites.length === 0 ? (
            <div className="p-6 text-sm text-slate-400">
              No pending invitations. Use the form above to authorize managers by email.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {invites.map((inv) => (
                <div key={inv.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-white">
                      {inv.displayName} <span className="text-slate-600">·</span>{' '}
                      <span className="text-xs font-mono text-sky-400">{inv.email}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {inv.role} · {inv.portalAccess.replace('_', ' ')} · {inv.assignedDepartments.join(', ') || 'No departments'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteInvite(inv.id)}
                    aria-label="Revoke invite"
                    className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-teal-400" />
              <h3 className="font-display text-base font-semibold text-white">
                Recent Portal Login Audit
              </h3>
            </div>
            <span className="text-xs font-mono text-slate-400 tabular-nums">{sessions.length}</span>
          </div>
          {sessions.length === 0 ? (
            <div className="p-6 text-sm text-slate-400">No portal login events recorded yet.</div>
          ) : (
            <div className="divide-y divide-slate-800/70 max-h-80 overflow-y-auto">
              {sessions.map((s) => (
                <div key={s.id} className="px-6 py-3 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <span className="font-mono text-slate-200">{s.email}</span>
                    <span className="text-slate-600 mx-1.5">·</span>
                    <span className="text-slate-400">
                      {s.portal === 'admin_portal'
                        ? 'Admin Portal'
                        : s.portal === 'viewer_portal'
                          ? 'Viewer Dashboard'
                          : 'Manager Portal'}
                    </span>
                  </div>
                  <span
                    className={`font-medium ${
                      s.event === 'access_denied' ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                  >
                    {s.event.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
