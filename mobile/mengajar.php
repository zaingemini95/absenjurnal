<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$pageTitle = 'Mengajar Hari Ini';
$activeNav = 'mengajar';
$user = current_user();
$sekolah = get_pengaturan_sekolah($pdo);
$userId = (int) $user['id'];
$tanggalHariIni = date('Y-m-d');
$hariIni = hari_indonesia();

// Proses Simpan Terpadu: Jurnal Mengajar + Absensi Siswa dalam 1 Transaksi
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    require_csrf('mengajar.php');

    $jadwalId = (int) ($_POST['jadwal_id'] ?? 0);
    $statusMengajar = (string) ($_POST['status_mengajar'] ?? 'Masuk');
    $materi = trim((string) ($_POST['materi'] ?? ''));
    $catatan = trim((string) ($_POST['catatan'] ?? ''));
    $absenSiswaInput = $_POST['absensi_siswa'] ?? [];

    if (!in_array($statusMengajar, ['Masuk', 'Ijin', 'Tidak Masuk'], true)) {
        set_flash('error', 'Status mengajar tidak valid.');
        header('Location: mengajar.php');
        exit;
    }

    if ($materi === '') {
        set_flash('error', 'Topik / Materi Pembelajaran wajib diisi.');
        header('Location: mengajar.php?jadwal_id=' . $jadwalId);
        exit;
    }

    // Pastikan jadwal milik guru yang bersangkutan (kecuali admin dapat mengelola semua jadwal)
    if (is_admin()) {
        $stmtCekJadwal = $pdo->prepare('SELECT * FROM jadwal_mengajar WHERE id = ? LIMIT 1');
        $stmtCekJadwal->execute([$jadwalId]);
    } else {
        $stmtCekJadwal = $pdo->prepare('SELECT * FROM jadwal_mengajar WHERE id = ? AND guru_id = ? LIMIT 1');
        $stmtCekJadwal->execute([$jadwalId, $userId]);
    }
    $jadwal = $stmtCekJadwal->fetch();

    if (!$jadwal) {
        set_flash('error', 'Jadwal mengajar tidak ditemukan atau bukan wewenang Anda.');
        header('Location: mengajar.php');
        exit;
    }

    try {
        $pdo->beginTransaction();

        // Cek apakah jurnal untuk jadwal & tanggal ini sudah ada
        $stmtCekJurnal = $pdo->prepare('SELECT id FROM jurnal_mengajar WHERE jadwal_id = ? AND tanggal = ? LIMIT 1');
        $stmtCekJurnal->execute([$jadwalId, $tanggalHariIni]);
        $existingJurnal = $stmtCekJurnal->fetch();

        if ($existingJurnal) {
            $jurnalId = (int) $existingJurnal['id'];
            $stmtUpJurnal = $pdo->prepare(
                'UPDATE jurnal_mengajar
                 SET status_mengajar = ?, materi = ?, catatan = ?
                 WHERE id = ?'
            );
            $stmtUpJurnal->execute([$statusMengajar, $materi, $catatan, $jurnalId]);
        } else {
            $stmtInsJurnal = $pdo->prepare(
                'INSERT INTO jurnal_mengajar (jadwal_id, guru_id, kelas_id, mapel_id, tanggal, status_mengajar, materi, catatan)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmtInsJurnal->execute([
                $jadwalId,
                (int) $jadwal['guru_id'],
                (int) $jadwal['kelas_id'],
                (int) $jadwal['mapel_id'],
                $tanggalHariIni,
                $statusMengajar,
                $materi,
                $catatan,
            ]);
            $jurnalId = (int) $pdo->lastInsertId();
        }

        // Ambil daftar siswa aktif di kelas tersebut untuk validasi
        $stmtSiswaKelas = $pdo->prepare('SELECT id FROM siswa WHERE kelas_id = ? AND status_aktif = 1');
        $stmtSiswaKelas->execute([(int) $jadwal['kelas_id']]);
        $validSiswaIds = array_map('intval', $stmtSiswaKelas->fetchAll(PDO::FETCH_COLUMN));

        $stmtUpsertAbsen = $pdo->prepare(
            'INSERT INTO absensi_siswa (jurnal_id, siswa_id, status)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE status = VALUES(status)'
        );

        foreach ($validSiswaIds as $sid) {
            $st = isset($absenSiswaInput[$sid]) ? (string) $absenSiswaInput[$sid] : 'H';
            if (!in_array($st, ['H', 'I', 'S', 'T', 'A'], true)) {
                $st = 'H';
            }
            $stmtUpsertAbsen->execute([$jurnalId, $sid, $st]);
        }

        $pdo->commit();
        set_flash('success', 'Jurnal mengajar dan absensi siswa berhasil disimpan dalam satu transaksi.');
        header('Location: mengajar.php?jadwal_id=' . $jadwalId);
        exit;
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        set_flash('error', 'Gagal menyimpan jurnal & absensi siswa: ' . $e->getMessage());
        header('Location: mengajar.php?jadwal_id=' . $jadwalId);
        exit;
    }
}

// Ambil jadwal hari ini untuk guru login (atau semua jadwal hari ini bila admin tidak punya jadwal sendiri)
$stmtJadwal = $pdo->prepare(
    'SELECT jm.*, k.nama_kelas, m.nama_mapel, m.kode_mapel, u.nama_lengkap AS nama_guru,
            j.id AS jurnal_id, j.status_mengajar, j.materi, j.catatan
     FROM jadwal_mengajar jm
     INNER JOIN kelas k ON k.id = jm.kelas_id
     INNER JOIN mapel m ON m.id = jm.mapel_id
     INNER JOIN users u ON u.id = jm.guru_id
     LEFT JOIN jurnal_mengajar j ON j.jadwal_id = jm.id AND j.tanggal = ?
     WHERE jm.guru_id = ? AND jm.hari = ?
     ORDER BY jm.jam_mulai ASC'
);
$stmtJadwal->execute([$tanggalHariIni, $userId, $hariIni]);
$daftarJadwal = $stmtJadwal->fetchAll();

// Hitung ringkasan status kelas hari ini
$summary = [
    'Belum'       => 0,
    'Masuk'       => 0,
    'Ijin'        => 0,
    'Tidak Masuk' => 0,
];
foreach ($daftarJadwal as $row) {
    if (empty($row['jurnal_id'])) {
        $summary['Belum']++;
    } elseif (isset($summary[$row['status_mengajar']])) {
        $summary[$row['status_mengajar']]++;
    }
}

$selectedJadwalId = isset($_GET['jadwal_id']) ? (int) $_GET['jadwal_id'] : 0;
if ($selectedJadwalId === 0 && !empty($daftarJadwal)) {
    $selectedJadwalId = (int) $daftarJadwal[0]['id'];
}

$selectedJadwal = null;
foreach ($daftarJadwal as $row) {
    if ((int) $row['id'] === $selectedJadwalId) {
        $selectedJadwal = $row;
        break;
    }
}

$siswaKelas = [];
$absensiExisting = [];
if ($selectedJadwal) {
    $stmtSiswa = $pdo->prepare('SELECT * FROM siswa WHERE kelas_id = ? AND status_aktif = 1 ORDER BY nama_siswa ASC');
    $stmtSiswa->execute([(int) $selectedJadwal['kelas_id']]);
    $siswaKelas = $stmtSiswa->fetchAll();

    if (!empty($selectedJadwal['jurnal_id'])) {
        $stmtAbs = $pdo->prepare('SELECT siswa_id, status FROM absensi_siswa WHERE jurnal_id = ?');
        $stmtAbs->execute([(int) $selectedJadwal['jurnal_id']]);
        foreach ($stmtAbs->fetchAll() as $ab) {
            $absensiExisting[(int) $ab['siswa_id']] = $ab['status'];
        }
    }
}

require_once __DIR__ . '/includes/header.php';
?>

<!-- Header -->
<div class="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div>
      <h1 class="text-xl md:text-2xl font-bold">Mengajar Hari Ini</h1>
      <p class="text-xs md:text-sm text-slate-300 mt-1"><?= tanggal_indonesia(null, true) ?></p>
    </div>
    <span class="px-3 py-1 rounded-full bg-slate-700 text-xs font-semibold text-slate-200">
      Jurnal &amp; Absen Siswa Terpadu
    </span>
  </div>
</div>

<div class="px-4 md:px-8 -mt-4 space-y-5">
  <!-- Ringkasan Status Kelas -->
  <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5">
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
      <div class="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/25 border border-amber-100 dark:border-amber-800/40">
        <div class="text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums"><?= $summary['Belum'] ?></div>
        <div class="text-xs font-medium text-amber-800 dark:text-amber-200 mt-0.5">Belum Masuk Kelas</div>
      </div>
      <div class="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/25 border border-emerald-100 dark:border-emerald-800/40">
        <div class="text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums"><?= $summary['Masuk'] ?></div>
        <div class="text-xs font-medium text-emerald-800 dark:text-emerald-200 mt-0.5">Masuk</div>
      </div>
      <div class="p-3 rounded-xl bg-blue-50 dark:bg-blue-900/25 border border-blue-100 dark:border-blue-800/40">
        <div class="text-xl font-bold text-blue-700 dark:text-blue-300 tabular-nums"><?= $summary['Ijin'] ?></div>
        <div class="text-xs font-medium text-blue-800 dark:text-blue-200 mt-0.5">Ijin</div>
      </div>
      <div class="p-3 rounded-xl bg-red-50 dark:bg-red-900/25 border border-red-100 dark:border-red-800/40">
        <div class="text-xl font-bold text-red-700 dark:text-red-300 tabular-nums"><?= $summary['Tidak Masuk'] ?></div>
        <div class="text-xs font-medium text-red-800 dark:text-red-200 mt-0.5">Tidak Masuk</div>
      </div>
    </div>
  </div>

  <?php if (empty($daftarJadwal)): ?>
    <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-10 text-center">
      <svg class="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-3" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
      <h2 class="text-base font-bold text-slate-800 dark:text-white">Tidak Ada Jadwal Mengajar Hari <?= e($hariIni) ?></h2>
      <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Jadwal mengajar Anda untuk hari ini belum tersedia atau libur.</p>
    </div>
  <?php else: ?>
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <!-- Daftar Jadwal Kelas Hari Ini -->
      <div class="lg:col-span-4 space-y-3">
        <h2 class="text-sm font-bold text-slate-800 dark:text-slate-200 px-1">Pilih Jadwal Kelas (<?= count($daftarJadwal) ?>)</h2>
        <?php foreach ($daftarJadwal as $item): ?>
          <?php
            $isActive = (int) $item['id'] === $selectedJadwalId;
            $sudah = !empty($item['jurnal_id']);
            $stLabel = $sudah ? $item['status_mengajar'] : 'Belum Masuk Kelas';
            $stColor = $sudah
              ? ($stLabel === 'Masuk' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : ($stLabel === 'Ijin' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'))
              : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300';
          ?>
          <a href="mengajar.php?jadwal_id=<?= (int) $item['id'] ?>" class="block p-4 rounded-2xl border transition-all <?= $isActive ? 'bg-blue-50/70 dark:bg-blue-900/25 border-blue-500 ring-1 ring-blue-500' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-blue-300' ?>">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <?= format_jam($item['jam_mulai']) ?> - <?= format_jam($item['jam_selesai']) ?>
                </div>
                <div class="font-bold text-sm text-slate-900 dark:text-white mt-0.5"><?= e($item['nama_mapel']) ?></div>
                <div class="text-xs text-slate-600 dark:text-slate-300 mt-0.5">Kelas <?= e($item['nama_kelas']) ?> &bull; <?= (int) $item['jumlah_jp'] ?> JP</div>
              </div>
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold <?= $stColor ?> whitespace-nowrap">
                <?= e($stLabel) ?>
              </span>
            </div>
          </a>
        <?php endforeach; ?>
      </div>

      <!-- Form Terpadu: Jurnal Mengajar + Absensi Siswa (Satu Form & Satu Submit) -->
      <div class="lg:col-span-8">
        <?php if ($selectedJadwal): ?>
          <form method="POST" action="mengajar.php" class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6 space-y-6">
            <?= csrf_field() ?>
            <input type="hidden" name="jadwal_id" value="<?= (int) $selectedJadwal['id'] ?>">

            <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-700">
              <div>
                <span class="text-xs font-semibold text-blue-600 dark:text-blue-400">Formulir Terpadu KBM</span>
                <h2 class="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  <?= e($selectedJadwal['nama_mapel']) ?> — Kelas <?= e($selectedJadwal['nama_kelas']) ?>
                </h2>
                <p class="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5 tabular-nums">
                  Jam <?= format_jam($selectedJadwal['jam_mulai']) ?> - <?= format_jam($selectedJadwal['jam_selesai']) ?> (<?= (int) $selectedJadwal['jumlah_jp'] ?> JP)
                </p>
              </div>
              <?php if (!empty($selectedJadwal['jurnal_id'])): ?>
                <span class="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                  Sudah Tersimpan (Bisa Diperbarui)
                </span>
              <?php endif; ?>
            </div>

            <!-- 1. Bagian Jurnal Mengajar -->
            <div class="space-y-4">
              <h3 class="text-sm font-bold text-slate-900 dark:text-white">1. Jurnal Mengajar</h3>

              <div>
                <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">Status Mengajar</label>
                <div class="grid grid-cols-3 gap-2.5">
                  <?php
                    $curStatus = $selectedJadwal['status_mengajar'] ?? 'Masuk';
                    $statusOptions = [
                      'Masuk' => 'peer-checked:bg-emerald-600 peer-checked:text-white peer-checked:border-emerald-600',
                      'Ijin' => 'peer-checked:bg-blue-600 peer-checked:text-white peer-checked:border-blue-600',
                      'Tidak Masuk' => 'peer-checked:bg-red-600 peer-checked:text-white peer-checked:border-red-600',
                    ];
                  ?>
                  <?php foreach ($statusOptions as $opt => $checkedCls): ?>
                    <label class="cursor-pointer">
                      <input type="radio" name="status_mengajar" value="<?= e($opt) ?>" class="sr-only peer" <?= $curStatus === $opt ? 'checked' : '' ?>>
                      <div class="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-600 text-center text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors <?= $checkedCls ?>">
                        <?= e($opt) ?>
                      </div>
                    </label>
                  <?php endforeach; ?>
                </div>
              </div>

              <div>
                <label for="materi" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Topik / Materi Pembelajaran <span class="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="materi"
                  name="materi"
                  required
                  value="<?= e($selectedJadwal['materi'] ?? '') ?>"
                  placeholder="Contoh: Persamaan Linear Satu Variabel"
                  class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
              </div>

              <div>
                <label for="catatan" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Catatan KBM / Kejadian Kelas
                </label>
                <textarea
                  id="catatan"
                  name="catatan"
                  rows="2"
                  placeholder="Catatan tambahan aktivitas siswa atau kendala pembelajaran..."
                  class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                ><?= e($selectedJadwal['catatan'] ?? '') ?></textarea>
              </div>
            </div>

            <!-- 2. Bagian Absensi Siswa Kelas (Menyatu) -->
            <div class="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-700">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="text-sm font-bold text-slate-900 dark:text-white">2. Absensi Siswa Kelas <?= e($selectedJadwal['nama_kelas']) ?></h3>
                  <p class="text-xs text-slate-500 dark:text-slate-400">H = Hadir, I = Ijin, S = Sakit, T = Terlambat, A = Alfa</p>
                </div>
                <button type="button" onclick="setSemuaHadir()" class="px-3.5 py-1.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-xs font-semibold transition-colors">
                  Semua Hadir (H)
                </button>
              </div>

              <?php if (empty($siswaKelas)): ?>
                <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-700/40 text-xs text-slate-500 dark:text-slate-400 text-center">
                  Belum ada siswa aktif terdaftar di kelas ini.
                </div>
              <?php else: ?>
                <div class="divide-y divide-slate-100 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
                  <?php foreach ($siswaKelas as $idx => $s): ?>
                    <?php
                      $sid = (int) $s['id'];
                      $curAb = $absensiExisting[$sid] ?? 'H';
                    ?>
                    <div class="p-3.5 bg-white dark:bg-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div class="min-w-0">
                        <div class="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          <?= ($idx + 1) ?>. <?= e($s['nama_siswa']) ?>
                        </div>
                        <div class="text-xs text-slate-500 dark:text-slate-400 font-mono">
                          NIS <?= e($s['nis']) ?> &bull; <?= $s['jenis_kelamin'] === 'L' ? 'Laki-laki' : 'Perempuan' ?>
                        </div>
                      </div>

                      <div class="flex items-center gap-1.5 shrink-0">
                        <?php
                          $kodeList = [
                            'H' => 'peer-checked:bg-emerald-600 peer-checked:text-white peer-checked:border-emerald-600',
                            'I' => 'peer-checked:bg-blue-600 peer-checked:text-white peer-checked:border-blue-600',
                            'S' => 'peer-checked:bg-amber-500 peer-checked:text-white peer-checked:border-amber-500',
                            'T' => 'peer-checked:bg-orange-500 peer-checked:text-white peer-checked:border-orange-500',
                            'A' => 'peer-checked:bg-red-600 peer-checked:text-white peer-checked:border-red-600',
                          ];
                        ?>
                        <?php foreach ($kodeList as $kode => $kCls): ?>
                          <label class="cursor-pointer">
                            <input
                              type="radio"
                              name="absensi_siswa[<?= $sid ?>]"
                              value="<?= $kode ?>"
                              class="sr-only peer absen-radio"
                              data-kode="<?= $kode ?>"
                              <?= $curAb === $kode ? 'checked' : '' ?>
                            >
                            <span class="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-600 flex items-center justify-center text-xs font-bold text-slate-600 dark:text-slate-300 transition-colors <?= $kCls ?>">
                              <?= $kode ?>
                            </span>
                          </label>
                        <?php endforeach; ?>
                      </div>
                    </div>
                  <?php endforeach; ?>
                </div>
              <?php endif; ?>
            </div>

            <div class="pt-2">
              <button type="submit" class="w-full py-3.5 px-5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm shadow-sm transition-colors">
                Simpan Jurnal &amp; Absensi Siswa
              </button>
            </div>
          </form>
        <?php endif; ?>
      </div>
    </div>
  <?php endif; ?>
</div>

<script>
  function setSemuaHadir() {
    document.querySelectorAll('.absen-radio[data-kode="H"]').forEach((radio) => {
      radio.checked = true;
    });
  }
</script>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
