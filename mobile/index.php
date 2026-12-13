<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$pageTitle = 'Beranda';
$activeNav = 'home';
$user = current_user();
$sekolah = get_pengaturan_sekolah($pdo);
$hariIni = hari_indonesia();
$tanggalHariIni = date('Y-m-d');
$userId = (int) $user['id'];

$stmtAbsenSaya = $pdo->prepare('SELECT * FROM absensi_guru WHERE guru_id = ? AND tanggal = ? LIMIT 1');
$stmtAbsenSaya->execute([$userId, $tanggalHariIni]);
$absenSaya = $stmtAbsenSaya->fetch();

$statusSaya = $absenSaya ? $absenSaya['status'] : 'Belum Absen';
$jamMasukSaya = $absenSaya && $absenSaya['jam_masuk'] ? format_jam($absenSaya['jam_masuk']) : '-';
$jamPulangSaya = $absenSaya && $absenSaya['jam_pulang'] ? format_jam($absenSaya['jam_pulang']) : '-';

$stmtUsers = $pdo->query("SELECT id, role, nama_lengkap, hari_kerja FROM users WHERE status_aktif = 1 ORDER BY nama_lengkap ASC");
$allActiveUsers = $stmtUsers->fetchAll();
$totalPendidik = count($allActiveUsers);

$stmtAbsenAll = $pdo->prepare('SELECT guru_id, status, jam_masuk, jam_pulang FROM absensi_guru WHERE tanggal = ?');
$stmtAbsenAll->execute([$tanggalHariIni]);
$absenRows = $stmtAbsenAll->fetchAll();
$absenByGuru = [];
foreach ($absenRows as $row) {
    $absenByGuru[(int) $row['guru_id']] = $row;
}

$rekap = [
    'Hadir'       => 0,
    'Belum Absen' => 0,
    'Ijin'        => 0,
    'Sakit'       => 0,
    'Dinas Luar'  => 0,
];

$adminBelumMasuk = [];
$adminBelumPulang = [];

foreach ($allActiveUsers as $u) {
    $gid = (int) $u['id'];
    $abRow = $absenByGuru[$gid] ?? null;
    $st = $abRow ? $abRow['status'] : 'Belum Absen';
    if (isset($rekap[$st])) {
        $rekap[$st]++;
    } else {
        $rekap['Belum Absen']++;
    }

    $kerjaU = parse_hari_kerja($u['hari_kerja'] ?? null);
    if (in_array($hariIni, $kerjaU, true)) {
        if (!$abRow || (empty($abRow['jam_masuk']) && $st === 'Belum Absen')) {
            $adminBelumMasuk[] = $u['nama_lengkap'];
        } elseif ($st === 'Hadir' && !empty($abRow['jam_masuk']) && empty($abRow['jam_pulang'])) {
            $adminBelumPulang[] = $u['nama_lengkap'];
        }
    }
}

$persenHadir = $totalPendidik > 0 ? round(($rekap['Hadir'] / $totalPendidik) * 100) : 0;

$jamMasukSekolahHm = format_jam($sekolah['jam_masuk_sekolah'] ?? '07:00');
$jamPulangSekolahHm = format_jam($sekolah['jam_pulang_sekolah'] ?? '15:00');
$nowHm = date('H:i');
$hariKerjaSaya = parse_hari_kerja($user['hari_kerja'] ?? null);
$isHariKerjaSaya = in_array($hariIni, $hariKerjaSaya, true);

$personalReminder = null;
if ($isHariKerjaSaya) {
    if (!$absenSaya || (empty($absenSaya['jam_masuk']) && $statusSaya === 'Belum Absen')) {
        $personalReminder = [
            'type' => 'masuk',
            'title' => "Pengingat Absen Masuk ($hariIni)",
            'message' => "Anda belum melakukan absen masuk pada hari kerja Anda hari ini (jadwal masuk $jamMasukSekolahHm WIB).",
            'cta' => 'Absen Masuk Sekarang',
        ];
    } elseif ($statusSaya === 'Hadir' && !empty($absenSaya['jam_masuk']) && empty($absenSaya['jam_pulang'])) {
        if ($nowHm >= $jamPulangSekolahHm) {
            $personalReminder = [
                'type' => 'pulang_segera',
                'title' => "Waktunya Absen Pulang ($hariIni)",
                'message' => "Anda sudah absen masuk pukul $jamMasukSaya. Jadwal pulang ($jamPulangSekolahHm WIB) telah tiba, segera lakukan absen pulang.",
                'cta' => 'Absen Pulang Sekarang',
            ];
        } else {
            $personalReminder = [
                'type' => 'pulang_info',
                'title' => "Pengingat Absen Pulang ($hariIni)",
                'message' => "Anda sudah absen masuk pukul $jamMasukSaya. Jangan lupa melakukan absen pulang setelah pukul $jamPulangSekolahHm WIB.",
                'cta' => 'Buka Absen GPS',
            ];
        }
    }
}

$stmtJadwal = $pdo->prepare(
    'SELECT jm.*, k.nama_kelas, m.nama_mapel, m.kode_mapel,
            j.id AS jurnal_id, j.status_mengajar, j.materi
     FROM jadwal_mengajar jm
     INNER JOIN kelas k ON k.id = jm.kelas_id
     INNER JOIN mapel m ON m.id = jm.mapel_id
     LEFT JOIN jurnal_mengajar j ON j.jadwal_id = jm.id AND j.tanggal = ?
     WHERE jm.guru_id = ? AND jm.hari = ?
     ORDER BY jm.jam_mulai ASC'
);
$stmtJadwal->execute([$tanggalHariIni, $userId, $hariIni]);
$jadwalHariIni = $stmtJadwal->fetchAll();

$adminSummary = [
    'total_kelas' => 0,
    'kelas_sedang_aktif' => 0,
    'kelas_jurnal_masuk' => 0,
    'kelas_terjadwal' => 0,
    'total_siswa_aktif' => 0,
    'siswa_tidak_hadir' => 0,
    'absent_i' => 0,
    'absent_s' => 0,
    'absent_a' => 0,
];

if (is_admin()) {
    $adminSummary['total_kelas'] = (int) $pdo->query('SELECT COUNT(*) FROM kelas')->fetchColumn();
    $adminSummary['total_siswa_aktif'] = (int) $pdo->query('SELECT COUNT(*) FROM siswa WHERE status_aktif = 1')->fetchColumn();

    $stmtAllJadwalToday = $pdo->prepare(
        'SELECT jm.kelas_id, jm.jam_mulai, jm.jam_selesai, j.status_mengajar
         FROM jadwal_mengajar jm
         LEFT JOIN jurnal_mengajar j ON j.jadwal_id = jm.id AND j.tanggal = ?
         WHERE jm.hari = ?'
    );
    $stmtAllJadwalToday->execute([$tanggalHariIni, $hariIni]);
    $kelasTerjadwalSet = [];
    $kelasSedangAktifSet = [];
    foreach ($stmtAllJadwalToday->fetchAll() as $rowJ) {
        $kid = (int) $rowJ['kelas_id'];
        $kelasTerjadwalSet[$kid] = true;
        $jmStart = substr((string) $rowJ['jam_mulai'], 0, 5);
        $jmEnd = substr((string) $rowJ['jam_selesai'], 0, 5);
        $statusM = $rowJ['status_mengajar'] ?? null;
        if ($jmStart <= $nowHm && $nowHm <= $jmEnd && ($statusM === null || $statusM === 'Masuk')) {
            $kelasSedangAktifSet[$kid] = true;
        }
    }
    $adminSummary['kelas_terjadwal'] = count($kelasTerjadwalSet);
    $adminSummary['kelas_sedang_aktif'] = count($kelasSedangAktifSet);

    $stmtJurnalMasuk = $pdo->prepare("SELECT DISTINCT kelas_id FROM jurnal_mengajar WHERE tanggal = ? AND status_mengajar = 'Masuk'");
    $stmtJurnalMasuk->execute([$tanggalHariIni]);
    $adminSummary['kelas_jurnal_masuk'] = count($stmtJurnalMasuk->fetchAll());

    $stmtAbsenSiswaToday = $pdo->prepare(
        "SELECT a.siswa_id, a.status
         FROM absensi_siswa a
         INNER JOIN jurnal_mengajar j ON j.id = a.jurnal_id
         WHERE j.tanggal = ? AND a.status IN ('I', 'S', 'A')"
    );
    $stmtAbsenSiswaToday->execute([$tanggalHariIni]);
    $absentPriority = ['I' => 1, 'S' => 2, 'A' => 3];
    $absentStudentsMap = [];
    foreach ($stmtAbsenSiswaToday->fetchAll() as $rowS) {
        $sid = (int) $rowS['siswa_id'];
        $stS = (string) $rowS['status'];
        if (!isset($absentStudentsMap[$sid]) || $absentPriority[$stS] > $absentPriority[$absentStudentsMap[$sid]]) {
            $absentStudentsMap[$sid] = $stS;
        }
    }
    $adminSummary['siswa_tidak_hadir'] = count($absentStudentsMap);
    foreach ($absentStudentsMap as $stS) {
        if ($stS === 'I') $adminSummary['absent_i']++;
        elseif ($stS === 'S') $adminSummary['absent_s']++;
        elseif ($stS === 'A') $adminSummary['absent_a']++;
    }
}

require_once __DIR__ . '/includes/header.php';
?>

<div class="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
  <div class="flex items-start justify-between gap-4">
    <div class="flex items-center gap-3.5 min-w-0">
      <div class="w-12 h-12 md:w-14 md:h-14 rounded-full bg-blue-500 border-2 border-blue-300/40 flex items-center justify-center text-white font-bold text-base md:text-lg shrink-0">
        <?= e($inisial) ?>
      </div>
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-base md:text-xl font-bold truncate"><?= e($user['nama_lengkap']) ?></h1>
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold <?= is_admin() ? 'bg-amber-400/20 text-amber-200 border border-amber-300/30' : 'bg-blue-400/20 text-blue-200 border border-blue-300/30' ?>">
            <?= is_admin() ? 'Administrator' : 'Guru' ?>
          </span>
        </div>
        <p class="text-xs md:text-sm text-slate-300 truncate mt-0.5"><?= e($sekolah['nama_sekolah']) ?></p>
      </div>
    </div>

    <div class="flex items-center gap-2 shrink-0">
      <button type="button" onclick="openThemeModal()" class="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-slate-100 flex items-center gap-1.5 shrink-0 transition-colors border border-white/15">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
        </svg>
        <span class="whitespace-nowrap">Tema</span>
      </button>
      <button type="button" onclick="toggleDarkMode()" class="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-slate-100 flex items-center gap-1.5 shrink-0 transition-colors border border-white/15">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
        </svg>
        <span class="dark-mode-label whitespace-nowrap hidden sm:inline">Mode Gelap</span>
      </button>
    </div>
  </div>
</div>

<div class="px-4 md:px-8 -mt-4 space-y-5">
  <?php if ($personalReminder !== null || (is_admin() && (count($adminBelumMasuk) > 0 || count($adminBelumPulang) > 0))): ?>
    <div id="dashboard-reminder-wrap" class="space-y-3">
      <?php if ($personalReminder !== null): ?>
        <?php $isInfoPulang = $personalReminder['type'] === 'pulang_info'; ?>
        <div role="alert" class="rounded-2xl border p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 <?= $isInfoPulang ? 'bg-blue-50 dark:bg-blue-900/25 border-blue-200 dark:border-blue-800/60 text-blue-900 dark:text-blue-100' : 'bg-amber-50 dark:bg-amber-900/25 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-100' ?>">
          <div class="flex items-start gap-3 min-w-0">
            <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 <?= $isInfoPulang ? 'bg-blue-100 dark:bg-blue-800/50 text-blue-700 dark:text-blue-300' : 'bg-amber-100 dark:bg-amber-800/50 text-amber-700 dark:text-amber-300' ?>">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
            </div>
            <div class="min-w-0">
              <p class="text-sm font-bold leading-snug"><?= e($personalReminder['title']) ?></p>
              <p class="text-xs opacity-90 mt-0.5 leading-relaxed"><?= e($personalReminder['message']) ?></p>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <a href="absen.php" class="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white transition-colors whitespace-nowrap <?= $isInfoPulang ? 'bg-blue-600 hover:bg-blue-700' : 'bg-amber-600 hover:bg-amber-700' ?>">
              <?= e($personalReminder['cta']) ?>
            </a>
            <button type="button" onclick="document.getElementById('dashboard-reminder-wrap')?.classList.add('hidden')" aria-label="Tutup pengingat" class="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 opacity-70 hover:opacity-100">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      <?php endif; ?>

      <?php if (is_admin() && (count($adminBelumMasuk) > 0 || count($adminBelumPulang) > 0)): ?>
        <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm flex items-start justify-between gap-3">
          <div class="flex items-start gap-3 min-w-0">
            <div class="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
            </div>
            <div class="min-w-0 space-y-1">
              <p class="text-xs font-bold text-slate-900 dark:text-white">Ringkasan Pengingat Guru Hari Ini (<?= e($hariIni) ?>)</p>
              <?php if (count($adminBelumMasuk) > 0): ?>
                <p class="text-xs text-slate-600 dark:text-slate-300">
                  <span class="font-semibold text-amber-700 dark:text-amber-300">Belum Absen Masuk (<?= count($adminBelumMasuk) ?>):</span>
                  <?= e(implode(', ', $adminBelumMasuk)) ?>
                </p>
              <?php endif; ?>
              <?php if (count($adminBelumPulang) > 0): ?>
                <p class="text-xs text-slate-600 dark:text-slate-300">
                  <span class="font-semibold text-blue-700 dark:text-blue-300">Belum Absen Pulang (<?= count($adminBelumPulang) ?>):</span>
                  <?= e(implode(', ', $adminBelumPulang)) ?>
                </p>
              <?php endif; ?>
            </div>
          </div>
          <?php if ($personalReminder === null): ?>
            <button type="button" onclick="document.getElementById('dashboard-reminder-wrap')?.classList.add('hidden')" aria-label="Tutup pengingat admin" class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 shrink-0">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          <?php endif; ?>
        </div>
      <?php endif; ?>
    </div>
  <?php endif; ?>

  <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
    <!-- Status Absen Saya -->
    <div class="lg:col-span-5 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 flex flex-col justify-between">
      <div class="flex items-center justify-between gap-4">
        <div class="flex items-start gap-3.5">
          <?php if ($statusSaya === 'Hadir'): ?>
            <div class="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          <?php elseif ($statusSaya === 'Belum Absen'): ?>
            <div class="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          <?php else: ?>
            <div class="w-11 h-11 rounded-2xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          <?php endif; ?>

          <div>
            <p class="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">STATUS ABSEN SAYA</p>
            <h2 class="text-2xl font-bold text-slate-900 dark:text-white mt-0.5"><?= e($statusSaya) ?></h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              Masuk: <span class="font-semibold text-slate-700 dark:text-slate-200"><?= e($jamMasukSaya) ?></span> &bull;
              Pulang: <span class="font-semibold text-slate-700 dark:text-slate-200"><?= e($jamPulangSaya) ?></span>
            </p>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              Jam Sekolah: <span class="font-semibold text-slate-700 dark:text-slate-200"><?= e(format_jam($sekolah['jam_masuk_sekolah'])) ?> - <?= e(format_jam($sekolah['jam_pulang_sekolah'])) ?> WIB</span>
            </p>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Hari Kerja: <span class="font-semibold text-slate-700 dark:text-slate-200"><?= e(implode(', ', parse_hari_kerja($user['hari_kerja'] ?? null))) ?></span>
            </p>
            <?php if ($absenSaya && !empty($absenSaya['keterangan'])): ?>
              <p class="text-[11px] text-blue-700 dark:text-blue-300 mt-1 truncate">
                Ket: <?= e($absenSaya['keterangan']) ?>
              </p>
            <?php endif; ?>
          </div>
        </div>

        <div class="text-right shrink-0">
          <div id="realtime-clock" class="font-mono text-xl md:text-2xl font-bold text-slate-800 dark:text-slate-100 tabular-nums"><?= date('H:i:s') ?></div>
          <div class="text-[11px] text-slate-400 mt-0.5"><?= tanggal_indonesia() ?></div>
        </div>
      </div>

      <div class="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between gap-3">
        <span class="text-xs text-slate-500 dark:text-slate-400 truncate">
          Radius GPS: <strong class="text-blue-700 dark:text-blue-300 tabular-nums"><?= (int) $sekolah['radius_meter'] ?> meter</strong>
        </span>
        <a href="absen.php" class="px-3.5 py-1.5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap">
          <?= $statusSaya === 'Belum Absen' ? 'Absen Sekarang' : 'Detail Absen' ?>
        </a>
      </div>
    </div>

    <!-- Kehadiran Guru Hari Ini -->
    <div class="lg:col-span-7 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
      <div class="flex items-center justify-between gap-2 mb-4">
        <h2 class="text-sm md:text-base font-bold text-slate-900 dark:text-white">Kehadiran Guru Hari Ini</h2>
        <span class="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/40 px-2.5 py-1 rounded-full tabular-nums">
          <?= $rekap['Hadir'] ?> / <?= $totalPendidik ?> Hadir
        </span>
      </div>

      <div class="grid grid-cols-5 gap-2 text-center mb-4">
        <div class="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/25 border border-emerald-100 dark:border-emerald-800/40">
          <div class="text-lg md:text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums"><?= $rekap['Hadir'] ?></div>
          <div class="text-[11px] font-medium text-emerald-700/80 dark:text-emerald-300/80 mt-0.5 truncate">Hadir</div>
        </div>
        <div class="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/25 border border-amber-100 dark:border-amber-800/40">
          <div class="text-lg md:text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums"><?= $rekap['Belum Absen'] ?></div>
          <div class="text-[11px] font-medium text-amber-700/80 dark:text-amber-300/80 mt-0.5 truncate">Belum</div>
        </div>
        <div class="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-900/25 border border-blue-100 dark:border-blue-800/40">
          <div class="text-lg md:text-xl font-bold text-blue-700 dark:text-blue-300 tabular-nums"><?= $rekap['Ijin'] ?></div>
          <div class="text-[11px] font-medium text-blue-700/80 dark:text-blue-300/80 mt-0.5 truncate">Ijin</div>
        </div>
        <div class="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/25 border border-amber-100 dark:border-amber-800/40">
          <div class="text-lg md:text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums"><?= $rekap['Sakit'] ?></div>
          <div class="text-[11px] font-medium text-amber-700/80 dark:text-amber-300/80 mt-0.5 truncate">Sakit</div>
        </div>
        <div class="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-900/25 border border-blue-100 dark:border-blue-800/40">
          <div class="text-lg md:text-xl font-bold text-blue-700 dark:text-blue-300 tabular-nums"><?= $rekap['Dinas Luar'] ?></div>
          <div class="text-[11px] font-medium text-blue-700/80 dark:text-blue-300/80 mt-0.5 truncate">Dinas</div>
        </div>
      </div>

      <div>
        <div class="flex items-center justify-between text-xs mb-1.5">
          <span class="text-slate-500 dark:text-slate-400">Persentase Kehadiran</span>
          <span class="font-bold text-slate-800 dark:text-slate-200 tabular-nums"><?= $persenHadir ?>%</span>
        </div>
        <div class="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
          <div class="h-full rounded-full bg-emerald-500 transition-all duration-500" style="width: <?= $persenHadir ?>%"></div>
        </div>
      </div>
    </div>
  </div>

  <?php if (is_admin()): ?>
    <!-- Ringkasan Operasional Harian (Khusus Administrator) -->
    <section class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 class="text-sm md:text-base font-bold text-slate-900 dark:text-white">Ringkasan Operasional Hari Ini</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Gambaran instan kehadiran pendidik, aktivitas kelas, dan absensi siswa (<?= e($hariIni) ?>, <?= e($nowHm) ?> WIB)
          </p>
        </div>
        <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
          Mode Administrator
        </span>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/50 bg-emerald-50/70 dark:bg-emerald-900/20 p-4 flex flex-col justify-between gap-3">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Guru Hadir Hari Ini</p>
              <div class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-2xl md:text-3xl font-bold text-emerald-700 dark:text-emerald-200 tabular-nums"><?= $rekap['Hadir'] ?></span>
                <span class="text-xs font-medium text-emerald-700/80 dark:text-emerald-300/80 tabular-nums">/ <?= $totalPendidik ?> pendidik</span>
              </div>
            </div>
            <div class="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-800/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </div>
          </div>
          <div class="flex items-center justify-between gap-2 pt-2 border-t border-emerald-200/60 dark:border-emerald-800/40">
            <span class="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 tabular-nums">
              Tingkat hadir <?= $persenHadir ?>% &bull; Belum: <?= $rekap['Belum Absen'] ?>
            </span>
            <a href="laporan_kehadiran.php" class="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline shrink-0">Detail &rarr;</a>
          </div>
        </div>

        <div class="rounded-2xl border border-blue-200/80 dark:border-blue-800/50 bg-blue-50/70 dark:bg-blue-900/20 p-4 flex flex-col justify-between gap-3">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-xs font-semibold text-blue-800 dark:text-blue-300">Kelas Sedang Aktif Diajar</p>
              <div class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-2xl md:text-3xl font-bold text-blue-700 dark:text-blue-200 tabular-nums"><?= $adminSummary['kelas_sedang_aktif'] ?></span>
                <span class="text-xs font-medium text-blue-700/80 dark:text-blue-300/80 tabular-nums">/ <?= $adminSummary['total_kelas'] ?> kelas</span>
              </div>
            </div>
            <div class="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-800/50 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
          </div>
          <div class="flex items-center justify-between gap-2 pt-2 border-t border-blue-200/60 dark:border-blue-800/40">
            <span class="text-[11px] text-blue-800/80 dark:text-blue-300/80 tabular-nums">
              Jurnal masuk: <?= $adminSummary['kelas_jurnal_masuk'] ?> &bull; Terjadwal: <?= $adminSummary['kelas_terjadwal'] ?>
            </span>
            <a href="monitor_kelas.php" class="text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:underline shrink-0">Monitor &rarr;</a>
          </div>
        </div>

        <div class="rounded-2xl border border-rose-200/80 dark:border-rose-800/50 bg-rose-50/70 dark:bg-rose-900/20 p-4 flex flex-col justify-between gap-3">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-xs font-semibold text-rose-800 dark:text-rose-300">Siswa Tidak Hadir Hari Ini</p>
              <div class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-2xl md:text-3xl font-bold text-rose-700 dark:text-rose-200 tabular-nums"><?= $adminSummary['siswa_tidak_hadir'] ?></span>
                <span class="text-xs font-medium text-rose-700/80 dark:text-rose-300/80 tabular-nums">/ <?= $adminSummary['total_siswa_aktif'] ?> siswa</span>
              </div>
            </div>
            <div class="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-800/50 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13 7a4 4 0 11-8 0 4 4 0 018 0zM9 14a6 6 0 00-6 6v1h12v-1a6 6 0 00-6-6zM21 12h-6" />
              </svg>
            </div>
          </div>
          <div class="flex items-center justify-between gap-2 pt-2 border-t border-rose-200/60 dark:border-rose-800/40">
            <span class="text-[11px] text-rose-800/80 dark:text-rose-300/80 tabular-nums">
              Ijin: <?= $adminSummary['absent_i'] ?> &bull; Sakit: <?= $adminSummary['absent_s'] ?> &bull; Alfa: <?= $adminSummary['absent_a'] ?>
            </span>
            <a href="laporan_siswa.php" class="text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:underline shrink-0">Rekap &rarr;</a>
          </div>
        </div>
      </div>
    </section>
  <?php endif; ?>

  <!-- Menu Utama (8 Ikon Adaptif: 4 kolom di mobile, 4-8 kolom di desktop) -->
  <section class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
    <div class="flex items-center justify-between mb-4">
      <h2 class="text-sm md:text-base font-bold text-slate-900 dark:text-white">Menu Utama</h2>
      <span class="text-xs text-slate-500 dark:text-slate-400">
        <?= is_admin() ? 'Akses Penuh Administrator' : 'Akses Guru' ?>
      </span>
    </div>

    <div class="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-6 gap-2.5 md:gap-4">
      <a href="absen.php" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
        <div class="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </div>
        <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Absen</span>
      </a>

      <a href="mengajar.php" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
        <div class="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
        </div>
        <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Mengajar</span>
      </a>

      <!-- Penilaian Akademik Terpisah -->
      <a href="penilaian_akademik.php" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
        <div class="w-12 h-12 rounded-2xl bg-violet-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
          </svg>
        </div>
        <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Akademik</span>
      </a>

      <!-- Penilaian Sikap Terpisah -->
      <a href="penilaian_sikap.php" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
        <div class="w-12 h-12 rounded-2xl bg-fuchsia-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Sikap</span>
      </a>

      <!-- Kategori Penilaian (%) -->
      <a href="kategori_penilaian.php" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
        <div class="w-12 h-12 rounded-2xl bg-cyan-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
            <path stroke-linecap="round" stroke-linejoin="round" d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
          </svg>
        </div>
        <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Kategori %</span>
      </a>

      <!-- Leger Penilaian -->
      <a href="leger_penilaian.php" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
        <div class="w-12 h-12 rounded-2xl bg-purple-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        </div>
        <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Leger</span>
      </a>

      <!-- Jadwal Mengajar Saya (Entri Mandiri Guru) -->
      <a href="jadwal_guru.php" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
        <div class="w-12 h-12 rounded-2xl bg-sky-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        </div>
        <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Jadwal</span>
      </a>

      <?php if (is_admin()): ?>
        <a href="admin_master.php?tab=lokasi" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
          <div class="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
            </svg>
          </div>
          <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Lokasi</span>
        </a>
      <?php else: ?>
        <button type="button" onclick="showAdminOnlyModal('Lokasi & Radius', 'Pengaturan titik koordinat sekolah dan batas radius absensi hanya dapat diubah oleh Administrator. Radius aktif saat ini adalah <?= (int) $sekolah['radius_meter'] ?> meter.')" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
          <div class="w-12 h-12 rounded-2xl bg-amber-500/80 text-white flex items-center justify-center shadow-sm">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
            </svg>
          </div>
          <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Lokasi</span>
          <span class="text-[10px] text-slate-400">Admin</span>
        </button>
      <?php endif; ?>

      <?php if (is_admin()): ?>
        <a href="admin_master.php?tab=siswa" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
          <div class="w-12 h-12 rounded-2xl bg-indigo-500 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          </div>
          <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Siswa</span>
        </a>
      <?php else: ?>
        <button type="button" onclick="showAdminOnlyModal('Kelola Data Siswa', 'Entri, import/export Excel, perubahan, dan penghapusan data master Siswa hanya dapat dilakukan oleh Administrator.')" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
          <div class="w-12 h-12 rounded-2xl bg-indigo-500/80 text-white flex items-center justify-center shadow-sm">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          </div>
          <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Siswa</span>
          <span class="text-[10px] text-slate-400">Admin</span>
        </button>
      <?php endif; ?>

      <?php if (is_admin()): ?>
        <a href="admin_master.php?tab=guru" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
          <div class="w-12 h-12 rounded-2xl bg-rose-500 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
          <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Guru</span>
        </a>
      <?php else: ?>
        <button type="button" onclick="showAdminOnlyModal('Kelola Data Guru', 'Entri, import/export Excel, perubahan, dan penghapusan akun Guru hanya dapat dilakukan oleh Administrator.')" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
          <div class="w-12 h-12 rounded-2xl bg-rose-500/80 text-white flex items-center justify-center shadow-sm">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
          <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Guru</span>
          <span class="text-[10px] text-slate-400">Admin</span>
        </button>
      <?php endif; ?>

      <a href="laporan.php" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
        <div class="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Laporan</span>
      </a>

      <?php if (is_admin()): ?>
        <a href="admin_master.php?tab=backup" class="group flex flex-col items-center p-2.5 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-center">
          <div class="w-12 h-12 rounded-2xl bg-slate-700 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
          </div>
          <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">Backup</span>
        </a>
      <?php endif; ?>
    </div>
  </section>

  <!-- Bagian Jadwal Mengajar Hari Ini -->
  <section class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
    <div class="flex items-center justify-between gap-3 mb-4">
      <h2 class="text-sm md:text-base font-bold text-slate-900 dark:text-white">Jadwal Mengajar Hari Ini</h2>
      <div class="flex items-center gap-2">
        <a href="jadwal_guru.php" class="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400">
          Kelola Jadwal Saya
        </a>
        <span class="text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/40 px-3 py-1 rounded-full">
          <?= e($hariIni) ?>
        </span>
      </div>
    </div>

    <?php if (empty($jadwalHariIni)): ?>
      <div class="py-8 text-center">
        <svg class="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-3" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
        <p class="text-sm font-medium text-slate-500 dark:text-slate-400">Tidak ada jadwal mengajar hari ini</p>
        <p class="text-xs text-slate-400 dark:text-slate-500 mt-1">Klik "Kelola Jadwal Saya" untuk menambahkan jadwal mengajar Anda.</p>
      </div>
    <?php else: ?>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <?php foreach ($jadwalHariIni as $j): ?>
          <?php
            $sudahIsi = !empty($j['jurnal_id']);
            $statusJadwal = $sudahIsi ? $j['status_mengajar'] : 'Belum Mengajar';
            $badgeCls = $sudahIsi
              ? ($statusJadwal === 'Masuk' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300')
              : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300';
          ?>
          <a href="mengajar.php?jadwal_id=<?= (int) $j['id'] ?>" class="block p-4 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 transition-colors">
            <div class="flex items-start justify-between gap-2">
              <div>
                <span class="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  <?= format_jam($j['jam_mulai']) ?> - <?= format_jam($j['jam_selesai']) ?> (<?= (int) $j['jumlah_jp'] ?> JP)
                </span>
                <h3 class="text-sm font-bold text-slate-900 dark:text-white mt-0.5"><?= e($j['nama_mapel']) ?></h3>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Kelas <?= e($j['nama_kelas']) ?></p>
              </div>
              <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold <?= $badgeCls ?> whitespace-nowrap">
                <?= e($statusJadwal) ?>
              </span>
            </div>
            <?php if ($sudahIsi && !empty($j['materi'])): ?>
              <p class="text-xs text-slate-600 dark:text-slate-300 mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-700 truncate">
                Materi: <?= e($j['materi']) ?>
              </p>
            <?php endif; ?>
          </a>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
  </section>
</div>

<div id="admin-only-modal" class="hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
  <div class="bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-700 shadow-lg">
    <div class="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300 flex items-center justify-center mb-4">
      <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </svg>
    </div>
    <h3 id="admin-modal-title" class="text-lg font-bold text-slate-900 dark:text-white">Menu Khusus Administrator</h3>
    <p id="admin-modal-desc" class="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed"></p>
    <div class="mt-5 flex justify-end">
      <button type="button" onclick="closeAdminOnlyModal()" class="px-4 py-2 rounded-xl bg-[#1E293B] dark:bg-blue-600 text-white text-sm font-semibold">
        Mengerti
      </button>
    </div>
  </div>
</div>

<script>
  function updateClock() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const el = document.getElementById('realtime-clock');
    if (el) {
      el.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    }
  }
  setInterval(updateClock, 1000);
  updateClock();

  function showAdminOnlyModal(title, desc) {
    document.getElementById('admin-modal-title').textContent = title;
    document.getElementById('admin-modal-desc').textContent = desc;
    document.getElementById('admin-only-modal').classList.remove('hidden');
  }

  function closeAdminOnlyModal() {
    document.getElementById('admin-only-modal').classList.add('hidden');
  }
</script>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
