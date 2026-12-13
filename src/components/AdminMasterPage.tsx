import React, { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  HardDriveDownload,
  KeyRound,
  Lock,
  MapPin,
  RefreshCw,
  Unlink,
  Upload,
} from 'lucide-react';
import {
  AdminTab,
  AppDatabase,
  AttendanceStatus,
  DayName,
  Gender,
  GoogleSheetsConfig,
  SchoolSettings,
  Student,
  UserAccount,
  UserRole,
} from '../types/app';
import {
  ALL_DAYS,
  DEFAULT_HARI_KERJA,
  formatIndonesianDate,
  todayIso,
} from '../data/seedData';
import { GAS_SHEETS_SYNC_SCRIPT } from '../data/gasSyncScript';
import { verifySyncConfirmPassword } from '../services/googleSheetsSync';

export interface ImportedStudentRow {
  nis: string;
  nama_siswa: string;
  kelas: string;
  jenis_kelamin: Gender;
  status_aktif: boolean;
}

export interface ImportedTeacherRow {
  nip: string;
  nama_lengkap: string;
  no_hp: string;
  jenis_kelamin: Gender;
  jabatan: string;
  role: UserRole;
  password: string;
  status_aktif: boolean;
}

interface AdminMasterPageProps {
  db: AppDatabase;
  user: UserAccount;
  activeTab: AdminTab;
  onChangeTab: (tab: AdminTab) => void;
  onBackHome: () => void;
  onOpenJadwalSaya: () => void;
  onUpdateSekolah: (s: SchoolSettings) => void;
  onSaveSiswa: (s: Omit<Student, 'id'>, id?: number) => void;
  onDeleteSiswa: (id: number) => void;
  onImportSiswaExcel: (rows: ImportedStudentRow[]) => void;
  onSaveGuru: (
    data: {
      nip: string;
      nama_lengkap: string;
      no_hp: string;
      jenis_kelamin: Gender;
      jabatan: string;
      role: UserRole;
      password?: string;
      status_aktif: boolean;
    },
    id?: number
  ) => void;
  onDeleteGuru: (id: number) => void;
  onImportGuruExcel: (rows: ImportedTeacherRow[]) => void;
  onAddKelas: (nama: string, waliId: number | null) => void;
  onDeleteKelas: (id: number) => void;
  onAddMapel: (kode: string, nama: string) => void;
  onDeleteMapel: (id: number) => void;
  onBulkDeleteData: (scope: 'siswa' | 'guru' | 'transaksi' | 'semua') => void;
  onSaveHariKerjaGuru: (guruId: number, days: DayName[]) => void;
  onSaveWeeklyAttendance: (
    updates: Array<{
      guru_id: number;
      tanggal: string;
      status: AttendanceStatus | 'Hapus';
      keterangan: string;
    }>
  ) => void;
  onRestoreBackup: (backupDb: AppDatabase) => void;
  sheetsConfig: GoogleSheetsConfig;
  sheetsBusy: boolean;
  onSaveSheetsConfig: (
    cfg: Pick<
      GoogleSheetsConfig,
      'webAppUrl' | 'syncKey' | 'autoSyncOnChange' | 'autoPullOnOpen'
    >
  ) => void;
  onTestSheetsConnection: (url: string, key: string) => Promise<void>;
  onPullFromSheets: (url?: string, key?: string) => Promise<void>;
  onPushToSheets: (url?: string, key?: string) => Promise<void>;
  onDisconnectSheets: () => void;
}

function pickColumn(
  row: Record<string, unknown>,
  aliases: string[]
): string {
  const lowered: Record<string, unknown> = {};
  Object.keys(row).forEach((k) => {
    lowered[k.toLowerCase().trim()] = row[k];
  });
  for (const key of aliases) {
    const val = lowered[key];
    if (val !== undefined && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

export const AdminMasterPage: React.FC<AdminMasterPageProps> = ({
  db,
  user,
  activeTab,
  onChangeTab,
  onBackHome,
  onOpenJadwalSaya,
  onUpdateSekolah,
  onSaveSiswa,
  onDeleteSiswa,
  onImportSiswaExcel,
  onSaveGuru,
  onDeleteGuru,
  onImportGuruExcel,
  onAddKelas,
  onDeleteKelas,
  onAddMapel,
  onDeleteMapel,
  onBulkDeleteData,
  onSaveHariKerjaGuru,
  onSaveWeeklyAttendance,
  onRestoreBackup,
  sheetsConfig,
  sheetsBusy,
  onSaveSheetsConfig,
  onTestSheetsConnection,
  onPullFromSheets,
  onPushToSheets,
  onDisconnectSheets,
}) => {
  // Guard RBAC
  if (user.role !== 'admin') {
    return (
      <div className="p-6 md:p-10 max-w-xl mx-auto">
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-red-200 dark:border-red-800 p-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-300 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            403 — Akses Khusus Administrator
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Entri, perubahan, dan penghapusan data Siswa, data Guru, serta
            pengaturan Lokasi &amp; Radius hanya diperbolehkan untuk
            Administrator.
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="px-5 py-2.5 rounded-xl bg-[#1E293B] text-white text-xs font-semibold"
          >
            Kembali ke Beranda
          </button>
        </div>
      </div>
    );
  }

  // State Lokasi & Jam Operasional Sekolah
  const [namaSekolah, setNamaSekolah] = useState(db.sekolah.nama_sekolah);
  const [alamatSekolah, setAlamatSekolah] = useState(db.sekolah.alamat);
  const [lat, setLat] = useState(String(db.sekolah.latitude));
  const [lng, setLng] = useState(String(db.sekolah.longitude));
  const [radius, setRadius] = useState(String(db.sekolah.radius_meter));
  const [jamMasukSekolah, setJamMasukSekolah] = useState(
    db.sekolah.jam_masuk_sekolah || '07:00'
  );
  const [jamPulangSekolah, setJamPulangSekolah] = useState(
    db.sekolah.jam_pulang_sekolah || '15:00'
  );
  const [gpsStatus, setGpsStatus] = useState<{
    ok: boolean;
    msg: string;
  } | null>(null);

  // State Kehadiran Mingguan Guru
  const [weekAnchor, setWeekAnchor] = useState(todayIso());
  const [hariKerjaDraft, setHariKerjaDraft] = useState<Record<number, DayName[]>>({});
  const [weeklyStatusDraft, setWeeklyStatusDraft] = useState<
    Record<string, AttendanceStatus | ''>
  >({});
  const [weeklyKetDraft, setWeeklyKetDraft] = useState<Record<string, string>>({});

  const getWeekDates = (anchorIso: string): Array<{ tanggal: string; hari: DayName; label: string }> => {
    const base = new Date(`${anchorIso || todayIso()}T00:00:00`);
    const dayIdx = base.getDay(); // 0=Minggu, 1=Senin...
    const diffToMon = dayIdx === 0 ? -6 : 1 - dayIdx;
    const monday = new Date(base);
    monday.setDate(base.getDate() + diffToMon);
    const list: Array<{ tanggal: string; hari: DayName; label: string }> = [];
    const dayNames: DayName[] = [
      'Senin',
      'Selasa',
      'Rabu',
      'Kamis',
      'Jumat',
      'Sabtu',
      'Minggu',
    ];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dt = String(d.getDate()).padStart(2, '0');
      list.push({
        tanggal: `${y}-${m}-${dt}`,
        hari: dayNames[i],
        label: `${dt}/${m}`,
      });
    }
    return list;
  };

  const weekDays = getWeekDates(weekAnchor);
  const activeTeachers = db.users.filter((u) => u.status_aktif);

  useEffect(() => {
    const nextHari: Record<number, DayName[]> = {};
    const nextStatus: Record<string, AttendanceStatus | ''> = {};
    const nextKet: Record<string, string> = {};
    activeTeachers.forEach((u) => {
      nextHari[u.id] =
        u.hari_kerja && u.hari_kerja.length > 0
          ? [...u.hari_kerja]
          : [...DEFAULT_HARI_KERJA];
      weekDays.forEach((wd) => {
        const key = `${u.id}_${wd.tanggal}`;
        const existing = db.absensiGuru.find(
          (a) => a.guru_id === u.id && a.tanggal === wd.tanggal
        );
        nextStatus[key] = existing ? existing.status : '';
        nextKet[key] = existing?.keterangan ?? '';
      });
    });
    setHariKerjaDraft(nextHari);
    setWeeklyStatusDraft(nextStatus);
    setWeeklyKetDraft(nextKet);
  }, [weekAnchor, db.users, db.absensiGuru]);

  // State Siswa
  const [filterKelasSiswa, setFilterKelasSiswa] = useState(0);
  const [editSiswaId, setEditSiswaId] = useState<number | undefined>();
  const [nis, setNis] = useState('');
  const [namaSiswa, setNamaSiswa] = useState('');
  const [kelasSiswa, setKelasSiswa] = useState<number>(db.kelas[0]?.id ?? 1);
  const [jkSiswa, setJkSiswa] = useState<Gender>('L');
  const [aktifSiswa, setAktifSiswa] = useState(true);
  const [pendingSiswaRows, setPendingSiswaRows] = useState<ImportedStudentRow[]>([]);
  const siswaFileRef = useRef<HTMLInputElement | null>(null);

  // State Guru
  const [editGuruId, setEditGuruId] = useState<number | undefined>();
  const [nip, setNip] = useState('');
  const [namaGuru, setNamaGuru] = useState('');
  const [noHp, setNoHp] = useState('');
  const [jabatan, setJabatan] = useState('');
  const [jkGuru, setJkGuru] = useState<Gender>('L');
  const [roleGuru, setRoleGuru] = useState<UserRole>('guru');
  const [pwGuru, setPwGuru] = useState('');
  const [aktifGuru, setAktifGuru] = useState(true);
  const [confirmDeleteGuruId, setConfirmDeleteGuruId] = useState<number | null>(
    null
  );
  const [pendingGuruRows, setPendingGuruRows] = useState<ImportedTeacherRow[]>([]);
  const guruFileRef = useRef<HTMLInputElement | null>(null);

  // State Kelas & Mapel
  const [newKelas, setNewKelas] = useState('');
  const [newWali, setNewWali] = useState(0);
  const [newKodeMapel, setNewKodeMapel] = useState('');
  const [newNamaMapel, setNewNamaMapel] = useState('');

  // State Konfirmasi Hapus Semua Data
  const [konfSiswa, setKonfSiswa] = useState('');
  const [konfGuru, setKonfGuru] = useState('');
  const [konfTransaksi, setKonfTransaksi] = useState('');
  const [konfTotal, setKonfTotal] = useState('');

  // State Backup & Restore
  const [restoreKonf, setRestoreKonf] = useState('');
  const [pendingRestoreDb, setPendingRestoreDb] = useState<AppDatabase | null>(
    null
  );
  const [restoreFileName, setRestoreFileName] = useState('');
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const backupFileRef = useRef<HTMLInputElement | null>(null);

  // State Sinkronisasi Google Sheets (GAS Web App URL) - di dalam Backup Data & terkunci password
  const [gsUnlocked, setGsUnlocked] = useState(false);
  const [gsPassInput, setGsPassInput] = useState('');
  const [showGsPass, setShowGsPass] = useState(false);
  const [gsPassError, setGsPassError] = useState<string | null>(null);
  const [gsUrl, setGsUrl] = useState(sheetsConfig.webAppUrl);
  const [gsKey, setGsKey] = useState(sheetsConfig.syncKey);
  const [gsAutoPull, setGsAutoPull] = useState(sheetsConfig.autoPullOnOpen);
  const [gsAutoPush, setGsAutoPush] = useState(sheetsConfig.autoSyncOnChange);
  const [copiedGasCode, setCopiedGasCode] = useState(false);

  useEffect(() => {
    setGsUrl(sheetsConfig.webAppUrl);
    setGsKey(sheetsConfig.syncKey);
    setGsAutoPull(sheetsConfig.autoPullOnOpen);
    setGsAutoPush(sheetsConfig.autoSyncOnChange);
  }, [
    sheetsConfig.webAppUrl,
    sheetsConfig.syncKey,
    sheetsConfig.autoPullOnOpen,
    sheetsConfig.autoSyncOnChange,
  ]);

  useEffect(() => {
    if (activeTab !== 'backup') {
      setGsUnlocked(false);
      setGsPassInput('');
      setGsPassError(null);
      setShowGsPass(false);
    }
  }, [activeTab]);

  const handleUnlockGoogleSheets = async (e: React.FormEvent) => {
    e.preventDefault();
    setGsPassError(null);
    const ok = await verifySyncConfirmPassword(gsPassInput.trim());
    if (!ok) {
      setGsPassError(
        'Password konfirmasi salah. Akses Google Sheets Sync ditolak.'
      );
      return;
    }
    setGsPassInput('');
    setShowGsPass(false);
    setGsUnlocked(true);
  };

  const handleLockGoogleSheets = () => {
    setGsUnlocked(false);
    setGsPassInput('');
    setGsPassError(null);
    setShowGsPass(false);
  };

  const handleCopyGasScript = async () => {
    try {
      await navigator.clipboard.writeText(GAS_SHEETS_SYNC_SCRIPT);
      setCopiedGasCode(true);
      window.setTimeout(() => setCopiedGasCode(false), 2500);
    } catch {
      // Fallback jika clipboard API dibatasi iframe
      const textarea = document.createElement('textarea');
      textarea.value = GAS_SHEETS_SYNC_SCRIPT;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedGasCode(true);
      window.setTimeout(() => setCopiedGasCode(false), 2500);
    }
  };

  const handleDownloadGasScript = () => {
    const blob = new Blob([GAS_SHEETS_SYNC_SCRIPT], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SheetsSyncEndpoint.gs';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const ambilLokasi = () => {
    if (!navigator.geolocation) {
      setGpsStatus({
        ok: false,
        msg: 'Browser tidak mendukung Geolocation GPS.',
      });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(7));
        setLng(pos.coords.longitude.toFixed(7));
        setGpsStatus({
          ok: true,
          msg: `Koordinat berhasil diambil (${pos.coords.latitude.toFixed(
            6
          )}, ${pos.coords.longitude.toFixed(6)}).`,
        });
      },
      () => {
        setGpsStatus({
          ok: false,
          msg: 'Gagal membaca GPS perangkat. Pastikan izin lokasi aktif.',
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Excel Handlers: Siswa
  const handleExportSiswa = () => {
    const rows = db.siswa.map((s) => ({
      NIS: s.nis,
      'Nama Siswa': s.nama_siswa,
      Kelas: db.kelas.find((k) => k.id === s.kelas_id)?.nama_kelas ?? '-',
      'Jenis Kelamin': s.jenis_kelamin,
      'Status Aktif': s.status_aktif ? 'Aktif' : 'Non-Aktif',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 14 }, { wch: 28 }, { wch: 12 }, { wch: 16 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Siswa');
    XLSX.writeFile(wb, 'data_siswa_per_kolom.xlsx');
  };

  const handleDownloadTemplateSiswa = () => {
    const sample = [
      {
        NIS: '2025101',
        'Nama Siswa': 'Contoh Siswa Pertama',
        Kelas: 'VII-A',
        'Jenis Kelamin': 'L',
        'Status Aktif': 'Aktif',
      },
      {
        NIS: '2025102',
        'Nama Siswa': 'Contoh Siswa Kedua',
        Kelas: 'VII-B',
        'Jenis Kelamin': 'P',
        'Status Aktif': 'Aktif',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    ws['!cols'] = [{ wch: 14 }, { wch: 28 }, { wch: 12 }, { wch: 16 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template Siswa');
    XLSX.writeFile(wb, 'template_import_siswa.xlsx');
  };

  const handleReadSiswaExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const data = ev.target?.result;
      if (!(data instanceof ArrayBuffer)) return;
      const wb = XLSX.read(new Uint8Array(data), { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
      });
      const parsed: ImportedStudentRow[] = raw
        .map((r) => {
          const jkStr = pickColumn(r, [
            'jenis kelamin',
            'jenis_kelamin',
            'jk',
            'kelamin',
          ]).toUpperCase();
          const stStr = pickColumn(r, [
            'status aktif',
            'status_aktif',
            'status',
          ]).toLowerCase();
          return {
            nis: pickColumn(r, ['nis']),
            nama_siswa: pickColumn(r, ['nama siswa', 'nama_siswa', 'nama']),
            kelas: pickColumn(r, ['kelas', 'nama kelas', 'nama_kelas']),
            jenis_kelamin: (jkStr === 'P' || jkStr.startsWith('PEREMPUAN')
              ? 'P'
              : 'L') as Gender,
            status_aktif: !['0', 'non-aktif', 'nonaktif', 'tidak', 'false'].includes(
              stStr
            ),
          };
        })
        .filter((x) => x.nis !== '' && x.nama_siswa !== '' && x.kelas !== '');
      setPendingSiswaRows(parsed);
    };
    reader.readAsArrayBuffer(file);
  };

  // Excel Handlers: Guru
  const handleExportGuru = () => {
    const rows = db.users.map((u) => ({
      NIP: u.nip,
      'Nama Lengkap': u.nama_lengkap,
      'No HP': u.no_hp,
      'Jenis Kelamin': u.jenis_kelamin,
      Jabatan: u.jabatan,
      Role: u.role,
      'Status Aktif': u.status_aktif ? 'Aktif' : 'Non-Aktif',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 22 },
      { wch: 28 },
      { wch: 16 },
      { wch: 14 },
      { wch: 24 },
      { wch: 10 },
      { wch: 14 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Guru');
    XLSX.writeFile(wb, 'data_guru_per_kolom.xlsx');
  };

  const handleDownloadTemplateGuru = () => {
    const sample = [
      {
        NIP: '199001012022011001',
        'Nama Lengkap': 'Ahmad Hidayat, S.Pd',
        'No HP': '081299990001',
        'Jenis Kelamin': 'L',
        Jabatan: 'Guru Bahasa Daerah',
        Role: 'guru',
        Password: '123456',
        'Status Aktif': 'Aktif',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    ws['!cols'] = [
      { wch: 22 },
      { wch: 28 },
      { wch: 16 },
      { wch: 14 },
      { wch: 24 },
      { wch: 10 },
      { wch: 14 },
      { wch: 14 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template Guru');
    XLSX.writeFile(wb, 'template_import_guru.xlsx');
  };

  const handleReadGuruExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const data = ev.target?.result;
      if (!(data instanceof ArrayBuffer)) return;
      const wb = XLSX.read(new Uint8Array(data), { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
      });
      const parsed: ImportedTeacherRow[] = raw
        .map((r) => {
          const jkStr = pickColumn(r, [
            'jenis kelamin',
            'jenis_kelamin',
            'jk',
            'kelamin',
          ]).toUpperCase();
          const roleStr = pickColumn(r, ['role', 'peran']).toLowerCase();
          const stStr = pickColumn(r, [
            'status aktif',
            'status_aktif',
            'status',
          ]).toLowerCase();
          return {
            nip: pickColumn(r, ['nip']),
            nama_lengkap: pickColumn(r, [
              'nama lengkap',
              'nama_lengkap',
              'nama guru',
              'nama',
            ]),
            no_hp: pickColumn(r, ['no hp', 'no. hp', 'no_hp', 'hp', 'telepon']),
            jenis_kelamin: (jkStr === 'P' || jkStr.startsWith('PEREMPUAN')
              ? 'P'
              : 'L') as Gender,
            jabatan: pickColumn(r, ['jabatan']) || 'Guru Mata Pelajaran',
            role: (roleStr === 'admin' || roleStr === 'administrator'
              ? 'admin'
              : 'guru') as UserRole,
            password: pickColumn(r, ['password', 'kata sandi']) || '123456',
            status_aktif: !['0', 'non-aktif', 'nonaktif', 'tidak', 'false'].includes(
              stStr
            ),
          };
        })
        .filter((x) => x.nip !== '' && x.nama_lengkap !== '' && x.no_hp !== '');
      setPendingGuruRows(parsed);
    };
    reader.readAsArrayBuffer(file);
  };

  const handleDownloadBackupJson = () => {
    const payload = {
      app: 'Sistem Informasi Absensi Guru & Jurnal Mengajar',
      version: '2.0',
      exported_at: new Date().toISOString(),
      exported_by: user.nama_lengkap,
      data: db,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_absensi_jurnal_${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadBackupExcel = () => {
    const wb = XLSX.utils.book_new();
    const appendSheet = (name: string, rows: unknown[]) => {
      const safeRows = rows.length > 0 ? rows : [{ Keterangan: 'Kosong' }];
      const ws = XLSX.utils.json_to_sheet(safeRows);
      XLSX.utils.book_append_sheet(wb, ws, name);
    };
    appendSheet('Sekolah', [db.sekolah]);
    appendSheet(
      'Pengguna',
      db.users.map(({ password: _pw, ...rest }) => rest)
    );
    appendSheet('Kelas', db.kelas);
    appendSheet('Mapel', db.mapel);
    appendSheet('Siswa', db.siswa);
    appendSheet('Jadwal', db.jadwal);
    appendSheet('AbsensiGuru', db.absensiGuru);
    appendSheet('Jurnal', db.jurnal);
    appendSheet('AbsensiSiswa', db.absensiSiswa);
    appendSheet('Penilaian', db.penilaian);
    appendSheet('KategoriNilai', db.kategoriPenilaian);
    XLSX.writeFile(
      wb,
      `backup_lengkap_absensi_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const handleReadRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setRestoreError(null);
    setPendingRestoreDb(null);
    if (!file) {
      setRestoreFileName('');
      return;
    }
    setRestoreFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = String(ev.target?.result || '');
        const parsed = JSON.parse(text) as
          | { data?: Partial<AppDatabase> }
          | Partial<AppDatabase>;
        const candidate =
          parsed && typeof parsed === 'object' && 'data' in parsed && parsed.data
            ? parsed.data
            : (parsed as Partial<AppDatabase>);
        if (
          !candidate ||
          !candidate.sekolah ||
          !Array.isArray(candidate.users) ||
          candidate.users.length === 0
        ) {
          setRestoreError(
            'Struktur file JSON tidak valid. Pastikan berasal dari menu Backup Aplikasi.'
          );
          return;
        }
        setPendingRestoreDb(candidate as AppDatabase);
      } catch {
        setRestoreError('Gagal membaca file JSON backup.');
      }
    };
    reader.readAsText(file);
  };

  const tabItems: Array<{ key: AdminTab; label: string }> = [
    { key: 'lokasi', label: 'Lokasi, Radius & Jam' },
    { key: 'siswa', label: 'Data Siswa' },
    { key: 'guru', label: 'Data Guru' },
    { key: 'kehadiran_mingguan', label: 'Kehadiran Mingguan' },
    { key: 'kelas_mapel', label: 'Kelas & Mapel' },
    { key: 'backup', label: 'Backup Data' },
    { key: 'hapus_data', label: 'Hapus Semua Data' },
  ];

  const siswaFiltered =
    filterKelasSiswa > 0
      ? db.siswa.filter((s) => s.kelas_id === filterKelasSiswa)
      : db.siswa;

  return (
    <div>
      <div className="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-400/20 text-amber-200 border border-amber-300/30">
              Khusus Administrator
            </span>
            <h1 className="text-xl md:text-2xl font-bold mt-1.5">
              Kelola Data Master &amp; Lokasi GPS
            </h1>
            <p className="text-xs md:text-sm text-slate-300 mt-0.5">
              Pengaturan koordinat radius sekolah, siswa (Import/Export Excel),
              guru (Import/Export Excel), kelas &amp; mapel
            </p>
          </div>
          <button
            type="button"
            onClick={onBackHome}
            className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-semibold text-white"
          >
            Kembali ke Beranda
          </button>
        </div>
      </div>

      <div className="px-4 md:px-8 -mt-4 space-y-5">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-1.5 flex overflow-x-auto gap-1.5 items-center">
          {tabItems.map((t) => {
            const isActive = activeTab === t.key;
            const activeCls =
              t.key === 'hapus_data'
                ? 'bg-red-600 text-white'
                : t.key === 'backup'
                ? 'bg-emerald-600 text-white'
                : 'bg-[#1E293B] dark:bg-blue-600 text-white';
            const idleCls =
              t.key === 'hapus_data'
                ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20'
                : t.key === 'backup'
                ? 'text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/20'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700';
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => onChangeTab(t.key)}
                className={`px-4 py-2.5 rounded-xl text-xs md:text-sm font-semibold whitespace-nowrap transition-colors ${
                  isActive ? activeCls : idleCls
                }`}
              >
                {t.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenJadwalSaya}
            className="ml-auto px-4 py-2.5 rounded-xl text-xs md:text-sm font-semibold whitespace-nowrap text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-700"
          >
            Jadwal Mengajar Mandiri &rarr;
          </button>
        </div>

        {/* TAB 1: LOKASI & RADIUS */}
        {activeTab === 'lokasi' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">Lokasi Aktif Saat Ini</h2>
                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 tabular-nums">
                  Radius {db.sekolah.radius_meter}m
                </span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600 space-y-2.5">
                <div className="text-sm font-bold">{db.sekolah.nama_sekolah}</div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {db.sekolah.alamat}
                </p>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-600 text-xs font-mono-tabular">
                  <div>
                    <span className="text-slate-400 block text-[10px]">
                      LATITUDE
                    </span>
                    <strong>{db.sekolah.latitude}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">
                      LONGITUDE
                    </span>
                    <strong>{db.sekolah.longitude}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">
                      JAM MASUK SEKOLAH
                    </span>
                    <strong>{db.sekolah.jam_masuk_sekolah || '07:00'} WIB</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">
                      JAM PULANG SEKOLAH
                    </span>
                    <strong>{db.sekolah.jam_pulang_sekolah || '15:00'} WIB</strong>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/40 text-xs text-blue-800 dark:text-blue-200 leading-relaxed">
                Seluruh guru hanya dapat melakukan absen masuk dan pulang apabila
                posisi GPS perangkat berada dalam jarak &le;{' '}
                <strong>{db.sekolah.radius_meter} meter</strong> dari titik
                koordinat di atas. Jam operasional standar:{' '}
                <strong>
                  {db.sekolah.jam_masuk_sekolah || '07:00'} &ndash;{' '}
                  {db.sekolah.jam_pulang_sekolah || '15:00'} WIB
                </strong>
                .
              </div>
            </div>

            <div className="lg:col-span-7 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="text-base font-bold">
                  Entri &amp; Pengaturan Lokasi Sekolah
                </h2>
                <button
                  type="button"
                  onClick={ambilLokasi}
                  className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-xs font-semibold flex items-center gap-1.5"
                >
                  <MapPin className="w-4 h-4" />
                  <span>Ambil Lokasi GPS Saat Ini</span>
                </button>
              </div>

              {gpsStatus && (
                <div
                  className={`mb-4 p-3 rounded-xl text-xs font-medium border ${
                    gpsStatus.ok
                      ? 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 text-emerald-700 dark:text-emerald-200'
                      : 'bg-red-50 dark:bg-red-900/30 border-red-200 text-red-700 dark:text-red-200'
                  }`}
                >
                  {gpsStatus.msg}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdateSekolah({
                    id: 1,
                    nama_sekolah: namaSekolah.trim(),
                    alamat: alamatSekolah.trim(),
                    latitude: Number(lat),
                    longitude: Number(lng),
                    radius_meter: Number(radius),
                    jam_masuk_sekolah: jamMasukSekolah || '07:00',
                    jam_pulang_sekolah: jamPulangSekolah || '15:00',
                  });
                }}
                className="space-y-4"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Nama Lokasi / Sekolah
                  </label>
                  <input
                    type="text"
                    required
                    value={namaSekolah}
                    onChange={(e) => setNamaSekolah(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Alamat Lengkap
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={alamatSekolah}
                    onChange={(e) => setAlamatSekolah(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      Latitude (-90 s.d. 90)
                    </label>
                    <input
                      type="number"
                      step="0.0000001"
                      min={-90}
                      max={90}
                      required
                      value={lat}
                      onChange={(e) => setLat(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      Longitude (-180 s.d. 180)
                    </label>
                    <input
                      type="number"
                      step="0.0000001"
                      min={-180}
                      max={180}
                      required
                      value={lng}
                      onChange={(e) => setLng(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono-tabular"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Radius Absensi (meter: 10 - 5000)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={5000}
                    required
                    value={radius}
                    onChange={(e) => setRadius(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono-tabular"
                  />
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <span className="text-[11px] text-slate-400">
                      Preset cepat:
                    </span>
                    {[50, 100, 150, 200].map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setRadius(String(p))}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-blue-100 text-xs font-mono-tabular font-semibold"
                      >
                        {p}m
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-700">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-blue-600" />
                      <span>Jam Masuk Sekolah (WIB)</span>
                    </label>
                    <input
                      type="time"
                      required
                      value={jamMasukSekolah}
                      onChange={(e) => setJamMasukSekolah(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      <span>Jam Pulang Sekolah (WIB)</span>
                    </label>
                    <input
                      type="time"
                      required
                      value={jamPulangSekolah}
                      onChange={(e) => setJamPulangSekolah(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono-tabular"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm"
                >
                  Simpan Lokasi, Radius &amp; Jam Sekolah
                </button>
              </form>
            </div>
          </div>
        )}

        {/* TAB 2: DATA SISWA (DENGAN IMPORT & EXPORT EXCEL PER KOLOM) */}
        {activeTab === 'siswa' && (
          <div className="space-y-5">
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-base font-bold">
                      Import &amp; Export Excel Data Siswa (Per Kolom)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Format kolom Excel:{' '}
                      <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
                        NIS | Nama Siswa | Kelas | Jenis Kelamin | Status Aktif
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadTemplateSiswa}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Template (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportSiswa}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Data Siswa (.xlsx)</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-700">
                <input
                  ref={siswaFileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleReadSiswaExcel}
                  className="flex-1 min-w-[220px] text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 dark:file:bg-blue-900/40 dark:file:text-blue-300"
                />
                {pendingSiswaRows.length > 0 && (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    {pendingSiswaRows.length} baris siswa siap diimport
                  </span>
                )}
                <button
                  type="button"
                  disabled={pendingSiswaRows.length === 0}
                  onClick={() => {
                    onImportSiswaExcel(pendingSiswaRows);
                    setPendingSiswaRows([]);
                    if (siswaFileRef.current) siswaFileRef.current.value = '';
                  }}
                  className="px-4 py-2 rounded-xl bg-[#1E293B] dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Proses Import Siswa</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-4 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 h-fit">
                <h2 className="text-base font-bold mb-4">
                  {editSiswaId ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
                </h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSaveSiswa(
                      {
                        nis: nis.trim(),
                        nama_siswa: namaSiswa.trim(),
                        kelas_id: kelasSiswa,
                        jenis_kelamin: jkSiswa,
                        status_aktif: aktifSiswa,
                      },
                      editSiswaId
                    );
                    setEditSiswaId(undefined);
                    setNis('');
                    setNamaSiswa('');
                  }}
                  className="space-y-3.5"
                >
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      NIS
                    </label>
                    <input
                      type="text"
                      required
                      value={nis}
                      onChange={(e) => setNis(e.target.value)}
                      placeholder="Contoh: 2025016"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Nama Siswa
                    </label>
                    <input
                      type="text"
                      required
                      value={namaSiswa}
                      onChange={(e) => setNamaSiswa(e.target.value)}
                      placeholder="Nama lengkap siswa"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Kelas
                    </label>
                    <select
                      value={kelasSiswa}
                      onChange={(e) => setKelasSiswa(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                    >
                      {db.kelas.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.nama_kelas}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Kelamin
                      </label>
                      <select
                        value={jkSiswa}
                        onChange={(e) => setJkSiswa(e.target.value as Gender)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                      >
                        <option value="L">Laki-laki (L)</option>
                        <option value="P">Perempuan (P)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Status
                      </label>
                      <select
                        value={aktifSiswa ? '1' : '0'}
                        onChange={(e) => setAktifSiswa(e.target.value === '1')}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                      >
                        <option value="1">Aktif</option>
                        <option value="0">Non-Aktif</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex gap-2 pt-1">
                    {editSiswaId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditSiswaId(undefined);
                          setNis('');
                          setNamaSiswa('');
                        }}
                        className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold"
                      >
                        Batal
                      </button>
                    )}
                    <button
                      type="submit"
                      className="flex-1 py-2.5 px-4 rounded-xl bg-[#1E293B] dark:bg-blue-600 text-white text-xs font-semibold"
                    >
                      {editSiswaId ? 'Perbarui Siswa' : 'Tambah Siswa'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="lg:col-span-8 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <h2 className="text-base font-bold">
                    Daftar Siswa ({siswaFiltered.length})
                  </h2>
                  <select
                    value={filterKelasSiswa}
                    onChange={(e) =>
                      setFilterKelasSiswa(Number(e.target.value))
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-xs"
                  >
                    <option value={0}>Semua Kelas</option>
                    {db.kelas.map((k) => (
                      <option key={k.id} value={k.id}>
                        Kelas {k.nama_kelas}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-700">
                  {siswaFiltered.map((s) => {
                    const kls = db.kelas.find((k) => k.id === s.kelas_id);
                    return (
                      <div
                        key={s.id}
                        className="py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-bold">
                            {s.nama_siswa}
                          </div>
                          <div className="text-xs text-slate-500 font-mono-tabular">
                            NIS {s.nis} &bull; Kelas {kls?.nama_kelas} &bull;{' '}
                            {s.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditSiswaId(s.id);
                              setNis(s.nis);
                              setNamaSiswa(s.nama_siswa);
                              setKelasSiswa(s.kelas_id);
                              setJkSiswa(s.jenis_kelamin);
                              setAktifSiswa(s.status_aktif);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-xs font-semibold"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSiswa(s.id)}
                            className="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-300 text-xs font-semibold"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: DATA GURU (DENGAN IMPORT & EXPORT EXCEL PER KOLOM) */}
        {activeTab === 'guru' && (
          <div className="space-y-5">
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-base font-bold">
                      Import &amp; Export Excel Data Guru (Per Kolom)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Format kolom Excel:{' '}
                      <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
                        NIP | Nama Lengkap | No HP | Jenis Kelamin | Jabatan |
                        Role | Password | Status Aktif
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadTemplateGuru}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Template (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportGuru}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Data Guru (.xlsx)</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-700">
                <input
                  ref={guruFileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleReadGuruExcel}
                  className="flex-1 min-w-[220px] text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 dark:file:bg-blue-900/40 dark:file:text-blue-300"
                />
                {pendingGuruRows.length > 0 && (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    {pendingGuruRows.length} baris guru siap diimport
                  </span>
                )}
                <button
                  type="button"
                  disabled={pendingGuruRows.length === 0}
                  onClick={() => {
                    onImportGuruExcel(pendingGuruRows);
                    setPendingGuruRows([]);
                    if (guruFileRef.current) guruFileRef.current.value = '';
                  }}
                  className="px-4 py-2 rounded-xl bg-[#1E293B] dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Proses Import Guru</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 h-fit">
                <h2 className="text-base font-bold mb-4">
                  {editGuruId
                    ? 'Edit Data Guru / Pengguna'
                    : 'Tambah Guru / Pengguna'}
                </h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSaveGuru(
                      {
                        nip: nip.trim(),
                        nama_lengkap: namaGuru.trim(),
                        no_hp: noHp.trim(),
                        jenis_kelamin: jkGuru,
                        jabatan: jabatan.trim(),
                        role: roleGuru,
                        password: pwGuru || undefined,
                        status_aktif: aktifGuru,
                      },
                      editGuruId
                    );
                    setEditGuruId(undefined);
                    setNip('');
                    setNamaGuru('');
                    setNoHp('');
                    setJabatan('');
                    setPwGuru('');
                  }}
                  className="space-y-3.5"
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        NIP
                      </label>
                      <input
                        type="text"
                        required
                        value={nip}
                        onChange={(e) => setNip(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        No. HP
                      </label>
                      <input
                        type="text"
                        required
                        value={noHp}
                        onChange={(e) => setNoHp(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono-tabular"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Nama Lengkap
                    </label>
                    <input
                      type="text"
                      required
                      value={namaGuru}
                      onChange={(e) => setNamaGuru(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Jabatan
                    </label>
                    <input
                      type="text"
                      required
                      value={jabatan}
                      onChange={(e) => setJabatan(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Kelamin
                      </label>
                      <select
                        value={jkGuru}
                        onChange={(e) => setJkGuru(e.target.value as Gender)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                      >
                        <option value="L">L</option>
                        <option value="P">P</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Role
                      </label>
                      <select
                        value={roleGuru}
                        onChange={(e) =>
                          setRoleGuru(e.target.value as UserRole)
                        }
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                      >
                        <option value="guru">Guru</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Status
                      </label>
                      <select
                        value={aktifGuru ? '1' : '0'}
                        onChange={(e) => setAktifGuru(e.target.value === '1')}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                      >
                        <option value="1">Aktif</option>
                        <option value="0">Non-Aktif</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {editGuruId
                        ? 'Reset Password (opsional)'
                        : 'Password Awal (min. 6 karakter)'}
                    </label>
                    <input
                      type="password"
                      required={!editGuruId}
                      minLength={6}
                      value={pwGuru}
                      onChange={(e) => setPwGuru(e.target.value)}
                      placeholder="******"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    {editGuruId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditGuruId(undefined);
                          setNip('');
                          setNamaGuru('');
                          setNoHp('');
                          setJabatan('');
                        }}
                        className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold"
                      >
                        Batal
                      </button>
                    )}
                    <button
                      type="submit"
                      className="flex-1 py-2.5 px-4 rounded-xl bg-[#1E293B] dark:bg-blue-600 text-white text-xs font-semibold"
                    >
                      {editGuruId ? 'Perbarui Pengguna' : 'Simpan Pengguna'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="lg:col-span-7 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
                <h2 className="text-base font-bold mb-4">
                  Daftar Guru &amp; Administrator ({db.users.length})
                </h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-700">
                  {db.users.map((u) => {
                    const isConfirming = confirmDeleteGuruId === u.id;
                    const jadwalCount = db.jadwal.filter(
                      (j) => j.guru_id === u.id
                    ).length;
                    const absenCount = db.absensiGuru.filter(
                      (a) => a.guru_id === u.id
                    ).length;
                    const jurnalCount = db.jurnal.filter(
                      (j) => j.guru_id === u.id
                    ).length;
                    const nilaiCount = db.penilaian.filter(
                      (p) => p.guru_id === u.id
                    ).length;
                    const waliCount = db.kelas.filter(
                      (k) => k.wali_kelas_id === u.id
                    ).length;
                    const relParts: string[] = [];
                    if (jadwalCount > 0) relParts.push(`${jadwalCount} jadwal`);
                    if (absenCount > 0) relParts.push(`${absenCount} absensi`);
                    if (jurnalCount > 0) relParts.push(`${jurnalCount} jurnal`);
                    if (nilaiCount > 0) relParts.push(`${nilaiCount} nilai`);
                    if (waliCount > 0) relParts.push(`wali ${waliCount} kelas`);

                    return (
                      <div key={u.id} className="py-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold">
                                {u.nama_lengkap}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  u.role === 'admin'
                                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                    : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                                }`}
                              >
                                {u.role === 'admin' ? 'Administrator' : 'Guru'}
                              </span>
                              {!u.status_aktif && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300">
                                  Non-Aktif
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {u.jabatan} &bull;{' '}
                              <span className="font-mono-tabular">
                                HP: {u.no_hp}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteGuruId(null);
                                setEditGuruId(u.id);
                                setNip(u.nip);
                                setNamaGuru(u.nama_lengkap);
                                setNoHp(u.no_hp);
                                setJabatan(u.jabatan);
                                setJkGuru(u.jenis_kelamin);
                                setRoleGuru(u.role);
                                setAktifGuru(u.status_aktif);
                              }}
                              className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-xs font-semibold"
                            >
                              Edit
                            </button>
                            {u.id !== user.id && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDeleteGuruId(
                                    isConfirming ? null : u.id
                                  )
                                }
                                className="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-900/40 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-700 dark:text-red-300 text-xs font-semibold"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                        </div>

                        {isConfirming && (
                          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/25 border border-red-200 dark:border-red-800/60 flex flex-wrap items-center justify-between gap-3">
                            <div className="text-xs text-red-800 dark:text-red-200">
                              <strong>Hapus {u.nama_lengkap}?</strong>{' '}
                              {relParts.length > 0
                                ? `Terkait ${relParts.join(', ')} juga akan ikut dibersihkan.`
                                : 'Akun pengguna akan dihapus permanen.'}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteGuruId(null)}
                                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteGuru(u.id);
                                  setConfirmDeleteGuruId(null);
                                  if (editGuruId === u.id) {
                                    setEditGuruId(undefined);
                                    setNip('');
                                    setNamaGuru('');
                                    setNoHp('');
                                    setJabatan('');
                                    setPwGuru('');
                                  }
                                }}
                                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap"
                              >
                                Ya, Hapus Permanen
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3B: KEHADIRAN MINGGUAN GURU (KHUSUS ADMINISTRATOR) */}
        {activeTab === 'kehadiran_mingguan' && (
          <div className="space-y-5">
            {/* Pengaturan Hari Kerja Mingguan per Guru */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Hari Wajib Hadir Mingguan &bull; Khusus Administrator</span>
                </span>
                <h2 className="text-base md:text-lg font-bold text-slate-900 dark:text-white mt-1.5">
                  Penentuan Hari Kerja Mingguan Guru
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tentukan hari kerja wajib setiap guru dalam satu minggu (Senin
                  s.d. Minggu).
                </p>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
                {activeTeachers.map((u) => {
                  const selectedDays =
                    hariKerjaDraft[u.id] ??
                    (u.hari_kerja && u.hari_kerja.length > 0
                      ? u.hari_kerja
                      : DEFAULT_HARI_KERJA);
                  return (
                    <div
                      key={u.id}
                      className="p-3.5 md:p-4 bg-white dark:bg-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {u.nama_lengkap}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {u.jabatan} &bull; {selectedDays.length} hari kerja/minggu
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ALL_DAYS.map((day) => {
                          const active = selectedDays.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() => {
                                setHariKerjaDraft((prev) => {
                                  const curr = prev[u.id] ?? selectedDays;
                                  const next = curr.includes(day)
                                    ? curr.filter((d) => d !== day)
                                    : [...curr, day];
                                  return { ...prev, [u.id]: next };
                                });
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                                active
                                  ? 'bg-blue-600 text-white border-blue-600'
                                  : 'bg-slate-50 dark:bg-slate-700/50 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {day.slice(0, 3)}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => onSaveHariKerjaGuru(u.id, selectedDays)}
                          className="ml-1 px-3 py-1.5 rounded-lg bg-[#1E293B] hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white text-[11px] font-semibold"
                        >
                          Simpan
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Matriks Penentuan Kehadiran Mingguan Guru */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base md:text-lg font-bold text-slate-900 dark:text-white">
                    Kelola Kehadiran Guru Per Minggu
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Periode:{' '}
                    <strong className="text-slate-700 dark:text-slate-200">
                      {formatIndonesianDate(weekDays[0].tanggal, true)}
                    </strong>{' '}
                    s.d.{' '}
                    <strong className="text-slate-700 dark:text-slate-200">
                      {formatIndonesianDate(weekDays[6].tanggal, true)}
                    </strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date(`${weekAnchor}T00:00:00`);
                      d.setDate(d.getDate() - 7);
                      setWeekAnchor(
                        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
                          2,
                          '0'
                        )}-${String(d.getDate()).padStart(2, '0')}`
                      );
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Minggu Lalu</span>
                  </button>
                  <input
                    type="date"
                    value={weekAnchor}
                    onChange={(e) => setWeekAnchor(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-xs font-mono-tabular"
                  />
                  <button
                    type="button"
                    onClick={() => setWeekAnchor(todayIso())}
                    className="px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-xs font-semibold"
                  >
                    Minggu Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date(`${weekAnchor}T00:00:00`);
                      d.setDate(d.getDate() + 7);
                      setWeekAnchor(
                        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
                          2,
                          '0'
                        )}-${String(d.getDate()).padStart(2, '0')}`
                      );
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <span>Minggu Depan</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Sel berwarna biru menandai hari wajib hadir guru sesuai
                  jadwal kerja mingguan.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setWeeklyStatusDraft((prev) => {
                      const next = { ...prev };
                      activeTeachers.forEach((u) => {
                        const hk =
                          hariKerjaDraft[u.id] ??
                          u.hari_kerja ??
                          DEFAULT_HARI_KERJA;
                        weekDays.forEach((wd) => {
                          const key = `${u.id}_${wd.tanggal}`;
                          if (hk.includes(wd.hari) && !next[key]) {
                            next[key] = 'Hadir';
                          }
                        });
                      });
                      return next;
                    });
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-xs font-semibold border border-emerald-200 dark:border-emerald-800/40"
                >
                  Isi Otomatis &quot;Hadir&quot; Sesuai Hari Kerja
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                      <th className="py-2.5 pr-3 min-w-[180px]">Nama Guru</th>
                      {weekDays.map((wd) => (
                        <th
                          key={wd.tanggal}
                          className="py-2.5 px-1.5 text-center min-w-[115px]"
                        >
                          <div className="font-bold text-slate-700 dark:text-slate-200">
                            {wd.hari}
                          </div>
                          <div className="text-[10px] font-mono-tabular text-slate-400">
                            {wd.label}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {activeTeachers.map((u) => {
                      const hk =
                        hariKerjaDraft[u.id] ??
                        u.hari_kerja ??
                        DEFAULT_HARI_KERJA;
                      return (
                        <tr key={u.id}>
                          <td className="py-3 pr-3 align-top">
                            <div className="font-bold text-slate-900 dark:text-white">
                              {u.nama_lengkap}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {u.jabatan}
                            </div>
                          </td>
                          {weekDays.map((wd) => {
                            const key = `${u.id}_${wd.tanggal}`;
                            const isWorkday = hk.includes(wd.hari);
                            const val = weeklyStatusDraft[key] ?? '';
                            return (
                              <td
                                key={key}
                                className={`py-2.5 px-1.5 align-top ${
                                  isWorkday
                                    ? 'bg-blue-50/40 dark:bg-blue-900/10'
                                    : 'bg-slate-50/60 dark:bg-slate-800/40'
                                }`}
                              >
                                <select
                                  value={val}
                                  onChange={(e) =>
                                    setWeeklyStatusDraft((prev) => ({
                                      ...prev,
                                      [key]: e.target.value as
                                        | AttendanceStatus
                                        | '',
                                    }))
                                  }
                                  className={`w-full px-2 py-1.5 rounded-lg border text-[11px] font-semibold ${
                                    val === 'Hadir'
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                                      : val === 'Ijin' || val === 'Dinas Luar'
                                      ? 'border-blue-300 bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                                      : val === 'Sakit'
                                      ? 'border-amber-300 bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                                      : val === 'Alfa'
                                      ? 'border-red-300 bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                                      : 'border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-500'
                                  }`}
                                >
                                  <option value="">
                                    {isWorkday ? '-- Belum --' : '-- Libur --'}
                                  </option>
                                  <option value="Hadir">Hadir</option>
                                  <option value="Ijin">Ijin</option>
                                  <option value="Sakit">Sakit</option>
                                  <option value="Dinas Luar">Dinas Luar</option>
                                  <option value="Alfa">Alfa</option>
                                </select>
                                {val && val !== 'Hadir' && (
                                  <input
                                    type="text"
                                    value={weeklyKetDraft[key] ?? ''}
                                    onChange={(e) =>
                                      setWeeklyKetDraft((prev) => ({
                                        ...prev,
                                        [key]: e.target.value,
                                      }))
                                    }
                                    placeholder="Keterangan..."
                                    className="mt-1 w-full px-2 py-1 rounded-md border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-[10px]"
                                  />
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const updates: Array<{
                      guru_id: number;
                      tanggal: string;
                      status: AttendanceStatus | 'Hapus';
                      keterangan: string;
                    }> = [];
                    activeTeachers.forEach((u) => {
                      weekDays.forEach((wd) => {
                        const key = `${u.id}_${wd.tanggal}`;
                        const statusVal = weeklyStatusDraft[key] ?? '';
                        const existing = db.absensiGuru.find(
                          (a) => a.guru_id === u.id && a.tanggal === wd.tanggal
                        );
                        if (!statusVal) {
                          if (existing) {
                            updates.push({
                              guru_id: u.id,
                              tanggal: wd.tanggal,
                              status: 'Hapus',
                              keterangan: '',
                            });
                          }
                        } else {
                          updates.push({
                            guru_id: u.id,
                            tanggal: wd.tanggal,
                            status: statusVal,
                            keterangan: (weeklyKetDraft[key] ?? '').trim(),
                          });
                        }
                      });
                    });
                    if (updates.length > 0) {
                      onSaveWeeklyAttendance(updates);
                    }
                  }}
                  className="px-6 py-2.5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-colors"
                >
                  Simpan Kehadiran Minggu Ini
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: KELAS & MAPEL */}
        {activeTab === 'kelas_mapel' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
              <h2 className="text-base font-bold">Kelola Kelas</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newKelas.trim()) return;
                  onAddKelas(newKelas.trim(), newWali > 0 ? newWali : null);
                  setNewKelas('');
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
              >
                <input
                  type="text"
                  required
                  value={newKelas}
                  onChange={(e) => setNewKelas(e.target.value)}
                  placeholder="Nama Kelas (mis: VIII-B)"
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                />
                <select
                  value={newWali}
                  onChange={(e) => setNewWali(Number(e.target.value))}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                >
                  <option value={0}>-- Pilih Wali --</option>
                  {db.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nama_lengkap}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="py-2 px-4 rounded-xl bg-[#1E293B] dark:bg-blue-600 text-white text-xs font-semibold"
                >
                  Tambah Kelas
                </button>
              </form>
              <div className="divide-y divide-slate-100 dark:divide-slate-700">
                {db.kelas.map((k) => {
                  const wali = db.users.find((u) => u.id === k.wali_kelas_id);
                  return (
                    <div
                      key={k.id}
                      className="py-3 flex items-center justify-between"
                    >
                      <div>
                        <div className="text-sm font-bold">
                          Kelas {k.nama_kelas}
                        </div>
                        <div className="text-xs text-slate-500">
                          Wali: {wali?.nama_lengkap || '-'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteKelas(k.id)}
                        className="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-300 text-xs font-semibold"
                      >
                        Hapus
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
              <h2 className="text-base font-bold">Kelola Mata Pelajaran</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newKodeMapel.trim() || !newNamaMapel.trim()) return;
                  onAddMapel(
                    newKodeMapel.trim().toUpperCase(),
                    newNamaMapel.trim()
                  );
                  setNewKodeMapel('');
                  setNewNamaMapel('');
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
              >
                <input
                  type="text"
                  required
                  value={newKodeMapel}
                  onChange={(e) => setNewKodeMapel(e.target.value)}
                  placeholder="Kode (mis: PPKN)"
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono-tabular"
                />
                <input
                  type="text"
                  required
                  value={newNamaMapel}
                  onChange={(e) => setNewNamaMapel(e.target.value)}
                  placeholder="Nama Mapel"
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                />
                <button
                  type="submit"
                  className="py-2 px-4 rounded-xl bg-[#1E293B] dark:bg-blue-600 text-white text-xs font-semibold"
                >
                  Tambah Mapel
                </button>
              </form>
              <div className="divide-y divide-slate-100 dark:divide-slate-700">
                {db.mapel.map((m) => (
                  <div
                    key={m.id}
                    className="py-3 flex items-center justify-between"
                  >
                    <div>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-700 font-mono-tabular text-xs font-semibold mr-2">
                        {m.kode_mapel}
                      </span>
                      <span className="text-sm font-bold">{m.nama_mapel}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteMapel(m.id)}
                      className="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-300 text-xs font-semibold"
                    >
                      Hapus
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: BACKUP & RESTORE DATA (KHUSUS ADMINISTRATOR) */}
        {activeTab === 'backup' && (
          <div className="space-y-5">
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-emerald-200 dark:border-emerald-800/50 p-5 md:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 inline-flex items-center gap-1">
                    <HardDriveDownload className="w-3.5 h-3.5" />
                    <span>Cadangkan Basis Data &bull; Khusus Administrator</span>
                  </span>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-2">
                    Backup &amp; Pemulihan Data Sekolah
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    Unduh cadangan penuh seluruh tabel aplikasi dalam format JSON
                    (dapat direstore kembali) atau Multi-Sheet Excel (.xlsx) untuk
                    arsip administrasi sekolah.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[
                  { label: 'Pengguna / Guru', count: db.users.length },
                  { label: 'Siswa', count: db.siswa.length },
                  { label: 'Kelas & Mapel', count: db.kelas.length + db.mapel.length },
                  { label: 'Jadwal & Jurnal', count: db.jadwal.length + db.jurnal.length },
                  { label: 'Absen & Nilai', count: db.absensiGuru.length + db.penilaian.length },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200/80 dark:border-slate-700 text-center"
                  >
                    <div className="text-xl font-bold font-mono-tabular text-slate-900 dark:text-white">
                      {stat.count}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-900/15 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
                    <Database className="w-5 h-5" />
                    <h3 className="text-sm font-bold">
                      Backup Lengkap JSON (.json)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Mencadangkan seluruh data master, jadwal, absensi guru/siswa,
                    jurnal, penilaian, serta bobot persentase kategori nilai untuk
                    pemulihan utuh (Restore).
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadBackupJson}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Backup JSON (.json)</span>
                  </button>
                </div>

                <div className="p-4 rounded-2xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/50 dark:bg-blue-900/15 space-y-3">
                  <div className="flex items-center gap-2 text-blue-800 dark:text-blue-300">
                    <FileSpreadsheet className="w-5 h-5" />
                    <h3 className="text-sm font-bold">
                      Backup Excel Multi-Sheet (.xlsx)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Mengunduh buku kerja Excel berisi 11 sheet terpisah untuk
                    keperluan pelaporan, audit kepala sekolah, dan arsip tahunan.
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadBackupExcel}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Backup Excel (.xlsx)</span>
                  </button>
                </div>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!pendingRestoreDb || restoreKonf.trim().toUpperCase() !== 'PULIHKAN') {
                  return;
                }
                onRestoreBackup(pendingRestoreDb);
                setPendingRestoreDb(null);
                setRestoreFileName('');
                setRestoreKonf('');
                if (backupFileRef.current) backupFileRef.current.value = '';
              }}
              className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-amber-200 dark:border-amber-800/50 p-5 md:p-6 space-y-4"
            >
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Upload className="w-4 h-4 text-amber-600" />
                  <span>Restore / Pulihkan dari File Backup JSON</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Pilih file <span className="font-mono-tabular">.json</span> hasil
                  unduhan menu Backup di atas. Ketik kata{' '}
                  <strong className="text-amber-700 dark:text-amber-300">
                    PULIHKAN
                  </strong>{' '}
                  untuk mengganti data aktif dengan isi file cadangan.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
                <input
                  ref={backupFileRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleReadRestoreFile}
                  className="w-full text-xs file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-100 dark:file:bg-slate-700 file:text-slate-700 dark:file:text-slate-200"
                />
                <input
                  type="text"
                  value={restoreKonf}
                  onChange={(e) => setRestoreKonf(e.target.value)}
                  placeholder="Ketik PULIHKAN untuk konfirmasi"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-xs font-mono-tabular"
                />
              </div>

              {restoreError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                  {restoreError}
                </div>
              )}

              {pendingRestoreDb && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
                  File siap dipulihkan (<strong>{restoreFileName}</strong>):{' '}
                  {pendingRestoreDb.users?.length ?? 0} pengguna,{' '}
                  {pendingRestoreDb.siswa?.length ?? 0} siswa,{' '}
                  {pendingRestoreDb.jadwal?.length ?? 0} jadwal,{' '}
                  {pendingRestoreDb.penilaian?.length ?? 0} penilaian.
                </div>
              )}

              <button
                type="submit"
                disabled={
                  !pendingRestoreDb ||
                  restoreKonf.trim().toUpperCase() !== 'PULIHKAN'
                }
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-xs font-semibold transition-opacity"
              >
                Pulihkan Data dari Backup JSON
              </button>
            </form>

            {/* GOOGLE SHEETS SYNC (TERKUNCI PASSWORD KONFIRMASI DI DALAM MENU BACKUP DATA) */}
            {!gsUnlocked ? (
              <form
                onSubmit={handleUnlockGoogleSheets}
                className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-sky-200 dark:border-sky-800/50 p-5 md:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300 inline-flex items-center gap-1">
                      <Cloud className="w-3.5 h-3.5" />
                      <span>Google Sheets Sync &bull; Dilindungi Password</span>
                    </span>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-2 flex items-center gap-2">
                      <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>Akses Google Sheets Sync</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
                      Masukkan password konfirmasi untuk membuka pengaturan Web App
                      URL Google Sheets (<span className="font-mono-tabular">doGet</span>{' '}
                      / <span className="font-mono-tabular">doPost</span>), tombol
                      sinkronisasi, serta kode lengkap Google Apps Script.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 shrink-0">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Terkunci</span>
                  </span>
                </div>

                {gsPassError && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                    {gsPassError}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <input
                      type={showGsPass ? 'text' : 'password'}
                      required
                      value={gsPassInput}
                      onChange={(e) => setGsPassInput(e.target.value)}
                      placeholder="Masukkan password konfirmasi Google Sheets Sync"
                      className="w-full px-3.5 py-2.5 pr-11 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/60 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGsPass((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      aria-label="Tampilkan password Google Sheets Sync"
                    >
                      {showGsPass ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Buka Google Sheets Sync</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-5">
                <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-sky-200 dark:border-sky-800/50 p-5 md:p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300 inline-flex items-center gap-1">
                        <Cloud className="w-3.5 h-3.5" />
                        <span>Google Apps Script JSON &bull; Sinkronisasi Langsung</span>
                      </span>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-2">
                        Integrasi Sumber Data Google Sheets
                      </h2>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-3xl">
                        Hubungkan aplikasi langsung ke Google Sheets melalui Web App
                        URL Google Apps Script (<span className="font-mono-tabular">doGet</span>{' '}
                        &amp; <span className="font-mono-tabular">doPost</span>). Setiap
                        perubahan absensi, jurnal, nilai, maupun data master dapat
                        disinkronkan dua arah antar perangkat.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {sheetsConfig.webAppUrl && sheetsConfig.spreadsheetUrl && (
                        <a
                          href={sheetsConfig.spreadsheetUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <span>Buka Spreadsheet</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={handleLockGoogleSheets}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Kunci Akses</span>
                      </button>
                    </div>
                  </div>

                  {/* Status Koneksi */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200/80 dark:border-slate-700">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Status Koneksi
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white mt-1 truncate">
                        {sheetsConfig.webAppUrl
                          ? sheetsConfig.spreadsheetName || 'Terhubung ke Google Sheets'
                          : 'Belum Terhubung (Mode Lokal)'}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200/80 dark:border-slate-700">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Sinkronisasi Terakhir
                      </div>
                      <div className="text-sm font-bold font-mono-tabular text-slate-900 dark:text-white mt-1">
                        {sheetsConfig.lastSyncAt
                          ? `${new Date(sheetsConfig.lastSyncAt).toLocaleString('id-ID')} (${
                              sheetsConfig.lastSyncDirection === 'push' ? 'Push' : 'Pull'
                            })`
                          : 'Belum pernah'}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200/80 dark:border-slate-700">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Mode Sinkronisasi Otomatis
                      </div>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1">
                        Pull saat buka: {gsAutoPull ? 'Aktif' : 'Nonaktif'} &middot; Push
                        otomatis: {gsAutoPush ? 'Aktif' : 'Nonaktif'}
                      </div>
                    </div>
                  </div>

                  {sheetsConfig.lastSyncError && (
                    <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                      <strong>Catatan Sinkronisasi Terakhir:</strong>{' '}
                      {sheetsConfig.lastSyncError}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onSaveSheetsConfig({
                        webAppUrl: gsUrl.trim(),
                        syncKey: gsKey.trim(),
                        autoPullOnOpen: gsAutoPull,
                        autoSyncOnChange: gsAutoPush,
                      });
                    }}
                    className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-700"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="md:col-span-2">
                        <label
                          htmlFor="admin-gs-url"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                        >
                          Google Apps Script Web App URL (akhiran /exec)
                        </label>
                        <input
                          id="admin-gs-url"
                          type="url"
                          value={gsUrl}
                          onChange={(e) => setGsUrl(e.target.value)}
                          placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/60 text-xs font-mono-tabular text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="admin-gs-key"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                        >
                          Kunci Sinkronisasi / SYNC_SECRET (Opsional)
                        </label>
                        <input
                          id="admin-gs-key"
                          type="password"
                          value={gsKey}
                          onChange={(e) => setGsKey(e.target.value)}
                          placeholder="Kosongkan jika SYNC_SECRET = ''"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/60 text-xs font-mono-tabular text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-5">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={gsAutoPull}
                          onChange={(e) => setGsAutoPull(e.target.checked)}
                          className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                        />
                        <span>Tarik data otomatis (Auto-Pull) saat aplikasi dibuka</span>
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={gsAutoPush}
                          onChange={(e) => setGsAutoPush(e.target.checked)}
                          className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                        />
                        <span>
                          Kirim perubahan otomatis (Auto-Push) ke Google Sheets saat data
                          diubah
                        </span>
                      </label>
                    </div>

                    <div className="flex flex-wrap gap-2.5 pt-1">
                      <button
                        type="submit"
                        disabled={sheetsBusy}
                        className="px-4 py-2.5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
                      >
                        Simpan Pengaturan
                      </button>
                      <button
                        type="button"
                        disabled={sheetsBusy || !gsUrl.trim()}
                        onClick={() => onTestSheetsConnection(gsUrl.trim(), gsKey.trim())}
                        className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 hover:bg-slate-50 dark:hover:bg-slate-600 disabled:opacity-50 text-slate-800 dark:text-white text-xs font-semibold whitespace-nowrap"
                      >
                        Uji Koneksi (?action=ping)
                      </button>
                      <button
                        type="button"
                        disabled={sheetsBusy || !gsUrl.trim()}
                        onClick={() => onPullFromSheets(gsUrl.trim(), gsKey.trim())}
                        className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${sheetsBusy ? 'animate-spin' : ''}`}
                        />
                        <span>Tarik dari Sheets (Pull)</span>
                      </button>
                      <button
                        type="button"
                        disabled={sheetsBusy || !gsUrl.trim()}
                        onClick={() => onPushToSheets(gsUrl.trim(), gsKey.trim())}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Kirim ke Sheets (Push)</span>
                      </button>
                      {sheetsConfig.webAppUrl && (
                        <button
                          type="button"
                          disabled={sheetsBusy}
                          onClick={onDisconnectSheets}
                          className="px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-900/30 dark:hover:bg-red-900/50 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Unlink className="w-3.5 h-3.5" />
                          <span>Putuskan Koneksi</span>
                        </button>
                      )}
                    </div>
                  </form>
                </div>

                {/* Panduan + Kode Lengkap Google Apps Script */}
                <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 p-5 md:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Kode Lengkap Google Apps Script (doGet / doPost Endpoint JSON)
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Tempel seluruh skrip di bawah ini ke Google Sheets &rarr;
                        Ekstensi &rarr; Apps Script, lalu Deploy sebagai Web App.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleCopyGasScript}
                        className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {copiedGasCode ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedGasCode ? 'Kode Disalin!' : 'Salin Kode'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadGasScript}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 hover:bg-slate-50 dark:hover:bg-slate-600 text-slate-800 dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download .gs</span>
                      </button>
                    </div>
                  </div>

                  <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                    <li className="p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200/70 dark:border-slate-700">
                      <strong className="block text-slate-900 dark:text-white mb-0.5">
                        1. Buat Google Sheets
                      </strong>
                      Buka spreadsheet kosong baru (sheet 11 tabel dibuat otomatis saat
                      sinkronisasi pertama).
                    </li>
                    <li className="p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200/70 dark:border-slate-700">
                      <strong className="block text-slate-900 dark:text-white mb-0.5">
                        2. Buka Apps Script
                      </strong>
                      Klik menu <strong>Ekstensi &rarr; Apps Script</strong>, hapus kode
                      bawaan, lalu tempel kode ini &amp; Simpan.
                    </li>
                    <li className="p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200/70 dark:border-slate-700">
                      <strong className="block text-slate-900 dark:text-white mb-0.5">
                        3. Deploy Web App
                      </strong>
                      Klik <strong>Deploy &rarr; New deployment &rarr; Web app</strong>. Set{' '}
                      <em>Execute as: Me</em> &amp; <em>Who has access: Anyone</em>.
                    </li>
                    <li className="p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200/70 dark:border-slate-700">
                      <strong className="block text-slate-900 dark:text-white mb-0.5">
                        4. Tempel URL /exec
                      </strong>
                      Salin URL Web App (<span className="font-mono-tabular">/exec</span>),
                      tempel di atas, lalu klik <strong>Kirim ke Sheets</strong> atau{' '}
                      <strong>Tarik dari Sheets</strong>.
                    </li>
                  </ol>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-900 text-slate-100 overflow-hidden">
                    <pre className="p-4 text-[11px] leading-relaxed overflow-auto max-h-96 font-mono-tabular">
                      <code>{GAS_SHEETS_SYNC_SCRIPT}</code>
                    </pre>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 7: HAPUS SEMUA DATA (KHUSUS ADMINISTRATOR) */}
        {activeTab === 'hapus_data' && (
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-red-200 dark:border-red-900/50 p-5 md:p-6 space-y-5">
            <div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300 inline-flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Zona Berbahaya &bull; Khusus Administrator</span>
              </span>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-2">
                Hapus Semua Data
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Tindakan penghapusan massal bersifat permanen dan tidak dapat
                dibatalkan. Ketik kata <strong>HAPUS</strong> pada kolom
                konfirmasi sebelum menekan tombol eksekusi.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (konfSiswa.trim().toUpperCase() !== 'HAPUS') return;
                  onBulkDeleteData('siswa');
                  setKonfSiswa('');
                }}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-700/30 space-y-3"
              >
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Hapus Semua Data Siswa
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Menghapus seluruh data siswa ({db.siswa.length} siswa)
                    beserta absensi &amp; nilai siswa terkait.
                  </p>
                </div>
                <input
                  type="text"
                  required
                  value={konfSiswa}
                  onChange={(e) => setKonfSiswa(e.target.value)}
                  placeholder="Ketik HAPUS untuk konfirmasi"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-mono-tabular"
                />
                <button
                  type="submit"
                  disabled={konfSiswa.trim().toUpperCase() !== 'HAPUS'}
                  className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-semibold transition-opacity"
                >
                  Hapus Semua Siswa
                </button>
              </form>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (konfGuru.trim().toUpperCase() !== 'HAPUS') return;
                  onBulkDeleteData('guru');
                  setKonfGuru('');
                }}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-700/30 space-y-3"
              >
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Hapus Semua Data Guru
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Menghapus seluruh akun guru/pengguna lain selain akun
                    Administrator Anda yang sedang login.
                  </p>
                </div>
                <input
                  type="text"
                  required
                  value={konfGuru}
                  onChange={(e) => setKonfGuru(e.target.value)}
                  placeholder="Ketik HAPUS untuk konfirmasi"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-mono-tabular"
                />
                <button
                  type="submit"
                  disabled={konfGuru.trim().toUpperCase() !== 'HAPUS'}
                  className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-semibold transition-opacity"
                >
                  Hapus Semua Guru
                </button>
              </form>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (konfTransaksi.trim().toUpperCase() !== 'HAPUS') return;
                  onBulkDeleteData('transaksi');
                  setKonfTransaksi('');
                }}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-700/30 space-y-3"
              >
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Hapus Semua Absensi, Jurnal &amp; Nilai
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Mengosongkan riwayat absensi guru, jurnal mengajar, absensi
                    siswa &amp; penilaian (data master tetap utuh).
                  </p>
                </div>
                <input
                  type="text"
                  required
                  value={konfTransaksi}
                  onChange={(e) => setKonfTransaksi(e.target.value)}
                  placeholder="Ketik HAPUS untuk konfirmasi"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-mono-tabular"
                />
                <button
                  type="submit"
                  disabled={konfTransaksi.trim().toUpperCase() !== 'HAPUS'}
                  className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-semibold transition-opacity"
                >
                  Kosongkan Riwayat Transaksi
                </button>
              </form>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (konfTotal.trim().toUpperCase() !== 'HAPUS') return;
                  onBulkDeleteData('semua');
                  setKonfTotal('');
                }}
                className="p-4 rounded-2xl border-2 border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-900/20 space-y-3"
              >
                <div>
                  <h3 className="text-sm font-bold text-red-700 dark:text-red-300">
                    Hapus Semua Data (Reset Total)
                  </h3>
                  <p className="text-xs text-red-600 dark:text-red-300/90 mt-0.5">
                    Menghapus seluruh Siswa, Guru (selain akun Anda), Kelas,
                    Mapel, Jadwal, Absensi, Jurnal &amp; Nilai. Lokasi sekolah
                    tetap dipertahankan.
                  </p>
                </div>
                <input
                  type="text"
                  required
                  value={konfTotal}
                  onChange={(e) => setKonfTotal(e.target.value)}
                  placeholder="Ketik HAPUS untuk Reset Total"
                  className="w-full px-3 py-2 rounded-xl border border-red-300 dark:border-red-700 bg-white dark:bg-slate-800 text-xs font-mono-tabular"
                />
                <button
                  type="submit"
                  disabled={konfTotal.trim().toUpperCase() !== 'HAPUS'}
                  className="w-full py-2.5 rounded-xl bg-red-700 hover:bg-red-800 disabled:opacity-40 text-white text-xs font-bold transition-opacity"
                >
                  Hapus Semua Data Sekarang
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
