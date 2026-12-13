import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileBarChart2,
  FileSpreadsheet,
  GraduationCap,
  HardDriveDownload,
  Info,
  Lock,
  LogOut,
  Map,
  MapPin,
  Moon,
  Palette,
  PieChart,
  School,
  Smile,
  Sun,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  AdminTab,
  AppDatabase,
  PageRoute,
  StudentAttendanceCode,
  TeachingStatus,
  ThemeId,
  UserAccount,
} from '../types/app';
import {
  formatIndonesianDate,
  getIndonesianDayName,
  getInitials,
  haversineDistanceMeters,
  todayIso,
} from '../data/seedData';
import { AdminAttendanceTrendChart } from './AdminAttendanceTrendChart';
import { ThemePickerContent } from './ThemePickerModal';

/* -------------------------------------------------------------------------- */
/* 1. HALAMAN BERANDA                                                         */
/* -------------------------------------------------------------------------- */
interface HomePageProps {
  db: AppDatabase;
  user: UserAccount;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenThemeModal: () => void;
  onNavigate: (route: PageRoute, adminTab?: AdminTab, jadwalId?: number) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  db,
  user,
  darkMode,
  onToggleDarkMode,
  onOpenThemeModal,
  onNavigate,
}) => {
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('id-ID', { hour12: false })
  );
  const [dismissReminder, setDismissReminder] = useState(false);
  const [adminModal, setAdminModal] = useState<{
    title: string;
    desc: string;
  } | null>(null);

  useEffect(() => {
    const id = setInterval(() => {
      setClock(new Date().toLocaleTimeString('id-ID', { hour12: false }));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const today = todayIso();
  const hariIni = getIndonesianDayName(today);
  const isAdmin = user.role === 'admin';
  const nowObj = new Date();
  const nowHm = `${String(nowObj.getHours()).padStart(2, '0')}:${String(
    nowObj.getMinutes()
  ).padStart(2, '0')}`;
  const jamMasukSekolah = (db.sekolah.jam_masuk_sekolah || '07:00').slice(
    0,
    5
  );
  const jamPulangSekolah = (db.sekolah.jam_pulang_sekolah || '15:00').slice(
    0,
    5
  );
  const hariKerjaSaya =
    user.hari_kerja && user.hari_kerja.length > 0
      ? user.hari_kerja
      : ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
  const isHariKerjaSaya = hariKerjaSaya.includes(hariIni);

  const absenSaya = db.absensiGuru.find(
    (a) => a.guru_id === user.id && a.tanggal === today
  );
  const statusSaya = absenSaya ? absenSaya.status : 'Belum Absen';
  const jamMasukSaya = absenSaya?.jam_masuk || '-';
  const jamPulangSaya = absenSaya?.jam_pulang || '-';

  type PersonalReminder = {
    type: 'masuk' | 'pulang_segera' | 'pulang_info';
    title: string;
    message: string;
    ctaLabel: string;
  } | null;

  let personalReminder: PersonalReminder = null;
  if (isHariKerjaSaya) {
    if (!absenSaya || (!absenSaya.jam_masuk && statusSaya === 'Belum Absen')) {
      personalReminder = {
        type: 'masuk',
        title: `Pengingat Absen Masuk (${hariIni})`,
        message: `Anda belum melakukan absen masuk pada hari kerja Anda hari ini (jadwal masuk ${jamMasukSekolah} WIB).`,
        ctaLabel: 'Absen Masuk Sekarang',
      };
    } else if (
      absenSaya.status === 'Hadir' &&
      absenSaya.jam_masuk &&
      !absenSaya.jam_pulang
    ) {
      if (nowHm >= jamPulangSekolah) {
        personalReminder = {
          type: 'pulang_segera',
          title: `Waktunya Absen Pulang (${hariIni})`,
          message: `Anda sudah absen masuk pukul ${jamMasukSaya}. Jadwal pulang (${jamPulangSekolah} WIB) telah tiba, segera lakukan absen pulang.`,
          ctaLabel: 'Absen Pulang Sekarang',
        };
      } else {
        personalReminder = {
          type: 'pulang_info',
          title: `Pengingat Absen Pulang (${hariIni})`,
          message: `Anda sudah absen masuk pukul ${jamMasukSaya}. Jangan lupa melakukan absen pulang setelah pukul ${jamPulangSekolah} WIB.`,
          ctaLabel: 'Buka Absen GPS',
        };
      }
    }
  }

  const activeUsers = db.users.filter((u) => u.status_aktif);
  const rekap = {
    Hadir: 0,
    'Belum Absen': 0,
    Ijin: 0,
    Sakit: 0,
    'Dinas Luar': 0,
  };
  const belumMasukGuru: UserAccount[] = [];
  const belumPulangGuru: UserAccount[] = [];

  activeUsers.forEach((u) => {
    const ab = db.absensiGuru.find(
      (a) => a.guru_id === u.id && a.tanggal === today
    );
    const st = ab ? ab.status : 'Belum Absen';
    if (st in rekap) {
      rekap[st as keyof typeof rekap]++;
    } else {
      rekap['Belum Absen']++;
    }

    const kerjaU =
      u.hari_kerja && u.hari_kerja.length > 0
        ? u.hari_kerja
        : ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
    if (kerjaU.includes(hariIni)) {
      if (!ab || (!ab.jam_masuk && st === 'Belum Absen')) {
        belumMasukGuru.push(u);
      } else if (ab.status === 'Hadir' && ab.jam_masuk && !ab.jam_pulang) {
        belumPulangGuru.push(u);
      }
    }
  });
  const persenHadir =
    activeUsers.length > 0
      ? Math.round((rekap.Hadir / activeUsers.length) * 100)
      : 0;

  const jadwalHariIniAll = db.jadwal.filter((j) => j.hari === hariIni);
  const kelasTerjadwalSet = new Set<number>();
  const kelasSedangAktifSet = new Set<number>();
  const jurnalToday = db.jurnal.filter((jr) => jr.tanggal === today);
  const kelasJurnalMasukSet = new Set<number>();

  jurnalToday.forEach((jr) => {
    if (jr.status_mengajar === 'Masuk') {
      kelasJurnalMasukSet.add(jr.kelas_id);
    }
  });

  jadwalHariIniAll.forEach((j) => {
    kelasTerjadwalSet.add(j.kelas_id);
    const jrn = jurnalToday.find((jr) => jr.jadwal_id === j.id);
    const jamMulai = j.jam_mulai.slice(0, 5);
    const jamSelesai = j.jam_selesai.slice(0, 5);
    const sedangBerlangsung = jamMulai <= nowHm && nowHm <= jamSelesai;
    if (sedangBerlangsung && (!jrn || jrn.status_mengajar === 'Masuk')) {
      kelasSedangAktifSet.add(j.kelas_id);
    }
  });

  const jurnalTodayIds = new Set(jurnalToday.map((jr) => jr.id));
  const absentStudentMap: Record<number, 'I' | 'S' | 'A'> = {};
  const absentPriority: Record<'I' | 'S' | 'A', number> = {
    I: 1,
    S: 2,
    A: 3,
  };
  db.absensiSiswa.forEach((ab) => {
    if (
      jurnalTodayIds.has(ab.jurnal_id) &&
      (ab.status === 'I' || ab.status === 'S' || ab.status === 'A')
    ) {
      const prev = absentStudentMap[ab.siswa_id];
      if (!prev || absentPriority[ab.status] > absentPriority[prev]) {
        absentStudentMap[ab.siswa_id] = ab.status;
      }
    }
  });
  const absentCounts = { I: 0, S: 0, A: 0 };
  const absentValues = Object.values(absentStudentMap);
  absentValues.forEach((st) => {
    absentCounts[st]++;
  });
  const totalSiswaTidakHadir = absentValues.length;
  const activeStudentsCount = db.siswa.filter((s) => s.status_aktif).length;

  const jadwalHariIni = db.jadwal
    .filter((j) => j.guru_id === user.id && j.hari === hariIni)
    .sort((a, b) => a.jam_mulai.localeCompare(b.jam_mulai));

  return (
    <div>
      {/* Header Profil Navy */}
      <div className="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 md:w-14 md:h-14 rounded-full bg-blue-500 border-2 border-blue-300/40 flex items-center justify-center text-white font-bold text-base md:text-lg shrink-0">
              {getInitials(user.nama_lengkap)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base md:text-xl font-bold truncate">
                  {user.nama_lengkap}
                </h1>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    isAdmin
                      ? 'bg-amber-400/20 text-amber-200 border border-amber-300/30'
                      : 'bg-blue-400/20 text-blue-200 border border-blue-300/30'
                  }`}
                >
                  {isAdmin ? 'Administrator' : 'Guru'}
                </span>
              </div>
              <p className="text-xs md:text-sm text-slate-300 truncate mt-0.5">
                {db.sekolah.nama_sekolah}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenThemeModal}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-slate-100 flex items-center gap-1.5 shrink-0 transition-colors border border-white/15"
            >
              <Palette className="w-3.5 h-3.5" />
              <span className="whitespace-nowrap">Tema</span>
            </button>
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-slate-100 flex items-center gap-1.5 shrink-0 transition-colors border border-white/15"
            >
              {darkMode ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
              <span className="whitespace-nowrap hidden sm:inline">
                {darkMode ? 'Mode Terang' : 'Mode Gelap'}
              </span>
            </button>
          </div>
        </div>
      </div>

      <div className="px-4 md:px-8 -mt-4 space-y-5">
        {!dismissReminder &&
          (personalReminder ||
            (isAdmin &&
              (belumMasukGuru.length > 0 || belumPulangGuru.length > 0))) && (
            <div className="space-y-3">
              {personalReminder && (
                <div
                  role="alert"
                  className={`rounded-2xl border p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    personalReminder.type === 'pulang_info'
                      ? 'bg-blue-50 dark:bg-blue-900/25 border-blue-200 dark:border-blue-800/60 text-blue-900 dark:text-blue-100'
                      : 'bg-amber-50 dark:bg-amber-900/25 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-100'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        personalReminder.type === 'pulang_info'
                          ? 'bg-blue-100 dark:bg-blue-800/50 text-blue-700 dark:text-blue-300'
                          : 'bg-amber-100 dark:bg-amber-800/50 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      <Bell className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold leading-snug">
                        {personalReminder.title}
                      </p>
                      <p className="text-xs opacity-90 mt-0.5 leading-relaxed">
                        {personalReminder.message}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => onNavigate('absen')}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white transition-colors whitespace-nowrap ${
                        personalReminder.type === 'pulang_info'
                          ? 'bg-blue-600 hover:bg-blue-700'
                          : 'bg-amber-600 hover:bg-amber-700'
                      }`}
                    >
                      {personalReminder.ctaLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDismissReminder(true)}
                      aria-label="Tutup pengingat"
                      className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 opacity-70 hover:opacity-100 transition-opacity"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {isAdmin &&
                (belumMasukGuru.length > 0 || belumPulangGuru.length > 0) && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                        <Bell className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          Ringkasan Pengingat Guru Hari Ini ({hariIni})
                        </p>
                        {belumMasukGuru.length > 0 && (
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            <span className="font-semibold text-amber-700 dark:text-amber-300">
                              Belum Absen Masuk ({belumMasukGuru.length}):
                            </span>{' '}
                            {belumMasukGuru
                              .map((g) => g.nama_lengkap)
                              .join(', ')}
                          </p>
                        )}
                        {belumPulangGuru.length > 0 && (
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            <span className="font-semibold text-blue-700 dark:text-blue-300">
                              Belum Absen Pulang ({belumPulangGuru.length}):
                            </span>{' '}
                            {belumPulangGuru
                              .map((g) => g.nama_lengkap)
                              .join(', ')}
                          </p>
                        )}
                      </div>
                    </div>
                    {!personalReminder && (
                      <button
                        type="button"
                        onClick={() => setDismissReminder(true)}
                        aria-label="Tutup pengingat admin"
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
            </div>
          )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Status Absen Saya */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                {statusSaya === 'Hadir' ? (
                  <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                ) : statusSaya === 'Belum Absen' ? (
                  <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Clock className="w-6 h-6" />
                  </div>
                ) : (
                  <div className="w-11 h-11 rounded-2xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
                    <Info className="w-6 h-6" />
                  </div>
                )}

                <div>
                  <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    STATUS ABSEN SAYA
                  </p>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                    {statusSaya}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    Masuk:{' '}
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {jamMasukSaya}
                    </span>{' '}
                    &bull; Pulang:{' '}
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {jamPulangSaya}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    Jam Sekolah:{' '}
                    <strong className="text-slate-700 dark:text-slate-200">
                      {db.sekolah.jam_masuk_sekolah || '07:00'} &ndash;{' '}
                      {db.sekolah.jam_pulang_sekolah || '15:00'} WIB
                    </strong>
                  </p>
                  {absenSaya?.keterangan && (
                    <p className="text-[11px] text-blue-600 dark:text-blue-300 mt-1">
                      Ket: {absenSaya.keterangan}
                    </p>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="font-mono-tabular text-xl md:text-2xl font-bold text-slate-800 dark:text-slate-100">
                  {clock}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {formatIndonesianDate()}
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Radius GPS:{' '}
                  <strong className="text-slate-700 dark:text-slate-200 tabular-nums">
                    {db.sekolah.radius_meter} m
                  </strong>
                </span>
                <span className="mx-1.5">&bull;</span>
                <span>
                  Hari Kerja:{' '}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {(user.hari_kerja && user.hari_kerja.length > 0
                      ? user.hari_kerja
                      : ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat']
                    ).join(', ')}
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('absen')}
                className="px-3.5 py-1.5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {statusSaya === 'Belum Absen'
                  ? 'Absen Sekarang'
                  : 'Detail Absen'}
              </button>
            </div>
          </div>

          {/* Kehadiran Guru Hari Ini */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-sm md:text-base font-bold text-slate-900 dark:text-white">
                Kehadiran Guru Hari Ini
              </h2>
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/40 px-2.5 py-1 rounded-full tabular-nums">
                {rekap.Hadir} / {activeUsers.length} Hadir
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2 text-center mb-4">
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/25 border border-emerald-100 dark:border-emerald-800/40">
                <div className="text-lg md:text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {rekap.Hadir}
                </div>
                <div className="text-[11px] font-medium text-emerald-700/80 dark:text-emerald-300/80 mt-0.5 truncate">
                  Hadir
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/25 border border-amber-100 dark:border-amber-800/40">
                <div className="text-lg md:text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                  {rekap['Belum Absen']}
                </div>
                <div className="text-[11px] font-medium text-amber-700/80 dark:text-amber-300/80 mt-0.5 truncate">
                  Belum
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-900/25 border border-blue-100 dark:border-blue-800/40">
                <div className="text-lg md:text-xl font-bold text-blue-700 dark:text-blue-300 tabular-nums">
                  {rekap.Ijin}
                </div>
                <div className="text-[11px] font-medium text-blue-700/80 dark:text-blue-300/80 mt-0.5 truncate">
                  Ijin
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/25 border border-amber-100 dark:border-amber-800/40">
                <div className="text-lg md:text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                  {rekap.Sakit}
                </div>
                <div className="text-[11px] font-medium text-amber-700/80 dark:text-amber-300/80 mt-0.5 truncate">
                  Sakit
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-900/25 border border-blue-100 dark:border-blue-800/40">
                <div className="text-lg md:text-xl font-bold text-blue-700 dark:text-blue-300 tabular-nums">
                  {rekap['Dinas Luar']}
                </div>
                <div className="text-[11px] font-medium text-blue-700/80 dark:text-blue-300/80 mt-0.5 truncate">
                  Dinas
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-500 dark:text-slate-400">
                  Persentase Kehadiran
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                  {persenHadir}%
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${persenHadir}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Ringkasan Operasional Harian (Khusus Administrator) */}
        {isAdmin && (
          <section
            aria-label="Ringkasan Operasional Harian Administrator"
            className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm md:text-base font-bold text-slate-900 dark:text-white">
                  Ringkasan Operasional Hari Ini
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Gambaran instan kehadiran pendidik, aktivitas kelas, dan absensi siswa ({hariIni}, {nowHm} WIB)
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                Mode Administrator
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Kartu 1: Guru Hadir Hari Ini */}
              <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/50 bg-emerald-50/70 dark:bg-emerald-900/20 p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      Guru Hadir Hari Ini
                    </p>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-2xl md:text-3xl font-bold text-emerald-700 dark:text-emerald-200 tabular-nums">
                        {rekap.Hadir}
                      </span>
                      <span className="text-xs font-medium text-emerald-700/80 dark:text-emerald-300/80 tabular-nums">
                        / {activeUsers.length} pendidik
                      </span>
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-800/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <UserCheck className="w-5 h-5" />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-emerald-200/60 dark:border-emerald-800/40">
                  <span className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 tabular-nums">
                    Tingkat hadir {persenHadir}% &bull; Belum: {rekap['Belum Absen']}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('laporan_kehadiran')}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline shrink-0"
                  >
                    <span>Detail</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Kartu 2: Kelas Sedang Aktif Diajar */}
              <div className="rounded-2xl border border-blue-200/80 dark:border-blue-800/50 bg-blue-50/70 dark:bg-blue-900/20 p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-blue-800 dark:text-blue-300">
                      Kelas Sedang Aktif Diajar
                    </p>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-2xl md:text-3xl font-bold text-blue-700 dark:text-blue-200 tabular-nums">
                        {kelasSedangAktifSet.size}
                      </span>
                      <span className="text-xs font-medium text-blue-700/80 dark:text-blue-300/80 tabular-nums">
                        / {db.kelas.length} kelas
                      </span>
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-800/50 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                    <School className="w-5 h-5" />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-blue-200/60 dark:border-blue-800/40">
                  <span className="text-[11px] text-blue-800/80 dark:text-blue-300/80 tabular-nums">
                    Jurnal masuk: {kelasJurnalMasukSet.size} &bull; Terjadwal: {kelasTerjadwalSet.size}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('monitor_kelas')}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:underline shrink-0"
                  >
                    <span>Monitor</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Kartu 3: Total Siswa Tidak Hadir */}
              <div className="rounded-2xl border border-rose-200/80 dark:border-rose-800/50 bg-rose-50/70 dark:bg-rose-900/20 p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-rose-800 dark:text-rose-300">
                      Siswa Tidak Hadir Hari Ini
                    </p>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-2xl md:text-3xl font-bold text-rose-700 dark:text-rose-200 tabular-nums">
                        {totalSiswaTidakHadir}
                      </span>
                      <span className="text-xs font-medium text-rose-700/80 dark:text-rose-300/80 tabular-nums">
                        / {activeStudentsCount} siswa
                      </span>
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-800/50 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                    <UserX className="w-5 h-5" />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-rose-200/60 dark:border-rose-800/40">
                  <span className="text-[11px] text-rose-800/80 dark:text-rose-300/80 tabular-nums">
                    Ijin: {absentCounts.I} &bull; Sakit: {absentCounts.S} &bull; Alfa: {absentCounts.A}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('laporan_siswa')}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:underline shrink-0"
                  >
                    <span>Rekap</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Visualisasi Tren Kehadiran Guru Bulanan (Khusus Administrator) */}
        {isAdmin && (
          <AdminAttendanceTrendChart
            absensiGuru={db.absensiGuru}
            users={db.users}
          />
        )}

        {/* Menu Utama 6 Ikon Warna-Warni */}
        <section className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm md:text-base font-bold text-slate-900 dark:text-white">
              Menu Utama
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isAdmin ? 'Akses Penuh Administrator' : 'Akses Guru'}
            </span>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-6 gap-2 md:gap-3">
            <button
              type="button"
              onClick={() => onNavigate('absen')}
              className="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                <MapPin className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">
                Absen
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('mengajar')}
              className="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                <BookOpen className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">
                Mengajar
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('penilaian_akademik')}
              className="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-violet-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                <ClipboardCheck className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">
                Akademik
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('penilaian_sikap')}
              className="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                <Smile className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">
                Sikap
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('kategori_penilaian')}
              className="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                <PieChart className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">
                Kategori %
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('leger_penilaian')}
              className="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-purple-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                <FileSpreadsheet className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">
                Leger
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('jadwal_guru')}
              className="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                <Calendar className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">
                Jadwal
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isAdmin) {
                  onNavigate('admin_master', 'lokasi');
                } else {
                  setAdminModal({
                    title: 'Lokasi & Radius (Khusus Administrator)',
                    desc: `Entri dan perubahan titik koordinat lokasi serta batas radius absensi hanya diperbolehkan untuk Administrator. Radius aktif saat ini adalah ${db.sekolah.radius_meter} meter.`,
                  });
                }
              }}
              className="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center"
            >
              <div
                className={`w-12 h-12 rounded-2xl ${
                  isAdmin ? 'bg-amber-500' : 'bg-amber-500/80'
                } text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform`}
              >
                <Map className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">
                Lokasi
              </span>
              {!isAdmin && (
                <span className="text-[10px] text-slate-400">Admin</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (isAdmin) {
                  onNavigate('admin_master', 'siswa');
                } else {
                  setAdminModal({
                    title: 'Kelola Data Siswa (Khusus Administrator)',
                    desc: 'Entri, perubahan, dan penghapusan data master Siswa hanya dapat dilakukan oleh Administrator. Untuk memantau presensi siswa, gunakan menu Laporan > Kehadiran Siswa.',
                  });
                }
              }}
              className="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center"
            >
              <div
                className={`w-12 h-12 rounded-2xl ${
                  isAdmin ? 'bg-indigo-500' : 'bg-indigo-500/80'
                } text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform`}
              >
                <GraduationCap className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">
                Siswa
              </span>
              {!isAdmin && (
                <span className="text-[10px] text-slate-400">Admin</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (isAdmin) {
                  onNavigate('admin_master', 'guru');
                } else {
                  setAdminModal({
                    title: 'Kelola Data Guru (Khusus Administrator)',
                    desc: 'Entri, perubahan, dan penghapusan akun Guru hanya dapat dilakukan oleh Administrator.',
                  });
                }
              }}
              className="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center"
            >
              <div
                className={`w-12 h-12 rounded-2xl ${
                  isAdmin ? 'bg-rose-500' : 'bg-rose-500/80'
                } text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform`}
              >
                <Users className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">
                Guru
              </span>
              {!isAdmin && (
                <span className="text-[10px] text-slate-400">Admin</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('laporan')}
              className="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                <FileBarChart2 className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">
                Laporan
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isAdmin) {
                  onNavigate('admin_master', 'backup');
                } else {
                  setAdminModal({
                    title: 'Backup Data (Khusus Administrator)',
                    desc: 'Fitur Backup dan Restore seluruh basis data sekolah hanya diperbolehkan untuk Administrator.',
                  });
                }
              }}
              className="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center"
            >
              <div
                className={`w-12 h-12 rounded-2xl ${
                  isAdmin ? 'bg-slate-700' : 'bg-slate-500/80'
                } text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform`}
              >
                <HardDriveDownload className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">
                Backup
              </span>
              {!isAdmin && (
                <span className="text-[10px] text-slate-400">Admin</span>
              )}
            </button>
          </div>
        </section>

        {/* Jadwal Mengajar Hari Ini */}
        <section className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-sm md:text-base font-bold text-slate-900 dark:text-white">
              Jadwal Mengajar Hari Ini
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('jadwal_guru')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Kelola Jadwal Saya
              </button>
              <span className="text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/40 px-3 py-1 rounded-full">
                {hariIni}
              </span>
            </div>
          </div>

          {jadwalHariIni.length === 0 ? (
            <div className="py-8 text-center">
              <Calendar className="w-14 h-14 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Tidak ada jadwal mengajar hari ini
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                Tambahkan jadwal mengajar Anda secara mandiri di menu Jadwal
                Saya.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {jadwalHariIni.map((j) => {
                const kelas = db.kelas.find((k) => k.id === j.kelas_id);
                const mapel = db.mapel.find((m) => m.id === j.mapel_id);
                const jurnal = db.jurnal.find(
                  (jr) => jr.jadwal_id === j.id && jr.tanggal === today
                );
                const statusLabel = jurnal
                  ? jurnal.status_mengajar
                  : 'Belum Mengajar';
                const badgeCls = jurnal
                  ? jurnal.status_mengajar === 'Masuk'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                    : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300';

                return (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => onNavigate('mengajar', undefined, j.id)}
                    className="text-left p-4 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                          {j.jam_mulai} - {j.jam_selesai} ({j.jumlah_jp} JP)
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {mapel?.nama_mapel}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Kelas {kelas?.nama_kelas}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${badgeCls} whitespace-nowrap`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                    {jurnal?.materi && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-700 truncate">
                        Materi: {jurnal.materi}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Modal RBAC Khusus Administrator */}
      {adminModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-700 shadow-lg">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300 flex items-center justify-center mb-4">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {adminModal.title}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
              {adminModal.desc}
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setAdminModal(null)}
                className="px-4 py-2 rounded-xl bg-[#1E293B] dark:bg-blue-600 text-white text-sm font-semibold"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. HALAMAN ABSEN GURU (HAVERSINE GPS)                                      */
/* -------------------------------------------------------------------------- */
interface AbsenPageProps {
  db: AppDatabase;
  user: UserAccount;
  onRecordAttendance: (
    aksi: 'masuk' | 'pulang',
    lat: number,
    lng: number
  ) => { ok: boolean; message: string };
}

export const AbsenPage: React.FC<AbsenPageProps> = ({
  db,
  user,
  onRecordAttendance,
}) => {
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('id-ID', { hour12: false })
  );
  const [simulasi, setSimulasi] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingLokasi, setCheckingLokasi] = useState(false);
  const [cekLokasi, setCekLokasi] = useState<{
    lat: number;
    lng: number;
    jarak: number;
    dalamRadius: boolean;
    sumber: 'gps' | 'simulasi';
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    const id = setInterval(() => {
      setClock(new Date().toLocaleTimeString('id-ID', { hour12: false }));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (simulasi) {
      const simLat = db.sekolah.latitude + 0.0001;
      const simLng = db.sekolah.longitude + 0.0001;
      const jarak = haversineDistanceMeters(
        simLat,
        simLng,
        db.sekolah.latitude,
        db.sekolah.longitude
      );
      setCekLokasi({
        lat: simLat,
        lng: simLng,
        jarak,
        dalamRadius: jarak <= db.sekolah.radius_meter,
        sumber: 'simulasi',
      });
    } else if (cekLokasi?.sumber === 'simulasi') {
      setCekLokasi(null);
    }
  }, [simulasi, db.sekolah.latitude, db.sekolah.longitude, db.sekolah.radius_meter]);

  const today = todayIso();
  const absenHariIni = db.absensiGuru.find(
    (a) => a.guru_id === user.id && a.tanggal === today
  );
  const sudahMasuk = Boolean(absenHariIni?.jam_masuk);
  const sudahPulang = Boolean(absenHariIni?.jam_pulang);
  const statusText = absenHariIni?.status || 'Belum Absen';
  const jamMasukStandar = db.sekolah.jam_masuk_sekolah || '07:00';
  const jamPulangStandar = db.sekolah.jam_pulang_sekolah || '15:00';
  const isTerlambat =
    Boolean(absenHariIni?.jam_masuk) &&
    (absenHariIni?.jam_masuk || '') > jamMasukStandar;
  const hariKerjaList =
    user.hari_kerja && user.hari_kerja.length > 0
      ? user.hari_kerja
      : ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];

  const handleCekLokasi = () => {
    if (simulasi) {
      const simLat = db.sekolah.latitude + 0.0001;
      const simLng = db.sekolah.longitude + 0.0001;
      const jarak = haversineDistanceMeters(
        simLat,
        simLng,
        db.sekolah.latitude,
        db.sekolah.longitude
      );
      setCekLokasi({
        lat: simLat,
        lng: simLng,
        jarak,
        dalamRadius: jarak <= db.sekolah.radius_meter,
        sumber: 'simulasi',
      });
      return;
    }
    if (!navigator.geolocation) {
      setFeedback({
        type: 'error',
        message:
          'Browser tidak mendukung Geolocation GPS. Aktifkan Mode Simulasi Lokasi dalam Radius untuk pengujian.',
      });
      return;
    }
    setCheckingLokasi(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const jarak = haversineDistanceMeters(
          pos.coords.latitude,
          pos.coords.longitude,
          db.sekolah.latitude,
          db.sekolah.longitude
        );
        setCekLokasi({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          jarak,
          dalamRadius: jarak <= db.sekolah.radius_meter,
          sumber: 'gps',
        });
        setCheckingLokasi(false);
      },
      (err) => {
        setFeedback({
          type: 'error',
          message:
            err.code === err.PERMISSION_DENIED
              ? 'Izin lokasi GPS ditolak. Izinkan akses lokasi atau aktifkan Mode Simulasi.'
              : 'Gagal membaca koordinat GPS perangkat.',
        });
        setCheckingLokasi(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleAbsen = (aksi: 'masuk' | 'pulang') => {
    setLoading(true);
    setFeedback({
      type: 'info',
      message: 'Mengambil lokasi GPS dan menghitung jarak Haversine...',
    });

    if (simulasi) {
      const simLat = db.sekolah.latitude + 0.0001;
      const simLng = db.sekolah.longitude + 0.0001;
      const jarak = haversineDistanceMeters(
        simLat,
        simLng,
        db.sekolah.latitude,
        db.sekolah.longitude
      );
      setCekLokasi({
        lat: simLat,
        lng: simLng,
        jarak,
        dalamRadius: jarak <= db.sekolah.radius_meter,
        sumber: 'simulasi',
      });
      if (jarak > db.sekolah.radius_meter) {
        setFeedback({
          type: 'error',
          message: `Di luar radius sekolah (${jarak} m > ${db.sekolah.radius_meter} m).`,
        });
        setLoading(false);
        return;
      }
      const res = onRecordAttendance(aksi, simLat, simLng);
      setFeedback({
        type: res.ok ? 'success' : 'error',
        message: res.message,
      });
      setLoading(false);
      return;
    }

    if (!navigator.geolocation) {
      setFeedback({
        type: 'error',
        message:
          'Browser tidak mendukung Geolocation GPS. Aktifkan Mode Simulasi Lokasi dalam Radius untuk pengujian desktop.',
      });
      setLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const jarak = haversineDistanceMeters(
          pos.coords.latitude,
          pos.coords.longitude,
          db.sekolah.latitude,
          db.sekolah.longitude
        );
        setCekLokasi({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          jarak,
          dalamRadius: jarak <= db.sekolah.radius_meter,
          sumber: 'gps',
        });
        if (jarak > db.sekolah.radius_meter) {
          setFeedback({
            type: 'error',
            message: `Di luar radius sekolah! Jarak Anda ${jarak.toFixed(
              1
            )} meter, batas maksimal ${db.sekolah.radius_meter} meter.`,
          });
          setLoading(false);
          return;
        }
        const res = onRecordAttendance(
          aksi,
          pos.coords.latitude,
          pos.coords.longitude
        );
        setFeedback({
          type: res.ok ? 'success' : 'error',
          message: res.message,
        });
        setLoading(false);
      },
      (err) => {
        setFeedback({
          type: 'error',
          message:
            err.code === err.PERMISSION_DENIED
              ? 'Izin lokasi GPS ditolak. Izinkan akses lokasi atau aktifkan Mode Simulasi Lokasi dalam Radius.'
              : 'Gagal mengambil lokasi GPS perangkat. Coba lagi atau gunakan Mode Simulasi.',
        });
        setLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const radiusPercent = cekLokasi
    ? Math.min(100, Math.round((cekLokasi.jarak / Math.max(1, db.sekolah.radius_meter)) * 100))
    : 0;

  return (
    <div>
      <div className="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl md:text-2xl font-bold">Absen Guru</h1>
            <p className="text-xs md:text-sm text-slate-300 mt-1">
              {formatIndonesianDate(undefined, true)}
            </p>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-blue-500/20 border border-blue-400/30 text-xs font-semibold text-blue-100 tabular-nums">
            Radius GPS: {db.sekolah.radius_meter} meter
          </div>
        </div>
      </div>

      <div className="px-4 md:px-8 -mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Status Absen Hari Ini
            </h2>
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold ${
                statusText === 'Hadir'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
              }`}
            >
              {statusText}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-100 dark:border-slate-700">
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between gap-1">
                <span>Jam Masuk</span>
                {absenHariIni?.jam_masuk && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      isTerlambat
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                    }`}
                  >
                    {isTerlambat ? 'Terlambat' : 'Tepat Waktu'}
                  </span>
                )}
              </div>
              <div className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {absenHariIni?.jam_masuk || '--:--'}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono-tabular">
                Jadwal: {jamMasukStandar} WIB
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-100 dark:border-slate-700">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Jam Pulang
              </div>
              <div className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {absenHariIni?.jam_pulang || '--:--'}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono-tabular">
                Jadwal: {jamPulangStandar} WIB
              </div>
            </div>
          </div>

          {absenHariIni?.keterangan && (
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-900/25 border border-blue-100 dark:border-blue-800/40 text-xs text-blue-800 dark:text-blue-200">
              <strong>Keterangan Kehadiran:</strong> {absenHariIni.keterangan}
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-100 dark:border-slate-700 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span>Hari Kerja Mingguan Anda</span>
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {hariKerjaList.length} Hari
              </span>
            </div>
            <div className="font-medium text-slate-700 dark:text-slate-200">
              {hariKerjaList.join(', ')}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Waktu Sekarang</span>
            <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
              {clock} WIB
            </span>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Validasi Lokasi &amp; Radius GPS
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Absensi hanya diizinkan di dalam radius lokasi sekolah (Rumus
                Haversine).
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600 space-y-2.5 mb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {db.sekolah.nama_sekolah}
              </span>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-600 text-white tabular-nums">
                Batas Radius: {db.sekolah.radius_meter} meter
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {db.sekolah.alamat}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-600 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
              <div>
                Titik Acuan: {db.sekolah.latitude}, {db.sekolah.longitude}
              </div>
              <div className="sm:text-right">
                Jam Sekolah: {jamMasukStandar} &ndash; {jamPulangStandar} WIB
              </div>
            </div>
          </div>

          {/* Kartu Monitor Jarak & Radius GPS Real-Time */}
          <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-800/50 bg-blue-50/60 dark:bg-blue-900/15 space-y-3 mb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Status Jarak &amp; Radius GPS Anda
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Bandingkan posisi perangkat terhadap batas{' '}
                  <strong className="tabular-nums">
                    {db.sekolah.radius_meter} meter
                  </strong>
                </div>
              </div>
              <button
                type="button"
                disabled={checkingLokasi}
                onClick={handleCekLokasi}
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-60"
              >
                {checkingLokasi
                  ? 'Mengukur...'
                  : 'Cek Jarak & Radius GPS Sekarang'}
              </button>
            </div>

            {cekLokasi ? (
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono-tabular text-slate-700 dark:text-slate-200">
                    Jarak Terukur:{' '}
                    <strong>{cekLokasi.jarak.toFixed(1)} meter</strong> /{' '}
                    {db.sekolah.radius_meter} meter
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      cekLokasi.dalamRadius
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                    }`}
                  >
                    {cekLokasi.dalamRadius
                      ? 'Dalam Radius (Siap Absen)'
                      : 'Di Luar Radius'}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      cekLokasi.dalamRadius ? 'bg-emerald-500' : 'bg-red-500'
                    }`}
                    style={{ width: `${radiusPercent}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                  Koordinat Anda ({cekLokasi.sumber === 'simulasi' ? 'Simulasi' : 'GPS'}):{' '}
                  {cekLokasi.lat.toFixed(6)}, {cekLokasi.lng.toFixed(6)}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tekan tombol <strong>Cek Jarak &amp; Radius GPS Sekarang</strong>{' '}
                untuk melihat posisi dan jarak Anda terhadap radius sekolah.
              </p>
            )}
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/40">
            <div className="text-xs text-amber-800 dark:text-amber-200">
              <strong>Pengujian Desktop?</strong> Aktifkan simulasi koordinat
              di dalam radius sekolah.
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-amber-900 dark:text-amber-100 shrink-0">
              <input
                type="checkbox"
                checked={simulasi}
                onChange={(e) => setSimulasi(e.target.checked)}
                className="w-4 h-4 rounded border-amber-400 text-blue-600 focus:ring-blue-500"
              />
              <span>Mode Simulasi Lokasi dalam Radius</span>
            </label>
          </div>

          {feedback && (
            <div
              className={`mb-4 p-3.5 rounded-xl text-xs font-medium border ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : feedback.type === 'info'
                  ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200'
                  : 'bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
              }`}
            >
              {feedback.message}
            </div>
          )}

          {!sudahMasuk ? (
            <button
              type="button"
              disabled={loading}
              onClick={() => handleAbsen('masuk')}
              className="w-full py-3.5 px-5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <MapPin className="w-5 h-5" />
              <span>{loading ? 'Mengambil lokasi...' : 'Absen Masuk'}</span>
            </button>
          ) : !sudahPulang ? (
            <button
              type="button"
              disabled={loading}
              onClick={() => handleAbsen('pulang')}
              className="w-full py-3.5 px-5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <LogOut className="w-5 h-5" />
              <span>{loading ? 'Mengambil lokasi...' : 'Absen Pulang'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="w-full py-3.5 px-5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 font-semibold text-sm cursor-not-allowed"
            >
              Absen Masuk &amp; Pulang Hari Ini Sudah Lengkap
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. HALAMAN MENGAJAR HARI INI (JURNAL & ABSENSI SISWA TERPADU)              */
/* -------------------------------------------------------------------------- */
interface MengajarPageProps {
  db: AppDatabase;
  user: UserAccount;
  initialJadwalId?: number;
  onSaveJurnalTerpadu: (payload: {
    jadwalId: number;
    statusMengajar: TeachingStatus;
    materi: string;
    catatan: string;
    absensiSiswa: Record<number, StudentAttendanceCode>;
  }) => void;
}

export const MengajarPage: React.FC<MengajarPageProps> = ({
  db,
  user,
  initialJadwalId,
  onSaveJurnalTerpadu,
}) => {
  const today = todayIso();
  const hariIni = getIndonesianDayName(today);

  const daftarJadwal = db.jadwal
    .filter((j) => j.guru_id === user.id && j.hari === hariIni)
    .sort((a, b) => a.jam_mulai.localeCompare(b.jam_mulai));

  const [selectedJadwalId, setSelectedJadwalId] = useState<number>(() => {
    if (
      initialJadwalId &&
      daftarJadwal.some((j) => j.id === initialJadwalId)
    ) {
      return initialJadwalId;
    }
    return daftarJadwal[0]?.id ?? 0;
  });

  const selectedJadwal =
    daftarJadwal.find((j) => j.id === selectedJadwalId) ?? daftarJadwal[0];

  const existingJurnal = selectedJadwal
    ? db.jurnal.find(
        (jr) => jr.jadwal_id === selectedJadwal.id && jr.tanggal === today
      )
    : undefined;

  const siswaKelas = selectedJadwal
    ? db.siswa
        .filter((s) => s.kelas_id === selectedJadwal.kelas_id && s.status_aktif)
        .sort((a, b) => a.nama_siswa.localeCompare(b.nama_siswa))
    : [];

  const [statusMengajar, setStatusMengajar] = useState<TeachingStatus>(
    existingJurnal?.status_mengajar ?? 'Masuk'
  );
  const [materi, setMateri] = useState(existingJurnal?.materi ?? '');
  const [catatan, setCatatan] = useState(existingJurnal?.catatan ?? '');
  const [absenMap, setAbsenMap] = useState<
    Record<number, StudentAttendanceCode>
  >({});

  useEffect(() => {
    if (!selectedJadwal) return;
    const jrn = db.jurnal.find(
      (jr) => jr.jadwal_id === selectedJadwal.id && jr.tanggal === today
    );
    setStatusMengajar(jrn?.status_mengajar ?? 'Masuk');
    setMateri(jrn?.materi ?? '');
    setCatatan(jrn?.catatan ?? '');

    const nextMap: Record<number, StudentAttendanceCode> = {};
    const listSiswa = db.siswa.filter(
      (s) => s.kelas_id === selectedJadwal.kelas_id && s.status_aktif
    );
    listSiswa.forEach((s) => {
      const rec = jrn
        ? db.absensiSiswa.find(
            (ab) => ab.jurnal_id === jrn.id && ab.siswa_id === s.id
          )
        : undefined;
      nextMap[s.id] = rec?.status ?? 'H';
    });
    setAbsenMap(nextMap);
  }, [selectedJadwal?.id, db.jurnal, db.absensiSiswa, db.siswa, today]);

  const summary = {
    Belum: 0,
    Masuk: 0,
    Ijin: 0,
    'Tidak Masuk': 0,
  };
  daftarJadwal.forEach((j) => {
    const jrn = db.jurnal.find(
      (jr) => jr.jadwal_id === j.id && jr.tanggal === today
    );
    if (!jrn) summary.Belum++;
    else summary[jrn.status_mengajar]++;
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJadwal || !materi.trim()) return;
    onSaveJurnalTerpadu({
      jadwalId: selectedJadwal.id,
      statusMengajar,
      materi: materi.trim(),
      catatan: catatan.trim(),
      absensiSiswa: absenMap,
    });
  };

  return (
    <div>
      <div className="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl md:text-2xl font-bold">Mengajar Hari Ini</h1>
            <p className="text-xs md:text-sm text-slate-300 mt-1">
              {formatIndonesianDate(undefined, true)}
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-slate-700 text-xs font-semibold text-slate-200">
            Jurnal &amp; Absen Siswa Terpadu
          </span>
        </div>
      </div>

      <div className="px-4 md:px-8 -mt-4 space-y-5">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/25 border border-amber-100 dark:border-amber-800/40">
              <div className="text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                {summary.Belum}
              </div>
              <div className="text-xs font-medium text-amber-800 dark:text-amber-200 mt-0.5">
                Belum Masuk Kelas
              </div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/25 border border-emerald-100 dark:border-emerald-800/40">
              <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {summary.Masuk}
              </div>
              <div className="text-xs font-medium text-emerald-800 dark:text-emerald-200 mt-0.5">
                Masuk
              </div>
            </div>
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-900/25 border border-blue-100 dark:border-blue-800/40">
              <div className="text-xl font-bold text-blue-700 dark:text-blue-300 tabular-nums">
                {summary.Ijin}
              </div>
              <div className="text-xs font-medium text-blue-800 dark:text-blue-200 mt-0.5">
                Ijin
              </div>
            </div>
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/25 border border-red-100 dark:border-red-800/40">
              <div className="text-xl font-bold text-red-700 dark:text-red-300 tabular-nums">
                {summary['Tidak Masuk']}
              </div>
              <div className="text-xs font-medium text-red-800 dark:text-red-200 mt-0.5">
                Tidak Masuk
              </div>
            </div>
          </div>
        </div>

        {daftarJadwal.length === 0 ? (
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-10 text-center">
            <BookOpen className="w-14 h-14 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
            <h2 className="text-base font-bold text-slate-800 dark:text-white">
              Tidak Ada Jadwal Mengajar Hari {hariIni}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Jadwal mengajar Anda untuk hari ini belum tersedia.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 space-y-3">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 px-1">
                Pilih Jadwal Kelas ({daftarJadwal.length})
              </h2>
              {daftarJadwal.map((item) => {
                const mapel = db.mapel.find((m) => m.id === item.mapel_id);
                const kelas = db.kelas.find((k) => k.id === item.kelas_id);
                const jrn = db.jurnal.find(
                  (jr) => jr.jadwal_id === item.id && jr.tanggal === today
                );
                const isActive = item.id === selectedJadwal?.id;
                const stLabel = jrn
                  ? jrn.status_mengajar
                  : 'Belum Masuk Kelas';
                const stColor = jrn
                  ? stLabel === 'Masuk'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                    : stLabel === 'Ijin'
                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                    : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedJadwalId(item.id)}
                    className={`w-full text-left p-4 rounded-2xl border transition-all ${
                      isActive
                        ? 'bg-blue-50/70 dark:bg-blue-900/25 border-blue-500 ring-1 ring-blue-500'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                          {item.jam_mulai} - {item.jam_selesai}
                        </div>
                        <div className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                          {mapel?.nama_mapel}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                          Kelas {kelas?.nama_kelas} &bull; {item.jumlah_jp} JP
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${stColor} whitespace-nowrap`}
                      >
                        {stLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedJadwal && (
              <div className="lg:col-span-8">
                <form
                  onSubmit={handleSubmit}
                  className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6 space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-700">
                    <div>
                      <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        Formulir Terpadu KBM
                      </span>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                        {
                          db.mapel.find(
                            (m) => m.id === selectedJadwal.mapel_id
                          )?.nama_mapel
                        }{' '}
                        — Kelas{' '}
                        {
                          db.kelas.find(
                            (k) => k.id === selectedJadwal.kelas_id
                          )?.nama_kelas
                        }
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
                        Jam {selectedJadwal.jam_mulai} -{' '}
                        {selectedJadwal.jam_selesai} ({selectedJadwal.jumlah_jp}{' '}
                        JP)
                      </p>
                    </div>
                    {existingJurnal && (
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                        Sudah Tersimpan (Bisa Diperbarui)
                      </span>
                    )}
                  </div>

                  {/* Bagian 1: Jurnal Mengajar */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      1. Jurnal Mengajar
                    </h3>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                        Status Mengajar
                      </label>
                      <div className="grid grid-cols-3 gap-2.5">
                        {(['Masuk', 'Ijin', 'Tidak Masuk'] as const).map(
                          (st) => {
                            const active = statusMengajar === st;
                            const activeCls =
                              st === 'Masuk'
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : st === 'Ijin'
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-red-600 text-white border-red-600';
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setStatusMengajar(st)}
                                className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                                  active
                                    ? activeCls
                                    : 'border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                                }`}
                              >
                                {st}
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                        Topik / Materi Pembelajaran{' '}
                        <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={materi}
                        onChange={(e) => setMateri(e.target.value)}
                        placeholder="Contoh: Persamaan Linear Satu Variabel"
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                        Catatan KBM / Kejadian Kelas
                      </label>
                      <textarea
                        rows={2}
                        value={catatan}
                        onChange={(e) => setCatatan(e.target.value)}
                        placeholder="Catatan tambahan aktivitas siswa..."
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  {/* Bagian 2: Absensi Siswa */}
                  <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-700">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          2. Absensi Siswa Kelas{' '}
                          {
                            db.kelas.find(
                              (k) => k.id === selectedJadwal.kelas_id
                            )?.nama_kelas
                          }
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          H = Hadir, I = Ijin, S = Sakit, T = Terlambat, A =
                          Alfa
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const allH: Record<number, StudentAttendanceCode> =
                            {};
                          siswaKelas.forEach((s) => {
                            allH[s.id] = 'H';
                          });
                          setAbsenMap(allH);
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-xs font-semibold transition-colors"
                      >
                        Semua Hadir (H)
                      </button>
                    </div>

                    <div className="divide-y divide-slate-100 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
                      {siswaKelas.map((s, idx) => {
                        const cur = absenMap[s.id] ?? 'H';
                        const kodeList: Array<{
                          k: StudentAttendanceCode;
                          cls: string;
                        }> = [
                          {
                            k: 'H',
                            cls: 'bg-emerald-600 text-white border-emerald-600',
                          },
                          {
                            k: 'I',
                            cls: 'bg-blue-600 text-white border-blue-600',
                          },
                          {
                            k: 'S',
                            cls: 'bg-amber-500 text-white border-amber-500',
                          },
                          {
                            k: 'T',
                            cls: 'bg-orange-500 text-white border-orange-500',
                          },
                          {
                            k: 'A',
                            cls: 'bg-red-600 text-white border-red-600',
                          },
                        ];
                        return (
                          <div
                            key={s.id}
                            className="p-3.5 bg-white dark:bg-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {idx + 1}. {s.nama_siswa}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                                NIS {s.nis} &bull;{' '}
                                {s.jenis_kelamin === 'L'
                                  ? 'Laki-laki'
                                  : 'Perempuan'}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {kodeList.map(({ k, cls }) => (
                                <button
                                  key={k}
                                  type="button"
                                  onClick={() =>
                                    setAbsenMap((prev) => ({
                                      ...prev,
                                      [s.id]: k,
                                    }))
                                  }
                                  className={`w-9 h-9 rounded-lg border text-xs font-bold transition-colors ${
                                    cur === k
                                      ? cls
                                      : 'border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                                  }`}
                                >
                                  {k}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3.5 px-5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm shadow-sm transition-colors"
                  >
                    Simpan Jurnal &amp; Absensi Siswa
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. HALAMAN PROFIL PENGGUNA                                                 */
/* -------------------------------------------------------------------------- */
interface ProfilPageProps {
  user: UserAccount;
  colorTheme: ThemeId;
  darkMode: boolean;
  onSelectColorTheme: (themeId: ThemeId) => void;
  onSetDarkMode: (isDark: boolean) => void;
  onUpdateBiodata: (data: {
    nama_lengkap: string;
    jenis_kelamin: 'L' | 'P';
    jabatan: string;
    alamat: string;
  }) => void;
  onChangePassword: (
    lama: string,
    baru: string,
    konfirmasi: string
  ) => { ok: boolean; message: string };
  onLogout: () => void;
}

export const ProfilPage: React.FC<ProfilPageProps> = ({
  user,
  colorTheme,
  darkMode,
  onSelectColorTheme,
  onSetDarkMode,
  onUpdateBiodata,
  onChangePassword,
  onLogout,
}) => {
  const [tab, setTab] = useState<'biodata' | 'password' | 'tema'>('biodata');
  const [namaLengkap, setNamaLengkap] = useState(user.nama_lengkap);
  const [jenisKelamin, setJenisKelamin] = useState<'L' | 'P'>(
    user.jenis_kelamin
  );
  const [jabatan, setJabatan] = useState(user.jabatan);
  const [alamat, setAlamat] = useState(user.alamat);

  const [pwLama, setPwLama] = useState('');
  const [pwBaru, setPwBaru] = useState('');
  const [pwKonf, setPwKonf] = useState('');
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  const handleSaveBio = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateBiodata({
      nama_lengkap: namaLengkap.trim(),
      jenis_kelamin: jenisKelamin,
      jabatan: jabatan.trim(),
      alamat: alamat.trim(),
    });
  };

  const handleSavePw = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onChangePassword(pwLama, pwBaru, pwKonf);
    setPwMsg(res);
    if (res.ok) {
      setPwLama('');
      setPwBaru('');
      setPwKonf('');
    }
  };

  return (
    <div>
      <div className="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-blue-500 border-2 border-blue-300/40 flex items-center justify-center text-white font-bold text-xl shrink-0">
            {getInitials(user.nama_lengkap)}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg md:text-2xl font-bold truncate">
                {user.nama_lengkap}
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                  user.role === 'admin'
                    ? 'bg-amber-400/20 text-amber-200 border border-amber-300/30'
                    : 'bg-blue-400/20 text-blue-200 border border-blue-300/30'
                }`}
              >
                {user.role === 'admin' ? 'Administrator' : 'Guru'}
              </span>
            </div>
            <p className="text-xs md:text-sm text-slate-300 mt-1">
              NIP: <span className="font-mono-tabular">{user.nip}</span> &bull;{' '}
              {user.jabatan}
            </p>
          </div>
        </div>
      </div>

      <div className="px-4 md:px-8 -mt-4 space-y-5 max-w-3xl">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-1.5 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setTab('biodata')}
            className={`py-2.5 px-3 rounded-xl text-xs md:text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'biodata'
                ? 'bg-[#1E293B] dark:bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Biodata
          </button>
          <button
            type="button"
            onClick={() => setTab('password')}
            className={`py-2.5 px-3 rounded-xl text-xs md:text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'password'
                ? 'bg-[#1E293B] dark:bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Password
          </button>
          <button
            type="button"
            onClick={() => setTab('tema')}
            className={`py-2.5 px-3 rounded-xl text-xs md:text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'tema'
                ? 'bg-[#1E293B] dark:bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Tema Tampilan
          </button>
        </div>

        {tab === 'tema' ? (
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6">
            <ThemePickerContent
              colorTheme={colorTheme}
              darkMode={darkMode}
              onSelectTheme={onSelectColorTheme}
              onSetDarkMode={onSetDarkMode}
            />
          </div>
        ) : tab === 'biodata' ? (
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6 space-y-5">
            <form onSubmit={handleSaveBio} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Nama Lengkap (dengan gelar)
                </label>
                <input
                  type="text"
                  required
                  value={namaLengkap}
                  onChange={(e) => setNamaLengkap(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  No. Telepon (tidak dapat diubah)
                </label>
                <input
                  type="text"
                  value={user.no_hp}
                  readOnly
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-200 dark:bg-slate-700 text-sm text-slate-500 dark:text-slate-400 font-mono-tabular cursor-not-allowed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Jenis Kelamin
                  </label>
                  <select
                    value={jenisKelamin}
                    onChange={(e) =>
                      setJenisKelamin(e.target.value as 'L' | 'P')
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="L">Laki-laki</option>
                    <option value="P">Perempuan</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Jabatan
                  </label>
                  <input
                    type="text"
                    required
                    value={jabatan}
                    onChange={(e) => setJabatan(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Alamat
                </label>
                <textarea
                  rows={3}
                  value={alamat}
                  onChange={(e) => setAlamat(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm transition-colors"
              >
                Simpan Biodata
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-700">
              <button
                type="button"
                onClick={onLogout}
                className="w-full py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm transition-colors"
              >
                Logout
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6">
            {pwMsg && (
              <div
                className={`mb-4 p-3.5 rounded-xl text-xs font-medium border ${
                  pwMsg.ok
                    ? 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                    : 'bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
                }`}
              >
                {pwMsg.message}
              </div>
            )}
            <form onSubmit={handleSavePw} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Password Lama
                </label>
                <input
                  type="password"
                  required
                  value={pwLama}
                  onChange={(e) => setPwLama(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Password Baru (minimal 6 karakter)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pwBaru}
                  onChange={(e) => setPwBaru(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Konfirmasi Password Baru
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pwKonf}
                  onChange={(e) => setPwKonf(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm transition-colors"
              >
                Simpan Password Baru
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
