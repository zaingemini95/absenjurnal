<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$pageTitle = 'Penilaian Sikap Siswa';
$activeNav = 'penilaian_sikap';
$user = current_user();
$sekolah = get_pengaturan_sekolah($pdo);
$userId = (int) $user['id'];

$isAdmin = is_admin();
if ($isAdmin) {
    $allKelas = $pdo->query('SELECT id, nama_kelas FROM kelas ORDER BY nama_kelas ASC')->fetchAll();
} else {
    $stmtAllowedKelas = $pdo->prepare(
        'SELECT DISTINCT k.id, k.nama_kelas
         FROM kelas k
         INNER JOIN jadwal_mengajar jm ON jm.kelas_id = k.id
         WHERE jm.guru_id = ?
         ORDER BY k.nama_kelas ASC'
    );
    $stmtAllowedKelas->execute([$userId]);
    $allKelas = $stmtAllowedKelas->fetchAll();
}

$allowedKelasIds = array_map(static fn(array $k): int => (int) $k['id'], $allKelas);
$reqKelasId = isset($_GET['kelas_id']) ? (int) $_GET['kelas_id'] : 0;
$selectedKelasId = in_array($reqKelasId, $allowedKelasIds, true) ? $reqKelasId : (int) ($allowedKelasIds[0] ?? 0);

if ($isAdmin) {
    $allMapel = $pdo->query('SELECT id, kode_mapel, nama_mapel FROM mapel ORDER BY nama_mapel ASC')->fetchAll();
} elseif ($selectedKelasId > 0) {
    $stmtAllowedMapel = $pdo->prepare(
        'SELECT DISTINCT m.id, m.kode_mapel, m.nama_mapel
         FROM mapel m
         INNER JOIN jadwal_mengajar jm ON jm.mapel_id = m.id
         WHERE jm.guru_id = ? AND jm.kelas_id = ?
         ORDER BY m.nama_mapel ASC'
    );
    $stmtAllowedMapel->execute([$userId, $selectedKelasId]);
    $allMapel = $stmtAllowedMapel->fetchAll();
} else {
    $allMapel = [];
}

$allowedMapelIds = array_map(static fn(array $m): int => (int) $m['id'], $allMapel);
$reqMapelId = isset($_GET['mapel_id']) ? (int) $_GET['mapel_id'] : 0;
$selectedMapelId = in_array($reqMapelId, $allowedMapelIds, true) ? $reqMapelId : (int) ($allowedMapelIds[0] ?? 0);
$hasMatchingSchedule = $isAdmin || ($selectedKelasId > 0 && $selectedMapelId > 0);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    require_csrf('penilaian_sikap.php');
    $aksi = (string) ($_POST['aksi'] ?? '');

    if ($aksi === 'simpan_sikap_massal') {
        $kelasId = (int) ($_POST['kelas_id'] ?? 0);
        $mapelId = (int) ($_POST['mapel_id'] ?? 0);
        $judul = trim((string) ($_POST['judul_penilaian'] ?? ''));
        $tanggal = (string) ($_POST['tanggal'] ?? date('Y-m-d'));

        if ($kelasId <= 0 || $mapelId <= 0 || $judul === '') {
            set_flash('error', 'Kelas, Mata Pelajaran, dan Aspek Sikap wajib diisi.');
            header("Location: penilaian_sikap.php?kelas_id={$kelasId}&mapel_id={$mapelId}");
            exit;
        }

        if (!$isAdmin) {
            $stmtCekJadwal = $pdo->prepare('SELECT COUNT(*) FROM jadwal_mengajar WHERE guru_id = ? AND kelas_id = ? AND mapel_id = ?');
            $stmtCekJadwal->execute([$userId, $kelasId, $mapelId]);
            if ((int) $stmtCekJadwal->fetchColumn() === 0) {
                set_flash('error', 'Akses ditolak: Guru hanya dapat mengisi penilaian sikap sesuai kelas dan mata pelajaran pada jadwal mengajar masing-masing.');
                header("Location: penilaian_sikap.php?kelas_id={$selectedKelasId}&mapel_id={$selectedMapelId}");
                exit;
            }
        }

        $sikapInputs = $_POST['predikat_sikap'] ?? [];
        $catatanInputs = $_POST['catatan_siswa'] ?? [];
        $stmtSiswa = $pdo->prepare('SELECT id FROM siswa WHERE kelas_id = ? AND status_aktif = 1');
        $stmtSiswa->execute([$kelasId]);
        $siswaIds = array_map('intval', $stmtSiswa->fetchAll(PDO::FETCH_COLUMN));

        try {
            $pdo->beginTransaction();
            $stmtIns = $pdo->prepare(
                "INSERT INTO penilaian_siswa
                 (guru_id, kelas_id, mapel_id, siswa_id, kategori, jenis_penilaian, judul_penilaian, tanggal, nilai_angka, predikat_sikap, catatan)
                 VALUES (?, ?, ?, ?, 'Sikap', 'Sikap', ?, ?, NULL, ?, ?)"
            );

            $countInserted = 0;
            foreach ($siswaIds as $sid) {
                $pred = (string) ($sikapInputs[$sid] ?? 'Baik');
                if (!in_array($pred, ['Sangat Baik', 'Baik', 'Cukup', 'Perlu Bimbingan'], true)) {
                    $pred = 'Baik';
                }
                $catatan = trim((string) ($catatanInputs[$sid] ?? ''));
                $stmtIns->execute([$userId, $kelasId, $mapelId, $sid, $judul, $tanggal, $pred, $catatan]);
                $countInserted++;
            }

            $pdo->commit();
            set_flash('success', "Berhasil menyimpan {$countInserted} penilaian sikap ({$judul}).");
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            set_flash('error', 'Gagal menyimpan penilaian sikap: ' . $e->getMessage());
        }

        header("Location: penilaian_sikap.php?kelas_id={$kelasId}&mapel_id={$mapelId}");
        exit;
    }

    if ($aksi === 'hapus_penilaian') {
        $id = (int) ($_POST['penilaian_id'] ?? 0);
        if (is_admin()) {
            $stmtDel = $pdo->prepare("DELETE FROM penilaian_siswa WHERE id = ? AND kategori = 'Sikap'");
            $stmtDel->execute([$id]);
        } else {
            $stmtDel = $pdo->prepare("DELETE FROM penilaian_siswa WHERE id = ? AND guru_id = ? AND kategori = 'Sikap'");
            $stmtDel->execute([$id, $userId]);
        }
        set_flash('success', 'Data penilaian sikap berhasil dihapus.');
        header("Location: penilaian_sikap.php?kelas_id={$selectedKelasId}&mapel_id={$selectedMapelId}");
        exit;
    }
}

$stmtSiswaKelas = $pdo->prepare('SELECT * FROM siswa WHERE kelas_id = ? AND status_aktif = 1 ORDER BY nama_siswa ASC');
$stmtSiswaKelas->execute([$selectedKelasId]);
$siswaKelas = $stmtSiswaKelas->fetchAll();

$sqlSikap = "SELECT p.*, s.nis, s.nama_siswa, u.nama_lengkap AS nama_guru
             FROM penilaian_siswa p
             INNER JOIN siswa s ON s.id = p.siswa_id
             INNER JOIN users u ON u.id = p.guru_id
             WHERE p.kategori = 'Sikap' AND p.kelas_id = ? AND p.mapel_id = ?";
$paramsSikap = [$selectedKelasId, $selectedMapelId];
if (!is_admin()) {
    $sqlSikap .= ' AND p.guru_id = ?';
    $paramsSikap[] = $userId;
}
$sqlSikap .= ' ORDER BY p.tanggal DESC, p.id DESC';
$stmtSikap = $pdo->prepare($sqlSikap);
$stmtSikap->execute($paramsSikap);
$riwayatSikap = $stmtSikap->fetchAll();

$rekapSikap = [];
foreach ($siswaKelas as $s) {
    $rekapSikap[(int) $s['id']] = [
        'nis'      => (string) $s['nis'],
        'nama'     => (string) $s['nama_siswa'],
        'predikat' => '-',
        'catatan'  => '-',
        'total'    => 0,
    ];
}
foreach ($riwayatSikap as $rn) {
    $sid = (int) $rn['siswa_id'];
    if (!isset($rekapSikap[$sid])) {
        continue;
    }
    $rekapSikap[$sid]['total']++;
    if ($rekapSikap[$sid]['predikat'] === '-' && !empty($rn['predikat_sikap'])) {
        $rekapSikap[$sid]['predikat'] = (string) $rn['predikat_sikap'];
        $rekapSikap[$sid]['catatan'] = !empty($rn['catatan']) ? (string) $rn['catatan'] : '-';
    }
}
$rekapSikapRows = array_values($rekapSikap);

$selectedKelasNama = '-';
foreach ($allKelas as $k) {
    if ((int) $k['id'] === $selectedKelasId) {
        $selectedKelasNama = (string) $k['nama_kelas'];
        break;
    }
}
$selectedMapelNama = '-';
foreach ($allMapel as $m) {
    if ((int) $m['id'] === $selectedMapelId) {
        $selectedMapelNama = (string) $m['nama_mapel'];
        break;
    }
}

require_once __DIR__ . '/includes/header.php';
?>

<div class="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 class="text-xl md:text-2xl font-bold">Penilaian Sikap Siswa</h1>
      <p class="text-xs md:text-sm text-slate-300 mt-1">Menu terpisah untuk observasi karakter, predikat sikap, dan catatan pembinaan siswa</p>
    </div>
    <div class="flex flex-wrap gap-2">
      <a href="penilaian_akademik.php?kelas_id=<?= $selectedKelasId ?>&mapel_id=<?= $selectedMapelId ?>" class="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold transition-colors">
        Buka Nilai Akademik
      </a>
      <button type="button" onclick="cetakSikapPdf()" class="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors">
        Cetak PDF (.pdf)
      </button>
      <button type="button" onclick="exportSikapExcel()" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors">
        Export Excel (.xlsx)
      </button>
    </div>
  </div>
</div>

<div class="px-4 md:px-8 -mt-4 space-y-5">
  <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-700">
      <div class="text-xs text-slate-600 dark:text-slate-300">
        <?php if ($isAdmin): ?>
          <span class="px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-semibold mr-1.5">Akses Administrator</span>
          Anda dapat menilai sikap seluruh kelas dan mata pelajaran.
        <?php else: ?>
          <span class="px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-semibold mr-1.5">Sesuai Jadwal Mengajar</span>
          Pilihan kelas &amp; mata pelajaran otomatis dibatasi sesuai jadwal mengajar Anda.
        <?php endif; ?>
      </div>
      <?php if (!$isAdmin): ?>
        <a href="jadwal_guru.php" class="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline">Kelola Jadwal Saya &rarr;</a>
      <?php endif; ?>
    </div>

    <?php if (!$hasMatchingSchedule): ?>
      <div class="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
        Anda belum memiliki jadwal mengajar terdaftar. Silakan tambahkan kelas &amp; mata pelajaran pada menu <a href="jadwal_guru.php" class="font-bold underline">Jadwal Mengajar Saya</a> terlebih dahulu sebelum mengisi penilaian sikap.
      </div>
    <?php endif; ?>

    <form method="GET" action="penilaian_sikap.php" class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
      <div>
        <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Kelas</label>
        <select name="kelas_id" onchange="this.form.submit()" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm" <?= empty($allKelas) ? 'disabled' : '' ?>>
          <?php if (empty($allKelas)): ?>
            <option value="0">Belum ada kelas pada jadwal Anda</option>
          <?php else: ?>
            <?php foreach ($allKelas as $k): ?>
              <option value="<?= (int) $k['id'] ?>" <?= $selectedKelasId === (int) $k['id'] ? 'selected' : '' ?>>Kelas <?= e($k['nama_kelas']) ?></option>
            <?php endforeach; ?>
          <?php endif; ?>
        </select>
      </div>
      <div>
        <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Mata Pelajaran</label>
        <select name="mapel_id" onchange="this.form.submit()" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm" <?= empty($allMapel) ? 'disabled' : '' ?>>
          <?php if (empty($allMapel)): ?>
            <option value="0">Belum ada mapel pada kelas ini</option>
          <?php else: ?>
            <?php foreach ($allMapel as $m): ?>
              <option value="<?= (int) $m['id'] ?>" <?= $selectedMapelId === (int) $m['id'] ? 'selected' : '' ?>><?= e($m['nama_mapel']) ?></option>
            <?php endforeach; ?>
          <?php endif; ?>
        </select>
      </div>
    </form>
  </div>

  <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
    <div class="lg:col-span-6 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6">
      <div class="mb-4">
        <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Observasi Sikap</span>
        <h2 class="text-base font-bold text-slate-900 dark:text-white mt-1.5">Form Penilaian Sikap Siswa</h2>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Pilih predikat karakter dan tambahkan catatan observasi bila diperlukan.</p>
      </div>

      <form method="POST" action="penilaian_sikap.php?kelas_id=<?= $selectedKelasId ?>&mapel_id=<?= $selectedMapelId ?>" class="space-y-4">
        <?= csrf_field() ?>
        <input type="hidden" name="aksi" value="simpan_sikap_massal">
        <input type="hidden" name="kelas_id" value="<?= $selectedKelasId ?>">
        <input type="hidden" name="mapel_id" value="<?= $selectedMapelId ?>">

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Aspek Sikap yang Dinilai</label>
            <input type="text" name="judul_penilaian" required placeholder="Misal: Disiplin & Kerja Sama" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Tanggal</label>
            <input type="date" name="tanggal" value="<?= date('Y-m-d') ?>" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm">
          </div>
        </div>

        <div class="divide-y divide-slate-100 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
          <?php foreach ($siswaKelas as $idx => $s): ?>
            <?php $sid = (int) $s['id']; ?>
            <div class="p-3.5 bg-white dark:bg-slate-800 space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div class="text-sm font-semibold text-slate-900 dark:text-white"><?= ($idx + 1) ?>. <?= e($s['nama_siswa']) ?></div>
                  <div class="text-[11px] font-mono text-slate-400">NIS <?= e($s['nis']) ?></div>
                </div>
                <select name="predikat_sikap[<?= $sid ?>]" class="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-xs font-semibold">
                  <option value="Sangat Baik">Sangat Baik</option>
                  <option value="Baik" selected>Baik</option>
                  <option value="Cukup">Cukup</option>
                  <option value="Perlu Bimbingan">Perlu Bimbingan</option>
                </select>
              </div>
              <input type="text" name="catatan_siswa[<?= $sid ?>]" placeholder="Catatan observasi sikap siswa (opsional)" class="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/30 text-xs">
            </div>
          <?php endforeach; ?>
        </div>

        <button type="submit" <?= (!$hasMatchingSchedule || empty($siswaKelas)) ? 'disabled' : '' ?> class="w-full py-3.5 px-5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
          Simpan Penilaian Sikap
        </button>
      </form>
    </div>

    <div class="lg:col-span-6 space-y-5">
      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
        <h2 class="text-base font-bold text-slate-900 dark:text-white mb-3">Rekap Penilaian Sikap Siswa</h2>
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left">
            <thead class="border-b border-slate-200 dark:border-slate-700 text-slate-500">
              <tr>
                <th class="py-2 pr-2">NIS</th>
                <th class="py-2 pr-2">Nama Siswa</th>
                <th class="py-2 pr-2">Predikat Terbaru</th>
                <th class="py-2">Catatan Observasi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-700">
              <?php foreach ($rekapSikapRows as $rk): ?>
                <tr>
                  <td class="py-2.5 pr-2 font-mono text-slate-500"><?= e($rk['nis']) ?></td>
                  <td class="py-2.5 pr-2 font-semibold text-slate-800 dark:text-slate-100"><?= e($rk['nama']) ?></td>
                  <td class="py-2.5 pr-2 font-semibold text-emerald-700 dark:text-emerald-300"><?= e($rk['predikat']) ?></td>
                  <td class="py-2.5 text-slate-500 dark:text-slate-400"><?= e($rk['catatan']) ?></td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      </div>

      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
        <h2 class="text-sm font-bold text-slate-900 dark:text-white mb-3">Riwayat Observasi Sikap (<?= count($riwayatSikap) ?>)</h2>
        <?php if (empty($riwayatSikap)): ?>
          <p class="text-xs text-slate-500 text-center py-4">Belum ada catatan penilaian sikap pada kelas dan mata pelajaran ini.</p>
        <?php else: ?>
          <div class="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            <?php foreach (array_slice($riwayatSikap, 0, 25) as $rn): ?>
              <div class="p-3 rounded-xl border border-slate-100 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-700/30 flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"><?= e((string) $rn['predikat_sikap']) ?></span>
                    <span class="text-[11px] text-slate-400 font-mono"><?= tanggal_indonesia($rn['tanggal']) ?></span>
                  </div>
                  <div class="text-xs font-bold text-slate-900 dark:text-white mt-1"><?= e($rn['nama_siswa']) ?> &mdash; <?= e($rn['judul_penilaian']) ?></div>
                  <?php if (!empty($rn['catatan'])): ?>
                    <div class="text-[11px] text-slate-500 mt-0.5"><?= e($rn['catatan']) ?></div>
                  <?php endif; ?>
                </div>
                <form method="POST" action="penilaian_sikap.php?kelas_id=<?= $selectedKelasId ?>&mapel_id=<?= $selectedMapelId ?>" onsubmit="return confirm('Hapus penilaian sikap ini?')">
                  <?= csrf_field() ?>
                  <input type="hidden" name="aksi" value="hapus_penilaian">
                  <input type="hidden" name="penilaian_id" value="<?= (int) $rn['id'] ?>">
                  <button type="submit" class="text-[11px] text-red-600 hover:underline">Hapus</button>
                </form>
              </div>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
      </div>
    </div>
  </div>
</div>

<script>
  const SIKAP_META = <?= json_encode([
    'sekolah' => $sekolah['nama_sekolah'],
    'alamat'  => $sekolah['alamat'],
    'kelas'   => $selectedKelasNama,
    'mapel'   => $selectedMapelNama,
    'guru'    => $user['nama_lengkap'],
    'tanggal' => tanggal_indonesia(date('Y-m-d')),
    'rows'    => $rekapSikapRows,
  ], JSON_UNESCAPED_UNICODE) ?>;

  function exportSikapExcel() {
    if (typeof XLSX === 'undefined') {
      alert('Library Excel belum termuat.');
      return;
    }
    const rows = SIKAP_META.rows.map((r, i) => ({
      'No': i + 1,
      'NIS': r.nis,
      'Nama Siswa': r.nama,
      'Kelas': SIKAP_META.kelas,
      'Mata Pelajaran': SIKAP_META.mapel,
      'Predikat Sikap': r.predikat,
      'Catatan Observasi': r.catatan,
      'Jumlah Observasi': r.total,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 5 }, { wch: 12 }, { wch: 26 }, { wch: 10 }, { wch: 22 }, { wch: 18 }, { wch: 36 }, { wch: 16 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Penilaian Sikap');
    XLSX.writeFile(wb, `rekap_sikap_${SIKAP_META.kelas}_${SIKAP_META.mapel}.xlsx`);
  }

  function cetakSikapPdf() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      alert('Library PDF belum termuat. Periksa koneksi internet.');
      return;
    }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(SIKAP_META.sekolah, 105, 16, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(SIKAP_META.alamat, 105, 21, { align: 'center' });
    doc.line(14, 24, 196, 24);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('LAPORAN REKAPITULASI PENILAIAN SIKAP SISWA', 105, 31, { align: 'center' });

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Kelas: ${SIKAP_META.kelas}   |   Mata Pelajaran: ${SIKAP_META.mapel}`, 14, 38);

    const body = SIKAP_META.rows.map((r, i) => [
      String(i + 1),
      r.nis,
      r.nama,
      r.predikat,
      r.catatan,
      String(r.total),
    ]);

    doc.autoTable({
      startY: 43,
      head: [['No', 'NIS', 'Nama Siswa', 'Predikat Sikap', 'Catatan Observasi', 'Jml']],
      body,
      styles: { fontSize: 8, cellPadding: 2.4 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        1: { cellWidth: 20 },
        5: { halign: 'center', cellWidth: 12 },
      },
    });

    const finalY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : 120) + 12;
    doc.setFontSize(9);
    doc.text(`Dicetak tanggal: ${SIKAP_META.tanggal}`, 14, finalY);
    doc.text('Guru Mata Pelajaran,', 140, finalY);
    doc.setFont('helvetica', 'bold');
    doc.text(SIKAP_META.guru, 140, finalY + 18);

    doc.save(`penilaian_sikap_${SIKAP_META.kelas}_${SIKAP_META.mapel}.pdf`);
  }
</script>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
