-- =============================================================================
-- SISTEM INFORMASI ABSENSI GURU & JURNAL MENGAJAR
-- Database Relasional Multi-User (Administrator & Guru) Tanpa QR Code
-- Validasi Absensi Menggunakan Koordinat GPS (Latitude, Longitude) & Radius (Haversine)
-- Mendukung Penilaian Siswa (Akademik Formatif/Sumatif & Sikap) serta Jadwal Mandiri Guru
-- =============================================================================

CREATE DATABASE IF NOT EXISTS `absensi_jurnal_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `absensi_jurnal_db`;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `kategori_penilaian`;
DROP TABLE IF EXISTS `penilaian_siswa`;
DROP TABLE IF EXISTS `absensi_siswa`;
DROP TABLE IF EXISTS `jurnal_mengajar`;
DROP TABLE IF EXISTS `absensi_guru`;
DROP TABLE IF EXISTS `jadwal_mengajar`;
DROP TABLE IF EXISTS `siswa`;
DROP TABLE IF EXISTS `mapel`;
DROP TABLE IF EXISTS `kelas`;
DROP TABLE IF EXISTS `users`;
DROP TABLE IF EXISTS `pengaturan_sekolah`;

SET FOREIGN_KEY_CHECKS = 1;

-- 1. Tabel Pengaturan Sekolah / Titik Lokasi & Radius GPS
CREATE TABLE `pengaturan_sekolah` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nama_sekolah` VARCHAR(150) NOT NULL,
  `alamat` TEXT NOT NULL,
  `latitude` DECIMAL(10, 7) NOT NULL,
  `longitude` DECIMAL(10, 7) NOT NULL,
  `radius_meter` INT UNSIGNED NOT NULL DEFAULT 150,
  `jam_masuk_sekolah` TIME NOT NULL DEFAULT '07:00:00',
  `jam_pulang_sekolah` TIME NOT NULL DEFAULT '15:00:00',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabel Users (Multi-Role: Administrator & Guru)
CREATE TABLE `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `role` ENUM('admin', 'guru') NOT NULL DEFAULT 'guru',
  `nip` VARCHAR(30) NOT NULL,
  `nama_lengkap` VARCHAR(150) NOT NULL,
  `no_hp` VARCHAR(20) NOT NULL,
  `password` VARCHAR(255) NOT NULL,
  `jenis_kelamin` ENUM('L', 'P') NOT NULL DEFAULT 'L',
  `jabatan` VARCHAR(100) NOT NULL,
  `alamat` TEXT NULL,
  `hari_kerja` VARCHAR(80) NOT NULL DEFAULT 'Senin,Selasa,Rabu,Kamis,Jumat',
  `status_aktif` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_nip` (`nip`),
  UNIQUE KEY `uq_users_no_hp` (`no_hp`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabel Kelas
CREATE TABLE `kelas` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nama_kelas` VARCHAR(50) NOT NULL,
  `wali_kelas_id` INT UNSIGNED NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_nama_kelas` (`nama_kelas`),
  KEY `idx_kelas_wali` (`wali_kelas_id`),
  CONSTRAINT `fk_kelas_wali` FOREIGN KEY (`wali_kelas_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tabel Mata Pelajaran
CREATE TABLE `mapel` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `kode_mapel` VARCHAR(20) NOT NULL,
  `nama_mapel` VARCHAR(120) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_kode_mapel` (`kode_mapel`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Tabel Jadwal Mengajar (Dientri Sendiri Oleh Masing-Masing Guru)
CREATE TABLE `jadwal_mengajar` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `guru_id` INT UNSIGNED NOT NULL,
  `kelas_id` INT UNSIGNED NOT NULL,
  `mapel_id` INT UNSIGNED NOT NULL,
  `hari` ENUM('Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu') NOT NULL,
  `jam_mulai` TIME NOT NULL,
  `jam_selesai` TIME NOT NULL,
  `jumlah_jp` TINYINT UNSIGNED NOT NULL DEFAULT 2,
  PRIMARY KEY (`id`),
  KEY `idx_jadwal_guru` (`guru_id`),
  KEY `idx_jadwal_kelas` (`kelas_id`),
  KEY `idx_jadwal_mapel` (`mapel_id`),
  KEY `idx_jadwal_hari` (`hari`),
  CONSTRAINT `fk_jadwal_guru` FOREIGN KEY (`guru_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_jadwal_kelas` FOREIGN KEY (`kelas_id`) REFERENCES `kelas` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_jadwal_mapel` FOREIGN KEY (`mapel_id`) REFERENCES `mapel` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Tabel Absensi Guru (Harian)
CREATE TABLE `absensi_guru` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `guru_id` INT UNSIGNED NOT NULL,
  `tanggal` DATE NOT NULL,
  `jam_masuk` TIME NULL,
  `jam_pulang` TIME NULL,
  `status` ENUM('Hadir', 'Ijin', 'Sakit', 'Dinas Luar', 'Alfa') NOT NULL DEFAULT 'Hadir',
  `keterangan` VARCHAR(255) NULL,
  `lat_masuk` DECIMAL(10, 7) NULL,
  `lng_masuk` DECIMAL(10, 7) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_absen_guru_tanggal` (`guru_id`, `tanggal`),
  KEY `idx_absen_tanggal` (`tanggal`),
  CONSTRAINT `fk_absensi_guru_user` FOREIGN KEY (`guru_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Tabel Jurnal Mengajar
CREATE TABLE `jurnal_mengajar` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `jadwal_id` INT UNSIGNED NOT NULL,
  `guru_id` INT UNSIGNED NOT NULL,
  `kelas_id` INT UNSIGNED NOT NULL,
  `mapel_id` INT UNSIGNED NOT NULL,
  `tanggal` DATE NOT NULL,
  `status_mengajar` ENUM('Masuk', 'Ijin', 'Tidak Masuk') NOT NULL DEFAULT 'Masuk',
  `materi` VARCHAR(255) NOT NULL,
  `catatan` TEXT NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_jurnal_jadwal_tanggal` (`jadwal_id`, `tanggal`),
  KEY `idx_jurnal_guru` (`guru_id`),
  KEY `idx_jurnal_kelas` (`kelas_id`),
  KEY `idx_jurnal_mapel` (`mapel_id`),
  KEY `idx_jurnal_tanggal` (`tanggal`),
  CONSTRAINT `fk_jurnal_jadwal` FOREIGN KEY (`jadwal_id`) REFERENCES `jadwal_mengajar` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_jurnal_guru` FOREIGN KEY (`guru_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_jurnal_kelas` FOREIGN KEY (`kelas_id`) REFERENCES `kelas` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_jurnal_mapel` FOREIGN KEY (`mapel_id`) REFERENCES `mapel` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Tabel Siswa
CREATE TABLE `siswa` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nis` VARCHAR(30) NOT NULL,
  `nama_siswa` VARCHAR(150) NOT NULL,
  `kelas_id` INT UNSIGNED NOT NULL,
  `jenis_kelamin` ENUM('L', 'P') NOT NULL DEFAULT 'L',
  `status_aktif` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_siswa_nis` (`nis`),
  KEY `idx_siswa_kelas` (`kelas_id`),
  CONSTRAINT `fk_siswa_kelas` FOREIGN KEY (`kelas_id`) REFERENCES `kelas` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Tabel Absensi Siswa (Terhubung ke Jurnal Mengajar)
CREATE TABLE `absensi_siswa` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `jurnal_id` INT UNSIGNED NOT NULL,
  `siswa_id` INT UNSIGNED NOT NULL,
  `status` ENUM('H', 'I', 'S', 'T', 'A') NOT NULL DEFAULT 'H',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_absensi_siswa_jurnal` (`jurnal_id`, `siswa_id`),
  KEY `idx_absensi_siswa_id` (`siswa_id`),
  CONSTRAINT `fk_absensi_siswa_jurnal` FOREIGN KEY (`jurnal_id`) REFERENCES `jurnal_mengajar` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_absensi_siswa_master` FOREIGN KEY (`siswa_id`) REFERENCES `siswa` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Tabel Penilaian Siswa (Akademik Formatif/Sumatif & Penilaian Sikap)
CREATE TABLE `penilaian_siswa` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `guru_id` INT UNSIGNED NOT NULL,
  `kelas_id` INT UNSIGNED NOT NULL,
  `mapel_id` INT UNSIGNED NOT NULL,
  `siswa_id` INT UNSIGNED NOT NULL,
  `kategori` ENUM('Akademik', 'Sikap') NOT NULL DEFAULT 'Akademik',
  `jenis_penilaian` ENUM('Formatif', 'Sumatif', 'PTS', 'SAS', 'Sikap') NOT NULL DEFAULT 'Formatif',
  `judul_penilaian` VARCHAR(150) NOT NULL,
  `tanggal` DATE NOT NULL,
  `nilai_angka` DECIMAL(5, 2) NULL,
  `predikat_sikap` ENUM('Sangat Baik', 'Baik', 'Cukup', 'Perlu Bimbingan') NULL,
  `catatan` VARCHAR(255) NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_penilaian_guru` (`guru_id`),
  KEY `idx_penilaian_kelas` (`kelas_id`),
  KEY `idx_penilaian_mapel` (`mapel_id`),
  KEY `idx_penilaian_siswa` (`siswa_id`),
  KEY `idx_penilaian_tanggal` (`tanggal`),
  CONSTRAINT `fk_penilaian_guru` FOREIGN KEY (`guru_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_penilaian_kelas` FOREIGN KEY (`kelas_id`) REFERENCES `kelas` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_penilaian_mapel` FOREIGN KEY (`mapel_id`) REFERENCES `mapel` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_penilaian_siswa` FOREIGN KEY (`siswa_id`) REFERENCES `siswa` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Tabel Kategori Penilaian (Persentase Bobot Penilaian Akademik Total 100%)
CREATE TABLE `kategori_penilaian` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `kode_kategori` ENUM('Formatif', 'Sumatif', 'PTS', 'SAS') NOT NULL,
  `nama_kategori` VARCHAR(100) NOT NULL,
  `persentase` DECIMAL(5, 2) NOT NULL DEFAULT 25.00,
  `keterangan` VARCHAR(255) NULL,
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_kode_kategori` (`kode_kategori`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- DATA DUMMY REALISTIS
-- Password semua akun demo: 123456
-- Hash bcrypt untuk '123456': $2y$12$M7cXlhcBzkNBiOMIJcf8Iu9SYInlVW0LBC2oyW033KgFIQRmO5eme
-- =============================================================================

INSERT INTO `pengaturan_sekolah` (`id`, `nama_sekolah`, `alamat`, `latitude`, `longitude`, `radius_meter`, `jam_masuk_sekolah`, `jam_pulang_sekolah`) VALUES
(1, 'SMP Negeri 1 Nusantara', 'Jl. Pendidikan No. 45, Kec. Menteng, Jakarta Pusat', -6.1931250, 106.8336110, 150, '07:00:00', '15:00:00');

INSERT INTO `users` (`id`, `role`, `nip`, `nama_lengkap`, `no_hp`, `password`, `jenis_kelamin`, `jabatan`, `alamat`, `hari_kerja`, `status_aktif`) VALUES
(1, 'admin', '197804122005011001', 'Drs. Hendra Wijaya, M.Pd', '081110001001', '$2y$12$M7cXlhcBzkNBiOMIJcf8Iu9SYInlVW0LBC2oyW033KgFIQRmO5eme', 'L', 'Administrator / Wakasek Kurikulum', 'Jl. Cempaka Putih Tengah No. 12, Jakarta Pusat', 'Senin,Selasa,Rabu,Kamis,Jumat', 1),
(2, 'guru',  '198506152010012002', 'Siti Aminah, S.Pd',        '081234567890', '$2y$12$M7cXlhcBzkNBiOMIJcf8Iu9SYInlVW0LBC2oyW033KgFIQRmO5eme', 'P', 'Guru Matematika',                      'Jl. Rawamangun Muka Timur No. 8, Jakarta Timur', 'Senin,Selasa,Rabu,Kamis,Jumat', 1),
(3, 'guru',  '198809202012121003', 'Budi Santoso, S.Si, M.Pd', '081234567891', '$2y$12$M7cXlhcBzkNBiOMIJcf8Iu9SYInlVW0LBC2oyW033KgFIQRmO5eme', 'L', 'Guru IPA Terpadu',                     'Jl. Tebet Barat Dalam IV No. 21, Jakarta Selatan', 'Senin,Selasa,Rabu,Kamis,Jumat', 1),
(4, 'guru',  '199103102015032004', 'Dewi Kartika, S.Pd',       '081234567892', '$2y$12$M7cXlhcBzkNBiOMIJcf8Iu9SYInlVW0LBC2oyW033KgFIQRmO5eme', 'P', 'Guru Bahasa Indonesia',                'Jl. Kemanggisan Ilir No. 19, Jakarta Barat', 'Senin,Selasa,Rabu,Kamis,Jumat', 1),
(5, 'guru',  '199311052019021005', 'Rizky Pratama, S.Kom',     '081234567893', '$2y$12$M7cXlhcBzkNBiOMIJcf8Iu9SYInlVW0LBC2oyW033KgFIQRmO5eme', 'L', 'Guru Informatika',                     'Jl. Sunter Agung Perkasa No. 34, Jakarta Utara', 'Senin,Selasa,Rabu,Kamis,Jumat', 1),
(6, 'guru',  '198702182011012006', 'Nurul Hidayah, S.Pd.I',    '081234567894', '$2y$12$M7cXlhcBzkNBiOMIJcf8Iu9SYInlVW0LBC2oyW033KgFIQRmO5eme', 'P', 'Guru Bahasa Inggris',                  'Jl. Salemba Tengah No. 7, Jakarta Pusat', 'Senin,Selasa,Rabu,Kamis,Jumat', 1);

INSERT INTO `kelas` (`id`, `nama_kelas`, `wali_kelas_id`) VALUES
(1, 'VII-A', 2),
(2, 'VII-B', 3),
(3, 'VIII-A', 4);

INSERT INTO `mapel` (`id`, `kode_mapel`, `nama_mapel`) VALUES
(1, 'MTK', 'Matematika'),
(2, 'IPA', 'Ilmu Pengetahuan Alam'),
(3, 'BIN', 'Bahasa Indonesia'),
(4, 'BIG', 'Bahasa Inggris'),
(5, 'INF', 'Informatika'),
(6, 'IPS', 'Ilmu Pengetahuan Sosial');

INSERT INTO `jadwal_mengajar` (`id`, `guru_id`, `kelas_id`, `mapel_id`, `hari`, `jam_mulai`, `jam_selesai`, `jumlah_jp`) VALUES
(1,  2, 1, 1, 'Senin',  '07:15:00', '08:35:00', 2),
(2,  3, 2, 2, 'Senin',  '07:15:00', '08:35:00', 2),
(3,  4, 3, 3, 'Senin',  '07:15:00', '08:35:00', 2),
(4,  5, 1, 5, 'Senin',  '08:35:00', '09:55:00', 2),
(5,  2, 2, 1, 'Senin',  '10:15:00', '11:35:00', 2),
(6,  6, 3, 4, 'Senin',  '10:15:00', '11:35:00', 2),
(7,  4, 1, 3, 'Selasa', '07:15:00', '08:35:00', 2),
(8,  2, 3, 1, 'Selasa', '07:15:00', '08:35:00', 2),
(9,  6, 2, 4, 'Selasa', '08:35:00', '09:55:00', 2),
(10, 3, 1, 2, 'Selasa', '10:15:00', '11:35:00', 2),
(11, 5, 3, 5, 'Selasa', '10:15:00', '11:35:00', 2),
(12, 2, 1, 1, 'Rabu',   '07:15:00', '08:35:00', 2),
(13, 6, 1, 4, 'Rabu',   '08:35:00', '09:55:00', 2),
(14, 3, 3, 2, 'Rabu',   '08:35:00', '09:55:00', 2),
(15, 4, 2, 3, 'Rabu',   '10:15:00', '11:35:00', 2),
(16, 5, 2, 5, 'Rabu',   '12:30:00', '13:50:00', 2),
(17, 3, 1, 2, 'Kamis',  '07:15:00', '08:35:00', 2),
(18, 2, 2, 1, 'Kamis',  '07:15:00', '08:35:00', 2),
(19, 4, 3, 3, 'Kamis',  '08:35:00', '09:55:00', 2),
(20, 6, 3, 4, 'Kamis',  '10:15:00', '11:35:00', 2),
(21, 5, 1, 5, 'Kamis',  '12:30:00', '13:50:00', 2),
(22, 2, 3, 1, 'Jumat',  '07:15:00', '08:35:00', 2),
(23, 3, 2, 2, 'Jumat',  '07:15:00', '08:35:00', 2),
(24, 4, 1, 3, 'Jumat',  '08:35:00', '09:55:00', 2),
(25, 2, 1, 1, 'Jumat',  '10:10:00', '11:30:00', 2),
(26, 6, 2, 4, 'Jumat',  '10:10:00', '11:30:00', 2);

INSERT INTO `siswa` (`id`, `nis`, `nama_siswa`, `kelas_id`, `jenis_kelamin`, `status_aktif`) VALUES
(1,  '2025001', 'Ahmad Fauzan',        1, 'L', 1),
(2,  '2025002', 'Aulia Rahmawati',     1, 'P', 1),
(3,  '2025003', 'Bagas Dwi Saputra',   1, 'L', 1),
(4,  '2025004', 'Citra Kirana Dewi',   1, 'P', 1),
(5,  '2025005', 'Dimas Pratama Putra', 1, 'L', 1),
(6,  '2025006', 'Eka Putri Maharani',  2, 'P', 1),
(7,  '2025007', 'Fajar Ramadhan',      2, 'L', 1),
(8,  '2025008', 'Gita Permata Sari',   2, 'P', 1),
(9,  '2025009', 'Hafiz Alfarizi',      2, 'L', 1),
(10, '2025010', 'Intan Nuraini',       2, 'P', 1),
(11, '2025011', 'Jihan Nabila',        3, 'P', 1),
(12, '2025012', 'Kevin Wijaya',        3, 'L', 1),
(13, '2025013', 'Larasati Kusuma',     3, 'P', 1),
(14, '2025014', 'Muhammad Ilham',      3, 'L', 1),
(15, '2025015', 'Nadia Azzahra',       3, 'P', 1);

INSERT INTO `absensi_guru` (`guru_id`, `tanggal`, `jam_masuk`, `jam_pulang`, `status`, `keterangan`, `lat_masuk`, `lng_masuk`) VALUES
(1, CURDATE(), '06:55:00', NULL, 'Hadir', NULL, -6.1931200, 106.8336100),
(3, CURDATE(), '07:05:00', NULL, 'Hadir', NULL, -6.1931500, 106.8336400),
(4, CURDATE(), NULL, NULL, 'Ijin', 'Mengantar orang tua kontrol kesehatan ke rumah sakit', NULL, NULL),
(5, CURDATE(), '07:10:00', NULL, 'Hadir', NULL, -6.1930900, 106.8335800),
(6, CURDATE(), NULL, NULL, 'Dinas Luar', 'Mengikuti MGMP Bahasa Inggris Tingkat Kota', NULL, NULL),
(2, DATE_FORMAT(CURDATE(), '%Y-%m-01'), '07:02:00', '14:35:00', 'Hadir', NULL, -6.1931100, 106.8336000),
(2, DATE_FORMAT(CURDATE(), '%Y-%m-02'), '07:08:00', '14:40:00', 'Hadir', NULL, -6.1931300, 106.8336200),
(2, DATE_FORMAT(CURDATE(), '%Y-%m-03'), NULL, NULL, 'Sakit', 'Demam dan flu, melampirkan surat keterangan dokter', NULL, NULL),
(2, DATE_FORMAT(CURDATE(), '%Y-%m-04'), '06:58:00', '14:30:00', 'Hadir', NULL, -6.1931250, 106.8336110),
(2, DATE_FORMAT(CURDATE(), '%Y-%m-05'), '07:04:00', '14:45:00', 'Hadir', NULL, -6.1931180, 106.8336050),
(3, DATE_FORMAT(CURDATE(), '%Y-%m-01'), '07:00:00', '14:30:00', 'Hadir', NULL, -6.1931250, 106.8336110),
(3, DATE_FORMAT(CURDATE(), '%Y-%m-02'), NULL, NULL, 'Dinas Luar', 'Rapat Koordinasi Olimpiade Sains Nasional', NULL, NULL),
(4, DATE_FORMAT(CURDATE(), '%Y-%m-01'), '07:11:00', '14:32:00', 'Hadir', NULL, -6.1931250, 106.8336110),
(4, DATE_FORMAT(CURDATE(), '%Y-%m-02'), '07:06:00', '14:38:00', 'Hadir', NULL, -6.1931250, 106.8336110),
(5, DATE_FORMAT(CURDATE(), '%Y-%m-01'), '07:14:00', '14:50:00', 'Hadir', NULL, -6.1931250, 106.8336110),
(1, DATE_FORMAT(CURDATE(), '%Y-%m-01'), '06:48:00', '15:10:00', 'Hadir', NULL, -6.1931250, 106.8336110);

INSERT INTO `jurnal_mengajar` (`id`, `jadwal_id`, `guru_id`, `kelas_id`, `mapel_id`, `tanggal`, `status_mengajar`, `materi`, `catatan`) VALUES
(1, 1,  2, 1, 1, DATE_FORMAT(CURDATE(), '%Y-%m-02'), 'Masuk', 'Bilangan Bulat dan Operasi Campuran', 'Siswa aktif mengerjakan latihan soal di papan tulis.'),
(2, 5,  2, 2, 1, DATE_FORMAT(CURDATE(), '%Y-%m-02'), 'Masuk', 'Himpunan dan Diagram Venn', 'Evaluasi kuis singkat berjalan kondusif.'),
(3, 8,  2, 3, 1, DATE_FORMAT(CURDATE(), '%Y-%m-03'), 'Ijin',  'Pola Bilangan dan Barisan Aritmetika', 'Penugasan mandiri LKS halaman 24-26 didampingi guru piket.'),
(4, 12, 2, 1, 1, DATE_FORMAT(CURDATE(), '%Y-%m-04'), 'Masuk', 'Bentuk Aljabar dan Penyederhanaan Suku Sejenis', 'Pembagian kelompok diskusi 4 siswa per tim.'),
(5, 2,  3, 2, 2, DATE_FORMAT(CURDATE(), '%Y-%m-02'), 'Masuk', 'Klasifikasi Makhluk Hidup (5 Kingdom)', 'Praktikum pengamatan preparat mikroskop berjalan baik.'),
(6, 7,  4, 1, 3, DATE_FORMAT(CURDATE(), '%Y-%m-03'), 'Masuk', 'Teks Deskripsi: Struktur dan Kaidah Kebahasaan', 'Siswa menyusun kerangka karangan lingkungan sekolah.'),
(7, 22, 2, 3, 1, CURDATE(),                          'Masuk', 'Sistem Persamaan Linear Dua Variabel (SPLDV)', 'Pembahasan metode substitusi dan eliminasi.');

INSERT INTO `absensi_siswa` (`jurnal_id`, `siswa_id`, `status`) VALUES
(1, 1, 'H'), (1, 2, 'H'), (1, 3, 'T'), (1, 4, 'H'), (1, 5, 'S'),
(2, 6, 'H'), (2, 7, 'H'), (2, 8, 'I'), (2, 9, 'H'), (2, 10, 'H'),
(3, 11, 'H'), (3, 12, 'H'), (3, 13, 'H'), (3, 14, 'A'), (3, 15, 'H'),
(4, 1, 'H'), (4, 2, 'I'), (4, 3, 'H'), (4, 4, 'H'), (4, 5, 'H'),
(5, 6, 'H'), (5, 7, 'S'), (5, 8, 'H'), (5, 9, 'H'), (5, 10, 'H'),
(6, 1, 'H'), (6, 2, 'H'), (6, 3, 'H'), (6, 4, 'T'), (6, 5, 'H'),
(7, 11, 'H'), (7, 12, 'H'), (7, 13, 'S'), (7, 14, 'H'), (7, 15, 'H');

-- Data Dummy Penilaian Siswa (Akademik Formatif, Sumatif, PTS, SAS, dan Penilaian Sikap)
INSERT INTO `penilaian_siswa` (`guru_id`, `kelas_id`, `mapel_id`, `siswa_id`, `kategori`, `jenis_penilaian`, `judul_penilaian`, `tanggal`, `nilai_angka`, `predikat_sikap`, `catatan`) VALUES
-- Formatif Matematika VII-A (tanpa catatan akademik)
(2, 1, 1, 1, 'Akademik', 'Formatif', 'Kuis Operasi Bilangan Bulat', DATE_FORMAT(CURDATE(), '%Y-%m-02'), 86.00, NULL, NULL),
(2, 1, 1, 2, 'Akademik', 'Formatif', 'Kuis Operasi Bilangan Bulat', DATE_FORMAT(CURDATE(), '%Y-%m-02'), 92.00, NULL, NULL),
(2, 1, 1, 3, 'Akademik', 'Formatif', 'Kuis Operasi Bilangan Bulat', DATE_FORMAT(CURDATE(), '%Y-%m-02'), 78.00, NULL, NULL),
(2, 1, 1, 4, 'Akademik', 'Formatif', 'Kuis Operasi Bilangan Bulat', DATE_FORMAT(CURDATE(), '%Y-%m-02'), 88.00, NULL, NULL),
(2, 1, 1, 5, 'Akademik', 'Formatif', 'Kuis Operasi Bilangan Bulat', DATE_FORMAT(CURDATE(), '%Y-%m-02'), 80.00, NULL, NULL),
-- Sumatif Matematika VII-A (tanpa catatan akademik)
(2, 1, 1, 1, 'Akademik', 'Sumatif', 'Ulangan Harian Bab 1', DATE_FORMAT(CURDATE(), '%Y-%m-04'), 88.00, NULL, NULL),
(2, 1, 1, 2, 'Akademik', 'Sumatif', 'Ulangan Harian Bab 1', DATE_FORMAT(CURDATE(), '%Y-%m-04'), 94.00, NULL, NULL),
(2, 1, 1, 3, 'Akademik', 'Sumatif', 'Ulangan Harian Bab 1', DATE_FORMAT(CURDATE(), '%Y-%m-04'), 81.00, NULL, NULL),
(2, 1, 1, 4, 'Akademik', 'Sumatif', 'Ulangan Harian Bab 1', DATE_FORMAT(CURDATE(), '%Y-%m-04'), 90.00, NULL, NULL),
(2, 1, 1, 5, 'Akademik', 'Sumatif', 'Ulangan Harian Bab 1', DATE_FORMAT(CURDATE(), '%Y-%m-04'), 82.00, NULL, NULL),
-- PTS Matematika VII-A (tanpa catatan akademik)
(2, 1, 1, 1, 'Akademik', 'PTS', 'PTS Semester Ganjil', DATE_FORMAT(CURDATE(), '%Y-%m-05'), 85.00, NULL, NULL),
(2, 1, 1, 2, 'Akademik', 'PTS', 'PTS Semester Ganjil', DATE_FORMAT(CURDATE(), '%Y-%m-05'), 91.00, NULL, NULL),
(2, 1, 1, 3, 'Akademik', 'PTS', 'PTS Semester Ganjil', DATE_FORMAT(CURDATE(), '%Y-%m-05'), 80.00, NULL, NULL),
-- SAS Matematika VII-A (tanpa catatan akademik)
(2, 1, 1, 1, 'Akademik', 'SAS', 'SAS Semester Ganjil', DATE_FORMAT(CURDATE(), '%Y-%m-06'), 87.00, NULL, NULL),
(2, 1, 1, 2, 'Akademik', 'SAS', 'SAS Semester Ganjil', DATE_FORMAT(CURDATE(), '%Y-%m-06'), 95.00, NULL, NULL),
(2, 1, 1, 3, 'Akademik', 'SAS', 'SAS Semester Ganjil', DATE_FORMAT(CURDATE(), '%Y-%m-06'), 83.00, NULL, NULL),
-- Penilaian Sikap Matematika VII-A
(2, 1, 1, 1, 'Sikap', 'Sikap', 'Disiplin & Tanggung Jawab KBM', DATE_FORMAT(CURDATE(), '%Y-%m-04'), NULL, 'Sangat Baik', 'Aktif membantu teman dalam diskusi kelompok'),
(2, 1, 1, 2, 'Sikap', 'Sikap', 'Disiplin & Tanggung Jawab KBM', DATE_FORMAT(CURDATE(), '%Y-%m-04'), NULL, 'Sangat Baik', 'Selalu tepat waktu mengumpulkan tugas'),
(2, 1, 1, 3, 'Sikap', 'Sikap', 'Disiplin & Tanggung Jawab KBM', DATE_FORMAT(CURDATE(), '%Y-%m-04'), NULL, 'Baik', 'Kooperatif saat kerja kelompok'),
(2, 1, 1, 4, 'Sikap', 'Sikap', 'Disiplin & Tanggung Jawab KBM', DATE_FORMAT(CURDATE(), '%Y-%m-04'), NULL, 'Sangat Baik', 'Santun dan tekun'),
(2, 1, 1, 5, 'Sikap', 'Sikap', 'Disiplin & Tanggung Jawab KBM', DATE_FORMAT(CURDATE(), '%Y-%m-04'), NULL, 'Baik', 'Menunjukkan peningkatan ketekunan');

-- Data Awal Kategori Penilaian Akademik (Total 100%)
INSERT INTO `kategori_penilaian` (`kode_kategori`, `nama_kategori`, `persentase`, `keterangan`) VALUES
('Formatif', 'Penilaian Formatif', 25.00, 'Kuis, tugas harian, dan latihan pembelajaran'),
('Sumatif',  'Penilaian Sumatif',  25.00, 'Ulangan harian dan evaluasi lingkup materi'),
('PTS',      'Penilaian Tengah Semester (PTS)', 25.00, 'Evaluasi capaian tengah semester'),
('SAS',      'Sumatif Akhir Semester (SAS)',    25.00, 'Evaluasi capaian akhir semester');
