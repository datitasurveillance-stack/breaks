import express, { type NextFunction, type Request, type Response } from 'express';
import dotenv from 'dotenv';
import path from 'node:path';
import net from 'node:net';
import sql from 'mssql';
import { createServer as createViteServer } from 'vite';
import { adminAuth } from './src/lib/firebase-admin.ts';
import { normalizeDate, normalizeTime, parseAttendanceText, type ParsedAttendanceRow } from './src/lib/parser.ts';

dotenv.config();

interface AuthenticatedRequest extends Request {
  uid?: string;
  email?: string;
}

const requireVerifiedUser = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Verified email is required.' });
      return;
    }
    req.uid = decoded.uid;
    req.email = decoded.email;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
};

function isBlockedPrivateOrLoopbackHost(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }
  if (net.isIPv4(host)) {
    const parts = host.split('.').map(Number);
    const [a, b] = parts;
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  if (net.isIPv6(host)) {
    if (host === '::1' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
      return true;
    }
  }
  return false;
}

function validateSafeSelectQuery(queryText: string): { valid: boolean; reason?: string } {
  const q = queryText.trim();
  if (!q) return { valid: false, reason: 'Query or table name cannot be empty.' };
  if (q.length > 2000) return { valid: false, reason: 'Query exceeds maximum allowed length.' };
  if (q.includes(';') || q.includes('--') || q.includes('/*')) {
    return { valid: false, reason: 'Multi-statement queries and SQL comments are not permitted.' };
  }
  const upper = q.toUpperCase();
  const forbidden = ['INSERT ', 'UPDATE ', 'DELETE ', 'DROP ', 'ALTER ', 'TRUNCATE ', 'EXEC ', 'EXECUTE ', 'MERGE ', 'CREATE ', 'GRANT ', 'REVOKE ', 'XP_', 'SP_'];
  if (forbidden.some((kw) => upper.includes(kw))) {
    return { valid: false, reason: 'Only read-only SELECT queries or table names are permitted.' };
  }
  if (!upper.startsWith('SELECT ')) {
    // Allow plain table name like dbo.AttendanceLogs or [dbo].[AttendanceLogs]
    if (!/^[a-zA-Z0-9_.\[\]]+$/.test(q)) {
      return { valid: false, reason: 'Provide a valid SELECT statement or table name (e.g., dbo.AttendanceLogs).' };
    }
  }
  return { valid: true };
}

async function startServer() {
  const app = express();
  const port = 3000;

  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/parse-text', requireVerifiedUser, (req: AuthenticatedRequest, res: Response) => {
    try {
      const content = typeof req.body?.content === 'string' ? req.body.content : '';
      if (!content.trim()) {
        res.status(400).json({ error: 'Text content is required.' });
        return;
      }
      if (content.length > 2_000_000) {
        res.status(400).json({ error: 'Uploaded text exceeds 2MB limit.' });
        return;
      }
      const parsed = parseAttendanceText(content);
      res.json(parsed);
    } catch {
      res.status(500).json({ error: 'Unable to parse attendance text payload.' });
    }
  });

  app.post('/api/mssql/fetch', requireVerifiedUser, async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body ?? {};
    const server = String(body.server ?? '').trim();
    const portNum = Number(body.port ?? 1433);
    const database = String(body.database ?? '').trim();
    const user = String(body.user ?? '').trim();
    const password = String(body.password ?? '');
    const encrypt = body.encrypt !== false;
    const trustServerCertificate = Boolean(body.trustServerCertificate);
    const queryOrTable = String(body.queryOrTable ?? '').trim();

    if (!server || !database || !user || !password || !queryOrTable) {
      res.status(400).json({ error: 'Server, database, username, password, and table or SELECT query are required.' });
      return;
    }

    if (Number.isNaN(portNum) || portNum < 1 || portNum > 65535) {
      res.status(400).json({ error: 'Invalid SQL Server port.' });
      return;
    }

    const hostOnly = server.split('\\')[0].split(',')[0].trim();
    if (isBlockedPrivateOrLoopbackHost(hostOnly)) {
      res.status(400).json({
        error:
          'Localhost, loopback, and private internal IP addresses are blocked from cloud connector access. Use a public SQL Server host or import an SSMS/sqlcmd text export instead.',
      });
      return;
    }

    const queryCheck = validateSafeSelectQuery(queryOrTable);
    if (!queryCheck.valid) {
      res.status(400).json({ error: queryCheck.reason });
      return;
    }

    const finalQuery = queryOrTable.toUpperCase().startsWith('SELECT ')
      ? queryOrTable
      : `SELECT TOP (500) * FROM ${queryOrTable}`;

    let pool: sql.ConnectionPool | null = null;
    try {
      pool = await new sql.ConnectionPool({
        server: hostOnly,
        port: portNum,
        database,
        user,
        password,
        connectionTimeout: 8000,
        requestTimeout: 10000,
        options: {
          encrypt,
          trustServerCertificate,
        },
      }).connect();

      const result = await pool.request().query(finalQuery);
      const recordset = Array.isArray(result.recordset) ? result.recordset : [];
      const rows: ParsedAttendanceRow[] = [];
      const errors: { line: number; raw: string; reason: string }[] = [];

      recordset.forEach((rawRow: Record<string, unknown>, idx: number) => {
        const lowerMap: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(rawRow)) {
          lowerMap[k.toLowerCase().replace(/[^a-z0-9]/g, '')] = v;
        }
        const pick = (keys: string[]) => {
          for (const k of keys) {
            if (lowerMap[k] !== undefined && lowerMap[k] !== null) return String(lowerMap[k]).trim();
          }
          return '';
        };

        const employeeId = pick(['employeeid', 'empid', 'badgeid', 'staffid', 'id']);
        const employeeName = pick(['employeename', 'empname', 'fullname', 'name']) || employeeId;
        const date = normalizeDate(pick(['date', 'shiftdate', 'workdate', 'logdate', 'punchdate']));
        const inTime = normalizeTime(pick(['intime', 'timein', 'clockin', 'breakstart', 'start', 'in']));
        const outTime = normalizeTime(pick(['outtime', 'timeout', 'clockout', 'breakend', 'end', 'out']));
        const department = pick(['department', 'dept', 'division', 'team']);
        const shiftName = pick(['shiftname', 'shift', 'schedule']);

        if (!employeeId || !date || !inTime || !outTime || !department || !shiftName) {
          errors.push({
            line: idx + 1,
            raw: JSON.stringify(rawRow).slice(0, 120),
            reason: 'Row missing EmployeeID, Date, InTime, OutTime, Department, or ShiftName.',
          });
        } else {
          rows.push({
            employeeId: employeeId.slice(0, 64),
            employeeName: employeeName.slice(0, 120),
            date,
            inTime,
            outTime,
            department: department.slice(0, 80),
            shiftName: shiftName.slice(0, 80),
          });
        }
      });

      res.json({
        rows,
        errors,
        detectedFormat: `MS SQL Server (${database})`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to connect to MS SQL Server.';
      res.status(502).json({
        error: `MS SQL Server connection failed: ${msg.slice(0, 180)}`,
      });
    } finally {
      if (pool) {
        try {
          await pool.close();
        } catch {
          // ignore close errors
        }
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
