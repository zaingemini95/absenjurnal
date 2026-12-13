<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$pageTitle = 'Kategori Penilaian Akademik';
$activeNav = 'kategori_penilaian';
$user = current_user();
$sekolah = get_pengaturan_sekolah($pdo);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    require_csrf('kategori_penilaian.php');
    $aksi = (string) ($_POST['aksi'] ?? '');

    if ($aksi === 'reset_default') {
        $stmt = $pdo->prepare('UPDATE kategori_penilaian SET persentase = 25.00');
        $stmt->execute();
        set_flash('success', 'Persentase kategori penilaian dikembalikan ke default (25% masing-masing, total 100%).');
        header('Location: kategori_penilaian.php');
        exit;
    }

    if ($aksi === 'simpan_kategori') {
        $persenInputs = $_POST['persentase'] ?? [];
        $namaInputs = $_POST['nama_kategori'] ?? [];
        $ketInputs = $_POST['keterangan'] ?? [];
        $codes = ['Formatif', 'Sumatif', 'PTS', 'SAS'];

        $total = 0.0;
        $cleaned = [];
        foreach ($codes as $code) {
            $val = isset($persenInputs[$code]) && is_numeric($persenInputs[$code])
                ? round((float) $persenInputs[$code], 2)
                : 0.0;
            if ($val < 0 || $val > 100) {
                set_flash('error', "Persentase {$code} harus berada di rentang 0% sampai 100%.");
                header('Location: kategori_penilaian.php');
                exit;
            }
            $total += $val;
            $cleaned[$code] = [
                'nama' => trim((string) ($namaInputs[$code] ?? "Penilaian {$code}")) ?: "Penilaian {$code}",
                'persentase' => $val,
                'keterangan' => trim((string) ($ketInputs[$code] ?? '')),
            ];
        }

        if (abs($total - 100.0) > 0.01) {
            set_flash('error', 'Total persentase seluruh kategori penilaian akademik wajib tepat 100% (saat ini: ' . number_format($total, 2) . '%).');
            header('Location: kategori_penilaian.php');
            exit;
        }

        try {
            $pdo->beginTransaction();
            $stmtUp = $pdo->prepare(
                'UPDATE kategori_penilaian SET nama_kategori = ?, persentase = ?, keterangan = ? WHERE kode_kategori = ?'
            );
            foreach ($cleaned as $code => $item) {
                $stmtUp->execute([$item['nama'], $item['persentase'], $item['keterangan'], $code]);
            }
            $pdo->commit();
            set_flash('success', 'Persentase bobot kategori penilaian akademik berhasil disimpan (Total 100%).');
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            set_flash('error', 'Gagal menyimpan kategori penilaian: ' . $e->getMessage());
        }
        header('Location: kategori_penilaian.php');
        exit;
    }
}

$katData = get_kategori_penilaian($pdo);
$kategoriRows = $katData['rows'];
$weights = $katData['weights'];

require_once __DIR__ . '/includes/header.php';
?>

<div class="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 class="text-xl md:text-2xl font-bold">Kategori Penilaian Akademik</h1>
      <p class="text-xs md:text-sm text-slate-300 mt-1">Atur persentase bobot Formatif, Sumatif, PTS, dan SAS agar berjumlah tepat 100%</p>
    </div>
    <a href="penilaian_akademik.php" class="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors">
      Buka Penilaian Akademik &rarr;
    </a>
  </div>
</div>

<div class="px-4 md:px-8 -mt-4 space-y-5">
  <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
    <div class="lg:col-span-8 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Pengaturan Prosentase Nilai Akademik</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Bobot ini otomatis diterapkan pada perhitungan Nilai Akhir di Penilaian Akademik, Export Excel, dan Cetak PDF.</p>
        </div>
        <div id="total-badge" class="px-3 py-1 rounded-full text-xs font-bold tabular-nums bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
          Total: <span id="total-persen-val"><?= number_format($katData['total'], 0) ?></span>%
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2 mb-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600">
        <span class="text-xs font-semibold text-slate-600 dark:text-slate-300">Preset Cepat:</span>
        <button type="button" onclick="applyPreset(25,25,25,25)" class="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-xs font-mono hover:border-blue-500">25 / 25 / 25 / 25</button>
        <button type="button" onclick="applyPreset(30,20,25,25)" class="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-xs font-mono hover:border-blue-500">30 / 20 / 25 / 25</button>
        <button type="button" onclick="applyPreset(20,30,20,30)" class="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-xs font-mono hover:border-blue-500">20 / 30 / 20 / 30</button>
        <button type="button" onclick="applyPreset(30,30,20,20)" class="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-xs font-mono hover:border-blue-500">30 / 30 / 20 / 20</button>
      </div>

      <form method="POST" action="kategori_penilaian.php" onsubmit="return validateTotalPersen()" class="space-y-4">
        <?= csrf_field() ?>
        <input type="hidden" name="aksi" value="simpan_kategori">

        <div class="space-y-3">
          <?php foreach ($kategoriRows as $row): ?>
            <?php
              $kode = (string) $row['kode_kategori'];
              $badgeCls = match ($kode) {
                  'Formatif' => 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
                  'Sumatif'  => 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
                  'PTS'      => 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
                  default    => 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
              };
            ?>
            <div class="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-700/30 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <div class="sm:col-span-4 space-y-1">
                <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold <?= $badgeCls ?>"><?= e($kode) ?></span>
                <input type="text" name="nama_kategori[<?= e($kode) ?>]" required value="<?= e($row['nama_kategori']) ?>" class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-semibold">
              </div>
              <div class="sm:col-span-5">
                <label class="block text-[11px] text-slate-500 mb-1">Keterangan Komponen</label>
                <input type="text" name="keterangan[<?= e($kode) ?>]" value="<?= e((string) ($row['keterangan'] ?? '')) ?>" class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs">
              </div>
              <div class="sm:col-span-3">
                <label class="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Persentase (%)</label>
                <div class="relative">
                  <input type="number" step="0.5" min="0" max="100" required id="pct-<?= e($kode) ?>" name="persentase[<?= e($kode) ?>]" value="<?= e((string) (float) $row['persentase']) ?>" oninput="recalcTotalPersen()" class="pct-input w-full px-3 py-2 pr-8 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm font-mono font-bold text-right">
                  <span class="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">%</span>
                </div>
              </div>
            </div>
          <?php endforeach; ?>
        </div>

        <div id="pct-warning" class="hidden p-3 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 font-semibold">
          Total persentase harus tepat 100% sebelum disimpan.
        </div>

        <div class="flex flex-wrap gap-3">
          <button type="submit" id="btn-simpan-kat" class="flex-1 py-3 px-5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm transition-colors">
            Simpan Prosentase Kategori
          </button>
        </div>
      </form>

      <form method="POST" action="kategori_penilaian.php" class="mt-3">
        <?= csrf_field() ?>
        <input type="hidden" name="aksi" value="reset_default">
        <button type="submit" class="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors">
          Reset ke Default (25% / 25% / 25% / 25%)
        </button>
      </form>
    </div>

    <div class="lg:col-span-4 space-y-5">
      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-3">
        <h2 class="text-base font-bold text-slate-900 dark:text-white">Rumus Nilai Akhir</h2>
        <div class="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/40 text-xs text-blue-900 dark:text-blue-200 leading-relaxed space-y-2">
          <p class="font-semibold">Nilai Akhir Terbobot:</p>
          <p class="font-mono text-[11px] bg-white/80 dark:bg-slate-800/70 p-2 rounded-lg">
            Akhir = (Formatif &times; <span id="f-lbl"><?= (float) $weights['Formatif'] ?></span>% + Sumatif &times; <span id="s-lbl"><?= (float) $weights['Sumatif'] ?></span>% + PTS &times; <span id="p-lbl"><?= (float) $weights['PTS'] ?></span>% + SAS &times; <span id="a-lbl"><?= (float) $weights['SAS'] ?></span>%) / Total Bobot Terisi
          </p>
          <p>Apabila seluruh komponen sudah terisi, pembagi otomatis bernilai <strong>100%</strong>. Jika sebagian ujian belum berlangsung, sistem membagi sesuai bobot komponen yang sudah dinilai agar skala tetap 0&ndash;100.</p>
        </div>
      </div>
    </div>
  </div>
</div>

<script>
  function recalcTotalPersen() {
    const f = parseFloat(document.getElementById('pct-Formatif')?.value || '0') || 0;
    const s = parseFloat(document.getElementById('pct-Sumatif')?.value || '0') || 0;
    const p = parseFloat(document.getElementById('pct-PTS')?.value || '0') || 0;
    const a = parseFloat(document.getElementById('pct-SAS')?.value || '0') || 0;
    const total = Math.round((f + s + p + a) * 100) / 100;

    document.getElementById('total-persen-val').textContent = total;
    document.getElementById('f-lbl').textContent = f;
    document.getElementById('s-lbl').textContent = s;
    document.getElementById('p-lbl').textContent = p;
    document.getElementById('a-lbl').textContent = a;

    const badge = document.getElementById('total-badge');
    const warn = document.getElementById('pct-warning');
    const valid = Math.abs(total - 100) <= 0.01;
    badge.className = valid
      ? 'px-3 py-1 rounded-full text-xs font-bold tabular-nums bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
      : 'px-3 py-1 rounded-full text-xs font-bold tabular-nums bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300';
    warn.classList.toggle('hidden', valid);
  }

  function applyPreset(f, s, p, a) {
    document.getElementById('pct-Formatif').value = f;
    document.getElementById('pct-Sumatif').value = s;
    document.getElementById('pct-PTS').value = p;
    document.getElementById('pct-SAS').value = a;
    recalcTotalPersen();
  }

  function validateTotalPersen() {
    const f = parseFloat(document.getElementById('pct-Formatif')?.value || '0') || 0;
    const s = parseFloat(document.getElementById('pct-Sumatif')?.value || '0') || 0;
    const p = parseFloat(document.getElementById('pct-PTS')?.value || '0') || 0;
    const a = parseFloat(document.getElementById('pct-SAS')?.value || '0') || 0;
    if (Math.abs((f + s + p + a) - 100) > 0.01) {
      recalcTotalPersen();
      return false;
    }
    return true;
  }
</script>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
