import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  FileText,
  Lock,
  MapPin,
  Moon,
  Palette,
  Sun,
} from 'lucide-react';
import { SchoolSettings } from '../types/app';
import { formatIndonesianDate } from '../data/seedData';

interface LoginViewProps {
  sekolah: SchoolSettings;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenThemeModal: () => void;
  onLogin: (
    identitas: string,
    password: string
  ) => Promise<string | null> | string | null;
}

export const LoginView: React.FC<LoginViewProps> = ({
  sekolah,
  darkMode,
  onToggleDarkMode,
  onOpenThemeModal,
  onLogin,
}) => {
  const [identitas, setIdentitas] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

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
        </div>
      </div>
    </div>
  );
};
