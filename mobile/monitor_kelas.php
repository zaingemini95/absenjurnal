<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$pageTitle = 'Monitor Kelas';
$activeNav = 'laporan';
$sekolah = get_pengaturan_sekolah($pdo);

$selectedDate = (string) ($_GET['tanggal'] ?? date('Y-m-d'));
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $selectedDate)) {
    $selectedDate = date('Y-m-d');
}
$selectedKelasId = isset($_GET['kelas_id']) ? (int) $_GET['kelas_id'] : 0;
$hariDipilih = hari_indonesia($selectedDate);
$today = date('Y-m-d');
$nowTime = date('H:i:s');

// Daftar Kelas untuk filter & pengelompokan
$stmtAllKelas = $pdo->query(
    'SELECT k.id, k.nama_kelas, u.nama_lengkap AS wali_kelas
     FROM kelas k
     LEFT JOIN users u ON u.id = k.wali_kelas_id
     ORDER BY k.nama_kelas ASC'
);
$allKelas = $stmtAllKelas->fetchAll();

$kelasFiltered = $allKelas;
if ($selectedKelasId > 0) {
    $kelasFiltered = array_values(array_filter($allKelas, fn($k) => (int) $k['id'] === $selectedKelasId));
}

// Ambil seluruh jadwal pada hari terpilih + status jurnal pada tanggal terpilih
$sqlJadwal = 'SELECT jm.*, m.nama_mapel, u.nama_lengkap AS nama_guru,
                     j.id AS jurnal_id, j.status_mengajar, j.materi
              FROM jadwal_mengajar jm
              INNER JOIN mapel m ON m.id = jm.mapel_id
              INNER JOIN users u ON u.id = jm.guru_id
              LEFT JOIN jurnal_mengajar j ON j.jadwal_id = jm.id AND j.tanggal = ?
              WHERE jm.hari = ?';
$params = [$selectedDate, $hariDipilih];
if ($selectedKelasId > 0) {
    $sqlJadwal .= ' AND jm.kelas_id = ?';
    $params[] = $selectedKelasId;
}
$sqlJadwal .= ' ORDER BY jm.jam_mulai ASC';

$stmtJadwal = $pdo->prepare($sqlJadwal);
$stmtJadwal->execute($params);
$jadwalRows = $stmtJadwal->fetchAll();

$jadwalByKelas = [];
$chips = [
    'jadwal'        => 0,
    'sudah'         => 0,
    'belum_dicek'   => 0,
    'ijin_tidak'    => 0,
    'belum_waktunya'=> 0,
];

foreach ($jadwalRows as $row) {
    $chips['jadwal']++;
    if (!empty($row['jurnal_id'])) {
        if ($row['status_mengajar'] === 'Masuk') {
            $row['monitor_status'] = 'Sudah mengajar';
            $row['monitor_badge']  = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300';
            $chips['sudah']++;
        } else {
            $row['monitor_status'] = $row['status_mengajar'];
            $row['monitor_badge']  = $row['status_mengajar'] === 'Ijin'
                ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300';
            $chips['ijin_tidak']++;
        }
    } else {
        if ($selectedDate > $today || ($selectedDate === $today && $row['jam_mulai'] > $nowTime)) {
            $row['monitor_status'] = 'Belum waktunya';
            $row['monitor_badge']  = 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300';
            $chips['belum_waktunya']++;
        } else {
            $row['monitor_status'] = 'Belum dicek';
            $row['monitor_badge']  = 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300';
            $chips['belum_dicek']++;
        }
    }
    $jadwalByKelas[(int) $row['kelas_id']][] = $row;
}

require_once __DIR__ . '/includes/header.php';
?>

<div class="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
  <a href="laporan.php" class="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white mb-3">
    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
      <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
    </svg>
    <span>Kembali ke Laporan</span>
  </a>
  <h1 class="text-xl md:text-2xl font-bold">Monitor Kelas</h1>
  <p class="text-xs md:text-sm text-slate-300 mt-1"><?= tanggal_indonesia($selectedDate, true) ?></p>
</div>

<div class="px-4 md:px-8 -mt-4 space-y-5">
  <!-- Filter Tanggal & Kelas -->
  <form method="GET" action="monitor_kelas.php" class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
    <div>
      <label for="tanggal" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Tanggal</label>
      <input type="date" id="tanggal" name="tanggal" value="<?= e($selectedDate) ?>" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
    </div>
    <div>
      <label for="kelas_id" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Filter Kelas</label>
      <select id="kelas_id" name="kelas_id" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
        <option value="0">Semua kelas</option>
        <?php foreach ($allKelas as $k): ?>
          <option value="<?= (int) $k['id'] ?>" <?= $selectedKelasId === (int) $k['id'] ? 'selected' : '' ?>>
            <?= e($k['nama_kelas']) ?>
          </option>
        <?php endforeach; ?>
      </select>
    </div>
    <button type="submit" class="py-2.5 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-sm font-semibold transition-colors">
      Terapkan Filter
    </button>
  </form>

  <!-- Bar Ringkasan Chip Status Harian -->
  <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
    <div class="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 p-3 text-center">
      <div class="text-lg font-bold text-slate-900 dark:text-white tabular-nums"><?= $chips['jadwal'] ?></div>
      <div class="text-[11px] font-medium text-slate-500 dark:text-slate-400">Jadwal</div>
    </div>
    <div class="bg-emerald-50 dark:bg-emerald-900/25 rounded-2xl border border-emerald-100 dark:border-emerald-800/40 p-3 text-center">
      <div class="text-lg font-bold text-emerald-700 dark:text-emerald-300 tabular-nums"><?= $chips['sudah'] ?></div>
      <div class="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">Sudah</div>
    </div>
    <div class="bg-rose-50 dark:bg-rose-900/25 rounded-2xl border border-rose-100 dark:border-rose-800/40 p-3 text-center">
      <div class="text-lg font-bold text-rose-700 dark:text-rose-300 tabular-nums"><?= $chips['belum_dicek'] ?></div>
      <div class="text-[11px] font-medium text-rose-700 dark:text-rose-300">Belum dicek</div>
    </div>
    <div class="bg-blue-50 dark:bg-blue-900/25 rounded-2xl border border-blue-100 dark:border-blue-800/40 p-3 text-center">
      <div class="text-lg font-bold text-blue-700 dark:text-blue-300 tabular-nums"><?= $chips['ijin_tidak'] ?></div>
      <div class="text-[11px] font-medium text-blue-700 dark:text-blue-300">Ijin/Tidak masuk</div>
    </div>
    <div class="col-span-2 sm:col-span-1 bg-amber-50 dark:bg-amber-900/25 rounded-2xl border border-amber-100 dark:border-amber-800/40 p-3 text-center">
      <div class="text-lg font-bold text-amber-700 dark:text-amber-300 tabular-nums"><?= $chips['belum_waktunya'] ?></div>
      <div class="text-[11px] font-medium text-amber-700 dark:text-amber-300">Belum waktunya</div>
    </div>
  </div>

  <!-- Daftar Kartu Per Kelas -->
  <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
    <?php foreach ($kelasFiltered as $kelas): ?>
      <?php $listJadwal = $jadwalByKelas[(int) $kelas['id']] ?? []; ?>
      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden">
        <div class="p-4 md:p-5 bg-slate-50 dark:bg-slate-700/40 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-slate-900 dark:text-white">Kelas <?= e($kelas['nama_kelas']) ?></h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Wali Kelas: <?= e($kelas['wali_kelas'] ?? 'Belum ditentukan') ?>
            </p>
          </div>
          <span class="px-3 py-1 rounded-full text-xs font-semibold bg-slate-200 dark:bg-slate-600 text-slate-800 dark:text-slate-100 tabular-nums">
            <?= count($listJadwal) ?> Jadwal
          </span>
        </div>

        <?php if (empty($listJadwal)): ?>
          <div class="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Tidak ada jadwal pelajaran untuk kelas ini pada hari <?= e($hariDipilih) ?>.
          </div>
        <?php else: ?>
          <div class="divide-y divide-slate-100 dark:divide-slate-700">
            <?php foreach ($listJadwal as $item): ?>
              <div class="p-4 flex items-start justify-between gap-3">
                <div class="min-w-0 space-y-1">
                  <div class="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    <?= format_jam($item['jam_mulai']) ?> - <?= format_jam($item['jam_selesai']) ?>
                  </div>
                  <div class="text-sm font-bold text-slate-900 dark:text-white"><?= e($item['nama_mapel']) ?></div>
                  <div class="text-xs text-slate-600 dark:text-slate-300"><?= e($item['nama_guru']) ?></div>
                  <?php if (!empty($item['materi'])): ?>
                    <div class="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 pt-1">
                      <svg class="w-3.5 h-3.5 shrink-0 text-blue-500" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                      </svg>
                      <span class="truncate"><?= e($item['materi']) ?></span>
                    </div>
                  <?php endif; ?>
                </div>
                <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold <?= $item['monitor_badge'] ?> whitespace-nowrap shrink-0">
                  <?= e($item['monitor_status']) ?>
                </span>
              </div>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
      </div>
    <?php endforeach; ?>
  </div>
</div>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
