export type AppLanguage = 'fr' | 'ar' | 'en';

export type ThemeColorId = 'blue' | 'emerald' | 'indigo' | 'amber' | 'rose' | 'slate';

export interface TeacherAccount {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  createdAt: string;
}

export interface SchoolHistoryEntry {
  id: string;
  schoolName: string;
  periodLabel: string;
  academicYear: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  createdAt: string;
}

export interface AcademicYear {
  id: string;
  label: string;
  isActive: boolean;
  createdAt: string;
}

export interface SchoolClass {
  id: string;
  yearId: string;
  name: string;
  subject: string;
  room: string;
  color: string;
  createdAt: string;
}

export interface Period {
  id: string;
  yearId: string;
  name: string;
  orderIndex: number;
}

export interface EvalConfig {
  id: string;
  classId: string;
  periodId: string;
  includeEval1: boolean;
  includeEval2: boolean;
  includeEval3: boolean;
  eval1Label: string;
  eval2Label: string;
  eval3Label: string;
  eval4Label: string;
}

export interface Student {
  id: string;
  classId: string;
  matricule: string;
  firstName: string;
  lastName: string;
  parentContact: string;
  birthDate: string;
  notes: string;
  isRepeater: boolean;
  createdAt: string;
}

export interface GradeRecord {
  id: string;
  studentId: string;
  classId: string;
  periodId: string;
  eval1: number | null;
  eval2: number | null;
  eval3: number | null;
  eval4: number | null;
  bonusPoints: number;
  appreciation: string;
  updatedAt: string;
}

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export interface AttendanceRecord {
  id: string;
  studentId: string;
  classId: string;
  periodId: string;
  date: string;
  status: AttendanceStatus;
  justified: boolean;
  reason: string;
  createdAt: string;
}

export interface TeacherAbsence {
  id: string;
  teacherId: string;
  yearId: string;
  date: string;
  endDate: string;
  hoursMissed: number;
  classId: string;
  reason: string;
  justified: boolean;
  replacementNote: string;
  createdAt: string;
}

export type AdminDocCategory =
  | 'circular'
  | 'report'
  | 'attestation'
  | 'schedule'
  | 'pedagogical'
  | 'meeting'
  | 'other';

export interface AdminDocument {
  id: string;
  yearId: string;
  schoolName: string;
  title: string;
  category: AdminDocCategory;
  docDate: string;
  referenceCode: string;
  description: string;
  fileName: string;
  mimeType: string;
  fileDataBase64: string;
  createdAt: string;
}

export interface ScheduleSlot {
  id: string;
  yearId: string;
  classId: string;
  dayOfWeek: number; // 1 = Lundi .. 6 = Samedi
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  room: string;
  reminderMinutes: number;
  reminderEnabled: boolean;
  notes: string;
}

export type StatReportField =
  | 'matricule'
  | 'className'
  | 'isRepeater'
  | 'eval1'
  | 'eval2'
  | 'eval3'
  | 'eval4'
  | 'bonus'
  | 'average'
  | 'rank'
  | 'appreciation'
  | 'absences'
  | 'lates';

export interface DatabaseSnapshot {
  version: number;
  exportedAt: string;
  academicYears: AcademicYear[];
  classes: SchoolClass[];
  periods: Period[];
  evalConfigs: EvalConfig[];
  students: Student[];
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  teacherAbsences: TeacherAbsence[];
  adminDocuments: AdminDocument[];
  schedules: ScheduleSlot[];
  teachers: TeacherAccount[];
  schoolHistory: SchoolHistoryEntry[];
  settings: Record<string, string>;
}

export type ActiveTab =
  | 'dashboard'
  | 'classes'
  | 'attendance'
  | 'schedule'
  | 'stats'
  | 'documents'
  | 'bulk'
  | 'sync';
