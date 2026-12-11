import React, { useEffect, useState } from 'react';
import { X, FileDown, Clock, Plus, Trash2, Check, AlertTriangle } from 'lucide-react';
import type {
  EmployeeDaySummary,
  EmployeeProfile,
  OvertimeAlert,
  UserAccount,
} from '../types/workforce.ts';
import { formatMinutesToDuration } from '../lib/breakCalculator.ts';
import { exportEmployeePdf } from '../lib/pdfExport.ts';
import {
  deletePunchRecord,
  importAttendanceRows,
  updateAlertStatus,
  updateEmployeePanelSettings,
  updatePunchRecord,
} from '../lib/workforceService.ts';

interface EmployeePanelDrawerProps {
  account: UserAccount;
  selectedSummary: EmployeeDaySummary;
  allEmployeeSummaries: EmployeeDaySummary[];
  employeeProfile: EmployeeProfile | undefined;
  employeeAlerts: OvertimeAlert[];
  readOnly?: boolean;
  overtimeAlertsEnabled?: boolean;
  onClose: () => void;
}

export const EmployeePanelDrawer: React.FC<EmployeePanelDrawerProps> = ({
  account,
  selectedSummary,
  allEmployeeSummaries,
  employeeProfile,
  employeeAlerts,
  readOnly = false,
  overtimeAlertsEnabled = false,
  onClose,
}) => {
  const isAdmin = account.role === 'admin' && !readOnly;
  const [note, setNote] = useState(employeeProfile?.supervisorNote ?? '');
  const [empStatus, setEmpStatus] = useState<EmployeeProfile['status']>(
    employeeProfile?.status ?? 'active',
  );
  const [customCap, setCustomCap] = useState<number>(
    employeeProfile?.customBreakLimitMinutes ?? 0,
  );
  const [savingPanel, setSavingPanel] = useState(false);
  const [panelSavedMsg, setPanelSavedMsg] = useState<string | null>(null);

  // Interactive Break Simulator inside the employee panel
  const [simulatedExtraBreakMin, setSimulatedExtraBreakMin] = useState(0);

  // Add Punch inside panel
  const [newInTime, setNewInTime] = useState('14:00');
  const [newOutTime, setNewOutTime] = useState('17:30');
  const [editingSegId, setEditingSegId] = useState<string | null>(null);
  const [editIn, setEditIn] = useState('');
  const [editOut, setEditOut] = useState('');

  useEffect(() => {
    setNote(employeeProfile?.supervisorNote ?? '');
    setEmpStatus(employeeProfile?.status ?? 'active');
    setCustomCap(employeeProfile?.customBreakLimitMinutes ?? 0);
    setSimulatedExtraBreakMin(0);
    setPanelSavedMsg(null);
  }, [employeeProfile, selectedSummary.key]);

  const projectedBreak = selectedSummary.totalBreakMinutes + simulatedExtraBreakMin;
  const breakPct = Math.min(100, Math.round((projectedBreak / selectedSummary.breakLimitMinutes) * 100));
  const projectedOverrun = Math.max(0, projectedBreak - selectedSummary.breakLimitMinutes);

  const handleSaveEmployeePanel = async () => {
    if (!employeeProfile) return;
    setSavingPanel(true);
    setPanelSavedMsg(null);
    try {
      const updates: Parameters<typeof updateEmployeePanelSettings>[1] = {
        supervisorNote: note,
        status: empStatus,
      };
      if (isAdmin) {
        updates.customBreakLimitMinutes = Number(customCap) || 0;
      }
      await updateEmployeePanelSettings(employeeProfile, updates);
      setPanelSavedMsg('Employee panel settings saved.');
    } finally {
      setSavingPanel(false);
    }
  };

  const handleAddPunch = async (e: React.FormEvent) => {
    e.preventDefault();
    await importAttendanceRows(
      account.uid,
      [
        {
          employeeId: selectedSummary.employeeId,
          employeeName: selectedSummary.employeeName,
          date: selectedSummary.date,
          inTime: newInTime,
          outTime: newOutTime,
          department: selectedSummary.department,
          shiftName: selectedSummary.shiftName,
        },
      ],
      'manual_entry',
      selectedSummary.calculationMode,
      employeeProfile ? [employeeProfile] : [],
    );
  };

  const handleSaveEditPunch = async (id: string) => {
    await updatePunchRecord(id, {
      inTime: editIn,
      outTime: editOut,
      shiftName: selectedSummary.shiftName,
    });
    setEditingSegId(null);
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/70 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl bg-[#0F1624] h-full overflow-y-auto border-l border-slate-800 flex flex-col text-slate-100">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-[#0F1624] border-b border-slate-800 px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
              <span className="text-sky-300">{selectedSummary.employeeId}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedSummary.department}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedSummary.shiftName}</span>
            </div>
            <h2 className="font-display text-lg font-semibold text-white mt-0.5">
              {selectedSummary.employeeName} — Interactive Employee Panel
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportEmployeePdf(selectedSummary, allEmployeeSummaries, note)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" /> Export PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close employee panel"
              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6 flex-1">
          {/* Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#161F30] border border-slate-800 rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Focus Date</div>
              <div className="font-mono text-sm font-semibold text-sky-300 mt-1 tabular-nums">
                {selectedSummary.date}
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                {selectedSummary.firstInTime} – {selectedSummary.lastOutTime}
              </div>
            </div>
            <div className="bg-[#161F30] border border-slate-800 rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Net Work / Max Cycle</div>
              <div className="font-mono text-sm font-semibold text-slate-100 mt-1 tabular-nums">
                {formatMinutesToDuration(selectedSummary.totalWorkMinutes)}
              </div>
              <div
                className={`text-[11px] font-mono mt-0.5 ${
                  selectedSummary.continuousWorkExceeded ? 'text-amber-300 font-medium' : 'text-slate-400'
                }`}
              >
                Max cycle {selectedSummary.maxContinuousWorkMinutes}m / {selectedSummary.continuousWorkLimitMinutes}m
              </div>
            </div>
            <div className="bg-[#161F30] border border-slate-800 rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Break Used / Count</div>
              <div
                className={`font-mono text-sm font-semibold mt-1 tabular-nums ${
                  selectedSummary.breakOverrunMinutes > 0 || selectedSummary.breakCountExceeded || selectedSummary.isLateInBreak
                    ? 'text-rose-400'
                    : 'text-emerald-400'
                }`}
              >
                {selectedSummary.totalBreakMinutes}m / {selectedSummary.breakLimitMinutes}m
              </div>
              <div
                className={`text-[11px] font-mono mt-0.5 ${
                  selectedSummary.breakCountExceeded ? 'text-rose-400 font-semibold' : 'text-slate-400'
                }`}
              >
                {selectedSummary.breakIntervals.filter((b) => !b.isWashroomExcluded).length} /{' '}
                {selectedSummary.maxBreaksPerShift} breaks
                {selectedSummary.washroomBreaksExcludedCount > 0
                  ? ` · ${selectedSummary.washroomBreaksExcludedCount} WR excl.`
                  : ''}
              </div>
            </div>
            <div className="bg-[#161F30] border border-slate-800 rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Late Break / Shift</div>
              <div
                className={`font-mono text-sm font-semibold mt-1 tabular-nums ${
                  selectedSummary.isLateInBreak || selectedSummary.overtimeMinutes > 0
                    ? 'text-rose-400'
                    : selectedSummary.isLateBreakOut
                      ? 'text-amber-300'
                      : 'text-emerald-400'
                }`}
              >
                {selectedSummary.isLateInBreak
                  ? `In +${selectedSummary.lateInBreakMinutes}m`
                  : selectedSummary.isLateBreakOut
                    ? `Out +${selectedSummary.lateBreakOutMinutes}m`
                    : selectedSummary.overtimeMinutes > 0
                      ? `+${selectedSummary.overtimeMinutes}m OT`
                      : 'Nominal'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {selectedSummary.isLateShift
                  ? `Late Shift +${selectedSummary.lateShiftMinutes}m`
                  : selectedSummary.isEarlyOut
                    ? `Early Out -${selectedSummary.earlyOutMinutes}m`
                    : 'On-time shift'}
              </div>
            </div>
          </div>

          {/* Break Allowance & Interactive What-If Simulator */}
          <div className="border border-slate-800 rounded-xl p-5 space-y-4 bg-[#161F30]">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-teal-400" />
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Interactive Break Allowance &amp; Simulator
                </h3>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-300">
                {projectedBreak}m / {selectedSummary.breakLimitMinutes}m (+{selectedSummary.gracePeriodMinutes}m grace)
              </span>
            </div>

            <div className="h-3 w-full bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  projectedOverrun > selectedSummary.gracePeriodMinutes
                    ? 'bg-rose-500'
                    : projectedOverrun > 0
                      ? 'bg-amber-400'
                      : 'bg-teal-400'
                }`}
                style={{ width: `${breakPct}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="text-xs text-slate-300 flex items-center gap-3">
                <span>Simulate extra break (+{simulatedExtraBreakMin} min):</span>
                <input
                  type="range"
                  min={0}
                  max={60}
                  step={5}
                  value={simulatedExtraBreakMin}
                  onChange={(e) => setSimulatedExtraBreakMin(Number(e.target.value))}
                  className="accent-teal-400 cursor-pointer"
                />
              </label>
              <span
                className={`text-xs font-medium ${
                  projectedOverrun > 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {projectedOverrun > 0
                  ? `Exceeds daily limit by ${projectedOverrun}m`
                  : `${selectedSummary.breakLimitMinutes - projectedBreak}m allowance remaining`}
              </span>
            </div>
          </div>

          {/* Active Employee Alerts (Manager/Admin Actionable when Overtime Alerts Activated) */}
          {!readOnly && overtimeAlertsEnabled && employeeAlerts.length > 0 && (
            <div className="border border-rose-500/35 bg-rose-950/35 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-rose-200 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                Employee Overtime &amp; Break Alerts ({employeeAlerts.length})
              </div>
              {employeeAlerts.map((al) => (
                <div key={al.id} className="bg-[#111827] border border-rose-500/30 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-medium text-slate-100">{al.message}</div>
                    <div className="text-slate-400 mt-0.5 font-mono">
                      Status: {al.status} {al.acknowledgedBy ? `· by ${al.acknowledgedBy}` : ''}
                    </div>
                  </div>
                  {al.status !== 'resolved' && (
                    <div className="flex items-center gap-2">
                      {al.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => void updateAlertStatus(al, 'acknowledged', account.email, note)}
                          className="px-2.5 py-1 font-medium text-amber-300 bg-amber-500/20 border border-amber-500/30 rounded hover:bg-amber-500/30 cursor-pointer"
                        >
                          Acknowledge
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void updateAlertStatus(al, 'resolved', account.email, note)}
                        className="px-2.5 py-1 font-medium text-slate-950 bg-teal-400 rounded hover:bg-teal-300 cursor-pointer"
                      >
                        Resolve
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Calculated Break Out & Break In Punches */}
          <div className="border border-slate-800 rounded-xl overflow-hidden bg-[#111827]">
            <div className="px-4 py-3 border-b border-slate-800 bg-[#0B111E] flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Break Out &amp; Break In Punches
              </h3>
              <span className="text-xs font-mono text-slate-400">
                Single Cap: {selectedSummary.singleBreakCapMinutes}m · Max {selectedSummary.maxBreaksPerShift} breaks
              </span>
            </div>
            {selectedSummary.breakIntervals.length === 0 ? (
              <div className="p-4 text-xs text-slate-400">
                No break intervals detected between punches on {selectedSummary.date}. Add a split punch below to compute mid-shift break gaps.
              </div>
            ) : (
              <div className="divide-y divide-slate-800">
                {selectedSummary.breakIntervals.map((b, idx) => (
                  <div key={idx} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-mono text-slate-100">
                        <span className="text-slate-400">
                          {b.isWashroomExcluded ? 'Washroom Gap:' : `Break ${b.breakNumber || idx + 1}:`}
                        </span>{' '}
                        <span className="text-sky-300">Out {b.start}</span> →{' '}
                        <span className="text-teal-300">In {b.end}</span>
                      </div>
                      {!b.isWashroomExcluded && b.expectedOut && b.expectedIn && (
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          Target Out {b.expectedOut} · Target In {b.expectedIn}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold tabular-nums text-slate-100">
                        {b.durationMinutes}m
                      </span>
                      <span
                        className={
                          b.isWashroomExcluded
                            ? 'text-violet-300 font-medium'
                            : b.isLateIn
                              ? 'text-rose-400 font-semibold'
                              : b.isLateOut
                                ? 'text-amber-300 font-semibold'
                                : 'text-emerald-400'
                        }
                      >
                        {b.isWashroomExcluded
                          ? 'Excluded (Washroom)'
                          : b.isLateIn && b.isLateOut
                            ? `Late Out +${b.lateOutMinutes}m · Late In +${b.lateInMinutes}m`
                            : b.isLateIn
                              ? `Late Break In (+${b.lateInMinutes}m)`
                              : b.isLateOut
                                ? `Late Break Out (+${b.lateOutMinutes}m)`
                                : 'On Time'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Punch Segments Editor */}
          <div className="border border-slate-800 rounded-xl overflow-hidden bg-[#111827]">
            <div className="px-4 py-3 border-b border-slate-800 bg-[#0B111E] flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Recorded Shift Punches ({selectedSummary.date})
              </h3>
              <span className="text-xs font-mono text-slate-400">
                {selectedSummary.workSegments.length} sessions
              </span>
            </div>
            <div className="divide-y divide-slate-800">
              {selectedSummary.workSegments.map((seg) => {
                const isEditing = editingSegId === seg.id;
                return (
                  <div key={seg.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    {isEditing ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          value={editIn}
                          onChange={(e) => setEditIn(e.target.value)}
                          className="px-2 py-1 border border-slate-700 bg-[#0B111E] text-slate-100 rounded font-mono"
                        />
                        <span>→</span>
                        <input
                          type="time"
                          value={editOut}
                          onChange={(e) => setEditOut(e.target.value)}
                          className="px-2 py-1 border border-slate-700 bg-[#0B111E] text-slate-100 rounded font-mono"
                        />
                      </div>
                    ) : (
                      <div className="font-mono text-slate-200">
                        {seg.inTime} → {seg.outTime}{' '}
                        <span className="text-slate-400">({formatMinutesToDuration(seg.durationMinutes)})</span>
                      </div>
                    )}

                    {!readOnly && (
                      <div className="flex items-center gap-2">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleSaveEditPunch(seg.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-teal-600 text-white rounded cursor-pointer"
                            >
                              <Check className="w-3 h-3" /> Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSegId(null)}
                              className="px-2 py-1 border border-slate-700 text-slate-300 rounded cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSegId(seg.id);
                                setEditIn(seg.inTime.slice(0, 5));
                                setEditOut(seg.outTime.slice(0, 5));
                              }}
                              className="text-teal-300 hover:text-teal-200 underline cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void deletePunchRecord(seg.id)}
                              aria-label="Delete punch"
                              className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {!readOnly && (
              <form onSubmit={handleAddPunch} className="p-3 bg-[#0B111E] border-t border-slate-800 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-400">Add punch:</span>
                <input
                  type="time"
                  required
                  value={newInTime}
                  onChange={(e) => setNewInTime(e.target.value)}
                  className="px-2 py-1 text-xs font-mono border border-slate-700 rounded bg-[#111827] text-slate-100"
                />
                <span className="text-xs text-slate-500">to</span>
                <input
                  type="time"
                  required
                  value={newOutTime}
                  onChange={(e) => setNewOutTime(e.target.value)}
                  className="px-2 py-1 text-xs font-mono border border-slate-700 rounded bg-[#111827] text-slate-100"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-slate-950 bg-teal-400 rounded hover:bg-teal-300 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </form>
            )}
          </div>

          {/* Supervisor Controls & Custom Limit */}
          {employeeProfile && !readOnly && (
            <div className="border border-slate-800 rounded-xl p-5 space-y-4 bg-[#111827]">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Supervisor Controls &amp; Employee Break Override
              </h3>

              {panelSavedMsg && (
                <div className="text-xs text-emerald-400 font-medium">{panelSavedMsg}</div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Employee Status</label>
                  <select
                    value={empStatus}
                    onChange={(e) => setEmpStatus(e.target.value as EmployeeProfile['status'])}
                    className="w-full px-3 py-2 text-xs border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100"
                  >
                    <option value="active">Active</option>
                    <option value="on_break">On Break</option>
                    <option value="overtime_flagged">Overtime Flagged</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Custom Daily Break Limit (min, 0 = use policy)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={480}
                    disabled={!isAdmin}
                    value={customCap}
                    onChange={(e) => setCustomCap(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Manager / Admin Note
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Record reason for break extension or overtime approval..."
                  className="w-full p-2.5 text-xs border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 placeholder:text-slate-500"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingPanel}
                  onClick={() => void handleSaveEmployeePanel()}
                  className="px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 cursor-pointer disabled:opacity-60"
                >
                  {savingPanel ? 'Saving...' : 'Save Panel Updates'}
                </button>
              </div>
            </div>
          )}

          {readOnly && note.trim() && (
            <div className="border border-slate-800 rounded-xl p-4 bg-[#111827]">
              <div className="text-xs font-medium text-slate-400 mb-1">Supervisor Note</div>
              <div className="text-xs text-slate-200">{note}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
