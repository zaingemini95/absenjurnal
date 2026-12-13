<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$pageTitle = 'Profil Pengguna';
$activeNav = 'profil';
$user = current_user();
$sekolah = get_pengaturan_sekolah($pdo);
$userId = (int) $user['id'];
$activeTab = ($_GET['tab'] ?? 'biodata') === 'password' ? 'password' : 'biodata';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    require_csrf('profil.php');
    $aksi = (string) ($_POST['aksi'] ?? '');

    if ($aksi === 'update_biodata') {
        $namaLengkap = trim((string) ($_POST['nama_lengkap'] ?? ''));
        $jenisKelamin = (string) ($_POST['jenis_kelamin'] ?? 'L');
        $jabatan = trim((string) ($_POST['jabatan'] ?? ''));
        $alamat = trim((string) ($_POST['alamat'] ?? ''));

        if ($namaLengkap === '' || $jabatan === '' || !in_array($jenisKelamin, ['L', 'P'], true)) {
            set_flash('error', 'Nama lengkap, jenis kelamin, dan jabatan wajib diisi dengan benar.');
            header('Location: profil.php?tab=biodata');
            exit;
        }

        // No. HP sengaja tidak diupdate karena bersifat readonly identitas login
        $stmt = $pdo->prepare('UPDATE users SET nama_lengkap = ?, jenis_kelamin = ?, jabatan = ?, alamat = ? WHERE id = ?');
        $stmt->execute([$namaLengkap, $jenisKelamin, $jabatan, $alamat, $userId]);
        refresh_session_user($pdo);

        set_flash('success', 'Biodata profil Anda berhasil diperbarui.');
        header('Location: profil.php?tab=biodata');
        exit;
    }

    if ($aksi === 'ganti_password') {
        $passwordLama = (string) ($_POST['password_lama'] ?? '');
        $passwordBaru = (string) ($_POST['password_baru'] ?? '');
        $konfirmasi   = (string) ($_POST['konfirmasi_password'] ?? '');

        if ($passwordLama === '' || $passwordBaru === '' || $konfirmasi === '') {
            set_flash('error', 'Seluruh kolom password wajib diisi.');
            header('Location: profil.php?tab=password');
            exit;
        }

        if (strlen($passwordBaru) < 6) {
            set_flash('error', 'Password baru minimal harus terdiri dari 6 karakter.');
            header('Location: profil.php?tab=password');
            exit;
        }

        if ($passwordBaru !== $konfirmasi) {
            set_flash('error', 'Konfirmasi password baru tidak cocok.');
            header('Location: profil.php?tab=password');
            exit;
        }

        $stmtPw = $pdo->prepare('SELECT password FROM users WHERE id = ? LIMIT 1');
        $stmtPw->execute([$userId]);
        $rowPw = $stmtPw->fetch();

        if (!$rowPw || !password_verify($passwordLama, $rowPw['password'])) {
            set_flash('error', 'Password lama yang Anda masukkan tidak sesuai.');
            header('Location: profil.php?tab=password');
            exit;
        }

        $newHash = password_hash($passwordBaru, PASSWORD_BCRYPT);
        $stmtUpPw = $pdo->prepare('UPDATE users SET password = ? WHERE id = ?');
        $stmtUpPw->execute([$newHash, $userId]);

        set_flash('success', 'Password Anda berhasil diperbarui.');
        header('Location: profil.php?tab=password');
        exit;
    }
}

$user = current_user();
$inisial = inisial_nama($user['nama_lengkap']);

require_once __DIR__ . '/includes/header.php';
?>

<!-- Header Profil -->
<div class="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
  <div class="flex items-center gap-4">
    <div class="w-16 h-16 rounded-full bg-blue-500 border-2 border-blue-300/40 flex items-center justify-center text-white font-bold text-xl shrink-0">
      <?= e($inisial) ?>
    </div>
    <div class="min-w-0">
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-lg md:text-2xl font-bold truncate"><?= e($user['nama_lengkap']) ?></h1>
        <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold <?= is_admin() ? 'bg-amber-400/20 text-amber-200 border border-amber-300/30' : 'bg-blue-400/20 text-blue-200 border border-blue-300/30' ?>">
          <?= is_admin() ? 'Administrator' : 'Guru' ?>
        </span>
      </div>
      <p class="text-xs md:text-sm text-slate-300 mt-1">
        NIP: <span class="font-mono"><?= e($user['nip']) ?></span> &bull; <?= e($user['jabatan']) ?>
      </p>
    </div>
  </div>
</div>

<div class="px-4 md:px-8 -mt-4 space-y-5 max-w-3xl">
  <!-- Tab Switch Biodata, Password, Tema -->
  <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-1.5 grid grid-cols-3 gap-1.5">
    <button type="button" onclick="switchProfilTab('biodata')" id="tab-btn-biodata" class="py-2.5 px-3 rounded-xl text-xs md:text-sm font-semibold transition-colors whitespace-nowrap <?= $activeTab === 'biodata' ? 'bg-[#1E293B] dark:bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700' ?>">
      Biodata
    </button>
    <button type="button" onclick="switchProfilTab('password')" id="tab-btn-password" class="py-2.5 px-3 rounded-xl text-xs md:text-sm font-semibold transition-colors whitespace-nowrap <?= $activeTab === 'password' ? 'bg-[#1E293B] dark:bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700' ?>">
      Password
    </button>
    <button type="button" onclick="switchProfilTab('tema')" id="tab-btn-tema" class="py-2.5 px-3 rounded-xl text-xs md:text-sm font-semibold transition-colors whitespace-nowrap text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700">
      Tema Tampilan
    </button>
  </div>

  <!-- Tab 1: Form Edit Biodata -->
  <div id="panel-biodata" class="<?= $activeTab === 'biodata' ? '' : 'hidden' ?> bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6 space-y-5">
    <form method="POST" action="profil.php?tab=biodata" class="space-y-4">
      <?= csrf_field() ?>
      <input type="hidden" name="aksi" value="update_biodata">

      <div>
        <label for="nama_lengkap" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Nama Lengkap (dengan gelar)</label>
        <input type="text" id="nama_lengkap" name="nama_lengkap" required value="<?= e($user['nama_lengkap']) ?>" class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
      </div>

      <div>
        <label for="no_hp" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">No. Telepon (tidak dapat diubah)</label>
        <input type="text" id="no_hp" value="<?= e($user['no_hp']) ?>" readonly class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-200 dark:bg-slate-700 text-sm text-slate-500 dark:text-slate-400 font-mono cursor-not-allowed">
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label for="jenis_kelamin" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Jenis Kelamin</label>
          <select id="jenis_kelamin" name="jenis_kelamin" class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
            <option value="L" <?= $user['jenis_kelamin'] === 'L' ? 'selected' : '' ?>>Laki-laki</option>
            <option value="P" <?= $user['jenis_kelamin'] === 'P' ? 'selected' : '' ?>>Perempuan</option>
          </select>
        </div>

        <div>
          <label for="jabatan" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Jabatan</label>
          <input type="text" id="jabatan" name="jabatan" required value="<?= e($user['jabatan']) ?>" class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
        </div>
      </div>

      <div>
        <label for="alamat" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Alamat</label>
        <textarea id="alamat" name="alamat" rows="3" class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"><?= e($user['alamat'] ?? '') ?></textarea>
      </div>

      <button type="submit" class="w-full py-3 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm transition-colors">
        Simpan Biodata
      </button>
    </form>

    <div class="pt-4 border-t border-slate-100 dark:border-slate-700">
      <a href="../logout.php" class="block w-full py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm text-center transition-colors">
        Logout
      </a>
    </div>
  </div>

  <!-- Tab 2: Form Ganti Password -->
  <div id="panel-password" class="<?= $activeTab === 'password' ? '' : 'hidden' ?> bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6">
    <form method="POST" action="profil.php?tab=password" class="space-y-4">
      <?= csrf_field() ?>
      <input type="hidden" name="aksi" value="ganti_password">

      <div>
        <label for="password_lama" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Password Lama</label>
        <input type="password" id="password_lama" name="password_lama" required class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
      </div>

      <div>
        <label for="password_baru" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Password Baru (minimal 6 karakter)</label>
        <input type="password" id="password_baru" name="password_baru" required minlength="6" class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
      </div>

      <div>
        <label for="konfirmasi_password" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Konfirmasi Password Baru</label>
        <input type="password" id="konfirmasi_password" name="konfirmasi_password" required minlength="6" class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
      </div>

      <button type="submit" class="w-full py-3 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm transition-colors">
        Simpan Password Baru
      </button>
    </form>
  </div>

  <!-- Tab 3: Tema & Tampilan -->
  <div id="panel-tema" class="hidden bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6">
    <div id="profil-theme-picker"></div>
  </div>
</div>

<script>
  function switchProfilTab(tab) {
    const bioPanel = document.getElementById('panel-biodata');
    const pwPanel = document.getElementById('panel-password');
    const temaPanel = document.getElementById('panel-tema');
    const bioBtn = document.getElementById('tab-btn-biodata');
    const pwBtn = document.getElementById('tab-btn-password');
    const temaBtn = document.getElementById('tab-btn-tema');

    const activeCls = 'py-2.5 px-3 rounded-xl text-xs md:text-sm font-semibold transition-colors whitespace-nowrap bg-[#1E293B] dark:bg-blue-600 text-white';
    const inactiveCls = 'py-2.5 px-3 rounded-xl text-xs md:text-sm font-semibold transition-colors whitespace-nowrap text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700';

    bioPanel.classList.add('hidden');
    pwPanel.classList.add('hidden');
    temaPanel.classList.add('hidden');
    bioBtn.className = inactiveCls;
    pwBtn.className = inactiveCls;
    temaBtn.className = inactiveCls;

    if (tab === 'password') {
      pwPanel.classList.remove('hidden');
      pwBtn.className = activeCls;
    } else if (tab === 'tema') {
      temaPanel.classList.remove('hidden');
      temaBtn.className = activeCls;
      if (typeof syncThemeUI === 'function') syncThemeUI();
    } else {
      bioPanel.classList.remove('hidden');
      bioBtn.className = activeCls;
    }
  }
</script>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
