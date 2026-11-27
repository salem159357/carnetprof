import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type {
  AcademicYear,
  AdminDocCategory,
  AdminDocument,
  AttendanceRecord,
  AttendanceStatus,
  DatabaseSnapshot,
  EvalConfig,
  GradeRecord,
  Period,
  SchoolClass,
  SchoolHistoryEntry,
  ScheduleSlot,
  Student,
  TeacherAbsence,
  TeacherAccount,
} from '../types';

const IDB_NAME = 'carnetpro_sqlite_store';
const IDB_STORE = 'databases';
const IDB_KEY = 'primary_sqlite_bytes';

let sqlPromise: Promise<SqlJsStatic> | null = null;
let dbInstance: Database | null = null;

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const time = Date.now().toString(36);
  return `${prefix}_${time}_${rand}`;
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadBytesFromIdb(): Promise<Uint8Array | null> {
  try {
    const idb = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        const res = req.result;
        resolve(res instanceof Uint8Array ? res : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function saveBytesToIdb(bytes: Uint8Array): Promise<void> {
  try {
    const idb = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.put(bytes, IDB_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('Failed to persist SQLite bytes to IndexedDB', err);
  }
}

async function getSql(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: () => '/sql-wasm.wasm',
    });
  }
  return sqlPromise;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS academic_years (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  year_id TEXT NOT NULL,
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  room TEXT DEFAULT '',
  color TEXT DEFAULT '#2563EB',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS periods (
  id TEXT PRIMARY KEY,
  year_id TEXT NOT NULL,
  name TEXT NOT NULL,
  order_index INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS eval_configs (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL,
  period_id TEXT NOT NULL,
  include_eval1 INTEGER NOT NULL DEFAULT 1,
  include_eval2 INTEGER NOT NULL DEFAULT 1,
  include_eval3 INTEGER NOT NULL DEFAULT 1,
  eval1_label TEXT NOT NULL DEFAULT 'Éval 1',
  eval2_label TEXT NOT NULL DEFAULT 'Éval 2',
  eval3_label TEXT NOT NULL DEFAULT 'Éval 3',
  eval4_label TEXT NOT NULL DEFAULT 'Éval 4 (×2)'
);

CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL,
  matricule TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  parent_contact TEXT DEFAULT '',
  birth_date TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  is_repeater INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS grades (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  class_id TEXT NOT NULL,
  period_id TEXT NOT NULL,
  eval1 REAL,
  eval2 REAL,
  eval3 REAL,
  eval4 REAL,
  bonus_points REAL NOT NULL DEFAULT 0,
  appreciation TEXT DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attendance (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  class_id TEXT NOT NULL,
  period_id TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL,
  justified INTEGER NOT NULL DEFAULT 0,
  reason TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  year_id TEXT NOT NULL,
  class_id TEXT NOT NULL,
  day_of_week INTEGER NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  room TEXT DEFAULT '',
  reminder_minutes INTEGER NOT NULL DEFAULT 15,
  reminder_enabled INTEGER NOT NULL DEFAULT 1,
  notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teachers (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS school_history (
  id TEXT PRIMARY KEY,
  school_name TEXT NOT NULL,
  period_label TEXT NOT NULL,
  academic_year TEXT DEFAULT '',
  start_date TEXT DEFAULT '',
  end_date TEXT DEFAULT '',
  is_current INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teacher_absences (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL,
  year_id TEXT NOT NULL,
  date TEXT NOT NULL,
  end_date TEXT DEFAULT '',
  hours_missed REAL NOT NULL DEFAULT 2,
  class_id TEXT DEFAULT '',
  reason TEXT DEFAULT '',
  justified INTEGER NOT NULL DEFAULT 0,
  replacement_note TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_documents (
  id TEXT PRIMARY KEY,
  year_id TEXT NOT NULL,
  school_name TEXT DEFAULT '',
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'circular',
  doc_date TEXT NOT NULL,
  reference_code TEXT DEFAULT '',
  description TEXT DEFAULT '',
  file_name TEXT DEFAULT '',
  mime_type TEXT DEFAULT '',
  file_data_base64 TEXT DEFAULT '',
  created_at TEXT NOT NULL
);
`;

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback if SubtleCrypto is unavailable in non-HTTPS contexts
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

async function hashPassword(password: string, existingSalt?: string): Promise<string> {
  const salt = existingSalt || Math.random().toString(36).slice(2, 12);
  const digest = await sha256Hex(`${salt}:${password}`);
  return `${salt}:${digest}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash.includes(':')) return false;
  const [salt] = storedHash.split(':');
  const candidate = await hashPassword(password, salt);
  return candidate === storedHash;
}

async function ensureAuthAndSchoolMigrations(db: Database): Promise<void> {
  const tCountRes = db.exec('SELECT COUNT(*) FROM teachers');
  const tCount = Number(tCountRes[0]?.values[0]?.[0] || 0);
  const now = new Date().toISOString();
  if (tCount === 0) {
    const settingsRes = db.exec("SELECT value FROM app_settings WHERE key = 'teacher_name'");
    const tName = String(settingsRes[0]?.values[0]?.[0] || 'Prof. Karim Mansour');
    const demoHash = await hashPassword('123456', 'carnetpro26');
    db.run('INSERT INTO teachers (id, email, full_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)', [
      'tch_demo_1',
      'prof@carnetpro.local',
      tName,
      demoHash,
      now,
    ]);
  }

  const sCountRes = db.exec('SELECT COUNT(*) FROM school_history');
  const sCount = Number(sCountRes[0]?.values[0]?.[0] || 0);
  if (sCount === 0) {
    const schRes = db.exec("SELECT value FROM app_settings WHERE key = 'school_name'");
    const sName = String(schRes[0]?.values[0]?.[0] || 'Lycée Jean Moulin');
    const yrRes = db.exec('SELECT label FROM academic_years WHERE is_active = 1 LIMIT 1');
    const yrLabel = String(yrRes[0]?.values[0]?.[0] || '2026-2027');
    db.run(
      'INSERT INTO school_history (id, school_name, period_label, academic_year, start_date, end_date, is_current, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
      ['sch_hist_1', sName, 'Année complète', yrLabel, '2026-09-01', '2027-06-30', now]
    );
  }

  // Ensure students.is_repeater column exists on older SQLite files
  const colRes = db.exec('PRAGMA table_info(students)');
  const cols = new Set((colRes[0]?.values || []).map((r) => String(r[1])));
  if (!cols.has('is_repeater')) {
    db.run('ALTER TABLE students ADD COLUMN is_repeater INTEGER NOT NULL DEFAULT 0');
  }
}

export async function initDatabase(): Promise<Database> {
  if (dbInstance) return dbInstance;
  const SQL = await getSql();
  const savedBytes = await loadBytesFromIdb();
  if (savedBytes && savedBytes.length > 0) {
    try {
      dbInstance = new SQL.Database(savedBytes);
      dbInstance.run(SCHEMA_SQL);
      const countRes = dbInstance.exec('SELECT COUNT(*) FROM academic_years');
      const count = Number(countRes[0]?.values[0]?.[0] || 0);
      if (count === 0) {
        seedDemoData(dbInstance);
      }
      await ensureAuthAndSchoolMigrations(dbInstance);
      await persistDatabase();
      return dbInstance;
    } catch {
      dbInstance = new SQL.Database();
    }
  } else {
    dbInstance = new SQL.Database();
  }

  dbInstance.run(SCHEMA_SQL);
  seedDemoData(dbInstance);
  await ensureAuthAndSchoolMigrations(dbInstance);
  await persistDatabase();
  return dbInstance;
}

export async function persistDatabase(): Promise<void> {
  if (!dbInstance) return;
  const bytes = dbInstance.export();
  await saveBytesToIdb(bytes);
}

export function getDatabaseBytes(): Uint8Array {
  if (!dbInstance) throw new Error('Base de données non initialisée');
  return dbInstance.export();
}

export function getDatabaseSizeKb(): number {
  if (!dbInstance) return 0;
  return Math.round((dbInstance.export().byteLength / 1024) * 10) / 10;
}

export async function replaceDatabaseFromBytes(bytes: Uint8Array): Promise<void> {
  const SQL = await getSql();
  const candidate = new SQL.Database(bytes);
  // Verify SQLite integrity and required tables
  const check = candidate.exec("SELECT name FROM sqlite_master WHERE type='table'");
  const tableNames = new Set((check[0]?.values || []).map((r) => String(r[0])));
  const required = ['academic_years', 'classes', 'periods', 'students', 'grades'];
  for (const req of required) {
    if (!tableNames.has(req)) {
      candidate.close();
      throw new Error(`Fichier SQLite invalide : table "${req}" manquante.`);
    }
  }
  candidate.run(SCHEMA_SQL);
  if (dbInstance) {
    dbInstance.close();
  }
  dbInstance = candidate;
  await ensureAuthAndSchoolMigrations(dbInstance);
  await persistDatabase();
}

export async function resetToDemoData(): Promise<void> {
  const SQL = await getSql();
  if (dbInstance) dbInstance.close();
  dbInstance = new SQL.Database();
  dbInstance.run(SCHEMA_SQL);
  seedDemoData(dbInstance);
  await ensureAuthAndSchoolMigrations(dbInstance);
  await persistDatabase();
}

export async function clearAllData(): Promise<void> {
  const SQL = await getSql();
  if (dbInstance) dbInstance.close();
  dbInstance = new SQL.Database();
  dbInstance.run(SCHEMA_SQL);
  const now = new Date().toISOString();
  const yId = generateId('yr');
  dbInstance.run('INSERT INTO academic_years (id, label, is_active, created_at) VALUES (?, ?, 1, ?)', [
    yId,
    '2026-2027',
    now,
  ]);
  dbInstance.run('INSERT INTO periods (id, year_id, name, order_index) VALUES (?, ?, ?, ?)', [
    generateId('per'),
    yId,
    'Trimestre 1',
    1,
  ]);
  dbInstance.run('INSERT INTO periods (id, year_id, name, order_index) VALUES (?, ?, ?, ?)', [
    generateId('per'),
    yId,
    'Trimestre 2',
    2,
  ]);
  dbInstance.run('INSERT INTO periods (id, year_id, name, order_index) VALUES (?, ?, ?, ?)', [
    generateId('per'),
    yId,
    'Trimestre 3',
    3,
  ]);
  await ensureAuthAndSchoolMigrations(dbInstance);
  await persistDatabase();
}

function queryRows<T>(sql: string, params: (string | number | null)[] = [], mapper?: (row: Record<string, unknown>) => T): T[] {
  if (!dbInstance) return [];
  const stmt = dbInstance.prepare(sql);
  stmt.bind(params);
  const results: T[] = [];
  while (stmt.step()) {
    const obj = stmt.getAsObject() as Record<string, unknown>;
    results.push(mapper ? mapper(obj) : (obj as unknown as T));
  }
  stmt.free();
  return results;
}

function execSql(sql: string, params: (string | number | null)[] = []): void {
  if (!dbInstance) throw new Error('Base SQLite non initialisée');
  dbInstance.run(sql, params);
}

// ============================================================================
// READ SNAPSHOT
// ============================================================================
export function readSnapshot(): DatabaseSnapshot {
  const academicYears = queryRows<AcademicYear>(
    'SELECT * FROM academic_years ORDER BY label DESC',
    [],
    (r) => ({
      id: String(r.id),
      label: String(r.label),
      isActive: Number(r.is_active) === 1,
      createdAt: String(r.created_at),
    })
  );

  const classes = queryRows<SchoolClass>(
    'SELECT * FROM classes ORDER BY name ASC',
    [],
    (r) => ({
      id: String(r.id),
      yearId: String(r.year_id),
      name: String(r.name),
      subject: String(r.subject),
      room: String(r.room || ''),
      color: String(r.color || '#2563EB'),
      createdAt: String(r.created_at),
    })
  );

  const periods = queryRows<Period>(
    'SELECT * FROM periods ORDER BY order_index ASC',
    [],
    (r) => ({
      id: String(r.id),
      yearId: String(r.year_id),
      name: String(r.name),
      orderIndex: Number(r.order_index),
    })
  );

  const evalConfigs = queryRows<EvalConfig>(
    'SELECT * FROM eval_configs',
    [],
    (r) => ({
      id: String(r.id),
      classId: String(r.class_id),
      periodId: String(r.period_id),
      includeEval1: Number(r.include_eval1) === 1,
      includeEval2: Number(r.include_eval2) === 1,
      includeEval3: Number(r.include_eval3) === 1,
      eval1Label: String(r.eval1_label || 'Éval 1'),
      eval2Label: String(r.eval2_label || 'Éval 2'),
      eval3Label: String(r.eval3_label || 'Éval 3'),
      eval4Label: String(r.eval4_label || 'Éval 4 (×2)'),
    })
  );

  const students = queryRows<Student>(
    'SELECT * FROM students ORDER BY last_name ASC, first_name ASC',
    [],
    (r) => ({
      id: String(r.id),
      classId: String(r.class_id),
      matricule: String(r.matricule),
      firstName: String(r.first_name),
      lastName: String(r.last_name),
      parentContact: String(r.parent_contact || ''),
      birthDate: String(r.birth_date || ''),
      notes: String(r.notes || ''),
      isRepeater: Number(r.is_repeater || 0) === 1,
      createdAt: String(r.created_at),
    })
  );

  const grades = queryRows<GradeRecord>(
    'SELECT * FROM grades',
    [],
    (r) => ({
      id: String(r.id),
      studentId: String(r.student_id),
      classId: String(r.class_id),
      periodId: String(r.period_id),
      eval1: r.eval1 === null || r.eval1 === undefined ? null : Number(r.eval1),
      eval2: r.eval2 === null || r.eval2 === undefined ? null : Number(r.eval2),
      eval3: r.eval3 === null || r.eval3 === undefined ? null : Number(r.eval3),
      eval4: r.eval4 === null || r.eval4 === undefined ? null : Number(r.eval4),
      bonusPoints: Number(r.bonus_points || 0),
      appreciation: String(r.appreciation || ''),
      updatedAt: String(r.updated_at),
    })
  );

  const attendance = queryRows<AttendanceRecord>(
    'SELECT * FROM attendance ORDER BY date DESC',
    [],
    (r) => ({
      id: String(r.id),
      studentId: String(r.student_id),
      classId: String(r.class_id),
      periodId: String(r.period_id),
      date: String(r.date),
      status: String(r.status) as AttendanceStatus,
      justified: Number(r.justified) === 1,
      reason: String(r.reason || ''),
      createdAt: String(r.created_at),
    })
  );

  const schedules = queryRows<ScheduleSlot>(
    'SELECT * FROM schedules ORDER BY day_of_week ASC, start_time ASC',
    [],
    (r) => ({
      id: String(r.id),
      yearId: String(r.year_id),
      classId: String(r.class_id),
      dayOfWeek: Number(r.day_of_week),
      startTime: String(r.start_time),
      endTime: String(r.end_time),
      room: String(r.room || ''),
      reminderMinutes: Number(r.reminder_minutes ?? 15),
      reminderEnabled: Number(r.reminder_enabled) === 1,
      notes: String(r.notes || ''),
    })
  );

  const teachers = queryRows<TeacherAccount>(
    'SELECT * FROM teachers ORDER BY created_at ASC',
    [],
    (r) => ({
      id: String(r.id),
      email: String(r.email),
      fullName: String(r.full_name),
      passwordHash: String(r.password_hash),
      createdAt: String(r.created_at),
    })
  );

  const schoolHistory = queryRows<SchoolHistoryEntry>(
    'SELECT * FROM school_history ORDER BY is_current DESC, created_at DESC',
    [],
    (r) => ({
      id: String(r.id),
      schoolName: String(r.school_name),
      periodLabel: String(r.period_label),
      academicYear: String(r.academic_year || ''),
      startDate: String(r.start_date || ''),
      endDate: String(r.end_date || ''),
      isCurrent: Number(r.is_current) === 1,
      createdAt: String(r.created_at),
    })
  );

  const teacherAbsences = queryRows<TeacherAbsence>(
    'SELECT * FROM teacher_absences ORDER BY date DESC, created_at DESC',
    [],
    (r) => ({
      id: String(r.id),
      teacherId: String(r.teacher_id),
      yearId: String(r.year_id),
      date: String(r.date),
      endDate: String(r.end_date || ''),
      hoursMissed: Number(r.hours_missed || 0),
      classId: String(r.class_id || ''),
      reason: String(r.reason || ''),
      justified: Number(r.justified) === 1,
      replacementNote: String(r.replacement_note || ''),
      createdAt: String(r.created_at),
    })
  );

  const adminDocuments = queryRows<AdminDocument>(
    'SELECT * FROM admin_documents ORDER BY doc_date DESC, created_at DESC',
    [],
    (r) => ({
      id: String(r.id),
      yearId: String(r.year_id),
      schoolName: String(r.school_name || ''),
      title: String(r.title),
      category: String(r.category || 'other') as AdminDocCategory,
      docDate: String(r.doc_date),
      referenceCode: String(r.reference_code || ''),
      description: String(r.description || ''),
      fileName: String(r.file_name || ''),
      mimeType: String(r.mime_type || ''),
      fileDataBase64: String(r.file_data_base64 || ''),
      createdAt: String(r.created_at),
    })
  );

  const settingsRows = queryRows<{ key: string; value: string }>(
    'SELECT key, value FROM app_settings',
    [],
    (r) => ({ key: String(r.key), value: String(r.value) })
  );
  const settings: Record<string, string> = {};
  for (const row of settingsRows) settings[row.key] = row.value;

  return {
    version: 3,
    exportedAt: new Date().toISOString(),
    academicYears,
    classes,
    periods,
    evalConfigs,
    students,
    grades,
    attendance,
    teacherAbsences,
    adminDocuments,
    schedules,
    teachers,
    schoolHistory,
    settings,
  };
}

export async function restoreFromSnapshot(snapshot: DatabaseSnapshot): Promise<void> {
  if (!dbInstance) throw new Error('Base SQLite non initialisée');
  execSql('BEGIN TRANSACTION');
  try {
    execSql('DELETE FROM academic_years');
    execSql('DELETE FROM classes');
    execSql('DELETE FROM periods');
    execSql('DELETE FROM eval_configs');
    execSql('DELETE FROM students');
    execSql('DELETE FROM grades');
    execSql('DELETE FROM attendance');
    execSql('DELETE FROM schedules');
    execSql('DELETE FROM teachers');
    execSql('DELETE FROM school_history');
    execSql('DELETE FROM teacher_absences');
    execSql('DELETE FROM admin_documents');
    execSql('DELETE FROM app_settings');

    for (const y of snapshot.academicYears || []) {
      execSql('INSERT INTO academic_years (id, label, is_active, created_at) VALUES (?, ?, ?, ?)', [
        y.id,
        y.label,
        y.isActive ? 1 : 0,
        y.createdAt || new Date().toISOString(),
      ]);
    }
    for (const c of snapshot.classes || []) {
      execSql(
        'INSERT INTO classes (id, year_id, name, subject, room, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [c.id, c.yearId, c.name, c.subject, c.room || '', c.color || '#2563EB', c.createdAt || new Date().toISOString()]
      );
    }
    for (const p of snapshot.periods || []) {
      execSql('INSERT INTO periods (id, year_id, name, order_index) VALUES (?, ?, ?, ?)', [
        p.id,
        p.yearId,
        p.name,
        p.orderIndex,
      ]);
    }
    for (const ec of snapshot.evalConfigs || []) {
      execSql(
        'INSERT INTO eval_configs (id, class_id, period_id, include_eval1, include_eval2, include_eval3, eval1_label, eval2_label, eval3_label, eval4_label) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          ec.id,
          ec.classId,
          ec.periodId,
          ec.includeEval1 ? 1 : 0,
          ec.includeEval2 ? 1 : 0,
          ec.includeEval3 ? 1 : 0,
          ec.eval1Label || 'Éval 1',
          ec.eval2Label || 'Éval 2',
          ec.eval3Label || 'Éval 3',
          ec.eval4Label || 'Éval 4 (×2)',
        ]
      );
    }
    for (const s of snapshot.students || []) {
      execSql(
        'INSERT INTO students (id, class_id, matricule, first_name, last_name, parent_contact, birth_date, notes, is_repeater, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          s.id,
          s.classId,
          s.matricule,
          s.firstName,
          s.lastName,
          s.parentContact || '',
          s.birthDate || '',
          s.notes || '',
          s.isRepeater ? 1 : 0,
          s.createdAt || new Date().toISOString(),
        ]
      );
    }
    for (const g of snapshot.grades || []) {
      execSql(
        'INSERT INTO grades (id, student_id, class_id, period_id, eval1, eval2, eval3, eval4, bonus_points, appreciation, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          g.id,
          g.studentId,
          g.classId,
          g.periodId,
          g.eval1,
          g.eval2,
          g.eval3,
          g.eval4,
          g.bonusPoints ?? 0,
          g.appreciation || '',
          g.updatedAt || new Date().toISOString(),
        ]
      );
    }
    for (const a of snapshot.attendance || []) {
      execSql(
        'INSERT INTO attendance (id, student_id, class_id, period_id, date, status, justified, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          a.id,
          a.studentId,
          a.classId,
          a.periodId,
          a.date,
          a.status,
          a.justified ? 1 : 0,
          a.reason || '',
          a.createdAt || new Date().toISOString(),
        ]
      );
    }
    for (const sc of snapshot.schedules || []) {
      execSql(
        'INSERT INTO schedules (id, year_id, class_id, day_of_week, start_time, end_time, room, reminder_minutes, reminder_enabled, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          sc.id,
          sc.yearId,
          sc.classId,
          sc.dayOfWeek,
          sc.startTime,
          sc.endTime,
          sc.room || '',
          sc.reminderMinutes ?? 15,
          sc.reminderEnabled ? 1 : 0,
          sc.notes || '',
        ]
      );
    }
    for (const t of snapshot.teachers || []) {
      execSql(
        'INSERT INTO teachers (id, email, full_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)',
        [t.id, t.email, t.fullName, t.passwordHash, t.createdAt || new Date().toISOString()]
      );
    }
    for (const sh of snapshot.schoolHistory || []) {
      execSql(
        'INSERT INTO school_history (id, school_name, period_label, academic_year, start_date, end_date, is_current, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          sh.id,
          sh.schoolName,
          sh.periodLabel,
          sh.academicYear || '',
          sh.startDate || '',
          sh.endDate || '',
          sh.isCurrent ? 1 : 0,
          sh.createdAt || new Date().toISOString(),
        ]
      );
    }
    for (const ta of snapshot.teacherAbsences || []) {
      execSql(
        'INSERT INTO teacher_absences (id, teacher_id, year_id, date, end_date, hours_missed, class_id, reason, justified, replacement_note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          ta.id,
          ta.teacherId,
          ta.yearId,
          ta.date,
          ta.endDate || '',
          ta.hoursMissed ?? 2,
          ta.classId || '',
          ta.reason || '',
          ta.justified ? 1 : 0,
          ta.replacementNote || '',
          ta.createdAt || new Date().toISOString(),
        ]
      );
    }
    for (const doc of snapshot.adminDocuments || []) {
      execSql(
        'INSERT INTO admin_documents (id, year_id, school_name, title, category, doc_date, reference_code, description, file_name, mime_type, file_data_base64, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          doc.id,
          doc.yearId,
          doc.schoolName || '',
          doc.title,
          doc.category || 'other',
          doc.docDate,
          doc.referenceCode || '',
          doc.description || '',
          doc.fileName || '',
          doc.mimeType || '',
          doc.fileDataBase64 || '',
          doc.createdAt || new Date().toISOString(),
        ]
      );
    }
    for (const [k, v] of Object.entries(snapshot.settings || {})) {
      execSql('INSERT INTO app_settings (key, value) VALUES (?, ?)', [k, String(v)]);
    }

    execSql('COMMIT');
  } catch (err) {
    execSql('ROLLBACK');
    throw err;
  }
  await ensureAuthAndSchoolMigrations(dbInstance);
  await persistDatabase();
}

// ============================================================================
// MUTATIONS (SQLite + IndexedDB persist)
// ============================================================================
export async function createAcademicYear(
  label: string,
  setActive = true,
  periodCount = 3,
  customNames?: string[]
): Promise<string> {
  const id = generateId('yr');
  const now = new Date().toISOString();
  const safeCount = Math.max(1, Math.min(6, Math.round(periodCount || 3)));
  if (setActive) {
    execSql('UPDATE academic_years SET is_active = 0');
  }
  execSql('INSERT INTO academic_years (id, label, is_active, created_at) VALUES (?, ?, ?, ?)', [
    id,
    label.trim(),
    setActive ? 1 : 0,
    now,
  ]);
  for (let idx = 0; idx < safeCount; idx++) {
    const pName =
      customNames?.[idx]?.trim() ||
      (safeCount === 2 ? `Semestre ${idx + 1}` : `Trimestre ${idx + 1}`);
    execSql('INSERT INTO periods (id, year_id, name, order_index) VALUES (?, ?, ?, ?)', [
      generateId('per'),
      id,
      pName,
      idx + 1,
    ]);
  }
  await persistDatabase();
  return id;
}

export async function updateAcademicYear(
  yearId: string,
  label: string,
  periodCount: number,
  customNames?: string[]
): Promise<void> {
  const safeCount = Math.max(1, Math.min(6, Math.round(periodCount || 3)));
  execSql('BEGIN TRANSACTION');
  try {
    execSql('UPDATE academic_years SET label = ? WHERE id = ?', [label.trim(), yearId]);

    const existingPeriods = queryRows<{ id: string; name: string; order_index: number }>(
      'SELECT id, name, order_index FROM periods WHERE year_id = ? ORDER BY order_index ASC',
      [yearId]
    );

    // Rename or keep existing up to safeCount
    for (let idx = 0; idx < Math.min(existingPeriods.length, safeCount); idx++) {
      const target = existingPeriods[idx];
      const nextName = customNames?.[idx]?.trim();
      if (nextName && nextName !== target.name) {
        execSql('UPDATE periods SET name = ?, order_index = ? WHERE id = ?', [
          nextName,
          idx + 1,
          target.id,
        ]);
      } else if (target.order_index !== idx + 1) {
        execSql('UPDATE periods SET order_index = ? WHERE id = ?', [idx + 1, target.id]);
      }
    }

    // Add missing periods if count increased
    if (safeCount > existingPeriods.length) {
      const yearClasses = queryRows<{ id: string }>('SELECT id FROM classes WHERE year_id = ?', [
        yearId,
      ]);
      for (let idx = existingPeriods.length; idx < safeCount; idx++) {
        const pId = generateId('per');
        const pName =
          customNames?.[idx]?.trim() ||
          (safeCount === 2 ? `Semestre ${idx + 1}` : `Trimestre ${idx + 1}`);
        execSql('INSERT INTO periods (id, year_id, name, order_index) VALUES (?, ?, ?, ?)', [
          pId,
          yearId,
          pName,
          idx + 1,
        ]);
        for (const cls of yearClasses) {
          execSql(
            'INSERT OR IGNORE INTO eval_configs (id, class_id, period_id, include_eval1, include_eval2, include_eval3) VALUES (?, ?, ?, 1, 1, 1)',
            [`${cls.id}__${pId}`, cls.id, pId]
          );
        }
      }
    }

    // Delete extra periods if count decreased
    if (safeCount < existingPeriods.length) {
      const toRemove = existingPeriods.slice(safeCount);
      for (const p of toRemove) {
        execSql('DELETE FROM attendance WHERE period_id = ?', [p.id]);
        execSql('DELETE FROM grades WHERE period_id = ?', [p.id]);
        execSql('DELETE FROM eval_configs WHERE period_id = ?', [p.id]);
        execSql('DELETE FROM periods WHERE id = ?', [p.id]);
      }
    }

    execSql('COMMIT');
  } catch (err) {
    execSql('ROLLBACK');
    throw err;
  }
  await persistDatabase();
}

export async function deleteAcademicYear(yearId: string): Promise<void> {
  const allYears = queryRows<{ id: string; is_active: number }>(
    'SELECT id, is_active FROM academic_years ORDER BY label DESC'
  );
  if (allYears.length <= 1) {
    throw new Error('LAST_YEAR_CANNOT_DELETE');
  }
  const target = allYears.find((y) => y.id === yearId);
  if (!target) return;

  execSql('BEGIN TRANSACTION');
  try {
    const yearClasses = queryRows<{ id: string }>('SELECT id FROM classes WHERE year_id = ?', [
      yearId,
    ]);
    for (const cls of yearClasses) {
      execSql('DELETE FROM attendance WHERE class_id = ?', [cls.id]);
      execSql('DELETE FROM grades WHERE class_id = ?', [cls.id]);
      execSql('DELETE FROM eval_configs WHERE class_id = ?', [cls.id]);
      execSql('DELETE FROM students WHERE class_id = ?', [cls.id]);
    }
    execSql('DELETE FROM schedules WHERE year_id = ?', [yearId]);
    execSql('DELETE FROM teacher_absences WHERE year_id = ?', [yearId]);
    execSql('DELETE FROM admin_documents WHERE year_id = ?', [yearId]);
    execSql('DELETE FROM classes WHERE year_id = ?', [yearId]);
    execSql('DELETE FROM periods WHERE year_id = ?', [yearId]);
    execSql('DELETE FROM academic_years WHERE id = ?', [yearId]);

    if (target.is_active === 1) {
      const nextActive = allYears.find((y) => y.id !== yearId);
      if (nextActive) {
        execSql('UPDATE academic_years SET is_active = 1 WHERE id = ?', [nextActive.id]);
      }
    }
    execSql('COMMIT');
  } catch (err) {
    execSql('ROLLBACK');
    throw err;
  }
  await persistDatabase();
}

export async function setActiveAcademicYear(yearId: string): Promise<void> {
  execSql('UPDATE academic_years SET is_active = 0');
  execSql('UPDATE academic_years SET is_active = 1 WHERE id = ?', [yearId]);
  await persistDatabase();
}

export async function createSchoolClass(input: {
  yearId: string;
  name: string;
  subject: string;
  room: string;
  color: string;
}): Promise<string> {
  const id = generateId('cls');
  const now = new Date().toISOString();
  execSql(
    'INSERT INTO classes (id, year_id, name, subject, room, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, input.yearId, input.name.trim(), input.subject.trim(), input.room.trim(), input.color, now]
  );

  // Create default eval_configs for all periods of this year (4 evals, initially empty)
  const yearPeriods = queryRows<{ id: string }>('SELECT id FROM periods WHERE year_id = ?', [input.yearId]);
  for (const p of yearPeriods) {
    execSql(
      'INSERT OR IGNORE INTO eval_configs (id, class_id, period_id, include_eval1, include_eval2, include_eval3) VALUES (?, ?, ?, 1, 1, 1)',
      [`${id}__${p.id}`, id, p.id]
    );
  }
  await persistDatabase();
  return id;
}

export async function updateSchoolClass(
  classId: string,
  input: { name: string; subject: string; room: string; color: string }
): Promise<void> {
  execSql('UPDATE classes SET name = ?, subject = ?, room = ?, color = ? WHERE id = ?', [
    input.name.trim(),
    input.subject.trim(),
    input.room.trim(),
    input.color,
    classId,
  ]);
  await persistDatabase();
}

export async function deleteSchoolClass(classId: string): Promise<void> {
  execSql('DELETE FROM attendance WHERE class_id = ?', [classId]);
  execSql('DELETE FROM grades WHERE class_id = ?', [classId]);
  execSql('DELETE FROM students WHERE class_id = ?', [classId]);
  execSql('DELETE FROM eval_configs WHERE class_id = ?', [classId]);
  execSql('DELETE FROM schedules WHERE class_id = ?', [classId]);
  execSql('DELETE FROM classes WHERE id = ?', [classId]);
  await persistDatabase();
}

export async function upsertEvalConfig(config: EvalConfig): Promise<void> {
  const id = `${config.classId}__${config.periodId}`;
  execSql(
    `INSERT INTO eval_configs (id, class_id, period_id, include_eval1, include_eval2, include_eval3, eval1_label, eval2_label, eval3_label, eval4_label)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       include_eval1 = excluded.include_eval1,
       include_eval2 = excluded.include_eval2,
       include_eval3 = excluded.include_eval3,
       eval1_label = excluded.eval1_label,
       eval2_label = excluded.eval2_label,
       eval3_label = excluded.eval3_label,
       eval4_label = excluded.eval4_label`,
    [
      id,
      config.classId,
      config.periodId,
      config.includeEval1 ? 1 : 0,
      config.includeEval2 ? 1 : 0,
      config.includeEval3 ? 1 : 0,
      config.eval1Label,
      config.eval2Label,
      config.eval3Label,
      config.eval4Label,
    ]
  );
  await persistDatabase();
}

export async function addStudent(input: {
  classId: string;
  matricule: string;
  firstName: string;
  lastName: string;
  parentContact?: string;
  birthDate?: string;
  notes?: string;
  isRepeater?: boolean;
}): Promise<string> {
  const id = generateId('stu');
  const now = new Date().toISOString();
  execSql(
    'INSERT INTO students (id, class_id, matricule, first_name, last_name, parent_contact, birth_date, notes, is_repeater, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      id,
      input.classId,
      input.matricule.trim() || `EL-${Math.floor(1000 + Math.random() * 9000)}`,
      input.firstName.trim(),
      input.lastName.trim(),
      (input.parentContact || '').trim(),
      (input.birthDate || '').trim(),
      (input.notes || '').trim(),
      input.isRepeater ? 1 : 0,
      now,
    ]
  );
  await persistDatabase();
  return id;
}

export async function addStudentsBulk(
  classId: string,
  rows: Array<{
    matricule?: string;
    firstName: string;
    lastName: string;
    parentContact?: string;
    birthDate?: string;
    notes?: string;
    isRepeater?: boolean;
  }>
): Promise<number> {
  const now = new Date().toISOString();
  let inserted = 0;
  execSql('BEGIN TRANSACTION');
  try {
    for (const row of rows) {
      if (!row.firstName.trim() && !row.lastName.trim()) continue;
      const id = generateId('stu');
      const mat = row.matricule?.trim() || `EL-${Math.floor(1000 + Math.random() * 9000)}`;
      execSql(
        'INSERT INTO students (id, class_id, matricule, first_name, last_name, parent_contact, birth_date, notes, is_repeater, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          id,
          classId,
          mat,
          row.firstName.trim(),
          row.lastName.trim(),
          (row.parentContact || '').trim(),
          (row.birthDate || '').trim(),
          (row.notes || '').trim(),
          row.isRepeater ? 1 : 0,
          now,
        ]
      );
      inserted++;
    }
    execSql('COMMIT');
  } catch (err) {
    execSql('ROLLBACK');
    throw err;
  }
  await persistDatabase();
  return inserted;
}

export async function updateStudent(
  studentId: string,
  input: {
    matricule: string;
    firstName: string;
    lastName: string;
    parentContact: string;
    birthDate: string;
    notes: string;
    isRepeater?: boolean;
  }
): Promise<void> {
  execSql(
    'UPDATE students SET matricule = ?, first_name = ?, last_name = ?, parent_contact = ?, birth_date = ?, notes = ?, is_repeater = COALESCE(?, is_repeater) WHERE id = ?',
    [
      input.matricule.trim(),
      input.firstName.trim(),
      input.lastName.trim(),
      input.parentContact.trim(),
      input.birthDate.trim(),
      input.notes.trim(),
      input.isRepeater === undefined ? null : input.isRepeater ? 1 : 0,
      studentId,
    ]
  );
  await persistDatabase();
}

export async function toggleStudentRepeater(
  studentId: string,
  isRepeater: boolean
): Promise<void> {
  execSql('UPDATE students SET is_repeater = ? WHERE id = ?', [isRepeater ? 1 : 0, studentId]);
  await persistDatabase();
}

export async function moveStudentsToClass(
  studentIds: string[],
  targetClassId: string,
  preserveData = true
): Promise<void> {
  if (studentIds.length === 0) return;
  const targetCls = queryRows<{ year_id: string }>('SELECT year_id FROM classes WHERE id = ?', [targetClassId])[0];
  if (!targetCls) throw new Error('Classe de destination introuvable');
  const targetPeriods = queryRows<{ id: string; order_index: number }>(
    'SELECT id, order_index FROM periods WHERE year_id = ? ORDER BY order_index ASC',
    [targetCls.year_id]
  );

  execSql('BEGIN TRANSACTION');
  try {
    for (const sId of studentIds) {
      execSql('UPDATE students SET class_id = ? WHERE id = ?', [targetClassId, sId]);
      if (preserveData) {
        // Update class_id on grades & attendance; map period_id if moved across years
        const existingGrades = queryRows<{ id: string; period_id: string }>(
          'SELECT id, period_id FROM grades WHERE student_id = ?',
          [sId]
        );
        for (const g of existingGrades) {
          const oldPer = queryRows<{ order_index: number; year_id: string }>(
            'SELECT order_index, year_id FROM periods WHERE id = ?',
            [g.period_id]
          )[0];
          let newPeriodId = g.period_id;
          if (oldPer && oldPer.year_id !== targetCls.year_id && targetPeriods.length > 0) {
            const match = targetPeriods.find((tp) => tp.order_index === oldPer.order_index) || targetPeriods[0];
            newPeriodId = match.id;
          }
          if (newPeriodId !== g.period_id) {
            const newGradeId = `${sId}__${newPeriodId}`;
            execSql('UPDATE grades SET id = ?, class_id = ?, period_id = ? WHERE id = ?', [
              newGradeId,
              targetClassId,
              newPeriodId,
              g.id,
            ]);
          } else {
            execSql('UPDATE grades SET class_id = ? WHERE id = ?', [targetClassId, g.id]);
          }
        }
        execSql('UPDATE attendance SET class_id = ? WHERE student_id = ?', [targetClassId, sId]);
      } else {
        execSql('DELETE FROM grades WHERE student_id = ?', [sId]);
        execSql('DELETE FROM attendance WHERE student_id = ?', [sId]);
      }
    }
    execSql('COMMIT');
  } catch (err) {
    execSql('ROLLBACK');
    throw err;
  }
  await persistDatabase();
}

export async function deleteStudentsBulk(studentIds: string[]): Promise<void> {
  if (studentIds.length === 0) return;
  execSql('BEGIN TRANSACTION');
  try {
    for (const id of studentIds) {
      execSql('DELETE FROM attendance WHERE student_id = ?', [id]);
      execSql('DELETE FROM grades WHERE student_id = ?', [id]);
      execSql('DELETE FROM students WHERE id = ?', [id]);
    }
    execSql('COMMIT');
  } catch (err) {
    execSql('ROLLBACK');
    throw err;
  }
  await persistDatabase();
}

export async function upsertGrade(input: {
  studentId: string;
  classId: string;
  periodId: string;
  eval1?: number | null;
  eval2?: number | null;
  eval3?: number | null;
  eval4?: number | null;
  bonusPoints?: number;
  appreciation?: string;
}): Promise<void> {
  const id = `${input.studentId}__${input.periodId}`;
  const now = new Date().toISOString();
  const existing = queryRows<{
    eval1: number | null;
    eval2: number | null;
    eval3: number | null;
    eval4: number | null;
    bonus_points: number;
    appreciation: string;
  }>('SELECT eval1, eval2, eval3, eval4, bonus_points, appreciation FROM grades WHERE id = ?', [id])[0];

  const eval1 = input.eval1 !== undefined ? input.eval1 : existing ? existing.eval1 : null;
  const eval2 = input.eval2 !== undefined ? input.eval2 : existing ? existing.eval2 : null;
  const eval3 = input.eval3 !== undefined ? input.eval3 : existing ? existing.eval3 : null;
  const eval4 = input.eval4 !== undefined ? input.eval4 : existing ? existing.eval4 : null;
  const bonusPoints =
    input.bonusPoints !== undefined ? input.bonusPoints : existing ? Number(existing.bonus_points) : 0;
  const appreciation =
    input.appreciation !== undefined ? input.appreciation : existing ? existing.appreciation : '';

  execSql(
    `INSERT INTO grades (id, student_id, class_id, period_id, eval1, eval2, eval3, eval4, bonus_points, appreciation, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       class_id = excluded.class_id,
       eval1 = excluded.eval1,
       eval2 = excluded.eval2,
       eval3 = excluded.eval3,
       eval4 = excluded.eval4,
       bonus_points = excluded.bonus_points,
       appreciation = excluded.appreciation,
       updated_at = excluded.updated_at`,
    [id, input.studentId, input.classId, input.periodId, eval1, eval2, eval3, eval4, bonusPoints, appreciation, now]
  );
  await persistDatabase();
}

export async function bulkUpdateGrades(
  studentIds: string[],
  classId: string,
  periodId: string,
  action:
    | { type: 'set_eval'; field: 'eval1' | 'eval2' | 'eval3' | 'eval4'; value: number | null }
    | { type: 'add_bonus'; delta: number }
    | { type: 'set_bonus'; value: number }
): Promise<void> {
  if (studentIds.length === 0) return;
  const now = new Date().toISOString();
  execSql('BEGIN TRANSACTION');
  try {
    for (const studentId of studentIds) {
      const id = `${studentId}__${periodId}`;
      const existing = queryRows<{
        eval1: number | null;
        eval2: number | null;
        eval3: number | null;
        eval4: number | null;
        bonus_points: number;
        appreciation: string;
      }>('SELECT eval1, eval2, eval3, eval4, bonus_points, appreciation FROM grades WHERE id = ?', [id])[0];

      let e1 = existing ? existing.eval1 : null;
      let e2 = existing ? existing.eval2 : null;
      let e3 = existing ? existing.eval3 : null;
      let e4 = existing ? existing.eval4 : null;
      let bonus = existing ? Number(existing.bonus_points) : 0;
      const app = existing ? existing.appreciation : '';

      if (action.type === 'set_eval') {
        if (action.field === 'eval1') e1 = action.value;
        if (action.field === 'eval2') e2 = action.value;
        if (action.field === 'eval3') e3 = action.value;
        if (action.field === 'eval4') e4 = action.value;
      } else if (action.type === 'add_bonus') {
        bonus = Number((bonus + action.delta).toFixed(2));
      } else if (action.type === 'set_bonus') {
        bonus = action.value;
      }

      execSql(
        `INSERT INTO grades (id, student_id, class_id, period_id, eval1, eval2, eval3, eval4, bonus_points, appreciation, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           eval1 = excluded.eval1,
           eval2 = excluded.eval2,
           eval3 = excluded.eval3,
           eval4 = excluded.eval4,
           bonus_points = excluded.bonus_points,
           updated_at = excluded.updated_at`,
        [id, studentId, classId, periodId, e1, e2, e3, e4, bonus, app, now]
      );
    }
    execSql('COMMIT');
  } catch (err) {
    execSql('ROLLBACK');
    throw err;
  }
  await persistDatabase();
}

export async function upsertAttendance(input: {
  studentId: string;
  classId: string;
  periodId: string;
  date: string;
  status: AttendanceStatus;
  justified?: boolean;
  reason?: string;
}): Promise<void> {
  const id = `${input.studentId}__${input.date}`;
  const now = new Date().toISOString();
  execSql(
    `INSERT INTO attendance (id, student_id, class_id, period_id, date, status, justified, reason, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       class_id = excluded.class_id,
       period_id = excluded.period_id,
       status = excluded.status,
       justified = excluded.justified,
       reason = excluded.reason`,
    [
      id,
      input.studentId,
      input.classId,
      input.periodId,
      input.date,
      input.status,
      input.justified ? 1 : 0,
      input.reason || '',
      now,
    ]
  );
  await persistDatabase();
}

export async function bulkMarkAttendance(
  studentIds: string[],
  classId: string,
  periodId: string,
  date: string,
  status: AttendanceStatus,
  justified = false,
  reason = ''
): Promise<void> {
  if (studentIds.length === 0) return;
  const now = new Date().toISOString();
  execSql('BEGIN TRANSACTION');
  try {
    for (const studentId of studentIds) {
      const id = `${studentId}__${date}`;
      execSql(
        `INSERT INTO attendance (id, student_id, class_id, period_id, date, status, justified, reason, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           class_id = excluded.class_id,
           period_id = excluded.period_id,
           status = excluded.status,
           justified = excluded.justified,
           reason = excluded.reason`,
        [id, studentId, classId, periodId, date, status, justified ? 1 : 0, reason, now]
      );
    }
    execSql('COMMIT');
  } catch (err) {
    execSql('ROLLBACK');
    throw err;
  }
  await persistDatabase();
}

export async function deleteAttendanceRecord(id: string): Promise<void> {
  execSql('DELETE FROM attendance WHERE id = ?', [id]);
  await persistDatabase();
}

export async function deleteAttendanceBulk(studentIds: string[], periodId?: string): Promise<void> {
  if (studentIds.length === 0) return;
  execSql('BEGIN TRANSACTION');
  try {
    for (const id of studentIds) {
      if (periodId) {
        execSql('DELETE FROM attendance WHERE student_id = ? AND period_id = ?', [id, periodId]);
      } else {
        execSql('DELETE FROM attendance WHERE student_id = ?', [id]);
      }
    }
    execSql('COMMIT');
  } catch (err) {
    execSql('ROLLBACK');
    throw err;
  }
  await persistDatabase();
}

export async function upsertScheduleSlot(slot: Omit<ScheduleSlot, 'id'> & { id?: string }): Promise<string> {
  const id = slot.id || generateId('sch');
  execSql(
    `INSERT INTO schedules (id, year_id, class_id, day_of_week, start_time, end_time, room, reminder_minutes, reminder_enabled, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       class_id = excluded.class_id,
       day_of_week = excluded.day_of_week,
       start_time = excluded.start_time,
       end_time = excluded.end_time,
       room = excluded.room,
       reminder_minutes = excluded.reminder_minutes,
       reminder_enabled = excluded.reminder_enabled,
       notes = excluded.notes`,
    [
      id,
      slot.yearId,
      slot.classId,
      slot.dayOfWeek,
      slot.startTime,
      slot.endTime,
      slot.room.trim(),
      slot.reminderMinutes,
      slot.reminderEnabled ? 1 : 0,
      slot.notes.trim(),
    ]
  );
  await persistDatabase();
  return id;
}

export async function deleteScheduleSlot(id: string): Promise<void> {
  execSql('DELETE FROM schedules WHERE id = ?', [id]);
  await persistDatabase();
}

export async function setAppSetting(key: string, value: string): Promise<void> {
  execSql(
    'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value]
  );
  await persistDatabase();
}

// ============================================================================
// TEACHER ABSENCES & ADMINISTRATIVE DOCUMENTS ARCHIVE
// ============================================================================
export async function upsertTeacherAbsence(
  input: Omit<TeacherAbsence, 'id' | 'createdAt'> & { id?: string }
): Promise<string> {
  const id = input.id || generateId('tabs');
  const now = new Date().toISOString();
  execSql(
    `INSERT INTO teacher_absences (id, teacher_id, year_id, date, end_date, hours_missed, class_id, reason, justified, replacement_note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       year_id = excluded.year_id,
       date = excluded.date,
       end_date = excluded.end_date,
       hours_missed = excluded.hours_missed,
       class_id = excluded.class_id,
       reason = excluded.reason,
       justified = excluded.justified,
       replacement_note = excluded.replacement_note`,
    [
      id,
      input.teacherId,
      input.yearId,
      input.date,
      input.endDate || '',
      Number(input.hoursMissed || 0),
      input.classId || '',
      input.reason.trim(),
      input.justified ? 1 : 0,
      input.replacementNote.trim(),
      now,
    ]
  );
  await persistDatabase();
  return id;
}

export async function deleteTeacherAbsence(id: string): Promise<void> {
  execSql('DELETE FROM teacher_absences WHERE id = ?', [id]);
  await persistDatabase();
}

export async function upsertAdminDocument(
  input: Omit<AdminDocument, 'id' | 'createdAt'> & { id?: string }
): Promise<string> {
  const id = input.id || generateId('doc');
  const now = new Date().toISOString();
  execSql(
    `INSERT INTO admin_documents (id, year_id, school_name, title, category, doc_date, reference_code, description, file_name, mime_type, file_data_base64, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       year_id = excluded.year_id,
       school_name = excluded.school_name,
       title = excluded.title,
       category = excluded.category,
       doc_date = excluded.doc_date,
       reference_code = excluded.reference_code,
       description = excluded.description,
       file_name = excluded.file_name,
       mime_type = excluded.mime_type,
       file_data_base64 = excluded.file_data_base64`,
    [
      id,
      input.yearId,
      input.schoolName.trim(),
      input.title.trim(),
      input.category,
      input.docDate,
      input.referenceCode.trim(),
      input.description.trim(),
      input.fileName,
      input.mimeType,
      input.fileDataBase64,
      now,
    ]
  );
  await persistDatabase();
  return id;
}

export async function deleteAdminDocument(id: string): Promise<void> {
  execSql('DELETE FROM admin_documents WHERE id = ?', [id]);
  await persistDatabase();
}

// ============================================================================
// TEACHER AUTHENTICATION & SCHOOL HISTORY
// ============================================================================
export async function registerTeacher(input: {
  email: string;
  fullName: string;
  password: string;
  schoolName?: string;
}): Promise<TeacherAccount> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = queryRows<{ id: string }>(
    'SELECT id FROM teachers WHERE lower(email) = ?',
    [normalizedEmail]
  );
  if (existing.length > 0) {
    throw new Error('EMAIL_EXISTS');
  }
  const id = generateId('tch');
  const now = new Date().toISOString();
  const passwordHash = await hashPassword(input.password);
  const fullName = input.fullName.trim();

  execSql(
    'INSERT INTO teachers (id, email, full_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)',
    [id, normalizedEmail, fullName, passwordHash, now]
  );
  await setAppSetting('teacher_name', fullName);
  if (input.schoolName && input.schoolName.trim()) {
    await changeSchoolWithHistory({
      schoolName: input.schoolName.trim(),
      periodLabel: 'Année en cours',
      academicYear: '2026-2027',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '',
    });
  } else {
    await persistDatabase();
  }
  return { id, email: normalizedEmail, fullName, passwordHash, createdAt: now };
}

export async function authenticateTeacher(
  email: string,
  password: string
): Promise<TeacherAccount | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const rows = queryRows<TeacherAccount>(
    'SELECT * FROM teachers WHERE lower(email) = ? LIMIT 1',
    [normalizedEmail],
    (r) => ({
      id: String(r.id),
      email: String(r.email),
      fullName: String(r.full_name),
      passwordHash: String(r.password_hash),
      createdAt: String(r.created_at),
    })
  );
  const found = rows[0];
  if (!found) return null;
  const ok = await verifyPassword(password, found.passwordHash);
  if (!ok) return null;
  await setAppSetting('teacher_name', found.fullName);
  return found;
}

export function getTeacherById(id: string): TeacherAccount | null {
  const rows = queryRows<TeacherAccount>(
    'SELECT * FROM teachers WHERE id = ? LIMIT 1',
    [id],
    (r) => ({
      id: String(r.id),
      email: String(r.email),
      fullName: String(r.full_name),
      passwordHash: String(r.password_hash),
      createdAt: String(r.created_at),
    })
  );
  return rows[0] || null;
}

export async function changeSchoolWithHistory(input: {
  schoolName: string;
  periodLabel: string;
  academicYear: string;
  startDate: string;
  endDate: string;
}): Promise<string> {
  const name = input.schoolName.trim();
  if (!name) throw new Error('Nom établissement requis');
  const now = new Date().toISOString();
  const id = generateId('sch_h');
  const today = now.slice(0, 10);

  // Close end_date on previous current school if empty
  execSql(
    "UPDATE school_history SET is_current = 0, end_date = CASE WHEN end_date = '' THEN ? ELSE end_date END WHERE is_current = 1",
    [input.startDate || today]
  );

  execSql(
    'INSERT INTO school_history (id, school_name, period_label, academic_year, start_date, end_date, is_current, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
    [
      id,
      name,
      input.periodLabel.trim() || 'Période',
      input.academicYear.trim(),
      input.startDate || today,
      input.endDate || '',
      now,
    ]
  );
  execSql(
    "INSERT INTO app_settings (key, value) VALUES ('school_name', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [name]
  );
  await persistDatabase();
  return id;
}

export async function activateSchoolHistoryEntry(id: string): Promise<void> {
  const rows = queryRows<{ school_name: string }>(
    'SELECT school_name FROM school_history WHERE id = ? LIMIT 1',
    [id]
  );
  if (!rows[0]) return;
  execSql('UPDATE school_history SET is_current = 0');
  execSql('UPDATE school_history SET is_current = 1 WHERE id = ?', [id]);
  execSql(
    "INSERT INTO app_settings (key, value) VALUES ('school_name', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [String(rows[0].school_name)]
  );
  await persistDatabase();
}

export async function deleteSchoolHistoryEntry(id: string): Promise<void> {
  execSql('DELETE FROM school_history WHERE id = ?', [id]);
  await persistDatabase();
}

// ============================================================================
// REALISTIC INITIAL SEED DATA
// ============================================================================
function seedDemoData(db: Database): void {
  const now = new Date().toISOString();
  const yCurrent = 'yr_2026_2027';
  const yPrev = 'yr_2025_2026';

  db.run('INSERT INTO academic_years (id, label, is_active, created_at) VALUES (?, ?, 1, ?)', [
    yCurrent,
    '2026-2027',
    now,
  ]);
  db.run('INSERT INTO academic_years (id, label, is_active, created_at) VALUES (?, ?, 0, ?)', [
    yPrev,
    '2025-2026',
    now,
  ]);

  const p1 = 'per_26_t1';
  const p2 = 'per_26_t2';
  const p3 = 'per_26_t3';
  const pPrev1 = 'per_25_t1';
  const pPrev2 = 'per_25_t2';
  const pPrev3 = 'per_25_t3';

  db.run('INSERT INTO periods VALUES (?, ?, ?, ?)', [p1, yCurrent, 'Trimestre 1', 1]);
  db.run('INSERT INTO periods VALUES (?, ?, ?, ?)', [p2, yCurrent, 'Trimestre 2', 2]);
  db.run('INSERT INTO periods VALUES (?, ?, ?, ?)', [p3, yCurrent, 'Trimestre 3', 3]);
  db.run('INSERT INTO periods VALUES (?, ?, ?, ?)', [pPrev1, yPrev, 'Trimestre 1', 1]);
  db.run('INSERT INTO periods VALUES (?, ?, ?, ?)', [pPrev2, yPrev, 'Trimestre 2', 2]);
  db.run('INSERT INTO periods VALUES (?, ?, ?, ?)', [pPrev3, yPrev, 'Trimestre 3', 3]);

  const cls1 = 'cls_ts1';
  const cls2 = 'cls_1l2';
  const cls3 = 'cls_3a';
  const clsPrev = 'cls_25_ts2';

  db.run('INSERT INTO classes VALUES (?, ?, ?, ?, ?, ?, ?)', [
    cls1,
    yCurrent,
    'Terminale S1',
    'Mathématiques',
    'Salle B204',
    '#2563EB',
    now,
  ]);
  db.run('INSERT INTO classes VALUES (?, ?, ?, ?, ?, ?, ?)', [
    cls2,
    yCurrent,
    '1ère L2',
    'Mathématiques',
    'Salle A102',
    '#0D9488',
    now,
  ]);
  db.run('INSERT INTO classes VALUES (?, ?, ?, ?, ?, ?, ?)', [
    cls3,
    yCurrent,
    '3ème A',
    'Mathématiques',
    'Salle C05',
    '#D97706',
    now,
  ]);
  db.run('INSERT INTO classes VALUES (?, ?, ?, ?, ?, ?, ?)', [
    clsPrev,
    yPrev,
    'Terminale S2 (Archive)',
    'Mathématiques',
    'Salle B201',
    '#64748B',
    now,
  ]);

  for (const clsId of [cls1, cls2, cls3]) {
    for (const perId of [p1, p2, p3]) {
      db.run(
        'INSERT INTO eval_configs (id, class_id, period_id, include_eval1, include_eval2, include_eval3) VALUES (?, ?, ?, 1, 1, 1)',
        [`${clsId}__${perId}`, clsId, perId]
      );
    }
  }
  db.run(
    'INSERT INTO eval_configs (id, class_id, period_id, include_eval1, include_eval2, include_eval3) VALUES (?, ?, ?, 1, 1, 1)',
    [`${clsPrev}__${pPrev1}`, clsPrev, pPrev1]
  );

  const ts1Students: Array<[string, string, string, string, string, number | null, number | null, number | null, number | null, number, string]> = [
    ['stu_01', '26-TS1-001', 'Amina', 'Benali', '06 12 34 56 78', 15.5, 16, 14, 16.5, 1.5, 'Excellente implication en cours'],
    ['stu_02', '26-TS1-002', 'Lucas', 'Martin', '06 24 89 10 22', 12, 13.5, 11.5, 13, 0.5, 'Travail sérieux et régulier'],
    ['stu_03', '26-TS1-003', 'Yasmine', 'Kaddour', '06 45 77 12 09', 17, 18, 16.5, 17.5, 2, 'Très grande maîtrise analytique'],
    ['stu_04', '26-TS1-004', 'Théo', 'Dubois', '06 51 20 98 34', 8.5, 9, 8, 7.5, -1, 'Doit participer davantage et revoir le cours'],
    ['stu_05', '26-TS1-005', 'Sofia', 'El Amrani', '06 78 33 41 19', 13.5, 14, 13, 14.5, 1, 'Progrès constants'],
    ['stu_06', '26-TS1-006', 'Noah', 'Lefèvre', '06 90 11 28 65', 9.5, 10.5, 9, 10, 0, 'Ensemble juste mais perfectible'],
    ['stu_07', '26-TS1-007', 'Inès', 'Moreau', '06 33 55 71 42', 14.5, 13.5, 15, 15.5, 1, 'Très bonne participation orale'],
    ['stu_08', '26-TS1-008', 'Mehdi', 'Tazi', '06 61 09 44 80', 11, 10, 12, 11.5, -0.5, 'Attention aux étourderies'],
  ];

  for (const [id, mat, first, last, contact, e1, e2, e3, e4, bonus, app] of ts1Students) {
    db.run('INSERT INTO students VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
      id,
      cls1,
      mat,
      first,
      last,
      contact,
      '2009-04-12',
      '',
      id === 'stu_04' ? 1 : 0,
      now,
    ]);
    db.run('INSERT INTO grades VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
      `${id}__${p1}`,
      id,
      cls1,
      p1,
      e1,
      e2,
      e3,
      e4,
      bonus,
      app,
      now,
    ]);
  }

  const l2Students: Array<[string, string, string, string, number | null, number | null, number]> = [
    ['stu_09', '26-1L2-001', 'Chloé', 'Bernard', 14, 13.5, 1],
    ['stu_10', '26-1L2-002', 'Sami', 'Mansouri', 11.5, 12, 0.5],
    ['stu_11', '26-1L2-003', 'Camille', 'Roux', 15, 16, 2],
    ['stu_12', '26-1L2-004', 'Adam', 'Petit', 8, 9.5, -1],
  ];

  for (const [id, mat, first, last, e1, e2, bonus] of l2Students) {
    db.run('INSERT INTO students VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
      id,
      cls2,
      mat,
      first,
      last,
      '06 10 20 30 40',
      '2010-06-15',
      '',
      id === 'stu_12' ? 1 : 0,
      now,
    ]);
    db.run('INSERT INTO grades VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
      `${id}__${p1}`,
      id,
      cls2,
      p1,
      e1,
      e2,
      null,
      null,
      bonus,
      '',
      now,
    ]);
  }

  // 3ème A : 4 évaluations initialement vides (NULL) avec compteur +/- points prêt !
  const c3aStudents: Array<[string, string, string, string, number]> = [
    ['stu_13', '26-3A-001', 'Lina', 'Berrada', 1],
    ['stu_14', '26-3A-002', 'Hugo', 'Garnier', 0],
    ['stu_15', '26-3A-003', 'Kenza', 'Fassi', 2],
    ['stu_16', '26-3A-004', 'Enzo', 'Chevalier', -0.5],
  ];

  for (const [id, mat, first, last, bonus] of c3aStudents) {
    db.run('INSERT INTO students VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
      id,
      cls3,
      mat,
      first,
      last,
      '06 55 44 33 22',
      '2012-09-20',
      '',
      0,
      now,
    ]);
    db.run('INSERT INTO grades VALUES (?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?, ?)', [
      `${id}__${p1}`,
      id,
      cls3,
      p1,
      bonus,
      '',
      now,
    ]);
  }

  // Sample archive student in 2025-2026
  db.run('INSERT INTO students VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    'stu_arch_1',
    clsPrev,
    '25-TS2-001',
    'Clara',
    'Fontaine',
    '06 00 11 22 33',
    '2008-03-11',
    '',
    0,
    now,
  ]);
  db.run('INSERT INTO grades VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    `stu_arch_1__${pPrev1}`,
    'stu_arch_1',
    clsPrev,
    pPrev1,
    15,
    14.5,
    16,
    15.5,
    1,
    'Très bonne année',
    now,
  ]);

  // Sample attendance records
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);

  db.run('INSERT INTO attendance VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    `stu_04__${yesterday}`,
    'stu_04',
    cls1,
    p1,
    yesterday,
    'absent',
    0,
    'Absence non justifiée',
    now,
  ]);
  db.run('INSERT INTO attendance VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    `stu_04__${twoDaysAgo}`,
    'stu_04',
    cls1,
    p1,
    twoDaysAgo,
    'absent',
    0,
    'Absence non justifiée',
    now,
  ]);
  db.run('INSERT INTO attendance VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    `stu_06__${yesterday}`,
    'stu_06',
    cls1,
    p1,
    yesterday,
    'late',
    1,
    'Retard transport (10 min)',
    now,
  ]);
  db.run('INSERT INTO attendance VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    `stu_01__${today}`,
    'stu_01',
    cls1,
    p1,
    today,
    'present',
    0,
    '',
    now,
  ]);

  // Sample weekly schedule with reminders enabled
  const scheduleSeed: Array<[string, number, string, string, string, number, string]> = [
    [cls1, 1, '08:30', '10:30', 'Salle B204', 15, 'Chapitre : Suites numériques'],
    [cls2, 1, '10:45', '12:15', 'Salle A102', 15, 'Probabilités conditionnelles'],
    [cls3, 2, '09:00', '10:30', 'Salle C05', 10, 'Théorème de Thalès'],
    [cls1, 3, '14:00', '16:00', 'Salle B204', 15, 'Travaux dirigés'],
    [cls2, 4, '08:30', '10:00', 'Salle A102', 15, 'Exercices de synthèse'],
    [cls3, 5, '10:30', '12:00', 'Salle C05', 15, 'Préparation Éval 1'],
  ];

  scheduleSeed.forEach(([cId, day, start, end, room, rem, notes], idx) => {
    db.run('INSERT INTO schedules VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)', [
      `sch_seed_${idx + 1}`,
      yCurrent,
      cId,
      day,
      start,
      end,
      room,
      rem,
      notes,
    ]);
  });

  db.run("INSERT INTO app_settings (key, value) VALUES ('teacher_name', 'Prof. Karim Mansour')");
  db.run("INSERT INTO app_settings (key, value) VALUES ('school_name', 'Lycée Jean Moulin')");
  db.run("INSERT INTO app_settings (key, value) VALUES ('language', 'fr')");
  db.run("INSERT INTO app_settings (key, value) VALUES ('theme_color', 'blue')");

  // Sample teacher absence
  db.run('INSERT INTO teacher_absences VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    'tabs_seed_1',
    'tch_demo_1',
    yCurrent,
    yesterday,
    yesterday,
    2,
    cls1,
    'Formation pédagogique académique',
    1,
    'Rattrapage prévu vendredi 14h',
    now,
  ]);

  // Sample dated administrative documents
  db.run('INSERT INTO admin_documents VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    'doc_seed_1',
    yCurrent,
    'Lycée Jean Moulin',
    'Circulaire de rentrée scolaire 2026-2027',
    'circular',
    '2026-09-02',
    'CIR-2026-014',
    'Organisation générale des évaluations et calendrier des 3 trimestres.',
    '',
    '',
    '',
    now,
  ]);
  db.run('INSERT INTO admin_documents VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    'doc_seed_2',
    yCurrent,
    'Lycée Jean Moulin',
    'PV Conseil de Classe - Trimestre 1',
    'meeting',
    '2026-12-18',
    'PV-TS1-T1',
    'Bilan pédagogique Terminale S1 et suivi des élèves en difficulté.',
    '',
    '',
    '',
    now,
  ]);
  db.run('INSERT INTO admin_documents VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    'doc_seed_3',
    yCurrent,
    'Lycée Jean Moulin',
    'Attestation de service d’enseignement',
    'attestation',
    '2026-10-05',
    'ATT-2026-089',
    'Justificatif administratif de dotation horaire hebdomadaire (18h).',
    '',
    '',
    '',
    now,
  ]);
}
