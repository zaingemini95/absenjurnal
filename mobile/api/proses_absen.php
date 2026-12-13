<?php
declare(strict_types=1);
require_once __DIR__ . '/../../config/koneksi.php';

header('Content-Type: application/json; charset=utf-8');

if (!is_logged_in()) {
    http_response_code(401);
    echo json_encode(['status' => 'error', 'message' => 'Sesi login Anda telah berakhir. Silakan login kembali.']);
    exit;
}

refresh_session_user($pdo);

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'Metode permintaan tidak diizinkan.']);
    exit;
}

$raw = file_get_contents('php://input');
$data = json_decode($raw ?: '', true);
if (!is_array($data)) {
    $data = $_POST;
}

$csrf = $data['csrf_token'] ?? ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
if (!verify_csrf(is_string($csrf) ? $csrf : '')) {
    http_response_code(403);
    echo json_encode(['status' => 'error', 'message' => 'Token CSRF tidak valid. Muat ulang halaman dan coba lagi.']);
    exit;
}

$aksi = (string) ($data['aksi'] ?? '');
$lat  = isset($data['latitude']) ? (float) $data['latitude'] : null;
$lng  = isset($data['longitude']) ? (float) $data['longitude'] : null;

if (!in_array($aksi, ['masuk', 'pulang'], true)) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Jenis aksi absen tidak valid.']);
    exit;
}

if ($lat === null || $lng === null || !is_finite($lat) || !is_finite($lng) || $lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) {
    http_response_code(422);
    echo json_encode(['status' => 'error', 'message' => 'Koordinat lokasi GPS tidak valid.']);
    exit;
}

$sekolah = get_pengaturan_sekolah($pdo);
$schoolLat = (float) $sekolah['latitude'];
$schoolLng = (float) $sekolah['longitude'];
$radiusMax = (int) $sekolah['radius_meter'];

// Validasi Ulang Jarak di Sisi Server Menggunakan Rumus Haversine
$jarakMeter = hitung_jarak_haversine($lat, $lng, $schoolLat, $schoolLng);

if ($jarakMeter > $radiusMax) {
    http_response_code(422);
    echo json_encode([
        'status'       => 'error',
        'message'      => sprintf(
            'Di luar radius lokasi yang diizinkan! Jarak Anda %.1f meter dari %s (batas maksimal %d meter).',
            $jarakMeter,
            $sekolah['nama_sekolah'],
            $radiusMax
        ),
        'jarak_meter'  => $jarakMeter,
        'radius_meter' => $radiusMax,
    ]);
    exit;
}

$userId = (int) $_SESSION['user']['id'];
$tanggal = date('Y-m-d');
$waktuSekarang = date('H:i:s');

try {
    $stmtCek = $pdo->prepare('SELECT * FROM absensi_guru WHERE guru_id = ? AND tanggal = ? LIMIT 1');
    $stmtCek->execute([$userId, $tanggal]);
    $existing = $stmtCek->fetch();

    if ($aksi === 'masuk') {
        if ($existing && !empty($existing['jam_masuk'])) {
            http_response_code(409);
            echo json_encode(['status' => 'error', 'message' => 'Anda sudah melakukan absen masuk hari ini pada pukul ' . format_jam($existing['jam_masuk']) . '.']);
            exit;
        }

        if ($existing) {
            $stmtUp = $pdo->prepare(
                'UPDATE absensi_guru
                 SET jam_masuk = ?, status = "Hadir", lat_masuk = ?, lng_masuk = ?
                 WHERE id = ?'
            );
            $stmtUp->execute([$waktuSekarang, $lat, $lng, $existing['id']]);
        } else {
            $stmtIns = $pdo->prepare(
                'INSERT INTO absensi_guru (guru_id, tanggal, jam_masuk, status, lat_masuk, lng_masuk)
                 VALUES (?, ?, ?, "Hadir", ?, ?)'
            );
            $stmtIns->execute([$userId, $tanggal, $waktuSekarang, $lat, $lng]);
        }

        echo json_encode([
            'status'      => 'success',
            'aksi'        => 'masuk',
            'message'     => sprintf('Absen masuk berhasil dicatat pukul %s WIB (jarak %.1f m).', substr($waktuSekarang, 0, 5), $jarakMeter),
            'jam_masuk'   => substr($waktuSekarang, 0, 5),
            'jarak_meter' => $jarakMeter,
        ]);
        exit;
    }

    // Aksi Pulang
    if (!$existing || empty($existing['jam_masuk'])) {
        http_response_code(422);
        echo json_encode(['status' => 'error', 'message' => 'Anda belum melakukan absen masuk hari ini.']);
        exit;
    }

    if (!empty($existing['jam_pulang'])) {
        http_response_code(409);
        echo json_encode(['status' => 'error', 'message' => 'Anda sudah melakukan absen pulang hari ini pada pukul ' . format_jam($existing['jam_pulang']) . '.']);
        exit;
    }

    $stmtPulang = $pdo->prepare('UPDATE absensi_guru SET jam_pulang = ? WHERE id = ?');
    $stmtPulang->execute([$waktuSekarang, $existing['id']]);

    echo json_encode([
        'status'      => 'success',
        'aksi'        => 'pulang',
        'message'     => sprintf('Absen pulang berhasil dicatat pukul %s WIB (jarak %.1f m).', substr($waktuSekarang, 0, 5), $jarakMeter),
        'jam_pulang'  => substr($waktuSekarang, 0, 5),
        'jarak_meter' => $jarakMeter,
    ]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'Gagal menyimpan data absensi ke database.']);
}
