import * as XLSX from 'xlsx';

export type ImportedStudentRow = {
  student_number: string;
  name: string;
  group_name: string;
};

type RawRow = Record<string, unknown>;

const HEADER_ALIASES = {
  nim: ['nim', 'student_number', 'student number', 'nomor mahasiswa'],
  name: ['nama', 'name', 'student name', 'nama mahasiswa'],
  group: ['kelompok', 'group', 'group_name', 'nama kelompok'],
};

export async function parseRosterFile(file: File) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error('File tidak memiliki sheet.');

  const worksheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<RawRow>(worksheet, { defval: '' });
  if (!rawRows.length) throw new Error('File kosong atau header tidak ditemukan.');

  const headers = Object.keys(rawRows[0]);
  const nimHeader = findHeader(headers, HEADER_ALIASES.nim);
  const nameHeader = findHeader(headers, HEADER_ALIASES.name);
  const groupHeader = findHeader(headers, HEADER_ALIASES.group);

  if (!nimHeader || !nameHeader) {
    throw new Error('Header wajib: NIM dan NAMA. Jika memakai kelompok, tambahkan KOLOMPOK.');
  }

  const rows = rawRows
    .map((row) => ({
      student_number: normalizeCell(row[nimHeader]),
      name: normalizeCell(row[nameHeader]),
      group_name: groupHeader ? normalizeCell(row[groupHeader]) : '',
    }))
    .filter((row) => row.student_number && row.name);

  if (!rows.length) throw new Error('Tidak ada baris mahasiswa valid di file.');
  return rows;
}

function findHeader(headers: string[], aliases: string[]) {
  return headers.find((header) => aliases.includes(normalizeHeader(header)));
}

function normalizeHeader(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeCell(value: unknown) {
  return String(value ?? '').trim();
}
