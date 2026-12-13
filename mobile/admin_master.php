<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/koneksi.php';
require_login($pdo);
require_admin('index.php');

// Jika ada akses ke tab jadwal lama, arahkan ke Jadwal Mengajar Mandiri Guru
if (($_GET['tab'] ?? '') === 'jadwal') {
    set_flash('warning', 'Menu Jadwal Mengajar sekarang dikelola secara mandiri oleh masing-masing guru melalui menu Jadwal Mengajar Saya.');
    header('Location: jadwal_guru.php');
    exit;
}

// =============================================================================
// FALLBACK EXPORT EXCEL (.xls) SERVER-SIDE PER KOLOM
// =============================================================================
if (isset($_GET['export']) && $_GET['export'] === 'excel') {
    $expTab = (string) ($_GET['tab'] ?? '');
    if ($expTab === 'siswa') {
        $rows = $pdo->query(
            'SELECT s.nis, s.nama_siswa, k.nama_kelas, s.jenis_kelamin, s.status_aktif
             FROM siswa s
             INNER JOIN kelas k ON k.id = s.kelas_id
             ORDER BY k.nama_kelas ASC, s.nama_siswa ASC'
        )->fetchAll();
        header('Content-Type: application/vnd.ms-excel; charset=utf-8');
        header('Content-Disposition: attachment; filename="data_siswa_per_kolom.xls"');
        echo "NIS\tNama Siswa\tKelas\tJenis Kelamin\tStatus Aktif\n";
        foreach ($rows as $r) {
            echo implode("\t", [
                str_replace(["\t", "\n", "\r"], ' ', (string) $r['nis']),
                str_replace(["\t", "\n", "\r"], ' ', (string) $r['nama_siswa']),
                str_replace(["\t", "\n", "\r"], ' ', (string) $r['nama_kelas']),
                (string) $r['jenis_kelamin'],
                ((int) $r['status_aktif'] === 1 ? 'Aktif' : 'Non-Aktif'),
            ]) . "\n";
        }
        exit;
    }

    if ($expTab === 'guru') {
        $rows = $pdo->query(
            'SELECT nip, nama_lengkap, no_hp, jenis_kelamin, jabatan, role, status_aktif
             FROM users
             ORDER BY role ASC, nama_lengkap ASC'
        )->fetchAll();
        header('Content-Type: application/vnd.ms-excel; charset=utf-8');
        header('Content-Disposition: attachment; filename="data_guru_per_kolom.xls"');
        echo "NIP\tNama Lengkap\tNo HP\tJenis Kelamin\tJabatan\tRole\tStatus Aktif\n";
        foreach ($rows as $r) {
            echo implode("\t", [
                str_replace(["\t", "\n", "\r"], ' ', (string) $r['nip']),
                str_replace(["\t", "\n", "\r"], ' ', (string) $r['nama_lengkap']),
                str_replace(["\t", "\n", "\r"], ' ', (string) $r['no_hp']),
                (string) $r['jenis_kelamin'],
                str_replace(["\t", "\n", "\r"], ' ', (string) $r['jabatan']),
                (string) $r['role'],
                ((int) $r['status_aktif'] === 1 ? 'Aktif' : 'Non-Aktif'),
            ]) . "\n";
        }
        exit;
    }

    if ($expTab === 'backup_json' || ($_GET['export'] ?? '') === 'backup_json') {
        ensure_kategori_penilaian_table($pdo);
        $tables = [
            'pengaturan_sekolah',
            'users',
            'kelas',
            'mapel',
            'siswa',
            'jadwal_mengajar',
            'absensi_guru',
            'jurnal_mengajar',
            'absensi_siswa',
            'penilaian_siswa',
            'kategori_penilaian',
        ];
        $payload = [
            'app'         => 'Sistem Informasi Absensi Guru & Jurnal Mengajar',
            'exported_at' => date('c'),
            'exported_by' => $user['nama_lengkap'] ?? 'Administrator',
            'tables'      => [],
        ];
        foreach ($tables as $tbl) {
            $payload['tables'][$tbl] = $pdo->query("SELECT * FROM `{$tbl}`")->fetchAll();
        }
        $fname = 'backup_absensi_jurnal_' . date('Ymd_His') . '.json';
        header('Content-Type: application/json; charset=utf-8');
        header('Content-Disposition: attachment; filename="' . $fname . '"');
        echo json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($expTab === 'backup_sql' || ($_GET['export'] ?? '') === 'backup_sql') {
        ensure_kategori_penilaian_table($pdo);
        $tables = [
            'pengaturan_sekolah',
            'users',
            'kelas',
            'mapel',
            'siswa',
            'jadwal_mengajar',
            'absensi_guru',
            'jurnal_mengajar',
            'absensi_siswa',
            'penilaian_siswa',
            'kategori_penilaian',
        ];
        $fname = 'backup_absensi_jurnal_' . date('Ymd_His') . '.sql';
        header('Content-Type: application/sql; charset=utf-8');
        header('Content-Disposition: attachment; filename="' . $fname . '"');
        echo "-- BACKUP DATABASE SISTEM INFORMASI ABSENSI GURU & JURNAL MENGAJAR\n";
        echo "-- Tanggal Backup: " . date('Y-m-d H:i:s') . "\n\n";
        echo "SET FOREIGN_KEY_CHECKS = 0;\n\n";
        foreach ($tables as $tbl) {
            $rows = $pdo->query("SELECT * FROM `{$tbl}`")->fetchAll();
            echo "TRUNCATE TABLE `{$tbl}`;\n";
            foreach ($rows as $row) {
                $cols = array_map(static fn(string $c): string => "`{$c}`", array_keys($row));
                $vals = array_map(static function ($v) use ($pdo): string {
                    if ($v === null) {
                        return 'NULL';
                    }
                    return $pdo->quote((string) $v);
                }, array_values($row));
                echo "INSERT INTO `{$tbl}` (" . implode(', ', $cols) . ") VALUES (" . implode(', ', $vals) . ");\n";
            }
            echo "\n";
        }
        echo "SET FOREIGN_KEY_CHECKS = 1;\n";
        exit;
    }
}

$pageTitle = 'Panel Master Administrator';
$activeNav = 'admin';
$user = current_user();
$allowedTabs = ['lokasi', 'siswa', 'guru', 'kehadiran_mingguan', 'kelas_mapel', 'backup', 'hapus_data'];
$tab = in_array($_GET['tab'] ?? 'lokasi', $allowedTabs, true) ? (string) ($_GET['tab'] ?? 'lokasi') : 'lokasi';
ensure_schema_extensions($pdo);

// =============================================================================
// PENANGANAN POST KHUSUS ADMINISTRATOR
// =============================================================================
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    require_csrf('admin_master.php?tab=' . $tab);
    $aksi = (string) ($_POST['aksi'] ?? '');

    // 1. SIMPAN LOKASI, RADIUS & JAM SEKOLAH
    if ($aksi === 'simpan_lokasi') {
        $namaSekolah = trim((string) ($_POST['nama_sekolah'] ?? ''));
        $alamat      = trim((string) ($_POST['alamat'] ?? ''));
        $lat         = (float) ($_POST['latitude'] ?? 0);
        $lng         = (float) ($_POST['longitude'] ?? 0);
        $radius      = (int) ($_POST['radius_meter'] ?? 150);
        $jamMasukRaw = trim((string) ($_POST['jam_masuk_sekolah'] ?? '07:00'));
        $jamPulangRaw = trim((string) ($_POST['jam_pulang_sekolah'] ?? '15:00'));

        $validMasuk = preg_match('/^\d{2}:\d{2}(:\d{2})?$/', $jamMasukRaw) === 1;
        $validPulang = preg_match('/^\d{2}:\d{2}(:\d{2})?$/', $jamPulangRaw) === 1;
        $jamMasukDb = substr($jamMasukRaw, 0, 5) . ':00';
        $jamPulangDb = substr($jamPulangRaw, 0, 5) . ':00';

        if ($namaSekolah === '' || $alamat === '') {
            set_flash('error', 'Nama lokasi sekolah dan alamat wajib diisi.');
        } elseif ($lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) {
            set_flash('error', 'Koordinat Latitude (-90 s.d. 90) atau Longitude (-180 s.d. 180) tidak valid.');
        } elseif ($radius < 10 || $radius > 5000) {
            set_flash('error', 'Radius absensi harus berada di antara 10 hingga 5000 meter.');
        } elseif (!$validMasuk || !$validPulang) {
            set_flash('error', 'Format jam masuk dan jam pulang sekolah tidak valid (gunakan HH:MM).');
        } elseif ($jamPulangDb <= $jamMasukDb) {
            set_flash('error', 'Jam pulang sekolah harus lebih akhir daripada jam masuk sekolah.');
        } else {
            $stmtCek = $pdo->query('SELECT id FROM pengaturan_sekolah ORDER BY id ASC LIMIT 1');
            $existId = $stmtCek->fetchColumn();
            if ($existId) {
                $stmt = $pdo->prepare('UPDATE pengaturan_sekolah SET nama_sekolah = ?, alamat = ?, latitude = ?, longitude = ?, radius_meter = ?, jam_masuk_sekolah = ?, jam_pulang_sekolah = ? WHERE id = ?');
                $stmt->execute([$namaSekolah, $alamat, $lat, $lng, $radius, $jamMasukDb, $jamPulangDb, $existId]);
            } else {
                $stmt = $pdo->prepare('INSERT INTO pengaturan_sekolah (nama_sekolah, alamat, latitude, longitude, radius_meter, jam_masuk_sekolah, jam_pulang_sekolah) VALUES (?, ?, ?, ?, ?, ?, ?)');
                $stmt->execute([$namaSekolah, $alamat, $lat, $lng, $radius, $jamMasukDb, $jamPulangDb]);
            }
            set_flash('success', 'Lokasi sekolah, radius GPS (' . $radius . ' meter), serta jam masuk (' . substr($jamMasukDb, 0, 5) . ') & pulang (' . substr($jamPulangDb, 0, 5) . ') berhasil diperbarui.');
        }
        header('Location: admin_master.php?tab=lokasi');
        exit;
    }

    // 2. CRUD & IMPORT EXCEL SISWA
    if ($aksi === 'simpan_siswa') {
        $id          = (int) ($_POST['siswa_id'] ?? 0);
        $nis         = trim((string) ($_POST['nis'] ?? ''));
        $namaSiswa   = trim((string) ($_POST['nama_siswa'] ?? ''));
        $kelasId     = (int) ($_POST['kelas_id'] ?? 0);
        $jk          = (string) ($_POST['jenis_kelamin'] ?? 'L');
        $statusAktif = isset($_POST['status_aktif']) ? (int) $_POST['status_aktif'] : 1;

        if ($nis === '' || $namaSiswa === '' || $kelasId <= 0 || !in_array($jk, ['L', 'P'], true)) {
            set_flash('error', 'NIS, Nama Siswa, Kelas, dan Jenis Kelamin wajib diisi dengan benar.');
        } else {
            try {
                if ($id > 0) {
                    $stmt = $pdo->prepare('UPDATE siswa SET nis = ?, nama_siswa = ?, kelas_id = ?, jenis_kelamin = ?, status_aktif = ? WHERE id = ?');
                    $stmt->execute([$nis, $namaSiswa, $kelasId, $jk, $statusAktif, $id]);
                    set_flash('success', 'Data siswa berhasil diperbarui.');
                } else {
                    $stmt = $pdo->prepare('INSERT INTO siswa (nis, nama_siswa, kelas_id, jenis_kelamin, status_aktif) VALUES (?, ?, ?, ?, ?)');
                    $stmt->execute([$nis, $namaSiswa, $kelasId, $jk, $statusAktif]);
                    set_flash('success', 'Siswa baru berhasil ditambahkan.');
                }
            } catch (PDOException $e) {
                set_flash('error', 'Gagal menyimpan data siswa (pastikan NIS belum digunakan siswa lain).');
            }
        }
        header('Location: admin_master.php?tab=siswa');
        exit;
    }

    if ($aksi === 'hapus_siswa') {
        $id = (int) ($_POST['siswa_id'] ?? 0);
        $stmtCekRelasi = $pdo->prepare('SELECT COUNT(*) FROM absensi_siswa WHERE siswa_id = ?');
        $stmtCekRelasi->execute([$id]);
        $jumlahRelasi = (int) $stmtCekRelasi->fetchColumn();

        if ($jumlahRelasi > 0) {
            set_flash('warning', "Siswa memiliki {$jumlahRelasi} riwayat absensi sehingga tidak dapat dihapus permanen. Ubah statusnya menjadi Non-Aktif via tombol Edit.");
        } else {
            $stmtDel = $pdo->prepare('DELETE FROM siswa WHERE id = ?');
            $stmtDel->execute([$id]);
            set_flash('success', 'Data siswa berhasil dihapus.');
        }
        header('Location: admin_master.php?tab=siswa');
        exit;
    }

    if ($aksi === 'import_siswa_excel') {
        $rawJson = (string) ($_POST['import_json'] ?? '[]');
        $rows = json_decode($rawJson, true);
        if (!is_array($rows) || count($rows) === 0) {
            set_flash('error', 'File Excel kosong atau format kolom tidak terbaca.');
            header('Location: admin_master.php?tab=siswa');
            exit;
        }

        $kelasRows = $pdo->query('SELECT id, nama_kelas FROM kelas')->fetchAll();
        $kelasMap = [];
        foreach ($kelasRows as $kr) {
            $kelasMap[mb_strtolower(trim((string) $kr['nama_kelas']))] = (int) $kr['id'];
        }

        $inserted = 0;
        $updated = 0;
        $skipped = 0;

        try {
            $pdo->beginTransaction();
            $stmtFind = $pdo->prepare('SELECT id FROM siswa WHERE nis = ? LIMIT 1');
            $stmtIns = $pdo->prepare('INSERT INTO siswa (nis, nama_siswa, kelas_id, jenis_kelamin, status_aktif) VALUES (?, ?, ?, ?, ?)');
            $stmtUpd = $pdo->prepare('UPDATE siswa SET nama_siswa = ?, kelas_id = ?, jenis_kelamin = ?, status_aktif = ? WHERE id = ?');
            $stmtNewKelas = $pdo->prepare('INSERT INTO kelas (nama_kelas, wali_kelas_id) VALUES (?, NULL)');

            foreach ($rows as $row) {
                if (!is_array($row)) {
                    $skipped++;
                    continue;
                }
                $nis = trim((string) ($row['nis'] ?? ''));
                $nama = trim((string) ($row['nama_siswa'] ?? ''));
                $namaKelas = trim((string) ($row['kelas'] ?? ''));
                $jkRaw = strtoupper(trim((string) ($row['jenis_kelamin'] ?? 'L')));
                $jk = ($jkRaw === 'P' || str_starts_with($jkRaw, 'PEREMPUAN')) ? 'P' : 'L';
                $statusRaw = mb_strtolower(trim((string) ($row['status_aktif'] ?? 'aktif')));
                $statusAktif = in_array($statusRaw, ['0', 'non-aktif', 'nonaktif', 'tidak', 'false'], true) ? 0 : 1;

                if ($nis === '' || $nama === '' || $namaKelas === '') {
                    $skipped++;
                    continue;
                }

                $kelasKey = mb_strtolower($namaKelas);
                if (!isset($kelasMap[$kelasKey])) {
                    $stmtNewKelas->execute([$namaKelas]);
                    $kelasMap[$kelasKey] = (int) $pdo->lastInsertId();
                }
                $kelasId = $kelasMap[$kelasKey];

                $stmtFind->execute([$nis]);
                $existId = $stmtFind->fetchColumn();
                if ($existId) {
                    $stmtUpd->execute([$nama, $kelasId, $jk, $statusAktif, (int) $existId]);
                    $updated++;
                } else {
                    $stmtIns->execute([$nis, $nama, $kelasId, $jk, $statusAktif]);
                    $inserted++;
                }
            }
            $pdo->commit();
            set_flash('success', "Import Excel Siswa selesai: {$inserted} ditambahkan, {$updated} diperbarui, {$skipped} baris dilewati.");
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            set_flash('error', 'Gagal mengimport data siswa: ' . $e->getMessage());
        }
        header('Location: admin_master.php?tab=siswa');
        exit;
    }

    // 3. CRUD & IMPORT EXCEL GURU / PENGGUNA
    if ($aksi === 'simpan_guru') {
        $id          = (int) ($_POST['user_id'] ?? 0);
        $nip         = trim((string) ($_POST['nip'] ?? ''));
        $nama        = trim((string) ($_POST['nama_lengkap'] ?? ''));
        $noHp        = trim((string) ($_POST['no_hp'] ?? ''));
        $jk          = (string) ($_POST['jenis_kelamin'] ?? 'L');
        $jabatan     = trim((string) ($_POST['jabatan'] ?? ''));
        $role        = in_array($_POST['role'] ?? 'guru', ['admin', 'guru'], true) ? (string) $_POST['role'] : 'guru';
        $password    = (string) ($_POST['password'] ?? '');
        $statusAktif = isset($_POST['status_aktif']) ? (int) $_POST['status_aktif'] : 1;

        if ($nip === '' || $nama === '' || $noHp === '' || $jabatan === '' || !in_array($jk, ['L', 'P'], true)) {
            set_flash('error', 'NIP, Nama Lengkap, No. HP, Jenis Kelamin, dan Jabatan wajib diisi.');
        } elseif ($id === 0 && strlen($password) < 6) {
            set_flash('error', 'Password awal untuk akun baru minimal 6 karakter.');
        } else {
            try {
                if ($id > 0) {
                    if ($password !== '') {
                        if (strlen($password) < 6) {
                            set_flash('error', 'Password baru minimal 6 karakter.');
                            header('Location: admin_master.php?tab=guru');
                            exit;
                        }
                        $hash = password_hash($password, PASSWORD_BCRYPT);
                        $stmt = $pdo->prepare('UPDATE users SET role = ?, nip = ?, nama_lengkap = ?, no_hp = ?, password = ?, jenis_kelamin = ?, jabatan = ?, status_aktif = ? WHERE id = ?');
                        $stmt->execute([$role, $nip, $nama, $noHp, $hash, $jk, $jabatan, $statusAktif, $id]);
                    } else {
                        $stmt = $pdo->prepare('UPDATE users SET role = ?, nip = ?, nama_lengkap = ?, no_hp = ?, jenis_kelamin = ?, jabatan = ?, status_aktif = ? WHERE id = ?');
                        $stmt->execute([$role, $nip, $nama, $noHp, $jk, $jabatan, $statusAktif, $id]);
                    }
                    set_flash('success', 'Data pengguna/guru berhasil diperbarui.');
                } else {
                    $hash = password_hash($password, PASSWORD_BCRYPT);
                    $stmt = $pdo->prepare('INSERT INTO users (role, nip, nama_lengkap, no_hp, password, jenis_kelamin, jabatan, status_aktif) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
                    $stmt->execute([$role, $nip, $nama, $noHp, $hash, $jk, $jabatan, $statusAktif]);
                    set_flash('success', 'Akun guru/pengguna baru berhasil ditambahkan.');
                }
            } catch (PDOException $e) {
                set_flash('error', 'Gagal menyimpan data pengguna (pastikan NIP dan No. HP belum terdaftar).');
            }
        }
        header('Location: admin_master.php?tab=guru');
        exit;
    }

    if ($aksi === 'hapus_guru') {
        $id = (int) ($_POST['user_id'] ?? 0);
        if ($id <= 0) {
            set_flash('error', 'ID pengguna tidak valid.');
        } elseif ($id === (int) $user['id']) {
            set_flash('error', 'Anda tidak dapat menghapus akun Administrator yang sedang digunakan login.');
        } else {
            try {
                $pdo->beginTransaction();
                $pdo->prepare('DELETE FROM penilaian_siswa WHERE guru_id = ?')->execute([$id]);
                $pdo->prepare('DELETE ab FROM absensi_siswa ab INNER JOIN jurnal_mengajar j ON ab.jurnal_id = j.id WHERE j.guru_id = ?')->execute([$id]);
                $pdo->prepare('DELETE FROM jurnal_mengajar WHERE guru_id = ?')->execute([$id]);
                $pdo->prepare('DELETE FROM absensi_guru WHERE guru_id = ?')->execute([$id]);
                $pdo->prepare('DELETE FROM jadwal_mengajar WHERE guru_id = ?')->execute([$id]);
                $pdo->prepare('UPDATE kelas SET wali_kelas_id = NULL WHERE wali_kelas_id = ?')->execute([$id]);
                $stmtDel = $pdo->prepare('DELETE FROM users WHERE id = ?');
                $stmtDel->execute([$id]);
                $pdo->commit();
                set_flash('success', 'Data guru/pengguna beserta relasi terkait berhasil dihapus.');
            } catch (PDOException $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                set_flash('error', 'Gagal menghapus data pengguna: ' . $e->getMessage());
            }
        }
        header('Location: admin_master.php?tab=guru');
        exit;
    }

    if ($aksi === 'import_guru_excel') {
        $rawJson = (string) ($_POST['import_json'] ?? '[]');
        $rows = json_decode($rawJson, true);
        if (!is_array($rows) || count($rows) === 0) {
            set_flash('error', 'File Excel kosong atau format kolom tidak terbaca.');
            header('Location: admin_master.php?tab=guru');
            exit;
        }

        $inserted = 0;
        $updated = 0;
        $skipped = 0;

        try {
            $pdo->beginTransaction();
            $stmtFind = $pdo->prepare('SELECT id FROM users WHERE no_hp = ? OR nip = ? LIMIT 1');
            $stmtIns = $pdo->prepare('INSERT INTO users (role, nip, nama_lengkap, no_hp, password, jenis_kelamin, jabatan, status_aktif) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
            $stmtUpdWithPw = $pdo->prepare('UPDATE users SET role = ?, nip = ?, nama_lengkap = ?, no_hp = ?, password = ?, jenis_kelamin = ?, jabatan = ?, status_aktif = ? WHERE id = ?');
            $stmtUpdNoPw = $pdo->prepare('UPDATE users SET role = ?, nip = ?, nama_lengkap = ?, no_hp = ?, jenis_kelamin = ?, jabatan = ?, status_aktif = ? WHERE id = ?');

            foreach ($rows as $row) {
                if (!is_array($row)) {
                    $skipped++;
                    continue;
                }
                $nip = trim((string) ($row['nip'] ?? ''));
                $nama = trim((string) ($row['nama_lengkap'] ?? ''));
                $noHp = trim((string) ($row['no_hp'] ?? ''));
                $jkRaw = strtoupper(trim((string) ($row['jenis_kelamin'] ?? 'L')));
                $jk = ($jkRaw === 'P' || str_starts_with($jkRaw, 'PEREMPUAN')) ? 'P' : 'L';
                $jabatan = trim((string) ($row['jabatan'] ?? 'Guru Mata Pelajaran'));
                $roleRaw = mb_strtolower(trim((string) ($row['role'] ?? 'guru')));
                $role = ($roleRaw === 'admin' || $roleRaw === 'administrator') ? 'admin' : 'guru';
                $pwRaw = trim((string) ($row['password'] ?? ''));
                $statusRaw = mb_strtolower(trim((string) ($row['status_aktif'] ?? 'aktif')));
                $statusAktif = in_array($statusRaw, ['0', 'non-aktif', 'nonaktif', 'tidak', 'false'], true) ? 0 : 1;

                if ($nip === '' || $nama === '' || $noHp === '') {
                    $skipped++;
                    continue;
                }

                $stmtFind->execute([$noHp, $nip]);
                $existId = $stmtFind->fetchColumn();
                if ($existId) {
                    if ($pwRaw !== '' && strlen($pwRaw) >= 6) {
                        $stmtUpdWithPw->execute([$role, $nip, $nama, $noHp, password_hash($pwRaw, PASSWORD_BCRYPT), $jk, $jabatan, $statusAktif, (int) $existId]);
                    } else {
                        $stmtUpdNoPw->execute([$role, $nip, $nama, $noHp, $jk, $jabatan, $statusAktif, (int) $existId]);
                    }
                    $updated++;
                } else {
                    $finalPw = strlen($pwRaw) >= 6 ? $pwRaw : '123456';
                    $stmtIns->execute([$role, $nip, $nama, $noHp, password_hash($finalPw, PASSWORD_BCRYPT), $jk, $jabatan, $statusAktif]);
                    $inserted++;
                }
            }
            $pdo->commit();
            set_flash('success', "Import Excel Guru selesai: {$inserted} ditambahkan, {$updated} diperbarui, {$skipped} baris dilewati.");
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            set_flash('error', 'Gagal mengimport data guru: ' . $e->getMessage());
        }
        header('Location: admin_master.php?tab=guru');
        exit;
    }

    // 4. CRUD KELAS & MAPEL
    if ($aksi === 'simpan_kelas') {
        $id        = (int) ($_POST['kelas_id'] ?? 0);
        $namaKelas = trim((string) ($_POST['nama_kelas'] ?? ''));
        $waliId    = (int) ($_POST['wali_kelas_id'] ?? 0);
        $waliParam = $waliId > 0 ? $waliId : null;

        if ($namaKelas === '') {
            set_flash('error', 'Nama kelas wajib diisi.');
        } else {
            try {
                if ($id > 0) {
                    $stmt = $pdo->prepare('UPDATE kelas SET nama_kelas = ?, wali_kelas_id = ? WHERE id = ?');
                    $stmt->execute([$namaKelas, $waliParam, $id]);
                    set_flash('success', 'Data kelas berhasil diperbarui.');
                } else {
                    $stmt = $pdo->prepare('INSERT INTO kelas (nama_kelas, wali_kelas_id) VALUES (?, ?)');
                    $stmt->execute([$namaKelas, $waliParam]);
                    set_flash('success', 'Kelas baru berhasil ditambahkan.');
                }
            } catch (PDOException $e) {
                set_flash('error', 'Gagal menyimpan kelas (pastikan nama kelas unik).');
            }
        }
        header('Location: admin_master.php?tab=kelas_mapel');
        exit;
    }

    if ($aksi === 'hapus_kelas') {
        $id = (int) ($_POST['kelas_id'] ?? 0);
        try {
            $stmt = $pdo->prepare('DELETE FROM kelas WHERE id = ?');
            $stmt->execute([$id]);
            set_flash('success', 'Kelas berhasil dihapus.');
        } catch (PDOException $e) {
            set_flash('warning', 'Kelas tidak dapat dihapus karena masih memiliki siswa atau jadwal terkait.');
        }
        header('Location: admin_master.php?tab=kelas_mapel');
        exit;
    }

    if ($aksi === 'simpan_mapel') {
        $id        = (int) ($_POST['mapel_id'] ?? 0);
        $kodeMapel = strtoupper(trim((string) ($_POST['kode_mapel'] ?? '')));
        $namaMapel = trim((string) ($_POST['nama_mapel'] ?? ''));

        if ($kodeMapel === '' || $namaMapel === '') {
            set_flash('error', 'Kode dan Nama Mata Pelajaran wajib diisi.');
        } else {
            try {
                if ($id > 0) {
                    $stmt = $pdo->prepare('UPDATE mapel SET kode_mapel = ?, nama_mapel = ? WHERE id = ?');
                    $stmt->execute([$kodeMapel, $namaMapel, $id]);
                    set_flash('success', 'Mata pelajaran berhasil diperbarui.');
                } else {
                    $stmt = $pdo->prepare('INSERT INTO mapel (kode_mapel, nama_mapel) VALUES (?, ?)');
                    $stmt->execute([$kodeMapel, $namaMapel]);
                    set_flash('success', 'Mata pelajaran baru berhasil ditambahkan.');
                }
            } catch (PDOException $e) {
                set_flash('error', 'Gagal menyimpan mata pelajaran (kode mapel sudah digunakan).');
            }
        }
        header('Location: admin_master.php?tab=kelas_mapel');
        exit;
    }

    if ($aksi === 'hapus_mapel') {
        $id = (int) ($_POST['mapel_id'] ?? 0);
        try {
            $stmt = $pdo->prepare('DELETE FROM mapel WHERE id = ?');
            $stmt->execute([$id]);
            set_flash('success', 'Mata pelajaran berhasil dihapus.');
        } catch (PDOException $e) {
            set_flash('warning', 'Mata pelajaran tidak dapat dihapus karena masih digunakan dalam jadwal atau jurnal.');
        }
        header('Location: admin_master.php?tab=kelas_mapel');
        exit;
    }

    // 5. HAPUS SEMUA DATA OLEH ADMINISTRATOR
    if ($aksi === 'hapus_semua_siswa') {
        $konf = strtoupper(trim((string) ($_POST['konfirmasi_teks'] ?? '')));
        if ($konf !== 'HAPUS') {
            set_flash('error', 'Konfirmasi tidak sesuai. Ketik HAPUS untuk menghapus semua data siswa.');
        } else {
            try {
                $pdo->beginTransaction();
                $pdo->exec('DELETE FROM absensi_siswa');
                $pdo->exec('DELETE FROM penilaian_siswa');
                $pdo->exec('DELETE FROM siswa');
                $pdo->commit();
                set_flash('success', 'Seluruh data siswa beserta riwayat absensi & penilaiannya berhasil dihapus.');
            } catch (PDOException $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                set_flash('error', 'Gagal menghapus semua data siswa: ' . $e->getMessage());
            }
        }
        header('Location: admin_master.php?tab=hapus_data');
        exit;
    }

    if ($aksi === 'hapus_semua_guru') {
        $konf = strtoupper(trim((string) ($_POST['konfirmasi_teks'] ?? '')));
        $adminId = (int) $user['id'];
        if ($konf !== 'HAPUS') {
            set_flash('error', 'Konfirmasi tidak sesuai. Ketik HAPUS untuk menghapus semua data guru.');
        } else {
            try {
                $pdo->beginTransaction();
                $pdo->exec('DELETE FROM penilaian_siswa');
                $pdo->exec('DELETE FROM absensi_siswa');
                $pdo->exec('DELETE FROM jurnal_mengajar');
                $pdo->exec('DELETE FROM absensi_guru');
                $pdo->exec('DELETE FROM jadwal_mengajar');
                $stWali = $pdo->prepare('UPDATE kelas SET wali_kelas_id = NULL WHERE wali_kelas_id != ?');
                $stWali->execute([$adminId]);
                $stDelUsers = $pdo->prepare('DELETE FROM users WHERE id != ?');
                $stDelUsers->execute([$adminId]);
                $pdo->commit();
                set_flash('success', 'Seluruh akun guru/pengguna lain (selain Administrator yang sedang aktif) berhasil dihapus.');
            } catch (PDOException $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                set_flash('error', 'Gagal menghapus data guru: ' . $e->getMessage());
            }
        }
        header('Location: admin_master.php?tab=hapus_data');
        exit;
    }

    if ($aksi === 'hapus_semua_transaksi') {
        $konf = strtoupper(trim((string) ($_POST['konfirmasi_teks'] ?? '')));
        if ($konf !== 'HAPUS') {
            set_flash('error', 'Konfirmasi tidak sesuai. Ketik HAPUS untuk menghapus semua riwayat absensi, jurnal & nilai.');
        } else {
            try {
                $pdo->beginTransaction();
                $pdo->exec('DELETE FROM penilaian_siswa');
                $pdo->exec('DELETE FROM absensi_siswa');
                $pdo->exec('DELETE FROM jurnal_mengajar');
                $pdo->exec('DELETE FROM absensi_guru');
                $pdo->commit();
                set_flash('success', 'Seluruh data absensi guru, jurnal mengajar, absensi siswa, dan penilaian berhasil dihapus.');
            } catch (PDOException $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                set_flash('error', 'Gagal menghapus riwayat transaksi: ' . $e->getMessage());
            }
        }
        header('Location: admin_master.php?tab=hapus_data');
        exit;
    }

    if ($aksi === 'hapus_semua_data_total') {
        $konf = strtoupper(trim((string) ($_POST['konfirmasi_teks'] ?? '')));
        $adminId = (int) $user['id'];
        if ($konf !== 'HAPUS') {
            set_flash('error', 'Konfirmasi tidak sesuai. Ketik HAPUS untuk menghapus semua data.');
        } else {
            try {
                $pdo->beginTransaction();
                $pdo->exec('DELETE FROM penilaian_siswa');
                $pdo->exec('DELETE FROM absensi_siswa');
                $pdo->exec('DELETE FROM jurnal_mengajar');
                $pdo->exec('DELETE FROM absensi_guru');
                $pdo->exec('DELETE FROM jadwal_mengajar');
                $pdo->exec('DELETE FROM siswa');
                $pdo->exec('DELETE FROM kelas');
                $pdo->exec('DELETE FROM mapel');
                $stDelUsers = $pdo->prepare('DELETE FROM users WHERE id != ?');
                $stDelUsers->execute([$adminId]);
                $pdo->commit();
                set_flash('success', 'Semua data aplikasi berhasil dihapus (akun Administrator aktif dan pengaturan lokasi tetap dipertahankan).');
            } catch (PDOException $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                set_flash('error', 'Gagal menghapus semua data: ' . $e->getMessage());
            }
        }
        header('Location: admin_master.php?tab=hapus_data');
        exit;
    }

    // 7. RESTORE BACKUP JSON KHUSUS ADMINISTRATOR
    if ($aksi === 'restore_backup_json') {
        $konf = strtoupper(trim((string) ($_POST['konfirmasi_restore'] ?? '')));
        if ($konf !== 'PULIHKAN') {
            set_flash('error', 'Konfirmasi ditolak: Anda harus mengetik kata PULIHKAN.');
            header('Location: admin_master.php?tab=backup');
            exit;
        }
        if (empty($_FILES['file_backup_json']['tmp_name'])) {
            set_flash('error', 'Silakan pilih file backup JSON (.json) terlebih dahulu.');
            header('Location: admin_master.php?tab=backup');
            exit;
        }

        $rawJson = file_get_contents((string) $_FILES['file_backup_json']['tmp_name']);
        $decoded = json_decode((string) $rawJson, true);
        if (!is_array($decoded) || !isset($decoded['tables']) || !is_array($decoded['tables'])) {
            set_flash('error', 'Format file backup JSON tidak valid.');
            header('Location: admin_master.php?tab=backup');
            exit;
        }

        $orderedTables = [
            'pengaturan_sekolah',
            'users',
            'kelas',
            'mapel',
            'siswa',
            'jadwal_mengajar',
            'absensi_guru',
            'jurnal_mengajar',
            'absensi_siswa',
            'penilaian_siswa',
            'kategori_penilaian',
        ];
        ensure_kategori_penilaian_table($pdo);

        try {
            $pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
            $pdo->beginTransaction();

            foreach (array_reverse($orderedTables) as $tbl) {
                if (isset($decoded['tables'][$tbl]) && is_array($decoded['tables'][$tbl])) {
                    $pdo->exec("DELETE FROM `{$tbl}`");
                }
            }

            $restoredRows = 0;
            foreach ($orderedTables as $tbl) {
                $rows = $decoded['tables'][$tbl] ?? null;
                if (!is_array($rows) || empty($rows)) {
                    continue;
                }
                foreach ($rows as $r) {
                    if (!is_array($r) || empty($r)) {
                        continue;
                    }
                    $cols = array_keys($r);
                    $colList = implode(', ', array_map(static fn(string $c): string => "`{$c}`", $cols));
                    $placeholders = implode(', ', array_fill(0, count($cols), '?'));
                    $stmtIns = $pdo->prepare("INSERT INTO `{$tbl}` ({$colList}) VALUES ({$placeholders})");
                    $stmtIns->execute(array_values($r));
                    $restoredRows++;
                }
            }

            $pdo->commit();
            $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
            set_flash('success', "Backup berhasil dipulihkan ({$restoredRows} baris data dari file JSON).");
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
            set_flash('error', 'Gagal memulihkan backup: ' . $e->getMessage());
        }
        header('Location: admin_master.php?tab=backup');
        exit;
    }

    // 8. SIMPAN HARI KERJA MINGGUAN PER GURU (KHUSUS ADMINISTRATOR)
    if ($aksi === 'simpan_hari_kerja_mingguan') {
        $guruId = (int) ($_POST['guru_id'] ?? 0);
        $weekAnchor = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($_POST['week_anchor'] ?? ''))
            ? (string) $_POST['week_anchor']
            : date('Y-m-d');
        $rawDays = is_array($_POST['hari_kerja'] ?? null) ? $_POST['hari_kerja'] : [];
        $allowedDays = all_days_id();
        $validDays = array_values(array_unique(array_filter(
            array_map(static fn($d): string => trim((string) $d), $rawDays),
            static fn(string $d): bool => in_array($d, $allowedDays, true)
        )));

        if ($guruId <= 0 || count($validDays) === 0) {
            set_flash('error', 'Pilih minimal 1 hari kerja mingguan untuk guru.');
        } else {
            $csv = implode(',', $validDays);
            $stUpd = $pdo->prepare('UPDATE users SET hari_kerja = ? WHERE id = ?');
            $stUpd->execute([$csv, $guruId]);
            set_flash('success', 'Jadwal hari kerja mingguan guru berhasil diperbarui (' . $csv . ').');
        }
        header('Location: admin_master.php?tab=kehadiran_mingguan&week=' . urlencode($weekAnchor));
        exit;
    }

    // 9. SIMPAN MATRIKS KEHADIRAN MINGGUAN GURU (KHUSUS ADMINISTRATOR)
    if ($aksi === 'simpan_kehadiran_mingguan') {
        $weekAnchor = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($_POST['week_anchor'] ?? ''))
            ? (string) $_POST['week_anchor']
            : date('Y-m-d');
        $statusGrid = is_array($_POST['status'] ?? null) ? $_POST['status'] : [];
        $ketGrid = is_array($_POST['ket'] ?? null) ? $_POST['ket'] : [];
        $allowedStatus = ['Belum', 'Hadir', 'Ijin', 'Sakit', 'Dinas Luar', 'Alfa'];
        $sekolahCfg = get_pengaturan_sekolah($pdo);
        $defaultJamMasuk = $sekolahCfg['jam_masuk_sekolah'] ?? '07:00:00';

        try {
            $pdo->beginTransaction();
            $stFind = $pdo->prepare('SELECT id, jam_masuk, jam_pulang FROM absensi_guru WHERE guru_id = ? AND tanggal = ? LIMIT 1');
            $stDel  = $pdo->prepare('DELETE FROM absensi_guru WHERE id = ?');
            $stUpdHadir = $pdo->prepare('UPDATE absensi_guru SET status = ?, keterangan = ?, jam_masuk = ? WHERE id = ?');
            $stUpdOther = $pdo->prepare('UPDATE absensi_guru SET status = ?, keterangan = ?, jam_masuk = NULL, jam_pulang = NULL WHERE id = ?');
            $stIns  = $pdo->prepare('INSERT INTO absensi_guru (guru_id, tanggal, jam_masuk, jam_pulang, status, keterangan, lat_masuk, lng_masuk) VALUES (?, ?, ?, NULL, ?, ?, NULL, NULL)');

            $savedCount = 0;
            foreach ($statusGrid as $gIdRaw => $datesMap) {
                $gId = (int) $gIdRaw;
                if ($gId <= 0 || !is_array($datesMap)) {
                    continue;
                }
                foreach ($datesMap as $tgl => $stValRaw) {
                    $tglStr = (string) $tgl;
                    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $tglStr)) {
                        continue;
                    }
                    $stVal = (string) $stValRaw;
                    if (!in_array($stVal, $allowedStatus, true)) {
                        continue;
                    }
                    $ketVal = trim((string) ($ketGrid[$gIdRaw][$tglStr] ?? ''));
                    $ketDb = $ketVal !== '' ? $ketVal : null;

                    $stFind->execute([$gId, $tglStr]);
                    $exist = $stFind->fetch();

                    if ($stVal === 'Belum') {
                        if ($exist) {
                            $stDel->execute([(int) $exist['id']]);
                            $savedCount++;
                        }
                        continue;
                    }

                    if ($exist) {
                        if ($stVal === 'Hadir') {
                            $jm = !empty($exist['jam_masuk']) ? $exist['jam_masuk'] : $defaultJamMasuk;
                            $stUpdHadir->execute(['Hadir', $ketDb, $jm, (int) $exist['id']]);
                        } else {
                            $stUpdOther->execute([$stVal, $ketDb, (int) $exist['id']]);
                        }
                    } else {
                        $jm = $stVal === 'Hadir' ? $defaultJamMasuk : null;
                        $stIns->execute([$gId, $tglStr, $jm, $stVal, $ketDb]);
                    }
                    $savedCount++;
                }
            }

            $pdo->commit();
            set_flash('success', "Kehadiran mingguan guru berhasil disimpan ({$savedCount} entri diperbarui).");
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            set_flash('error', 'Gagal menyimpan kehadiran mingguan: ' . $e->getMessage());
        }
        header('Location: admin_master.php?tab=kehadiran_mingguan&week=' . urlencode($weekAnchor));
        exit;
    }
}

// =============================================================================
// PENGAMBILAN DATA MASTER UNTUK TAMPILAN
// =============================================================================
$sekolah = get_pengaturan_sekolah($pdo);
$allKelas = $pdo->query('SELECT k.*, u.nama_lengkap AS nama_wali FROM kelas k LEFT JOIN users u ON u.id = k.wali_kelas_id ORDER BY k.nama_kelas ASC')->fetchAll();
$allMapel = $pdo->query('SELECT * FROM mapel ORDER BY nama_mapel ASC')->fetchAll();
$allUsers = $pdo->query('SELECT * FROM users ORDER BY role ASC, nama_lengkap ASC')->fetchAll();

// Filter Siswa
$filterKelasSiswa = isset($_GET['filter_kelas']) ? (int) $_GET['filter_kelas'] : 0;
$editSiswa = null;
if (isset($_GET['edit_siswa'])) {
    $stEdS = $pdo->prepare('SELECT * FROM siswa WHERE id = ? LIMIT 1');
    $stEdS->execute([(int) $_GET['edit_siswa']]);
    $editSiswa = $stEdS->fetch();
}

$sqlSiswa = 'SELECT s.*, k.nama_kelas FROM siswa s INNER JOIN kelas k ON k.id = s.kelas_id';
$pSiswa = [];
if ($filterKelasSiswa > 0) {
    $sqlSiswa .= ' WHERE s.kelas_id = ?';
    $pSiswa[] = $filterKelasSiswa;
}
$sqlSiswa .= ' ORDER BY k.nama_kelas ASC, s.nama_siswa ASC';
$stmtSiswa = $pdo->prepare($sqlSiswa);
$stmtSiswa->execute($pSiswa);
$allSiswa = $stmtSiswa->fetchAll();

// Edit Guru
$editGuru = null;
if (isset($_GET['edit_guru'])) {
    $stEdG = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $stEdG->execute([(int) $_GET['edit_guru']]);
    $editGuru = $stEdG->fetch();
}

// Data JSON untuk Export Excel per kolom via SheetJS
$siswaExportRows = array_map(static fn(array $s): array => [
    'NIS'           => (string) $s['nis'],
    'Nama Siswa'    => (string) $s['nama_siswa'],
    'Kelas'         => (string) $s['nama_kelas'],
    'Jenis Kelamin' => (string) $s['jenis_kelamin'],
    'Status Aktif'  => ((int) $s['status_aktif'] === 1 ? 'Aktif' : 'Non-Aktif'),
], $allSiswa);

$guruExportRows = array_map(static fn(array $u): array => [
    'NIP'           => (string) $u['nip'],
    'Nama Lengkap'  => (string) $u['nama_lengkap'],
    'No HP'         => (string) $u['no_hp'],
    'Jenis Kelamin' => (string) $u['jenis_kelamin'],
    'Jabatan'       => (string) $u['jabatan'],
    'Role'          => (string) $u['role'],
    'Status Aktif'  => ((int) $u['status_aktif'] === 1 ? 'Aktif' : 'Non-Aktif'),
], $allUsers);

// Data Kehadiran Mingguan Guru
$weekAnchor = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($_GET['week'] ?? ''))
    ? (string) $_GET['week']
    : date('Y-m-d');
$weekDates = get_week_dates($weekAnchor);
$weekStart = $weekDates[0]['tanggal'];
$weekEnd   = $weekDates[6]['tanggal'];
$prevWeekAnchor = date('Y-m-d', strtotime('-7 days', strtotime($weekStart)));
$nextWeekAnchor = date('Y-m-d', strtotime('+7 days', strtotime($weekStart)));

$activeTeachers = array_values(array_filter($allUsers, static fn(array $u): bool => (int) ($u['status_aktif'] ?? 1) === 1));
$stWeekAbs = $pdo->prepare('SELECT * FROM absensi_guru WHERE tanggal BETWEEN ? AND ?');
$stWeekAbs->execute([$weekStart, $weekEnd]);
$weeklyAbsMap = [];
foreach ($stWeekAbs->fetchAll() as $abRow) {
    $weeklyAbsMap[(int) $abRow['guru_id']][(string) $abRow['tanggal']] = $abRow;
}

require_once __DIR__ . '/includes/header.php';
?>

<div class="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-400/20 text-amber-200 border border-amber-300/30">
        Khusus Administrator
      </span>
      <h1 class="text-xl md:text-2xl font-bold mt-1.5">Kelola Data Master &amp; Lokasi GPS</h1>
      <p class="text-xs md:text-sm text-slate-300 mt-0.5">Pengaturan titik koordinat radius sekolah, siswa (Import/Export Excel), guru (Import/Export Excel), kelas &amp; mapel</p>
    </div>
    <a href="index.php" class="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-semibold text-white transition-colors">
      Kembali ke Beranda
    </a>
  </div>
</div>

<div class="px-4 md:px-8 -mt-4 space-y-5">
  <!-- Tab Navigasi -->
  <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-1.5 flex overflow-x-auto gap-1.5">
    <?php
      $tabLabels = [
        'lokasi'             => 'Lokasi, Radius & Jam',
        'siswa'              => 'Data Siswa',
        'guru'               => 'Data Guru',
        'kehadiran_mingguan' => 'Kehadiran Mingguan',
        'kelas_mapel'        => 'Kelas & Mapel',
        'backup'             => 'Backup Data',
        'hapus_data'         => 'Hapus Semua Data',
      ];
    ?>
    <?php foreach ($tabLabels as $tKey => $tLabel): ?>
      <a href="admin_master.php?tab=<?= $tKey ?>" class="px-4 py-2.5 rounded-xl text-xs md:text-sm font-semibold whitespace-nowrap transition-colors <?= $tab === $tKey ? ($tKey === 'hapus_data' ? 'bg-red-600 text-white' : ($tKey === 'backup' ? 'bg-emerald-600 text-white' : 'bg-[#1E293B] dark:bg-blue-600 text-white')) : ($tKey === 'hapus_data' ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700') ?>">
        <?= e($tLabel) ?>
      </a>
    <?php endforeach; ?>
    <a href="jadwal_guru.php" class="px-4 py-2.5 rounded-xl text-xs md:text-sm font-semibold whitespace-nowrap text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-700 ml-auto">
      Jadwal Mengajar Mandiri &rarr;
    </a>
  </div>

  <!-- TAB 1: LOKASI & RADIUS -->
  <?php if ($tab === 'lokasi'): ?>
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <!-- Pratinjau Lokasi Aktif -->
      <div class="lg:col-span-5 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Lokasi Aktif Saat Ini</h2>
          <span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 tabular-nums">
            Radius <?= (int) $sekolah['radius_meter'] ?>m
          </span>
        </div>

        <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600 space-y-2.5">
          <div class="text-sm font-bold text-slate-900 dark:text-white"><?= e($sekolah['nama_sekolah']) ?></div>
          <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed"><?= e($sekolah['alamat']) ?></p>
          <div class="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-600 text-xs font-mono tabular-nums">
            <div>
              <span class="text-slate-400 block text-[10px]">LATITUDE</span>
              <strong class="text-slate-800 dark:text-slate-100"><?= e((string) $sekolah['latitude']) ?></strong>
            </div>
            <div>
              <span class="text-slate-400 block text-[10px]">LONGITUDE</span>
              <strong class="text-slate-800 dark:text-slate-100"><?= e((string) $sekolah['longitude']) ?></strong>
            </div>
            <div>
              <span class="text-slate-400 block text-[10px]">JAM MASUK SEKOLAH</span>
              <strong class="text-emerald-700 dark:text-emerald-300"><?= e(format_jam($sekolah['jam_masuk_sekolah'] ?? '07:00:00')) ?> WIB</strong>
            </div>
            <div>
              <span class="text-slate-400 block text-[10px]">JAM PULANG SEKOLAH</span>
              <strong class="text-blue-700 dark:text-blue-300"><?= e(format_jam($sekolah['jam_pulang_sekolah'] ?? '15:00:00')) ?> WIB</strong>
            </div>
          </div>
        </div>

        <div class="p-4 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/40 text-xs text-blue-800 dark:text-blue-200 leading-relaxed">
          Seluruh guru hanya dapat melakukan absen masuk dan pulang apabila posisi GPS perangkat berada dalam jarak &le; <strong><?= (int) $sekolah['radius_meter'] ?> meter</strong> dari titik koordinat di atas menggunakan perhitungan Haversine. Jam masuk &amp; pulang hanya dapat diatur oleh Administrator.
        </div>
      </div>

      <!-- Form Entri / Perbarui Lokasi & Radius -->
      <div class="lg:col-span-7 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Entri &amp; Pengaturan Lokasi Sekolah</h2>
          <button type="button" onclick="ambilLokasiAdmin()" class="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/40 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 text-xs font-semibold flex items-center gap-1.5 transition-colors">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <span>Ambil Lokasi GPS Saat Ini</span>
          </button>
        </div>

        <div id="admin-gps-status" class="hidden mb-4 p-3 rounded-xl text-xs font-medium"></div>

        <form method="POST" action="admin_master.php?tab=lokasi" class="space-y-4">
          <?= csrf_field() ?>
          <input type="hidden" name="aksi" value="simpan_lokasi">

          <div>
            <label for="nama_sekolah" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Nama Lokasi / Sekolah</label>
            <input type="text" id="nama_sekolah" name="nama_sekolah" required value="<?= e($sekolah['nama_sekolah']) ?>" class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
          </div>

          <div>
            <label for="alamat_sekolah" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Alamat Lengkap</label>
            <textarea id="alamat_sekolah" name="alamat" rows="2" required class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"><?= e($sekolah['alamat']) ?></textarea>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label for="input-lat" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Latitude (-90 s.d. 90)</label>
              <input type="number" step="0.0000001" min="-90" max="90" id="input-lat" name="latitude" required value="<?= e((string) $sekolah['latitude']) ?>" class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono text-slate-900 dark:text-white">
            </div>
            <div>
              <label for="input-lng" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Longitude (-180 s.d. 180)</label>
              <input type="number" step="0.0000001" min="-180" max="180" id="input-lng" name="longitude" required value="<?= e((string) $sekolah['longitude']) ?>" class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono text-slate-900 dark:text-white">
            </div>
          </div>

          <div>
            <label for="input-radius" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Radius Absensi (meter: 10 - 5000)</label>
            <input type="number" min="10" max="5000" id="input-radius" name="radius_meter" required value="<?= (int) $sekolah['radius_meter'] ?>" class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono text-slate-900 dark:text-white">
            <div class="flex flex-wrap items-center gap-2 mt-2">
              <span class="text-[11px] text-slate-400">Preset cepat:</span>
              <?php foreach ([50, 100, 150, 200] as $preset): ?>
                <button type="button" onclick="document.getElementById('input-radius').value = <?= $preset ?>" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200">
                  <?= $preset ?>m
                </button>
              <?php endforeach; ?>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label for="input-jam-masuk" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Jam Masuk Sekolah (Khusus Admin)</label>
              <input type="time" id="input-jam-masuk" name="jam_masuk_sekolah" required value="<?= e(substr((string) ($sekolah['jam_masuk_sekolah'] ?? '07:00:00'), 0, 5)) ?>" class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono text-slate-900 dark:text-white">
            </div>
            <div>
              <label for="input-jam-pulang" class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Jam Pulang Sekolah (Khusus Admin)</label>
              <input type="time" id="input-jam-pulang" name="jam_pulang_sekolah" required value="<?= e(substr((string) ($sekolah['jam_pulang_sekolah'] ?? '15:00:00'), 0, 5)) ?>" class="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono text-slate-900 dark:text-white">
            </div>
          </div>

          <button type="submit" class="w-full py-3 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm transition-colors">
            Simpan Lokasi, Radius &amp; Jam Sekolah
          </button>
        </form>
      </div>
    </div>

  <!-- TAB 2: DATA SISWA (DENGAN IMPORT & EXPORT EXCEL PER KOLOM) -->
  <?php elseif ($tab === 'siswa'): ?>
    <!-- Panel Import / Export Excel Siswa -->
    <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Import &amp; Export Excel Data Siswa (Per Kolom)</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Kolom wajib Excel: <span class="font-mono font-semibold text-slate-700 dark:text-slate-200">NIS | Nama Siswa | Kelas | Jenis Kelamin | Status Aktif</span>
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="downloadTemplateSiswa()" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors">
            Download Template (.xlsx)
          </button>
          <button type="button" onclick="exportDataSiswaExcel()" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors">
            Export Data Siswa (.xlsx)
          </button>
          <a href="admin_master.php?tab=siswa&export=excel" class="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700">
            Export (.xls)
          </a>
        </div>
      </div>

      <form id="form-import-siswa" method="POST" action="admin_master.php?tab=siswa" class="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-700">
        <?= csrf_field() ?>
        <input type="hidden" name="aksi" value="import_siswa_excel">
        <input type="hidden" name="import_json" id="import-siswa-json" value="[]">
        <div class="flex-1 min-w-[220px]">
          <input type="file" id="file-import-siswa" accept=".xlsx,.xls,.csv" onchange="handleFileImportSiswa(event)" class="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 dark:file:bg-blue-900/40 dark:file:text-blue-300 hover:file:bg-blue-100">
        </div>
        <span id="import-siswa-info" class="text-xs text-slate-500 dark:text-slate-400"></span>
        <button type="submit" id="btn-submit-import-siswa" disabled class="px-4 py-2 rounded-xl bg-[#1E293B] dark:bg-blue-600 text-white text-xs font-semibold disabled:opacity-40 transition-opacity">
          Proses Import Siswa
        </button>
      </form>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <!-- Form Tambah / Edit Siswa -->
      <div class="lg:col-span-4 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 h-fit">
        <h2 class="text-base font-bold text-slate-900 dark:text-white mb-4">
          <?= $editSiswa ? 'Edit Data Siswa' : 'Tambah Siswa Baru' ?>
        </h2>
        <form method="POST" action="admin_master.php?tab=siswa" class="space-y-3.5">
          <?= csrf_field() ?>
          <input type="hidden" name="aksi" value="simpan_siswa">
          <input type="hidden" name="siswa_id" value="<?= $editSiswa ? (int) $editSiswa['id'] : 0 ?>">

          <div>
            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">NIS</label>
            <input type="text" name="nis" required value="<?= e($editSiswa['nis'] ?? '') ?>" placeholder="Contoh: 2025016" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono text-slate-900 dark:text-white">
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Nama Siswa</label>
            <input type="text" name="nama_siswa" required value="<?= e($editSiswa['nama_siswa'] ?? '') ?>" placeholder="Nama lengkap siswa" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Kelas</label>
            <select name="kelas_id" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
              <?php foreach ($allKelas as $k): ?>
                <option value="<?= (int) $k['id'] ?>" <?= ($editSiswa && (int) $editSiswa['kelas_id'] === (int) $k['id']) ? 'selected' : '' ?>>
                  <?= e($k['nama_kelas']) ?>
                </option>
              <?php endforeach; ?>
            </select>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Jenis Kelamin</label>
              <select name="jenis_kelamin" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
                <option value="L" <?= ($editSiswa['jenis_kelamin'] ?? 'L') === 'L' ? 'selected' : '' ?>>Laki-laki (L)</option>
                <option value="P" <?= ($editSiswa['jenis_kelamin'] ?? '') === 'P' ? 'selected' : '' ?>>Perempuan (P)</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Status</label>
              <select name="status_aktif" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
                <option value="1" <?= ((int) ($editSiswa['status_aktif'] ?? 1)) === 1 ? 'selected' : '' ?>>Aktif</option>
                <option value="0" <?= ((int) ($editSiswa['status_aktif'] ?? 1)) === 0 ? 'selected' : '' ?>>Non-Aktif</option>
              </select>
            </div>
          </div>

          <div class="flex gap-2 pt-1">
            <?php if ($editSiswa): ?>
              <a href="admin_master.php?tab=siswa" class="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200">Batal</a>
            <?php endif; ?>
            <button type="submit" class="flex-1 py-2.5 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold">
              <?= $editSiswa ? 'Perbarui Siswa' : 'Tambah Siswa' ?>
            </button>
          </div>
        </form>
      </div>

      <!-- Daftar Siswa -->
      <div class="lg:col-span-8 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Daftar Siswa (<?= count($allSiswa) ?>)</h2>
          <form method="GET" action="admin_master.php" class="flex items-center gap-2">
            <input type="hidden" name="tab" value="siswa">
            <select name="filter_kelas" onchange="this.form.submit()" class="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-xs text-slate-900 dark:text-white">
              <option value="0">Semua Kelas</option>
              <?php foreach ($allKelas as $k): ?>
                <option value="<?= (int) $k['id'] ?>" <?= $filterKelasSiswa === (int) $k['id'] ? 'selected' : '' ?>>
                  Kelas <?= e($k['nama_kelas']) ?>
                </option>
              <?php endforeach; ?>
            </select>
          </form>
        </div>

        <div class="divide-y divide-slate-100 dark:divide-slate-700">
          <?php foreach ($allSiswa as $s): ?>
            <div class="py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div class="flex items-center gap-2">
                  <span class="text-sm font-bold text-slate-900 dark:text-white"><?= e($s['nama_siswa']) ?></span>
                  <?php if ((int) $s['status_aktif'] !== 1): ?>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200 text-slate-600">Non-Aktif</span>
                  <?php endif; ?>
                </div>
                <div class="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                  NIS <?= e($s['nis']) ?> &bull; Kelas <?= e($s['nama_kelas']) ?> &bull; <?= $s['jenis_kelamin'] === 'L' ? 'Laki-laki' : 'Perempuan' ?>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <a href="admin_master.php?tab=siswa&edit_siswa=<?= (int) $s['id'] ?>" class="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-xs font-semibold">Edit</a>
                <form method="POST" action="admin_master.php?tab=siswa" onsubmit="return confirm('Hapus siswa ini?')">
                  <?= csrf_field() ?>
                  <input type="hidden" name="aksi" value="hapus_siswa">
                  <input type="hidden" name="siswa_id" value="<?= (int) $s['id'] ?>">
                  <button type="submit" class="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-300 text-xs font-semibold">Hapus</button>
                </form>
              </div>
            </div>
          <?php endforeach; ?>
        </div>
      </div>
    </div>

  <!-- TAB 3: DATA GURU (DENGAN IMPORT & EXPORT EXCEL PER KOLOM) -->
  <?php elseif ($tab === 'guru'): ?>
    <!-- Panel Import / Export Excel Guru -->
    <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-base font-bold text-slate-900 dark:text-white">Import &amp; Export Excel Data Guru (Per Kolom)</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Kolom Excel: <span class="font-mono font-semibold text-slate-700 dark:text-slate-200">NIP | Nama Lengkap | No HP | Jenis Kelamin | Jabatan | Role | Password | Status Aktif</span>
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="downloadTemplateGuru()" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors">
            Download Template (.xlsx)
          </button>
          <button type="button" onclick="exportDataGuruExcel()" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors">
            Export Data Guru (.xlsx)
          </button>
          <a href="admin_master.php?tab=guru&export=excel" class="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700">
            Export (.xls)
          </a>
        </div>
      </div>

      <form id="form-import-guru" method="POST" action="admin_master.php?tab=guru" class="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-700">
        <?= csrf_field() ?>
        <input type="hidden" name="aksi" value="import_guru_excel">
        <input type="hidden" name="import_json" id="import-guru-json" value="[]">
        <div class="flex-1 min-w-[220px]">
          <input type="file" id="file-import-guru" accept=".xlsx,.xls,.csv" onchange="handleFileImportGuru(event)" class="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 dark:file:bg-blue-900/40 dark:file:text-blue-300 hover:file:bg-blue-100">
        </div>
        <span id="import-guru-info" class="text-xs text-slate-500 dark:text-slate-400"></span>
        <button type="submit" id="btn-submit-import-guru" disabled class="px-4 py-2 rounded-xl bg-[#1E293B] dark:bg-blue-600 text-white text-xs font-semibold disabled:opacity-40 transition-opacity">
          Proses Import Guru
        </button>
      </form>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div class="lg:col-span-5 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 h-fit">
        <h2 class="text-base font-bold text-slate-900 dark:text-white mb-4">
          <?= $editGuru ? 'Edit Data Guru / Pengguna' : 'Tambah Guru / Pengguna' ?>
        </h2>
        <form method="POST" action="admin_master.php?tab=guru" class="space-y-3.5">
          <?= csrf_field() ?>
          <input type="hidden" name="aksi" value="simpan_guru">
          <input type="hidden" name="user_id" value="<?= $editGuru ? (int) $editGuru['id'] : 0 ?>">

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">NIP</label>
              <input type="text" name="nip" required value="<?= e($editGuru['nip'] ?? '') ?>" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono text-slate-900 dark:text-white">
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">No. HP (Untuk Login)</label>
              <input type="text" name="no_hp" required value="<?= e($editGuru['no_hp'] ?? '') ?>" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono text-slate-900 dark:text-white">
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Nama Lengkap (dengan gelar)</label>
            <input type="text" name="nama_lengkap" required value="<?= e($editGuru['nama_lengkap'] ?? '') ?>" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Jabatan</label>
            <input type="text" name="jabatan" required value="<?= e($editGuru['jabatan'] ?? '') ?>" placeholder="Contoh: Guru Matematika" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
          </div>

          <div class="grid grid-cols-3 gap-2.5">
            <div>
              <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Kelamin</label>
              <select name="jenis_kelamin" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
                <option value="L" <?= ($editGuru['jenis_kelamin'] ?? 'L') === 'L' ? 'selected' : '' ?>>L</option>
                <option value="P" <?= ($editGuru['jenis_kelamin'] ?? '') === 'P' ? 'selected' : '' ?>>P</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Role</label>
              <select name="role" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
                <option value="guru" <?= ($editGuru['role'] ?? 'guru') === 'guru' ? 'selected' : '' ?>>Guru</option>
                <option value="admin" <?= ($editGuru['role'] ?? '') === 'admin' ? 'selected' : '' ?>>Admin</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Status</label>
              <select name="status_aktif" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
                <option value="1" <?= ((int) ($editGuru['status_aktif'] ?? 1)) === 1 ? 'selected' : '' ?>>Aktif</option>
                <option value="0" <?= ((int) ($editGuru['status_aktif'] ?? 1)) === 0 ? 'selected' : '' ?>>Non-Aktif</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              <?= $editGuru ? 'Reset Password (kosongkan jika tidak diubah)' : 'Password Awal (min. 6 karakter)' ?>
            </label>
            <input type="password" name="password" <?= $editGuru ? '' : 'required' ?> minlength="6" placeholder="******" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
          </div>

          <div class="flex gap-2 pt-1">
            <?php if ($editGuru): ?>
              <a href="admin_master.php?tab=guru" class="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200">Batal</a>
            <?php endif; ?>
            <button type="submit" class="flex-1 py-2.5 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold">
              <?= $editGuru ? 'Perbarui Pengguna' : 'Simpan Pengguna' ?>
            </button>
          </div>
        </form>
      </div>

      <div class="lg:col-span-7 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
        <h2 class="text-base font-bold text-slate-900 dark:text-white mb-4">Daftar Guru &amp; Administrator (<?= count($allUsers) ?>)</h2>
        <div class="divide-y divide-slate-100 dark:divide-slate-700">
          <?php foreach ($allUsers as $u): ?>
            <div class="py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-sm font-bold text-slate-900 dark:text-white"><?= e($u['nama_lengkap']) ?></span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold <?= $u['role'] === 'admin' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' ?>">
                    <?= $u['role'] === 'admin' ? 'Administrator' : 'Guru' ?>
                  </span>
                  <?php if ((int) $u['status_aktif'] !== 1): ?>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200 text-slate-600">Non-Aktif</span>
                  <?php endif; ?>
                </div>
                <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <?= e($u['jabatan']) ?> &bull; <span class="font-mono">HP: <?= e($u['no_hp']) ?></span>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <a href="admin_master.php?tab=guru&edit_guru=<?= (int) $u['id'] ?>" class="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-xs font-semibold">Edit</a>
                <?php if ((int) $u['id'] !== (int) $user['id']): ?>
                  <form method="POST" action="admin_master.php?tab=guru" onsubmit="return confirm('Hapus pengguna ini?')">
                    <?= csrf_field() ?>
                    <input type="hidden" name="aksi" value="hapus_guru">
                    <input type="hidden" name="user_id" value="<?= (int) $u['id'] ?>">
                    <button type="submit" class="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-300 text-xs font-semibold">Hapus</button>
                  </form>
                <?php endif; ?>
              </div>
            </div>
          <?php endforeach; ?>
        </div>
      </div>
    </div>

  <!-- TAB 3B: KEHADIRAN MINGGUAN GURU (KHUSUS ADMINISTRATOR) -->
  <?php elseif ($tab === 'kehadiran_mingguan'): ?>
    <div class="space-y-5">
      <!-- Bagian 1: Pengaturan Hari Kerja Mingguan Per Guru -->
      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
        <div>
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
            Pengaturan Hari Wajib Hadir Guru
          </span>
          <h2 class="text-base font-bold text-slate-900 dark:text-white mt-1.5">Tentukan Hari Kerja Mingguan Tiap Guru</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Centang hari aktif (Senin s.d. Minggu) untuk masing-masing guru. Pengaturan ini tampil di Beranda &amp; Absen GPS serta digunakan tombol isi cepat.</p>
        </div>

        <div class="divide-y divide-slate-100 dark:divide-slate-700">
          <?php foreach ($activeTeachers as $t): ?>
            <?php $hkList = parse_hari_kerja($t['hari_kerja'] ?? null); ?>
            <form method="POST" action="admin_master.php?tab=kehadiran_mingguan&week=<?= urlencode($weekStart) ?>" class="py-3.5 flex flex-wrap items-center justify-between gap-3">
              <?= csrf_field() ?>
              <input type="hidden" name="aksi" value="simpan_hari_kerja_mingguan">
              <input type="hidden" name="guru_id" value="<?= (int) $t['id'] ?>">
              <input type="hidden" name="week_anchor" value="<?= e($weekStart) ?>">

              <div class="min-w-[200px]">
                <div class="text-sm font-bold text-slate-900 dark:text-white"><?= e($t['nama_lengkap']) ?></div>
                <div class="text-xs text-slate-500 dark:text-slate-400"><?= e($t['jabatan']) ?> &bull; <?= $t['role'] === 'admin' ? 'Administrator' : 'Guru' ?></div>
              </div>

              <div class="flex flex-wrap items-center gap-1.5">
                <?php foreach (all_days_id() as $dayName): ?>
                  <?php $checked = in_array($dayName, $hkList, true); ?>
                  <label class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors <?= $checked ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-200' : 'bg-slate-50 dark:bg-slate-700/40 border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-400' ?>">
                    <input type="checkbox" name="hari_kerja[]" value="<?= e($dayName) ?>" <?= $checked ? 'checked' : '' ?> class="accent-blue-600">
                    <span><?= e(substr($dayName, 0, 3)) ?></span>
                  </label>
                <?php endforeach; ?>
              </div>

              <button type="submit" class="px-3.5 py-2 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 text-white text-xs font-semibold shrink-0">
                Simpan Hari Kerja
              </button>
            </form>
          <?php endforeach; ?>
        </div>
      </div>

      <!-- Bagian 2: Matriks Kehadiran Mingguan Guru -->
      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-slate-900 dark:text-white">Matriks Kehadiran Guru Mingguan</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Periode: <strong class="text-slate-800 dark:text-slate-100"><?= e(tanggal_indonesia($weekStart)) ?> &ndash; <?= e(tanggal_indonesia($weekEnd)) ?></strong>
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <a href="admin_master.php?tab=kehadiran_mingguan&week=<?= urlencode($prevWeekAnchor) ?>" class="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200">
              &larr; Minggu Lalu
            </a>
            <form method="GET" action="admin_master.php" class="flex items-center gap-1.5">
              <input type="hidden" name="tab" value="kehadiran_mingguan">
              <input type="date" name="week" value="<?= e($weekStart) ?>" onchange="this.form.submit()" class="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-xs font-mono text-slate-900 dark:text-white">
            </form>
            <a href="admin_master.php?tab=kehadiran_mingguan&week=<?= urlencode(date('Y-m-d')) ?>" class="px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-200 text-xs font-semibold">
              Minggu Ini
            </a>
            <a href="admin_master.php?tab=kehadiran_mingguan&week=<?= urlencode($nextWeekAnchor) ?>" class="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200">
              Minggu Depan &rarr;
            </a>
            <button type="button" onclick="isiHadirSesuaiHariKerja()" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">
              Isi Hadir Sesuai Hari Kerja
            </button>
          </div>
        </div>

        <form method="POST" action="admin_master.php?tab=kehadiran_mingguan&week=<?= urlencode($weekStart) ?>" class="space-y-4">
          <?= csrf_field() ?>
          <input type="hidden" name="aksi" value="simpan_kehadiran_mingguan">
          <input type="hidden" name="week_anchor" value="<?= e($weekStart) ?>">

          <div class="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-2xl">
            <table class="w-full text-xs text-left min-w-[960px]">
              <thead class="bg-slate-50 dark:bg-slate-700/60 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-200">
                <tr>
                  <th class="py-3 px-3 font-bold sticky left-0 bg-slate-50 dark:bg-slate-800 z-10 min-w-[190px]">Nama Guru</th>
                  <?php foreach ($weekDates as $wd): ?>
                    <th class="py-2.5 px-2 text-center font-bold min-w-[125px]">
                      <div><?= e($wd['hari']) ?></div>
                      <div class="text-[10px] font-mono font-normal text-slate-400"><?= e($wd['label']) ?></div>
                    </th>
                  <?php endforeach; ?>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-700">
                <?php foreach ($activeTeachers as $t): ?>
                  <?php
                    $gId = (int) $t['id'];
                    $hkList = parse_hari_kerja($t['hari_kerja'] ?? null);
                  ?>
                  <tr class="hover:bg-slate-50/50 dark:hover:bg-slate-700/20">
                    <td class="py-3 px-3 sticky left-0 bg-white dark:bg-slate-800 z-10 border-r border-slate-100 dark:border-slate-700">
                      <div class="font-bold text-slate-900 dark:text-white"><?= e($t['nama_lengkap']) ?></div>
                      <div class="text-[10px] text-slate-400 mt-0.5">Hari kerja: <?= e(implode(', ', array_map(static fn(string $d): string => substr($d, 0, 3), $hkList))) ?></div>
                    </td>
                    <?php foreach ($weekDates as $wd): ?>
                      <?php
                        $tgl = $wd['tanggal'];
                        $hari = $wd['hari'];
                        $isWorkDay = in_array($hari, $hkList, true);
                        $cellRow = $weeklyAbsMap[$gId][$tgl] ?? null;
                        $curSt = $cellRow ? (string) $cellRow['status'] : 'Belum';
                        $curKet = $cellRow ? (string) ($cellRow['keterangan'] ?? '') : '';
                      ?>
                      <td class="p-2 align-top <?= $isWorkDay ? '' : 'bg-slate-50/80 dark:bg-slate-900/40' ?>">
                        <div class="space-y-1">
                          <select
                            name="status[<?= $gId ?>][<?= e($tgl) ?>]"
                            data-weekly-select="1"
                            data-hari="<?= e($hari) ?>"
                            data-hari-kerja="<?= e(implode(',', $hkList)) ?>"
                            class="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-[11px] font-semibold text-slate-800 dark:text-white"
                          >
                            <?php foreach (['Belum', 'Hadir', 'Ijin', 'Sakit', 'Dinas Luar', 'Alfa'] as $stOpt): ?>
                              <option value="<?= e($stOpt) ?>" <?= $curSt === $stOpt ? 'selected' : '' ?>><?= e($stOpt) ?></option>
                            <?php endforeach; ?>
                          </select>
                          <input
                            type="text"
                            name="ket[<?= $gId ?>][<?= e($tgl) ?>]"
                            value="<?= e($curKet) ?>"
                            placeholder="Ket. opsional"
                            class="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-[10px] text-slate-700 dark:text-slate-200"
                          >
                        </div>
                      </td>
                    <?php endforeach; ?>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3">
            <p class="text-[11px] text-slate-500 dark:text-slate-400">
              Memilih status <strong>Belum</strong> akan menghapus catatan kehadiran pada tanggal tersebut. Status <strong>Hadir</strong> memakai jam masuk default sekolah (<?= e(format_jam($sekolah['jam_masuk_sekolah'] ?? '07:00:00')) ?>) jika belum ada jam masuk GPS.
            </p>
            <button type="submit" class="px-5 py-2.5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold">
              Simpan Kehadiran Mingguan
            </button>
          </div>
        </form>
      </div>
    </div>

  <!-- TAB 4: KELAS & MAPEL -->
  <?php elseif ($tab === 'kelas_mapel'): ?>
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <!-- Kelola Kelas -->
      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
        <h2 class="text-base font-bold text-slate-900 dark:text-white">Kelola Kelas</h2>
        <form method="POST" action="admin_master.php?tab=kelas_mapel" class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <?= csrf_field() ?>
          <input type="hidden" name="aksi" value="simpan_kelas">
          <input type="text" name="nama_kelas" required placeholder="Nama Kelas (mis: VIII-B)" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
          <select name="wali_kelas_id" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
            <option value="0">-- Pilih Wali Kelas --</option>
            <?php foreach ($allUsers as $u): ?>
              <option value="<?= (int) $u['id'] ?>"><?= e($u['nama_lengkap']) ?></option>
            <?php endforeach; ?>
          </select>
          <button type="submit" class="py-2 px-4 rounded-xl bg-[#1E293B] dark:bg-blue-600 text-white text-xs font-semibold">Tambah Kelas</button>
        </form>

        <div class="divide-y divide-slate-100 dark:divide-slate-700 pt-2">
          <?php foreach ($allKelas as $k): ?>
            <div class="py-3 flex items-center justify-between gap-2">
              <div>
                <div class="text-sm font-bold text-slate-900 dark:text-white">Kelas <?= e($k['nama_kelas']) ?></div>
                <div class="text-xs text-slate-500 dark:text-slate-400">Wali: <?= e($k['nama_wali'] ?? '-') ?></div>
              </div>
              <form method="POST" action="admin_master.php?tab=kelas_mapel" onsubmit="return confirm('Hapus kelas ini?')">
                <?= csrf_field() ?>
                <input type="hidden" name="aksi" value="hapus_kelas">
                <input type="hidden" name="kelas_id" value="<?= (int) $k['id'] ?>">
                <button type="submit" class="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-300 text-xs font-semibold">Hapus</button>
              </form>
            </div>
          <?php endforeach; ?>
        </div>
      </div>

      <!-- Kelola Mata Pelajaran -->
      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-4">
        <h2 class="text-base font-bold text-slate-900 dark:text-white">Kelola Mata Pelajaran</h2>
        <form method="POST" action="admin_master.php?tab=kelas_mapel" class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <?= csrf_field() ?>
          <input type="hidden" name="aksi" value="simpan_mapel">
          <input type="text" name="kode_mapel" required placeholder="Kode (mis: PPKN)" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono text-slate-900 dark:text-white">
          <input type="text" name="nama_mapel" required placeholder="Nama Mata Pelajaran" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white">
          <button type="submit" class="py-2 px-4 rounded-xl bg-[#1E293B] dark:bg-blue-600 text-white text-xs font-semibold">Tambah Mapel</button>
        </form>

        <div class="divide-y divide-slate-100 dark:divide-slate-700 pt-2">
          <?php foreach ($allMapel as $m): ?>
            <div class="py-3 flex items-center justify-between gap-2">
              <div>
                <span class="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-700 font-mono text-xs font-semibold text-slate-700 dark:text-slate-200 mr-2"><?= e($m['kode_mapel']) ?></span>
                <span class="text-sm font-bold text-slate-900 dark:text-white"><?= e($m['nama_mapel']) ?></span>
              </div>
              <form method="POST" action="admin_master.php?tab=kelas_mapel" onsubmit="return confirm('Hapus mata pelajaran ini?')">
                <?= csrf_field() ?>
                <input type="hidden" name="aksi" value="hapus_mapel">
                <input type="hidden" name="mapel_id" value="<?= (int) $m['id'] ?>">
                <button type="submit" class="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-300 text-xs font-semibold">Hapus</button>
              </form>
            </div>
          <?php endforeach; ?>
        </div>
      </div>
    </div>
  <!-- TAB 5: HAPUS SEMUA DATA (KHUSUS ADMINISTRATOR) -->
  <?php elseif ($tab === 'hapus_data'): ?>
    <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-red-200 dark:border-red-900/50 p-5 md:p-6 space-y-5">
      <div>
        <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
          Zona Berbahaya &bull; Khusus Administrator
        </span>
        <h2 class="text-lg font-bold text-slate-900 dark:text-white mt-2">Hapus Semua Data</h2>
        <p class="text-xs text-slate-600 dark:text-slate-300 mt-1">
          Tindakan penghapusan massal bersifat permanen dan tidak dapat dibatalkan. Ketik kata <strong>HAPUS</strong> pada kolom konfirmasi sebelum mengeksekusi.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <form method="POST" action="admin_master.php?tab=hapus_data" onsubmit="return confirm('Yakin ingin menghapus SELURUH data siswa?')" class="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-700/30 space-y-3">
          <?= csrf_field() ?>
          <input type="hidden" name="aksi" value="hapus_semua_siswa">
          <div>
            <h3 class="text-sm font-bold text-slate-900 dark:text-white">Hapus Semua Data Siswa</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Menghapus seluruh data siswa beserta absensi &amp; nilai siswa terkait.</p>
          </div>
          <input type="text" name="konfirmasi_teks" required placeholder="Ketik HAPUS untuk konfirmasi" class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-mono">
          <button type="submit" class="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold">Hapus Semua Siswa</button>
        </form>

        <form method="POST" action="admin_master.php?tab=hapus_data" onsubmit="return confirm('Yakin ingin menghapus SELURUH akun guru & pengguna lain?')" class="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-700/30 space-y-3">
          <?= csrf_field() ?>
          <input type="hidden" name="aksi" value="hapus_semua_guru">
          <div>
            <h3 class="text-sm font-bold text-slate-900 dark:text-white">Hapus Semua Data Guru</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Menghapus seluruh akun guru/pengguna selain akun Administrator Anda yang sedang login.</p>
          </div>
          <input type="text" name="konfirmasi_teks" required placeholder="Ketik HAPUS untuk konfirmasi" class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-mono">
          <button type="submit" class="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold">Hapus Semua Guru</button>
        </form>

        <form method="POST" action="admin_master.php?tab=hapus_data" onsubmit="return confirm('Yakin ingin menghapus SELURUH riwayat absensi, jurnal, dan nilai?')" class="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-700/30 space-y-3">
          <?= csrf_field() ?>
          <input type="hidden" name="aksi" value="hapus_semua_transaksi">
          <div>
            <h3 class="text-sm font-bold text-slate-900 dark:text-white">Hapus Semua Absensi, Jurnal &amp; Nilai</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Mengosongkan riwayat absensi guru, jurnal mengajar, absensi siswa &amp; nilai (data master tetap utuh).</p>
          </div>
          <input type="text" name="konfirmasi_teks" required placeholder="Ketik HAPUS untuk konfirmasi" class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-mono">
          <button type="submit" class="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold">Kosongkan Riwayat Transaksi</button>
        </form>

        <form method="POST" action="admin_master.php?tab=hapus_data" onsubmit="return confirm('PERINGATAN KERAS: Hapus SEMUA DATA sekaligus (Siswa, Guru, Kelas, Mapel, Jadwal, Absensi, Jurnal, Nilai)?')" class="p-4 rounded-2xl border-2 border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-900/20 space-y-3">
          <?= csrf_field() ?>
          <input type="hidden" name="aksi" value="hapus_semua_data_total">
          <div>
            <h3 class="text-sm font-bold text-red-700 dark:text-red-300">Hapus Semua Data (Reset Total)</h3>
            <p class="text-xs text-red-600 dark:text-red-300/90 mt-0.5">Menghapus seluruh Siswa, Guru (selain akun Anda), Kelas, Mapel, Jadwal, Absensi, Jurnal &amp; Nilai. Lokasi sekolah tetap dipertahankan.</p>
          </div>
          <input type="text" name="konfirmasi_teks" required placeholder="Ketik HAPUS untuk Reset Total" class="w-full px-3 py-2 rounded-xl border border-red-300 dark:border-red-700 bg-white dark:bg-slate-800 text-xs font-mono">
          <button type="submit" class="w-full py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold">Hapus Semua Data Sekarang</button>
        </form>
      </div>
    </div>
  <!-- TAB 6: BACKUP & RESTORE DATA (KHUSUS ADMINISTRATOR) -->
  <?php elseif ($tab === 'backup'): ?>
    <?php
      ensure_kategori_penilaian_table($pdo);
      $backupSummary = [
          'Pengguna / Guru'       => (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn(),
          'Kelas'                 => (int) $pdo->query('SELECT COUNT(*) FROM kelas')->fetchColumn(),
          'Mata Pelajaran'        => (int) $pdo->query('SELECT COUNT(*) FROM mapel')->fetchColumn(),
          'Siswa'                 => (int) $pdo->query('SELECT COUNT(*) FROM siswa')->fetchColumn(),
          'Jadwal Mengajar'       => (int) $pdo->query('SELECT COUNT(*) FROM jadwal_mengajar')->fetchColumn(),
          'Absensi Guru'          => (int) $pdo->query('SELECT COUNT(*) FROM absensi_guru')->fetchColumn(),
          'Jurnal Mengajar'       => (int) $pdo->query('SELECT COUNT(*) FROM jurnal_mengajar')->fetchColumn(),
          'Absensi Siswa'         => (int) $pdo->query('SELECT COUNT(*) FROM absensi_siswa')->fetchColumn(),
          'Penilaian Siswa'       => (int) $pdo->query('SELECT COUNT(*) FROM penilaian_siswa')->fetchColumn(),
          'Kategori Penilaian'    => (int) $pdo->query('SELECT COUNT(*) FROM kategori_penilaian')->fetchColumn(),
      ];
      $fullBackupSnapshot = [
          'Sekolah'            => $pdo->query('SELECT * FROM pengaturan_sekolah')->fetchAll(),
          'Guru_Pengguna'      => $pdo->query('SELECT id, role, nip, nama_lengkap, no_hp, jenis_kelamin, jabatan, status_aktif FROM users')->fetchAll(),
          'Kelas'              => $pdo->query('SELECT * FROM kelas')->fetchAll(),
          'Mapel'              => $pdo->query('SELECT * FROM mapel')->fetchAll(),
          'Siswa'              => $pdo->query('SELECT * FROM siswa')->fetchAll(),
          'Jadwal_Mengajar'    => $pdo->query('SELECT * FROM jadwal_mengajar')->fetchAll(),
          'Absensi_Guru'       => $pdo->query('SELECT * FROM absensi_guru')->fetchAll(),
          'Jurnal_Mengajar'    => $pdo->query('SELECT * FROM jurnal_mengajar')->fetchAll(),
          'Absensi_Siswa'      => $pdo->query('SELECT * FROM absensi_siswa')->fetchAll(),
          'Penilaian_Siswa'    => $pdo->query('SELECT * FROM penilaian_siswa')->fetchAll(),
          'Kategori_Penilaian' => $pdo->query('SELECT * FROM kategori_penilaian')->fetchAll(),
      ];
    ?>
    <div class="space-y-5">
      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              Khusus Administrator
            </span>
            <h2 class="text-lg font-bold text-slate-900 dark:text-white mt-1.5">Backup Lengkap Seluruh Database</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Unduh salinan cadangan seluruh tabel aplikasi dalam format JSON (untuk restore), SQL, atau Excel Multi-Sheet (.xlsx).</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <a href="admin_master.php?tab=backup&export=backup_json" class="px-4 py-2.5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold">
              Download Backup JSON (.json)
            </a>
            <a href="admin_master.php?tab=backup&export=backup_sql" class="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold">
              Download Backup SQL (.sql)
            </a>
            <button type="button" onclick="exportBackupExcelAdmin()" class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">
              Download Backup Excel (.xlsx)
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <?php foreach ($backupSummary as $label => $cnt): ?>
            <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600">
              <div class="text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums"><?= $cnt ?></div>
              <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate"><?= e($label) ?></div>
            </div>
          <?php endforeach; ?>
        </div>
      </div>

      <form method="POST" action="admin_master.php?tab=backup" enctype="multipart/form-data" onsubmit="return confirm('Pulihkan database dari file backup JSON? Data saat ini akan diganti dengan isi file backup.')" class="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-amber-200 dark:border-amber-900/50 p-5 md:p-6 space-y-4">
        <?= csrf_field() ?>
        <input type="hidden" name="aksi" value="restore_backup_json">
        <div>
          <h3 class="text-base font-bold text-slate-900 dark:text-white">Restore Data dari Backup JSON</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Pilih file `.json` hasil unduhan menu Backup Data di atas, lalu ketik <strong>PULIHKAN</strong> untuk mengembalikan data.</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input type="file" name="file_backup_json" accept=".json,application/json" required class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/40 text-xs">
          <input type="text" name="konfirmasi_restore" required placeholder="Ketik PULIHKAN untuk konfirmasi" class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/40 text-xs font-mono uppercase">
        </div>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold">
          Restore dari Backup JSON
        </button>
      </form>
    </div>
    <script>
      const FULL_BACKUP_SHEETS = <?= json_encode($fullBackupSnapshot, JSON_UNESCAPED_UNICODE) ?>;
      function exportBackupExcelAdmin() {
        if (typeof XLSX === 'undefined') {
          alert('Library Excel belum termuat.');
          return;
        }
        const wb = XLSX.utils.book_new();
        Object.keys(FULL_BACKUP_SHEETS).forEach((sheetName) => {
          const rows = FULL_BACKUP_SHEETS[sheetName];
          const ws = XLSX.utils.json_to_sheet(rows && rows.length ? rows : [{ Info: 'Kosong' }]);
          XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
        });
        XLSX.writeFile(wb, 'backup_lengkap_sekolah.xlsx');
      }
    </script>
  <?php endif; ?>
</div>

<script>
  const SISWA_EXPORT_DATA = <?= json_encode($siswaExportRows, JSON_UNESCAPED_UNICODE) ?>;
  const GURU_EXPORT_DATA = <?= json_encode($guruExportRows, JSON_UNESCAPED_UNICODE) ?>;

  function pickCol(row, keys) {
    const map = {};
    Object.keys(row).forEach((k) => {
      map[k.toLowerCase().trim()] = row[k];
    });
    for (const key of keys) {
      if (map[key] !== undefined && String(map[key]).trim() !== '') {
        return String(map[key]).trim();
      }
    }
    return '';
  }

  function exportDataSiswaExcel() {
    if (typeof XLSX === 'undefined') {
      window.location.href = 'admin_master.php?tab=siswa&export=excel';
      return;
    }
    const ws = XLSX.utils.json_to_sheet(SISWA_EXPORT_DATA);
    ws['!cols'] = [{ wch: 14 }, { wch: 28 }, { wch: 12 }, { wch: 16 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Siswa');
    XLSX.writeFile(wb, 'data_siswa_per_kolom.xlsx');
  }

  function downloadTemplateSiswa() {
    if (typeof XLSX === 'undefined') return;
    const sample = [
      { 'NIS': '2025101', 'Nama Siswa': 'Contoh Siswa Pertama', 'Kelas': 'VII-A', 'Jenis Kelamin': 'L', 'Status Aktif': 'Aktif' },
      { 'NIS': '2025102', 'Nama Siswa': 'Contoh Siswa Kedua', 'Kelas': 'VII-B', 'Jenis Kelamin': 'P', 'Status Aktif': 'Aktif' }
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    ws['!cols'] = [{ wch: 14 }, { wch: 28 }, { wch: 12 }, { wch: 16 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template Siswa');
    XLSX.writeFile(wb, 'template_import_siswa.xlsx');
  }

  function handleFileImportSiswa(evt) {
    const file = evt.target.files[0];
    if (!file || typeof XLSX === 'undefined') return;
    const reader = new FileReader();
    reader.onload = function(e) {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
      const mapped = raw.map((r) => ({
        nis: pickCol(r, ['nis']),
        nama_siswa: pickCol(r, ['nama siswa', 'nama_siswa', 'nama']),
        kelas: pickCol(r, ['kelas', 'nama kelas', 'nama_kelas']),
        jenis_kelamin: pickCol(r, ['jenis kelamin', 'jenis_kelamin', 'jk', 'kelamin']) || 'L',
        status_aktif: pickCol(r, ['status aktif', 'status_aktif', 'status']) || 'Aktif'
      })).filter((r) => r.nis && r.nama_siswa);

      document.getElementById('import-siswa-json').value = JSON.stringify(mapped);
      document.getElementById('import-siswa-info').textContent = mapped.length + ' baris siswa siap diimport.';
      document.getElementById('btn-submit-import-siswa').disabled = mapped.length === 0;
    };
    reader.readAsArrayBuffer(file);
  }

  function exportDataGuruExcel() {
    if (typeof XLSX === 'undefined') {
      window.location.href = 'admin_master.php?tab=guru&export=excel';
      return;
    }
    const ws = XLSX.utils.json_to_sheet(GURU_EXPORT_DATA);
    ws['!cols'] = [{ wch: 22 }, { wch: 28 }, { wch: 16 }, { wch: 14 }, { wch: 24 }, { wch: 10 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Guru');
    XLSX.writeFile(wb, 'data_guru_per_kolom.xlsx');
  }

  function downloadTemplateGuru() {
    if (typeof XLSX === 'undefined') return;
    const sample = [
      { 'NIP': '199001012022011001', 'Nama Lengkap': 'Ahmad Hidayat, S.Pd', 'No HP': '081299990001', 'Jenis Kelamin': 'L', 'Jabatan': 'Guru Bahasa Daerah', 'Role': 'guru', 'Password': '123456', 'Status Aktif': 'Aktif' }
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    ws['!cols'] = [{ wch: 22 }, { wch: 28 }, { wch: 16 }, { wch: 14 }, { wch: 24 }, { wch: 10 }, { wch: 14 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template Guru');
    XLSX.writeFile(wb, 'template_import_guru.xlsx');
  }

  function handleFileImportGuru(evt) {
    const file = evt.target.files[0];
    if (!file || typeof XLSX === 'undefined') return;
    const reader = new FileReader();
    reader.onload = function(e) {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
      const mapped = raw.map((r) => ({
        nip: pickCol(r, ['nip']),
        nama_lengkap: pickCol(r, ['nama lengkap', 'nama_lengkap', 'nama guru', 'nama']),
        no_hp: pickCol(r, ['no hp', 'no. hp', 'no_hp', 'hp', 'telepon']),
        jenis_kelamin: pickCol(r, ['jenis kelamin', 'jenis_kelamin', 'jk', 'kelamin']) || 'L',
        jabatan: pickCol(r, ['jabatan']) || 'Guru Mata Pelajaran',
        role: pickCol(r, ['role', 'peran']) || 'guru',
        password: pickCol(r, ['password', 'kata sandi']) || '123456',
        status_aktif: pickCol(r, ['status aktif', 'status_aktif', 'status']) || 'Aktif'
      })).filter((r) => r.nip && r.nama_lengkap && r.no_hp);

      document.getElementById('import-guru-json').value = JSON.stringify(mapped);
      document.getElementById('import-guru-info').textContent = mapped.length + ' baris guru siap diimport.';
      document.getElementById('btn-submit-import-guru').disabled = mapped.length === 0;
    };
    reader.readAsArrayBuffer(file);
  }

  function ambilLokasiAdmin() {
    const statusEl = document.getElementById('admin-gps-status');
    statusEl.className = 'mb-4 p-3 rounded-xl text-xs font-medium bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-200 border border-blue-200 dark:border-blue-800';
    statusEl.textContent = 'Mengambil koordinat GPS perangkat Administrator saat ini...';
    statusEl.classList.remove('hidden');

    if (!navigator.geolocation) {
      statusEl.className = 'mb-4 p-3 rounded-xl text-xs font-medium bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-200 border border-red-200 dark:border-red-800';
      statusEl.textContent = 'Browser Anda tidak mendukung Geolocation GPS.';
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        document.getElementById('input-lat').value = pos.coords.latitude.toFixed(7);
        document.getElementById('input-lng').value = pos.coords.longitude.toFixed(7);
        statusEl.className = 'mb-4 p-3 rounded-xl text-xs font-medium bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800';
        statusEl.textContent = `Koordinat berhasil diambil (${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}). Klik "Simpan Lokasi & Radius" untuk menerapkan.`;
      },
      () => {
        statusEl.className = 'mb-4 p-3 rounded-xl text-xs font-medium bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-200 border border-red-200 dark:border-red-800';
        statusEl.textContent = 'Gagal membaca GPS perangkat. Pastikan izin lokasi browser aktif.';
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function isiHadirSesuaiHariKerja() {
    const selects = document.querySelectorAll('select[data-weekly-select="1"]');
    selects.forEach((sel) => {
      const hari = sel.getAttribute('data-hari') || '';
      const hkRaw = sel.getAttribute('data-hari-kerja') || '';
      const hkList = hkRaw.split(',').map((s) => s.trim()).filter(Boolean);
      if (hkList.includes(hari) && sel.value === 'Belum') {
        sel.value = 'Hadir';
      }
    });
  }
</script>

<?php require_once __DIR__ . '/includes/bottom_nav.php'; ?>
