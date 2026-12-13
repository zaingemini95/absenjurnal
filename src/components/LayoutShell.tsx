import React from 'react';
import {
  BookOpen,
  Calendar,
  ClipboardCheck,
  Cloud,
  FileBarChart2,
  FileSpreadsheet,
  Home,
  Layers,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Palette,
  RefreshCw,
  Sun,
  Trash2,
  User,
  Users,
  GraduationCap,
  HardDriveDownload,
  PieChart,
  Smile,
  X,
} from 'lucide-react';
import {
  AdminTab,
  PageRoute,
  SchoolSettings,
  ThemeId,
  UserAccount,
} from '../types/app';
import { getInitials } from '../data/seedData';
import { getThemePreset } from '../data/themes';

interface LayoutShellProps {
  user: UserAccount;
  sekolah: SchoolSettings;
  route: PageRoute;
  adminTab: AdminTab;
  darkMode: boolean;
  colorTheme: ThemeId;
  sheetsConnected?: boolean;
  sheetsBusy?: boolean;
  onSyncSheets?: () => void;
  onToggleDarkMode: () => void;
  onOpenThemeModal: () => void;
  onNavigate: (route: PageRoute, adminTab?: AdminTab) => void;
  onLogout: () => void;
  flash: { type: 'success' | 'error' | 'warning'; message: string } | null;
  onDismissFlash: () => void;
  children: React.ReactNode;
}

export const LayoutShell: React.FC<LayoutShellProps> = ({
  user,
  sekolah,
  route,
  adminTab,
  darkMode,
  colorTheme,
  sheetsConnected = false,
  sheetsBusy = false,
  onSyncSheets,
  onToggleDarkMode,
  onOpenThemeModal,
  onNavigate,
  onLogout,
  flash,
  onDismissFlash,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const activeTheme = getThemePreset(colorTheme);
  const isAdmin = user.role === 'admin';
  const isLaporan =
    route === 'laporan' ||
    route === 'monitor_kelas' ||
    route === 'laporan_kehadiran' ||
    route === 'laporan_mengajar' ||
    route === 'laporan_siswa';

  const handleMobileNavigate = (targetRoute: PageRoute, targetAdminTab?: AdminTab) => {
    setMobileMenuOpen(false);
    onNavigate(targetRoute, targetAdminTab);
  };

  React.useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const navItemCls = (active: boolean) =>
    `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
      active
        ? 'bg-blue-600 text-white shadow-sm'
        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
    }`;

  return (
    <div className="min-h-screen md:flex app-canvas text-slate-900 dark:text-slate-100">
      {/* Top Navigation Menu Mobile (< md) */}
      <header className="md:hidden sticky top-0 z-40 shadow-sm">
        <div className="bg-[#1E293B] text-white px-4 h-11 flex items-center justify-between gap-3 border-b border-white/10">
          <button
            type="button"
            onClick={() => handleMobileNavigate('home')}
            className="flex items-center gap-2 min-w-0 text-left"
          >
            <BookOpen className="w-4 h-4 text-blue-300 shrink-0" />
            <span className="font-bold text-sm tracking-tight truncate">
              Absensi &amp; Jurnal
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label="Buka menu utama"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors"
          >
            {mobileMenuOpen ? (
              <X className="w-4 h-4 shrink-0" />
            ) : (
              <Menu className="w-4 h-4 shrink-0" />
            )}
            <span>Menu</span>
          </button>
        </div>

        <nav
          aria-label="Menu utama mobile"
          className="bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-700"
        >
          <div className="grid grid-cols-5 h-12 items-stretch">
            <button
              type="button"
              onClick={() => handleMobileNavigate('home')}
              className={`relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors whitespace-nowrap ${
                route === 'home'
                  ? 'text-blue-600 dark:text-blue-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Home className="w-4 h-4 shrink-0" />
              <span className="text-[11px] leading-none">Beranda</span>
              {route === 'home' && (
                <span className="absolute bottom-0 inset-x-3 h-0.5 rounded-full bg-blue-600 dark:bg-blue-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleMobileNavigate('absen')}
              className={`relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors whitespace-nowrap ${
                route === 'absen'
                  ? 'text-blue-600 dark:text-blue-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <MapPin className="w-4 h-4 shrink-0" />
              <span className="text-[11px] leading-none">Absen</span>
              {route === 'absen' && (
                <span className="absolute bottom-0 inset-x-3 h-0.5 rounded-full bg-blue-600 dark:bg-blue-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleMobileNavigate('mengajar')}
              className={`relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors whitespace-nowrap ${
                route === 'mengajar'
                  ? 'text-blue-600 dark:text-blue-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span className="text-[11px] leading-none">Mengajar</span>
              {route === 'mengajar' && (
                <span className="absolute bottom-0 inset-x-3 h-0.5 rounded-full bg-blue-600 dark:bg-blue-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleMobileNavigate('laporan')}
              className={`relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors whitespace-nowrap ${
                isLaporan
                  ? 'text-blue-600 dark:text-blue-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <FileBarChart2 className="w-4 h-4 shrink-0" />
              <span className="text-[11px] leading-none">Laporan</span>
              {isLaporan && (
                <span className="absolute bottom-0 inset-x-3 h-0.5 rounded-full bg-blue-600 dark:bg-blue-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleMobileNavigate('profil')}
              className={`relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors whitespace-nowrap ${
                route === 'profil'
                  ? 'text-blue-600 dark:text-blue-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <User className="w-4 h-4 shrink-0" />
              <span className="text-[11px] leading-none">Profil</span>
              {route === 'profil' && (
                <span className="absolute bottom-0 inset-x-3 h-0.5 rounded-full bg-blue-600 dark:bg-blue-600" />
              )}
            </button>
          </div>
        </nav>
      </header>

      {/* Drawer Menu Lengkap Mobile (< md) */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex justify-end"
          onClick={() => setMobileMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi lengkap"
        >
          <div
            className="w-72 max-w-[85vw] h-full bg-[#1E293B] text-white flex flex-col shadow-xl border-l border-slate-700/60"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-700/70 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-sm truncate">Menu Aplikasi</div>
                <div className="text-xs text-slate-400 truncate">
                  {sekolah.nama_sekolah}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3.5 space-y-1">
              <p className="px-3 text-[11px] font-semibold text-slate-400 tracking-wide mb-2">
                Menu Utama
              </p>
              <button type="button" onClick={() => handleMobileNavigate('home')} className={navItemCls(route === 'home')}>
                <Home className="w-4 h-4 shrink-0" /><span>Beranda</span>
              </button>
              <button type="button" onClick={() => handleMobileNavigate('absen')} className={navItemCls(route === 'absen')}>
                <MapPin className="w-4 h-4 shrink-0" /><span>Absen GPS</span>
              </button>
              <button type="button" onClick={() => handleMobileNavigate('mengajar')} className={navItemCls(route === 'mengajar')}>
                <BookOpen className="w-4 h-4 shrink-0" /><span>Mengajar &amp; Jurnal</span>
              </button>
              <button type="button" onClick={() => handleMobileNavigate('penilaian_akademik')} className={navItemCls(route === 'penilaian_akademik')}>
                <ClipboardCheck className="w-4 h-4 shrink-0" /><span>Penilaian Akademik</span>
              </button>
              <button type="button" onClick={() => handleMobileNavigate('penilaian_sikap')} className={navItemCls(route === 'penilaian_sikap')}>
                <Smile className="w-4 h-4 shrink-0" /><span>Penilaian Sikap</span>
              </button>
              <button type="button" onClick={() => handleMobileNavigate('kategori_penilaian')} className={navItemCls(route === 'kategori_penilaian')}>
                <PieChart className="w-4 h-4 shrink-0" /><span>Kategori Penilaian (%)</span>
              </button>
              <button type="button" onClick={() => handleMobileNavigate('leger_penilaian')} className={navItemCls(route === 'leger_penilaian')}>
                <FileSpreadsheet className="w-4 h-4 shrink-0" /><span>Leger Penilaian</span>
              </button>
              <button type="button" onClick={() => handleMobileNavigate('jadwal_guru')} className={navItemCls(route === 'jadwal_guru')}>
                <Calendar className="w-4 h-4 shrink-0" /><span>Jadwal Mengajar Saya</span>
              </button>
              <button type="button" onClick={() => handleMobileNavigate('laporan')} className={navItemCls(isLaporan)}>
                <FileBarChart2 className="w-4 h-4 shrink-0" /><span>Pusat Laporan</span>
              </button>
              <button type="button" onClick={() => handleMobileNavigate('profil')} className={navItemCls(route === 'profil')}>
                <User className="w-4 h-4 shrink-0" /><span>Profil Saya</span>
              </button>

              {isAdmin && (
                <div className="pt-3 mt-3 border-t border-slate-700/70 space-y-1">
                  <p className="px-3 text-[11px] font-semibold text-amber-300 tracking-wide mb-2">
                    Panel Administrator
                  </p>
                  <button type="button" onClick={() => handleMobileNavigate('admin_master', 'lokasi')} className={navItemCls(route === 'admin_master' && adminTab === 'lokasi')}>
                    <MapPin className="w-4 h-4 shrink-0" /><span>Lokasi &amp; Radius</span>
                  </button>
                  <button type="button" onClick={() => handleMobileNavigate('admin_master', 'siswa')} className={navItemCls(route === 'admin_master' && adminTab === 'siswa')}>
                    <GraduationCap className="w-4 h-4 shrink-0" /><span>Kelola Siswa</span>
                  </button>
                  <button type="button" onClick={() => handleMobileNavigate('admin_master', 'guru')} className={navItemCls(route === 'admin_master' && adminTab === 'guru')}>
                    <Users className="w-4 h-4 shrink-0" /><span>Kelola Guru</span>
                  </button>
                  <button type="button" onClick={() => handleMobileNavigate('admin_master', 'kehadiran_mingguan')} className={navItemCls(route === 'admin_master' && adminTab === 'kehadiran_mingguan')}>
                    <Calendar className="w-4 h-4 shrink-0" /><span>Kehadiran Mingguan</span>
                  </button>
                  <button type="button" onClick={() => handleMobileNavigate('admin_master', 'kelas_mapel')} className={navItemCls(route === 'admin_master' && adminTab === 'kelas_mapel')}>
                    <Layers className="w-4 h-4 shrink-0" /><span>Kelas &amp; Mapel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMobileNavigate('admin_master', 'backup')}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                      route === 'admin_master' && adminTab === 'backup'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-emerald-300 hover:bg-emerald-950/60 hover:text-emerald-200'
                    }`}
                  >
                    <HardDriveDownload className="w-4 h-4 shrink-0" /><span>Backup Data</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMobileNavigate('admin_master', 'sheets_sync')}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                      route === 'admin_master' && adminTab === 'sheets_sync'
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'text-sky-300 hover:bg-sky-950/60 hover:text-sky-200'
                    }`}
                  >
                    <Cloud className="w-4 h-4 shrink-0" /><span>Google Sheets Sync</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMobileNavigate('admin_master', 'hapus_data')}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                      route === 'admin_master' && adminTab === 'hapus_data'
                        ? 'bg-red-600 text-white shadow-sm'
                        : 'text-red-300 hover:bg-red-950/60 hover:text-red-200'
                    }`}
                  >
                    <Trash2 className="w-4 h-4 shrink-0" /><span>Hapus Semua Data</span>
                  </button>
                </div>
              )}
            </nav>

            <div className="p-3.5 border-t border-slate-700/70 space-y-2.5">
              {sheetsConnected && onSyncSheets && (
                <button
                  type="button"
                  disabled={sheetsBusy}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSyncSheets();
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-50 text-xs font-medium text-sky-200 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${sheetsBusy ? 'animate-spin' : ''}`} />
                  <span>{sheetsBusy ? 'Menyinkronkan...' : 'Sinkronkan Sheets'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenThemeModal();
                }}
                className="w-full px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-100 flex items-center justify-between gap-2 transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Palette className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Tema: {activeTheme.name}</span>
                </span>
                <span
                  className="w-3 h-3 rounded-full border border-white/40 shrink-0"
                  style={{ backgroundColor: activeTheme.accent }}
                />
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 transition-colors"
                >
                  {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  <span className="whitespace-nowrap">{darkMode ? 'Terang' : 'Gelap'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="px-2.5 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-xs font-medium text-red-200 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 bg-[#1E293B] text-white z-30 border-r border-slate-700/60">
        <div className="p-5 border-b border-slate-700/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-300 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm tracking-tight truncate">
                Absensi &amp; Jurnal
              </div>
              <div className="text-xs text-slate-400 truncate">
                {sekolah.nama_sekolah}
              </div>
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-4 space-y-1.5">
          <p className="px-3 text-[11px] font-semibold text-slate-400 tracking-wide mb-2">
            Menu Utama
          </p>

          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={navItemCls(route === 'home')}
          >
            <Home className="w-5 h-5 shrink-0" />
            <span>Beranda</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('absen')}
            className={navItemCls(route === 'absen')}
          >
            <MapPin className="w-5 h-5 shrink-0" />
            <span>Absen GPS</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('mengajar')}
            className={navItemCls(route === 'mengajar')}
          >
            <BookOpen className="w-5 h-5 shrink-0" />
            <span>Mengajar &amp; Jurnal</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('penilaian_akademik')}
            className={navItemCls(route === 'penilaian_akademik')}
          >
            <ClipboardCheck className="w-5 h-5 shrink-0" />
            <span>Penilaian Akademik</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('penilaian_sikap')}
            className={navItemCls(route === 'penilaian_sikap')}
          >
            <Smile className="w-5 h-5 shrink-0" />
            <span>Penilaian Sikap</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('kategori_penilaian')}
            className={navItemCls(route === 'kategori_penilaian')}
          >
            <PieChart className="w-5 h-5 shrink-0" />
            <span>Kategori Penilaian (%)</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('leger_penilaian')}
            className={navItemCls(route === 'leger_penilaian')}
          >
            <FileSpreadsheet className="w-5 h-5 shrink-0" />
            <span>Leger Penilaian</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('jadwal_guru')}
            className={navItemCls(route === 'jadwal_guru')}
          >
            <Calendar className="w-5 h-5 shrink-0" />
            <span>Jadwal Mengajar Saya</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('laporan')}
            className={navItemCls(isLaporan)}
          >
            <FileBarChart2 className="w-5 h-5 shrink-0" />
            <span>Pusat Laporan</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('profil')}
            className={navItemCls(route === 'profil')}
          >
            <User className="w-5 h-5 shrink-0" />
            <span>Profil Saya</span>
          </button>

          {isAdmin && (
            <div className="pt-4 mt-4 border-t border-slate-700/70 space-y-1">
              <p className="px-3 text-[11px] font-semibold text-amber-300 tracking-wide mb-2">
                Panel Administrator
              </p>
              <button
                type="button"
                onClick={() => onNavigate('admin_master', 'lokasi')}
                className={navItemCls(
                  route === 'admin_master' && adminTab === 'lokasi'
                )}
              >
                <MapPin className="w-4 h-4 shrink-0" />
                <span>Lokasi &amp; Radius</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin_master', 'siswa')}
                className={navItemCls(
                  route === 'admin_master' && adminTab === 'siswa'
                )}
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span>Kelola Siswa</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin_master', 'guru')}
                className={navItemCls(
                  route === 'admin_master' && adminTab === 'guru'
                )}
              >
                <Users className="w-4 h-4 shrink-0" />
                <span>Kelola Guru</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin_master', 'kehadiran_mingguan')}
                className={navItemCls(
                  route === 'admin_master' && adminTab === 'kehadiran_mingguan'
                )}
              >
                <Calendar className="w-4 h-4 shrink-0" />
                <span>Kehadiran Mingguan</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin_master', 'kelas_mapel')}
                className={navItemCls(
                  route === 'admin_master' && adminTab === 'kelas_mapel'
                )}
              >
                <Layers className="w-4 h-4 shrink-0" />
                <span>Kelas &amp; Mapel</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin_master', 'backup')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                  route === 'admin_master' && adminTab === 'backup'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-emerald-300 hover:bg-emerald-950/60 hover:text-emerald-200'
                }`}
              >
                <HardDriveDownload className="w-4 h-4 shrink-0" />
                <span>Backup Data</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin_master', 'sheets_sync')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                  route === 'admin_master' && adminTab === 'sheets_sync'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-sky-300 hover:bg-sky-950/60 hover:text-sky-200'
                }`}
              >
                <Cloud className="w-4 h-4 shrink-0" />
                <span>Google Sheets Sync</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin_master', 'hapus_data')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                  route === 'admin_master' && adminTab === 'hapus_data'
                    ? 'bg-red-600 text-white shadow-sm'
                    : 'text-red-300 hover:bg-red-950/60 hover:text-red-200'
                }`}
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>Hapus Semua Data</span>
              </button>
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-slate-700/70 space-y-3">
          <div className="flex items-center gap-3 px-1">
            <div className="w-9 h-9 rounded-full bg-blue-500 flex items-center justify-center text-white font-bold text-xs shrink-0">
              {getInitials(user.nama_lengkap)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">
                {user.nama_lengkap}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {isAdmin ? 'Administrator' : 'Guru'}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {sheetsConnected && onSyncSheets && (
              <button
                type="button"
                disabled={sheetsBusy}
                onClick={onSyncSheets}
                className="w-full px-3 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-50 text-xs font-medium text-sky-200 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 shrink-0 ${sheetsBusy ? 'animate-spin' : ''}`}
                />
                <span>{sheetsBusy ? 'Menyinkronkan...' : 'Sinkronkan Sheets'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenThemeModal}
              className="w-full px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-100 flex items-center justify-between gap-2 transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Palette className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Tema: {activeTheme.name}</span>
              </span>
              <span
                className="w-3 h-3 rounded-full border border-white/40 shrink-0"
                style={{ backgroundColor: activeTheme.accent }}
              />
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onToggleDarkMode}
                className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 transition-colors"
              >
                {darkMode ? (
                  <Sun className="w-3.5 h-3.5" />
                ) : (
                  <Moon className="w-3.5 h-3.5" />
                )}
                <span className="whitespace-nowrap">
                  {darkMode ? 'Terang' : 'Gelap'}
                </span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="px-2.5 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-xs font-medium text-red-200 flex items-center justify-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 lg:pl-72 min-w-0 pb-10">
        <div className="max-w-6xl mx-auto">
          {flash && (
            <div className="px-4 md:px-8 pt-4">
              <div
                className={`p-4 rounded-2xl border text-sm flex items-start justify-between gap-3 ${
                  flash.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                    : flash.type === 'warning'
                    ? 'bg-amber-50 dark:bg-amber-900/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                    : 'bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
                }`}
              >
                <span>{flash.message}</span>
                <button
                  type="button"
                  onClick={onDismissFlash}
                  className="text-xs font-semibold opacity-75 hover:opacity-100 shrink-0"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}
          {children}
        </div>
      </main>
    </div>
  );
};
