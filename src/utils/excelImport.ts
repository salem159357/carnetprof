import * as XLSX from 'xlsx';

export interface ParsedStudentRow {
  matricule: string;
  firstName: string;
  lastName: string;
  parentContact: string;
  birthDate: string;
  notes: string;
  isRepeater?: boolean;
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export async function parseStudentsSpreadsheet(file: File): Promise<ParsedStudentRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];
  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const parsed: ParsedStudentRow[] = [];

  for (const row of rawRows) {
    const mapped: Record<string, string> = {};
    for (const [k, v] of Object.entries(row)) {
      mapped[normalizeHeader(k)] = String(v ?? '').trim();
    }

    const firstName =
      mapped.prenom ||
      mapped.firstname ||
      mapped.first ||
      mapped.givenname ||
      '';
    const lastName =
      mapped.nom ||
      mapped.nomdefamille ||
      mapped.lastname ||
      mapped.last ||
      mapped.surname ||
      '';
    const fullName = mapped.nomcomplet || mapped.eleve || mapped.etudiant || mapped.name || '';

    let resolvedFirst = firstName;
    let resolvedLast = lastName;

    if (!resolvedFirst && !resolvedLast && fullName) {
      const parts = fullName.split(/\s+/);
      resolvedLast = parts[0] || '';
      resolvedFirst = parts.slice(1).join(' ') || parts[0] || '';
    }

    if (!resolvedFirst && !resolvedLast) continue;

    const repRaw = (mapped.redoublant || mapped.repeater || '').toLowerCase();
    const isRepeater = ['1', 'oui', 'yes', 'true', 'x', 'نعم'].includes(repRaw);

    parsed.push({
      matricule: mapped.matricule || mapped.code || mapped.id || mapped.numero || '',
      firstName: resolvedFirst || '-',
      lastName: resolvedLast || '-',
      parentContact: mapped.contact || mapped.telephone || mapped.tel || mapped.parent || mapped.email || '',
      birthDate: mapped.datenaissance || mapped.naissance || mapped.birthdate || mapped.dob || '',
      notes: mapped.notes || mapped.remarque || mapped.observation || '',
      isRepeater,
    });
  }

  return parsed;
}

export function downloadSampleStudentsExcel() {
  const sampleData = [
    {
      Matricule: '26-EL-101',
      Nom: 'Alami',
      Prenom: 'Nabil',
      Contact: '06 11 22 33 44',
      DateNaissance: '2010-05-14',
      Notes: 'Option Maths',
    },
    {
      Matricule: '26-EL-102',
      Nom: 'Dupont',
      Prenom: 'Claire',
      Contact: '06 99 88 77 66',
      DateNaissance: '2010-08-22',
      Notes: '',
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(sampleData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Eleves');
  XLSX.writeFile(workbook, 'modele_import_eleves.xlsx');
}
