<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$pageTitle = 'Jadwal Mengajar Saya';
$activeNav = 'jadwal';
$user = current_user();
$sekolah = get_pengaturan_sekolah($pdo);
$userId = (int) $user['id'];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    require_csrf('jadwal_guru.php');
    $aksi = (string) ($_POST['aksi'] ?? '');

    if ($aksi === 'simpan_jadwal_mandiri') {
        $id         = (int) ($_POST['jadwal_id'] ?? 0);
        $kelasId    = (int) ($_POST['kelas_id'] ?? 0);
        $mapelId    = (int) ($_POST['mapel_id'] ?? 0);
        $hari       = (string) ($_POST['hari'] ?? 'Senin');
        $jamMulai   = (string) ($_POST['jam_mulai'] ?? '');
        $jamSelesai = (string) ($_POST['jam_selesai'] ?? '');
        $jumlahJp   = max(1, (int) ($_POST['jumlah_jp'] ?? 2));

        if ($kelasId <= 0 || $mapelId <= 0 || $jamMulai === '' || $jamSelesai === '' || !in_array($hari, ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'], true)) {
            set_flash('error', 'Seluruh kolom jadwal wajib diisi dengan benar.');
            header('Location: jadwal_guru.php');
            exit;
        }

        if ($id > 0) {
            // Otorisasi ketat: guru hanya bisa mengedit jadwal miliknya sendiri
            $stmt = $pdo->prepare(
                'UPDATE jadwal_mengajar
                 SET kelas_id = ?, mapel_id = ?, hari = ?, jam_mulai = ?, jam_selesai = ?, jumlah_jp = ?
                 WHERE id = ? AND guru_id = ?'
            );
            $stmt->execute([$kelasId, $mapelId, $hari, $jamMulai, $jamSelesai, $jumlahJp, $id, $userId]);
            set_flash('success', 'Jadwal mengajar Anda berhasil diperbarui.');
        } else {
            $stmt = $pdo->prepare(
                'INSERT INTO jadwal_mengajar (guru_id, kelas_id, mapel_id, hari, jam_mulai, jam_selesai, jumlah_jp)
                 VALUES (?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([$userId, $kelasId, $mapelId, $hari, $jamMulai, $jamSelesai, $jumlahJp]);
            set_flash('success', 'Jadwal mengajar baru Anda berhasil ditambahkan.');
        }
        header('Location: jadwal_guru.php');
        exit;
    }

    if ($aksi === 'hapus_jadwal_mandiri') {
        $id = (int) ($_POST['jadwal_id'] ?? 0);
        $stmtCek = $pdo->prepare('SELECT COUNT(*) FROM jurnal_mengajar WHERE jadwal_id = ?');
        $stmtCek->execute([$id]);
        if ((int) $stmtCek->fetchColumn() > 0) {
            set_flash('warning', 'Jadwal tidak dapat dihapus karena sudah memiliki riwayat jurnal mengajar.');
        } else {
            $stmtDel = $pdo->prepare('DELETE FROM jadwal_mengajar WHERE id = ? AND guru_id = ?');
            $stmtDel->execute([$id, $userId]);
            set_flash('success', 'Jadwal mengajar Anda berhasil dihapus.');
        }
        header('Location: jadwal_guru.php');
        exit;
    }
}

$allKelas = $pdo->query('SELECT id, nama_kelas FROM kelas ORDER BY nama_kelas ASC')->fetchAll();
$allMapel = $pdo->query('SELECT id, nama_mapel FROM mapel ORDER BY nama_mapel ASC')->fetchAll();

$editJadwal = null;
if (isset($_GET['edit'])) {
    $stmtEd = $pdo->prepare('SELECT * FROM jadwal_mengajar WHERE id = ? AND guru_id = ? LIMIT 1');
    $stmtEd->execute([(int) $_GET['edit'], $userId]);
    $editJadwal = $stmtEd->fetch();
}

$filterHari = (string) ($_GET['hari'] ?? '');
$sqlJadwal = "SELECT jm.*, k.nama_kelas, m.nama_mapel
              FROM jadwal_mengajar jm
              INNER JOIN kelas k ON k.id = jm.kelas_id
              INNER JOIN mapel m ON m.id = jm.mapel_id
              WHERE jm.guru_id = ?";
$params = [$userId];
if ($filterHari !== '') {
    $sqlJadwal .= ' AND jm.hari = ?';
    $params[] = $filterHari;
}
$sqlJadwal .= " ORDER BY FIELD(jm.hari, 'Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'), jm.jam_mulai ASC";
$stmtJadwal = $pdo->prepare($sqlJadwal);
$stmtJadwal->execute($params);
$jadwalSaya = $stmtJadwal->fetchAll();

require_once __DIR__ . '/includes/header.php';
?>

<div class="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
  <h1 class="text-xl md:text-2xl font-bold">Jadwal Mengajar Saya</h1>
  <p class="text-xs md:text-sm text-slate-300 mt-1">Kelola dan entri jadwal mengajar Anda secara mandiri (<?= e($user['nama_lengkap']) ?>)</p>
</div>

<div class="px-4 md:px-8 -mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
  <!-- Form Entri Mandiri Jadwal Guru -->
  <div class="lg:col-span-4 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 h-fit">
    <h2 class="text-base font-bold text-slate-900 dark:text-white mb-4">
      <?= $editJadwal ? 'Edit Jadwal Saya' : 'Tambah Jadwal Mengajar Saya' ?>
    </h2>
    <form method="POST" action="jadwal_guru.php" class="space-y-3.5">
      <?= csrf_field() ?>
      <input type="hidden" name="aksi" value="simpan_jadwal_mandiri">
      <input type="hidden" name="jadwal_id" value="<?= $editJadwal ? (int) $editJadwal['id'] : 0 ?>">

      <div>
        <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Kelas</label>
        <select name="kelas_id" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm">
          <?php foreach ($allKelas as $k): ?>
            <option value="<?= (int) $k['id'] ?>" <?= ($editJadwal && (int) $editJadwal['kelas_id'] === (int) $k['id']) ? 'selected' : '' ?>>Kelas <?= e($k['nama_kelas']) ?></option>
          <?php endforeach; ?>
        </select>
      </div>

      <div>
        <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Mata Pelajaran</label>
        <select name="mapel_id" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm">
          <?php foreach ($allMapel as $m): ?>
            <option value="<?= (int) $m['id'] ?>" <?= ($editJadwal && (int) $editJadwal['mapel_id'] === (int) $m['id']) ? 'selected' : '' ?>><?= e($m['nama_mapel']) ?></option>
          <?php endforeach; ?>
        </select>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Hari</label>
          <select name="hari" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm">
            <?php foreach (['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'] as $h): ?>
              <option value="<?= $h ?>" <?= ($editJadwal['hari'] ?? 'Senin') === $h ? 'selected' : '' ?>><?= $h ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Jumlah JP</label>
          <input type="number" name="jumlah_jp" min="1" max="8" required value="<?= (int) ($editJadwal['jumlah_jp'] ?? 2) ?>" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm">
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Jam Mulai</label>
          <input type="time" name="jam_mulai" required value="<?= e($editJadwal ? format_jam($editJadwal['jam_mulai']) : '07:15') ?>" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm">
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Jam Selesai</label>
          <input type="time" name="jam_selesai" required value="<?= e($editJadwal ? format_jam($editJadwal['jam_selesai']) : '08:35') ?>" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm">
        </div>
      </div>

      <div class="flex gap-2 pt-1">
        <?php if ($editJadwal): ?>
          <a href="jadwal_guru.php" class="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200">Batal</a>
        <?php endif; ?>
        <button type="submit" class="flex-1 py-2.5 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold">
          <?= $editJadwal ? 'Perbarui Jadwal' : 'Simpan Jadwal Saya' ?>
        </button>
      </div>
    </form>
  </div>

  <!-- Daftar Jadwal Pribadi Guru -->
  <div class="lg:col-span-8 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
    <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
      <h2 class="text-base font-bold text-slate-900 dark:text-white">Daftar Jadwal Mengajar Saya (<?= count($jadwalSaya) ?>)</h2>
      <form method="GET" action="jadwal_guru.php">
        <select name="hari" onchange="this.form.submit()" class="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-xs">
          <option value="">Semua Hari</option>
          <?php foreach (['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'] as $h): ?>
            <option value="<?= $h ?>" <?= $filterHari === $h ? 'selected' : '' ?>><?= $h ?></option>
          <?php endforeach; ?>
        </select>
      </form>
    </div>

    <?php if (empty($jadwalSaya)): ?>
      <div class="py-10 text-center text-xs text-slate-500">
        Anda belum memiliki jadwal mengajar. Silakan tambahkan jadwal melalui formulir di samping.
      </div>
    <?php else: ?>
      <div class="divide-y divide-slate-100 dark:divide-slate-700">
        <?php foreach ($jadwalSaya as $jm): ?>
          <div class="py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <span class="px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-[11px] font-semibold"><?= e($jm['hari']) ?></span>
                <span class="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums"><?= format_jam($jm['jam_mulai']) ?> - <?= format_jam($jm['jam_selesai']) ?></span>
                <span class="text-xs font-bold text-slate-800 dark:text-slate-100">Kelas <?= e($jm['nama_kelas']) ?></span>
              </div>
              <div class="text-sm font-bold text-slate-900 dark:text-white mt-1"><?= e($jm['nama_mapel']) ?> &bull; <?= (int) $jm['jumlah_jp'] ?> JP</div>
            </div>
            <div class="flex items-center gap-2">
              <a href="jadwal_guru.php?edit=<?= (int) $jm['id'] ?>" class="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-xs font-semibold">Edit</a>
              <form method="POST" action="jadwal_guru.php" onsubmit="return confirm('Hapus jadwal mengajar ini?')">
                <?= csrf_field() ?>
                <input type="hidden" name="aksi" value="hapus_jadwal_mandiri">
                <input type="hidden" name="jadwal_id" value="<?= (int) $jm['id'] ?>">
                <button type="submit" class="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-300 text-xs font-semibold">Hapus</button>
              </form>
            </div>
          </div>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
  </div>
</div>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
