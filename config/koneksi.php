<?php
declare(strict_types=1);

date_default_timezone_set('Asia/Jakarta');

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

// Konfigurasi Koneksi Database MySQL
define('DB_HOST', getenv('DB_HOST') ?: '127.0.0.1');
define('DB_NAME', getenv('DB_NAME') ?: 'absensi_jurnal_db');
define('DB_USER', getenv('DB_USER') ?: 'root');
define('DB_PASS', getenv('DB_PASS') ?: '');
define('DB_CHARSET', 'utf8mb4');

try {
    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=%s', DB_HOST, DB_NAME, DB_CHARSET);
    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
} catch (PDOException $e) {
    http_response_code(500);
    die('Koneksi database gagal: ' . htmlspecialchars($e->getMessage(), ENT_QUOTES, 'UTF-8'));
}

// =============================================================================
// HELPER KEAMANAN, AUTENTIKASI & RBAC
// =============================================================================

function e(?string $text): string
{
    return htmlspecialchars($text ?? '', ENT_QUOTES, 'UTF-8');
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function csrf_field(): string
{
    return '<input type="hidden" name="csrf_token" value="' . e(csrf_token()) . '">';
}

function verify_csrf(?string $token): bool
{
    if (empty($token) || empty($_SESSION['csrf_token'])) {
        return false;
    }
    return hash_equals($_SESSION['csrf_token'], $token);
}

function require_csrf(string $redirect = ''): void
{
    $token = $_POST['csrf_token'] ?? ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    if (!verify_csrf($token)) {
        if ($redirect !== '') {
            set_flash('error', 'Sesi formulir tidak valid atau kedaluwarsa. Silakan ulangi.');
            header('Location: ' . $redirect);
            exit;
        }
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['status' => 'error', 'message' => 'Token CSRF tidak valid.']);
        exit;
    }
}

function is_logged_in(): bool
{
    return isset($_SESSION['user']['id']) && (int) $_SESSION['user']['id'] > 0;
}

function current_user(): ?array
{
    return $_SESSION['user'] ?? null;
}

function ensure_schema_extensions(PDO $pdo): void
{
    static $checked = false;
    if ($checked) {
        return;
    }
    $checked = true;

    try {
        $colMasuk = $pdo->query("SHOW COLUMNS FROM pengaturan_sekolah LIKE 'jam_masuk_sekolah'")->fetch();
        if (!$colMasuk) {
            $pdo->exec("ALTER TABLE pengaturan_sekolah ADD COLUMN `jam_masuk_sekolah` TIME NOT NULL DEFAULT '07:00:00' AFTER `radius_meter`");
        }
        $colPulang = $pdo->query("SHOW COLUMNS FROM pengaturan_sekolah LIKE 'jam_pulang_sekolah'")->fetch();
        if (!$colPulang) {
            $pdo->exec("ALTER TABLE pengaturan_sekolah ADD COLUMN `jam_pulang_sekolah` TIME NOT NULL DEFAULT '15:00:00' AFTER `jam_masuk_sekolah`");
        }
        $colHariKerja = $pdo->query("SHOW COLUMNS FROM users LIKE 'hari_kerja'")->fetch();
        if (!$colHariKerja) {
            $pdo->exec("ALTER TABLE users ADD COLUMN `hari_kerja` VARCHAR(80) NOT NULL DEFAULT 'Senin,Selasa,Rabu,Kamis,Jumat' AFTER `alamat`");
        }
    } catch (Throwable $e) {
        // Abaikan jika tabel belum dibuat pada tahap instalasi awal
    }
}

function refresh_session_user(PDO $pdo): void
{
    if (!is_logged_in()) {
        return;
    }
    ensure_schema_extensions($pdo);
    $stmt = $pdo->prepare('SELECT id, role, nip, nama_lengkap, no_hp, jenis_kelamin, jabatan, alamat, hari_kerja, status_aktif FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([$_SESSION['user']['id']]);
    $user = $stmt->fetch();
    if (!$user || (int) $user['status_aktif'] !== 1) {
        $_SESSION = [];
        session_destroy();
        header('Location: ../login.php');
        exit;
    }
    $_SESSION['user'] = $user;
}

function require_login(PDO $pdo, string $loginPath = '../login.php'): void
{
    if (!is_logged_in()) {
        header('Location: ' . $loginPath);
        exit;
    }
    refresh_session_user($pdo);
}

function is_admin(): bool
{
    return is_logged_in() && (($_SESSION['user']['role'] ?? '') === 'admin');
}

function require_admin(string $redirectPath = 'index.php'): void
{
    if (!is_admin()) {
        http_response_code(403);
        set_flash('error', 'Akses ditolak: Pengaturan Lokasi & Radius, Data Siswa, Data Guru, dan Data Master hanya diperbolehkan untuk Administrator.');
        header('Location: ' . $redirectPath);
        exit;
    }
}

function set_flash(string $type, string $message): void
{
    $_SESSION['flash'] = [
        'type'    => $type,
        'message' => $message,
    ];
}

function get_flash(): ?array
{
    if (!isset($_SESSION['flash'])) {
        return null;
    }
    $flash = $_SESSION['flash'];
    unset($_SESSION['flash']);
    return $flash;
}

// =============================================================================
// HELPER HAVERSINE (VALIDASI JARAK GPS DALAM METER)
// =============================================================================

function hitung_jarak_haversine(float $lat1, float $lon1, float $lat2, float $lon2): float
{
    $earthRadius = 6371000.0; // meter
    $dLat = deg2rad($lat2 - $lat1);
    $dLon = deg2rad($lon2 - $lon1);

    $a = sin($dLat / 2) * sin($dLat / 2)
       + cos(deg2rad($lat1)) * cos(deg2rad($lat2))
       * sin($dLon / 2) * sin($dLon / 2);

    $c = 2 * atan2(sqrt($a), sqrt(1 - $a));
    return round($earthRadius * $c, 2);
}

function get_pengaturan_sekolah(PDO $pdo): array
{
    ensure_schema_extensions($pdo);
    $stmt = $pdo->query('SELECT * FROM pengaturan_sekolah ORDER BY id ASC LIMIT 1');
    $row = $stmt->fetch();
    if (!$row) {
        return [
            'id'                 => 1,
            'nama_sekolah'       => 'Sekolah Nusantara',
            'alamat'             => 'Belum diatur',
            'latitude'           => -6.1931250,
            'longitude'          => 106.8336110,
            'radius_meter'       => 150,
            'jam_masuk_sekolah'  => '07:00:00',
            'jam_pulang_sekolah' => '15:00:00',
        ];
    }
    $row['jam_masuk_sekolah'] = $row['jam_masuk_sekolah'] ?? '07:00:00';
    $row['jam_pulang_sekolah'] = $row['jam_pulang_sekolah'] ?? '15:00:00';
    return $row;
}

function ensure_kategori_penilaian_table(PDO $pdo): void
{
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS `kategori_penilaian` (
            `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
            `kode_kategori` ENUM('Formatif', 'Sumatif', 'PTS', 'SAS') NOT NULL,
            `nama_kategori` VARCHAR(100) NOT NULL,
            `persentase` DECIMAL(5, 2) NOT NULL DEFAULT 25.00,
            `keterangan` VARCHAR(255) NULL,
            `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            UNIQUE KEY `uq_kode_kategori` (`kode_kategori`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );

    $count = (int) $pdo->query('SELECT COUNT(*) FROM kategori_penilaian')->fetchColumn();
    if ($count === 0) {
        $stmt = $pdo->prepare(
            'INSERT INTO kategori_penilaian (kode_kategori, nama_kategori, persentase, keterangan) VALUES (?, ?, ?, ?)'
        );
        $defaults = [
            ['Formatif', 'Penilaian Formatif', 25.00, 'Kuis, tugas harian, dan latihan pembelajaran'],
            ['Sumatif', 'Penilaian Sumatif', 25.00, 'Ulangan harian dan evaluasi lingkup materi'],
            ['PTS', 'Penilaian Tengah Semester (PTS)', 25.00, 'Evaluasi capaian tengah semester'],
            ['SAS', 'Sumatif Akhir Semester (SAS)', 25.00, 'Evaluasi capaian akhir semester'],
        ];
        foreach ($defaults as $d) {
            $stmt->execute($d);
        }
    }
}

function get_kategori_penilaian(PDO $pdo): array
{
    ensure_kategori_penilaian_table($pdo);
    $rows = $pdo->query(
        "SELECT * FROM kategori_penilaian ORDER BY FIELD(kode_kategori, 'Formatif', 'Sumatif', 'PTS', 'SAS')"
    )->fetchAll();

    $weights = [
        'Formatif' => 25.0,
        'Sumatif'  => 25.0,
        'PTS'      => 25.0,
        'SAS'      => 25.0,
    ];
    foreach ($rows as $r) {
        $kode = (string) $r['kode_kategori'];
        if (array_key_exists($kode, $weights)) {
            $weights[$kode] = (float) $r['persentase'];
        }
    }

    return [
        'rows'    => $rows,
        'weights' => $weights,
        'total'   => array_sum($weights),
    ];
}

function hitung_nilai_akhir_terbobot(?float $avgF, ?float $avgS, ?float $avgPts, ?float $avgSas, array $weights): ?float
{
    $bF = (float) ($weights['Formatif'] ?? 25);
    $bS = (float) ($weights['Sumatif'] ?? 25);
    $bP = (float) ($weights['PTS'] ?? 25);
    $bA = (float) ($weights['SAS'] ?? 25);

    $wSum = 0.0;
    $weightedTotal = 0.0;

    if ($avgF !== null) {
        $wSum += $bF;
        $weightedTotal += $avgF * $bF;
    }
    if ($avgS !== null) {
        $wSum += $bS;
        $weightedTotal += $avgS * $bS;
    }
    if ($avgPts !== null) {
        $wSum += $bP;
        $weightedTotal += $avgPts * $bP;
    }
    if ($avgSas !== null) {
        $wSum += $bA;
        $weightedTotal += $avgSas * $bA;
    }

    if ($wSum <= 0.0) {
        return null;
    }
    return round($weightedTotal / $wSum, 1);
}

// =============================================================================
// HELPER FORMAT TANGGAL, WAKTU & UI BAHASA INDONESIA
// =============================================================================

function hari_indonesia(?string $date = null): string
{
    $ts = $date ? strtotime($date) : time();
    $map = [
        'Sunday'    => 'Minggu',
        'Monday'    => 'Senin',
        'Tuesday'   => 'Selasa',
        'Wednesday' => 'Rabu',
        'Thursday'  => 'Kamis',
        'Friday'    => 'Jumat',
        'Saturday'  => 'Sabtu',
    ];
    return $map[date('l', $ts)] ?? 'Senin';
}

function bulan_indonesia(int $month): string
{
    $bulan = [
        1  => 'Januari',
        2  => 'Februari',
        3  => 'Maret',
        4  => 'April',
        5  => 'Mei',
        6  => 'Juni',
        7  => 'Juli',
        8  => 'Agustus',
        9  => 'September',
        10 => 'Oktober',
        11 => 'November',
        12 => 'Desember',
    ];
    return $bulan[$month] ?? '';
}

function tanggal_indonesia(?string $date = null, bool $withDay = false): string
{
    $ts = $date ? strtotime($date) : time();
    $hari = hari_indonesia(date('Y-m-d', $ts));
    $tgl = (int) date('j', $ts);
    $bln = bulan_indonesia((int) date('n', $ts));
    $thn = date('Y', $ts);

    if ($withDay) {
        return "{$hari}, {$tgl} {$bln} {$thn}";
    }
    return "{$tgl} {$bln} {$thn}";
}

function format_jam(?string $time): string
{
    if (empty($time)) {
        return '-';
    }
    return substr($time, 0, 5);
}

function inisial_nama(string $nama): string
{
    $cleaned = preg_replace('/^(Drs?\.|Prof\.|Ir\.|Hj\.|H\.)\s+/i', '', trim($nama));
    $cleaned = explode(',', $cleaned)[0];
    $words = preg_split('/\s+/', trim($cleaned)) ?: [];
    if (count($words) === 0 || $words[0] === '') {
        return 'U';
    }
    if (count($words) === 1) {
        return strtoupper(mb_substr($words[0], 0, 2));
    }
    return strtoupper(mb_substr($words[0], 0, 1) . mb_substr($words[1], 0, 1));
}

function badge_status_absen(string $status): string
{
    return match ($status) {
        'Hadir', 'Masuk' => 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
        'Belum Absen', 'Sakit', 'Terlambat' => 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
        'Ijin', 'Dinas Luar' => 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
        'Alfa' => 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
        default => 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
    };
}

function all_days_id(): array
{
    return ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
}

function parse_hari_kerja(?string $csv): array
{
    $allowed = all_days_id();
    if ($csv === null || trim($csv) === '') {
        return ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
    }
    $parts = array_filter(array_map('trim', explode(',', $csv)), static fn(string $d): bool => in_array($d, $allowed, true));
    $unique = array_values(array_unique($parts));
    return count($unique) > 0 ? $unique : ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
}

function get_week_dates(string $anchorDate): array
{
    $ts = strtotime($anchorDate) ?: time();
    $dayOfWeek = (int) date('N', $ts); // 1 (Senin) .. 7 (Minggu)
    $mondayTs = strtotime('-' . ($dayOfWeek - 1) . ' days', $ts);
    $days = all_days_id();
    $result = [];
    for ($i = 0; $i < 7; $i++) {
        $dTs = strtotime("+{$i} days", $mondayTs);
        $result[] = [
            'hari'    => $days[$i],
            'tanggal' => date('Y-m-d', $dTs),
            'label'   => date('d/m', $dTs),
        ];
    }
    return $result;
}
