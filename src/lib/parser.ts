export interface ParsedAttendanceRow {
  employeeId: string;
  employeeName: string;
  date: string; // YYYY-MM-DD
  inTime: string; // HH:mm or HH:mm:ss
  outTime: string; // HH:mm or HH:mm:ss
  department: string;
  shiftName: string;
}

export interface ParseResult {
  rows: ParsedAttendanceRow[];
  errors: { line: number; raw: string; reason: string }[];
  detectedFormat: string;
}

export function normalizeDate(raw: string): string | null {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}\/\d{2}\/\d{2}$/.test(s)) return s.replace(/\//g, '-');

  // MM/DD/YYYY or DD/MM/YYYY (if first > 12, treat as DD/MM/YYYY)
  const slashMatch = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    const y = slashMatch[3];
    if (a > 12 && b <= 12) {
      return `${y}-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`;
    }
    return `${y}-${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`;
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getUTCFullYear();
    const m = String(parsed.getUTCMonth() + 1).padStart(2, '0');
    const d = String(parsed.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return null;
}

export function normalizeTime(raw: string): string | null {
  let s = raw.trim().toUpperCase();
  if (!s) return null;

  // Handle ISO timestamp like 2026-12-10T09:15:00
  const isoTime = s.match(/T(\d{2}:\d{2}(?::\d{2})?)/);
  if (isoTime) {
    s = isoTime[1];
  }

  // Handle 12-hour AM/PM
  const ampm = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/);
  if (ampm) {
    let h = Number(ampm[1]);
    const m = Number(ampm[2]);
    const sec = ampm[3] ? Number(ampm[3]) : null;
    const mer = ampm[4];
    if (h < 1 || h > 12 || m > 59 || (sec !== null && sec > 59)) return null;
    if (mer === 'PM' && h !== 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
    const hh = String(h).padStart(2, '0');
    const mm = String(m).padStart(2, '0');
    return sec !== null ? `${hh}:${mm}:${String(sec).padStart(2, '0')}` : `${hh}:${mm}`;
  }

  const t24 = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (t24) {
    const h = Number(t24[1]);
    const m = Number(t24[2]);
    const sec = t24[3] ? Number(t24[3]) : null;
    if (h > 23 || m > 59 || (sec !== null && sec > 59)) return null;
    const hh = String(h).padStart(2, '0');
    const mm = String(m).padStart(2, '0');
    return sec !== null ? `${hh}:${mm}:${String(sec).padStart(2, '0')}` : `${hh}:${mm}`;
  }
  return null;
}

function splitLine(line: string, delimiter: 'tab' | 'pipe' | 'comma' | 'semicolon' | 'spaces'): string[] {
  if (delimiter === 'tab') return line.split('\t').map((c) => c.trim().replace(/^"|"$/g, ''));
  if (delimiter === 'pipe') return line.split('|').map((c) => c.trim().replace(/^"|"$/g, ''));
  if (delimiter === 'semicolon') return line.split(';').map((c) => c.trim().replace(/^"|"$/g, ''));
  if (delimiter === 'spaces') return line.trim().split(/\s{2,}/).map((c) => c.trim());

  // CSV quote-aware split
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function detectDelimiter(lines: string[]): 'tab' | 'pipe' | 'comma' | 'semicolon' | 'spaces' {
  const sample = lines.slice(0, 5).join('\n');
  if (sample.includes('\t')) return 'tab';
  if (sample.includes('|')) return 'pipe';
  if (sample.includes(';')) return 'semicolon';
  if (sample.includes(',')) return 'comma';
  return 'spaces';
}

function mapHeaderIndex(headers: string[]) {
  const norm = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const findCol = (candidates: string[]) => norm.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));
  return {
    employeeId: findCol(['employeeid', 'empid', 'badgeid', 'staffid', 'id']),
    employeeName: findCol(['employeename', 'empname', 'fullname', 'name']),
    date: findCol(['date', 'shiftdate', 'workdate', 'logdate', 'punchdate']),
    inTime: findCol(['intime', 'timein', 'clockin', 'breakstart', 'start', 'in']),
    outTime: findCol(['outtime', 'timeout', 'clockout', 'breakend', 'end', 'out']),
    department: findCol(['department', 'dept', 'division', 'team']),
    shiftName: findCol(['shiftname', 'shift', 'schedule']),
  };
}

export function parseAttendanceText(rawText: string): ParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { rows: [], errors: [], detectedFormat: 'Empty' };
  }

  // Support JSON array exported from SQL Server FOR JSON PATH
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const rows: ParsedAttendanceRow[] = [];
      const errors: { line: number; raw: string; reason: string }[] = [];
      arr.forEach((item: Record<string, unknown>, idx: number) => {
        const empId = String(item.employeeId ?? item.EmployeeID ?? item.emp_id ?? item.id ?? '').trim();
        const empName = String(item.employeeName ?? item.EmployeeName ?? item.name ?? empId).trim();
        const dateVal = normalizeDate(String(item.date ?? item.Date ?? item.ShiftDate ?? ''));
        const inVal = normalizeTime(String(item.inTime ?? item.InTime ?? item.in_time ?? ''));
        const outVal = normalizeTime(String(item.outTime ?? item.OutTime ?? item.out_time ?? ''));
        const dept = String(item.department ?? item.Department ?? '').trim();
        const shift = String(item.shiftName ?? item.ShiftName ?? item.shift ?? '').trim();
        if (!empId || !dateVal || !inVal || !outVal || !dept || !shift) {
          errors.push({
            line: idx + 1,
            raw: JSON.stringify(item).slice(0, 120),
            reason: 'Missing or invalid Employee ID, Date, In/Out Time, Department, or Shift Name.',
          });
        } else {
          rows.push({
            employeeId: empId.slice(0, 64),
            employeeName: (empName || empId).slice(0, 120),
            date: dateVal,
            inTime: inVal,
            outTime: outVal,
            department: dept.slice(0, 80),
            shiftName: shift.slice(0, 80),
          });
        }
      });
      return { rows, errors, detectedFormat: 'JSON (SQL Server FOR JSON)' };
    } catch {
      // Fall through to text parser
    }
  }

  const rawLines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith('--') && !/^[-=+\s]+$/.test(l));

  if (rawLines.length === 0) {
    return { rows: [], errors: [], detectedFormat: 'Empty' };
  }

  // Filter out SSMS "(X rows affected)" footer
  const lines = rawLines.filter((l) => !/^\(\d+\s+rows?\s+affected\)$/i.test(l));
  const delimiter = detectDelimiter(lines);
  const firstCols = splitLine(lines[0], delimiter);

  // Check if first row is a header
  const headerLook = firstCols.join(' ').toLowerCase();
  const hasHeader =
    headerLook.includes('employee') ||
    headerLook.includes('empid') ||
    headerLook.includes('department') ||
    headerLook.includes('shift') ||
    headerLook.includes('intime') ||
    headerLook.includes('in_time') ||
    headerLook.includes('in time');

  const mapping = hasHeader
    ? mapHeaderIndex(firstCols)
    : {
        // Default positional order: EmployeeID, Date, InTime, OutTime, Department, ShiftName [, EmployeeName]
        employeeId: 0,
        date: 1,
        inTime: 2,
        outTime: 3,
        department: 4,
        shiftName: 5,
        employeeName: 6,
      };

  const startIndex = hasHeader ? 1 : 0;
  const rows: ParsedAttendanceRow[] = [];
  const errors: { line: number; raw: string; reason: string }[] = [];

  for (let i = startIndex; i < lines.length; i++) {
    const rawLine = lines[i];
    const cols = splitLine(rawLine, delimiter);
    if (cols.length < 6) {
      errors.push({
        line: i + 1,
        raw: rawLine.slice(0, 120),
        reason: `Expected at least 6 columns (EmployeeID, Date, InTime, OutTime, Department, ShiftName), found ${cols.length}.`,
      });
      continue;
    }

    const empId = (cols[mapping.employeeId >= 0 ? mapping.employeeId : 0] ?? '').trim();
    const rawDate = (cols[mapping.date >= 0 ? mapping.date : 1] ?? '').trim();
    const rawIn = (cols[mapping.inTime >= 0 ? mapping.inTime : 2] ?? '').trim();
    const rawOut = (cols[mapping.outTime >= 0 ? mapping.outTime : 3] ?? '').trim();
    const dept = (cols[mapping.department >= 0 ? mapping.department : 4] ?? '').trim();
    const shift = (cols[mapping.shiftName >= 0 ? mapping.shiftName : 5] ?? '').trim();
    const empName =
      mapping.employeeName >= 0 && cols[mapping.employeeName]
        ? cols[mapping.employeeName].trim()
        : empId;

    const date = normalizeDate(rawDate);
    const inTime = normalizeTime(rawIn);
    const outTime = normalizeTime(rawOut);

    if (!empId || !dept || !shift || !date || !inTime || !outTime) {
      errors.push({
        line: i + 1,
        raw: rawLine.slice(0, 120),
        reason: `Invalid field(s): ${!empId ? 'Employee ID ' : ''}${!date ? 'Date ' : ''}${!inTime ? 'In Time ' : ''}${!outTime ? 'Out Time ' : ''}${!dept ? 'Department ' : ''}${!shift ? 'Shift Name' : ''}`.trim(),
      });
      continue;
    }

    rows.push({
      employeeId: empId.slice(0, 64),
      employeeName: (empName || empId).slice(0, 120),
      date,
      inTime,
      outTime,
      department: dept.slice(0, 80),
      shiftName: shift.slice(0, 80),
    });
  }

  const formatNames: Record<typeof delimiter, string> = {
    comma: 'CSV (Comma-Delimited)',
    tab: 'TSV / SSMS Tab-Delimited',
    pipe: 'Pipe-Delimited (.txt)',
    semicolon: 'Semicolon-Delimited',
    spaces: 'Fixed-Width / Space-Separated (.rpt/.txt)',
  };

  return {
    rows,
    errors,
    detectedFormat: formatNames[delimiter],
  };
}
