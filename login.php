<?php
declare(strict_types=1);
require_once __DIR__ . '/config/koneksi.php';

if (is_logged_in()) {
    header('Location: mobile/index.php');
    exit;
}

$sekolah = get_pengaturan_sekolah($pdo);
$error = '';
$identitas = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    require_csrf('login.php');
    $identitas = trim((string) ($_POST['identitas'] ?? ''));
    $password  = (string) ($_POST['password'] ?? '');

    if ($identitas === '' || $password === '') {
        $error = 'Mohon masukkan No. HP atau NIP beserta password Anda.';
    } else {
        $stmt = $pdo->prepare(
            'SELECT id, role, nip, nama_lengkap, no_hp, password, jenis_kelamin, jabatan, alamat, status_aktif
             FROM users
             WHERE no_hp = :hp OR nip = :nip
             LIMIT 1'
        );
        $stmt->execute([':hp' => $identitas, ':nip' => $identitas]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password'])) {
            $error = 'No. HP / NIP atau password yang Anda masukkan salah.';
        } elseif ((int) $user['status_aktif'] !== 1) {
            $error = 'Akun Anda berstatus non-aktif. Hubungi Administrator sekolah.';
        } else {
            session_regenerate_id(true);
            unset($user['password']);
            $_SESSION['user'] = $user;
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
            set_flash('success', 'Selamat datang kembali, ' . $user['nama_lengkap'] . '.');
            header('Location: mobile/index.php');
            exit;
        }
    }
}
?>
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Login — <?= e($sekolah['nama_sekolah']) ?></title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <?php require_once __DIR__ . '/config/theme_styles.php'; ?>
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          fontFamily: {
            sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
            mono: ['"JetBrains Mono"', 'monospace'],
          }
        }
      }
    };
  </script>
</head>
<body class="app-canvas text-slate-900 dark:text-slate-100 min-h-screen flex items-center justify-center p-4 md:p-8 transition-colors">

  <div class="w-full max-w-5xl bg-white dark:bg-slate-800 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden grid grid-cols-1 md:grid-cols-12">
    <!-- Panel Informasi Sekolah (Navy Gelap) -->
    <div class="md:col-span-5 bg-[#1E293B] text-white p-7 md:p-10 flex flex-col justify-between">
      <div>
        <div class="flex items-center justify-between gap-4 mb-8">
          <div class="w-11 h-11 rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-300">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="openLoginThemeModal()" class="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-slate-100 flex items-center gap-1.5 transition-colors">
              <span>Tema</span>
            </button>
            <button type="button" onclick="toggleThemeLogin()" class="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-slate-100 flex items-center gap-1.5 transition-colors">
              <span id="login-theme-label">Mode Gelap</span>
            </button>
          </div>
        </div>

        <h1 class="text-2xl md:text-3xl font-bold tracking-tight leading-snug mb-3">
          Sistem Informasi Absensi Guru &amp; Jurnal Mengajar
        </h1>
        <p class="text-slate-300 text-sm leading-relaxed mb-6">
          <?= e($sekolah['nama_sekolah']) ?> &middot; <?= e($sekolah['alamat']) ?>
        </p>

        <div class="space-y-3 border-t border-slate-700/80 pt-6 text-sm text-slate-300">
          <div class="flex items-start gap-3">
            <svg class="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <span>Absensi GPS tervalidasi koordinat dan radius sekolah (<span class="font-mono text-white"><?= (int) $sekolah['radius_meter'] ?>m</span>) tanpa QR Code.</span>
          </div>
          <div class="flex items-start gap-3">
            <svg class="w-5 h-5 text-blue-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>Pengisian Jurnal Mengajar dan Absensi Siswa menyatu dalam satu formulir terpadu.</span>
          </div>
          <div class="flex items-start gap-3">
            <svg class="w-5 h-5 text-amber-400 shrink-0 mt-0.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            <span>Pembagian hak akses Multi-User (Administrator &amp; Guru) dalam 1 database.</span>
          </div>
        </div>
      </div>

      <div class="mt-8 pt-4 border-t border-slate-700/70 text-xs text-slate-400">
        <?= tanggal_indonesia(null, true) ?>
      </div>
    </div>

    <!-- Form Login -->
    <div class="md:col-span-7 p-7 md:p-10 flex flex-col justify-center">
      <div class="mb-7">
        <h2 class="text-xl md:text-2xl font-bold text-slate-900 dark:text-white">Masuk ke Akun Anda</h2>
        <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">Gunakan No. HP atau NIP yang terdaftar di sistem sekolah.</p>
      </div>

      <?php if ($error !== ''): ?>
        <div class="mb-5 p-4 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm flex items-start gap-3">
          <svg class="w-5 h-5 shrink-0 mt-0.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span><?= e($error) ?></span>
        </div>
      <?php endif; ?>

      <form method="POST" action="login.php" class="space-y-5">
        <?= csrf_field() ?>

        <div>
          <label for="identitas" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            No. HP atau NIP
          </label>
          <input
            type="text"
            id="identitas"
            name="identitas"
            value="<?= e($identitas) ?>"
            required
            autocomplete="username"
            placeholder="Contoh: 081234567890 atau NIP"
            class="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/60 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
          >
        </div>

        <div>
          <label for="password" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Password
          </label>
          <div class="relative">
            <input
              type="password"
              id="password"
              name="password"
              required
              autocomplete="current-password"
              placeholder="Masukkan password Anda"
              class="w-full px-4 py-3 pr-12 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/60 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
            >
            <button type="button" onclick="togglePasswordVisibility()" class="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200" aria-label="Tampilkan password">
              <svg id="eye-icon" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            </button>
          </div>
        </div>

        <button type="submit" class="w-full py-3.5 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm shadow-sm transition-colors flex items-center justify-center gap-2">
          <span>Masuk Aplikasi</span>
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
          </svg>
        </button>
      </form>

      <!-- Bantuan Akun Demo -->
      <div class="mt-7 pt-5 border-t border-slate-100 dark:border-slate-700">
        <p class="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">Akses Cepat Akun Demo (Password: <span class="font-mono text-slate-700 dark:text-slate-200">123456</span>)</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button type="button" onclick="fillDemo('081110001001', '123456')" class="text-left p-3 rounded-xl border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors">
            <div class="text-xs font-semibold text-slate-800 dark:text-white">Administrator</div>
            <div class="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">081110001001</div>
          </button>
          <button type="button" onclick="fillDemo('081234567890', '123456')" class="text-left p-3 rounded-xl border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors">
            <div class="text-xs font-semibold text-slate-800 dark:text-white">Guru (Siti Aminah)</div>
            <div class="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">081234567890</div>
          </button>
        </div>
      </div>
    </div>
  </div>

  <div id="login-theme-modal" class="fixed inset-0 z-50 hidden bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4" onclick="closeLoginThemeModal()">
    <div class="bg-white dark:bg-slate-800 rounded-3xl max-w-2xl w-full max-h-[88vh] flex flex-col border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden" onclick="event.stopPropagation()">
      <div class="bg-[#1E293B] text-white px-6 py-4 flex items-center justify-between gap-3 shrink-0">
        <div>
          <h2 class="text-base font-bold">Tema &amp; Tampilan Aplikasi</h2>
          <p class="text-xs text-slate-300">Pilih palet warna dan mode kecerahan</p>
        </div>
        <button type="button" onclick="closeLoginThemeModal()" class="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold">Tutup</button>
      </div>
      <div id="login-theme-grid" class="p-5 md:p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3"></div>
    </div>
  </div>

  <script>
    var LOGIN_THEMES = [
      { id: 'navy', name: 'Navy Klasik', desc: 'Biru dongker formal dengan aksen biru cerah', chrome: '#1E293B', accent: '#2563EB', canvasLight: '#F1F5F9', canvasDark: '#0F172A' },
      { id: 'ocean', name: 'Biru Samudra', desc: 'Nuansa biru laut dalam yang segar', chrome: '#0C4A6E', accent: '#0284C7', canvasLight: '#EFF6FF', canvasDark: '#081421' },
      { id: 'emerald', name: 'Zamrud Sekolah', desc: 'Hijau zamrud sejuk lingkungan pendidikan', chrome: '#064E3B', accent: '#059669', canvasLight: '#ECFDF5', canvasDark: '#051711' },
      { id: 'teal', name: 'Teal Modern', desc: 'Toska elegan kontras bersih', chrome: '#134E4A', accent: '#0D9488', canvasLight: '#F0FDFA', canvasDark: '#061717' },
      { id: 'indigo', name: 'Indigo Akademik', desc: 'Biru nila akademis yang fokus', chrome: '#1E1B4B', accent: '#4F46E5', canvasLight: '#EEF2FF', canvasDark: '#0B0A1E' },
      { id: 'violet', name: 'Violet Kreatif', desc: 'Ungu tua modern dengan aksen tegas', chrome: '#3B0764', accent: '#7C3AED', canvasLight: '#F5F3FF', canvasDark: '#120822' },
      { id: 'amber', name: 'Terakota Hangat', desc: 'Kertas hangat dengan aksen keemasan', chrome: '#451A03', accent: '#B45309', canvasLight: '#FAF6EE', canvasDark: '#170E07' },
      { id: 'rose', name: 'Marun Nusantara', desc: 'Merah marun berkarakter tegas', chrome: '#4C0519', accent: '#E11D48', canvasLight: '#FFF1F2', canvasDark: '#1A080E' },
      { id: 'forest', name: 'Hutan Pinus', desc: 'Hijau daun alami yang nyaman', chrome: '#143322', accent: '#15803D', canvasLight: '#F2FBF4', canvasDark: '#07160D' },
      { id: 'graphite', name: 'Grafit Minimalis', desc: 'Monokrom arang netral minimalis', chrome: '#18181B', accent: '#3F3F46', canvasLight: '#F4F4F5', canvasDark: '#101012' }
    ];

    function fillDemo(id, pw) {
      document.getElementById('identitas').value = id;
      document.getElementById('password').value = pw;
    }

    function togglePasswordVisibility() {
      const input = document.getElementById('password');
      input.type = input.type === 'password' ? 'text' : 'password';
    }

    function syncLoginThemeLabel() {
      const isDark = document.documentElement.classList.contains('dark');
      const activeId = localStorage.getItem('color_theme') || 'navy';
      document.documentElement.setAttribute('data-color-theme', activeId);
      const label = document.getElementById('login-theme-label');
      if (label) {
        label.textContent = isDark ? 'Mode Terang' : 'Mode Gelap';
      }
      const grid = document.getElementById('login-theme-grid');
      if (grid) {
        grid.innerHTML = LOGIN_THEMES.map(function (t) {
          const sel = t.id === activeId;
          return '<button type="button" onclick="selectLoginColorTheme(\'' + t.id + '\')" class="text-left p-3.5 rounded-2xl border flex items-center gap-3 transition-all ' + (sel ? 'border-blue-600 dark:border-blue-400 ring-2 ring-blue-500/20' : 'border-slate-200 dark:border-slate-700') + '">' +
            '<span class="w-10 h-10 rounded-xl shrink-0 border border-slate-200/70 flex items-center justify-center text-white text-xs font-bold" style="background-color:' + t.chrome + '">' + (sel ? '&#10003;' : '') + '</span>' +
            '<div class="min-w-0 flex-1"><div class="text-sm font-bold text-slate-900 dark:text-white">' + t.name + '</div><div class="text-xs text-slate-500 dark:text-slate-400">' + t.desc + '</div></div>' +
            '<span class="w-4 h-4 rounded-full shrink-0" style="background-color:' + t.accent + '"></span>' +
          '</button>';
        }).join('');
      }
    }

    function selectLoginColorTheme(id) {
      localStorage.setItem('color_theme', id);
      syncLoginThemeLabel();
    }

    function openLoginThemeModal() {
      syncLoginThemeLabel();
      document.getElementById('login-theme-modal').classList.remove('hidden');
    }

    function closeLoginThemeModal() {
      document.getElementById('login-theme-modal').classList.add('hidden');
    }

    function toggleThemeLogin() {
      const isDark = document.documentElement.classList.toggle('dark');
      localStorage.setItem('theme', isDark ? 'dark' : 'light');
      syncLoginThemeLabel();
    }

    syncLoginThemeLabel();
  </script>
</body>
</html>
