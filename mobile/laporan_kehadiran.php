<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$pageTitle = 'Kehadiranku';
$activeNav = 'laporan';
$user = current_user();
$sekolah = get_pengaturan_sekolah($pdo);
$userId = (int) $user['id'];

$bulan = isset($_GET['bulan']) ? max(1, min(12, (int) $_GET['bulan'])) : (int) date('n');
$tahun = isset($_GET['tahun']) ? max(2020, min(2100, (int) $_GET['tahun'])) : (int) date('Y');

$prevTs = mktime(0, 0, 0, $bulan - 1, 1, $tahun);
$nextTs = mktime(0, 0, 0, $bulan + 1, 1, $tahun);
$prevBulan = (int) date('n', $prevTs);
$prevTahun = (int) date('Y', $prevTs);
$nextBulan = (int) date('n', $nextTs);
$nextTahun = (int) date('Y', $nextTs);

$namaBulanTahun = bulan_indonesia($bulan) . ' ' . $tahun;

$stmt = $pdo->prepare(
    'SELECT * FROM absensi_guru
     WHERE guru_id = ? AND MONTH(tanggal) = ? AND YEAR(tanggal) = ?
     ORDER BY tanggal DESC'
);
$stmt->execute([$userId, $bulan, $tahun]);
$riwayat = $stmt->fetchAll();

$stats = [
    'Masuk'      => 0,
    'Ijin'       => 0,
    'Sakit'      => 0,
    'Alfa'       => 0,
    'Dinas Luar' => 0,
];

foreach ($riwayat as $row) {
    if ($row['status'] === 'Hadir') {
        $stats['Masuk']++;
    } elseif (isset($stats[$row['status']])) {
        $stats[$row['status']]++;
    }
}

$prefixBulan = sprintf('%04d-%02d', $tahun, $bulan);
$pdfRows = array_map(static function (array $r) use ($user): array {
    return [
        'tanggal'    => hari_indonesia($r['tanggal']) . ', ' . tanggal_indonesia($r['tanggal']),
        'nama_guru'  => $user['nama_lengkap'] ?? '-',
        'jam_masuk'  => format_jam($r['jam_masuk']),
        'jam_pulang' => format_jam($r['jam_pulang']),
        'status'     => (string) ($r['status'] ?? '-'),
        'keterangan' => (string) (($r['keterangan'] ?? '') !== '' ? $r['keterangan'] : '-'),
    ];
}, $riwayat);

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
      <h1 class="text-xl md:text-2xl font-bold">Kehadiranku</h1>
      <p class="text-xs md:text-sm text-slate-300 mt-1">Rekapitulasi absensi pribadi per bulan</p>
    </div>
    <button type="button" onclick="exportKehadiranPdf()" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors">
      <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
      <span>Export PDF (.pdf)</span>
    </button>
  </div>
</div>

<div class="px-4 md:px-8 -mt-4 space-y-5">
  <!-- Navigasi Bulan -->
  <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 flex items-center justify-between gap-3">
    <a href="?bulan=<?= $prevBulan ?>&tahun=<?= $prevTahun ?>" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors">
      &lt; Sebelumnya
    </a>
    <div class="text-sm md:text-base font-bold text-slate-900 dark:text-white text-center">
      <?= e($namaBulanTahun) ?>
    </div>
    <a href="?bulan=<?= $nextBulan ?>&tahun=<?= $nextTahun ?>" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors">
      Berikutnya &gt;
    </a>
  </div>

  <!-- Ringkasan Statistik 5 Kolom -->
  <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5">
    <div class="grid grid-cols-5 gap-2 text-center">
      <div class="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/25">
        <div class="text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums"><?= $stats['Masuk'] ?></div>
        <div class="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 mt-0.5">Masuk</div>
      </div>
      <div class="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-900/25">
        <div class="text-xl font-bold text-blue-700 dark:text-blue-300 tabular-nums"><?= $stats['Ijin'] ?></div>
        <div class="text-[11px] font-medium text-blue-700 dark:text-blue-300 mt-0.5">Ijin</div>
      </div>
      <div class="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/25">
        <div class="text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums"><?= $stats['Sakit'] ?></div>
        <div class="text-[11px] font-medium text-amber-700 dark:text-amber-300 mt-0.5">Sakit</div>
      </div>
      <div class="p-2.5 rounded-xl bg-red-50 dark:bg-red-900/25">
        <div class="text-xl font-bold text-red-700 dark:text-red-300 tabular-nums"><?= $stats['Alfa'] ?></div>
        <div class="text-[11px] font-medium text-red-700 dark:text-red-300 mt-0.5">Alfa</div>
      </div>
      <div class="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-900/25">
        <div class="text-xl font-bold text-blue-700 dark:text-blue-300 tabular-nums"><?= $stats['Dinas Luar'] ?></div>
        <div class="text-[11px] font-medium text-blue-700 dark:text-blue-300 mt-0.5 truncate">Dinas Luar</div>
      </div>
    </div>
  </div>

  <!-- Daftar Riwayat Absen -->
  <div class="space-y-3">
    <div class="flex items-center justify-between px-1">
      <h2 class="text-sm font-bold text-slate-900 dark:text-white">Riwayat Absen</h2>
      <span class="text-xs text-slate-500 dark:text-slate-400 tabular-nums">Total <?= count($riwayat) ?> data</span>
    </div>

    <?php if (empty($riwayat)): ?>
      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-8 text-center">
        <p class="text-sm font-medium text-slate-500 dark:text-slate-400">
          Belum ada data absen pada <?= e($namaBulanTahun) ?>
        </p>
      </div>
    <?php else: ?>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <?php foreach ($riwayat as $row): ?>
          <?php
            $tglNum = date('d', strtotime($row['tanggal']));
            $hariRow = hari_indonesia($row['tanggal']);
          ?>
          <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 flex items-center justify-between gap-3">
            <div class="flex items-center gap-3.5 min-w-0">
              <div class="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-700 flex flex-col items-center justify-center shrink-0">
                <span class="text-base font-bold text-slate-900 dark:text-white leading-none tabular-nums"><?= e($tglNum) ?></span>
                <span class="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1"><?= e(substr($hariRow, 0, 3)) ?></span>
              </div>
              <div class="min-w-0">
                <div class="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <?= tanggal_indonesia($row['tanggal']) ?>
                </div>
                <div class="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5 tabular-nums">
                  Masuk: <?= format_jam($row['jam_masuk']) ?> &bull; Pulang: <?= format_jam($row['jam_pulang']) ?>
                </div>
                <?php if (!empty($row['keterangan'])): ?>
                  <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                    <?= e($row['keterangan']) ?>
                  </p>
                <?php endif; ?>
              </div>
            </div>
            <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold <?= badge_status_absen($row['status']) ?> whitespace-nowrap shrink-0">
              <?= e($row['status']) ?>
            </span>
          </div>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
  </div>
</div>

<div id="pdf-notice" class="hidden mx-4 md:mx-8 mt-4 p-3 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-300"></div>

<script>
  const KEHADIRAN_PDF_DATA = <?= json_encode([
      'sekolah' => [
          'nama'   => $sekolah['nama_sekolah'] ?? 'Sekolah',
          'alamat' => $sekolah['alamat'] ?? '',
      ],
      'guru' => [
          'nama' => $user['nama_lengkap'] ?? '-',
          'nip'  => $user['nip'] ?? '-',
      ],
      'periode' => $namaBulanTahun,
      'prefix'  => $prefixBulan,
      'dicetak' => tanggal_indonesia(date('Y-m-d')),
      'stats'   => $stats,
      'rows'    => $pdfRows,
  ], JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT) ?>;

  function exportKehadiranPdf() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      const notice = document.getElementById('pdf-notice');
      if (notice) {
        notice.textContent = 'Library jsPDF belum termuat. Periksa koneksi internet Anda.';
        notice.classList.remove('hidden');
      }
      return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const d = KEHADIRAN_PDF_DATA;

    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(d.sekolah.nama, 105, 16, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(d.sekolah.alamat, 105, 21, { align: 'center' });
    doc.line(14, 24, 196, 24);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('LAPORAN REKAPITULASI KEHADIRAN GURU', 105, 31, { align: 'center' });

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Periode: ${d.periode}`, 14, 38);
    doc.text(`Guru / Pegawai: ${d.guru.nama} (${d.guru.nip})`, 14, 43);
    doc.text(
      `Ringkasan: Masuk ${d.stats.Masuk}  |  Ijin ${d.stats.Ijin}  |  Sakit ${d.stats.Sakit}  |  Alfa ${d.stats.Alfa}  |  Dinas Luar ${d.stats['Dinas Luar']}`,
      14,
      48
    );

    const body = d.rows.length === 0
      ? [['-', `Belum ada data absensi pada ${d.periode}`, '-', '-', '-', '-']]
      : d.rows.map((r, i) => [
          String(i + 1),
          r.tanggal,
          r.jam_masuk,
          r.jam_pulang,
          r.status,
          r.keterangan,
        ]);

    doc.autoTable({
      startY: 52,
      head: [['No', 'Hari / Tanggal', 'Jam Masuk', 'Jam Pulang', 'Status', 'Keterangan']],
      body,
      styles: { fontSize: 8.5, cellPadding: 2.3 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
      columnStyles: { 0: { halign: 'center', cellWidth: 10 } },
    });

    const finalY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : 120) + 12;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Dicetak tanggal: ${d.dicetak}`, 14, finalY);
    doc.text('Guru / Pegawai,', 140, finalY);
    doc.setFont('helvetica', 'bold');
    doc.text(d.guru.nama, 140, finalY + 18);

    doc.save(`laporan_kehadiran_guru_${d.prefix}.pdf`);
  }
</script>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
