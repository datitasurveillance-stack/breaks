import React, { useState } from 'react';
import { Bell, CheckCircle2, AlertTriangle, ExternalLink } from 'lucide-react';
import type { OvertimeAlert, UserAccount } from '../types/workforce.ts';
import { updateAlertStatus } from '../lib/workforceService.ts';

interface AlertsPanelViewProps {
  account: UserAccount;
  alerts: OvertimeAlert[];
  onInspectEmployee: (employeeId: string, date: string) => void;
}

export const AlertsPanelView: React.FC<AlertsPanelViewProps> = ({
  account,
  alerts,
  onInspectEmployee,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'acknowledged' | 'resolved'>('all');
  const [notes, setNotes] = useState<Record<string, string>>({});

  const filtered = alerts.filter((a) => (statusFilter === 'all' ? true : a.status === statusFilter));
  const activeCount = alerts.filter((a) => a.status === 'active').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-white">
            Real-Time Overtime &amp; Break Breach Alerts
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Live department-scoped notifications for shift overtime and break allowance overruns.
          </p>
        </div>

        <div className="inline-flex p-1 bg-[#111827] border border-slate-800 rounded-lg gap-1">
          {(['all', 'active', 'acknowledged', 'resolved'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap border ${
                statusFilter === tab
                  ? 'bg-teal-500/15 text-teal-300 border-teal-500/30'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              {tab} {tab === 'active' ? `(${activeCount})` : ''}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-10 text-center">
          <Bell className="w-8 h-8 text-slate-600 mx-auto mb-3" />
          <div className="text-sm font-medium text-white">No matching alerts</div>
          <p className="text-xs text-slate-400 mt-1">
            Overtime and break limit breaches will appear here in real time when employee punch logs are imported.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((al) => {
            const noteVal = notes[al.id] ?? al.managerNote ?? '';
            return (
              <div
                key={al.id}
                className="bg-[#111827] border border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-slate-700 transition-colors"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded border ${
                        al.severity === 'critical'
                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {al.severity === 'critical' ? 'Critical' : 'Warning'} · {al.alertType.replace('_', ' ')}
                    </span>
                    <span className="text-slate-700">|</span>
                    <span className="font-mono text-sky-400">{al.employeeId}</span>
                    <span className="text-slate-700">|</span>
                    <span className="text-slate-300">{al.department} · {al.shiftName}</span>
                    <span className="text-slate-700">|</span>
                    <span className="font-mono tabular-nums text-slate-400">{al.date}</span>
                  </div>

                  <div className="text-sm font-medium text-white">{al.message}</div>

                  <div className="text-xs font-mono text-slate-400 tabular-nums">
                    Overtime: <span className="text-violet-300">+{al.overtimeMinutes}m</span> · Break Used:{' '}
                    <span className="text-rose-300">
                      {al.breakMinutes}m / {al.breakLimitMinutes}m
                    </span>
                    {al.acknowledgedBy ? ` · Handled by ${al.acknowledgedBy}` : ''}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {al.status !== 'resolved' && (
                    <input
                      type="text"
                      value={noteVal}
                      onChange={(e) => setNotes({ ...notes, [al.id]: e.target.value })}
                      placeholder="Manager note..."
                      className="px-3 py-1.5 text-xs border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 placeholder:text-slate-500 w-48 focus:border-teal-400 focus:outline-none"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => onInspectEmployee(al.employeeId, al.date)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-sky-300 bg-[#161F30] border border-slate-700 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    Employee Panel <ExternalLink className="w-3 h-3" />
                  </button>

                  {al.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => void updateAlertStatus(al, 'acknowledged', account.email, noteVal)}
                      className="px-3 py-1.5 text-xs font-medium text-amber-200 bg-amber-500/15 border border-amber-500/30 rounded-lg hover:bg-amber-500/25 cursor-pointer whitespace-nowrap"
                    >
                      Acknowledge
                    </button>
                  )}

                  {al.status !== 'resolved' ? (
                    <button
                      type="button"
                      onClick={() => void updateAlertStatus(al, 'resolved', account.email, noteVal)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 cursor-pointer whitespace-nowrap"
                    >
                      Resolve
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Resolved
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
