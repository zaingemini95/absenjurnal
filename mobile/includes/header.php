<?php
declare(strict_types=1);

$pageTitle = $pageTitle ?? 'Absensi & Jurnal Mengajar';
$activeNav = $activeNav ?? 'home';
$user = current_user();
$sekolah = $sekolah ?? get_pengaturan_sekolah($pdo);
$flash = get_flash();
$userIsAdmin = is_admin();
$inisial = inisial_nama($user['nama_lengkap'] ?? 'U');
?>
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title><?= e($pageTitle) ?> — <?= e($sekolah['nama_sekolah']) ?></title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <?php require_once __DIR__ . '/../../config/theme_styles.php'; ?>
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          fontFamily: {
            sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
            mono: ['"JetBrains Mono"', 'monospace'],
          }
        }
      }
    };
  </script>
  <!-- SheetJS untuk Import & Export Excel (.xlsx) per kolom -->
  <script src="https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js"></script>
  <!-- jsPDF & AutoTable untuk Cetak Penilaian PDF -->
  <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.4/jspdf.plugin.autotable.min.js"></script>
  <style>
    .tabular-nums { font-variant-numeric: tabular-nums; }
    @media (max-width: 767px) {
      .pb-safe { padding-bottom: env(safe-area-inset-bottom, 0px); }
    }
  </style>
</head>
<body class="app-canvas text-slate-900 dark:text-slate-100 min-h-screen transition-colors">

<div class="min-h-screen md:flex">
  <!-- Top Navigation Menu Khusus Layar Mobile (< md) -->
  <header class="md:hidden sticky top-0 z-40 shadow-sm">
    <div class="bg-[#1E293B] text-white px-4 h-11 flex items-center justify-between gap-3 border-b border-white/10">
      <a href="index.php" class="flex items-center gap-2 min-w-0">
        <svg class="w-4 h-4 text-blue-300 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
        <span class="font-bold text-sm tracking-tight truncate">Absensi &amp; Jurnal</span>
      </a>
      <button type="button" onclick="openMobileMenuDrawer()" aria-label="Buka menu lengkap" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors">
        <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" />
        </svg>
        <span>Menu</span>
      </button>
    </div>
    <nav aria-label="Menu utama mobile" class="bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-700">
      <div class="grid grid-cols-5 h-12 items-stretch">
        <a href="index.php" class="relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors whitespace-nowrap <?= $activeNav === 'home' ? 'text-blue-600 dark:text-blue-400 font-semibold' : 'text-slate-500 dark:text-slate-400' ?>">
          <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
          </svg>
          <span class="text-[11px] leading-none">Beranda</span>
          <?php if ($activeNav === 'home'): ?><span class="absolute bottom-0 inset-x-3 h-0.5 rounded-full bg-blue-600 dark:bg-blue-600"></span><?php endif; ?>
        </a>
        <a href="absen.php" class="relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors whitespace-nowrap <?= $activeNav === 'absen' ? 'text-blue-600 dark:text-blue-400 font-semibold' : 'text-slate-500 dark:text-slate-400' ?>">
          <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <span class="text-[11px] leading-none">Absen</span>
          <?php if ($activeNav === 'absen'): ?><span class="absolute bottom-0 inset-x-3 h-0.5 rounded-full bg-blue-600 dark:bg-blue-600"></span><?php endif; ?>
        </a>
        <a href="mengajar.php" class="relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors whitespace-nowrap <?= $activeNav === 'mengajar' ? 'text-blue-600 dark:text-blue-400 font-semibold' : 'text-slate-500 dark:text-slate-400' ?>">
          <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
          <span class="text-[11px] leading-none">Mengajar</span>
          <?php if ($activeNav === 'mengajar'): ?><span class="absolute bottom-0 inset-x-3 h-0.5 rounded-full bg-blue-600 dark:bg-blue-600"></span><?php endif; ?>
        </a>
        <a href="laporan.php" class="relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors whitespace-nowrap <?= $activeNav === 'laporan' ? 'text-blue-600 dark:text-blue-400 font-semibold' : 'text-slate-500 dark:text-slate-400' ?>">
          <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <span class="text-[11px] leading-none">Laporan</span>
          <?php if ($activeNav === 'laporan'): ?><span class="absolute bottom-0 inset-x-3 h-0.5 rounded-full bg-blue-600 dark:bg-blue-600"></span><?php endif; ?>
        </a>
        <a href="profil.php" class="relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors whitespace-nowrap <?= $activeNav === 'profil' ? 'text-blue-600 dark:text-blue-400 font-semibold' : 'text-slate-500 dark:text-slate-400' ?>">
          <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
          <span class="text-[11px] leading-none">Profil</span>
          <?php if ($activeNav === 'profil'): ?><span class="absolute bottom-0 inset-x-3 h-0.5 rounded-full bg-blue-600 dark:bg-blue-600"></span><?php endif; ?>
        </a>
      </div>
    </nav>
  </header>

  <!-- Drawer Menu Lengkap Mobile (< md) -->
  <div id="mobile-menu-drawer" class="md:hidden fixed inset-0 z-50 hidden bg-slate-900/60 backdrop-blur-sm flex justify-end" onclick="closeMobileMenuDrawer()" role="dialog" aria-modal="true" aria-label="Menu navigasi lengkap">
    <div class="w-72 max-w-[85vw] h-full bg-[#1E293B] text-white flex flex-col shadow-xl border-l border-slate-700/60" onclick="event.stopPropagation()">
      <div class="p-4 border-b border-slate-700/70 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="font-bold text-sm truncate">Menu Aplikasi</div>
          <div class="text-xs text-slate-400 truncate"><?= e($sekolah['nama_sekolah']) ?></div>
        </div>
        <button type="button" onclick="closeMobileMenuDrawer()" aria-label="Tutup menu" class="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <nav class="flex-1 overflow-y-auto p-3.5 space-y-1 text-sm">
        <p class="px-3 text-[11px] font-semibold text-slate-400 tracking-wide mb-2">Menu Guru &amp; Umum</p>
        <a href="index.php" class="block px-3 py-2.5 rounded-xl font-medium <?= $activeNav === 'home' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Beranda</a>
        <a href="absen.php" class="block px-3 py-2.5 rounded-xl font-medium <?= $activeNav === 'absen' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Absen GPS</a>
        <a href="mengajar.php" class="block px-3 py-2.5 rounded-xl font-medium <?= $activeNav === 'mengajar' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Mengajar &amp; Jurnal</a>
        <a href="penilaian_akademik.php" class="block px-3 py-2.5 rounded-xl font-medium <?= $activeNav === 'penilaian_akademik' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Penilaian Akademik</a>
        <a href="penilaian_sikap.php" class="block px-3 py-2.5 rounded-xl font-medium <?= $activeNav === 'penilaian_sikap' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Penilaian Sikap</a>
        <a href="kategori_penilaian.php" class="block px-3 py-2.5 rounded-xl font-medium <?= $activeNav === 'kategori_penilaian' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Kategori Penilaian (%)</a>
        <a href="leger_penilaian.php" class="block px-3 py-2.5 rounded-xl font-medium <?= $activeNav === 'leger_penilaian' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Leger Penilaian</a>
        <a href="jadwal_guru.php" class="block px-3 py-2.5 rounded-xl font-medium <?= $activeNav === 'jadwal' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Jadwal Mengajar Saya</a>
        <a href="laporan.php" class="block px-3 py-2.5 rounded-xl font-medium <?= $activeNav === 'laporan' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Pusat Laporan</a>
        <a href="profil.php" class="block px-3 py-2.5 rounded-xl font-medium <?= $activeNav === 'profil' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Profil Saya</a>
        <?php if ($userIsAdmin): ?>
          <div class="pt-3 mt-3 border-t border-slate-700/70 space-y-1">
            <p class="px-3 text-[11px] font-semibold text-amber-300 tracking-wide mb-2">Panel Administrator</p>
            <a href="admin_master.php?tab=lokasi" class="block px-3 py-2 rounded-xl font-medium <?= ($activeNav === 'admin' && ($_GET['tab'] ?? 'lokasi') === 'lokasi') ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Lokasi, Radius &amp; Jam</a>
            <a href="admin_master.php?tab=siswa" class="block px-3 py-2 rounded-xl font-medium <?= ($activeNav === 'admin' && ($_GET['tab'] ?? '') === 'siswa') ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Kelola Siswa</a>
            <a href="admin_master.php?tab=guru" class="block px-3 py-2 rounded-xl font-medium <?= ($activeNav === 'admin' && ($_GET['tab'] ?? '') === 'guru') ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Kelola Guru</a>
            <a href="admin_master.php?tab=kehadiran_mingguan" class="block px-3 py-2 rounded-xl font-medium <?= ($activeNav === 'admin' && ($_GET['tab'] ?? '') === 'kehadiran_mingguan') ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Kehadiran Mingguan</a>
            <a href="admin_master.php?tab=kelas_mapel" class="block px-3 py-2 rounded-xl font-medium <?= ($activeNav === 'admin' && ($_GET['tab'] ?? '') === 'kelas_mapel') ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">Kelas &amp; Mapel</a>
            <a href="admin_master.php?tab=backup" class="block px-3 py-2 rounded-xl font-medium <?= ($activeNav === 'admin' && ($_GET['tab'] ?? '') === 'backup') ? 'bg-emerald-600 text-white' : 'text-emerald-300 hover:bg-emerald-950/60 hover:text-emerald-200' ?>">Backup Data</a>
            <a href="admin_master.php?tab=hapus_data" class="block px-3 py-2 rounded-xl font-medium <?= ($activeNav === 'admin' && ($_GET['tab'] ?? '') === 'hapus_data') ? 'bg-red-600 text-white' : 'text-red-300 hover:bg-red-950/60 hover:text-red-200' ?>">Hapus Semua Data</a>
          </div>
        <?php endif; ?>
      </nav>
      <div class="p-3.5 border-t border-slate-700/70 space-y-2.5">
        <button type="button" onclick="closeMobileMenuDrawer(); openThemeModal();" class="w-full px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-100 flex items-center justify-between gap-2 transition-colors">
          <span class="truncate active-theme-name">Tema: Navy Klasik</span>
          <span class="active-theme-dot w-3 h-3 rounded-full border border-white/40 shrink-0" style="background-color: #2563EB;"></span>
        </button>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" onclick="toggleDarkMode()" class="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 transition-colors">
            <span class="dark-mode-label whitespace-nowrap">Gelap</span>
          </button>
          <a href="../logout.php" class="px-2.5 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-xs font-medium text-red-200 flex items-center justify-center gap-1.5 transition-colors">Logout</a>
        </div>
      </div>
    </div>
  </div>

  <!-- Sidebar Desktop Adaptif (>= md) -->
  <aside class="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 bg-[#1E293B] text-white z-30 border-r border-slate-700/60">
    <div class="p-5 border-b border-slate-700/70">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-300 shrink-0">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
        </div>
        <div class="min-w-0">
          <div class="font-bold text-sm tracking-tight truncate">Absensi &amp; Jurnal</div>
          <div class="text-xs text-slate-400 truncate"><?= e($sekolah['nama_sekolah']) ?></div>
        </div>
      </div>
    </div>

    <nav class="flex-1 overflow-y-auto p-4 space-y-1.5">
      <p class="px-3 text-[11px] font-semibold text-slate-400 tracking-wide mb-2">Menu Guru &amp; Umum</p>

      <a href="index.php" class="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors <?= $activeNav === 'home' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
        <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
        <span>Beranda</span>
      </a>

      <a href="absen.php" class="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors <?= $activeNav === 'absen' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
        <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
          <path stroke-linecap="round" stroke-linejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
        <span>Absen GPS</span>
      </a>

      <a href="mengajar.php" class="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors <?= $activeNav === 'mengajar' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
        <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
        <span>Mengajar &amp; Jurnal</span>
      </a>

      <a href="penilaian_akademik.php" class="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors <?= $activeNav === 'penilaian_akademik' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
        <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
        </svg>
        <span>Penilaian Akademik</span>
      </a>

      <a href="penilaian_sikap.php" class="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors <?= $activeNav === 'penilaian_sikap' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
        <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <span>Penilaian Sikap</span>
      </a>

      <a href="kategori_penilaian.php" class="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors <?= $activeNav === 'kategori_penilaian' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
        <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
          <path stroke-linecap="round" stroke-linejoin="round" d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
        </svg>
        <span>Kategori Penilaian (%)</span>
      </a>

      <a href="leger_penilaian.php" class="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors <?= $activeNav === 'leger_penilaian' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
        <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
        </svg>
        <span>Leger Penilaian</span>
      </a>

      <a href="jadwal_guru.php" class="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors <?= $activeNav === 'jadwal' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
        <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
        <span>Jadwal Mengajar Saya</span>
      </a>

      <a href="laporan.php" class="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors <?= $activeNav === 'laporan' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
        <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        <span>Pusat Laporan</span>
      </a>

      <a href="profil.php" class="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors <?= $activeNav === 'profil' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
        <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
        <span>Profil Saya</span>
      </a>

      <?php if ($userIsAdmin): ?>
        <div class="pt-4 mt-4 border-t border-slate-700/70">
          <p class="px-3 text-[11px] font-semibold text-amber-300 tracking-wide mb-2">Panel Administrator</p>
          <a href="admin_master.php?tab=lokasi" class="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors <?= ($activeNav === 'admin' && ($_GET['tab'] ?? 'lokasi') === 'lokasi') ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            </svg>
            <span>Lokasi, Radius &amp; Jam</span>
          </a>
          <a href="admin_master.php?tab=siswa" class="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors <?= ($activeNav === 'admin' && ($_GET['tab'] ?? '') === 'siswa') ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
            <span>Kelola Siswa</span>
          </a>
          <a href="admin_master.php?tab=guru" class="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors <?= ($activeNav === 'admin' && ($_GET['tab'] ?? '') === 'guru') ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <span>Kelola Guru</span>
          </a>
          <a href="admin_master.php?tab=kehadiran_mingguan" class="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors <?= ($activeNav === 'admin' && ($_GET['tab'] ?? '') === 'kehadiran_mingguan') ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span>Kehadiran Mingguan</span>
          </a>
          <a href="admin_master.php?tab=kelas_mapel" class="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors <?= ($activeNav === 'admin' && ($_GET['tab'] ?? '') === 'kelas_mapel') ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white' ?>">
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
            <span>Kelas &amp; Mapel</span>
          </a>
          <a href="admin_master.php?tab=backup" class="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors <?= ($activeNav === 'admin' && ($_GET['tab'] ?? '') === 'backup') ? 'bg-emerald-600 text-white' : 'text-emerald-300 hover:bg-emerald-950/60 hover:text-emerald-200' ?>">
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            <span>Backup Data</span>
          </a>
          <a href="admin_master.php?tab=hapus_data" class="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors <?= ($activeNav === 'admin' && ($_GET['tab'] ?? '') === 'hapus_data') ? 'bg-red-600 text-white' : 'text-red-300 hover:bg-red-950/60 hover:text-red-200' ?>">
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            <span>Hapus Semua Data</span>
          </a>
        </div>
      <?php endif; ?>
    </nav>

    <div class="p-4 border-t border-slate-700/70 space-y-3">
      <div class="flex items-center gap-3 px-1">
        <div class="w-9 h-9 rounded-full bg-blue-500 flex items-center justify-center text-white font-bold text-xs shrink-0">
          <?= e($inisial) ?>
        </div>
        <div class="min-w-0 flex-1">
          <div class="text-xs font-semibold text-white truncate"><?= e($user['nama_lengkap']) ?></div>
          <div class="text-[11px] text-slate-400 truncate"><?= $userIsAdmin ? 'Administrator' : 'Guru' ?></div>
        </div>
      </div>

      <div class="space-y-2">
        <button type="button" onclick="openThemeModal()" class="w-full px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-100 flex items-center justify-between gap-2 transition-colors">
          <span class="flex items-center gap-2 min-w-0">
            <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
            </svg>
            <span class="truncate active-theme-name">Tema: Navy Klasik</span>
          </span>
          <span class="active-theme-dot w-3 h-3 rounded-full border border-white/40 shrink-0" style="background-color: #2563EB;"></span>
        </button>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" onclick="toggleDarkMode()" class="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 transition-colors">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
            </svg>
            <span class="dark-mode-label whitespace-nowrap">Gelap</span>
          </button>
          <a href="../logout.php" class="px-2.5 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-xs font-medium text-red-200 flex items-center justify-center gap-1.5 transition-colors">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            <span>Logout</span>
          </a>
        </div>
      </div>
    </div>
  </aside>

  <!-- Konten Utama Adaptif Mobile & Desktop -->
  <main class="flex-1 md:pl-64 lg:pl-72 min-w-0 pb-10">
    <div class="max-w-6xl mx-auto">
      <?php if ($flash): ?>
        <?php
          $flashClass = $flash['type'] === 'success'
            ? 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
            : ($flash['type'] === 'warning'
              ? 'bg-amber-50 dark:bg-amber-900/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
              : 'bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200');
        ?>
        <div class="px-4 md:px-8 pt-4">
          <div class="p-4 rounded-2xl border <?= $flashClass ?> text-sm flex items-start gap-3">
            <svg class="w-5 h-5 shrink-0 mt-0.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span class="flex-1"><?= e($flash['message']) ?></span>
          </div>
        </div>
      <?php endif; ?>
