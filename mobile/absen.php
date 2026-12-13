<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$pageTitle = 'Absen Guru';
$activeNav = 'absen';
$user = current_user();
$sekolah = get_pengaturan_sekolah($pdo);
$userId = (int) $user['id'];
$tanggalHariIni = date('Y-m-d');

$stmtAbsen = $pdo->prepare('SELECT * FROM absensi_guru WHERE guru_id = ? AND tanggal = ? LIMIT 1');
$stmtAbsen->execute([$userId, $tanggalHariIni]);
$absenHariIni = $stmtAbsen->fetch();

$sudahMasuk  = $absenHariIni && !empty($absenHariIni['jam_masuk']);
$sudahPulang = $absenHariIni && !empty($absenHariIni['jam_pulang']);
$statusText  = $absenHariIni ? $absenHariIni['status'] : 'Belum Absen';
$jamMasukSekolah = format_jam($sekolah['jam_masuk_sekolah'] ?? '07:00:00');
$jamPulangSekolah = format_jam($sekolah['jam_pulang_sekolah'] ?? '15:00:00');
$jamMasukVal = $sudahMasuk ? format_jam($absenHariIni['jam_masuk']) : '';
$isTerlambat = $sudahMasuk && $jamMasukVal > $jamMasukSekolah;
$hariKerjaSaya = parse_hari_kerja($user['hari_kerja'] ?? null);

require_once __DIR__ . '/includes/header.php';
?>

<!-- Header Halaman -->
<div class="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 class="text-xl md:text-2xl font-bold">Absen Guru (GPS Haversine)</h1>
      <p class="text-xs md:text-sm text-slate-300 mt-1"><?= tanggal_indonesia(null, true) ?></p>
    </div>
    <div class="px-3.5 py-2 rounded-2xl bg-blue-500/20 border border-blue-400/40 text-xs font-semibold text-blue-100 tabular-nums">
      Radius GPS: <span class="font-bold text-white"><?= (int) $sekolah['radius_meter'] ?> meter</span>
    </div>
  </div>
</div>

<div class="px-4 md:px-8 -mt-4 space-y-5">
  <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
    <!-- Kartu Status Absen Hari Ini -->
    <div class="lg:col-span-5 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
      <div class="flex items-center justify-between mb-4">
        <h2 class="text-sm font-bold text-slate-900 dark:text-white">Status Absen Hari Ini</h2>
        <div class="flex items-center gap-1.5">
          <?php if ($sudahMasuk): ?>
            <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold <?= $isTerlambat ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' ?>">
              <?= $isTerlambat ? 'Terlambat' : 'Tepat Waktu' ?>
            </span>
          <?php endif; ?>
          <span id="badge-status-absen" class="px-3 py-1 rounded-full text-xs font-semibold <?= badge_status_absen($statusText) ?>">
            <?= e($statusText) ?>
          </span>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-100 dark:border-slate-700">
          <div class="text-xs text-slate-500 dark:text-slate-400">Jam Masuk</div>
          <div id="text-jam-masuk" class="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            <?= $sudahMasuk ? $jamMasukVal : '--:--' ?>
          </div>
          <div class="text-[11px] text-slate-400 mt-1 tabular-nums">Jadwal: <?= e($jamMasukSekolah) ?> WIB</div>
        </div>
        <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-100 dark:border-slate-700">
          <div class="text-xs text-slate-500 dark:text-slate-400">Jam Pulang</div>
          <div id="text-jam-pulang" class="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            <?= $sudahPulang ? format_jam($absenHariIni['jam_pulang']) : '--:--' ?>
          </div>
          <div class="text-[11px] text-slate-400 mt-1 tabular-nums">Jadwal: <?= e($jamPulangSekolah) ?> WIB</div>
        </div>
      </div>

      <div class="mt-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-100 dark:border-slate-700 text-xs">
        <div class="text-slate-500 dark:text-slate-400 mb-1">Hari Kerja Mingguan Saya:</div>
        <div class="flex flex-wrap gap-1.5">
          <?php foreach ($hariKerjaSaya as $hk): ?>
            <span class="px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-semibold text-[11px]"><?= e($hk) ?></span>
          <?php endforeach; ?>
        </div>
      </div>

      <?php if ($absenHariIni && !empty($absenHariIni['keterangan'])): ?>
        <div class="mt-3 p-3 rounded-xl bg-blue-50 dark:bg-blue-900/20 text-xs text-blue-800 dark:text-blue-200">
          Keterangan: <?= e($absenHariIni['keterangan']) ?>
        </div>
      <?php endif; ?>

      <div class="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
        <span>Waktu Server</span>
        <span id="absen-clock" class="font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums"><?= date('H:i:s') ?> WIB</span>
      </div>
    </div>

    <!-- Kartu Validasi Lokasi & Radius GPS -->
    <div class="lg:col-span-7 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
      <div class="flex items-start justify-between gap-3 mb-4">
        <div>
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Validasi Lokasi &amp; Radius GPS</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Absensi hanya diizinkan di dalam radius lokasi sekolah (Rumus Haversine).</p>
        </div>
        <div class="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </div>
      </div>

      <!-- Info Lokasi Sekolah Terdaftar & Radius GPS -->
      <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600 space-y-2.5 mb-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-sm font-bold text-slate-900 dark:text-white"><?= e($sekolah['nama_sekolah']) ?></span>
          <span class="px-3 py-1 rounded-full text-xs font-bold bg-blue-600 text-white tabular-nums">
            Batas Radius GPS: <?= (int) $sekolah['radius_meter'] ?> meter
          </span>
        </div>
        <p class="text-xs text-slate-600 dark:text-slate-300"><?= e($sekolah['alamat']) ?></p>
        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
          <span>Titik Acuan: <?= e((string) $sekolah['latitude']) ?>, <?= e((string) $sekolah['longitude']) ?></span>
          <span>Jam Sekolah: <?= e($jamMasukSekolah) ?> - <?= e($jamPulangSekolah) ?> WIB</span>
        </div>
      </div>

      <!-- Indikator Jarak & Cek Radius GPS Real-Time -->
      <div class="p-4 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800/60 space-y-3 mb-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="text-xs font-bold text-slate-800 dark:text-slate-100">Monitor Jarak &amp; Radius GPS</div>
            <div id="radius-live-text" class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Klik "Cek Jarak GPS" untuk mengetahui posisi Anda terhadap radius <?= (int) $sekolah['radius_meter'] ?>m.</div>
          </div>
          <div class="flex items-center gap-2">
            <span id="radius-live-badge" class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">Belum dicek</span>
            <button type="button" onclick="cekJarakSekarang()" class="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors">
              Cek Jarak GPS
            </button>
          </div>
        </div>
        <div>
          <div class="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1 tabular-nums">
            <span id="radius-distance-label">Jarak terukur: -</span>
            <span>Maksimal: <?= (int) $sekolah['radius_meter'] ?> m</span>
          </div>
          <div class="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div id="radius-gauge-bar" class="h-full rounded-full bg-blue-500 transition-all duration-300" style="width: 0%"></div>
          </div>
        </div>
      </div>

      <!-- Mode Simulasi Untuk Pengujian Desktop -->
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/40">
        <div class="text-xs text-amber-800 dark:text-amber-200">
          <strong>Pengujian Desktop?</strong> Aktifkan simulasi koordinat di dalam radius sekolah jika perangkat tidak memiliki GPS akurat.
        </div>
        <label class="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-amber-900 dark:text-amber-100 shrink-0">
          <input type="checkbox" id="toggle-simulasi" onchange="onToggleSimulasi()" class="w-4 h-4 rounded border-amber-400 text-blue-600 focus:ring-blue-500">
          <span>Mode Simulasi Lokasi dalam Radius</span>
        </label>
      </div>

      <!-- Area Pesan Status GPS / Haversine -->
      <div id="gps-feedback" class="hidden mb-4 p-3.5 rounded-xl text-xs font-medium"></div>

      <!-- Tombol Absen Utama -->
      <?php if (!$sudahMasuk): ?>
        <button type="button" id="btn-absen" data-aksi="masuk" onclick="jalankanAbsen('masuk')" class="w-full py-3.5 px-5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm shadow-sm transition-colors flex items-center justify-center gap-2">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <span id="btn-absen-text">Absen Masuk</span>
        </button>
      <?php elseif (!$sudahPulang): ?>
        <button type="button" id="btn-absen" data-aksi="pulang" onclick="jalankanAbsen('pulang')" class="w-full py-3.5 px-5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm shadow-sm transition-colors flex items-center justify-center gap-2">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
          <span id="btn-absen-text">Absen Pulang</span>
        </button>
      <?php else: ?>
        <button type="button" disabled class="w-full py-3.5 px-5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 font-semibold text-sm cursor-not-allowed">
          Absen Masuk &amp; Pulang Hari Ini Sudah Lengkap
        </button>
      <?php endif; ?>
    </div>
  </div>
</div>

<script>
  const SCHOOL_LAT = <?= json_encode((float) $sekolah['latitude']) ?>;
  const SCHOOL_LNG = <?= json_encode((float) $sekolah['longitude']) ?>;
  const RADIUS_MAX = <?= json_encode((int) $sekolah['radius_meter']) ?>;
  const CSRF_TOKEN = <?= json_encode(csrf_token()) ?>;

  setInterval(() => {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const el = document.getElementById('absen-clock');
    if (el) el.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())} WIB`;
  }, 1000);

  function haversineMeter(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  function showFeedback(type, message) {
    const box = document.getElementById('gps-feedback');
    box.className = 'mb-4 p-3.5 rounded-xl text-xs font-medium border ';
    if (type === 'success') {
      box.className += 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200';
    } else if (type === 'info') {
      box.className += 'bg-blue-50 dark:bg-blue-900/30 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200';
    } else {
      box.className += 'bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200';
    }
    box.textContent = message;
    box.classList.remove('hidden');
  }

  async function kirimAbsenKeServer(aksi, lat, lng) {
    const btn = document.getElementById('btn-absen');
    const btnText = document.getElementById('btn-absen-text');
    try {
      const resp = await fetch('api/proses_absen.php', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': CSRF_TOKEN
        },
        body: JSON.stringify({
          csrf_token: CSRF_TOKEN,
          aksi: aksi,
          latitude: lat,
          longitude: lng
        })
      });
      const res = await resp.json();
      if (!resp.ok || res.status !== 'success') {
        showFeedback('error', res.message || 'Gagal mencatat absensi.');
        if (btn) btn.disabled = false;
        if (btnText) btnText.textContent = aksi === 'masuk' ? 'Absen Masuk' : 'Absen Pulang';
        return;
      }

      showFeedback('success', res.message);
      setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      showFeedback('error', 'Terjadi gangguan jaringan saat mengirim data absensi.');
      if (btn) btn.disabled = false;
      if (btnText) btnText.textContent = aksi === 'masuk' ? 'Absen Masuk' : 'Absen Pulang';
    }
  }

  function updateRadiusGauge(jarak) {
    const bar = document.getElementById('radius-gauge-bar');
    const badge = document.getElementById('radius-live-badge');
    const liveText = document.getElementById('radius-live-text');
    const distLabel = document.getElementById('radius-distance-label');
    if (!bar || !badge || !liveText || !distLabel) return;

    const within = jarak <= RADIUS_MAX;
    const pct = RADIUS_MAX > 0 ? Math.min(100, Math.round((jarak / RADIUS_MAX) * 100)) : 100;
    bar.style.width = `${pct}%`;
    bar.className = `h-full rounded-full transition-all duration-300 ${within ? 'bg-emerald-500' : 'bg-red-500'}`;
    distLabel.textContent = `Jarak terukur: ${jarak.toFixed(1)} meter`;

    if (within) {
      badge.className = 'px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300';
      badge.textContent = 'Dalam Radius (Siap Absen)';
      liveText.textContent = `Posisi valid: ${jarak.toFixed(1)} meter dari titik sekolah (batas ${RADIUS_MAX} meter).`;
    } else {
      badge.className = 'px-2.5 py-1 rounded-full text-[11px] font-semibold bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300';
      badge.textContent = 'Di Luar Radius';
      liveText.textContent = `Posisi di luar batas: ${jarak.toFixed(1)} meter > ${RADIUS_MAX} meter.`;
    }
  }

  function onToggleSimulasi() {
    const simulasi = document.getElementById('toggle-simulasi').checked;
    if (simulasi) {
      const simLat = SCHOOL_LAT + 0.0001;
      const simLng = SCHOOL_LNG + 0.0001;
      const jarak = haversineMeter(simLat, simLng, SCHOOL_LAT, SCHOOL_LNG);
      updateRadiusGauge(jarak);
    }
  }

  function cekJarakSekarang() {
    const simulasi = document.getElementById('toggle-simulasi').checked;
    if (simulasi) {
      const simLat = SCHOOL_LAT + 0.0001;
      const simLng = SCHOOL_LNG + 0.0001;
      const jarak = haversineMeter(simLat, simLng, SCHOOL_LAT, SCHOOL_LNG);
      updateRadiusGauge(jarak);
      return;
    }
    const liveText = document.getElementById('radius-live-text');
    if (!navigator.geolocation) {
      if (liveText) liveText.textContent = 'Browser tidak mendukung GPS. Aktifkan Mode Simulasi untuk pengujian desktop.';
      return;
    }
    if (liveText) liveText.textContent = 'Membaca koordinat GPS perangkat...';
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const jarak = haversineMeter(position.coords.latitude, position.coords.longitude, SCHOOL_LAT, SCHOOL_LNG);
        updateRadiusGauge(jarak);
      },
      () => {
        if (liveText) liveText.textContent = 'Gagal mengakses GPS. Izinkan akses lokasi atau aktifkan Mode Simulasi.';
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function jalankanAbsen(aksi) {
    const btn = document.getElementById('btn-absen');
    const btnText = document.getElementById('btn-absen-text');
    const simulasi = document.getElementById('toggle-simulasi').checked;

    if (btn) btn.disabled = true;
    if (btnText) btnText.textContent = 'Mengambil lokasi...';
    showFeedback('info', 'Mengambil lokasi GPS perangkat dan menghitung jarak Haversine...');

    if (simulasi) {
      // Koordinat simulasi ±15 meter dari titik sekolah
      const simLat = SCHOOL_LAT + 0.0001;
      const simLng = SCHOOL_LNG + 0.0001;
      const jarak = haversineMeter(simLat, simLng, SCHOOL_LAT, SCHOOL_LNG);
      updateRadiusGauge(jarak);
      if (jarak > RADIUS_MAX) {
        showFeedback('error', `Simulasi di luar radius (${jarak.toFixed(1)} m > ${RADIUS_MAX} m).`);
        if (btn) btn.disabled = false;
        if (btnText) btnText.textContent = aksi === 'masuk' ? 'Absen Masuk' : 'Absen Pulang';
        return;
      }
      kirimAbsenKeServer(aksi, simLat, simLng);
      return;
    }

    if (!navigator.geolocation) {
      showFeedback('error', 'Browser Anda tidak mendukung Geolocation GPS. Gunakan Mode Simulasi untuk pengujian desktop.');
      if (btn) btn.disabled = false;
      if (btnText) btnText.textContent = aksi === 'masuk' ? 'Absen Masuk' : 'Absen Pulang';
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const userLat = position.coords.latitude;
        const userLng = position.coords.longitude;
        const jarak = haversineMeter(userLat, userLng, SCHOOL_LAT, SCHOOL_LNG);
        updateRadiusGauge(jarak);

        if (jarak > RADIUS_MAX) {
          showFeedback(
            'error',
            `Di luar radius sekolah! Jarak Anda ${jarak.toFixed(1)} meter, sedangkan batas maksimal adalah ${RADIUS_MAX} meter.`
          );
          if (btn) btn.disabled = false;
          if (btnText) btnText.textContent = aksi === 'masuk' ? 'Absen Masuk' : 'Absen Pulang';
          return;
        }

        showFeedback('info', `Lokasi terverifikasi (${jarak.toFixed(1)} m dari sekolah). Menyimpan absensi...`);
        kirimAbsenKeServer(aksi, userLat, userLng);
      },
      (error) => {
        let msg = 'Gagal mengambil lokasi GPS.';
        if (error.code === error.PERMISSION_DENIED) {
          msg = 'Izin lokasi GPS ditolak browser. Izinkan akses lokasi atau aktifkan Mode Simulasi untuk pengujian.';
        } else if (error.code === error.TIMEOUT) {
          msg = 'Waktu pengambilan GPS habis. Pastikan sinyal GPS aktif atau coba lagi.';
        }
        showFeedback('error', msg);
        if (btn) btn.disabled = false;
        if (btnText) btnText.textContent = aksi === 'masuk' ? 'Absen Masuk' : 'Absen Pulang';
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }
</script>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
