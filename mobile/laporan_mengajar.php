<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$pageTitle = 'Laporan Mengajar (Jurnal)';
$activeNav = 'laporan';
$user = current_user();
$sekolah = get_pengaturan_sekolah($pdo);
$userId = (int) $user['id'];

$bulan = isset($_GET['bulan']) ? max(1, min(12, (int) $_GET['bulan'])) : (int) date('n');
$tahun = isset($_GET['tahun']) ? max(2020, min(2100, (int) $_GET['tahun'])) : (int) date('Y');
$filterKelasId = isset($_GET['kelas_id']) ? (int) $_GET['kelas_id'] : 0;

// Proses Update Terpadu Jurnal & Absen Siswa dari Modal Edit
if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['action'] ?? '') === 'update_jurnal_terpadu') {
    require_csrf('laporan_mengajar.php');

    $jurnalId = (int) ($_POST['jurnal_id'] ?? 0);
    $statusMengajar = (string) ($_POST['status_mengajar'] ?? 'Masuk');
    $materi = trim((string) ($_POST['materi'] ?? ''));
    $catatan = trim((string) ($_POST['catatan'] ?? ''));
    $absenInput = $_POST['absensi_siswa'] ?? [];

    if (!in_array($statusMengajar, ['Masuk', 'Ijin', 'Tidak Masuk'], true) || $materi === '') {
        set_flash('error', 'Status mengajar dan materi wajib diisi dengan benar.');
        header("Location: laporan_mengajar.php?bulan={$bulan}&tahun={$tahun}&kelas_id={$filterKelasId}");
        exit;
    }

    if (is_admin()) {
        $stmtCek = $pdo->prepare('SELECT * FROM jurnal_mengajar WHERE id = ? LIMIT 1');
        $stmtCek->execute([$jurnalId]);
    } else {
        $stmtCek = $pdo->prepare('SELECT * FROM jurnal_mengajar WHERE id = ? AND guru_id = ? LIMIT 1');
        $stmtCek->execute([$jurnalId, $userId]);
    }
    $jurnalTarget = $stmtCek->fetch();

    if (!$jurnalTarget) {
        set_flash('error', 'Data jurnal tidak ditemukan atau Anda tidak memiliki hak akses mengubahnya.');
        header("Location: laporan_mengajar.php?bulan={$bulan}&tahun={$tahun}&kelas_id={$filterKelasId}");
        exit;
    }

    try {
        $pdo->beginTransaction();

        $stmtUpJ = $pdo->prepare('UPDATE jurnal_mengajar SET status_mengajar = ?, materi = ?, catatan = ? WHERE id = ?');
        $stmtUpJ->execute([$statusMengajar, $materi, $catatan, $jurnalId]);

        $stmtSiswaKelas = $pdo->prepare('SELECT id FROM siswa WHERE kelas_id = ? AND status_aktif = 1');
        $stmtSiswaKelas->execute([(int) $jurnalTarget['kelas_id']]);
        $validIds = array_map('intval', $stmtSiswaKelas->fetchAll(PDO::FETCH_COLUMN));

        $stmtUpsertAbs = $pdo->prepare(
            'INSERT INTO absensi_siswa (jurnal_id, siswa_id, status)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE status = VALUES(status)'
        );
        foreach ($validIds as $sid) {
            $st = isset($absenInput[$sid]) ? (string) $absenInput[$sid] : 'H';
            if (!in_array($st, ['H', 'I', 'S', 'T', 'A'], true)) {
                $st = 'H';
            }
            $stmtUpsertAbs->execute([$jurnalId, $sid, $st]);
        }

        $pdo->commit();
        set_flash('success', 'Jurnal mengajar dan absensi siswa berhasil diperbarui.');
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        set_flash('error', 'Gagal memperbarui jurnal: ' . $e->getMessage());
    }

    header("Location: laporan_mengajar.php?bulan={$bulan}&tahun={$tahun}&kelas_id={$filterKelasId}");
    exit;
}

$prevTs = mktime(0, 0, 0, $bulan - 1, 1, $tahun);
$nextTs = mktime(0, 0, 0, $bulan + 1, 1, $tahun);
$prevBulan = (int) date('n', $prevTs);
$prevTahun = (int) date('Y', $prevTs);
$nextBulan = (int) date('n', $nextTs);
$nextTahun = (int) date('Y', $nextTs);
$namaBulanTahun = bulan_indonesia($bulan) . ' ' . $tahun;

$allKelas = $pdo->query('SELECT id, nama_kelas FROM kelas ORDER BY nama_kelas ASC')->fetchAll();

// Query riwayat jurnal (guru lihat miliknya, admin dapat melihat semua atau miliknya)
$sql = 'SELECT j.*, k.nama_kelas, m.nama_mapel, u.nama_lengkap AS nama_guru,
               jm.jam_mulai, jm.jam_selesai, jm.jumlah_jp
        FROM jurnal_mengajar j
        INNER JOIN kelas k ON k.id = j.kelas_id
        INNER JOIN mapel m ON m.id = j.mapel_id
        INNER JOIN users u ON u.id = j.guru_id
        INNER JOIN jadwal_mengajar jm ON jm.id = j.jadwal_id
        WHERE MONTH(j.tanggal) = ? AND YEAR(j.tanggal) = ?';
$params = [$bulan, $tahun];

if (!is_admin()) {
    $sql .= ' AND j.guru_id = ?';
    $params[] = $userId;
}
if ($filterKelasId > 0) {
    $sql .= ' AND j.kelas_id = ?';
    $params[] = $filterKelasId;
}
$sql .= ' ORDER BY j.tanggal DESC, jm.jam_mulai DESC';

$stmtJurnal = $pdo->prepare($sql);
$stmtJurnal->execute($params);
$jurnalList = $stmtJurnal->fetchAll();

$stats = ['Masuk' => 0, 'Ijin' => 0, 'Tidak Masuk' => 0];
$totalJp = 0;
foreach ($jurnalList as $row) {
    if (isset($stats[$row['status_mengajar']])) {
        $stats[$row['status_mengajar']]++;
    }
    if ($row['status_mengajar'] === 'Masuk') {
        $totalJp += (int) $row['jumlah_jp'];
    }
}

// Preload rincian absensi siswa untuk semua jurnal yang tampil + daftar siswa per kelas untuk modal edit
$absenMap = [];
$siswaPerKelas = [];
if (!empty($jurnalList)) {
    $jurnalIds = array_map(fn($r) => (int) $r['id'], $jurnalList);
    $placeholders = implode(',', array_fill(0, count($jurnalIds), '?'));
    $stmtAbs = $pdo->prepare("SELECT jurnal_id, siswa_id, status FROM absensi_siswa WHERE jurnal_id IN ($placeholders)");
    $stmtAbs->execute($jurnalIds);
    foreach ($stmtAbs->fetchAll() as $ab) {
        $jid = (int) $ab['jurnal_id'];
        $sid = (int) $ab['siswa_id'];
        $absenMap[$jid][$sid] = $ab['status'];
    }

    $kelasIds = array_values(array_unique(array_map(fn($r) => (int) $r['kelas_id'], $jurnalList)));
    $kPlaceholders = implode(',', array_fill(0, count($kelasIds), '?'));
    $stmtSis = $pdo->prepare("SELECT id, nis, nama_siswa, kelas_id FROM siswa WHERE kelas_id IN ($kPlaceholders) AND status_aktif = 1 ORDER BY nama_siswa ASC");
    $stmtSis->execute($kelasIds);
    foreach ($stmtSis->fetchAll() as $s) {
        $siswaPerKelas[(int) $s['kelas_id']][] = $s;
    }
}

$prefixBulan = sprintf('%04d-%02d', $tahun, $bulan);
$pdfJurnalRows = array_map(static function (array $row) use ($absenMap): array {
    $jid = (int) $row['id'];
    $counts = ['H' => 0, 'I' => 0, 'S' => 0, 'T' => 0, 'A' => 0];
    foreach (($absenMap[$jid] ?? []) as $stAb) {
        if (isset($counts[$stAb])) {
            $counts[$stAb]++;
        }
    }
    $materiTxt = (string) $row['materi'];
    if (!empty($row['catatan'])) {
        $materiTxt .= "\n(" . (string) $row['catatan'] . ')';
    }
    return [
        'tanggal'  => tanggal_indonesia($row['tanggal']),
        'jam'      => format_jam($row['jam_mulai']) . '-' . format_jam($row['jam_selesai']),
        'guru'     => (string) ($row['nama_guru'] ?? '-'),
        'kelas'    => (string) ($row['nama_kelas'] ?? '-'),
        'mapel'    => (string) ($row['nama_mapel'] ?? '-'),
        'status'   => (string) ($row['status_mengajar'] ?? '-'),
        'materi'   => $materiTxt,
        'presensi' => "H:{$counts['H']} I:{$counts['I']} S:{$counts['S']} T:{$counts['T']} A:{$counts['A']}",
    ];
}, $jurnalList);

$kelasLabelPdf = 'Semua Kelas';
if ($filterKelasId > 0) {
    foreach ($allKelas as $k) {
        if ((int) $k['id'] === $filterKelasId) {
            $kelasLabelPdf = 'Kelas ' . $k['nama_kelas'];
            break;
        }
    }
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
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 class="text-xl md:text-2xl font-bold">Mengajar (Jurnal)</h1>
      <p class="text-xs md:text-sm text-slate-300 mt-1">Riwayat jurnal, materi mengajar, dan presensi siswa</p>
    </div>
    <button type="button" onclick="exportJurnalPdf()" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors">
      <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
      <span>Export PDF (.pdf)</span>
    </button>
  </div>
</div>

<div class="px-4 md:px-8 -mt-4 space-y-5">
  <!-- Filter Kelas & Navigasi Bulan -->
  <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 space-y-3">
    <form method="GET" action="laporan_mengajar.php" class="flex flex-wrap items-center gap-3">
      <input type="hidden" name="bulan" value="<?= $bulan ?>">
      <input type="hidden" name="tahun" value="<?= $tahun ?>">
      <label for="kelas_id" class="text-xs font-semibold text-slate-600 dark:text-slate-300">Filter Kelas:</label>
      <select id="kelas_id" name="kelas_id" onchange="this.form.submit()" class="flex-1 min-w-[160px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
        <option value="0">Semua Kelas</option>
        <?php foreach ($allKelas as $k): ?>
          <option value="<?= (int) $k['id'] ?>" <?= $filterKelasId === (int) $k['id'] ? 'selected' : '' ?>>
            Kelas <?= e($k['nama_kelas']) ?>
          </option>
        <?php endforeach; ?>
      </select>
    </form>

    <div class="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-700">
      <a href="?bulan=<?= $prevBulan ?>&tahun=<?= $prevTahun ?>&kelas_id=<?= $filterKelasId ?>" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors">
        &lt; Sebelumnya
      </a>
      <div class="text-sm md:text-base font-bold text-slate-900 dark:text-white">
        <?= e($namaBulanTahun) ?>
      </div>
      <a href="?bulan=<?= $nextBulan ?>&tahun=<?= $nextTahun ?>&kelas_id=<?= $filterKelasId ?>" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors">
        Berikutnya &gt;
      </a>
    </div>
  </div>

  <!-- Ringkasan Statistik 3 Kolom -->
  <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5">
    <div class="grid grid-cols-3 gap-3 text-center">
      <div class="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/25">
        <div class="text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums"><?= $stats['Masuk'] ?></div>
        <div class="text-xs font-medium text-emerald-700 dark:text-emerald-300 mt-0.5">Masuk</div>
      </div>
      <div class="p-3 rounded-xl bg-blue-50 dark:bg-blue-900/25">
        <div class="text-xl font-bold text-blue-700 dark:text-blue-300 tabular-nums"><?= $stats['Ijin'] ?></div>
        <div class="text-xs font-medium text-blue-700 dark:text-blue-300 mt-0.5">Ijin</div>
      </div>
      <div class="p-3 rounded-xl bg-red-50 dark:bg-red-900/25">
        <div class="text-xl font-bold text-red-700 dark:text-red-300 tabular-nums"><?= $stats['Tidak Masuk'] ?></div>
        <div class="text-xs font-medium text-red-700 dark:text-red-300 mt-0.5">Tidak Masuk</div>
      </div>
    </div>
  </div>

  <!-- Daftar Riwayat Jurnal -->
  <div class="space-y-3">
    <div class="flex items-center justify-between px-1">
      <h2 class="text-sm font-bold text-slate-900 dark:text-white">Riwayat Jurnal</h2>
      <span class="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">Total <?= $totalJp ?> Jam Mengajar (JP)</span>
    </div>

    <?php if (empty($jurnalList)): ?>
      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-8 text-center">
        <p class="text-sm font-medium text-slate-500 dark:text-slate-400">
          Belum ada riwayat jurnal mengajar pada <?= e($namaBulanTahun) ?>.
        </p>
      </div>
    <?php else: ?>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <?php foreach ($jurnalList as $row): ?>
          <?php
            $jid = (int) $row['id'];
            $kid = (int) $row['kelas_id'];
            $counts = ['H' => 0, 'I' => 0, 'S' => 0, 'T' => 0, 'A' => 0];
            foreach (($absenMap[$jid] ?? []) as $stAb) {
                if (isset($counts[$stAb])) {
                    $counts[$stAb]++;
                }
            }
            $stBadge = $row['status_mengajar'] === 'Masuk'
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
              : ($row['status_mengajar'] === 'Ijin'
                ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300');

            $modalPayload = [
                'jurnal_id'       => $jid,
                'mapel'           => $row['nama_mapel'],
                'kelas'           => $row['nama_kelas'],
                'tanggal'         => tanggal_indonesia($row['tanggal']),
                'status_mengajar' => $row['status_mengajar'],
                'materi'          => $row['materi'],
                'catatan'         => $row['catatan'] ?? '',
                'siswa'           => array_map(function ($s) use ($absenMap, $jid) {
                    $sid = (int) $s['id'];
                    return [
                        'id'     => $sid,
                        'nis'    => $s['nis'],
                        'nama'   => $s['nama_siswa'],
                        'status' => $absenMap[$jid][$sid] ?? 'H',
                    ];
                }, $siswaPerKelas[$kid] ?? []),
            ];
          ?>
          <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 flex flex-col justify-between gap-4">
            <div class="space-y-3">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <h3 class="text-base font-bold text-slate-900 dark:text-white"><?= e($row['nama_mapel']) ?></h3>
                  <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    Kelas <?= e($row['nama_kelas']) ?> &bull; <?= tanggal_indonesia($row['tanggal']) ?> &bull; <?= format_jam($row['jam_mulai']) ?> - <?= format_jam($row['jam_selesai']) ?>
                  </p>
                  <?php if (is_admin()): ?>
                    <p class="text-[11px] text-slate-400 mt-0.5">Pengampu: <?= e($row['nama_guru']) ?></p>
                  <?php endif; ?>
                </div>
                <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold <?= $stBadge ?> whitespace-nowrap">
                  <?= e($row['status_mengajar']) ?>
                </span>
              </div>

              <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40">
                <div class="text-xs font-semibold text-slate-700 dark:text-slate-200"><?= e($row['materi']) ?></div>
                <?php if (!empty($row['catatan'])): ?>
                  <div class="text-xs text-slate-500 dark:text-slate-400 mt-1"><?= e($row['catatan']) ?></div>
                <?php endif; ?>
              </div>

              <!-- Chip Rincian Absensi Siswa -->
              <div class="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                <span class="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">H - Hadir: <?= $counts['H'] ?></span>
                <span class="px-2 py-1 rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">I - Ijin: <?= $counts['I'] ?></span>
                <span class="px-2 py-1 rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">S - Sakit: <?= $counts['S'] ?></span>
                <span class="px-2 py-1 rounded-lg bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">T - Terlambat: <?= $counts['T'] ?></span>
                <span class="px-2 py-1 rounded-lg bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">A - Alfa: <?= $counts['A'] ?></span>
              </div>
            </div>

            <div class="pt-3 border-t border-slate-100 dark:border-slate-700 flex justify-end">
              <button
                type="button"
                onclick='openEditJurnalModal(<?= json_encode($modalPayload, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT) ?>)'
                class="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
              >
                Edit Jurnal &amp; Absen Siswa
              </button>
            </div>
          </div>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
  </div>
</div>

<!-- Modal Edit Terpadu Jurnal & Absensi Siswa -->
<div id="edit-jurnal-modal" class="hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
  <div class="bg-white dark:bg-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-700 shadow-xl">
    <div class="p-5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
      <div>
        <h3 class="text-base font-bold text-slate-900 dark:text-white" id="modal-judul">Edit Jurnal &amp; Absen Siswa</h3>
        <p class="text-xs text-slate-500 dark:text-slate-400" id="modal-subjudul"></p>
      </div>
      <button type="button" onclick="closeEditJurnalModal()" class="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <form method="POST" action="laporan_mengajar.php?bulan=<?= $bulan ?>&tahun=<?= $tahun ?>&kelas_id=<?= $filterKelasId ?>" class="overflow-y-auto p-5 space-y-4">
      <?= csrf_field() ?>
      <input type="hidden" name="action" value="update_jurnal_terpadu">
      <input type="hidden" name="jurnal_id" id="modal-jurnal-id">

      <div>
        <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Status Mengajar</label>
        <select name="status_mengajar" id="modal-status-mengajar" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
          <option value="Masuk">Masuk</option>
          <option value="Ijin">Ijin</option>
          <option value="Tidak Masuk">Tidak Masuk</option>
        </select>
      </div>

      <div>
        <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Materi Pembelajaran</label>
        <input type="text" name="materi" id="modal-materi" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
      </div>

      <div>
        <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Catatan</label>
        <textarea name="catatan" id="modal-catatan" rows="2" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"></textarea>
      </div>

      <div>
        <div class="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">Absensi Siswa</div>
        <div id="modal-siswa-list" class="divide-y divide-slate-100 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden"></div>
      </div>

      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="closeEditJurnalModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200">
          Batal
        </button>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-[#1E293B] dark:bg-blue-600 text-white text-xs font-semibold">
          Simpan Perubahan
        </button>
      </div>
    </form>
  </div>
</div>

<div id="pdf-jurnal-notice" class="hidden mx-4 md:mx-8 mt-4 p-3 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-300"></div>

<script>
  const JURNAL_PDF_DATA = <?= json_encode([
      'sekolah' => [
          'nama'   => $sekolah['nama_sekolah'] ?? 'Sekolah',
          'alamat' => $sekolah['alamat'] ?? '',
      ],
      'user' => [
          'nama' => $user['nama_lengkap'] ?? '-',
          'role' => $user['role'] ?? 'guru',
      ],
      'periode'    => $namaBulanTahun,
      'prefix'     => $prefixBulan,
      'kelasLabel' => $kelasLabelPdf,
      'dicetak'    => tanggal_indonesia(date('Y-m-d')),
      'stats'      => $stats,
      'totalJp'    => $totalJp,
      'rows'       => $pdfJurnalRows,
  ], JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT) ?>;

  function exportJurnalPdf() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      const notice = document.getElementById('pdf-jurnal-notice');
      if (notice) {
        notice.textContent = 'Library jsPDF belum termuat. Periksa koneksi internet Anda.';
        notice.classList.remove('hidden');
      }
      return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const d = JURNAL_PDF_DATA;

    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(d.sekolah.nama, 148.5, 16, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(d.sekolah.alamat, 148.5, 21, { align: 'center' });
    doc.line(14, 24, 283, 24);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('LAPORAN JURNAL MENGAJAR GURU', 148.5, 31, { align: 'center' });

    const guruLabel = d.user.role === 'admin' ? 'Semua Guru' : d.user.nama;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Periode: ${d.periode}   |   Filter Kelas: ${d.kelasLabel}   |   Guru: ${guruLabel}`, 14, 38);
    doc.text(
      `Ringkasan: Masuk ${d.stats.Masuk}  |  Ijin ${d.stats.Ijin}  |  Tidak Masuk ${d.stats['Tidak Masuk']}  |  Total Jam Mengajar: ${d.totalJp} JP`,
      14,
      43
    );

    const body = d.rows.length === 0
      ? [['-', '-', '-', '-', '-', `Belum ada riwayat jurnal mengajar pada ${d.periode}`, '-', '-', '-']]
      : d.rows.map((r, i) => [
          String(i + 1),
          r.tanggal,
          r.jam,
          r.guru,
          r.kelas,
          r.mapel,
          r.status,
          r.materi,
          r.presensi,
        ]);

    doc.autoTable({
      startY: 47,
      head: [['No', 'Tanggal', 'Jam', 'Nama Guru', 'Kelas', 'Mata Pelajaran', 'Status', 'Materi & Catatan', 'Presensi Siswa']],
      body,
      styles: { fontSize: 8, cellPadding: 2.2 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        4: { halign: 'center', cellWidth: 16 },
        8: { cellWidth: 34 },
      },
    });

    const finalY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : 120) + 12;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Dicetak tanggal: ${d.dicetak}`, 14, finalY);
    doc.text(d.user.role === 'admin' ? 'Administrator,' : 'Guru Mata Pelajaran,', 220, finalY);
    doc.setFont('helvetica', 'bold');
    doc.text(d.user.nama, 220, finalY + 18);

    doc.save(`laporan_jurnal_mengajar_${d.prefix}.pdf`);
  }

  function openEditJurnalModal(data) {
    document.getElementById('modal-jurnal-id').value = data.jurnal_id;
    document.getElementById('modal-judul').textContent = `${data.mapel} — Kelas ${data.kelas}`;
    document.getElementById('modal-subjudul').textContent = data.tanggal;
    document.getElementById('modal-status-mengajar').value = data.status_mengajar;
    document.getElementById('modal-materi').value = data.materi;
    document.getElementById('modal-catatan').value = data.catatan || '';

    const listEl = document.getElementById('modal-siswa-list');
    listEl.innerHTML = '';

    const kodes = ['H', 'I', 'S', 'T', 'A'];
    data.siswa.forEach((s, idx) => {
      const row = document.createElement('div');
      row.className = 'p-3 bg-white dark:bg-slate-800 flex flex-wrap items-center justify-between gap-2';

      const info = document.createElement('div');
      info.innerHTML = `<div class="text-xs font-semibold text-slate-900 dark:text-white">${idx + 1}. ${escapeHtml(s.nama)}</div>
                        <div class="text-[11px] font-mono text-slate-400">NIS ${escapeHtml(s.nis)}</div>`;
      row.appendChild(info);

      const radios = document.createElement('div');
      radios.className = 'flex items-center gap-1';
      kodes.forEach((k) => {
        const lbl = document.createElement('label');
        lbl.className = 'cursor-pointer';
        lbl.innerHTML = `<input type="radio" name="absensi_siswa[${s.id}]" value="${k}" class="sr-only peer" ${s.status === k ? 'checked' : ''}>
                         <span class="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-600 flex items-center justify-center text-xs font-bold text-slate-600 dark:text-slate-300 peer-checked:bg-blue-600 peer-checked:text-white peer-checked:border-blue-600">${k}</span>`;
        radios.appendChild(lbl);
      });
      row.appendChild(radios);
      listEl.appendChild(row);
    });

    document.getElementById('edit-jurnal-modal').classList.remove('hidden');
  }

  function closeEditJurnalModal() {
    document.getElementById('edit-jurnal-modal').classList.add('hidden');
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
</script>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
