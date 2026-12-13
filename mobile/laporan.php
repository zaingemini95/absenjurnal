<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$pageTitle = 'Pusat Laporan';
$activeNav = 'laporan';
$sekolah = get_pengaturan_sekolah($pdo);

require_once __DIR__ . '/includes/header.php';
?>

<div class="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
  <h1 class="text-xl md:text-2xl font-bold">Laporan</h1>
  <p class="text-xs md:text-sm text-slate-300 mt-1">Pilih jenis laporan yang ingin dilihat</p>
</div>

<div class="px-4 md:px-8 -mt-4">
  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
    <!-- 1. Monitor Kelas -->
    <a href="monitor_kelas.php" class="group bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 p-5 flex items-center gap-4 transition-all">
      <div class="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      </div>
      <div class="flex-1 min-w-0">
        <h2 class="text-sm md:text-base font-bold text-slate-900 dark:text-white">Monitor Kelas</h2>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Status mengajar dan absen siswa per kelas</p>
      </div>
      <svg class="w-5 h-5 text-slate-400 group-hover:text-blue-500 group-hover:translate-x-0.5 transition-all shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
      </svg>
    </a>

    <!-- 2. Kehadiranku -->
    <a href="laporan_kehadiran.php" class="group bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-500 p-5 flex items-center gap-4 transition-all">
      <div class="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      </div>
      <div class="flex-1 min-w-0">
        <h2 class="text-sm md:text-base font-bold text-slate-900 dark:text-white">Kehadiranku</h2>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Rekap absen saya per bulan</p>
      </div>
      <svg class="w-5 h-5 text-slate-400 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
      </svg>
    </a>

    <!-- 3. Mengajar (Jurnal) -->
    <a href="laporan_mengajar.php" class="group bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 hover:border-amber-400 dark:hover:border-amber-500 p-5 flex items-center gap-4 transition-all">
      <div class="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
      </div>
      <div class="flex-1 min-w-0">
        <h2 class="text-sm md:text-base font-bold text-slate-900 dark:text-white">Mengajar (Jurnal)</h2>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Riwayat jurnal dan materi mengajar</p>
      </div>
      <svg class="w-5 h-5 text-slate-400 group-hover:text-amber-500 group-hover:translate-x-0.5 transition-all shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
      </svg>
    </a>

    <!-- 4. Kehadiran Siswa per Siswa -->
    <a href="laporan_siswa.php" class="group bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 p-5 flex items-center gap-4 transition-all">
      <div class="w-12 h-12 rounded-2xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      </div>
      <div class="flex-1 min-w-0">
        <h2 class="text-sm md:text-base font-bold text-slate-900 dark:text-white">Kehadiran Siswa</h2>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Rekap kehadiran per hari, per bulan &amp; export PDF</p>
      </div>
      <svg class="w-5 h-5 text-slate-400 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition-all shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
      </svg>
    </a>

    <!-- 5. Leger Penilaian Akademik & Sikap -->
    <a href="leger_penilaian.php" class="group bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 hover:border-violet-400 dark:hover:border-violet-500 p-5 flex items-center gap-4 transition-all">
      <div class="w-12 h-12 rounded-2xl bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
        </svg>
      </div>
      <div class="flex-1 min-w-0">
        <h2 class="text-sm md:text-base font-bold text-slate-900 dark:text-white">Leger Penilaian (Akademik &amp; Sikap)</h2>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Leger kelas (Admin/Wali Kelas) &amp; leger mapel guru (PDF/Excel)</p>
      </div>
      <svg class="w-5 h-5 text-slate-400 group-hover:text-violet-500 group-hover:translate-x-0.5 transition-all shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
      </svg>
    </a>
  </div>
</div>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
