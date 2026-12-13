<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$pageTitle = 'Kehadiran Siswa';
$activeNav = 'laporan';
$user = current_user();
$sekolah = get_pengaturan_sekolah($pdo);

$mode = (($_GET['mode'] ?? 'harian') === 'bulanan') ? 'bulanan' : 'harian';
$tanggal = trim((string) ($_GET['tanggal'] ?? date('Y-m-d')));
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal)) {
    $tanggal = date('Y-m-d');
}
$bulan = trim((string) ($_GET['bulan'] ?? date('Y-m')));
if (!preg_match('/^\d{4}-\d{2}$/', $bulan)) {
    $bulan = date('Y-m');
}
$kelasId = isset($_GET['kelas_id']) ? (int) $_GET['kelas_id'] : 0;
$q = trim((string) ($_GET['q'] ?? ''));

$allKelas = $pdo->query('SELECT id, nama_kelas FROM kelas ORDER BY nama_kelas ASC')->fetchAll();
$selectedKelasNama = 'Semua Kelas';
foreach ($allKelas as $k) {
    if ((int) $k['id'] === $kelasId) {
        $selectedKelasNama = 'Kelas ' . $k['nama_kelas'];
        break;
    }
}

$recentDates = $pdo->query('SELECT DISTINCT tanggal FROM jurnal_mengajar ORDER BY tanggal DESC LIMIT 7')->fetchAll(PDO::FETCH_COLUMN);

$kpi = ['H' => 0, 'I' => 0, 'S' => 0, 'T' => 0, 'A' => 0];
$harianRows = [];
$bulananRows = [];

if ($mode === 'harian') {
    $sql = 'SELECT a.status, s.nis, s.nama_siswa, k.nama_kelas, m.nama_mapel,
                   j.tanggal, jm.jam_mulai, jm.jam_selesai, u.nama_lengkap AS nama_guru
            FROM absensi_siswa a
            INNER JOIN siswa s ON s.id = a.siswa_id
            INNER JOIN kelas k ON k.id = s.kelas_id
            INNER JOIN jurnal_mengajar j ON j.id = a.jurnal_id
            INNER JOIN mapel m ON m.id = j.mapel_id
            INNER JOIN jadwal_mengajar jm ON jm.id = j.jadwal_id
            INNER JOIN users u ON u.id = j.guru_id
            WHERE j.tanggal = ?';
    $params = [$tanggal];
    if ($kelasId > 0) {
        $sql .= ' AND s.kelas_id = ?';
        $params[] = $kelasId;
    }
    if ($q !== '') {
        $sql .= ' AND (s.nama_siswa LIKE ? OR s.nis LIKE ?)';
        $like = '%' . $q . '%';
        $params[] = $like;
        $params[] = $like;
    }
    $sql .= ' ORDER BY k.nama_kelas ASC, s.nama_siswa ASC, jm.jam_mulai ASC';
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $harianRows = $stmt->fetchAll();

    foreach ($harianRows as $r) {
        if (isset($kpi[$r['status']])) {
            $kpi[$r['status']]++;
        }
    }
} else {
    $sqlSiswa = 'SELECT s.id, s.nis, s.nama_siswa, k.nama_kelas
                 FROM siswa s
                 INNER JOIN kelas k ON k.id = s.kelas_id
                 WHERE s.status_aktif = 1';
    $pSiswa = [];
    if ($kelasId > 0) {
        $sqlSiswa .= ' AND s.kelas_id = ?';
        $pSiswa[] = $kelasId;
    }
    if ($q !== '') {
        $sqlSiswa .= ' AND (s.nama_siswa LIKE ? OR s.nis LIKE ?)';
        $like = '%' . $q . '%';
        $pSiswa[] = $like;
        $pSiswa[] = $like;
    }
    $sqlSiswa .= ' ORDER BY k.nama_kelas ASC, s.nama_siswa ASC';
    $stSiswa = $pdo->prepare($sqlSiswa);
    $stSiswa->execute($pSiswa);
    $siswaList = $stSiswa->fetchAll();

    $monthStart = $bulan . '-01';
    $monthEnd = date('Y-m-t', strtotime($monthStart));
    $stAbs = $pdo->prepare(
        'SELECT a.siswa_id, a.status
         FROM absensi_siswa a
         INNER JOIN jurnal_mengajar j ON j.id = a.jurnal_id
         WHERE j.tanggal BETWEEN ? AND ?'
    );
    $stAbs->execute([$monthStart, $monthEnd]);
    $absMonthRows = $stAbs->fetchAll();

    $mapCounts = [];
    foreach ($absMonthRows as $ar) {
        $sid = (int) $ar['siswa_id'];
        $st = (string) $ar['status'];
        if (!isset($mapCounts[$sid])) {
            $mapCounts[$sid] = ['H' => 0, 'I' => 0, 'S' => 0, 'T' => 0, 'A' => 0];
        }
        if (isset($mapCounts[$sid][$st])) {
            $mapCounts[$sid][$st]++;
        }
    }

    foreach ($siswaList as $s) {
        $sid = (int) $s['id'];
        $c = $mapCounts[$sid] ?? ['H' => 0, 'I' => 0, 'S' => 0, 'T' => 0, 'A' => 0];
        $tot = $c['H'] + $c['I'] + $c['S'] + $c['T'] + $c['A'];
        $pct = $tot > 0 ? round((($c['H'] + $c['T']) / $tot) * 100, 1) : 0;
        foreach (['H', 'I', 'S', 'T', 'A'] as $kCode) {
            $kpi[$kCode] += $c[$kCode];
        }
        $bulananRows[] = [
            'nis'        => (string) $s['nis'],
            'nama_siswa' => (string) $s['nama_siswa'],
            'nama_kelas' => (string) $s['nama_kelas'],
            'H'          => $c['H'],
            'I'          => $c['I'],
            'S'          => $c['S'],
            'T'          => $c['T'],
            'A'          => $c['A'],
            'total'      => $tot,
            'persen'     => $pct,
        ];
    }
}

$periodeLabel = $mode === 'harian'
    ? tanggal_indonesia($tanggal, true)
    : bulan_indonesia((int) substr($bulan, 5, 2)) . ' ' . substr($bulan, 0, 4);

require_once __DIR__ . '/includes/header.php';
?>

<div class="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <a href="laporan.php" class="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white mb-2">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        <span>Kembali ke Laporan</span>
      </a>
      <h1 class="text-xl md:text-2xl font-bold">Kehadiran Siswa</h1>
      <p class="text-xs md:text-sm text-slate-300 mt-0.5">Rekap presensi siswa Per Hari &amp; Per Bulan &bull; <?= e($periodeLabel) ?></p>
    </div>
    <button type="button" onclick="exportKehadiranSiswaPdf()" class="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors flex items-center gap-1.5">
      <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
      <span>Export PDF (.pdf)</span>
    </button>
  </div>
</div>

<div class="px-4 md:px-8 -mt-4 space-y-5">
  <!-- Filter Mode Per Hari / Per Bulan & Filter Kelas/Cari -->
  <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="inline-flex bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
        <a href="?mode=harian&tanggal=<?= urlencode($tanggal) ?>&kelas_id=<?= $kelasId ?>&q=<?= urlencode($q) ?>" class="px-4 py-2 rounded-lg text-xs font-semibold transition-colors <?= $mode === 'harian' ? 'bg-[#1E293B] dark:bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300' ?>">
          Per Hari
        </a>
        <a href="?mode=bulanan&bulan=<?= urlencode($bulan) ?>&kelas_id=<?= $kelasId ?>&q=<?= urlencode($q) ?>" class="px-4 py-2 rounded-lg text-xs font-semibold transition-colors <?= $mode === 'bulanan' ? 'bg-[#1E293B] dark:bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300' ?>">
          Per Bulan
        </a>
      </div>

      <?php if ($mode === 'harian' && !empty($recentDates)): ?>
        <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span class="text-slate-400">Tanggal tercatat:</span>
          <?php foreach ($recentDates as $rd): ?>
            <a href="?mode=harian&tanggal=<?= urlencode((string) $rd) ?>&kelas_id=<?= $kelasId ?>&q=<?= urlencode($q) ?>" class="px-2.5 py-1 rounded-lg font-mono font-semibold transition-colors <?= $tanggal === $rd ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-blue-50' ?>">
              <?= e(date('d/m', strtotime((string) $rd))) ?>
            </a>
          <?php endforeach; ?>
        </div>
      <?php endif; ?>
    </div>

    <form method="GET" action="laporan_siswa.php" class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
      <input type="hidden" name="mode" value="<?= e($mode) ?>">
      <?php if ($mode === 'harian'): ?>
        <div class="sm:col-span-3">
          <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Tanggal</label>
          <input type="date" name="tanggal" value="<?= e($tanggal) ?>" onchange="this.form.submit()" class="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm">
        </div>
      <?php else: ?>
        <div class="sm:col-span-3">
          <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Bulan</label>
          <input type="month" name="bulan" value="<?= e($bulan) ?>" onchange="this.form.submit()" class="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm">
        </div>
      <?php endif; ?>

      <div class="sm:col-span-3">
        <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Kelas</label>
        <select name="kelas_id" onchange="this.form.submit()" class="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm">
          <option value="0">Semua Kelas</option>
          <?php foreach ($allKelas as $k): ?>
            <option value="<?= (int) $k['id'] ?>" <?= $kelasId === (int) $k['id'] ? 'selected' : '' ?>>Kelas <?= e($k['nama_kelas']) ?></option>
          <?php endforeach; ?>
        </select>
      </div>

      <div class="sm:col-span-4">
        <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Cari Siswa (Opsional)</label>
        <input type="text" name="q" value="<?= e($q) ?>" placeholder="Nama atau NIS siswa..." class="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm">
      </div>

      <div class="sm:col-span-2">
        <button type="submit" class="w-full py-2 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 text-white text-sm font-semibold">Terapkan</button>
      </div>
    </form>
  </div>

  <!-- KPI Ringkasan H / I / S / T / A -->
  <div class="grid grid-cols-5 gap-2.5 text-center tabular-nums">
    <div class="bg-white dark:bg-slate-800 rounded-2xl p-3.5 border border-emerald-200 dark:border-emerald-800/40">
      <div class="text-xl font-bold text-emerald-600 dark:text-emerald-400"><?= $kpi['H'] ?></div>
      <div class="text-[11px] font-semibold text-slate-500">Hadir (H)</div>
    </div>
    <div class="bg-white dark:bg-slate-800 rounded-2xl p-3.5 border border-blue-200 dark:border-blue-800/40">
      <div class="text-xl font-bold text-blue-600 dark:text-blue-400"><?= $kpi['I'] ?></div>
      <div class="text-[11px] font-semibold text-slate-500">Ijin (I)</div>
    </div>
    <div class="bg-white dark:bg-slate-800 rounded-2xl p-3.5 border border-amber-200 dark:border-amber-800/40">
      <div class="text-xl font-bold text-amber-600 dark:text-amber-400"><?= $kpi['S'] ?></div>
      <div class="text-[11px] font-semibold text-slate-500">Sakit (S)</div>
    </div>
    <div class="bg-white dark:bg-slate-800 rounded-2xl p-3.5 border border-orange-200 dark:border-orange-800/40">
      <div class="text-xl font-bold text-orange-600 dark:text-orange-400"><?= $kpi['T'] ?></div>
      <div class="text-[11px] font-semibold text-slate-500">Terlambat (T)</div>
    </div>
    <div class="bg-white dark:bg-slate-800 rounded-2xl p-3.5 border border-red-200 dark:border-red-800/40">
      <div class="text-xl font-bold text-red-600 dark:text-red-400"><?= $kpi['A'] ?></div>
      <div class="text-[11px] font-semibold text-slate-500">Alfa (A)</div>
    </div>
  </div>

  <!-- Tabel Data Kehadiran Siswa -->
  <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
    <?php if ($mode === 'harian'): ?>
      <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 class="text-base font-bold text-slate-900 dark:text-white">Daftar Kehadiran Siswa Harian (<?= count($harianRows) ?> entri)</h2>
        <span class="text-xs text-slate-500"><?= e($selectedKelasNama) ?> &bull; <?= e($periodeLabel) ?></span>
      </div>
      <?php if (empty($harianRows)): ?>
        <p class="text-xs text-slate-500 dark:text-slate-400 text-center py-8">Belum ada data presensi siswa tercatat pada tanggal <?= e(tanggal_indonesia($tanggal)) ?>. Pilih salah satu tanggal tercatat di atas atau ubah ke tampilan Per Bulan.</p>
      <?php else: ?>
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left">
            <thead class="border-b border-slate-200 dark:border-slate-700 text-slate-500">
              <tr>
                <th class="py-2.5 pr-3">No</th>
                <th class="py-2.5 pr-3">NIS</th>
                <th class="py-2.5 pr-3">Nama Siswa</th>
                <th class="py-2.5 pr-3">Kelas</th>
                <th class="py-2.5 pr-3">Mapel &amp; Jam</th>
                <th class="py-2.5 pr-3">Guru</th>
                <th class="py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-700">
              <?php
                $labelMap = ['H' => 'Hadir', 'I' => 'Ijin', 'S' => 'Sakit', 'T' => 'Terlambat', 'A' => 'Alfa'];
                $clsMap = [
                  'H' => 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
                  'I' => 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
                  'S' => 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
                  'T' => 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
                  'A' => 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
                ];
              ?>
              <?php foreach ($harianRows as $idx => $r): ?>
                <tr>
                  <td class="py-2.5 pr-3 font-mono text-slate-400"><?= $idx + 1 ?></td>
                  <td class="py-2.5 pr-3 font-mono text-slate-500"><?= e($r['nis']) ?></td>
                  <td class="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white"><?= e($r['nama_siswa']) ?></td>
                  <td class="py-2.5 pr-3"><?= e($r['nama_kelas']) ?></td>
                  <td class="py-2.5 pr-3">
                    <div class="font-medium text-slate-800 dark:text-slate-200"><?= e($r['nama_mapel']) ?></div>
                    <div class="text-[11px] font-mono text-slate-400"><?= format_jam($r['jam_mulai']) ?> - <?= format_jam($r['jam_selesai']) ?></div>
                  </td>
                  <td class="py-2.5 pr-3 text-slate-600 dark:text-slate-300"><?= e($r['nama_guru']) ?></td>
                  <td class="py-2.5 text-right">
                    <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold <?= $clsMap[$r['status']] ?? '' ?>">
                      <?= e($labelMap[$r['status']] ?? $r['status']) ?>
                    </span>
                  </td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      <?php endif; ?>
    <?php else: ?>
      <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 class="text-base font-bold text-slate-900 dark:text-white">Rekap Kehadiran Siswa Bulanan (<?= count($bulananRows) ?> siswa)</h2>
        <span class="text-xs text-slate-500"><?= e($selectedKelasNama) ?> &bull; <?= e($periodeLabel) ?></span>
      </div>
      <?php if (empty($bulananRows)): ?>
        <p class="text-xs text-slate-500 text-center py-8">Tidak ada siswa yang sesuai dengan filter.</p>
      <?php else: ?>
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left">
            <thead class="border-b border-slate-200 dark:border-slate-700 text-slate-500">
              <tr>
                <th class="py-2.5 pr-3">No</th>
                <th class="py-2.5 pr-3">NIS</th>
                <th class="py-2.5 pr-3">Nama Siswa</th>
                <th class="py-2.5 pr-3">Kelas</th>
                <th class="py-2.5 px-2 text-right">H</th>
                <th class="py-2.5 px-2 text-right">I</th>
                <th class="py-2.5 px-2 text-right">S</th>
                <th class="py-2.5 px-2 text-right">T</th>
                <th class="py-2.5 px-2 text-right">A</th>
                <th class="py-2.5 px-2 text-right">Total</th>
                <th class="py-2.5 pl-2 text-right">% Hadir</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-700 tabular-nums">
              <?php foreach ($bulananRows as $idx => $r): ?>
                <tr>
                  <td class="py-2.5 pr-3 font-mono text-slate-400"><?= $idx + 1 ?></td>
                  <td class="py-2.5 pr-3 font-mono text-slate-500"><?= e($r['nis']) ?></td>
                  <td class="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white"><?= e($r['nama_siswa']) ?></td>
                  <td class="py-2.5 pr-3"><?= e($r['nama_kelas']) ?></td>
                  <td class="py-2.5 px-2 text-right font-mono font-semibold text-emerald-600"><?= $r['H'] ?></td>
                  <td class="py-2.5 px-2 text-right font-mono text-blue-600"><?= $r['I'] ?></td>
                  <td class="py-2.5 px-2 text-right font-mono text-amber-600"><?= $r['S'] ?></td>
                  <td class="py-2.5 px-2 text-right font-mono text-orange-600"><?= $r['T'] ?></td>
                  <td class="py-2.5 px-2 text-right font-mono text-red-600"><?= $r['A'] ?></td>
                  <td class="py-2.5 px-2 text-right font-mono"><?= $r['total'] ?></td>
                  <td class="py-2.5 pl-2 text-right font-mono font-bold text-slate-900 dark:text-white"><?= $r['persen'] ?>%</td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      <?php endif; ?>
    <?php endif; ?>
  </div>
</div>

<script>
  const SISWA_REPORT_META = <?= json_encode([
    'mode'        => $mode,
    'sekolah'     => $sekolah['nama_sekolah'],
    'alamat'      => $sekolah['alamat'],
    'kelas'       => $selectedKelasNama,
    'periode'     => $periodeLabel,
    'fileKey'     => $mode === 'harian' ? $tanggal : $bulan,
    'kpi'         => $kpi,
    'tanggalNow'  => tanggal_indonesia(date('Y-m-d')),
    'userNama'    => $user['nama_lengkap'] ?? 'Administrator',
    'harianRows'  => array_map(static fn(array $r): array => [
      'nis'   => (string) $r['nis'],
      'nama'  => (string) $r['nama_siswa'],
      'kelas' => (string) $r['nama_kelas'],
      'mapel' => (string) $r['nama_mapel'],
      'jam'   => format_jam($r['jam_mulai']) . '-' . format_jam($r['jam_selesai']),
      'guru'  => (string) $r['nama_guru'],
      'status'=> (string) $r['status'],
    ], $harianRows),
    'bulananRows' => $bulananRows,
  ], JSON_UNESCAPED_UNICODE) ?>;

  function exportKehadiranSiswaPdf() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      return;
    }
    const { jsPDF } = window.jspdf;
    const isHarian = SISWA_REPORT_META.mode === 'harian';
    const doc = new jsPDF({ orientation: isHarian ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
    const centerX = isHarian ? 148.5 : 105;
    const lineEndX = isHarian ? 283 : 196;

    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(SISWA_REPORT_META.sekolah, centerX, 16, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(SISWA_REPORT_META.alamat, centerX, 21, { align: 'center' });
    doc.line(14, 24, lineEndX, 24);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(isHarian ? 'LAPORAN KEHADIRAN SISWA HARIAN' : 'LAPORAN REKAPITULASI KEHADIRAN SISWA BULANAN', centerX, 31, { align: 'center' });

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Periode: ${SISWA_REPORT_META.periode}   |   Filter: ${SISWA_REPORT_META.kelas}`, 14, 38);
    const k = SISWA_REPORT_META.kpi;
    doc.text(`Ringkasan: Hadir ${k.H} | Ijin ${k.I} | Sakit ${k.S} | Terlambat ${k.T} | Alfa ${k.A}`, 14, 43);

    if (isHarian) {
      const lbl = { H: 'Hadir', I: 'Ijin', S: 'Sakit', T: 'Terlambat', A: 'Alfa' };
      const body = SISWA_REPORT_META.harianRows.length === 0
        ? [['-', '-', 'Tidak ada data presensi tercatat pada tanggal ini', '-', '-', '-', '-']]
        : SISWA_REPORT_META.harianRows.map((r, i) => [
            String(i + 1), r.nis, r.nama, r.kelas, `${r.mapel} (${r.jam})`, r.guru, lbl[r.status] || r.status
          ]);
      doc.autoTable({
        startY: 47,
        head: [['No', 'NIS', 'Nama Siswa', 'Kelas', 'Mata Pelajaran & Jam', 'Guru', 'Status']],
        body,
        styles: { fontSize: 8, cellPadding: 2.2 },
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
        columnStyles: { 0: { halign: 'center', cellWidth: 10 }, 3: { halign: 'center', cellWidth: 18 } },
      });
    } else {
      const body = SISWA_REPORT_META.bulananRows.length === 0
        ? [['-', '-', 'Tidak ada data siswa', '-', '0', '0', '0', '0', '0', '0', '0%']]
        : SISWA_REPORT_META.bulananRows.map((r, i) => [
            String(i + 1), r.nis, r.nama_siswa, r.nama_kelas,
            String(r.H), String(r.I), String(r.S), String(r.T), String(r.A), String(r.total), `${r.persen}%`
          ]);
      doc.autoTable({
        startY: 47,
        head: [['No', 'NIS', 'Nama Siswa', 'Kelas', 'H', 'I', 'S', 'T', 'A', 'Tot', '%']],
        body,
        styles: { fontSize: 8, cellPadding: 2.2 },
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
        columnStyles: {
          0: { halign: 'center', cellWidth: 9 },
          4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' },
          7: { halign: 'right' }, 8: { halign: 'right' }, 9: { halign: 'right' }, 10: { halign: 'right', fontStyle: 'bold' },
        },
      });
    }

    const finalY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : 120) + 12;
    const signX = isHarian ? 215 : 140;
    doc.setFontSize(9);
    doc.text(`Dicetak tanggal: ${SISWA_REPORT_META.tanggalNow}`, 14, finalY);
    doc.text('Mengetahui,', signX, finalY);
    doc.setFont('helvetica', 'bold');
    doc.text(SISWA_REPORT_META.userNama, signX, finalY + 18);

    doc.save(`kehadiran_siswa_${SISWA_REPORT_META.mode}_${SISWA_REPORT_META.fileKey}.pdf`);
  }
</script>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
