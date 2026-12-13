import {
  AcademicAssessmentType,
  AppDatabase,
  AssessmentCategory,
  AssessmentType,
  AttendanceStatus,
  AttitudePredicate,
  DayName,
  Gender,
  GoogleSheetsConfig,
  StudentAttendanceCode,
  TeachingStatus,
  UserRole,
} from '../types/app';
import {
  createDefaultKategoriPenilaian,
  createInitialDatabase,
  DEFAULT_HARI_KERJA,
} from '../data/seedData';

const SHEETS_CONFIG_KEY = 'absensi_jurnal_gsheets_config_v1';

export const DEFAULT_SHEETS_WEB_APP_URL = (
  import.meta.env.VITE_GOOGLE_SHEETS_WEB_APP_URL ||
  'https://script.google.com/macros/s/AKfycbz4sHX5gne6refmu5ZbIx21COxegu8GlX58nLpo2M9AFoeS9T_0TKa47JgG7VFk64Z5/exec'
).trim();

export const DEFAULT_SHEETS_CONFIG: GoogleSheetsConfig = {
  webAppUrl: DEFAULT_SHEETS_WEB_APP_URL,
  syncKey: '',
  autoSyncOnChange: true,
  autoPullOnOpen: true,
  lastSyncAt: null,
  lastSyncDirection: null,
  lastSyncError: null,
  spreadsheetName: '',
  spreadsheetUrl: '',
};

type StoredSheetsConfig = Partial<GoogleSheetsConfig> & {
  manuallyDisconnected?: boolean;
};

export function loadGoogleSheetsConfig(): GoogleSheetsConfig {
  try {
    const raw = localStorage.getItem(SHEETS_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_SHEETS_CONFIG };
    const parsed = JSON.parse(raw) as StoredSheetsConfig;
    const storedUrl = String(parsed.webAppUrl || '').trim();
    const resolvedUrl =
      storedUrl ||
      (parsed.manuallyDisconnected ? '' : DEFAULT_SHEETS_WEB_APP_URL);
    return {
      ...DEFAULT_SHEETS_CONFIG,
      ...parsed,
      webAppUrl: resolvedUrl,
      syncKey: String(parsed.syncKey || ''),
      autoSyncOnChange: parsed.autoSyncOnChange !== false,
      autoPullOnOpen: parsed.autoPullOnOpen !== false,
    };
  } catch {
    return { ...DEFAULT_SHEETS_CONFIG };
  }
}

export function saveGoogleSheetsConfig(cfg: GoogleSheetsConfig): void {
  try {
    localStorage.setItem(
      SHEETS_CONFIG_KEY,
      JSON.stringify({ ...cfg, manuallyDisconnected: false })
    );
  } catch {
    // ignore storage errors
  }
}

export function clearGoogleSheetsConfig(): GoogleSheetsConfig {
  const next: GoogleSheetsConfig = {
    ...DEFAULT_SHEETS_CONFIG,
    webAppUrl: '',
  };
  try {
    localStorage.setItem(
      SHEETS_CONFIG_KEY,
      JSON.stringify({ ...next, manuallyDisconnected: true })
    );
  } catch {
    // ignore storage errors
  }
  return next;
}

export function validateWebAppUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return 'Masukkan URL Web App Google Apps Script terlebih dahulu.';
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') {
      return 'URL Web App harus menggunakan protokol HTTPS.';
    }
    if (
      u.hostname !== 'script.google.com' &&
      u.hostname !== 'script.googleusercontent.com'
    ) {
      return 'URL harus berasal dari domain script.google.com (berakhiran /exec).';
    }
    return null;
  } catch {
    return 'Format URL Web App tidak valid. Contoh: https://script.google.com/macros/s/.../exec';
  }
}

const VALID_DAYS: DayName[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
];

function normalizeDays(raw: unknown): DayName[] {
  const items = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(',')
    : [];
  const cleaned = items
    .map((x) => String(x || '').trim() as DayName)
    .filter((x, i, arr) => VALID_DAYS.includes(x) && arr.indexOf(x) === i);
  return cleaned.length > 0 ? cleaned : [...DEFAULT_HARI_KERJA];
}

function toBoolean(raw: unknown, fallback = true): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw !== 0;
  if (typeof raw === 'string') {
    const s = raw.trim().toLowerCase();
    if (s === '0' || s === 'false' || s === 'tidak' || s === 'nonaktif') {
      return false;
    }
    if (s === '1' || s === 'true' || s === 'ya' || s === 'aktif') {
      return true;
    }
  }
  return fallback;
}

function toTimeString(raw: unknown, fallback: string): string {
  if (raw === null || raw === undefined || raw === '') return fallback;
  const s = String(raw).trim();
  const match = s.match(/(\d{1,2}):(\d{2})/);
  if (match) {
    return `${match[1].padStart(2, '0')}:${match[2]}`;
  }
  return fallback;
}

function toNullableNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function normalizeAttendanceStatus(raw: unknown): AttendanceStatus {
  const s = String(raw || '').trim();
  if (
    s === 'Hadir' ||
    s === 'Ijin' ||
    s === 'Sakit' ||
    s === 'Dinas Luar' ||
    s === 'Alfa'
  ) {
    return s;
  }
  return 'Hadir';
}

function normalizeTeachingStatus(raw: unknown): TeachingStatus {
  const s = String(raw || '').trim();
  if (s === 'Masuk' || s === 'Ijin' || s === 'Tidak Masuk') return s;
  return 'Masuk';
}

function normalizeStudentCode(raw: unknown): StudentAttendanceCode {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'H' || s === 'I' || s === 'S' || s === 'T' || s === 'A') return s;
  return 'H';
}

function normalizeAssessmentType(raw: unknown): AssessmentType {
  const s = String(raw || '').trim();
  if (
    s === 'Formatif' ||
    s === 'Sumatif' ||
    s === 'PTS' ||
    s === 'SAS' ||
    s === 'Sikap'
  ) {
    return s;
  }
  return 'Formatif';
}

function normalizeAttitudePredicate(raw: unknown): AttitudePredicate | null {
  const s = String(raw || '').trim();
  if (
    s === 'Sangat Baik' ||
    s === 'Baik' ||
    s === 'Cukup' ||
    s === 'Perlu Bimbingan'
  ) {
    return s;
  }
  return null;
}

export function normalizeAppDatabase(rawPayload: unknown): AppDatabase {
  const defaults = createInitialDatabase();
  if (!rawPayload || typeof rawPayload !== 'object') {
    throw new Error('Respons dari Google Sheets tidak berisi objek JSON.');
  }

  const root = rawPayload as Record<string, unknown>;
  const direct =
    root.data && typeof root.data === 'object'
      ? (root.data as Record<string, unknown>)
      : root;

  const tables =
    root.tables && typeof root.tables === 'object'
      ? (root.tables as Record<string, unknown[]>)
      : null;

  if (tables) {
    const skRaw = ((tables.pengaturan_sekolah || [])[0] ?? {}) as Record<
      string,
      unknown
    >;
    const usersRaw = (tables.users || []) as Array<Record<string, unknown>>;
    const kelasRaw = (tables.kelas || []) as Array<Record<string, unknown>>;
    const mapelRaw = (tables.mapel || []) as Array<Record<string, unknown>>;
    const siswaRaw = (tables.siswa || []) as Array<Record<string, unknown>>;
    const jadwalRaw = (tables.jadwal_mengajar || []) as Array<
      Record<string, unknown>
    >;
    const absGuruRaw = (tables.absensi_guru || []) as Array<
      Record<string, unknown>
    >;
    const jurnalRaw = (tables.jurnal_mengajar || []) as Array<
      Record<string, unknown>
    >;
    const absSiswaRaw = (tables.absensi_siswa || []) as Array<
      Record<string, unknown>
    >;
    const penilaianRaw = (tables.penilaian_siswa || []) as Array<
      Record<string, unknown>
    >;
    const katRaw = (tables.kategori_penilaian || []) as Array<
      Record<string, unknown>
    >;

    if (usersRaw.length === 0) {
      throw new Error('Sheet users di Google Sheets masih kosong.');
    }

    return {
      sekolah: {
        id: Number(skRaw.id || 1),
        nama_sekolah: String(
          skRaw.nama_sekolah || defaults.sekolah.nama_sekolah
        ),
        alamat: String(skRaw.alamat || defaults.sekolah.alamat),
        latitude: Number(skRaw.latitude ?? defaults.sekolah.latitude),
        longitude: Number(skRaw.longitude ?? defaults.sekolah.longitude),
        radius_meter: Number(skRaw.radius_meter || defaults.sekolah.radius_meter),
        jam_masuk_sekolah: toTimeString(
          skRaw.jam_masuk_sekolah,
          defaults.sekolah.jam_masuk_sekolah
        ),
        jam_pulang_sekolah: toTimeString(
          skRaw.jam_pulang_sekolah,
          defaults.sekolah.jam_pulang_sekolah
        ),
      },
      users: usersRaw.map((u) => ({
        id: Number(u.id),
        role: (String(u.role || 'guru').trim() === 'admin'
          ? 'admin'
          : 'guru') as UserRole,
        nip: String(u.nip || ''),
        nama_lengkap: String(u.nama_lengkap || ''),
        no_hp: String(u.no_hp || ''),
        password: String(u.password ?? u.password_hash ?? '123456'),
        jenis_kelamin: (String(u.jenis_kelamin || 'L').trim() === 'P'
          ? 'P'
          : 'L') as Gender,
        jabatan: String(u.jabatan || 'Guru'),
        alamat: String(u.alamat || ''),
        status_aktif: toBoolean(u.status_aktif, true),
        hari_kerja: normalizeDays(u.hari_kerja),
      })),
      kelas: kelasRaw.map((k) => ({
        id: Number(k.id),
        nama_kelas: String(k.nama_kelas || ''),
        wali_kelas_id: toNullableNumber(k.wali_kelas_id),
      })),
      mapel: mapelRaw.map((m) => ({
        id: Number(m.id),
        kode_mapel: String(m.kode_mapel || ''),
        nama_mapel: String(m.nama_mapel || ''),
      })),
      siswa: siswaRaw.map((s) => ({
        id: Number(s.id),
        nis: String(s.nis || ''),
        nama_siswa: String(s.nama_siswa || ''),
        kelas_id: Number(s.kelas_id),
        jenis_kelamin: (String(s.jenis_kelamin || 'L').trim() === 'P'
          ? 'P'
          : 'L') as Gender,
        status_aktif: toBoolean(s.status_aktif, true),
      })),
      jadwal: jadwalRaw.map((j) => ({
        id: Number(j.id),
        guru_id: Number(j.guru_id),
        kelas_id: Number(j.kelas_id),
        mapel_id: Number(j.mapel_id),
        hari: normalizeDays([j.hari])[0] ?? 'Senin',
        jam_mulai: toTimeString(j.jam_mulai, '07:00'),
        jam_selesai: toTimeString(j.jam_selesai, '08:30'),
        jumlah_jp: Number(j.jumlah_jp || 2),
      })),
      absensiGuru: absGuruRaw.map((a) => ({
        id: Number(a.id),
        guru_id: Number(a.guru_id),
        tanggal: String(a.tanggal || '').slice(0, 10),
        jam_masuk: a.jam_masuk ? toTimeString(a.jam_masuk, '07:00') : null,
        jam_pulang: a.jam_pulang ? toTimeString(a.jam_pulang, '15:00') : null,
        status: normalizeAttendanceStatus(a.status),
        keterangan: a.keterangan ? String(a.keterangan) : null,
        lat_masuk: toNullableNumber(a.lat_masuk),
        lng_masuk: toNullableNumber(a.lng_masuk),
      })),
      jurnal: jurnalRaw.map((jr) => ({
        id: Number(jr.id),
        jadwal_id: Number(jr.jadwal_id),
        guru_id: Number(jr.guru_id),
        kelas_id: Number(jr.kelas_id),
        mapel_id: Number(jr.mapel_id),
        tanggal: String(jr.tanggal || '').slice(0, 10),
        status_mengajar: normalizeTeachingStatus(jr.status_mengajar),
        materi: String(jr.materi || ''),
        catatan: String(jr.catatan || ''),
      })),
      absensiSiswa: absSiswaRaw.map((ab) => ({
        id: Number(ab.id),
        jurnal_id: Number(ab.jurnal_id),
        siswa_id: Number(ab.siswa_id),
        status: normalizeStudentCode(ab.status),
      })),
      penilaian: penilaianRaw.map((p) => ({
        id: Number(p.id),
        guru_id: Number(p.guru_id),
        kelas_id: Number(p.kelas_id),
        mapel_id: Number(p.mapel_id),
        siswa_id: Number(p.siswa_id),
        kategori: (String(p.kategori || 'Akademik').trim() === 'Sikap'
          ? 'Sikap'
          : 'Akademik') as AssessmentCategory,
        jenis_penilaian: normalizeAssessmentType(p.jenis_penilaian),
        judul_penilaian: String(p.judul_penilaian || ''),
        tanggal: String(p.tanggal || '').slice(0, 10),
        nilai_angka: toNullableNumber(p.nilai_angka),
        predikat_sikap: normalizeAttitudePredicate(p.predikat_sikap),
        catatan: String(p.catatan || ''),
      })),
      kategoriPenilaian:
        katRaw.length > 0
          ? katRaw.map((k) => ({
              kode: String(
                k.kode || k.kode_kategori || 'Formatif'
              ) as AcademicAssessmentType,
              nama: String(k.nama || k.nama_kategori || ''),
              persentase: Number(k.persentase || 25),
              keterangan: String(k.keterangan || ''),
            }))
          : createDefaultKategoriPenilaian(),
    };
  }

  if (!direct.sekolah || !Array.isArray(direct.users)) {
    throw new Error(
      'Format JSON Google Sheets tidak dikenali (tidak ditemukan sekolah/users).'
    );
  }

  const sk = direct.sekolah as Record<string, unknown>;
  const usersArr = direct.users as Array<Record<string, unknown>>;

  return {
    sekolah: {
      id: Number(sk.id || 1),
      nama_sekolah: String(sk.nama_sekolah || defaults.sekolah.nama_sekolah),
      alamat: String(sk.alamat || defaults.sekolah.alamat),
      latitude: Number(sk.latitude ?? defaults.sekolah.latitude),
      longitude: Number(sk.longitude ?? defaults.sekolah.longitude),
      radius_meter: Number(sk.radius_meter || defaults.sekolah.radius_meter),
      jam_masuk_sekolah: toTimeString(
        sk.jam_masuk_sekolah,
        defaults.sekolah.jam_masuk_sekolah
      ),
      jam_pulang_sekolah: toTimeString(
        sk.jam_pulang_sekolah,
        defaults.sekolah.jam_pulang_sekolah
      ),
    },
    users:
      usersArr.length > 0
        ? usersArr.map((u) => ({
            id: Number(u.id),
            role: (String(u.role || 'guru').trim() === 'admin'
              ? 'admin'
              : 'guru') as UserRole,
            nip: String(u.nip || ''),
            nama_lengkap: String(u.nama_lengkap || ''),
            no_hp: String(u.no_hp || ''),
            password: String(u.password ?? u.password_hash ?? '123456'),
            jenis_kelamin: (String(u.jenis_kelamin || 'L').trim() === 'P'
              ? 'P'
              : 'L') as Gender,
            jabatan: String(u.jabatan || 'Guru'),
            alamat: String(u.alamat || ''),
            status_aktif: toBoolean(u.status_aktif, true),
            hari_kerja: normalizeDays(u.hari_kerja),
          }))
        : defaults.users,
    kelas: Array.isArray(direct.kelas)
      ? (direct.kelas as Array<Record<string, unknown>>).map((k) => ({
          id: Number(k.id),
          nama_kelas: String(k.nama_kelas || ''),
          wali_kelas_id: toNullableNumber(k.wali_kelas_id),
        }))
      : [],
    mapel: Array.isArray(direct.mapel)
      ? (direct.mapel as Array<Record<string, unknown>>).map((m) => ({
          id: Number(m.id),
          kode_mapel: String(m.kode_mapel || ''),
          nama_mapel: String(m.nama_mapel || ''),
        }))
      : [],
    jadwal: Array.isArray(direct.jadwal)
      ? (direct.jadwal as Array<Record<string, unknown>>).map((j) => ({
          id: Number(j.id),
          guru_id: Number(j.guru_id),
          kelas_id: Number(j.kelas_id),
          mapel_id: Number(j.mapel_id),
          hari: normalizeDays([j.hari])[0] ?? 'Senin',
          jam_mulai: toTimeString(j.jam_mulai, '07:00'),
          jam_selesai: toTimeString(j.jam_selesai, '08:30'),
          jumlah_jp: Number(j.jumlah_jp || 2),
        }))
      : [],
    absensiGuru: Array.isArray(direct.absensiGuru)
      ? (direct.absensiGuru as Array<Record<string, unknown>>).map((a) => ({
          id: Number(a.id),
          guru_id: Number(a.guru_id),
          tanggal: String(a.tanggal || '').slice(0, 10),
          jam_masuk: a.jam_masuk ? toTimeString(a.jam_masuk, '07:00') : null,
          jam_pulang: a.jam_pulang ? toTimeString(a.jam_pulang, '15:00') : null,
          status: normalizeAttendanceStatus(a.status),
          keterangan: a.keterangan ? String(a.keterangan) : null,
          lat_masuk: toNullableNumber(a.lat_masuk),
          lng_masuk: toNullableNumber(a.lng_masuk),
        }))
      : [],
    jurnal: Array.isArray(direct.jurnal)
      ? (direct.jurnal as Array<Record<string, unknown>>).map((jr) => ({
          id: Number(jr.id),
          jadwal_id: Number(jr.jadwal_id),
          guru_id: Number(jr.guru_id),
          kelas_id: Number(jr.kelas_id),
          mapel_id: Number(jr.mapel_id),
          tanggal: String(jr.tanggal || '').slice(0, 10),
          status_mengajar: normalizeTeachingStatus(jr.status_mengajar),
          materi: String(jr.materi || ''),
          catatan: String(jr.catatan || ''),
        }))
      : [],
    siswa: Array.isArray(direct.siswa)
      ? (direct.siswa as Array<Record<string, unknown>>).map((s) => ({
          id: Number(s.id),
          nis: String(s.nis || ''),
          nama_siswa: String(s.nama_siswa || ''),
          kelas_id: Number(s.kelas_id),
          jenis_kelamin: (String(s.jenis_kelamin || 'L').trim() === 'P'
            ? 'P'
            : 'L') as Gender,
          status_aktif: toBoolean(s.status_aktif, true),
        }))
      : [],
    absensiSiswa: Array.isArray(direct.absensiSiswa)
      ? (direct.absensiSiswa as Array<Record<string, unknown>>).map((ab) => ({
          id: Number(ab.id),
          jurnal_id: Number(ab.jurnal_id),
          siswa_id: Number(ab.siswa_id),
          status: normalizeStudentCode(ab.status),
        }))
      : [],
    penilaian: Array.isArray(direct.penilaian)
      ? (direct.penilaian as Array<Record<string, unknown>>).map((p) => ({
          id: Number(p.id),
          guru_id: Number(p.guru_id),
          kelas_id: Number(p.kelas_id),
          mapel_id: Number(p.mapel_id),
          siswa_id: Number(p.siswa_id),
          kategori: (String(p.kategori || 'Akademik').trim() === 'Sikap'
            ? 'Sikap'
            : 'Akademik') as AssessmentCategory,
          jenis_penilaian: normalizeAssessmentType(p.jenis_penilaian),
          judul_penilaian: String(p.judul_penilaian || ''),
          tanggal: String(p.tanggal || '').slice(0, 10),
          nilai_angka: toNullableNumber(p.nilai_angka),
          predikat_sikap: normalizeAttitudePredicate(p.predikat_sikap),
          catatan: String(p.catatan || ''),
        }))
      : [],
    kategoriPenilaian:
      Array.isArray(direct.kategoriPenilaian) &&
      direct.kategoriPenilaian.length > 0
        ? (direct.kategoriPenilaian as Array<Record<string, unknown>>).map(
            (k) => ({
              kode: String(k.kode || 'Formatif') as AcademicAssessmentType,
              nama: String(k.nama || ''),
              persentase: Number(k.persentase || 25),
              keterangan: String(k.keterangan || ''),
            })
          )
        : createDefaultKategoriPenilaian(),
  };
}

function buildGetUrl(
  baseUrl: string,
  action: 'ping' | 'pull',
  syncKey: string
): string {
  const url = new URL(baseUrl.trim());
  url.searchParams.set('action', action);
  if (syncKey.trim()) {
    url.searchParams.set('key', syncKey.trim());
  }
  url.searchParams.set('_t', String(Date.now()));
  return url.toString();
}

async function parseGasJsonResponse(resp: Response): Promise<Record<string, unknown>> {
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} dari Google Apps Script.`);
  }
  if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
    throw new Error(
      'Endpoint mengembalikan HTML alih-alih JSON. Pastikan script menggunakan ContentService (doGet JSON) dan akses Web App diset ke "Anyone" (Siapa saja).'
    );
  }
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(
      'Respons Google Apps Script bukan JSON yang valid. Periksa fungsi doGet/doPost.'
    );
  }
  if (parsed.ok === false) {
    throw new Error(
      String(parsed.message || 'Endpoint Google Sheets mengembalikan kesalahan.')
    );
  }
  return parsed;
}

export interface SheetsSyncMeta {
  spreadsheetName: string;
  spreadsheetUrl: string;
  syncedAt: string;
  counts?: Record<string, number>;
}

export async function testGoogleSheetsConnection(
  webAppUrl: string,
  syncKey = ''
): Promise<SheetsSyncMeta> {
  const err = validateWebAppUrl(webAppUrl);
  if (err) throw new Error(err);

  const endpoint = buildGetUrl(webAppUrl, 'ping', syncKey);
  const resp = await fetch(endpoint, { method: 'GET', redirect: 'follow' });
  const parsed = await parseGasJsonResponse(resp);

  return {
    spreadsheetName: String(parsed.spreadsheetName || 'Google Sheets'),
    spreadsheetUrl: String(parsed.spreadsheetUrl || ''),
    syncedAt: String(parsed.syncedAt || new Date().toISOString()),
    counts:
      parsed.counts && typeof parsed.counts === 'object'
        ? (parsed.counts as Record<string, number>)
        : undefined,
  };
}

export async function pullDatabaseFromGoogleSheets(
  webAppUrl: string,
  syncKey = ''
): Promise<{ db: AppDatabase; meta: SheetsSyncMeta }> {
  const err = validateWebAppUrl(webAppUrl);
  if (err) throw new Error(err);

  const endpoint = buildGetUrl(webAppUrl, 'pull', syncKey);
  const resp = await fetch(endpoint, { method: 'GET', redirect: 'follow' });
  const parsed = await parseGasJsonResponse(resp);
  const normalized = normalizeAppDatabase(parsed);

  return {
    db: normalized,
    meta: {
      spreadsheetName: String(parsed.spreadsheetName || 'Google Sheets'),
      spreadsheetUrl: String(parsed.spreadsheetUrl || ''),
      syncedAt: String(parsed.syncedAt || new Date().toISOString()),
    },
  };
}

export async function pushDatabaseToGoogleSheets(
  webAppUrl: string,
  syncKey: string,
  db: AppDatabase
): Promise<SheetsSyncMeta> {
  const err = validateWebAppUrl(webAppUrl);
  if (err) throw new Error(err);

  const resp = await fetch(webAppUrl.trim(), {
    method: 'POST',
    redirect: 'follow',
    // Gunakan text/plain agar browser mengirim simple POST tanpa CORS OPTIONS preflight
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'push',
      key: syncKey.trim(),
      data: db,
    }),
  });

  const parsed = await parseGasJsonResponse(resp);
  return {
    spreadsheetName: String(parsed.spreadsheetName || 'Google Sheets'),
    spreadsheetUrl: String(parsed.spreadsheetUrl || ''),
    syncedAt: String(parsed.syncedAt || new Date().toISOString()),
    counts:
      parsed.counts && typeof parsed.counts === 'object'
        ? (parsed.counts as Record<string, number>)
        : undefined,
  };
}

export async function verifyAccountPassword(
  plainPassword: string,
  storedPassword: string
): Promise<boolean> {
  const stored = String(storedPassword || '');
  if (!stored.startsWith('sha256:')) {
    return plainPassword === stored;
  }
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(`ABSENSI_SALT_2025:${plainPassword}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `sha256:${hex}` === stored;
  } catch {
    return false;
  }
}

const SYNC_CONFIRM_PASSWORD_SHA256 =
  '7cd22b5c57475c34fe970426be1ddcf0ee8b08ea3c7cf0ef1386584701cc9070';

export async function verifySyncConfirmPassword(input: string): Promise<boolean> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return hex === SYNC_CONFIRM_PASSWORD_SHA256;
  }
  // Fallback FNV-1a 32-bit untuk konteks non-HTTPS lama
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0') === '5f96ebc8';
}

export function generateSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `sess_${crypto.randomUUID()}`;
  }
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}

export function getDeviceSessionLabel(): string {
  if (typeof navigator === 'undefined') return 'Browser';
  const ua = navigator.userAgent || '';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
    ? 'Chrome'
    : /Firefox\//.test(ua)
    ? 'Firefox'
    : /Safari\//.test(ua)
    ? 'Safari'
    : 'Browser';
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
    ? 'iOS'
    : /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS X/i.test(ua)
    ? 'macOS'
    : /Linux/i.test(ua)
    ? 'Linux'
    : 'Perangkat';
  return `${browser} (${os})`;
}

export async function claimUserSessionOnSheets(
  webAppUrl: string,
  syncKey: string,
  userId: number,
  token: string,
  deviceInfo: string
): Promise<{ supported: boolean }> {
  const err = validateWebAppUrl(webAppUrl);
  if (err) return { supported: false };

  try {
    const resp = await fetch(webAppUrl.trim(), {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'claim_session',
        key: syncKey.trim(),
        userId,
        token,
        deviceInfo,
      }),
    });
    if (!resp.ok) return { supported: false };
    const text = await resp.text();
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (parsed.ok === true && parsed.action === 'claim_session') {
      return { supported: true };
    }
    return { supported: false };
  } catch {
    return { supported: false };
  }
}

export interface RemoteSessionCheckResult {
  supported: boolean;
  valid: boolean;
  activeDevice?: string;
  loginAt?: string;
}

export async function checkUserSessionOnSheets(
  webAppUrl: string,
  syncKey: string,
  userId: number,
  token: string
): Promise<RemoteSessionCheckResult> {
  const err = validateWebAppUrl(webAppUrl);
  if (err) return { supported: false, valid: true };

  try {
    const endpoint = new URL(webAppUrl.trim());
    endpoint.searchParams.set('action', 'check_session');
    endpoint.searchParams.set('userId', String(userId));
    endpoint.searchParams.set('token', token);
    if (syncKey.trim()) {
      endpoint.searchParams.set('key', syncKey.trim());
    }
    endpoint.searchParams.set('_t', String(Date.now()));

    const resp = await fetch(endpoint.toString(), {
      method: 'GET',
      redirect: 'follow',
    });
    if (!resp.ok) return { supported: false, valid: true };
    const text = await resp.text();
    if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
      return { supported: false, valid: true };
    }
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (parsed.ok !== true || parsed.action !== 'check_session') {
      return { supported: false, valid: true };
    }
    return {
      supported: true,
      valid: parsed.valid !== false,
      activeDevice: String(parsed.activeDevice || ''),
      loginAt: String(parsed.loginAt || ''),
    };
  } catch {
    return { supported: false, valid: true };
  }
}

export async function releaseUserSessionOnSheets(
  webAppUrl: string,
  syncKey: string,
  userId: number,
  token: string
): Promise<void> {
  const err = validateWebAppUrl(webAppUrl);
  if (err || !token) return;

  try {
    await fetch(webAppUrl.trim(), {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'release_session',
        key: syncKey.trim(),
        userId,
        token,
      }),
    });
  } catch {
    // Abaikan kesalahan saat logout
  }
}


