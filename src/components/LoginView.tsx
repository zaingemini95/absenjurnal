import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Database,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  MapPin,
  Moon,
  Palette,
  RefreshCw,
  Sun,
  Upload,
} from 'lucide-react';
import { GoogleSheetsConfig, SchoolSettings } from '../types/app';
import { formatIndonesianDate } from '../data/seedData';
import { verifySyncConfirmPassword } from '../services/googleSheetsSync';

interface LoginViewProps {
  sekolah: SchoolSettings;
  darkMode: boolean;
  sheetsConfig: GoogleSheetsConfig;
  sheetsBusy: boolean;
  onToggleDarkMode: () => void;
  onOpenThemeModal: () => void;
  onConnectAndPullSheets: (
    url: string,
    key: string
  ) => Promise<{ ok: boolean; message: string }>;
  onConnectAndPushSheets: (
    url: string,
    key: string
  ) => Promise<{ ok: boolean; message: string }>;
  onLogin: (
    identitas: string,
    password: string
  ) => Promise<string | null> | string | null;
}

export const LoginView: React.FC<LoginViewProps> = ({
  sekolah,
  darkMode,
  sheetsConfig,
  sheetsBusy,
  onToggleDarkMode,
  onOpenThemeModal,
  onConnectAndPullSheets,
  onConnectAndPushSheets,
  onLogin,
}) => {
  const [identitas, setIdentitas] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Syncron Database state (dilindungi password konfirmasi)
  const [syncStage, setSyncStage] = useState<'closed' | 'password' | 'unlocked'>(
    'closed'
  );
  const [syncPassInput, setSyncPassInput] = useState('');
  const [showSyncPass, setShowSyncPass] = useState(false);
  const [syncPassError, setSyncPassError] = useState<string | null>(null);
  const [sheetsUrl, setSheetsUrl] = useState(sheetsConfig.webAppUrl);
  const [sheetsKey, setSheetsKey] = useState(sheetsConfig.syncKey);
  const [syncFeedback, setSyncFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [justSyncedNotice, setJustSyncedNotice] = useState<string | null>(null);

  const isDatabaseSynced = Boolean(
    sheetsConfig.webAppUrl &&
      sheetsConfig.lastSyncAt &&
      !sheetsConfig.lastSyncError
  );

  useEffect(() => {
    setSheetsUrl(sheetsConfig.webAppUrl);
    setSheetsKey(sheetsConfig.syncKey);
  }, [sheetsConfig.webAppUrl, sheetsConfig.syncKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoggingIn(true);
    try {
      const err = await onLogin(identitas.trim(), password);
      if (err) setError(err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleCloseSync = () => {
    setSyncStage('closed');
    setSyncPassInput('');
    setSyncPassError(null);
    setSyncFeedback(null);
  };

  const handleVerifySyncPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSyncPassError(null);
    const ok = await verifySyncConfirmPassword(syncPassInput.trim());
    if (!ok) {
      setSyncPassError('Password konfirmasi salah. Akses Syncron Database ditolak.');
      return;
    }
    setSyncPassInput('');
    setSyncFeedback(null);
    setSyncStage('unlocked');
  };

  const handlePullSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setSyncFeedback(null);
    const res = await onConnectAndPullSheets(sheetsUrl.trim(), sheetsKey.trim());
    if (res.ok) {
      handleCloseSync();
      setJustSyncedNotice(res.message);
    } else {
      setSyncFeedback(res);
    }
  };

  const handlePushSync = async () => {
    setSyncFeedback(null);
    const res = await onConnectAndPushSheets(sheetsUrl.trim(), sheetsKey.trim());
    if (res.ok) {
      handleCloseSync();
      setJustSyncedNotice(res.message);
    } else {
      setSyncFeedback(res);
    }
  };

  return (
    <div className="min-h-screen app-canvas flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl bg-white dark:bg-slate-800 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="md:col-span-5 bg-[#1E293B] text-white p-7 md:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-8">
              <div className="w-11 h-11 rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-300 shrink-0">
                <BookOpen className="w-6 h-6" />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenThemeModal}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-slate-100 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span>Tema</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-slate-100 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  {darkMode ? (
                    <Sun className="w-3.5 h-3.5" />
                  ) : (
                    <Moon className="w-3.5 h-3.5" />
                  )}
                  <span>{darkMode ? 'Terang' : 'Gelap'}</span>
                </button>
              </div>
            </div>

            <h1 className="text-2xl md:text-3xl font-bold tracking-tight leading-snug mb-3">
              Sistem Informasi Absensi Guru &amp; Jurnal Mengajar
            </h1>
            <p className="text-slate-300 text-sm leading-relaxed mb-6">
              {sekolah.nama_sekolah} &middot; {sekolah.alamat}
            </p>

            <div className="space-y-3 border-t border-slate-700/80 pt-6 text-sm text-slate-300">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Absensi GPS tervalidasi koordinat dan radius sekolah (
                  <span className="font-mono-tabular text-white">
                    {sekolah.radius_meter}m
                  </span>
                  ) tanpa QR Code.
                </span>
              </div>
              <div className="flex items-start gap-3">
                <FileText className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                <span>
                  Pengisian Jurnal Mengajar dan Absensi Siswa menyatu dalam satu
                  formulir terpadu.
                </span>
              </div>
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Pembagian hak akses Multi-User (Administrator &amp; Guru)
                  dalam 1 database.
                </span>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-slate-700/70 text-xs text-slate-400">
            {formatIndonesianDate(undefined, true)}
          </div>
        </div>

        <div className="md:col-span-7 p-7 md:p-10 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white">
              Masuk ke Akun Anda
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Gunakan No. HP atau NIP yang terdaftar di sistem sekolah.
            </p>
          </div>

          {error && (
            <div className="mb-5 p-4 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm">
              {error}
            </div>
          )}

          {justSyncedNotice && (
            <div className="mb-5 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-sm flex items-start justify-between gap-3">
              <span>{justSyncedNotice}</span>
              <button
                type="button"
                onClick={() => setJustSyncedNotice(null)}
                className="text-xs font-semibold opacity-75 hover:opacity-100 shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="login-identitas"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                No. HP atau NIP
              </label>
              <input
                id="login-identitas"
                type="text"
                required
                value={identitas}
                onChange={(e) => setIdentitas(e.target.value)}
                placeholder="Masukkan No. HP atau NIP"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/60 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password Anda"
                  className="w-full px-4 py-3 pr-12 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/60 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Tampilkan password"
                >
                  {showPassword ? (
                    <EyeOff className="w-5 h-5" />
                  ) : (
                    <Eye className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-3.5 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-sm shadow-sm transition-colors flex items-center justify-center gap-2"
            >
              <span>{isLoggingIn ? 'Memverifikasi...' : 'Masuk Aplikasi'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Syncron Database (hanya tampil jika database belum tersinkron) */}
          {!isDatabaseSynced && (
            <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-700">
              {syncStage === 'closed' && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Sinkronisasi Database Server</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSyncPassError(null);
                      setSyncPassInput('');
                      setSyncStage('password');
                    }}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Syncron Database</span>
                  </button>
                </div>
              )}

              {syncStage === 'password' && (
                <form
                  onSubmit={handleVerifySyncPassword}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-white">
                      <KeyRound className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>Konfirmasi Password Syncron Database</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCloseSync}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      Batal
                    </button>
                  </div>

                  {syncPassError && (
                    <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                      {syncPassError}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <input
                        type={showSyncPass ? 'text' : 'password'}
                        required
                        autoFocus
                        value={syncPassInput}
                        onChange={(e) => setSyncPassInput(e.target.value)}
                        placeholder="Masukkan password konfirmasi"
                        className="w-full px-3.5 py-2 pr-10 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSyncPass((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        aria-label="Tampilkan password konfirmasi"
                      >
                        {showSyncPass ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap"
                    >
                      Buka Syncron
                    </button>
                  </div>
                </form>
              )}

              {syncStage === 'unlocked' && (
                <div className="p-4 rounded-2xl border border-sky-200 dark:border-sky-800/60 bg-sky-50/50 dark:bg-slate-900/40 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Database className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                        <span>Syncron Database</span>
                      </div>
                      {sheetsConfig.lastSyncAt && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
                          Terakhir:{' '}
                          {new Date(sheetsConfig.lastSyncAt).toLocaleString('id-ID')}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleCloseSync}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                    >
                      Kunci &amp; Tutup
                    </button>
                  </div>

                  <form onSubmit={handlePullSync} className="space-y-2.5">
                    <div>
                      <label
                        htmlFor="login-sync-url"
                        className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                      >
                        Web App URL Database (/exec)
                      </label>
                      <input
                        id="login-sync-url"
                        type="url"
                        required
                        value={sheetsUrl}
                        onChange={(e) => setSheetsUrl(e.target.value)}
                        placeholder="https://script.google.com/macros/s/.../exec"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-mono-tabular text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <input
                        type="password"
                        value={sheetsKey}
                        onChange={(e) => setSheetsKey(e.target.value)}
                        placeholder="Kunci Sinkronisasi (opsional)"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-mono-tabular text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="submit"
                        disabled={sheetsBusy}
                        className="w-full py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${sheetsBusy ? 'animate-spin' : ''}`}
                        />
                        <span>
                          {sheetsBusy ? 'Menyinkronkan...' : 'Tarik Database (Pull)'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={sheetsBusy || !sheetsUrl.trim()}
                        onClick={handlePushSync}
                        className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Kirim Database (Push)</span>
                      </button>
                    </div>
                  </form>

                  {syncFeedback && (
                    <div
                      className={`p-2.5 rounded-xl text-xs border ${
                        syncFeedback.ok
                          ? 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                          : 'bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {syncFeedback.message}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
