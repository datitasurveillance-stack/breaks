import React, { useEffect, useState } from 'react';
import { Sliders, Plus, Trash2, CheckCircle2, Lock, Sparkles, BellRing, BellOff } from 'lucide-react';
import type {
  BreakPolicy,
  CalculationMode,
  GlobalBreakSettings,
  UserAccount,
} from '../types/workforce.ts';
import {
  applyCurrentBreakRulesPreset,
  createBreakPolicy,
  deleteBreakPolicy,
  saveGlobalSettings,
  setOvertimeAlertsEnabled,
} from '../lib/workforceService.ts';

interface BreakSettingsViewProps {
  account: UserAccount;
  settings: Omit<GlobalBreakSettings, 'updatedBy'>;
  policies: BreakPolicy[];
}

export const BreakSettingsView: React.FC<BreakSettingsViewProps> = ({
  account,
  settings,
  policies,
}) => {
  const isAdmin = account.role === 'admin';
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [applyingPreset, setApplyingPreset] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Department/Shift policy override form
  const [dept, setDept] = useState('Dealer');
  const [shift, setShift] = useState('Shift A (10:00-19:00)');
  const [dailyCap, setDailyCap] = useState(120);
  const [singleCap, setSingleCap] = useState(30);
  const [maxBreaks, setMaxBreaks] = useState(4);
  const [contLimit, setContLimit] = useState(90);
  const [shiftDur, setShiftDur] = useState(420);
  const [otBuffer, setOtBuffer] = useState(15);
  const [policyStart, setPolicyStart] = useState('10:00');
  const [policyEnd, setPolicyEnd] = useState('19:00');

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSaveGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    setSavedNotice(null);
    try {
      await saveGlobalSettings(account.uid, form);
      setSavedNotice('Settings saved. All dashboard calculations and periodic reports updated immediately.');
    } finally {
      setSaving(false);
    }
  };

  const [togglingAlerts, setTogglingAlerts] = useState(false);

  const handleToggleOvertimeAlerts = async () => {
    if (!isAdmin) return;
    setTogglingAlerts(true);
    setSavedNotice(null);
    const nextVal = !settings.overtimeAlertsEnabled;
    try {
      await setOvertimeAlertsEnabled(account.uid, settings, nextVal);
      setForm((prev) => ({ ...prev, overtimeAlertsEnabled: nextVal }));
      setSavedNotice(
        nextVal
          ? 'Overtime Alerts ACTIVATED across Admin & Manager portals.'
          : 'Overtime Alerts DEACTIVATED and removed from active dashboards.',
      );
    } finally {
      setTogglingAlerts(false);
    }
  };

  const handleApplyPreset = async () => {
    if (!isAdmin) return;
    setApplyingPreset(true);
    setSavedNotice(null);
    try {
      await applyCurrentBreakRulesPreset(account.uid, settings.overtimeAlertsEnabled);
      setSavedNotice(
        'Current Break System rules applied (90m work / 30m break, 4 breaks for Dealer/DI/Inspector, 3 breaks for Pit Staff, <=10m washroom gaps excluded).',
      );
    } finally {
      setApplyingPreset(false);
    }
  };

  const handleAddPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !dept.trim() || !shift.trim()) return;
    await createBreakPolicy(account.uid, {
      department: dept.trim(),
      shiftName: shift.trim(),
      dailyBreakLimitMinutes: Number(dailyCap),
      singleBreakCapMinutes: Number(singleCap),
      maxBreaksPerShift: Number(maxBreaks),
      continuousWorkLimitMinutes: Number(contLimit),
      shiftDurationMinutes: Number(shiftDur),
      overtimeThresholdMinutes: Number(otBuffer),
      expectedShiftStart: policyStart,
      expectedShiftEnd: policyEnd,
    });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-white">
            Break Limit, Cycle &amp; Shift Punctuality Settings
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Enforce Current Break System rules: 90m continuous work / 30m break, role-specific break caps, washroom gap exclusions, and shift schedules.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {isAdmin ? (
            <button
              type="button"
              disabled={applyingPreset}
              onClick={() => void handleApplyPreset()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-teal-300 bg-teal-500/15 border border-teal-500/30 rounded-lg hover:bg-teal-500/25 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-teal-400" />
              {applyingPreset ? 'Applying Preset...' : 'Apply Current Break Rules Preset (90m/30m)'}
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 bg-[#161F30] border border-slate-700 px-3 py-1.5 rounded-lg">
              <Lock className="w-3.5 h-3.5 text-amber-400" /> Read-only view (Admin privileges required to edit)
            </div>
          )}
        </div>
      </div>

      {savedNotice && (
        <div className="border border-emerald-500/30 bg-emerald-500/10 text-emerald-200 rounded-lg px-4 py-3 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Admin Overtime Alert Activation Control */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {settings.overtimeAlertsEnabled ? (
            <BellRing className="w-5 h-5 text-rose-400 mt-0.5 shrink-0" />
          ) : (
            <BellOff className="w-5 h-5 text-slate-400 mt-0.5 shrink-0" />
          )}
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="font-display text-base font-semibold text-white">
                Overtime Alerts Module
              </h3>
              <span
                className={`text-xs font-mono px-2 py-0.5 rounded border ${
                  settings.overtimeAlertsEnabled
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                {settings.overtimeAlertsEnabled ? 'ACTIVE' : 'DEACTIVATED'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {settings.overtimeAlertsEnabled
                ? 'Overtime Alerts tab, dashboard alert banners, and real-time alert notifications are currently visible for Admin and Manager logins.'
                : 'Overtime Alerts are currently deactivated and hidden from dashboards and navigation. Activate below whenever needed.'}
            </p>
          </div>
        </div>

        {isAdmin && (
          <button
            type="button"
            disabled={togglingAlerts}
            onClick={() => void handleToggleOvertimeAlerts()}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
              settings.overtimeAlertsEnabled
                ? 'bg-slate-800 text-slate-200 border-slate-600 hover:bg-slate-700'
                : 'bg-rose-500 text-white border-rose-400 hover:bg-rose-400'
            }`}
          >
            {settings.overtimeAlertsEnabled ? (
              <>
                <BellOff className="w-3.5 h-3.5" />
                {togglingAlerts ? 'Updating...' : 'Deactivate Overtime Alerts'}
              </>
            ) : (
              <>
                <BellRing className="w-3.5 h-3.5" />
                {togglingAlerts ? 'Updating...' : 'Activate Overtime Alerts'}
              </>
            )}
          </button>
        )}
      </div>

      {/* Global Settings Form */}
      <form onSubmit={handleSaveGlobal} className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-6">
        <div className="flex items-center gap-2.5 border-b border-slate-800 pb-4">
          <Sliders className="w-4 h-4 text-teal-400" />
          <h3 className="font-display text-base font-semibold text-white">
            Global Current Break System Thresholds
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Daily Break Limit (minutes)
            </label>
            <input
              type="number"
              min={1}
              max={480}
              disabled={!isAdmin}
              value={form.dailyBreakLimitMinutes}
              onChange={(e) => setForm({ ...form, dailyBreakLimitMinutes: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-60 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Single Break Cap (minutes)
            </label>
            <input
              type="number"
              min={1}
              max={240}
              disabled={!isAdmin}
              value={form.singleBreakCapMinutes}
              onChange={(e) => setForm({ ...form, singleBreakCapMinutes: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-60 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Max Scheduled Breaks / Shift
            </label>
            <input
              type="number"
              min={1}
              max={10}
              disabled={!isAdmin}
              value={form.maxBreaksPerShift}
              onChange={(e) => setForm({ ...form, maxBreaksPerShift: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-60 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Continuous Work Limit (minutes)
            </label>
            <input
              type="number"
              min={30}
              max={240}
              disabled={!isAdmin}
              value={form.continuousWorkLimitMinutes}
              onChange={(e) => setForm({ ...form, continuousWorkLimitMinutes: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-60 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Washroom Exclusion Cap (&le; min)
            </label>
            <input
              type="number"
              min={0}
              max={30}
              disabled={!isAdmin}
              value={form.washroomExclusionMinutes}
              onChange={(e) => setForm({ ...form, washroomExclusionMinutes: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-60 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Break Grace Period (minutes)
            </label>
            <input
              type="number"
              min={0}
              max={60}
              disabled={!isAdmin}
              value={form.gracePeriodMinutes}
              onChange={(e) => setForm({ ...form, gracePeriodMinutes: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-60 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Expected Shift Start Time
            </label>
            <input
              type="time"
              disabled={!isAdmin}
              value={form.expectedShiftStart}
              onChange={(e) => setForm({ ...form, expectedShiftStart: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-60 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Expected Shift End Time
            </label>
            <input
              type="time"
              disabled={!isAdmin}
              value={form.expectedShiftEnd}
              onChange={(e) => setForm({ ...form, expectedShiftEnd: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-60 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Late Shift Grace (minutes)
            </label>
            <input
              type="number"
              min={0}
              max={120}
              disabled={!isAdmin}
              value={form.lateShiftGraceMinutes}
              onChange={(e) => setForm({ ...form, lateShiftGraceMinutes: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-60 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Early Out Grace (minutes)
            </label>
            <input
              type="number"
              min={0}
              max={120}
              disabled={!isAdmin}
              value={form.earlyOutGraceMinutes}
              onChange={(e) => setForm({ ...form, earlyOutGraceMinutes: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-60 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Net Duty Work Target (minutes)
            </label>
            <input
              type="number"
              min={60}
              max={960}
              disabled={!isAdmin}
              value={form.shiftDurationMinutes}
              onChange={(e) => setForm({ ...form, shiftDurationMinutes: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-60 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Overtime Alert Buffer (minutes)
            </label>
            <input
              type="number"
              min={0}
              max={240}
              disabled={!isAdmin}
              value={form.overtimeThresholdMinutes}
              onChange={(e) => setForm({ ...form, overtimeThresholdMinutes: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-60 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Default Calculation Mode
            </label>
            <select
              disabled={!isAdmin}
              value={form.calculationMode}
              onChange={(e) => setForm({ ...form, calculationMode: e.target.value as CalculationMode })}
              className="w-full px-3 py-2 text-sm border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 disabled:opacity-60 focus:border-teal-400 focus:outline-none"
            >
              <option value="shift_gaps" className="bg-slate-900">Shift Punches (Gaps = Breaks, Washroom &le;{form.washroomExclusionMinutes}m Excluded)</option>
              <option value="direct_break" className="bg-slate-900">Direct Break Punches</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-800">
          <label className="inline-flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              disabled={!isAdmin}
              checked={form.autoAlertManagers}
              onChange={(e) => setForm({ ...form, autoAlertManagers: e.target.checked })}
              className="accent-teal-400"
            />
            Automatically dispatch real-time alerts to department managers on overtime, excess break count, or break overrun
          </label>

          {isAdmin && (
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {saving ? 'Saving Limits...' : 'Save Global Settings'}
            </button>
          )}
        </div>
      </form>

      {/* Department & Shift Policy Overrides */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Department &amp; Shift Policies (Dealer, DI, Inspector, Pit Staff)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Override global break limits, max break counts (3 for Pit Staff, 4 for Dealers/DI/Inspectors), continuous work cycle caps, and rotational shift timings.
            </p>
          </div>
        </div>

        {isAdmin && (
          <form onSubmit={handleAddPolicy} className="p-6 bg-[#0B111E] border-b border-slate-800 grid grid-cols-2 md:grid-cols-11 gap-3 items-end">
            <div className="col-span-2 md:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1">Department</label>
              <input
                type="text"
                required
                value={dept}
                onChange={(e) => setDept(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-700 rounded-md bg-[#111827] text-slate-100"
              />
            </div>
            <div className="col-span-2 md:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1">Shift Name</label>
              <input
                type="text"
                required
                value={shift}
                onChange={(e) => setShift(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-700 rounded-md bg-[#111827] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Start</label>
              <input
                type="time"
                required
                value={policyStart}
                onChange={(e) => setPolicyStart(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-700 rounded-md bg-[#111827] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">End</label>
              <input
                type="time"
                required
                value={policyEnd}
                onChange={(e) => setPolicyEnd(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-700 rounded-md bg-[#111827] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Total (m)</label>
              <input
                type="number"
                min={1}
                max={480}
                value={dailyCap}
                onChange={(e) => setDailyCap(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-700 rounded-md bg-[#111827] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Breaks</label>
              <input
                type="number"
                min={1}
                max={10}
                value={maxBreaks}
                onChange={(e) => setMaxBreaks(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-700 rounded-md bg-[#111827] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Cycle (m)</label>
              <input
                type="number"
                min={30}
                max={240}
                value={contLimit}
                onChange={(e) => setContLimit(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-700 rounded-md bg-[#111827] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Duty (m)</label>
              <input
                type="number"
                min={60}
                max={960}
                value={shiftDur}
                onChange={(e) => setShiftDur(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-700 rounded-md bg-[#111827] text-slate-100"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-sky-400 rounded-md hover:bg-sky-300 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0E1422] text-xs font-medium text-slate-400">
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Shift Name</th>
                <th className="py-3 px-4">Schedule</th>
                <th className="py-3 px-4 text-right">Max Breaks</th>
                <th className="py-3 px-4 text-right">Break Total</th>
                <th className="py-3 px-4 text-right">Single Cap</th>
                <th className="py-3 px-4 text-right">Work Cycle</th>
                <th className="py-3 px-4 text-right">Net Duty</th>
                <th className="py-3 px-4 text-right">OT Buffer</th>
                {isAdmin && <th className="py-3 px-4 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {policies.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 10 : 9} className="py-6 px-4 text-center text-slate-400 text-sm">
                    No department overrides stored yet. Click &ldquo;Apply Current Break Rules Preset&rdquo; above or load the 30-day demo dataset to configure Dealer, DI, Inspector, and Pit Staff rules.
                  </td>
                </tr>
              ) : (
                policies.map((p) => (
                  <tr key={p.id} className="hover:bg-[#161F30]">
                    <td className="py-3 px-4 font-medium text-white">{p.department}</td>
                    <td className="py-3 px-4 text-slate-300">{p.shiftName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-sky-400 tabular-nums">
                      {p.expectedShiftStart} – {p.expectedShiftEnd}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-violet-300">{p.maxBreaksPerShift}x</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-teal-300">{p.dailyBreakLimitMinutes}m</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">{p.singleBreakCapMinutes}m</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-300">{p.continuousWorkLimitMinutes}m</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">{p.shiftDurationMinutes}m</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-400">{p.overtimeThresholdMinutes}m</td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void deleteBreakPolicy(p.id)}
                          aria-label="Delete policy"
                          className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

