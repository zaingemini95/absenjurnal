# Panduan Menjalankan Aplikasi di Google Apps Script (GAS)

Aplikasi **Sistem Informasi Absensi Guru & Jurnal Mengajar** kini tersedia dalam versi **Google Apps Script + Google Sheets** yang dapat dijalankan gratis tanpa server PHP/MySQL.

## Fitur yang Tersedia di Versi Google Apps Script
- **Database Google Sheets Otomatis**: 10 sheet (`pengaturan_sekolah`, `users`, `kelas`, `mapel`, `siswa`, `jadwal_mengajar`, `absensi_guru`, `jurnal_mengajar`, `absensi_siswa`, `penilaian_siswa`) dibuat & diisi data awal secara otomatis saat pertama kali dibuka.
- **Multi-User & RBAC**: Login menggunakan No. HP / NIP & Password, dilengkapi token sesi (`CacheService`) dan validasi peran (`admin` vs `guru`) di sisi server (`Code.gs`).
- **Absensi GPS Haversine**: Validasi koordinat lokasi & radius meter tanpa QR Code.
- **Jurnal Mengajar & Absensi Siswa Terpadu**: Disimpan dengan `LockService` agar aman dari konflik penulisan bersamaan.
- **Penilaian Siswa**: Penilaian Akademik (`Formatif` & `Sumatif`) serta `Penilaian Sikap` untuk semua guru + Rekap & Export `.xlsx`.
- **Jadwal Mengajar Mandiri**: Setiap guru menambah, mengubah, dan menghapus jadwalnya sendiri.
- **Import & Export Excel Per Kolom**: Menu Kelola Siswa & Kelola Guru mendukung Download Template `.xlsx`, Export `.xlsx`, dan Import `.xlsx` per kolom.

---

## Langkah Deploy (2 Menit)

### Opsi A: Terhubung Langsung ke Google Sheets (Disarankan)
1. Buka [Google Sheets](https://sheets.google.com) dan buat **Spreadsheet baru** (beri nama misalnya `DB Absensi & Jurnal Mengajar`).
2. Klik menu **Ekstensi (Extensions) > Apps Script**.
3. Di editor Apps Script:
   - Buka file `Code.gs`, hapus isinya, lalu salin seluruh isi file `/google_apps_script/Code.gs`.
   - Klik ikon **+** di samping *Files* > pilih **HTML**, beri nama tepat **`Index`** (menjadi `Index.html`), lalu salin seluruh isi `/google_apps_script/Index.html`.
   - (Opsional) Aktifkan tampilan `appsscript.json` melalui **Setelan Proyek (Project Settings) > Tampilkan file manifes "appsscript.json"** dan sesuaikan zona waktu `Asia/Jakarta`.
4. Klik **Simpan (Ctrl+S)**.
5. Jalankan fungsi **`setupDatabaseSheets`** sekali dari toolbar editor Apps Script lalu beri izin akses Google Sheets.
6. Klik **Terapkan (Deploy) > Deployment baru (New deployment)**:
   - Jenis: **Aplikasi web (Web app)**
   - Jalankan sebagai (Execute as): **Saya (Me / User deploying)**
   - Yang memiliki akses (Who has access): **Siapa saja (Anyone)**
7. Klik **Terapkan**, salin URL Web App (`https://script.google.com/macros/s/.../exec`), dan aplikasi siap dibuka di HP maupun Desktop.

### Opsi B: Standalone Google Apps Script
Jika dibuat langsung dari [script.google.com](https://script.google.com) tanpa membuat Google Sheet terlebih dahulu, `Code.gs` akan otomatis membuat Google Spreadsheet baru di Google Drive Anda dan menyimpan ID-nya di `PropertiesService`.

---

## Akun Uji Coba Awal
- **Administrator**: No. HP `081110001001` | Password `123456`
- **Guru Matematika**: No. HP `081234567890` | Password `123456`
- **Guru IPA**: No. HP `081234567891` | Password `123456`
