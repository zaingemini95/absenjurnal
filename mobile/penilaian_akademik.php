<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$pageTitle = 'Penilaian Akademik Siswa';
$activeNav = 'penilaian_akademik';
$user = current_user();
$sekolah = get_pengaturan_sekolah($pdo);
$userId = (int) $user['id'];

$allowedTabs = ['formatif', 'sumatif', 'pts', 'sas'];
$requestedTab = strtolower((string) ($_GET['tab'] ?? 'formatif'));
$activeTab = in_array($requestedTab, $allowedTabs, true) ? $requestedTab : 'formatif';

$tabToJenis = [
    'formatif' => 'Formatif',
    'sumatif'  => 'Sumatif',
    'pts'      => 'PTS',
    'sas'      => 'SAS',
];
$jenisAktif = $tabToJenis[$activeTab];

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

$katData = get_kategori_penilaian($pdo);
$weights = $katData['weights'];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    require_csrf('penilaian_akademik.php');
    $aksi = (string) ($_POST['aksi'] ?? '');

    if ($aksi === 'simpan_akademik_massal') {
        $kelasId = (int) ($_POST['kelas_id'] ?? 0);
        $mapelId = (int) ($_POST['mapel_id'] ?? 0);
        $jenis = (string) ($_POST['jenis_penilaian'] ?? 'Formatif');
        $judul = trim((string) ($_POST['judul_penilaian'] ?? ''));
        $tanggal = (string) ($_POST['tanggal'] ?? date('Y-m-d'));

        if (!in_array($jenis, ['Formatif', 'Sumatif', 'PTS', 'SAS'], true)) {
            $jenis = 'Formatif';
        }
        $redirectTab = strtolower($jenis);

        if ($kelasId <= 0 || $mapelId <= 0 || $judul === '') {
            set_flash('error', 'Kelas, Mata Pelajaran, dan Judul/Periode Penilaian wajib diisi.');
            header("Location: penilaian_akademik.php?tab={$redirectTab}&kelas_id={$kelasId}&mapel_id={$mapelId}");
            exit;
        }

        if (!$isAdmin) {
            $stmtCekJadwal = $pdo->prepare('SELECT COUNT(*) FROM jadwal_mengajar WHERE guru_id = ? AND kelas_id = ? AND mapel_id = ?');
            $stmtCekJadwal->execute([$userId, $kelasId, $mapelId]);
            if ((int) $stmtCekJadwal->fetchColumn() === 0) {
                set_flash('error', 'Akses ditolak: Guru hanya dapat memasukkan nilai sesuai kelas dan mata pelajaran pada jadwal mengajar masing-masing.');
                header("Location: penilaian_akademik.php?tab={$redirectTab}&kelas_id={$selectedKelasId}&mapel_id={$selectedMapelId}");
                exit;
            }
        }

        $nilaiInputs = $_POST['nilai_angka'] ?? [];
        $stmtSiswa = $pdo->prepare('SELECT id FROM siswa WHERE kelas_id = ? AND status_aktif = 1');
        $stmtSiswa->execute([$kelasId]);
        $siswaIds = array_map('intval', $stmtSiswa->fetchAll(PDO::FETCH_COLUMN));

        try {
            $pdo->beginTransaction();
            $stmtIns = $pdo->prepare(
                'INSERT INTO penilaian_siswa
                 (guru_id, kelas_id, mapel_id, siswa_id, kategori, jenis_penilaian, judul_penilaian, tanggal, nilai_angka, predikat_sikap, catatan)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)'
            );

            $countInserted = 0;
            foreach ($siswaIds as $sid) {
                $rawNilai = $nilaiInputs[$sid] ?? '';
                if ($rawNilai === '' || !is_numeric($rawNilai)) {
                    continue;
                }
                $nilaiAngka = max(0.0, min(100.0, (float) $rawNilai));
                // Penilaian Akademik tidak menggunakan catatan
                $stmtIns->execute([$userId, $kelasId, $mapelId, $sid, 'Akademik', $jenis, $judul, $tanggal, $nilaiAngka, '']);
                $countInserted++;
            }

            $pdo->commit();
            set_flash('success', "Berhasil menyimpan {$countInserted} nilai {$jenis} ({$judul}).");
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            set_flash('error', 'Gagal menyimpan nilai akademik: ' . $e->getMessage());
        }

        header("Location: penilaian_akademik.php?tab={$redirectTab}&kelas_id={$kelasId}&mapel_id={$mapelId}");
        exit;
    }

    if ($aksi === 'hapus_penilaian') {
        $id = (int) ($_POST['penilaian_id'] ?? 0);
        if (is_admin()) {
            $stmtDel = $pdo->prepare("DELETE FROM penilaian_siswa WHERE id = ? AND kategori = 'Akademik'");
            $stmtDel->execute([$id]);
        } else {
            $stmtDel = $pdo->prepare("DELETE FROM penilaian_siswa WHERE id = ? AND guru_id = ? AND kategori = 'Akademik'");
            $stmtDel->execute([$id, $userId]);
        }
        set_flash('success', 'Data nilai akademik berhasil dihapus.');
        header("Location: penilaian_akademik.php?tab={$activeTab}&kelas_id={$selectedKelasId}&mapel_id={$selectedMapelId}");
        exit;
    }
}

$stmtSiswaKelas = $pdo->prepare('SELECT * FROM siswa WHERE kelas_id = ? AND status_aktif = 1 ORDER BY nama_siswa ASC');
$stmtSiswaKelas->execute([$selectedKelasId]);
$siswaKelas = $stmtSiswaKelas->fetchAll();

$sqlNilai = "SELECT p.*, s.nis, s.nama_siswa, u.nama_lengkap AS nama_guru, m.nama_mapel, k.nama_kelas
             FROM penilaian_siswa p
             INNER JOIN siswa s ON s.id = p.siswa_id
             INNER JOIN users u ON u.id = p.guru_id
             INNER JOIN mapel m ON m.id = p.mapel_id
             INNER JOIN kelas k ON k.id = p.kelas_id
             WHERE p.kategori = 'Akademik' AND p.kelas_id = ? AND p.mapel_id = ?";
$paramsNilai = [$selectedKelasId, $selectedMapelId];
if (!is_admin()) {
    $sqlNilai .= ' AND p.guru_id = ?';
    $paramsNilai[] = $userId;
}
$sqlNilai .= ' ORDER BY p.tanggal DESC, p.id DESC';
$stmtNilai = $pdo->prepare($sqlNilai);
$stmtNilai->execute($paramsNilai);
$riwayatNilai = $stmtNilai->fetchAll();

$rekapSiswa = [];
foreach ($siswaKelas as $s) {
    $rekapSiswa[(int) $s['id']] = [
        'nis'      => $s['nis'],
        'nama'     => $s['nama_siswa'],
        'formatif' => [],
        'sumatif'  => [],
        'pts'      => [],
        'sas'      => [],
    ];
}
foreach ($riwayatNilai as $rn) {
    $sid = (int) $rn['siswa_id'];
    if (!isset($rekapSiswa[$sid]) || $rn['nilai_angka'] === null) {
        continue;
    }
    if ($rn['jenis_penilaian'] === 'Formatif') {
        $rekapSiswa[$sid]['formatif'][] = (float) $rn['nilai_angka'];
    } elseif ($rn['jenis_penilaian'] === 'Sumatif') {
        $rekapSiswa[$sid]['sumatif'][] = (float) $rn['nilai_angka'];
    } elseif ($rn['jenis_penilaian'] === 'PTS') {
        $rekapSiswa[$sid]['pts'][] = (float) $rn['nilai_angka'];
    } elseif ($rn['jenis_penilaian'] === 'SAS') {
        $rekapSiswa[$sid]['sas'][] = (float) $rn['nilai_angka'];
    }
}

$rekapExportRows = [];
foreach ($rekapSiswa as $rk) {
    $avgF = count($rk['formatif']) > 0 ? round(array_sum($rk['formatif']) / count($rk['formatif']), 1) : null;
    $avgS = count($rk['sumatif']) > 0 ? round(array_sum($rk['sumatif']) / count($rk['sumatif']), 1) : null;
    $avgPts = count($rk['pts']) > 0 ? round(array_sum($rk['pts']) / count($rk['pts']), 1) : null;
    $avgSas = count($rk['sas']) > 0 ? round(array_sum($rk['sas']) / count($rk['sas']), 1) : null;
    $akhir = hitung_nilai_akhir_terbobot($avgF, $avgS, $avgPts, $avgSas, $weights);

    $pred = '-';
    if ($akhir !== null) {
        $pred = $akhir >= 90 ? 'A (Sangat Baik)' : ($akhir >= 80 ? 'B (Baik)' : ($akhir >= 70 ? 'C (Cukup)' : 'D (Perlu Bimbingan)'));
    }

    $rekapExportRows[] = [
        'nis'   => (string) $rk['nis'],
        'nama'  => (string) $rk['nama'],
        'avgF'  => $avgF,
        'avgS'  => $avgS,
        'avgPts'=> $avgPts,
        'avgSas'=> $avgSas,
        'akhir' => $akhir,
        'pred'  => $pred,
    ];
}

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

$formConfigs = [
    'formatif' => [
        'title'       => 'Form Penilaian Formatif (Kuis / Tugas Harian)',
        'desc'        => 'Isian khusus nilai formatif siswa (tanpa catatan).',
        'judulLabel'  => 'Judul Penilaian Formatif',
        'judulPh'     => 'Misal: Kuis 1 Bilangan Bulat',
        'defaultJud'  => '',
        'nilaiLabel'  => 'Nilai Formatif (0-100)',
        'btnLabel'    => 'Simpan Nilai Formatif',
    ],
    'sumatif' => [
        'title'       => 'Form Penilaian Sumatif (Ulangan Harian / Lingkup Materi)',
        'desc'        => 'Isian khusus nilai sumatif siswa (tanpa catatan).',
        'judulLabel'  => 'Judul Penilaian Sumatif',
        'judulPh'     => 'Misal: UH 1 Aljabar',
        'defaultJud'  => '',
        'nilaiLabel'  => 'Nilai Sumatif (0-100)',
        'btnLabel'    => 'Simpan Nilai Sumatif',
    ],
    'pts' => [
        'title'       => 'Form Penilaian Tengah Semester (PTS)',
        'desc'        => 'Isian tersendiri khusus nilai PTS siswa (tanpa catatan).',
        'judulLabel'  => 'Keterangan / Periode PTS',
        'judulPh'     => 'Misal: PTS Semester Ganjil',
        'defaultJud'  => 'PTS Semester Ganjil',
        'nilaiLabel'  => 'Nilai PTS (0-100)',
        'btnLabel'    => 'Simpan Nilai PTS',
    ],
    'sas' => [
        'title'       => 'Form Sumatif Akhir Semester (SAS)',
        'desc'        => 'Isian tersendiri khusus nilai SAS siswa (tanpa catatan).',
        'judulLabel'  => 'Keterangan / Periode SAS',
        'judulPh'     => 'Misal: SAS Semester Ganjil',
        'defaultJud'  => 'SAS Semester Ganjil',
        'nilaiLabel'  => 'Nilai SAS (0-100)',
        'btnLabel'    => 'Simpan Nilai SAS',
    ],
];
$cfg = $formConfigs[$activeTab];

require_once __DIR__ . '/includes/header.php';
?>

<div class="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 class="text-xl md:text-2xl font-bold">Penilaian Akademik Siswa</h1>
      <p class="text-xs md:text-sm text-slate-300 mt-1">Menu khusus Penilaian Akademik (Formatif, Sumatif, PTS, dan SAS) dengan bobot persentase otomatis</p>
    </div>
    <div class="flex flex-wrap gap-2">
      <a href="kategori_penilaian.php" class="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold transition-colors">
        Atur Bobot (%)
      </a>
      <button type="button" onclick="cetakPenilaianAkademikPdf()" class="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors">
        Cetak PDF (.pdf)
      </button>
      <button type="button" onclick="exportAkademikExcel()" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors">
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
          Anda dapat menilai seluruh kelas dan mata pelajaran.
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
        Anda belum memiliki jadwal mengajar terdaftar. Silakan tambahkan kelas &amp; mata pelajaran pada menu <a href="jadwal_guru.php" class="font-bold underline">Jadwal Mengajar Saya</a> terlebih dahulu sebelum mengisi nilai siswa.
      </div>
    <?php endif; ?>

    <form method="GET" action="penilaian_akademik.php" class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
      <input type="hidden" name="tab" value="<?= e($activeTab) ?>">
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

    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex overflow-x-auto gap-1.5 bg-slate-100 dark:bg-slate-700 p-1.5 rounded-xl">
        <?php
          $tabsUi = [
            'formatif' => 'Formatif (' . (float) $weights['Formatif'] . '%)',
            'sumatif'  => 'Sumatif (' . (float) $weights['Sumatif'] . '%)',
            'pts'      => 'PTS (' . (float) $weights['PTS'] . '%)',
            'sas'      => 'SAS (' . (float) $weights['SAS'] . '%)',
          ];
        ?>
        <?php foreach ($tabsUi as $tKey => $tLabel): ?>
          <a href="?tab=<?= $tKey ?>&kelas_id=<?= $selectedKelasId ?>&mapel_id=<?= $selectedMapelId ?>" class="px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors <?= $activeTab === $tKey ? 'bg-[#1E293B] dark:bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-600/50' ?>">
            <?= e($tLabel) ?>
          </a>
        <?php endforeach; ?>
      </div>
      <a href="penilaian_sikap.php?kelas_id=<?= $selectedKelasId ?>&mapel_id=<?= $selectedMapelId ?>" class="text-xs font-semibold text-fuchsia-600 dark:text-fuchsia-400 hover:underline">
        Buka Penilaian Sikap &rarr;
      </a>
    </div>
  </div>

  <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
    <div class="lg:col-span-6 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6">
      <div class="mb-4">
        <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold <?= $activeTab === 'pts' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' : ($activeTab === 'sas' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300') ?>">
          <?= e($jenisAktif) ?> &bull; Bobot <?= (float) $weights[$jenisAktif] ?>%
        </span>
        <h2 class="text-base font-bold text-slate-900 dark:text-white mt-1.5"><?= e($cfg['title']) ?></h2>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5"><?= e($cfg['desc']) ?></p>
      </div>

      <form method="POST" action="penilaian_akademik.php?tab=<?= e($activeTab) ?>&kelas_id=<?= $selectedKelasId ?>&mapel_id=<?= $selectedMapelId ?>" class="space-y-4">
        <?= csrf_field() ?>
        <input type="hidden" name="aksi" value="simpan_akademik_massal">
        <input type="hidden" name="kelas_id" value="<?= $selectedKelasId ?>">
        <input type="hidden" name="mapel_id" value="<?= $selectedMapelId ?>">
        <input type="hidden" name="jenis_penilaian" value="<?= e($jenisAktif) ?>">

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1"><?= e($cfg['judulLabel']) ?></label>
            <input type="text" name="judul_penilaian" required value="<?= e($cfg['defaultJud']) ?>" placeholder="<?= e($cfg['judulPh']) ?>" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm">
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Tanggal</label>
            <input type="date" name="tanggal" value="<?= date('Y-m-d') ?>" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm">
          </div>
        </div>

        <div class="divide-y divide-slate-100 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
          <?php foreach ($siswaKelas as $idx => $s): ?>
            <?php $sid = (int) $s['id']; ?>
            <div class="p-3.5 bg-white dark:bg-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="text-sm font-semibold text-slate-900 dark:text-white"><?= ($idx + 1) ?>. <?= e($s['nama_siswa']) ?></div>
                <div class="text-[11px] font-mono text-slate-400">NIS <?= e($s['nis']) ?></div>
              </div>
              <div class="flex items-center gap-2">
                <label class="text-xs text-slate-500"><?= e($cfg['nilaiLabel']) ?>:</label>
                <input type="number" name="nilai_angka[<?= $sid ?>]" min="0" max="100" step="0.5" placeholder="0-100" class="w-24 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono text-center">
              </div>
            </div>
          <?php endforeach; ?>
        </div>

        <button type="submit" <?= (!$hasMatchingSchedule || empty($siswaKelas)) ? 'disabled' : '' ?> class="w-full py-3.5 px-5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
          <?= e($cfg['btnLabel']) ?>
        </button>
      </form>
    </div>

    <div class="lg:col-span-6 space-y-5">
      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Rekap Nilai Akademik Terbobot</h2>
          <span class="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            F <?= (float) $weights['Formatif'] ?>% &bull; S <?= (float) $weights['Sumatif'] ?>% &bull; PTS <?= (float) $weights['PTS'] ?>% &bull; SAS <?= (float) $weights['SAS'] ?>%
          </span>
        </div>
        <div class="overflow-x-auto">
          <table id="tabel-rekap-akademik" class="w-full text-xs text-left">
            <thead class="border-b border-slate-200 dark:border-slate-700 text-slate-500">
              <tr>
                <th class="py-2 pr-2">NIS</th>
                <th class="py-2 pr-2">Nama Siswa</th>
                <th class="py-2 px-1.5 text-right">Fmt</th>
                <th class="py-2 px-1.5 text-right">Smt</th>
                <th class="py-2 px-1.5 text-right">PTS</th>
                <th class="py-2 px-1.5 text-right">SAS</th>
                <th class="py-2 pl-1.5 text-right">Akhir</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-700 tabular-nums">
              <?php foreach ($rekapExportRows as $rk): ?>
                <tr>
                  <td class="py-2.5 pr-2 font-mono text-slate-500"><?= e($rk['nis']) ?></td>
                  <td class="py-2.5 pr-2 font-semibold text-slate-800 dark:text-slate-100"><?= e($rk['nama']) ?></td>
                  <td class="py-2.5 px-1.5 text-right font-mono"><?= $rk['avgF'] !== null ? $rk['avgF'] : '-' ?></td>
                  <td class="py-2.5 px-1.5 text-right font-mono"><?= $rk['avgS'] !== null ? $rk['avgS'] : '-' ?></td>
                  <td class="py-2.5 px-1.5 text-right font-mono"><?= $rk['avgPts'] !== null ? $rk['avgPts'] : '-' ?></td>
                  <td class="py-2.5 px-1.5 text-right font-mono"><?= $rk['avgSas'] !== null ? $rk['avgSas'] : '-' ?></td>
                  <td class="py-2.5 pl-1.5 text-right font-mono font-bold text-blue-600 dark:text-blue-400"><?= $rk['akhir'] !== null ? $rk['akhir'] : '-' ?></td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      </div>

      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
        <h2 class="text-sm font-bold text-slate-900 dark:text-white mb-3">Riwayat Nilai Akademik (<?= count($riwayatNilai) ?>)</h2>
        <?php if (empty($riwayatNilai)): ?>
          <p class="text-xs text-slate-500 text-center py-4">Belum ada data nilai akademik pada kelas dan mata pelajaran ini.</p>
        <?php else: ?>
          <div class="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            <?php foreach (array_slice($riwayatNilai, 0, 25) as $rn): ?>
              <?php
                $badgeCls = match ($rn['jenis_penilaian']) {
                    'Formatif' => 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
                    'Sumatif'  => 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
                    'PTS'      => 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
                    default    => 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
                };
              ?>
              <div class="p-3 rounded-xl border border-slate-100 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-700/30 flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold <?= $badgeCls ?>"><?= e($rn['jenis_penilaian']) ?></span>
                    <span class="text-[11px] text-slate-400 font-mono"><?= tanggal_indonesia($rn['tanggal']) ?></span>
                  </div>
                  <div class="text-xs font-bold text-slate-900 dark:text-white mt-1"><?= e($rn['nama_siswa']) ?> &mdash; <?= e($rn['judul_penilaian']) ?></div>
                </div>
                <div class="text-right shrink-0 flex items-center gap-2">
                  <span class="text-sm font-bold font-mono text-slate-900 dark:text-white"><?= e((string) $rn['nilai_angka']) ?></span>
                  <form method="POST" action="penilaian_akademik.php?tab=<?= e($activeTab) ?>&kelas_id=<?= $selectedKelasId ?>&mapel_id=<?= $selectedMapelId ?>" onsubmit="return confirm('Hapus nilai ini?')">
                    <?= csrf_field() ?>
                    <input type="hidden" name="aksi" value="hapus_penilaian">
                    <input type="hidden" name="penilaian_id" value="<?= (int) $rn['id'] ?>">
                    <button type="submit" class="text-[11px] text-red-600 hover:underline">Hapus</button>
                  </form>
                </div>
              </div>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
      </div>
    </div>
  </div>
</div>

<script>
  const AKADEMIK_META = <?= json_encode([
    'sekolah' => $sekolah['nama_sekolah'],
    'alamat'  => $sekolah['alamat'],
    'kelas'   => $selectedKelasNama,
    'mapel'   => $selectedMapelNama,
    'guru'    => $user['nama_lengkap'],
    'tanggal' => tanggal_indonesia(date('Y-m-d')),
    'weights' => $weights,
    'rows'    => $rekapExportRows,
  ], JSON_UNESCAPED_UNICODE) ?>;

  function exportAkademikExcel() {
    if (typeof XLSX === 'undefined') {
      alert('Library Excel belum termuat.');
      return;
    }
    const w = AKADEMIK_META.weights;
    const rows = AKADEMIK_META.rows.map((r, i) => ({
      'No': i + 1,
      'NIS': r.nis,
      'Nama Siswa': r.nama,
      'Kelas': AKADEMIK_META.kelas,
      'Mata Pelajaran': AKADEMIK_META.mapel,
      [`Formatif (${w.Formatif}%)`]: r.avgF ?? '-',
      [`Sumatif (${w.Sumatif}%)`]: r.avgS ?? '-',
      [`PTS (${w.PTS}%)`]: r.avgPts ?? '-',
      [`SAS (${w.SAS}%)`]: r.avgSas ?? '-',
      'Nilai Akhir': r.akhir ?? '-',
      'Predikat': r.pred,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 5 }, { wch: 12 }, { wch: 26 }, { wch: 10 }, { wch: 22 }, { wch: 15 }, { wch: 15 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 20 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Nilai Akademik');
    XLSX.writeFile(wb, `rekap_akademik_${AKADEMIK_META.kelas}_${AKADEMIK_META.mapel}.xlsx`);
  }

  function cetakPenilaianAkademikPdf() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      alert('Library PDF belum termuat. Periksa koneksi internet.');
      return;
    }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const w = AKADEMIK_META.weights;

    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(AKADEMIK_META.sekolah, 105, 16, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(AKADEMIK_META.alamat, 105, 21, { align: 'center' });
    doc.line(14, 24, 196, 24);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('LAPORAN REKAPITULASI PENILAIAN AKADEMIK SISWA', 105, 31, { align: 'center' });

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Kelas: ${AKADEMIK_META.kelas}   |   Mata Pelajaran: ${AKADEMIK_META.mapel}`, 14, 38);
    doc.text(`Bobot: Formatif ${w.Formatif}% | Sumatif ${w.Sumatif}% | PTS ${w.PTS}% | SAS ${w.SAS}%`, 14, 43);

    const body = AKADEMIK_META.rows.map((r, i) => [
      String(i + 1),
      r.nis,
      r.nama,
      r.avgF !== null ? String(r.avgF) : '-',
      r.avgS !== null ? String(r.avgS) : '-',
      r.avgPts !== null ? String(r.avgPts) : '-',
      r.avgSas !== null ? String(r.avgSas) : '-',
      r.akhir !== null ? String(r.akhir) : '-',
      r.pred,
    ]);

    doc.autoTable({
      startY: 47,
      head: [['No', 'NIS', 'Nama Siswa', `Fmt (${w.Formatif}%)`, `Smt (${w.Sumatif}%)`, `PTS (${w.PTS}%)`, `SAS (${w.SAS}%)`, 'Akhir', 'Predikat']],
      body,
      styles: { fontSize: 8, cellPadding: 2.2 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        1: { cellWidth: 20 },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right', fontStyle: 'bold' },
      },
    });

    const finalY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : 120) + 12;
    doc.setFontSize(9);
    doc.text(`Dicetak tanggal: ${AKADEMIK_META.tanggal}`, 14, finalY);
    doc.text('Guru Mata Pelajaran,', 140, finalY);
    doc.setFont('helvetica', 'bold');
    doc.text(AKADEMIK_META.guru, 140, finalY + 18);

    doc.save(`nilai_akademik_${AKADEMIK_META.kelas}_${AKADEMIK_META.mapel}.pdf`);
  }
</script>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
