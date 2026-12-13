<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$pageTitle = 'Leger Penilaian';
$activeNav = 'leger_penilaian';
$user = current_user();
$sekolah = get_pengaturan_sekolah($pdo);
$userId = (int) $user['id'];
$isAdmin = is_admin();

$tab = strtolower((string) ($_GET['tab'] ?? 'akademik'));
if (!in_array($tab, ['akademik', 'sikap'], true)) {
    $tab = 'akademik';
}
$searchQuery = trim((string) ($_GET['q'] ?? ''));

$stmtWali = $pdo->prepare('SELECT id FROM kelas WHERE wali_kelas_id = ?');
$stmtWali->execute([$userId]);
$waliKelasIds = array_map('intval', $stmtWali->fetchAll(PDO::FETCH_COLUMN));

if ($isAdmin) {
    $allowedKelas = $pdo->query(
        'SELECT k.*, u.nama_lengkap AS nama_wali
         FROM kelas k
         LEFT JOIN users u ON u.id = k.wali_kelas_id
         ORDER BY k.nama_kelas ASC'
    )->fetchAll();
} else {
    $stmtAllowedKelas = $pdo->prepare(
        'SELECT k.*, u.nama_lengkap AS nama_wali
         FROM kelas k
         LEFT JOIN users u ON u.id = k.wali_kelas_id
         WHERE k.wali_kelas_id = ?
            OR k.id IN (SELECT DISTINCT jm.kelas_id FROM jadwal_mengajar jm WHERE jm.guru_id = ?)
         ORDER BY k.nama_kelas ASC'
    );
    $stmtAllowedKelas->execute([$userId, $userId]);
    $allowedKelas = $stmtAllowedKelas->fetchAll();
}

$allowedKelasIds = array_map(static fn(array $k): int => (int) $k['id'], $allowedKelas);
$defaultKelasId = count($waliKelasIds) > 0 && in_array($waliKelasIds[0], $allowedKelasIds, true)
    ? $waliKelasIds[0]
    : (int) ($allowedKelasIds[0] ?? 0);
$reqKelasId = isset($_GET['kelas_id']) ? (int) $_GET['kelas_id'] : 0;
$selectedKelasId = in_array($reqKelasId, $allowedKelasIds, true) ? $reqKelasId : $defaultKelasId;

$selectedKelas = null;
foreach ($allowedKelas as $k) {
    if ((int) $k['id'] === $selectedKelasId) {
        $selectedKelas = $k;
        break;
    }
}

$isWaliKelasOfSelected = $selectedKelas !== null && (int) ($selectedKelas['wali_kelas_id'] ?? 0) === $userId;
$isFullClassAccess = $isAdmin || $isWaliKelasOfSelected;

$teacherMapels = [];
$selectedMapelId = 0;
$activeTeacherMapel = null;
$mapelsInLeger = [];

if ($selectedKelas !== null) {
    if ($isFullClassAccess) {
        $mapelsInLeger = $pdo->query('SELECT * FROM mapel ORDER BY nama_mapel ASC')->fetchAll();
    } else {
        $stmtTeacherMapel = $pdo->prepare(
            'SELECT DISTINCT m.*
             FROM mapel m
             INNER JOIN jadwal_mengajar jm ON jm.mapel_id = m.id
             WHERE jm.guru_id = ? AND jm.kelas_id = ?
             ORDER BY m.nama_mapel ASC'
        );
        $stmtTeacherMapel->execute([$userId, $selectedKelasId]);
        $teacherMapels = $stmtTeacherMapel->fetchAll();
        $allowedTeacherMapelIds = array_map(static fn(array $m): int => (int) $m['id'], $teacherMapels);
        $reqMapelId = isset($_GET['mapel_id']) ? (int) $_GET['mapel_id'] : 0;
        $selectedMapelId = in_array($reqMapelId, $allowedTeacherMapelIds, true)
            ? $reqMapelId
            : (int) ($allowedTeacherMapelIds[0] ?? 0);
        foreach ($teacherMapels as $tm) {
            if ((int) $tm['id'] === $selectedMapelId) {
                $activeTeacherMapel = $tm;
                $mapelsInLeger = [$tm];
                break;
            }
        }
    }
}

$katData = get_kategori_penilaian($pdo);
$weights = $katData['weights'];

$siswaKelas = [];
if ($selectedKelas !== null) {
    $sqlSiswa = 'SELECT * FROM siswa WHERE kelas_id = ? AND status_aktif = 1';
    $paramsSiswa = [$selectedKelasId];
    if ($searchQuery !== '') {
        $sqlSiswa .= ' AND (nama_siswa LIKE ? OR nis LIKE ?)';
        $like = '%' . $searchQuery . '%';
        $paramsSiswa[] = $like;
        $paramsSiswa[] = $like;
    }
    $sqlSiswa .= ' ORDER BY nama_siswa ASC';
    $stmtSiswa = $pdo->prepare($sqlSiswa);
    $stmtSiswa->execute($paramsSiswa);
    $siswaKelas = $stmtSiswa->fetchAll();
}

$penilaianRows = [];
if ($selectedKelas !== null) {
    if ($isFullClassAccess) {
        $stmtNil = $pdo->prepare('SELECT * FROM penilaian_siswa WHERE kelas_id = ? ORDER BY tanggal DESC, id DESC');
        $stmtNil->execute([$selectedKelasId]);
        $penilaianRows = $stmtNil->fetchAll();
    } elseif ($selectedMapelId > 0) {
        $stmtNil = $pdo->prepare(
            'SELECT * FROM penilaian_siswa WHERE kelas_id = ? AND mapel_id = ? AND guru_id = ? ORDER BY tanggal DESC, id DESC'
        );
        $stmtNil->execute([$selectedKelasId, $selectedMapelId, $userId]);
        $penilaianRows = $stmtNil->fetchAll();
    }
}

function leger_predikat_akademik(?float $akhir): string
{
    if ($akhir === null) {
        return '-';
    }
    if ($akhir >= 90) {
        return 'A (Sangat Baik)';
    }
    if ($akhir >= 80) {
        return 'B (Baik)';
    }
    if ($akhir >= 70) {
        return 'C (Cukup)';
    }
    return 'D (Perlu Bimbingan)';
}

function leger_sikap_short(string $pred): string
{
    return match ($pred) {
        'Sangat Baik'     => 'SB',
        'Baik'            => 'B',
        'Cukup'           => 'C',
        'Perlu Bimbingan' => 'PB',
        default           => '-',
    };
}

function leger_sikap_badge_cls(string $pred): string
{
    return match ($pred) {
        'Sangat Baik'     => 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
        'Baik'            => 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
        'Cukup'           => 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
        'Perlu Bimbingan' => 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
        default           => 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400',
    };
}

$sikapScoreMap = [
    'Sangat Baik'     => 4,
    'Baik'            => 3,
    'Cukup'           => 2,
    'Perlu Bimbingan' => 1,
];

$fullAcademicRows = [];
$fullClassMapelAvg = [];
$overallClassAvg = null;

$teacherAcademicRows = [];
$teacherAvg = ['F' => null, 'S' => null, 'PTS' => null, 'SAS' => null, 'akhir' => null];

$fullSikapRows = [];
$teacherSikapRows = [];

if ($selectedKelas !== null && ($isFullClassAccess || $activeTeacherMapel !== null)) {
    if ($isFullClassAccess) {
        $rawAcademic = [];
        $allValidAverages = [];
        foreach ($siswaKelas as $s) {
            $sid = (int) $s['id'];
            $perMapel = [];
            $validScores = [];
            foreach ($mapelsInLeger as $m) {
                $mid = (int) $m['id'];
                $fVals = [];
                $sVals = [];
                $pVals = [];
                $aVals = [];
                foreach ($penilaianRows as $pr) {
                    if ($pr['kategori'] !== 'Akademik' || (int) $pr['siswa_id'] !== $sid || (int) $pr['mapel_id'] !== $mid || $pr['nilai_angka'] === null) {
                        continue;
                    }
                    $val = (float) $pr['nilai_angka'];
                    if ($pr['jenis_penilaian'] === 'Formatif') $fVals[] = $val;
                    elseif ($pr['jenis_penilaian'] === 'Sumatif') $sVals[] = $val;
                    elseif ($pr['jenis_penilaian'] === 'PTS') $pVals[] = $val;
                    elseif ($pr['jenis_penilaian'] === 'SAS') $aVals[] = $val;
                }
                $avgF = count($fVals) > 0 ? round(array_sum($fVals) / count($fVals), 1) : null;
                $avgS = count($sVals) > 0 ? round(array_sum($sVals) / count($sVals), 1) : null;
                $avgP = count($pVals) > 0 ? round(array_sum($pVals) / count($pVals), 1) : null;
                $avgA = count($aVals) > 0 ? round(array_sum($aVals) / count($aVals), 1) : null;
                $akhir = hitung_nilai_akhir_terbobot($avgF, $avgS, $avgP, $avgA, $weights);
                $perMapel[$mid] = $akhir;
                if ($akhir !== null) {
                    $validScores[] = $akhir;
                }
            }
            $totalNilai = count($validScores) > 0 ? round(array_sum($validScores), 1) : null;
            $rataRata = count($validScores) > 0 ? round(array_sum($validScores) / count($validScores), 1) : null;
            if ($rataRata !== null) {
                $allValidAverages[] = $rataRata;
            }
            $rawAcademic[] = [
                'nis'        => (string) $s['nis'],
                'nama'       => (string) $s['nama_siswa'],
                'perMapel'   => $perMapel,
                'totalNilai' => $totalNilai,
                'rataRata'   => $rataRata,
            ];
        }

        $uniqueSortedAvg = array_values(array_unique($allValidAverages, SORT_REGULAR));
        rsort($uniqueSortedAvg);
        foreach ($rawAcademic as $r) {
            $rank = null;
            if ($r['rataRata'] !== null) {
                $idx = array_search($r['rataRata'], $uniqueSortedAvg, true);
                if ($idx !== false) {
                    $rank = (int) $idx + 1;
                }
            }
            $r['peringkat'] = $rank;
            $fullAcademicRows[] = $r;
        }

        foreach ($mapelsInLeger as $m) {
            $mid = (int) $m['id'];
            $vals = [];
            foreach ($fullAcademicRows as $r) {
                if ($r['perMapel'][$mid] !== null) {
                    $vals[] = $r['perMapel'][$mid];
                }
            }
            $fullClassMapelAvg[$mid] = count($vals) > 0 ? round(array_sum($vals) / count($vals), 1) : null;
        }
        $overallClassAvg = count($allValidAverages) > 0 ? round(array_sum($allValidAverages) / count($allValidAverages), 1) : null;

        // Leger Sikap Full Class
        foreach ($siswaKelas as $s) {
            $sid = (int) $s['id'];
            $perMapel = [];
            $scores = [];
            $allObs = [];
            foreach ($mapelsInLeger as $m) {
                $mid = (int) $m['id'];
                $latestPred = '-';
                foreach ($penilaianRows as $pr) {
                    if ($pr['kategori'] === 'Sikap' && (int) $pr['siswa_id'] === $sid && (int) $pr['mapel_id'] === $mid && !empty($pr['predikat_sikap'])) {
                        $latestPred = (string) $pr['predikat_sikap'];
                        break;
                    }
                }
                $perMapel[$mid] = $latestPred;
                if ($latestPred !== '-' && isset($sikapScoreMap[$latestPred])) {
                    $scores[] = $sikapScoreMap[$latestPred];
                }
            }
            foreach ($penilaianRows as $pr) {
                if ($pr['kategori'] === 'Sikap' && (int) $pr['siswa_id'] === $sid && !empty($pr['predikat_sikap'])) {
                    $allObs[] = $pr;
                }
            }
            $predAkhir = '-';
            if (count($scores) > 0) {
                $avgS = array_sum($scores) / count($scores);
                $predAkhir = $avgS >= 3.5 ? 'Sangat Baik' : ($avgS >= 2.5 ? 'Baik' : ($avgS >= 1.5 ? 'Cukup' : 'Perlu Bimbingan'));
            }
            $latestNote = '-';
            foreach ($allObs as $obs) {
                if (trim((string) ($obs['catatan'] ?? '')) !== '') {
                    $latestNote = trim((string) $obs['catatan']);
                    break;
                }
            }
            $fullSikapRows[] = [
                'nis'           => (string) $s['nis'],
                'nama'          => (string) $s['nama_siswa'],
                'perMapel'      => $perMapel,
                'predikatAkhir' => $predAkhir,
                'totalObs'      => count($allObs),
                'catatan'       => $latestNote,
            ];
        }
    } else {
        $fAll = [];
        $sAll = [];
        $pAll = [];
        $aAll = [];
        $akAll = [];

        foreach ($siswaKelas as $s) {
            $sid = (int) $s['id'];
            $fVals = [];
            $sVals = [];
            $pVals = [];
            $aVals = [];
            $sikapObs = [];
            foreach ($penilaianRows as $pr) {
                if ((int) $pr['siswa_id'] !== $sid) {
                    continue;
                }
                if ($pr['kategori'] === 'Akademik' && $pr['nilai_angka'] !== null) {
                    $val = (float) $pr['nilai_angka'];
                    if ($pr['jenis_penilaian'] === 'Formatif') $fVals[] = $val;
                    elseif ($pr['jenis_penilaian'] === 'Sumatif') $sVals[] = $val;
                    elseif ($pr['jenis_penilaian'] === 'PTS') $pVals[] = $val;
                    elseif ($pr['jenis_penilaian'] === 'SAS') $aVals[] = $val;
                } elseif ($pr['kategori'] === 'Sikap') {
                    $sikapObs[] = $pr;
                }
            }
            $avgF = count($fVals) > 0 ? round(array_sum($fVals) / count($fVals), 1) : null;
            $avgS = count($sVals) > 0 ? round(array_sum($sVals) / count($sVals), 1) : null;
            $avgP = count($pVals) > 0 ? round(array_sum($pVals) / count($pVals), 1) : null;
            $avgA = count($aVals) > 0 ? round(array_sum($aVals) / count($aVals), 1) : null;
            $akhir = hitung_nilai_akhir_terbobot($avgF, $avgS, $avgP, $avgA, $weights);

            if ($avgF !== null) $fAll[] = $avgF;
            if ($avgS !== null) $sAll[] = $avgS;
            if ($avgP !== null) $pAll[] = $avgP;
            if ($avgA !== null) $aAll[] = $avgA;
            if ($akhir !== null) $akAll[] = $akhir;

            $teacherAcademicRows[] = [
                'nis'      => (string) $s['nis'],
                'nama'     => (string) $s['nama_siswa'],
                'avgF'     => $avgF,
                'avgS'     => $avgS,
                'avgPts'   => $avgP,
                'avgSas'   => $avgA,
                'akhir'    => $akhir,
                'predikat' => leger_predikat_akademik($akhir),
            ];

            $latestSikap = $sikapObs[0] ?? null;
            $teacherSikapRows[] = [
                'nis'      => (string) $s['nis'],
                'nama'     => (string) $s['nama_siswa'],
                'predikat' => (string) ($latestSikap['predikat_sikap'] ?? '-'),
                'aspek'    => (string) ($latestSikap['judul_penilaian'] ?? '-'),
                'tanggal'  => (string) ($latestSikap['tanggal'] ?? '-'),
                'totalObs' => count($sikapObs),
                'catatan'  => trim((string) ($latestSikap['catatan'] ?? '')) !== '' ? (string) $latestSikap['catatan'] : '-',
            ];
        }

        $teacherAvg = [
            'F'     => count($fAll) > 0 ? round(array_sum($fAll) / count($fAll), 1) : null,
            'S'     => count($sAll) > 0 ? round(array_sum($sAll) / count($sAll), 1) : null,
            'PTS'   => count($pAll) > 0 ? round(array_sum($pAll) / count($pAll), 1) : null,
            'SAS'   => count($aAll) > 0 ? round(array_sum($aAll) / count($aAll), 1) : null,
            'akhir' => count($akAll) > 0 ? round(array_sum($akAll) / count($akAll), 1) : null,
        ];
    }
}

$kelasNama = $selectedKelas ? (string) $selectedKelas['nama_kelas'] : 'Kelas';
$waliNama = $selectedKelas && !empty($selectedKelas['nama_wali']) ? (string) $selectedKelas['nama_wali'] : 'Belum ditentukan';
$scopeTitle = $isAdmin
    ? 'Administrator (Akses Leger Penuh)'
    : ($isWaliKelasOfSelected
        ? "Wali Kelas {$kelasNama} (Akses Leger Penuh)"
        : 'Guru Mapel: ' . ($activeTeacherMapel ? (string) $activeTeacherMapel['nama_mapel'] : '-'));

$exportPayload = [
    'tab'               => $tab,
    'isFullClassAccess' => $isFullClassAccess,
    'isAdmin'           => $isAdmin,
    'sekolahNama'       => (string) $sekolah['nama_sekolah'],
    'sekolahAlamat'     => (string) $sekolah['alamat'],
    'kelasNama'         => $kelasNama,
    'waliNama'          => $waliNama,
    'userNama'          => (string) $user['nama_lengkap'],
    'scopeTitle'        => $scopeTitle,
    'mapelNama'         => $activeTeacherMapel ? (string) $activeTeacherMapel['nama_mapel'] : '-',
    'tanggalCetak'      => tanggal_indonesia(),
    'weights'           => $weights,
    'mapels'            => array_map(static fn(array $m): array => [
        'id'   => (int) $m['id'],
        'kode' => (string) $m['kode_mapel'],
        'nama' => (string) $m['nama_mapel'],
    ], $mapelsInLeger),
    'fullAcademicRows'  => $fullAcademicRows,
    'fullClassMapelAvg' => $fullClassMapelAvg,
    'overallClassAvg'   => $overallClassAvg,
    'teacherAcademicRows' => $teacherAcademicRows,
    'teacherAvg'        => $teacherAvg,
    'fullSikapRows'     => $fullSikapRows,
    'teacherSikapRows'  => $teacherSikapRows,
];

require_once __DIR__ . '/includes/header.php';
?>

<div class="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
  <a href="laporan.php" class="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white mb-3">
    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
      <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
    </svg>
    <span>Kembali ke Pusat Laporan</span>
  </a>

  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 class="text-xl md:text-2xl font-bold">Leger Penilaian Akademik &amp; Sikap</h1>
      <p class="text-xs md:text-sm text-slate-300 mt-1">
        Rekap leger nilai kelas untuk Administrator &amp; Wali Kelas, serta leger mapel pribadi untuk Guru
      </p>
    </div>
    <?php if ($selectedKelas !== null && ($isFullClassAccess || $activeTeacherMapel !== null)): ?>
      <div class="flex flex-wrap gap-2">
        <button type="button" onclick="exportLegerPdf()" class="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors">
          <span>Cetak PDF (.pdf)</span>
        </button>
        <button type="button" onclick="exportLegerExcel()" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors">
          <span>Export Excel (.xlsx)</span>
        </button>
      </div>
    <?php endif; ?>
  </div>
</div>

<div class="px-4 md:px-8 -mt-4 space-y-5">
  <!-- Banner Hak Akses -->
  <div class="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 <?= $isFullClassAccess ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800/50 text-emerald-900 dark:text-emerald-100' : 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800/50 text-blue-900 dark:text-blue-100' ?>">
    <div>
      <p class="text-xs font-bold">
        <?php if ($isAdmin): ?>
          Hak Akses Administrator: Leger Penuh Semua Kelas &amp; Semua Mapel
        <?php elseif ($isWaliKelasOfSelected): ?>
          Hak Akses Wali Kelas <?= e($kelasNama) ?>: Leger Penuh Semua Mapel Kelas Ini
        <?php else: ?>
          Hak Akses Guru Mata Pelajaran: Hanya Leger Mapel Sendiri
        <?php endif; ?>
      </p>
      <p class="text-[11px] opacity-85 mt-0.5">
        <?php if ($isFullClassAccess): ?>
          Anda dapat melihat seluruh mata pelajaran pada kelas terpilih, peringkat kelas, dan mencetak leger PDF/Excel lengkap.
        <?php else: ?>
          Leger penuh semua mata pelajaran hanya dapat diakses oleh Administrator dan Wali Kelas. Pada kelas ini Anda hanya dapat melihat dan mencetak leger mata pelajaran yang Anda ampu.
        <?php endif; ?>
      </p>
    </div>
    <div class="flex flex-wrap gap-2 shrink-0">
      <a href="penilaian_akademik.php" class="px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200">Input Nilai Akademik</a>
      <a href="penilaian_sikap.php" class="px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200">Input Nilai Sikap</a>
    </div>
  </div>

  <!-- Tabs & Filter -->
  <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5 space-y-4">
    <div class="flex flex-wrap gap-2 border-b border-slate-100 dark:border-slate-700 pb-3">
      <a href="leger_penilaian.php?tab=akademik&kelas_id=<?= $selectedKelasId ?>&mapel_id=<?= $selectedMapelId ?>&q=<?= urlencode($searchQuery) ?>"
         class="px-4 py-2 rounded-xl text-xs font-semibold transition-colors <?= $tab === 'akademik' ? 'bg-[#1E293B] dark:bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200' ?>">
        Leger Akademik
      </a>
      <a href="leger_penilaian.php?tab=sikap&kelas_id=<?= $selectedKelasId ?>&mapel_id=<?= $selectedMapelId ?>&q=<?= urlencode($searchQuery) ?>"
         class="px-4 py-2 rounded-xl text-xs font-semibold transition-colors <?= $tab === 'sikap' ? 'bg-[#1E293B] dark:bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200' ?>">
        Leger Sikap
      </a>
    </div>

    <?php if (count($allowedKelas) === 0): ?>
      <div class="p-6 text-center rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700">
        <p class="text-sm font-semibold text-slate-700 dark:text-slate-200">Belum Ada Kelas yang Dapat Diakses</p>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Anda belum ditetapkan sebagai Wali Kelas maupun memiliki jadwal mengajar. Silakan lengkapi jadwal mengajar Anda terlebih dahulu.
        </p>
      </div>
    <?php else: ?>
      <form method="get" action="leger_penilaian.php" class="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <input type="hidden" name="tab" value="<?= e($tab) ?>">
        <div>
          <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Pilih Kelas</label>
          <select name="kelas_id" onchange="this.form.submit()" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
            <?php foreach ($allowedKelas as $k): ?>
              <?php $isWali = (int) ($k['wali_kelas_id'] ?? 0) === $userId; ?>
              <option value="<?= (int) $k['id'] ?>" <?= (int) $k['id'] === $selectedKelasId ? 'selected' : '' ?>>
                <?= e($k['nama_kelas']) ?><?= $isWali ? ' (Wali Kelas — Leger Penuh)' : '' ?>
              </option>
            <?php endforeach; ?>
          </select>
        </div>

        <?php if (!$isFullClassAccess): ?>
          <div>
            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Mata Pelajaran Saya</label>
            <select name="mapel_id" onchange="this.form.submit()" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
              <?php foreach ($teacherMapels as $m): ?>
                <option value="<?= (int) $m['id'] ?>" <?= (int) $m['id'] === $selectedMapelId ? 'selected' : '' ?>>
                  <?= e($m['nama_mapel']) ?> (<?= e($m['kode_mapel']) ?>)
                </option>
              <?php endforeach; ?>
            </select>
          </div>
        <?php else: ?>
          <div class="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600 text-xs text-slate-600 dark:text-slate-300">
            Wali Kelas: <strong class="text-slate-900 dark:text-white"><?= e($waliNama) ?></strong>
          </div>
        <?php endif; ?>

        <div>
          <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Cari Siswa (Nama / NIS)</label>
          <input type="text" name="q" value="<?= e($searchQuery) ?>" placeholder="Ketik nama atau NIS..." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
        </div>

        <button type="submit" class="px-4 py-2.5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 text-white text-xs font-semibold">
          Tampilkan Leger
        </button>
      </form>
    <?php endif; ?>
  </div>

  <!-- Tabel Leger -->
  <?php if ($selectedKelas !== null && ($isFullClassAccess || $activeTeacherMapel !== null)): ?>
    <section class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 class="text-sm md:text-base font-bold text-slate-900 dark:text-white">
            <?= $tab === 'akademik' ? 'Leger Penilaian Akademik — ' . e($kelasNama) : 'Leger Penilaian Sikap — ' . e($kelasNama) ?>
          </h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            <?php if ($tab === 'akademik'): ?>
              Bobot Aktif: Formatif <?= $weights['Formatif'] ?>% + Sumatif <?= $weights['Sumatif'] ?>% + PTS <?= $weights['PTS'] ?>% + SAS <?= $weights['SAS'] ?>%
            <?php else: ?>
              SB = Sangat Baik, B = Baik, C = Cukup, PB = Perlu Bimbingan
            <?php endif; ?>
          </p>
        </div>
        <span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 tabular-nums">
          <?= count($siswaKelas) ?> Siswa
        </span>
      </div>

      <?php if (count($siswaKelas) === 0): ?>
        <p class="text-xs text-slate-500 py-8 text-center">Tidak ada data siswa yang sesuai pada kelas ini.</p>
      <?php elseif ($tab === 'akademik'): ?>
        <?php if ($isFullClassAccess): ?>
          <div class="overflow-x-auto">
            <table class="w-full text-xs">
              <thead>
                <tr class="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                  <th class="py-2.5 px-2 text-center">No</th>
                  <th class="py-2.5 px-2 text-left">NIS</th>
                  <th class="py-2.5 px-2 text-left min-w-[160px]">Nama Siswa</th>
                  <?php foreach ($mapelsInLeger as $m): ?>
                    <th title="<?= e($m['nama_mapel']) ?>" class="py-2.5 px-2 text-right whitespace-nowrap"><?= e($m['kode_mapel']) ?></th>
                  <?php endforeach; ?>
                  <th class="py-2.5 px-2 text-right">Jumlah</th>
                  <th class="py-2.5 px-2 text-right">Rata-Rata</th>
                  <th class="py-2.5 px-2 text-center">Peringkat</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-700/70">
                <?php foreach ($fullAcademicRows as $idx => $r): ?>
                  <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                    <td class="py-2.5 px-2 text-center text-slate-400 tabular-nums"><?= $idx + 1 ?></td>
                    <td class="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-300"><?= e($r['nis']) ?></td>
                    <td class="py-2.5 px-2 font-semibold text-slate-800 dark:text-slate-100"><?= e($r['nama']) ?></td>
                    <?php foreach ($mapelsInLeger as $m): ?>
                      <?php $mid = (int) $m['id']; ?>
                      <td class="py-2.5 px-2 text-right tabular-nums"><?= $r['perMapel'][$mid] !== null ? e((string) $r['perMapel'][$mid]) : '-' ?></td>
                    <?php endforeach; ?>
                    <td class="py-2.5 px-2 text-right font-semibold tabular-nums"><?= $r['totalNilai'] !== null ? e((string) $r['totalNilai']) : '-' ?></td>
                    <td class="py-2.5 px-2 text-right font-bold text-blue-700 dark:text-blue-300 tabular-nums"><?= $r['rataRata'] !== null ? e((string) $r['rataRata']) : '-' ?></td>
                    <td class="py-2.5 px-2 text-center">
                      <?php if ($r['peringkat'] !== null): ?>
                        <span class="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 font-bold tabular-nums">#<?= $r['peringkat'] ?></span>
                      <?php else: ?>
                        -
                      <?php endif; ?>
                    </td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
              <tfoot>
                <tr class="border-t-2 border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/40 font-bold">
                  <td colspan="3" class="py-2.5 px-2 text-left">Rata-Rata Kelas</td>
                  <?php foreach ($mapelsInLeger as $m): ?>
                    <?php $mid = (int) $m['id']; ?>
                    <td class="py-2.5 px-2 text-right tabular-nums"><?= $fullClassMapelAvg[$mid] !== null ? e((string) $fullClassMapelAvg[$mid]) : '-' ?></td>
                  <?php endforeach; ?>
                  <td class="py-2.5 px-2 text-right">-</td>
                  <td class="py-2.5 px-2 text-right text-blue-700 dark:text-blue-300 tabular-nums"><?= $overallClassAvg !== null ? e((string) $overallClassAvg) : '-' ?></td>
                  <td class="py-2.5 px-2 text-center">-</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <div class="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-3">
            <?php foreach ($mapelsInLeger as $m): ?>
              <span><strong class="text-slate-700 dark:text-slate-200"><?= e($m['kode_mapel']) ?></strong>: <?= e($m['nama_mapel']) ?></span>
            <?php endforeach; ?>
          </div>
        <?php else: ?>
          <div class="overflow-x-auto">
            <table class="w-full text-xs">
              <thead>
                <tr class="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                  <th class="py-2.5 px-2 text-center">No</th>
                  <th class="py-2.5 px-2 text-left">NIS</th>
                  <th class="py-2.5 px-2 text-left">Nama Siswa</th>
                  <th class="py-2.5 px-2 text-right">Formatif (<?= $weights['Formatif'] ?>%)</th>
                  <th class="py-2.5 px-2 text-right">Sumatif (<?= $weights['Sumatif'] ?>%)</th>
                  <th class="py-2.5 px-2 text-right">PTS (<?= $weights['PTS'] ?>%)</th>
                  <th class="py-2.5 px-2 text-right">SAS (<?= $weights['SAS'] ?>%)</th>
                  <th class="py-2.5 px-2 text-right">Nilai Akhir</th>
                  <th class="py-2.5 px-2 text-left">Predikat</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-700/70">
                <?php foreach ($teacherAcademicRows as $idx => $r): ?>
                  <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                    <td class="py-2.5 px-2 text-center text-slate-400 tabular-nums"><?= $idx + 1 ?></td>
                    <td class="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-300"><?= e($r['nis']) ?></td>
                    <td class="py-2.5 px-2 font-semibold text-slate-800 dark:text-slate-100"><?= e($r['nama']) ?></td>
                    <td class="py-2.5 px-2 text-right tabular-nums"><?= $r['avgF'] !== null ? e((string) $r['avgF']) : '-' ?></td>
                    <td class="py-2.5 px-2 text-right tabular-nums"><?= $r['avgS'] !== null ? e((string) $r['avgS']) : '-' ?></td>
                    <td class="py-2.5 px-2 text-right tabular-nums"><?= $r['avgPts'] !== null ? e((string) $r['avgPts']) : '-' ?></td>
                    <td class="py-2.5 px-2 text-right tabular-nums"><?= $r['avgSas'] !== null ? e((string) $r['avgSas']) : '-' ?></td>
                    <td class="py-2.5 px-2 text-right font-bold text-blue-700 dark:text-blue-300 tabular-nums"><?= $r['akhir'] !== null ? e((string) $r['akhir']) : '-' ?></td>
                    <td class="py-2.5 px-2"><?= e($r['predikat']) ?></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
              <tfoot>
                <tr class="border-t-2 border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/40 font-bold">
                  <td colspan="3" class="py-2.5 px-2 text-left">Rata-Rata Kelas (<?= e($activeTeacherMapel['nama_mapel']) ?>)</td>
                  <td class="py-2.5 px-2 text-right tabular-nums"><?= $teacherAvg['F'] !== null ? e((string) $teacherAvg['F']) : '-' ?></td>
                  <td class="py-2.5 px-2 text-right tabular-nums"><?= $teacherAvg['S'] !== null ? e((string) $teacherAvg['S']) : '-' ?></td>
                  <td class="py-2.5 px-2 text-right tabular-nums"><?= $teacherAvg['PTS'] !== null ? e((string) $teacherAvg['PTS']) : '-' ?></td>
                  <td class="py-2.5 px-2 text-right tabular-nums"><?= $teacherAvg['SAS'] !== null ? e((string) $teacherAvg['SAS']) : '-' ?></td>
                  <td class="py-2.5 px-2 text-right text-blue-700 dark:text-blue-300 tabular-nums"><?= $teacherAvg['akhir'] !== null ? e((string) $teacherAvg['akhir']) : '-' ?></td>
                  <td class="py-2.5 px-2">-</td>
                </tr>
              </tfoot>
            </table>
          </div>
        <?php endif; ?>
      <?php else: ?>
        <?php if ($isFullClassAccess): ?>
          <div class="overflow-x-auto">
            <table class="w-full text-xs">
              <thead>
                <tr class="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                  <th class="py-2.5 px-2 text-center">No</th>
                  <th class="py-2.5 px-2 text-left">NIS</th>
                  <th class="py-2.5 px-2 text-left min-w-[160px]">Nama Siswa</th>
                  <?php foreach ($mapelsInLeger as $m): ?>
                    <th title="<?= e($m['nama_mapel']) ?>" class="py-2.5 px-2 text-center whitespace-nowrap"><?= e($m['kode_mapel']) ?></th>
                  <?php endforeach; ?>
                  <th class="py-2.5 px-2 text-center">Predikat Akhir</th>
                  <th class="py-2.5 px-2 text-center">Obs</th>
                  <th class="py-2.5 px-2 text-left min-w-[180px]">Catatan Pembinaan Terbaru</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-700/70">
                <?php foreach ($fullSikapRows as $idx => $r): ?>
                  <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                    <td class="py-2.5 px-2 text-center text-slate-400 tabular-nums"><?= $idx + 1 ?></td>
                    <td class="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-300"><?= e($r['nis']) ?></td>
                    <td class="py-2.5 px-2 font-semibold text-slate-800 dark:text-slate-100"><?= e($r['nama']) ?></td>
                    <?php foreach ($mapelsInLeger as $m): ?>
                      <?php $mid = (int) $m['id']; $val = $r['perMapel'][$mid] ?? '-'; ?>
                      <td class="py-2.5 px-2 text-center">
                        <?php if ($val === '-'): ?>
                          <span class="text-slate-400">-</span>
                        <?php else: ?>
                          <span title="<?= e($val) ?>" class="px-2 py-0.5 rounded-full text-[11px] font-semibold <?= leger_sikap_badge_cls($val) ?>"><?= e(leger_sikap_short($val)) ?></span>
                        <?php endif; ?>
                      </td>
                    <?php endforeach; ?>
                    <td class="py-2.5 px-2 text-center">
                      <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap <?= leger_sikap_badge_cls($r['predikatAkhir']) ?>"><?= e($r['predikatAkhir']) ?></span>
                    </td>
                    <td class="py-2.5 px-2 text-center tabular-nums"><?= (int) $r['totalObs'] ?></td>
                    <td class="py-2.5 px-2 text-slate-600 dark:text-slate-300"><?= e($r['catatan']) ?></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          </div>
          <div class="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-3">
            <?php foreach ($mapelsInLeger as $m): ?>
              <span><strong class="text-slate-700 dark:text-slate-200"><?= e($m['kode_mapel']) ?></strong>: <?= e($m['nama_mapel']) ?></span>
            <?php endforeach; ?>
          </div>
        <?php else: ?>
          <div class="overflow-x-auto">
            <table class="w-full text-xs">
              <thead>
                <tr class="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                  <th class="py-2.5 px-2 text-center">No</th>
                  <th class="py-2.5 px-2 text-left">NIS</th>
                  <th class="py-2.5 px-2 text-left">Nama Siswa</th>
                  <th class="py-2.5 px-2 text-center">Predikat Sikap</th>
                  <th class="py-2.5 px-2 text-left">Aspek Sikap</th>
                  <th class="py-2.5 px-2 text-left">Tanggal</th>
                  <th class="py-2.5 px-2 text-center">Obs</th>
                  <th class="py-2.5 px-2 text-left">Catatan Observasi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-700/70">
                <?php foreach ($teacherSikapRows as $idx => $r): ?>
                  <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                    <td class="py-2.5 px-2 text-center text-slate-400 tabular-nums"><?= $idx + 1 ?></td>
                    <td class="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-300"><?= e($r['nis']) ?></td>
                    <td class="py-2.5 px-2 font-semibold text-slate-800 dark:text-slate-100"><?= e($r['nama']) ?></td>
                    <td class="py-2.5 px-2 text-center">
                      <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap <?= leger_sikap_badge_cls($r['predikat']) ?>"><?= e($r['predikat']) ?></span>
                    </td>
                    <td class="py-2.5 px-2"><?= e($r['aspek']) ?></td>
                    <td class="py-2.5 px-2 font-mono text-slate-500"><?= e($r['tanggal']) ?></td>
                    <td class="py-2.5 px-2 text-center tabular-nums"><?= (int) $r['totalObs'] ?></td>
                    <td class="py-2.5 px-2 text-slate-600 dark:text-slate-300"><?= e($r['catatan']) ?></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          </div>
        <?php endif; ?>
      <?php endif; ?>
    </section>
  <?php endif; ?>
</div>

<script>
const LEGER_DATA = <?= json_encode($exportPayload, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?>;

function shortSikap(pred) {
  if (pred === 'Sangat Baik') return 'SB';
  if (pred === 'Baik') return 'B';
  if (pred === 'Cukup') return 'C';
  if (pred === 'Perlu Bimbingan') return 'PB';
  return '-';
}

function exportLegerExcel() {
  if (typeof XLSX === 'undefined') return;
  const d = LEGER_DATA;
  const wb = XLSX.utils.book_new();
  if (d.tab === 'akademik') {
    if (d.isFullClassAccess) {
      const rows = d.fullAcademicRows.map((r, i) => {
        const obj = { No: i + 1, NIS: r.nis, 'Nama Siswa': r.nama };
        d.mapels.forEach((m) => {
          obj[m.kode + ' (' + m.nama + ')'] = r.perMapel[m.id] !== null && r.perMapel[m.id] !== undefined ? r.perMapel[m.id] : '-';
        });
        obj['Jumlah Nilai'] = r.totalNilai !== null ? r.totalNilai : '-';
        obj['Rata-Rata'] = r.rataRata !== null ? r.rataRata : '-';
        obj['Peringkat'] = r.peringkat !== null ? r.peringkat : '-';
        return obj;
      });
      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, 'Leger Akademik');
      XLSX.writeFile(wb, 'leger_akademik_' + d.kelasNama + '.xlsx');
    } else {
      const rows = d.teacherAcademicRows.map((r, i) => ({
        No: i + 1,
        NIS: r.nis,
        'Nama Siswa': r.nama,
        Kelas: d.kelasNama,
        'Mata Pelajaran': d.mapelNama,
        ['Formatif (' + d.weights.Formatif + '%)']: r.avgF !== null ? r.avgF : '-',
        ['Sumatif (' + d.weights.Sumatif + '%)']: r.avgS !== null ? r.avgS : '-',
        ['PTS (' + d.weights.PTS + '%)']: r.avgPts !== null ? r.avgPts : '-',
        ['SAS (' + d.weights.SAS + '%)']: r.avgSas !== null ? r.avgSas : '-',
        'Nilai Akhir': r.akhir !== null ? r.akhir : '-',
        Predikat: r.predikat,
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, 'Leger Akademik Mapel');
      XLSX.writeFile(wb, 'leger_akademik_' + d.kelasNama + '_' + d.mapelNama + '.xlsx');
    }
    return;
  }

  if (d.isFullClassAccess) {
    const rows = d.fullSikapRows.map((r, i) => {
      const obj = { No: i + 1, NIS: r.nis, 'Nama Siswa': r.nama };
      d.mapels.forEach((m) => {
        obj[m.kode] = r.perMapel[m.id] || '-';
      });
      obj['Predikat Akhir Sikap'] = r.predikatAkhir;
      obj['Jml Observasi'] = r.totalObs;
      obj['Catatan Terbaru'] = r.catatan;
      return obj;
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Leger Sikap');
    XLSX.writeFile(wb, 'leger_sikap_' + d.kelasNama + '.xlsx');
  } else {
    const rows = d.teacherSikapRows.map((r, i) => ({
      No: i + 1,
      NIS: r.nis,
      'Nama Siswa': r.nama,
      Kelas: d.kelasNama,
      'Mata Pelajaran': d.mapelNama,
      'Predikat Sikap': r.predikat,
      'Aspek Sikap': r.aspek,
      Tanggal: r.tanggal,
      'Jml Observasi': r.totalObs,
      'Catatan Observasi': r.catatan,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Leger Sikap Mapel');
    XLSX.writeFile(wb, 'leger_sikap_' + d.kelasNama + '_' + d.mapelNama + '.xlsx');
  }
}

function exportLegerPdf() {
  if (!window.jspdf || !window.jspdf.jsPDF) return;
  const d = LEGER_DATA;
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(d.sekolahNama, 148.5, 14, { align: 'center' });
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(d.sekolahAlamat, 148.5, 19, { align: 'center' });
  doc.line(14, 22, 283, 22);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(d.tab === 'akademik' ? 'LEGER PENILAIAN AKADEMIK SISWA' : 'LEGER PENILAIAN SIKAP SISWA', 148.5, 29, { align: 'center' });

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Kelas: ' + d.kelasNama + '   |   Wali Kelas: ' + d.waliNama + '   |   Akses: ' + d.scopeTitle, 14, 35);
  if (d.tab === 'akademik') {
    doc.text('Bobot Penilaian: Formatif ' + d.weights.Formatif + '% | Sumatif ' + d.weights.Sumatif + '% | PTS ' + d.weights.PTS + '% | SAS ' + d.weights.SAS + '%', 14, 40);
  } else {
    doc.text('Keterangan Predikat: SB = Sangat Baik, B = Baik, C = Cukup, PB = Perlu Bimbingan', 14, 40);
  }

  if (d.tab === 'akademik') {
    if (d.isFullClassAccess) {
      doc.autoTable({
        startY: 44,
        head: [['No', 'NIS', 'Nama Siswa', ...d.mapels.map((m) => m.kode), 'Jumlah', 'Rata2', 'Rank']],
        body: d.fullAcademicRows.map((r, i) => [
          String(i + 1),
          r.nis,
          r.nama,
          ...d.mapels.map((m) => (r.perMapel[m.id] !== null && r.perMapel[m.id] !== undefined ? String(r.perMapel[m.id]) : '-')),
          r.totalNilai !== null ? String(r.totalNilai) : '-',
          r.rataRata !== null ? String(r.rataRata) : '-',
          r.peringkat !== null ? String(r.peringkat) : '-',
        ]),
        foot: [[
          '', '', 'Rata-Rata Kelas',
          ...d.mapels.map((m) => (d.fullClassMapelAvg[m.id] !== null && d.fullClassMapelAvg[m.id] !== undefined ? String(d.fullClassMapelAvg[m.id]) : '-')),
          '-',
          d.overallClassAvg !== null ? String(d.overallClassAvg) : '-',
          '-',
        ]],
        styles: { fontSize: 7.5, cellPadding: 2 },
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
        footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
      });
    } else {
      doc.autoTable({
        startY: 44,
        head: [['No', 'NIS', 'Nama Siswa', 'Formatif (' + d.weights.Formatif + '%)', 'Sumatif (' + d.weights.Sumatif + '%)', 'PTS (' + d.weights.PTS + '%)', 'SAS (' + d.weights.SAS + '%)', 'Nilai Akhir', 'Predikat']],
        body: d.teacherAcademicRows.map((r, i) => [
          String(i + 1), r.nis, r.nama,
          r.avgF !== null ? String(r.avgF) : '-',
          r.avgS !== null ? String(r.avgS) : '-',
          r.avgPts !== null ? String(r.avgPts) : '-',
          r.avgSas !== null ? String(r.avgSas) : '-',
          r.akhir !== null ? String(r.akhir) : '-',
          r.predikat,
        ]),
        foot: [[
          '', '', 'Rata-Rata Kelas',
          d.teacherAvg.F !== null ? String(d.teacherAvg.F) : '-',
          d.teacherAvg.S !== null ? String(d.teacherAvg.S) : '-',
          d.teacherAvg.PTS !== null ? String(d.teacherAvg.PTS) : '-',
          d.teacherAvg.SAS !== null ? String(d.teacherAvg.SAS) : '-',
          d.teacherAvg.akhir !== null ? String(d.teacherAvg.akhir) : '-',
          '-',
        ]],
        styles: { fontSize: 8, cellPadding: 2.2 },
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
        footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
      });
    }
  } else if (d.isFullClassAccess) {
    doc.autoTable({
      startY: 44,
      head: [['No', 'NIS', 'Nama Siswa', ...d.mapels.map((m) => m.kode), 'Predikat Akhir', 'Obs', 'Catatan Terbaru']],
      body: d.fullSikapRows.map((r, i) => [
        String(i + 1),
        r.nis,
        r.nama,
        ...d.mapels.map((m) => shortSikap(r.perMapel[m.id] || '-')),
        r.predikatAkhir,
        String(r.totalObs),
        r.catatan,
      ]),
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
    });
  } else {
    doc.autoTable({
      startY: 44,
      head: [['No', 'NIS', 'Nama Siswa', 'Predikat Sikap', 'Aspek Sikap', 'Tanggal', 'Obs', 'Catatan Observasi']],
      body: d.teacherSikapRows.map((r, i) => [
        String(i + 1), r.nis, r.nama, r.predikat, r.aspek, r.tanggal, String(r.totalObs), r.catatan,
      ]),
      styles: { fontSize: 8, cellPadding: 2.2 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
    });
  }

  const finalY = Math.min(178, (doc.lastAutoTable ? doc.lastAutoTable.finalY : 120) + 10);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Dicetak tanggal: ' + d.tanggalCetak, 14, finalY);
  doc.text(d.isFullClassAccess ? ('Wali Kelas ' + d.kelasNama + ',') : 'Guru Mata Pelajaran,', 215, finalY);
  doc.setFont('helvetica', 'bold');
  doc.text(d.isFullClassAccess ? (d.isAdmin ? d.waliNama : d.userNama) : d.userNama, 215, finalY + 15);

  const suffix = d.isFullClassAccess ? d.kelasNama : (d.kelasNama + '_' + d.mapelNama);
  doc.save('leger_' + d.tab + '_' + suffix + '.pdf');
}
</script>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
