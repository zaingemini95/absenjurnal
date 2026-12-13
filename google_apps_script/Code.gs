/**
 * ============================================================================
 * SISTEM INFORMASI ABSENSI GURU & JURNAL MENGAJAR — GOOGLE APPS SCRIPT BACKEND
 * ============================================================================
 * Backend menggunakan Google Sheets sebagai database relasional multi-sheet,
 * LockService untuk integritas transaksi, CacheService untuk sesi login,
 * validasi RBAC sisi server, dan rumus Haversine GPS (tanpa QR Code).
 */

const SHEET_NAMES = {
  SEKOLAH: 'pengaturan_sekolah',
  USERS: 'users',
  KELAS: 'kelas',
  MAPEL: 'mapel',
  SISWA: 'siswa',
  JADWAL: 'jadwal_mengajar',
  ABSENSI_GURU: 'absensi_guru',
  JURNAL: 'jurnal_mengajar',
  ABSENSI_SISWA: 'absensi_siswa',
  PENILAIAN: 'penilaian_siswa',
  KATEGORI_NILAI: 'kategori_penilaian',
};

const SHEET_HEADERS = {
  pengaturan_sekolah: ['id', 'nama_sekolah', 'alamat', 'latitude', 'longitude', 'radius_meter', 'jam_masuk_sekolah', 'jam_pulang_sekolah'],
  users: ['id', 'role', 'nip', 'nama_lengkap', 'no_hp', 'password_hash', 'jenis_kelamin', 'jabatan', 'alamat', 'status_aktif', 'hari_kerja'],
  kelas: ['id', 'nama_kelas', 'wali_kelas_id'],
  mapel: ['id', 'kode_mapel', 'nama_mapel'],
  siswa: ['id', 'nis', 'nama_siswa', 'kelas_id', 'jenis_kelamin', 'status_aktif'],
  jadwal_mengajar: ['id', 'guru_id', 'kelas_id', 'mapel_id', 'hari', 'jam_mulai', 'jam_selesai', 'jumlah_jp'],
  absensi_guru: ['id', 'guru_id', 'tanggal', 'jam_masuk', 'jam_pulang', 'status', 'keterangan', 'lat_masuk', 'lng_masuk'],
  jurnal_mengajar: ['id', 'jadwal_id', 'guru_id', 'kelas_id', 'mapel_id', 'tanggal', 'status_mengajar', 'materi', 'catatan'],
  absensi_siswa: ['id', 'jurnal_id', 'siswa_id', 'status'],
  penilaian_siswa: ['id', 'guru_id', 'kelas_id', 'mapel_id', 'siswa_id', 'kategori', 'jenis_penilaian', 'judul_penilaian', 'tanggal', 'nilai_angka', 'predikat_sikap', 'catatan'],
  kategori_penilaian: ['id', 'kode_kategori', 'nama_kategori', 'persentase', 'keterangan'],
};

function doGet(e) {
  ensureDatabaseReady();
  const params = (e && e.parameter) ? e.parameter : {};
  const action = String(params.action || '').toLowerCase();

  if (action === 'ping' || action === 'pull' || String(params.format || '').toLowerCase() === 'json') {
    try {
      const ss = getSpreadsheet();
      const propsKey = PropertiesService.getScriptProperties().getProperty('SYNC_SECRET') || '';
      if (propsKey && String(params.key || '') !== propsKey) {
        return ContentService
          .createTextOutput(JSON.stringify({ ok: false, message: 'Kunci sinkronisasi tidak cocok.' }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      const tables = {};
      Object.keys(SHEET_HEADERS).forEach((sheetName) => {
        tables[sheetName] = readTable(sheetName);
      });
      return ContentService
        .createTextOutput(
          JSON.stringify({
            ok: true,
            action: action || 'pull',
            spreadsheetName: ss.getName(),
            spreadsheetUrl: ss.getUrl(),
            syncedAt: new Date().toISOString(),
            tables: tables,
          })
        )
        .setMimeType(ContentService.MimeType.JSON);
    } catch (err) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, message: err && err.message ? err.message : String(err) }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Sistem Informasi Absensi Guru & Jurnal Mengajar')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    ensureDatabaseReady();
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);
    const propsKey = PropertiesService.getScriptProperties().getProperty('SYNC_SECRET') || '';
    if (propsKey && String(payload.key || '') !== propsKey) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, message: 'Kunci sinkronisasi tidak cocok.' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const ss = getSpreadsheet();
    const db = payload.data || payload;
    if (!db || !db.sekolah || !Array.isArray(db.users)) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, message: 'Payload sinkronisasi tidak valid.' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const tableRows = {
      pengaturan_sekolah: [
        [
          Number(db.sekolah.id || 1),
          String(db.sekolah.nama_sekolah || ''),
          String(db.sekolah.alamat || ''),
          Number(db.sekolah.latitude || 0),
          Number(db.sekolah.longitude || 0),
          Number(db.sekolah.radius_meter || 150),
          String(db.sekolah.jam_masuk_sekolah || '07:00'),
          String(db.sekolah.jam_pulang_sekolah || '15:00'),
        ],
      ],
      users: (db.users || []).map((u) => [
        Number(u.id),
        String(u.role || 'guru'),
        String(u.nip || ''),
        String(u.nama_lengkap || ''),
        String(u.no_hp || ''),
        String(u.password || '123456'),
        String(u.jenis_kelamin || 'L'),
        String(u.jabatan || ''),
        String(u.alamat || ''),
        u.status_aktif ? 1 : 0,
        parseHariKerjaGas(u.hari_kerja).join(','),
      ]),
      kelas: (db.kelas || []).map((k) => [
        Number(k.id),
        String(k.nama_kelas || ''),
        k.wali_kelas_id !== null && k.wali_kelas_id !== undefined ? Number(k.wali_kelas_id) : '',
      ]),
      mapel: (db.mapel || []).map((m) => [Number(m.id), String(m.kode_mapel || ''), String(m.nama_mapel || '')]),
      siswa: (db.siswa || []).map((s) => [
        Number(s.id),
        String(s.nis || ''),
        String(s.nama_siswa || ''),
        Number(s.kelas_id),
        String(s.jenis_kelamin || 'L'),
        s.status_aktif ? 1 : 0,
      ]),
      jadwal_mengajar: (db.jadwal || []).map((j) => [
        Number(j.id),
        Number(j.guru_id),
        Number(j.kelas_id),
        Number(j.mapel_id),
        String(j.hari || 'Senin'),
        String(j.jam_mulai || '07:00'),
        String(j.jam_selesai || '08:30'),
        Number(j.jumlah_jp || 2),
      ]),
      absensi_guru: (db.absensiGuru || []).map((a) => [
        Number(a.id),
        Number(a.guru_id),
        String(a.tanggal || ''),
        String(a.jam_masuk || ''),
        String(a.jam_pulang || ''),
        String(a.status || 'Hadir'),
        String(a.keterangan || ''),
        a.lat_masuk !== null && a.lat_masuk !== undefined ? Number(a.lat_masuk) : '',
        a.lng_masuk !== null && a.lng_masuk !== undefined ? Number(a.lng_masuk) : '',
      ]),
      jurnal_mengajar: (db.jurnal || []).map((jr) => [
        Number(jr.id),
        Number(jr.jadwal_id),
        Number(jr.guru_id),
        Number(jr.kelas_id),
        Number(jr.mapel_id),
        String(jr.tanggal || ''),
        String(jr.status_mengajar || 'Masuk'),
        String(jr.materi || ''),
        String(jr.catatan || ''),
      ]),
      absensi_siswa: (db.absensiSiswa || []).map((ab) => [
        Number(ab.id),
        Number(ab.jurnal_id),
        Number(ab.siswa_id),
        String(ab.status || 'H'),
      ]),
      penilaian_siswa: (db.penilaian || []).map((p) => [
        Number(p.id),
        Number(p.guru_id),
        Number(p.kelas_id),
        Number(p.mapel_id),
        Number(p.siswa_id),
        String(p.kategori || 'Akademik'),
        String(p.jenis_penilaian || 'Formatif'),
        String(p.judul_penilaian || ''),
        String(p.tanggal || ''),
        p.nilai_angka !== null && p.nilai_angka !== undefined ? Number(p.nilai_angka) : '',
        String(p.predikat_sikap || ''),
        String(p.catatan || ''),
      ]),
      kategori_penilaian: (db.kategoriPenilaian || []).map((k, idx) => [
        idx + 1,
        String(k.kode || ''),
        String(k.nama || ''),
        Number(k.persentase || 0),
        String(k.keterangan || ''),
      ]),
    };

    Object.keys(SHEET_HEADERS).forEach((sheetName) => {
      let sh = ss.getSheetByName(sheetName);
      if (!sh) {
        sh = ss.insertSheet(sheetName);
        sh.appendRow(SHEET_HEADERS[sheetName]);
      } else if (sh.getLastRow() > 1) {
        sh.deleteRows(2, sh.getLastRow() - 1);
      }
      const rows = tableRows[sheetName] || [];
      if (rows.length > 0) {
        sh.getRange(2, 1, rows.length, SHEET_HEADERS[sheetName].length).setValues(rows);
      }
    });

    return ContentService
      .createTextOutput(
        JSON.stringify({
          ok: true,
          action: 'push',
          spreadsheetName: ss.getName(),
          spreadsheetUrl: ss.getUrl(),
          syncedAt: new Date().toISOString(),
          message: 'Data berhasil disinkronkan ke Google Sheets.',
        })
      )
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, message: err && err.message ? err.message : String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function getSpreadsheet() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;

  const props = PropertiesService.getScriptProperties();
  let ssId = props.getProperty('DB_SPREADSHEET_ID');
  if (ssId) {
    try {
      return SpreadsheetApp.openById(ssId);
    } catch (e) {
      ssId = null;
    }
  }
  const created = SpreadsheetApp.create('DB_Absensi_Guru_Jurnal_Mengajar');
  props.setProperty('DB_SPREADSHEET_ID', created.getId());
  return created;
}

function hashPassword(plain) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    'ABSENSI_SALT_2025:' + String(plain)
  );
  return 'sha256:' + digest.map((b) => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
}

function verifyPassword(plain, stored) {
  const s = String(stored || '');
  if (s.indexOf('sha256:') === 0) {
    return hashPassword(plain) === s;
  }
  return String(plain) === s;
}

function todayIsoJakarta() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
}

function nowHmJakarta() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'HH:mm');
}

function dayOffsetIsoJakarta(dayNum) {
  const now = new Date();
  const y = now.getFullYear();
  const m = ('0' + (now.getMonth() + 1)).slice(-2);
  const d = ('0' + dayNum).slice(-2);
  return y + '-' + m + '-' + d;
}

function setupDatabaseSheets() {
  const ss = getSpreadsheet();
  const existingNames = ss.getSheets().map((sh) => sh.getName());

  Object.keys(SHEET_HEADERS).forEach((name) => {
    if (existingNames.indexOf(name) === -1) {
      const sheet = ss.insertSheet(name);
      sheet.appendRow(SHEET_HEADERS[name]);
      sheet.getRange(1, 1, 1, SHEET_HEADERS[name].length).setFontWeight('bold');
    } else {
      const sheet = ss.getSheetByName(name);
      if (sheet.getLastRow() === 0) {
        sheet.appendRow(SHEET_HEADERS[name]);
        sheet.getRange(1, 1, 1, SHEET_HEADERS[name].length).setFontWeight('bold');
      }
    }
  });

  // Seed hanya jika pengaturan_sekolah kosong
  const shSekolah = ss.getSheetByName(SHEET_NAMES.SEKOLAH);
  if (shSekolah.getLastRow() <= 1) {
    seedInitialSpreadsheetData(ss);
  }
  return { ok: true, spreadsheetUrl: ss.getUrl() };
}

function parseHariKerjaGas(raw) {
  const allowed = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
  const list = Array.isArray(raw) ? raw : String(raw || '').split(',');
  const cleaned = list
    .map((x) => String(x || '').trim())
    .filter((x, idx, arr) => allowed.indexOf(x) !== -1 && arr.indexOf(x) === idx);
  return cleaned.length > 0 ? cleaned : ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
}

function ensureSheetColumns(sheet, expectedHeaders, defaultValuesByHeader) {
  if (!sheet || sheet.getLastRow() === 0) return;
  const lastCol = sheet.getLastColumn();
  const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map((h) => String(h || '').trim());
  const lastRow = sheet.getLastRow();

  expectedHeaders.forEach((hdr) => {
    if (currentHeaders.indexOf(hdr) === -1) {
      const newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue(hdr).setFontWeight('bold');
      if (lastRow > 1 && defaultValuesByHeader && defaultValuesByHeader[hdr] !== undefined) {
        const fill = [];
        for (let r = 2; r <= lastRow; r++) {
          fill.push([defaultValuesByHeader[hdr]]);
        }
        sheet.getRange(2, newCol, fill.length, 1).setValues(fill);
      }
    }
  });
}

function ensureDatabaseReady() {
  const ss = getSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAMES.USERS);
  if (!sh || sh.getLastRow() <= 1) {
    setupDatabaseSheets();
    return;
  }

  const shSekolah = ss.getSheetByName(SHEET_NAMES.SEKOLAH);
  ensureSheetColumns(shSekolah, SHEET_HEADERS.pengaturan_sekolah, {
    jam_masuk_sekolah: '07:00',
    jam_pulang_sekolah: '15:00',
  });
  ensureSheetColumns(sh, SHEET_HEADERS.users, {
    hari_kerja: 'Senin,Selasa,Rabu,Kamis,Jumat',
  });

  let shKat = ss.getSheetByName(SHEET_NAMES.KATEGORI_NILAI);
  if (!shKat) {
    shKat = ss.insertSheet(SHEET_NAMES.KATEGORI_NILAI);
    shKat.appendRow(SHEET_HEADERS.kategori_penilaian);
    shKat.getRange(1, 1, 1, 5).setFontWeight('bold');
  } else if (shKat.getLastRow() === 0) {
    shKat.appendRow(SHEET_HEADERS.kategori_penilaian);
    shKat.getRange(1, 1, 1, 5).setFontWeight('bold');
  }
  if (shKat.getLastRow() <= 1) {
    const defaults = [
      [1, 'Formatif', 'Penilaian Formatif', 25, 'Kuis, tugas harian, dan observasi proses belajar'],
      [2, 'Sumatif', 'Penilaian Sumatif', 25, 'Ulangan harian / asesmen lingkup materi'],
      [3, 'PTS', 'Penilaian Tengah Semester', 25, 'Evaluasi pencapaian tengah semester'],
      [4, 'SAS', 'Sumatif Akhir Semester', 25, 'Evaluasi akhir semester pembelajaran'],
    ];
    shKat.getRange(2, 1, defaults.length, 5).setValues(defaults);
  }
}

function seedInitialSpreadsheetData(ss) {
  const today = todayIsoJakarta();
  const d1 = dayOffsetIsoJakarta(1) === today ? dayOffsetIsoJakarta(10) : dayOffsetIsoJakarta(1);
  const d2 = dayOffsetIsoJakarta(2) === today ? dayOffsetIsoJakarta(11) : dayOffsetIsoJakarta(2);
  const d3 = dayOffsetIsoJakarta(3) === today ? dayOffsetIsoJakarta(12) : dayOffsetIsoJakarta(3);
  const d4 = dayOffsetIsoJakarta(4) === today ? dayOffsetIsoJakarta(13) : dayOffsetIsoJakarta(4);
  const d5 = dayOffsetIsoJakarta(5) === today ? dayOffsetIsoJakarta(14) : dayOffsetIsoJakarta(5);
  const pwDefault = hashPassword('123456');

  const appendRows = (sheetName, rows) => {
    if (!rows.length) return;
    const sheet = ss.getSheetByName(sheetName);
    sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  };

  appendRows(SHEET_NAMES.SEKOLAH, [
    [1, 'SMP Negeri 1 Nusantara', 'Jl. Pendidikan No. 45, Kec. Menteng, Jakarta Pusat', -6.193125, 106.833611, 150, '07:00', '15:00'],
  ]);

  appendRows(SHEET_NAMES.USERS, [
    [1, 'admin', '197804122005011001', 'Drs. Hendra Wijaya, M.Pd', '081110001001', pwDefault, 'L', 'Administrator / Wakasek Kurikulum', 'Jl. Cempaka Putih Tengah No. 12, Jakarta Pusat', 1, 'Senin,Selasa,Rabu,Kamis,Jumat'],
    [2, 'guru', '198506152010012002', 'Siti Aminah, S.Pd', '081234567890', pwDefault, 'P', 'Guru Matematika', 'Jl. Rawamangun Muka Timur No. 8, Jakarta Timur', 1, 'Senin,Selasa,Rabu,Kamis,Jumat'],
    [3, 'guru', '198809202012121003', 'Budi Santoso, S.Si, M.Pd', '081234567891', pwDefault, 'L', 'Guru IPA Terpadu', 'Jl. Tebet Barat Dalam IV No. 21, Jakarta Selatan', 1, 'Senin,Selasa,Rabu,Kamis,Jumat'],
    [4, 'guru', '199103102015032004', 'Dewi Kartika, S.Pd', '081234567892', pwDefault, 'P', 'Guru Bahasa Indonesia', 'Jl. Kemanggisan Ilir No. 19, Jakarta Barat', 1, 'Senin,Selasa,Rabu,Kamis,Jumat'],
    [5, 'guru', '199311052019021005', 'Rizky Pratama, S.Kom', '081234567893', pwDefault, 'L', 'Guru Informatika', 'Jl. Sunter Agung Perkasa No. 34, Jakarta Utara', 1, 'Senin,Selasa,Rabu,Kamis,Jumat'],
    [6, 'guru', '198702182011012006', 'Nurul Hidayah, S.Pd.I', '081234567894', pwDefault, 'P', 'Guru Bahasa Inggris', 'Jl. Salemba Tengah No. 7, Jakarta Pusat', 1, 'Senin,Selasa,Rabu,Kamis,Jumat'],
  ]);

  appendRows(SHEET_NAMES.KELAS, [
    [1, 'VII-A', 2],
    [2, 'VII-B', 3],
    [3, 'VIII-A', 4],
  ]);

  appendRows(SHEET_NAMES.MAPEL, [
    [1, 'MTK', 'Matematika'],
    [2, 'IPA', 'Ilmu Pengetahuan Alam'],
    [3, 'BIN', 'Bahasa Indonesia'],
    [4, 'BIG', 'Bahasa Inggris'],
    [5, 'INF', 'Informatika'],
    [6, 'IPS', 'Ilmu Pengetahuan Sosial'],
  ]);

  appendRows(SHEET_NAMES.SISWA, [
    [1, '2025001', 'Ahmad Fauzan', 1, 'L', 1],
    [2, '2025002', 'Aulia Rahmawati', 1, 'P', 1],
    [3, '2025003', 'Bagas Dwi Saputra', 1, 'L', 1],
    [4, '2025004', 'Citra Kirana Dewi', 1, 'P', 1],
    [5, '2025005', 'Dimas Pratama Putra', 1, 'L', 1],
    [6, '2025006', 'Eka Putri Maharani', 2, 'P', 1],
    [7, '2025007', 'Fajar Ramadhan', 2, 'L', 1],
    [8, '2025008', 'Gita Permata Sari', 2, 'P', 1],
    [9, '2025009', 'Hafiz Alfarizi', 2, 'L', 1],
    [10, '2025010', 'Intan Nuraini', 2, 'P', 1],
    [11, '2025011', 'Jihan Nabila', 3, 'P', 1],
    [12, '2025012', 'Kevin Wijaya', 3, 'L', 1],
    [13, '2025013', 'Larasati Kusuma', 3, 'P', 1],
    [14, '2025014', 'Muhammad Ilham', 3, 'L', 1],
    [15, '2025015', 'Nadia Azzahra', 3, 'P', 1],
  ]);

  appendRows(SHEET_NAMES.JADWAL, [
    [1, 2, 1, 1, 'Senin', '07:15', '08:35', 2],
    [2, 3, 2, 2, 'Senin', '07:15', '08:35', 2],
    [3, 4, 3, 3, 'Senin', '07:15', '08:35', 2],
    [4, 5, 1, 5, 'Senin', '08:35', '09:55', 2],
    [5, 2, 2, 1, 'Senin', '10:15', '11:35', 2],
    [6, 6, 3, 4, 'Senin', '10:15', '11:35', 2],
    [7, 4, 1, 3, 'Selasa', '07:15', '08:35', 2],
    [8, 2, 3, 1, 'Selasa', '07:15', '08:35', 2],
    [9, 6, 2, 4, 'Selasa', '08:35', '09:55', 2],
    [10, 3, 1, 2, 'Selasa', '10:15', '11:35', 2],
    [11, 5, 3, 5, 'Selasa', '10:15', '11:35', 2],
    [12, 2, 1, 1, 'Rabu', '07:15', '08:35', 2],
    [13, 6, 1, 4, 'Rabu', '08:35', '09:55', 2],
    [14, 3, 3, 2, 'Rabu', '08:35', '09:55', 2],
    [15, 4, 2, 3, 'Rabu', '10:15', '11:35', 2],
    [16, 5, 2, 5, 'Rabu', '12:30', '13:50', 2],
    [17, 3, 1, 2, 'Kamis', '07:15', '08:35', 2],
    [18, 2, 2, 1, 'Kamis', '07:15', '08:35', 2],
    [19, 4, 3, 3, 'Kamis', '08:35', '09:55', 2],
    [20, 6, 3, 4, 'Kamis', '10:15', '11:35', 2],
    [21, 5, 1, 5, 'Kamis', '12:30', '13:50', 2],
    [22, 2, 3, 1, 'Jumat', '07:15', '08:35', 2],
    [23, 3, 2, 2, 'Jumat', '07:15', '08:35', 2],
    [24, 4, 1, 3, 'Jumat', '08:35', '09:55', 2],
    [25, 2, 1, 1, 'Jumat', '10:10', '11:30', 2],
    [26, 6, 2, 4, 'Jumat', '10:10', '11:30', 2],
    [27, 2, 1, 1, 'Sabtu', '07:30', '08:50', 2],
    [28, 3, 2, 2, 'Sabtu', '09:00', '10:20', 2],
  ]);

  appendRows(SHEET_NAMES.ABSENSI_GURU, [
    [1, 1, today, '06:55', '', 'Hadir', '', -6.19312, 106.83361],
    [2, 3, today, '07:05', '', 'Hadir', '', -6.19315, 106.83364],
    [3, 4, today, '', '', 'Ijin', 'Mengantar orang tua kontrol kesehatan ke rumah sakit', '', ''],
    [4, 5, today, '07:10', '', 'Hadir', '', -6.19309, 106.83358],
    [5, 6, today, '', '', 'Dinas Luar', 'Mengikuti MGMP Bahasa Inggris Tingkat Kota', '', ''],
    [6, 2, d1, '07:02', '14:35', 'Hadir', '', -6.19311, 106.83360],
    [7, 2, d2, '07:08', '14:40', 'Hadir', '', -6.19313, 106.83362],
    [8, 2, d3, '', '', 'Sakit', 'Demam dan flu, melampirkan surat dokter', '', ''],
    [9, 2, d4, '06:58', '14:30', 'Hadir', '', -6.193125, 106.833611],
    [10, 2, d5, '07:04', '14:45', 'Hadir', '', -6.193118, 106.833605],
  ]);

  appendRows(SHEET_NAMES.JURNAL, [
    [1, 1, 2, 1, 1, d2, 'Masuk', 'Bilangan Bulat dan Operasi Campuran', 'Siswa aktif mengerjakan soal di papan tulis.'],
    [2, 5, 2, 2, 1, d2, 'Masuk', 'Himpunan dan Diagram Venn', 'Evaluasi kuis singkat berjalan kondusif.'],
    [3, 8, 2, 3, 1, d3, 'Ijin', 'Pola Bilangan dan Barisan Aritmetika', 'Penugasan mandiri didampingi guru piket.'],
    [4, 12, 2, 1, 1, d4, 'Masuk', 'Bentuk Aljabar dan Penyederhanaan', 'Pembagian kelompok diskusi 4 siswa per tim.'],
  ]);

  appendRows(SHEET_NAMES.ABSENSI_SISWA, [
    [1, 1, 1, 'H'], [2, 1, 2, 'H'], [3, 1, 3, 'T'], [4, 1, 4, 'H'], [5, 1, 5, 'S'],
    [6, 2, 6, 'H'], [7, 2, 7, 'H'], [8, 2, 8, 'I'], [9, 2, 9, 'H'], [10, 2, 10, 'H'],
    [11, 3, 11, 'H'], [12, 3, 12, 'H'], [13, 3, 13, 'H'], [14, 3, 14, 'A'], [15, 3, 15, 'H'],
    [16, 4, 1, 'H'], [17, 4, 2, 'I'], [18, 4, 3, 'H'], [19, 4, 4, 'H'], [20, 4, 5, 'H'],
  ]);

  appendRows(SHEET_NAMES.PENILAIAN, [
    [1, 2, 1, 1, 1, 'Akademik', 'Formatif', 'Kuis Bilangan Bulat', d2, 88, '', ''],
    [2, 2, 1, 1, 2, 'Akademik', 'Formatif', 'Kuis Bilangan Bulat', d2, 92, '', ''],
    [3, 2, 1, 1, 3, 'Akademik', 'Formatif', 'Kuis Bilangan Bulat', d2, 78, '', ''],
    [4, 2, 1, 1, 1, 'Akademik', 'Sumatif', 'Ulangan Harian 1 Aljabar', d4, 86, '', ''],
    [5, 2, 1, 1, 2, 'Akademik', 'Sumatif', 'Ulangan Harian 1 Aljabar', d4, 94, '', ''],
    [6, 2, 1, 1, 1, 'Akademik', 'PTS', 'PTS Semester Ganjil', d5, 85, '', ''],
    [7, 2, 1, 1, 2, 'Akademik', 'PTS', 'PTS Semester Ganjil', d5, 91, '', ''],
    [8, 2, 1, 1, 1, 'Akademik', 'SAS', 'SAS Semester Ganjil', today, 89, '', ''],
    [9, 2, 1, 1, 2, 'Akademik', 'SAS', 'SAS Semester Ganjil', today, 93, '', ''],
    [10, 2, 1, 1, 1, 'Sikap', 'Sikap', 'Disiplin & Kerja Sama', d4, '', 'Sangat Baik', 'Membantu teman kelompok'],
    [11, 2, 1, 1, 2, 'Sikap', 'Sikap', 'Disiplin & Kerja Sama', d4, '', 'Sangat Baik', 'Tertib dan sopan'],
  ]);

  appendRows(SHEET_NAMES.KATEGORI_NILAI, [
    [1, 'Formatif', 'Penilaian Formatif', 25, 'Kuis, tugas harian, dan observasi proses belajar'],
    [2, 'Sumatif', 'Penilaian Sumatif', 25, 'Ulangan harian / asesmen lingkup materi'],
    [3, 'PTS', 'Penilaian Tengah Semester', 25, 'Evaluasi pencapaian tengah semester'],
    [4, 'SAS', 'Sumatif Akhir Semester', 25, 'Evaluasi akhir semester pembelajaran'],
  ]);
}

// ============================================================================
// HELPER BACA / TULIS TABEL SHEET
// ============================================================================

function readTable(sheetName) {
  const ss = getSpreadsheet();
  const sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() <= 1) return [];
  const values = sh.getDataRange().getValues();
  const headers = values[0];
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      let val = values[i][c];
      if (val instanceof Date) {
        const key = String(headers[c]);
        if (key === 'jam_masuk' || key === 'jam_pulang' || key === 'jam_mulai' || key === 'jam_selesai' || key === 'jam_masuk_sekolah' || key === 'jam_pulang_sekolah') {
          val = Utilities.formatDate(val, 'Asia/Jakarta', 'HH:mm');
        } else {
          val = Utilities.formatDate(val, 'Asia/Jakarta', 'yyyy-MM-dd');
        }
      }
      obj[headers[c]] = val;
    }
    rows.push(obj);
  }
  return rows;
}

function nextRowId(rows) {
  let maxId = 0;
  for (let i = 0; i < rows.length; i++) {
    const n = Number(rows[i].id) || 0;
    if (n > maxId) maxId = n;
  }
  return maxId + 1;
}

function findSheetRowIndexById(sheet, idVal) {
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (Number(data[i][0]) === Number(idVal)) {
      return i + 1;
    }
  }
  return -1;
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

// ============================================================================
// AUTENTIKASI & SESI
// ============================================================================

function requireSession(token) {
  if (!token) throw new Error('Sesi tidak ditemukan. Silakan login kembali.');
  const raw = CacheService.getScriptCache().get('sess_' + token);
  if (!raw) throw new Error('Sesi berakhir. Silakan login kembali.');
  const sess = JSON.parse(raw);
  const users = readTable(SHEET_NAMES.USERS);
  const fresh = users.find((u) => Number(u.id) === Number(sess.id) && Number(u.status_aktif) === 1);
  if (!fresh) throw new Error('Akun tidak aktif atau tidak ditemukan.');
  return fresh;
}

function requireAdmin(token) {
  const user = requireSession(token);
  if (String(user.role) !== 'admin') {
    throw new Error('403 Forbidden: Akses hanya diperbolehkan untuk Administrator.');
  }
  return user;
}

function apiGetPublicInfo() {
  ensureDatabaseReady();
  const sekolahList = readTable(SHEET_NAMES.SEKOLAH);
  const sk = sekolahList[0] || {
    id: 1,
    nama_sekolah: 'SMP Negeri 1 Nusantara',
    alamat: 'Jl. Pendidikan No. 45',
    latitude: -6.193125,
    longitude: 106.833611,
    radius_meter: 150,
    jam_masuk_sekolah: '07:00',
    jam_pulang_sekolah: '15:00',
  };
  return {
    nama_sekolah: String(sk.nama_sekolah),
    alamat: String(sk.alamat),
    radius_meter: Number(sk.radius_meter),
    jam_masuk_sekolah: String(sk.jam_masuk_sekolah || '07:00'),
    jam_pulang_sekolah: String(sk.jam_pulang_sekolah || '15:00'),
  };
}

function apiLogin(identitas, password) {
  ensureDatabaseReady();
  const idClean = String(identitas || '').trim();
  const pwClean = String(password || '');
  const users = readTable(SHEET_NAMES.USERS);
  const found = users.find((u) => String(u.no_hp).trim() === idClean || String(u.nip).trim() === idClean);

  if (!found || !verifyPassword(pwClean, found.password_hash)) {
    return { ok: false, message: 'No. HP / NIP atau password yang Anda masukkan salah.' };
  }
  if (Number(found.status_aktif) !== 1) {
    return { ok: false, message: 'Akun Anda berstatus non-aktif. Hubungi Administrator.' };
  }

  const token = Utilities.getUuid();
  CacheService.getScriptCache().put('sess_' + token, JSON.stringify({ id: Number(found.id), role: found.role }), 21600);
  return { ok: true, token: token, bootstrap: apiGetBootstrap(token) };
}

function apiLogout(token) {
  if (token) CacheService.getScriptCache().remove('sess_' + token);
  return { ok: true };
}

function apiGetBootstrap(token) {
  const user = requireSession(token);
  const sekolahList = readTable(SHEET_NAMES.SEKOLAH);
  const usersRaw = readTable(SHEET_NAMES.USERS);

  const safeUsers = usersRaw.map((u) => ({
    id: Number(u.id),
    role: String(u.role),
    nip: String(u.nip),
    nama_lengkap: String(u.nama_lengkap),
    no_hp: String(u.no_hp),
    jenis_kelamin: String(u.jenis_kelamin),
    jabatan: String(u.jabatan),
    alamat: String(u.alamat || ''),
    status_aktif: Number(u.status_aktif) === 1,
    hari_kerja: parseHariKerjaGas(u.hari_kerja),
  }));

  const currentUser = safeUsers.find((u) => u.id === Number(user.id));

  return {
    user: currentUser,
    today: todayIsoJakarta(),
    sekolah: sekolahList[0]
      ? {
          id: Number(sekolahList[0].id),
          nama_sekolah: String(sekolahList[0].nama_sekolah),
          alamat: String(sekolahList[0].alamat),
          latitude: Number(sekolahList[0].latitude),
          longitude: Number(sekolahList[0].longitude),
          radius_meter: Number(sekolahList[0].radius_meter),
          jam_masuk_sekolah: String(sekolahList[0].jam_masuk_sekolah || '07:00'),
          jam_pulang_sekolah: String(sekolahList[0].jam_pulang_sekolah || '15:00'),
        }
      : null,
    users: safeUsers,
    kelas: readTable(SHEET_NAMES.KELAS).map((k) => ({
      id: Number(k.id),
      nama_kelas: String(k.nama_kelas),
      wali_kelas_id: k.wali_kelas_id ? Number(k.wali_kelas_id) : null,
    })),
    mapel: readTable(SHEET_NAMES.MAPEL).map((m) => ({
      id: Number(m.id),
      kode_mapel: String(m.kode_mapel),
      nama_mapel: String(m.nama_mapel),
    })),
    siswa: readTable(SHEET_NAMES.SISWA).map((s) => ({
      id: Number(s.id),
      nis: String(s.nis),
      nama_siswa: String(s.nama_siswa),
      kelas_id: Number(s.kelas_id),
      jenis_kelamin: String(s.jenis_kelamin),
      status_aktif: Number(s.status_aktif) === 1,
    })),
    jadwal: readTable(SHEET_NAMES.JADWAL).map((j) => ({
      id: Number(j.id),
      guru_id: Number(j.guru_id),
      kelas_id: Number(j.kelas_id),
      mapel_id: Number(j.mapel_id),
      hari: String(j.hari),
      jam_mulai: String(j.jam_mulai),
      jam_selesai: String(j.jam_selesai),
      jumlah_jp: Number(j.jumlah_jp),
    })),
    absensiGuru: readTable(SHEET_NAMES.ABSENSI_GURU).map((a) => ({
      id: Number(a.id),
      guru_id: Number(a.guru_id),
      tanggal: String(a.tanggal),
      jam_masuk: a.jam_masuk ? String(a.jam_masuk) : null,
      jam_pulang: a.jam_pulang ? String(a.jam_pulang) : null,
      status: String(a.status),
      keterangan: a.keterangan ? String(a.keterangan) : null,
      lat_masuk: a.lat_masuk !== '' ? Number(a.lat_masuk) : null,
      lng_masuk: a.lng_masuk !== '' ? Number(a.lng_masuk) : null,
    })),
    jurnal: readTable(SHEET_NAMES.JURNAL).map((jr) => ({
      id: Number(jr.id),
      jadwal_id: Number(jr.jadwal_id),
      guru_id: Number(jr.guru_id),
      kelas_id: Number(jr.kelas_id),
      mapel_id: Number(jr.mapel_id),
      tanggal: String(jr.tanggal),
      status_mengajar: String(jr.status_mengajar),
      materi: String(jr.materi),
      catatan: String(jr.catatan || ''),
    })),
    absensiSiswa: readTable(SHEET_NAMES.ABSENSI_SISWA).map((ab) => ({
      id: Number(ab.id),
      jurnal_id: Number(ab.jurnal_id),
      siswa_id: Number(ab.siswa_id),
      status: String(ab.status),
    })),
    penilaian: readTable(SHEET_NAMES.PENILAIAN).map((p) => ({
      id: Number(p.id),
      guru_id: Number(p.guru_id),
      kelas_id: Number(p.kelas_id),
      mapel_id: Number(p.mapel_id),
      siswa_id: Number(p.siswa_id),
      kategori: String(p.kategori),
      jenis_penilaian: String(p.jenis_penilaian),
      judul_penilaian: String(p.judul_penilaian),
      tanggal: String(p.tanggal),
      nilai_angka: p.nilai_angka !== '' ? Number(p.nilai_angka) : null,
      predikat_sikap: p.predikat_sikap ? String(p.predikat_sikap) : null,
      catatan: String(p.catatan || ''),
    })),
    kategoriPenilaian: (() => {
      const rows = readTable(SHEET_NAMES.KATEGORI_NILAI);
      if (!rows.length) {
        return [
          { kode: 'Formatif', nama: 'Penilaian Formatif', persentase: 25, keterangan: 'Kuis, tugas harian, dan observasi proses belajar' },
          { kode: 'Sumatif', nama: 'Penilaian Sumatif', persentase: 25, keterangan: 'Ulangan harian / asesmen lingkup materi' },
          { kode: 'PTS', nama: 'Penilaian Tengah Semester', persentase: 25, keterangan: 'Evaluasi pencapaian tengah semester' },
          { kode: 'SAS', nama: 'Sumatif Akhir Semester', persentase: 25, keterangan: 'Evaluasi akhir semester pembelajaran' },
        ];
      }
      return rows.map((k) => ({
        kode: String(k.kode_kategori),
        nama: String(k.nama_kategori),
        persentase: Number(k.persentase),
        keterangan: String(k.keterangan || ''),
      }));
    })(),
  };
}

// ============================================================================
// API ABSENSI GPS HAVERSINE
// ============================================================================

function apiProsesAbsen(token, aksi, lat, lng) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const user = requireSession(token);
    const sekolah = readTable(SHEET_NAMES.SEKOLAH)[0];
    const jarak = haversineMeters(Number(lat), Number(lng), Number(sekolah.latitude), Number(sekolah.longitude));
    const radius = Number(sekolah.radius_meter);

    if (jarak > radius) {
      return {
        ok: false,
        message: 'Di luar radius sekolah! Jarak Anda ' + jarak.toFixed(1) + ' meter (batas maksimal ' + radius + ' meter).',
      };
    }

    const today = todayIsoJakarta();
    const hm = nowHmJakarta();
    const ss = getSpreadsheet();
    const sh = ss.getSheetByName(SHEET_NAMES.ABSENSI_GURU);
    const rows = readTable(SHEET_NAMES.ABSENSI_GURU);
    const existing = rows.find((r) => Number(r.guru_id) === Number(user.id) && String(r.tanggal) === today);

    if (aksi === 'masuk') {
      if (existing && existing.jam_masuk) {
        return { ok: false, message: 'Anda sudah melakukan absen masuk hari ini pukul ' + existing.jam_masuk + '.' };
      }
      if (existing) {
        const rowIdx = findSheetRowIndexById(sh, existing.id);
        sh.getRange(rowIdx, 4, 1, 6).setValues([[hm, existing.jam_pulang || '', 'Hadir', '', Number(lat), Number(lng)]]);
      } else {
        const id = nextRowId(rows);
        sh.appendRow([id, Number(user.id), today, hm, '', 'Hadir', '', Number(lat), Number(lng)]);
      }
      return {
        ok: true,
        message: 'Absen masuk berhasil dicatat pukul ' + hm + ' WIB (jarak ' + jarak.toFixed(1) + ' m).',
        bootstrap: apiGetBootstrap(token),
      };
    }

    if (!existing || !existing.jam_masuk) {
      return { ok: false, message: 'Anda belum melakukan absen masuk hari ini.' };
    }
    if (existing.jam_pulang) {
      return { ok: false, message: 'Anda sudah melakukan absen pulang pukul ' + existing.jam_pulang + '.' };
    }
    const rowIdx = findSheetRowIndexById(sh, existing.id);
    sh.getRange(rowIdx, 5).setValue(hm);
    return {
      ok: true,
      message: 'Absen pulang berhasil dicatat pukul ' + hm + ' WIB (jarak ' + jarak.toFixed(1) + ' m).',
      bootstrap: apiGetBootstrap(token),
    };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// API JURNAL MENGAJAR & ABSENSI SISWA TERPADU
// ============================================================================

function apiSaveJurnalTerpadu(token, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const user = requireSession(token);
    const ss = getSpreadsheet();
    const shJurnal = ss.getSheetByName(SHEET_NAMES.JURNAL);
    const shAbsSiswa = ss.getSheetByName(SHEET_NAMES.ABSENSI_SISWA);

    const jadwalList = readTable(SHEET_NAMES.JADWAL);
    const jadwal = jadwalList.find((j) => Number(j.id) === Number(payload.jadwalId));
    if (!jadwal) throw new Error('Jadwal mengajar tidak ditemukan.');
    if (Number(jadwal.guru_id) !== Number(user.id) && String(user.role) !== 'admin') {
      throw new Error('Anda tidak memiliki akses pada jadwal ini.');
    }

    const tanggal = payload.tanggal || todayIsoJakarta();
    const jurnalRows = readTable(SHEET_NAMES.JURNAL);
    let existing = null;
    if (payload.jurnalId) {
      existing = jurnalRows.find((r) => Number(r.id) === Number(payload.jurnalId));
    } else {
      existing = jurnalRows.find((r) => Number(r.jadwal_id) === Number(jadwal.id) && String(r.tanggal) === tanggal);
    }

    let jurnalId;
    if (existing) {
      jurnalId = Number(existing.id);
      const rIdx = findSheetRowIndexById(shJurnal, jurnalId);
      shJurnal.getRange(rIdx, 7, 1, 3).setValues([[payload.statusMengajar, payload.materi, payload.catatan || '']]);
    } else {
      jurnalId = nextRowId(jurnalRows);
      shJurnal.appendRow([
        jurnalId,
        Number(jadwal.id),
        Number(jadwal.guru_id),
        Number(jadwal.kelas_id),
        Number(jadwal.mapel_id),
        tanggal,
        payload.statusMengajar,
        payload.materi,
        payload.catatan || '',
      ]);
    }

    // Hapus absensi siswa lama untuk jurnalId ini lalu tulis ulang
    const absData = shAbsSiswa.getDataRange().getValues();
    for (let i = absData.length - 1; i >= 1; i--) {
      if (Number(absData[i][1]) === jurnalId) {
        shAbsSiswa.deleteRow(i + 1);
      }
    }

    const absRowsRemaining = readTable(SHEET_NAMES.ABSENSI_SISWA);
    let nextAbsId = nextRowId(absRowsRemaining);
    const absMap = payload.absensiSiswa || {};
    const newAbsRows = Object.keys(absMap).map((sid) => [nextAbsId++, jurnalId, Number(sid), String(absMap[sid])]);
    if (newAbsRows.length > 0) {
      shAbsSiswa.getRange(shAbsSiswa.getLastRow() + 1, 1, newAbsRows.length, 4).setValues(newAbsRows);
    }

    return {
      ok: true,
      message: 'Jurnal mengajar dan absensi siswa berhasil disimpan terpadu.',
      bootstrap: apiGetBootstrap(token),
    };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// API PENILAIAN SISWA (FORMATIF, SUMATIF, PTS, SAS, SIKAP) UNTUK SEMUA GURU
// ============================================================================

function apiSavePenilaianBulk(token, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const user = requireSession(token);
    if (String(user.role) !== 'admin') {
      const jadwalRows = readTable(SHEET_NAMES.JADWAL);
      const allowed = jadwalRows.some(
        (j) =>
          Number(j.guru_id) === Number(user.id) &&
          Number(j.kelas_id) === Number(payload.kelas_id) &&
          Number(j.mapel_id) === Number(payload.mapel_id)
      );
      if (!allowed) {
        return {
          ok: false,
          message: 'Akses ditolak: Guru hanya dapat mengentri penilaian sesuai kelas dan mata pelajaran pada Jadwal Mengajar sendiri.',
        };
      }
    }

    const ss = getSpreadsheet();
    const sh = ss.getSheetByName(SHEET_NAMES.PENILAIAN);
    const existing = readTable(SHEET_NAMES.PENILAIAN);
    let nextId = nextRowId(existing);

    const allowedAkademik = ['Formatif', 'Sumatif', 'PTS', 'SAS'];
    const jenisRaw = String(payload.jenis_penilaian || '');
    const isSikap = payload.kategori === 'Sikap' || jenisRaw === 'Sikap';
    const kategori = isSikap ? 'Sikap' : 'Akademik';
    const jenis = isSikap ? 'Sikap' : (allowedAkademik.indexOf(jenisRaw) !== -1 ? jenisRaw : 'Formatif');

    const rowsToAdd = (payload.entries || []).map((entry) => [
      nextId++,
      Number(user.id),
      Number(payload.kelas_id),
      Number(payload.mapel_id),
      Number(entry.siswa_id),
      kategori,
      jenis,
      String(payload.judul_penilaian),
      String(payload.tanggal || todayIsoJakarta()),
      kategori === 'Akademik' && entry.nilai_angka !== null ? Number(entry.nilai_angka) : '',
      kategori === 'Sikap' ? String(entry.predikat_sikap || 'Baik') : '',
      kategori === 'Sikap' ? String(entry.catatan || '') : '',
    ]);

    if (rowsToAdd.length === 0) {
      return { ok: false, message: 'Tidak ada nilai atau predikat siswa yang diisi.' };
    }
    sh.getRange(sh.getLastRow() + 1, 1, rowsToAdd.length, 12).setValues(rowsToAdd);
    return {
      ok: true,
      message: 'Berhasil menyimpan ' + rowsToAdd.length + ' data penilaian ' + jenis + '.',
      bootstrap: apiGetBootstrap(token),
    };
  } finally {
    lock.releaseLock();
  }
}

function apiDeletePenilaian(token, id) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const user = requireSession(token);
    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.PENILAIAN);
    const rows = readTable(SHEET_NAMES.PENILAIAN);
    const target = rows.find((r) => Number(r.id) === Number(id));
    if (!target) return { ok: false, message: 'Data penilaian tidak ditemukan.' };
    if (String(user.role) !== 'admin' && Number(target.guru_id) !== Number(user.id)) {
      throw new Error('Anda hanya dapat menghapus data penilaian milik Anda sendiri.');
    }
    const rIdx = findSheetRowIndexById(sh, id);
    if (rIdx > 0) sh.deleteRow(rIdx);
    return { ok: true, message: 'Data penilaian berhasil dihapus.', bootstrap: apiGetBootstrap(token) };
  } finally {
    lock.releaseLock();
  }
}

function apiSaveKategoriPenilaian(token, items) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    requireSession(token);
    ensureDatabaseReady();
    const list = Array.isArray(items) ? items : [];
    const allowed = ['Formatif', 'Sumatif', 'PTS', 'SAS'];
    const defaultNama = {
      Formatif: 'Penilaian Formatif',
      Sumatif: 'Penilaian Sumatif',
      PTS: 'Penilaian Tengah Semester',
      SAS: 'Sumatif Akhir Semester',
    };
    const cleaned = [];
    let total = 0;

    allowed.forEach((kode, idx) => {
      const match = list.find((x) => String(x.kode) === kode) || {};
      const pct = Math.round((Number(match.persentase) || 0) * 100) / 100;
      total += pct;
      cleaned.push([
        idx + 1,
        kode,
        String(match.nama || defaultNama[kode]),
        pct,
        String(match.keterangan || ''),
      ]);
    });

    total = Math.round(total * 100) / 100;
    if (Math.abs(total - 100) > 0.01) {
      return { ok: false, message: 'Total persentase kategori penilaian akademik harus tepat 100% (saat ini ' + total + '%).' };
    }

    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.KATEGORI_NILAI);
    if (sh.getLastRow() > 1) {
      sh.deleteRows(2, sh.getLastRow() - 1);
    }
    sh.getRange(2, 1, cleaned.length, 5).setValues(cleaned);

    return {
      ok: true,
      message: 'Bobot persentase kategori penilaian berhasil disimpan (Total 100%).',
      bootstrap: apiGetBootstrap(token),
    };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// API JADWAL MENGAJAR MANDIRI GURU
// ============================================================================

function apiSaveJadwalGuru(token, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const user = requireSession(token);
    const allowedDays = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
    const hariClean = String(payload.hari || '').trim();
    if (allowedDays.indexOf(hariClean) === -1) {
      return { ok: false, message: 'Hari mengajar harus dipilih dari Senin sampai Minggu.' };
    }
    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.JADWAL);
    const rows = readTable(SHEET_NAMES.JADWAL);

    if (payload.id) {
      const existing = rows.find((r) => Number(r.id) === Number(payload.id));
      if (!existing || Number(existing.guru_id) !== Number(user.id)) {
        throw new Error('Anda hanya boleh mengubah jadwal milik Anda sendiri.');
      }
      const rIdx = findSheetRowIndexById(sh, payload.id);
      sh.getRange(rIdx, 3, 1, 6).setValues([[
        Number(payload.kelas_id),
        Number(payload.mapel_id),
        hariClean,
        String(payload.jam_mulai),
        String(payload.jam_selesai),
        Math.max(1, Number(payload.jumlah_jp || 2)),
      ]]);
      return { ok: true, message: 'Jadwal mengajar Anda berhasil diperbarui.', bootstrap: apiGetBootstrap(token) };
    }

    const newId = nextRowId(rows);
    sh.appendRow([
      newId,
      Number(user.id),
      Number(payload.kelas_id),
      Number(payload.mapel_id),
      hariClean,
      String(payload.jam_mulai),
      String(payload.jam_selesai),
      Math.max(1, Number(payload.jumlah_jp || 2)),
    ]);
    return { ok: true, message: 'Jadwal mengajar baru Anda berhasil ditambahkan.', bootstrap: apiGetBootstrap(token) };
  } finally {
    lock.releaseLock();
  }
}

function apiDeleteJadwalGuru(token, id) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const user = requireSession(token);
    const jurnalRows = readTable(SHEET_NAMES.JURNAL);
    if (jurnalRows.some((jr) => Number(jr.jadwal_id) === Number(id))) {
      return { ok: false, message: 'Jadwal tidak dapat dihapus karena sudah memiliki riwayat jurnal mengajar.' };
    }
    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.JADWAL);
    const rows = readTable(SHEET_NAMES.JADWAL);
    const target = rows.find((r) => Number(r.id) === Number(id));
    if (!target || Number(target.guru_id) !== Number(user.id)) {
      throw new Error('Anda hanya boleh menghapus jadwal milik Anda sendiri.');
    }
    const rIdx = findSheetRowIndexById(sh, id);
    if (rIdx > 0) sh.deleteRow(rIdx);
    return { ok: true, message: 'Jadwal mengajar Anda berhasil dihapus.', bootstrap: apiGetBootstrap(token) };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// API PROFIL PENGGUNA
// ============================================================================

function apiUpdateProfil(token, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const user = requireSession(token);
    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.USERS);
    const rIdx = findSheetRowIndexById(sh, user.id);
    sh.getRange(rIdx, 4).setValue(String(payload.nama_lengkap));
    sh.getRange(rIdx, 7).setValue(String(payload.jenis_kelamin));
    sh.getRange(rIdx, 8).setValue(String(payload.jabatan));
    sh.getRange(rIdx, 9).setValue(String(payload.alamat || ''));
    return { ok: true, message: 'Biodata profil berhasil diperbarui.', bootstrap: apiGetBootstrap(token) };
  } finally {
    lock.releaseLock();
  }
}

function apiChangePassword(token, pwLama, pwBaru) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const user = requireSession(token);
    if (!verifyPassword(pwLama, user.password_hash)) {
      return { ok: false, message: 'Password lama yang Anda masukkan tidak sesuai.' };
    }
    if (String(pwBaru || '').length < 6) {
      return { ok: false, message: 'Password baru minimal 6 karakter.' };
    }
    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.USERS);
    const rIdx = findSheetRowIndexById(sh, user.id);
    sh.getRange(rIdx, 6).setValue(hashPassword(pwBaru));
    return { ok: true, message: 'Password Anda berhasil diperbarui.' };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// API KHUSUS ADMINISTRATOR (RBAC KETAT)
// ============================================================================

function apiAdminSaveLokasi(token, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    requireAdmin(token);
    ensureDatabaseReady();
    const jamMasuk = String(payload.jam_masuk_sekolah || '07:00').trim().slice(0, 5);
    const jamPulang = String(payload.jam_pulang_sekolah || '15:00').trim().slice(0, 5);
    const hmRe = /^\d{2}:\d{2}$/;
    if (!hmRe.test(jamMasuk) || !hmRe.test(jamPulang)) {
      return { ok: false, message: 'Format jam masuk dan jam pulang sekolah harus HH:MM.' };
    }
    if (jamPulang <= jamMasuk) {
      return { ok: false, message: 'Jam pulang sekolah harus lebih akhir daripada jam masuk sekolah.' };
    }

    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.SEKOLAH);
    const rows = readTable(SHEET_NAMES.SEKOLAH);
    if (rows.length > 0) {
      sh.getRange(2, 2, 1, 7).setValues([[
        String(payload.nama_sekolah),
        String(payload.alamat),
        Number(payload.latitude),
        Number(payload.longitude),
        Number(payload.radius_meter),
        jamMasuk,
        jamPulang,
      ]]);
    } else {
      sh.appendRow([1, String(payload.nama_sekolah), String(payload.alamat), Number(payload.latitude), Number(payload.longitude), Number(payload.radius_meter), jamMasuk, jamPulang]);
    }
    return {
      ok: true,
      message: 'Lokasi, radius GPS (' + payload.radius_meter + 'm), serta jam sekolah (' + jamMasuk + ' - ' + jamPulang + ') berhasil diperbarui.',
      bootstrap: apiGetBootstrap(token),
    };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminSaveSiswa(token, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    requireAdmin(token);
    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.SISWA);
    const rows = readTable(SHEET_NAMES.SISWA);
    if (payload.id) {
      const rIdx = findSheetRowIndexById(sh, payload.id);
      sh.getRange(rIdx, 2, 1, 5).setValues([[
        String(payload.nis),
        String(payload.nama_siswa),
        Number(payload.kelas_id),
        String(payload.jenis_kelamin),
        payload.status_aktif ? 1 : 0,
      ]]);
    } else {
      sh.appendRow([
        nextRowId(rows),
        String(payload.nis),
        String(payload.nama_siswa),
        Number(payload.kelas_id),
        String(payload.jenis_kelamin),
        payload.status_aktif ? 1 : 0,
      ]);
    }
    return { ok: true, message: payload.id ? 'Data siswa diperbarui.' : 'Siswa baru ditambahkan.', bootstrap: apiGetBootstrap(token) };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminDeleteSiswa(token, id) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    requireAdmin(token);
    const abs = readTable(SHEET_NAMES.ABSENSI_SISWA);
    if (abs.some((a) => Number(a.siswa_id) === Number(id))) {
      return { ok: false, message: 'Siswa memiliki riwayat absensi. Ubah status menjadi Non-Aktif.' };
    }
    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.SISWA);
    const rIdx = findSheetRowIndexById(sh, id);
    if (rIdx > 0) sh.deleteRow(rIdx);
    return { ok: true, message: 'Data siswa berhasil dihapus.', bootstrap: apiGetBootstrap(token) };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminImportSiswa(token, importRows) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    requireAdmin(token);
    const ss = getSpreadsheet();
    const shKelas = ss.getSheetByName(SHEET_NAMES.KELAS);
    const shSiswa = ss.getSheetByName(SHEET_NAMES.SISWA);

    const kelasRows = readTable(SHEET_NAMES.KELAS);
    let nextKelasId = nextRowId(kelasRows);
    const kelasMap = {};
    kelasRows.forEach((k) => {
      kelasMap[String(k.nama_kelas).toLowerCase().trim()] = Number(k.id);
    });

    const siswaRows = readTable(SHEET_NAMES.SISWA);
    let nextSiswaId = nextRowId(siswaRows);
    const siswaByNis = {};
    siswaRows.forEach((s) => {
      siswaByNis[String(s.nis).trim()] = Number(s.id);
    });

    let added = 0;
    let updated = 0;
    const toAppend = [];

    (importRows || []).forEach((r) => {
      const nis = String(r.nis || '').trim();
      const nama = String(r.nama_siswa || '').trim();
      const namaKelas = String(r.kelas || '').trim();
      if (!nis || !nama || !namaKelas) return;

      const kKey = namaKelas.toLowerCase();
      if (!kelasMap[kKey]) {
        const newKId = nextKelasId++;
        shKelas.appendRow([newKId, namaKelas, '']);
        kelasMap[kKey] = newKId;
      }
      const kelasId = kelasMap[kKey];
      const jk = String(r.jenis_kelamin || 'L').toUpperCase() === 'P' ? 'P' : 'L';
      const aktif = r.status_aktif ? 1 : 0;

      if (siswaByNis[nis]) {
        const rIdx = findSheetRowIndexById(shSiswa, siswaByNis[nis]);
        if (rIdx > 0) {
          shSiswa.getRange(rIdx, 3, 1, 4).setValues([[nama, kelasId, jk, aktif]]);
          updated++;
        }
      } else {
        toAppend.push([nextSiswaId++, nis, nama, kelasId, jk, aktif]);
        added++;
      }
    });

    if (toAppend.length > 0) {
      shSiswa.getRange(shSiswa.getLastRow() + 1, 1, toAppend.length, 6).setValues(toAppend);
    }

    return {
      ok: true,
      message: 'Import Excel Siswa selesai: ' + added + ' ditambahkan, ' + updated + ' diperbarui.',
      bootstrap: apiGetBootstrap(token),
    };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminSaveGuru(token, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    requireAdmin(token);
    ensureDatabaseReady();
    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.USERS);
    const rows = readTable(SHEET_NAMES.USERS);
    const role = payload.role === 'admin' ? 'admin' : 'guru';

    if (payload.id) {
      const rIdx = findSheetRowIndexById(sh, payload.id);
      sh.getRange(rIdx, 2, 1, 4).setValues([[role, String(payload.nip), String(payload.nama_lengkap), String(payload.no_hp)]]);
      if (payload.password && String(payload.password).length >= 6) {
        sh.getRange(rIdx, 6).setValue(hashPassword(payload.password));
      }
      sh.getRange(rIdx, 7, 1, 4).setValues([[String(payload.jenis_kelamin), String(payload.jabatan), '', payload.status_aktif ? 1 : 0]]);
      if (payload.hari_kerja) {
        sh.getRange(rIdx, 11).setValue(parseHariKerjaGas(payload.hari_kerja).join(','));
      }
    } else {
      const pw = payload.password && String(payload.password).length >= 6 ? payload.password : '123456';
      const hkCsv = parseHariKerjaGas(payload.hari_kerja).join(',');
      sh.appendRow([
        nextRowId(rows),
        role,
        String(payload.nip),
        String(payload.nama_lengkap),
        String(payload.no_hp),
        hashPassword(pw),
        String(payload.jenis_kelamin),
        String(payload.jabatan),
        '',
        payload.status_aktif ? 1 : 0,
        hkCsv,
      ]);
    }
    return { ok: true, message: payload.id ? 'Data pengguna diperbarui.' : 'Pengguna baru ditambahkan.', bootstrap: apiGetBootstrap(token) };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminDeleteGuru(token, id) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const admin = requireAdmin(token);
    const targetId = Number(id);
    if (Number(admin.id) === targetId) {
      return { ok: false, message: 'Tidak dapat menghapus akun yang sedang digunakan login.' };
    }

    const ss = getSpreadsheet();
    const deleteMatchingRows = (sheetName, predicate) => {
      const sh = ss.getSheetByName(sheetName);
      if (!sh || sh.getLastRow() <= 1) return;
      const values = sh.getDataRange().getValues();
      for (let i = values.length - 1; i >= 1; i--) {
        if (predicate(values[i])) {
          sh.deleteRow(i + 1);
        }
      }
    };

    const deletedJurnalIds = {};
    const shJurnal = ss.getSheetByName(SHEET_NAMES.JURNAL);
    if (shJurnal && shJurnal.getLastRow() > 1) {
      const jVals = shJurnal.getDataRange().getValues();
      for (let i = 1; i < jVals.length; i++) {
        if (Number(jVals[i][2]) === targetId) {
          deletedJurnalIds[Number(jVals[i][0])] = true;
        }
      }
    }

    deleteMatchingRows(SHEET_NAMES.ABSENSI_SISWA, (row) => !!deletedJurnalIds[Number(row[1])]);
    deleteMatchingRows(SHEET_NAMES.PENILAIAN, (row) => Number(row[1]) === targetId);
    deleteMatchingRows(SHEET_NAMES.JURNAL, (row) => Number(row[2]) === targetId);
    deleteMatchingRows(SHEET_NAMES.ABSENSI_GURU, (row) => Number(row[1]) === targetId);
    deleteMatchingRows(SHEET_NAMES.JADWAL, (row) => Number(row[1]) === targetId);

    const shKelas = ss.getSheetByName(SHEET_NAMES.KELAS);
    if (shKelas && shKelas.getLastRow() > 1) {
      const kVals = shKelas.getDataRange().getValues();
      for (let i = 1; i < kVals.length; i++) {
        if (kVals[i][2] !== '' && Number(kVals[i][2]) === targetId) {
          shKelas.getRange(i + 1, 3).setValue('');
        }
      }
    }

    const sh = ss.getSheetByName(SHEET_NAMES.USERS);
    const rIdx = findSheetRowIndexById(sh, targetId);
    if (rIdx > 0) sh.deleteRow(rIdx);
    return { ok: true, message: 'Data pengguna beserta relasi terkait berhasil dihapus.', bootstrap: apiGetBootstrap(token) };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminImportGuru(token, importRows) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    requireAdmin(token);
    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.USERS);
    const rows = readTable(SHEET_NAMES.USERS);
    let nextId = nextRowId(rows);
    let added = 0;
    let updated = 0;
    const toAppend = [];

    (importRows || []).forEach((r) => {
      const nip = String(r.nip || '').trim();
      const nama = String(r.nama_lengkap || '').trim();
      const noHp = String(r.no_hp || '').trim();
      if (!nip || !nama || !noHp) return;

      const role = String(r.role).toLowerCase() === 'admin' ? 'admin' : 'guru';
      const jk = String(r.jenis_kelamin || 'L').toUpperCase() === 'P' ? 'P' : 'L';
      const jab = String(r.jabatan || 'Guru Mata Pelajaran').trim();
      const aktif = r.status_aktif ? 1 : 0;
      const pwRaw = String(r.password || '').trim();

      const exist = rows.find((u) => String(u.no_hp).trim() === noHp || String(u.nip).trim() === nip);
      if (exist) {
        const rIdx = findSheetRowIndexById(sh, exist.id);
        if (rIdx > 0) {
          sh.getRange(rIdx, 2, 1, 4).setValues([[role, nip, nama, noHp]]);
          if (pwRaw.length >= 6) sh.getRange(rIdx, 6).setValue(hashPassword(pwRaw));
          sh.getRange(rIdx, 7, 1, 2).setValues([[jk, jab]]);
          sh.getRange(rIdx, 10).setValue(aktif);
          updated++;
        }
      } else {
        const finalPw = pwRaw.length >= 6 ? pwRaw : '123456';
        toAppend.push([nextId++, role, nip, nama, noHp, hashPassword(finalPw), jk, jab, '', aktif, 'Senin,Selasa,Rabu,Kamis,Jumat']);
        added++;
      }
    });

    if (toAppend.length > 0) {
      sh.getRange(sh.getLastRow() + 1, 1, toAppend.length, 11).setValues(toAppend);
    }

    return {
      ok: true,
      message: 'Import Excel Guru selesai: ' + added + ' ditambahkan, ' + updated + ' diperbarui.',
      bootstrap: apiGetBootstrap(token),
    };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminAddKelas(token, namaKelas, waliId) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    requireAdmin(token);
    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.KELAS);
    const rows = readTable(SHEET_NAMES.KELAS);
    sh.appendRow([nextRowId(rows), String(namaKelas).trim(), waliId ? Number(waliId) : '']);
    return { ok: true, message: 'Kelas baru ditambahkan.', bootstrap: apiGetBootstrap(token) };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminDeleteKelas(token, id) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    requireAdmin(token);
    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.KELAS);
    const rIdx = findSheetRowIndexById(sh, id);
    if (rIdx > 0) sh.deleteRow(rIdx);
    return { ok: true, message: 'Kelas berhasil dihapus.', bootstrap: apiGetBootstrap(token) };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminAddMapel(token, kode, nama) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    requireAdmin(token);
    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.MAPEL);
    const rows = readTable(SHEET_NAMES.MAPEL);
    sh.appendRow([nextRowId(rows), String(kode).trim().toUpperCase(), String(nama).trim()]);
    return { ok: true, message: 'Mata pelajaran ditambahkan.', bootstrap: apiGetBootstrap(token) };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminDeleteMapel(token, id) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    requireAdmin(token);
    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.MAPEL);
    const rIdx = findSheetRowIndexById(sh, id);
    if (rIdx > 0) sh.deleteRow(rIdx);
    return { ok: true, message: 'Mata pelajaran dihapus.', bootstrap: apiGetBootstrap(token) };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminDeleteAllData(token, scope) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const admin = requireAdmin(token);
    const ss = getSpreadsheet();
    const clearSheet = (name) => {
      const sh = ss.getSheetByName(name);
      if (sh && sh.getLastRow() > 1) {
        sh.deleteRows(2, sh.getLastRow() - 1);
      }
    };
    const deleteUsersExceptAdmin = () => {
      const shUsers = ss.getSheetByName(SHEET_NAMES.USERS);
      if (!shUsers || shUsers.getLastRow() <= 1) return;
      const data = shUsers.getDataRange().getValues();
      for (let i = data.length - 1; i >= 1; i--) {
        if (Number(data[i][0]) !== Number(admin.id)) {
          shUsers.deleteRow(i + 1);
        }
      }
    };

    if (scope === 'siswa') {
      clearSheet(SHEET_NAMES.ABSENSI_SISWA);
      clearSheet(SHEET_NAMES.PENILAIAN);
      clearSheet(SHEET_NAMES.SISWA);
      return {
        ok: true,
        message: 'Seluruh data siswa beserta riwayat absensi dan penilaian siswa berhasil dihapus.',
        bootstrap: apiGetBootstrap(token),
      };
    }

    if (scope === 'guru') {
      clearSheet(SHEET_NAMES.PENILAIAN);
      clearSheet(SHEET_NAMES.ABSENSI_SISWA);
      clearSheet(SHEET_NAMES.JURNAL);
      clearSheet(SHEET_NAMES.ABSENSI_GURU);
      clearSheet(SHEET_NAMES.JADWAL);
      const shKelas = ss.getSheetByName(SHEET_NAMES.KELAS);
      if (shKelas && shKelas.getLastRow() > 1) {
        const kData = shKelas.getDataRange().getValues();
        for (let i = 1; i < kData.length; i++) {
          if (kData[i][2] !== '' && Number(kData[i][2]) !== Number(admin.id)) {
            shKelas.getRange(i + 1, 3).setValue('');
          }
        }
      }
      deleteUsersExceptAdmin();
      return {
        ok: true,
        message: 'Seluruh data guru, jadwal mengajar, absensi guru, jurnal, dan penilaian berhasil dihapus (akun Administrator aktif tetap dipertahankan).',
        bootstrap: apiGetBootstrap(token),
      };
    }

    if (scope === 'transaksi') {
      clearSheet(SHEET_NAMES.PENILAIAN);
      clearSheet(SHEET_NAMES.ABSENSI_SISWA);
      clearSheet(SHEET_NAMES.JURNAL);
      clearSheet(SHEET_NAMES.ABSENSI_GURU);
      return {
        ok: true,
        message: 'Seluruh data transaksi absensi guru, jurnal mengajar, absensi siswa, dan penilaian berhasil dibersihkan.',
        bootstrap: apiGetBootstrap(token),
      };
    }

    if (scope === 'semua') {
      clearSheet(SHEET_NAMES.PENILAIAN);
      clearSheet(SHEET_NAMES.ABSENSI_SISWA);
      clearSheet(SHEET_NAMES.JURNAL);
      clearSheet(SHEET_NAMES.ABSENSI_GURU);
      clearSheet(SHEET_NAMES.JADWAL);
      clearSheet(SHEET_NAMES.SISWA);
      clearSheet(SHEET_NAMES.KELAS);
      clearSheet(SHEET_NAMES.MAPEL);
      deleteUsersExceptAdmin();
      return {
        ok: true,
        message: 'Reset total berhasil: seluruh data master & transaksi telah dihapus (pengaturan lokasi sekolah dan akun Administrator aktif dipertahankan).',
        bootstrap: apiGetBootstrap(token),
      };
    }

    return { ok: false, message: 'Scope penghapusan data tidak dikenali.' };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// API BACKUP & RESTORE DATA OLEH ADMINISTRATOR
// ============================================================================

function apiAdminBackupJson(token) {
  const admin = requireAdmin(token);
  ensureDatabaseReady();
  const tables = {};
  Object.keys(SHEET_HEADERS).forEach((sheetName) => {
    tables[sheetName] = readTable(sheetName);
  });
  return {
    ok: true,
    backup: {
      app: 'Sistem Informasi Absensi Guru & Jurnal Mengajar (Google Apps Script)',
      version: '2.0',
      exported_at: new Date().toISOString(),
      exported_by: String(admin.nama_lengkap),
      tables: tables,
    },
  };
}

function apiAdminRestoreJson(token, backupPayload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    requireAdmin(token);
    ensureDatabaseReady();
    const tables = backupPayload && backupPayload.tables ? backupPayload.tables : backupPayload;
    if (!tables || !Array.isArray(tables.users) || tables.users.length === 0 || !Array.isArray(tables.pengaturan_sekolah)) {
      return { ok: false, message: 'Struktur file JSON backup tidak valid atau kosong.' };
    }

    const ss = getSpreadsheet();
    Object.keys(SHEET_HEADERS).forEach((sheetName) => {
      let sh = ss.getSheetByName(sheetName);
      if (!sh) {
        sh = ss.insertSheet(sheetName);
        sh.appendRow(SHEET_HEADERS[sheetName]);
        sh.getRange(1, 1, 1, SHEET_HEADERS[sheetName].length).setFontWeight('bold');
      } else if (sh.getLastRow() > 1) {
        sh.deleteRows(2, sh.getLastRow() - 1);
      }

      const headers = SHEET_HEADERS[sheetName];
      const rows = Array.isArray(tables[sheetName]) ? tables[sheetName] : [];
      if (rows.length > 0) {
        const matrix = rows.map((r) => headers.map((h) => (r[h] !== undefined && r[h] !== null ? r[h] : '')));
        sh.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
      }
    });

    return {
      ok: true,
      message: 'Pemulihan (Restore) seluruh data dari file backup JSON berhasil dijalankan.',
      bootstrap: apiGetBootstrap(token),
    };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// API HARI KERJA & KEHADIRAN MINGGUAN GURU (KHUSUS ADMINISTRATOR)
// ============================================================================

function apiAdminSaveHariKerja(token, guruId, days) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    requireAdmin(token);
    ensureDatabaseReady();
    const cleaned = parseHariKerjaGas(days);
    const sh = getSpreadsheet().getSheetByName(SHEET_NAMES.USERS);
    const rIdx = findSheetRowIndexById(sh, guruId);
    if (rIdx <= 0) {
      return { ok: false, message: 'Data guru tidak ditemukan.' };
    }
    sh.getRange(rIdx, 11).setValue(cleaned.join(','));
    return {
      ok: true,
      message: 'Hari kerja mingguan guru diperbarui (' + cleaned.join(', ') + ').',
      bootstrap: apiGetBootstrap(token),
    };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminSaveWeeklyAttendance(token, entries) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    requireAdmin(token);
    ensureDatabaseReady();
    const ss = getSpreadsheet();
    const sh = ss.getSheetByName(SHEET_NAMES.ABSENSI_GURU);
    const sekolah = readTable(SHEET_NAMES.SEKOLAH)[0] || {};
    const defaultJamMasuk = String(sekolah.jam_masuk_sekolah || '07:00');
    const allowedStatus = ['Belum', 'Hadir', 'Ijin', 'Sakit', 'Dinas Luar', 'Alfa'];
    const list = Array.isArray(entries) ? entries : [];

    // Peta indeks baris absensi yang sudah ada: guruId|tanggal -> { id, rowIdx, jam_masuk, jam_pulang }
    const existingRows = readTable(SHEET_NAMES.ABSENSI_GURU);
    let nextId = nextRowId(existingRows);
    const existingMap = {};
    existingRows.forEach((r) => {
      existingMap[Number(r.guru_id) + '|' + String(r.tanggal)] = r;
    });

    const rowsToDeleteIds = [];
    const rowsToAppend = [];

    list.forEach((item) => {
      const gId = Number(item.guru_id);
      const tgl = String(item.tanggal || '').trim();
      const st = String(item.status || 'Belum').trim();
      const ket = String(item.keterangan || '').trim();
      if (!gId || !/^\d{4}-\d{2}-\d{2}$/.test(tgl) || allowedStatus.indexOf(st) === -1) return;

      const key = gId + '|' + tgl;
      const exist = existingMap[key];

      if (st === 'Belum') {
        if (exist) rowsToDeleteIds.push(Number(exist.id));
        return;
      }

      if (exist) {
        const rIdx = findSheetRowIndexById(sh, exist.id);
        if (rIdx > 0) {
          const jm = st === 'Hadir' ? (exist.jam_masuk || defaultJamMasuk) : '';
          const jp = st === 'Hadir' ? (exist.jam_pulang || '') : '';
          sh.getRange(rIdx, 4, 1, 4).setValues([[jm, jp, st, ket]]);
        }
      } else {
        const jmNew = st === 'Hadir' ? defaultJamMasuk : '';
        rowsToAppend.push([nextId++, gId, tgl, jmNew, '', st, ket, '', '']);
      }
    });

    if (rowsToDeleteIds.length > 0) {
      const rawData = sh.getDataRange().getValues();
      for (let i = rawData.length - 1; i >= 1; i--) {
        if (rowsToDeleteIds.indexOf(Number(rawData[i][0])) !== -1) {
          sh.deleteRow(i + 1);
        }
      }
    }

    if (rowsToAppend.length > 0) {
      sh.getRange(sh.getLastRow() + 1, 1, rowsToAppend.length, 9).setValues(rowsToAppend);
    }

    return {
      ok: true,
      message: 'Kehadiran mingguan guru berhasil disimpan ke Google Sheets.',
      bootstrap: apiGetBootstrap(token),
    };
  } finally {
    lock.releaseLock();
  }
}


