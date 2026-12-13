<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);

$requestedTab = strtolower((string) ($_GET['tab'] ?? ($_GET['kategori'] ?? 'formatif')));
$query = [];
if (isset($_GET['kelas_id'])) {
    $query['kelas_id'] = (int) $_GET['kelas_id'];
}
if (isset($_GET['mapel_id'])) {
    $query['mapel_id'] = (int) $_GET['mapel_id'];
}

if ($requestedTab === 'sikap') {
    $qs = $query ? ('?' . http_build_query($query)) : '';
    header('Location: penilaian_sikap.php' . $qs);
    exit;
}

if (in_array($requestedTab, ['formatif', 'sumatif', 'pts', 'sas'], true)) {
    $query['tab'] = $requestedTab;
}
$qs = $query ? ('?' . http_build_query($query)) : '';
header('Location: penilaian_akademik.php' . $qs);
exit;
