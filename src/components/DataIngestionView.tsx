import React, { useState } from 'react';
import {
  Upload,
  Database,
  PlusCircle,
  FileText,
  Download,
  CheckCircle2,
  AlertTriangle,
  Play,
} from 'lucide-react';
import type {
  CalculationMode,
  EmployeeProfile,
  GlobalBreakSettings,
  OvertimeAlert,
  BreakPolicy,
  BreakRecord,
  RecordSource,
  UserAccount,
} from '../types/workforce.ts';
import { authFetch } from '../lib/firebase.ts';
import { parseAttendanceText, type ParsedAttendanceRow } from '../lib/parser.ts';
import { calculateBreakSummaries } from '../lib/breakCalculator.ts';
import { importAttendanceRows, syncOvertimeAlertsForSummaries } from '../lib/workforceService.ts';
import { exportThirtyDayRawPunchesTxt, exportThirtyDaySampleCsv } from '../lib/sampleExport.ts';

interface DataIngestionViewProps {
  account: UserAccount;
  settings: Omit<GlobalBreakSettings, 'updatedBy'>;
  policies: BreakPolicy[];
  employees: EmployeeProfile[];
  existingRecords: BreakRecord[];
  existingAlerts: OvertimeAlert[];
  onImported: (message: string) => void;
}

const SAMPLE_TXT = `EmployeeID,Date,InTime,OutTime,Department,ShiftName,EmployeeName
EMP-001,2026-12-11,10:00,11:30,Dealer,Shift A (10:00-19:00),Vishal Sharma
EMP-001,2026-12-11,12:00,13:30,Dealer,Shift A (10:00-19:00),Vishal Sharma
EMP-001,2026-12-11,14:00,15:30,Dealer,Shift A (10:00-19:00),Vishal Sharma
EMP-001,2026-12-11,16:00,17:30,Dealer,Shift A (10:00-19:00),Vishal Sharma
EMP-001,2026-12-11,18:00,19:00,Dealer,Shift A (10:00-19:00),Vishal Sharma
EMP-002,2026-12-11,16:00,17:30,Dealer,Shift B (16:00-01:00),Karan Malhotra
EMP-002,2026-12-11,18:00,19:30,Dealer,Shift B (16:00-01:00),Karan Malhotra
EMP-002,2026-12-11,20:16,21:46,Dealer,Shift B (16:00-01:00),Karan Malhotra
EMP-002,2026-12-11,22:16,23:46,Dealer,Shift B (16:00-01:00),Karan Malhotra
EMP-002,2026-12-11,00:16,01:05,Dealer,Shift B (16:00-01:00),Karan Malhotra
EMP-003,2026-12-11,10:14,11:58,Dealer,Shift A (10:00-19:00),Suhas Kulkarni
EMP-003,2026-12-11,12:28,13:58,Dealer,Shift A (10:00-19:00),Suhas Kulkarni
EMP-003,2026-12-11,14:43,16:13,Dealer,Shift A (10:00-19:00),Suhas Kulkarni
EMP-003,2026-12-11,16:43,18:13,Dealer,Shift A (10:00-19:00),Suhas Kulkarni
EMP-003,2026-12-11,18:43,19:15,Dealer,Shift A (10:00-19:00),Suhas Kulkarni`;

export const DataIngestionView: React.FC<DataIngestionViewProps> = ({
  account,
  settings,
  policies,
  employees,
  existingRecords,
  existingAlerts,
  onImported,
}) => {
  const [sourceTab, setSourceTab] = useState<'text' | 'mssql' | 'manual'>('text');
  const [calcMode, setCalcMode] = useState<CalculationMode>(settings.calculationMode);

  // Text import state
  const [rawText, setRawText] = useState('');
  const [previewRows, setPreviewRows] = useState<ParsedAttendanceRow[]>([]);
  const [parseErrors, setParseErrors] = useState<{ line: number; raw: string; reason: string }[]>([]);
  const [detectedFormat, setDetectedFormat] = useState<string>('');
  const [previewSource, setPreviewSource] = useState<RecordSource>('text_file');
  const [importing, setImporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // MS SQL Server state
  const [sqlServer, setSqlServer] = useState('');
  const [sqlPort, setSqlPort] = useState('1433');
  const [sqlDb, setSqlDb] = useState('');
  const [sqlUser, setSqlUser] = useState('');
  const [sqlPassword, setSqlPassword] = useState('');
  const [sqlQuery, setSqlQuery] = useState(
    'SELECT EmployeeID, ShiftDate, InTime, OutTime, Department, ShiftName, EmployeeName FROM dbo.AttendanceLogs',
  );
  const [sqlEncrypt, setSqlEncrypt] = useState(true);
  const [sqlTrustCert, setSqlTrustCert] = useState(true);
  const [fetchingSql, setFetchingSql] = useState(false);

  // Manual single entry state
  const [mEmpId, setMEmpId] = useState('');
  const [mEmpName, setMEmpName] = useState('');
  const [mDate, setMDate] = useState(new Date().toISOString().slice(0, 10));
  const [mInTime, setMInTime] = useState('10:00');
  const [mOutTime, setMOutTime] = useState('11:30');
  const [mDept, setMDept] = useState(
    account.role === 'manager' && account.assignedDepartments[0]
      ? account.assignedDepartments[0]
      : 'Dealer',
  );
  const [mShift, setMShift] = useState('Shift A (10:00-19:00)');

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setRawText(content);
      const parsed = parseAttendanceText(content);
      setPreviewRows(parsed.rows);
      setParseErrors(parsed.errors);
      setDetectedFormat(parsed.detectedFormat);
      setPreviewSource('text_file');
      setStatusMessage(null);
    };
    reader.readAsText(file);
  };

  const handleParseText = () => {
    const parsed = parseAttendanceText(rawText);
    setPreviewRows(parsed.rows);
    setParseErrors(parsed.errors);
    setDetectedFormat(parsed.detectedFormat);
    setPreviewSource('text_file');
    setStatusMessage(null);
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_TXT], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample_attendance_breaks.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFetchMssql = async (e: React.FormEvent) => {
    e.preventDefault();
    setFetchingSql(true);
    setStatusMessage(null);
    try {
      const res = await authFetch('/api/mssql/fetch', {
        method: 'POST',
        body: JSON.stringify({
          server: sqlServer,
          port: Number(sqlPort) || 1433,
          database: sqlDb,
          user: sqlUser,
          password: sqlPassword,
          queryOrTable: sqlQuery,
          encrypt: sqlEncrypt,
          trustServerCertificate: sqlTrustCert,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setStatusMessage({
          type: 'error',
          text: 'Direct MS SQL Server queries require the Node.js backend server and are unavailable on static hosting (such as GitHub Pages). Upload or paste an exported text/CSV file instead.',
        });
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({ type: 'error', text: data.error || 'Failed to query MS SQL Server.' });
        return;
      }
      setPreviewRows(data.rows ?? []);
      setParseErrors(data.errors ?? []);
      setDetectedFormat(data.detectedFormat || 'MS SQL Server');
      setPreviewSource('mssql_server');
      setStatusMessage({
        type: 'success',
        text: `Fetched ${data.rows?.length ?? 0} rows from MS SQL Server. Review below and click Commit to Dashboard.`,
      });
    } catch (err: unknown) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to reach SQL connector endpoint.',
      });
    } finally {
      setFetchingSql(false);
    }
  };

  const commitRows = async (rowsToCommit: ParsedAttendanceRow[], src: RecordSource) => {
    if (rowsToCommit.length === 0) return;
    const scopedRows =
      account.role === 'manager'
        ? rowsToCommit.filter((r) => account.assignedDepartments.includes(r.department))
        : rowsToCommit;

    const skippedDeptCount = rowsToCommit.length - scopedRows.length;
    if (scopedRows.length === 0) {
      setStatusMessage({
        type: 'error',
        text: `No rows match your assigned departments (${account.assignedDepartments.join(', ') || 'None'}).`,
      });
      return;
    }

    setImporting(true);
    setStatusMessage(null);
    try {
      const count = await importAttendanceRows(account.uid, scopedRows, src, calcMode, employees);

      const syntheticRecords: BreakRecord[] = [
        ...existingRecords,
        ...scopedRows.map((r, i) => ({
          id: `new_${Date.now()}_${i}`,
          ...r,
          source: src,
          calculationMode: calcMode,
          createdBy: account.uid,
        })),
      ];
      const summaries = calculateBreakSummaries(syntheticRecords, settings, policies, employees);
      const alertCount =
        settings.overtimeAlertsEnabled && settings.autoAlertManagers
          ? await syncOvertimeAlertsForSummaries(account.uid, summaries, existingAlerts)
          : 0;

      const msg =
        (settings.overtimeAlertsEnabled
          ? `Imported ${count} punch records (${alertCount} new real-time alerts dispatched).`
          : `Imported ${count} punch records into break timing ledger.`) +
        (skippedDeptCount > 0 ? ` (${skippedDeptCount} out-of-scope rows skipped.)` : '');

      setPreviewRows([]);
      setRawText('');
      setStatusMessage({ type: 'success', text: msg });
      onImported(msg);
    } finally {
      setImporting(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mEmpId.trim() || !mDate || !mInTime || !mOutTime || !mDept.trim() || !mShift.trim()) return;
    const row: ParsedAttendanceRow = {
      employeeId: mEmpId.trim(),
      employeeName: mEmpName.trim() || mEmpId.trim(),
      date: mDate,
      inTime: mInTime,
      outTime: mOutTime,
      department: mDept.trim(),
      shiftName: mShift.trim(),
    };
    await commitRows([row], 'manual_entry');
    setMEmpId('');
    setMEmpName('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-100">
            Attendance &amp; Break Data Ingestion
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Import employee punch logs from text files (.txt, .csv, .tsv, .rpt) or connect directly to MS SQL Server.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-[#111827] border border-slate-700 rounded-lg px-3 py-1.5">
          <span className="text-xs font-medium text-slate-400 whitespace-nowrap">Break Calculation:</span>
          <select
            value={calcMode}
            onChange={(e) => setCalcMode(e.target.value as CalculationMode)}
            className="text-xs font-medium text-slate-100 bg-transparent focus:outline-none cursor-pointer"
          >
            <option value="shift_gaps" className="bg-slate-900">Shift Punches (Gaps = Breaks)</option>
            <option value="direct_break" className="bg-slate-900">Direct Break Punches (In/Out = Break)</option>
          </select>
        </div>
      </div>

      {/* Source Tabs */}
      <div className="inline-flex p-1 bg-[#111827] border border-slate-800 rounded-lg gap-1">
        <button
          type="button"
          onClick={() => setSourceTab('text')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            sourceTab === 'text' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          <FileText className="w-4 h-4" /> Text / CSV File
        </button>
        <button
          type="button"
          onClick={() => setSourceTab('mssql')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            sourceTab === 'mssql' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          <Database className="w-4 h-4" /> MS SQL Server
        </button>
        <button
          type="button"
          onClick={() => setSourceTab('manual')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            sourceTab === 'manual' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          <PlusCircle className="w-4 h-4" /> Manual Entry
        </button>
      </div>

      {statusMessage && (
        <div
          className={`rounded-lg px-4 py-3 text-sm flex items-center gap-2.5 border ${
            statusMessage.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
              : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {sourceTab === 'text' && (
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-100">
                Upload or Paste Attendance Text Log
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Required columns: <span className="font-mono text-sky-300">EmployeeID, Date, InTime, OutTime, Department, ShiftName</span> (comma, tab, pipe, semicolon, or fixed-width).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setRawText(SAMPLE_TXT);
                  const parsed = parseAttendanceText(SAMPLE_TXT);
                  setPreviewRows(parsed.rows);
                  setParseErrors(parsed.errors);
                  setDetectedFormat(parsed.detectedFormat);
                  setPreviewSource('text_file');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-300 bg-teal-500/15 border border-teal-500/30 rounded-md hover:bg-teal-500/25 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" /> Load Sample Preview
              </button>
              <button
                type="button"
                onClick={() => exportThirtyDaySampleCsv()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-300 bg-sky-500/15 border border-sky-500/30 rounded-md hover:bg-sky-500/25 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" /> 30 Emp × 30d Client CSV
              </button>
              <button
                type="button"
                onClick={() => exportThirtyDayRawPunchesTxt()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-violet-300 bg-violet-500/15 border border-violet-500/30 rounded-md hover:bg-violet-500/25 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" /> 30 Emp × 30d Raw .txt
              </button>
              <button
                type="button"
                onClick={handleDownloadSample}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 border border-slate-700 rounded-md hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" /> 1-Day Sample .txt
              </button>
            </div>
          </div>

          <label className="flex flex-col items-center justify-center border border-dashed border-slate-700 rounded-lg p-6 bg-[#0B111E] hover:bg-[#161F30] transition-colors cursor-pointer">
            <Upload className="w-6 h-6 text-teal-400 mb-2" />
            <span className="text-sm font-medium text-slate-200">
              Choose attendance file (.txt, .csv, .tsv, .rpt, .json)
            </span>
            <span className="text-xs text-slate-400 mt-0.5">
              Or paste raw rows / SSMS export below
            </span>
            <input
              type="file"
              accept=".txt,.csv,.tsv,.rpt,.log,.json"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          <div>
            <textarea
              rows={7}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`EmployeeID,Date,InTime,OutTime,Department,ShiftName\nEMP-001,2026-12-11,10:00,11:30,Dealer,Shift A (10:00-19:00)\nEMP-001,2026-12-11,12:14,13:44,Dealer,Shift A (10:00-19:00)`}
              className="w-full p-3.5 font-mono text-xs border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <div className="flex justify-end mt-3">
              <button
                type="button"
                onClick={handleParseText}
                disabled={!rawText.trim()}
                className="px-4 py-2 text-sm font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                Parse &amp; Preview Rows
              </button>
            </div>
          </div>
        </div>
      )}

      {sourceTab === 'mssql' && (
        <form onSubmit={handleFetchMssql} className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-100">
              MS SQL Server Read-Only Query Connector
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Connect directly to a network-reachable MS SQL Server instance. Credentials are used strictly per-request and never stored.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">SQL Server Host / FQDN</label>
              <input
                type="text"
                required
                value={sqlServer}
                onChange={(e) => setSqlServer(e.target.value)}
                placeholder="sql.company-domain.com"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Port</label>
              <input
                type="number"
                required
                value={sqlPort}
                onChange={(e) => setSqlPort(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Database Name</label>
              <input
                type="text"
                required
                value={sqlDb}
                onChange={(e) => setSqlDb(e.target.value)}
                placeholder="WorkforceDB"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">SQL Login User</label>
              <input
                type="text"
                required
                value={sqlUser}
                onChange={(e) => setSqlUser(e.target.value)}
                placeholder="readonly_bi"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Password</label>
              <input
                type="password"
                required
                value={sqlPassword}
                onChange={(e) => setSqlPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 text-sm border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Table Name or Read-Only SELECT Query
            </label>
            <textarea
              rows={3}
              required
              value={sqlQuery}
              onChange={(e) => setSqlQuery(e.target.value)}
              className="w-full p-3 font-mono text-xs border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-5 text-xs text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sqlEncrypt}
                  onChange={(e) => setSqlEncrypt(e.target.checked)}
                />
                Encrypt TLS
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sqlTrustCert}
                  onChange={(e) => setSqlTrustCert(e.target.checked)}
                />
                Trust Server Certificate
              </label>
            </div>
            <button
              type="submit"
              disabled={fetchingSql}
              className="px-4 py-2 text-sm font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {fetchingSql ? 'Querying SQL Server...' : 'Fetch Attendance Rows'}
            </button>
          </div>
        </form>
      )}

      {sourceTab === 'manual' && (
        <form onSubmit={handleManualSubmit} className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-5">
          <h3 className="font-display text-base font-semibold text-slate-100">
            Log Single Punch Record
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Employee ID</label>
              <input
                type="text"
                required
                value={mEmpId}
                onChange={(e) => setMEmpId(e.target.value)}
                placeholder="EMP-011"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Employee Name</label>
              <input
                type="text"
                value={mEmpName}
                onChange={(e) => setMEmpName(e.target.value)}
                placeholder="Jordan Blake"
                className="w-full px-3 py-2 text-sm border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Date</label>
              <input
                type="date"
                required
                value={mDate}
                onChange={(e) => setMDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">In Time</label>
              <input
                type="time"
                required
                value={mInTime}
                onChange={(e) => setMInTime(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Out Time</label>
              <input
                type="time"
                required
                value={mOutTime}
                onChange={(e) => setMOutTime(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Department</label>
              <input
                type="text"
                required
                value={mDept}
                onChange={(e) => setMDept(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Shift Name</label>
              <input
                type="text"
                required
                value={mShift}
                onChange={(e) => setMShift(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-700 rounded-lg bg-[#0B111E] text-slate-100"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={importing}
              className="px-4 py-2 text-sm font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {importing ? 'Saving...' : 'Save Punch Record'}
            </button>
          </div>
        </form>
      )}

      {/* Preview Table */}
      {(previewRows.length > 0 || parseErrors.length > 0) && (
        <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-100">
                Import Preview
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Detected: {detectedFormat} · {previewRows.length} valid rows · {parseErrors.length} skipped
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setPreviewRows([]);
                  setParseErrors([]);
                }}
                className="px-3 py-1.5 text-xs font-medium text-slate-300 border border-slate-700 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Discard
              </button>
              <button
                type="button"
                disabled={importing || previewRows.length === 0}
                onClick={() => void commitRows(previewRows, previewSource)}
                className="px-4 py-2 text-sm font-semibold text-slate-950 bg-teal-400 rounded-lg hover:bg-teal-300 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {importing ? 'Importing...' : `Commit ${previewRows.length} Rows to Dashboard`}
              </button>
            </div>
          </div>

          {parseErrors.length > 0 && (
            <div className="px-6 py-3 bg-amber-500/15 border-b border-amber-500/30 text-xs text-amber-200 space-y-1">
              <div className="font-semibold">Skipped Lines:</div>
              {parseErrors.slice(0, 5).map((err, i) => (
                <div key={i} className="font-mono">
                  Line {err.line}: {err.reason} ({err.raw})
                </div>
              ))}
            </div>
          )}

          {previewRows.length > 0 && (
            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0B111E] text-xs font-medium text-slate-400">
                    <th className="py-2.5 px-4">Employee ID</th>
                    <th className="py-2.5 px-4">Name</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">In Time</th>
                    <th className="py-2.5 px-4">Out Time</th>
                    <th className="py-2.5 px-4">Department</th>
                    <th className="py-2.5 px-4">Shift Name</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-xs">
                  {previewRows.slice(0, 100).map((row, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-4 font-mono font-medium text-sky-300">{row.employeeId}</td>
                      <td className="py-2 px-4 text-slate-200">{row.employeeName}</td>
                      <td className="py-2 px-4 font-mono tabular-nums text-slate-400">{row.date}</td>
                      <td className="py-2 px-4 font-mono tabular-nums text-slate-200">{row.inTime}</td>
                      <td className="py-2 px-4 font-mono tabular-nums text-slate-200">{row.outTime}</td>
                      <td className="py-2 px-4 text-slate-300">{row.department}</td>
                      <td className="py-2 px-4 text-slate-300">{row.shiftName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
