/**
 * ============================================================================
 * GOOGLE APPS SCRIPT — ENDPOINT JSON (doGet / doPost) SINKRONISASI GOOGLE SHEETS
 * ============================================================================
 * Cara Pemasangan:
 * 1. Buka Google Sheets Anda (boleh spreadsheet baru/kosong).
 * 2. Klik menu: Ekstensi (Extensions) -> Apps Script.
 * 3. Hapus seluruh kode bawaan, lalu tempel (paste) seluruh kode ini dan Simpan.
 * 4. Klik: Deploy -> New deployment -> pilih jenis "Web app".
 *    - Execute as: Me (Email Anda)
 *    - Who has access: Anyone (Siapa saja)
 * 5. Klik Deploy, salin Web App URL (akhiran /exec), lalu tempel ke aplikasi.
 */

// Opsional: isi dengan kode rahasia jika ingin membatasi akses endpoint.
// Kosongkan ('') jika tidak memakai kunci tambahan.
const SYNC_SECRET = '';

const SYNC_SHEETS = {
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
  ACTIVE_SESSIONS: 'active_sessions',
};

const SYNC_HEADERS = {
  pengaturan_sekolah: [
    'id', 'nama_sekolah', 'alamat', 'latitude', 'longitude',
    'radius_meter', 'jam_masuk_sekolah', 'jam_pulang_sekolah',
  ],
  users: [
    'id', 'role', 'nip', 'nama_lengkap', 'no_hp', 'password',
    'jenis_kelamin', 'jabatan', 'alamat', 'status_aktif', 'hari_kerja',
  ],
  kelas: ['id', 'nama_kelas', 'wali_kelas_id'],
  mapel: ['id', 'kode_mapel', 'nama_mapel'],
  siswa: ['id', 'nis', 'nama_siswa', 'kelas_id', 'jenis_kelamin', 'status_aktif'],
  jadwal_mengajar: [
    'id', 'guru_id', 'kelas_id', 'mapel_id', 'hari', 'jam_mulai', 'jam_selesai', 'jumlah_jp',
  ],
  absensi_guru: [
    'id', 'guru_id', 'tanggal', 'jam_masuk', 'jam_pulang', 'status', 'keterangan', 'lat_masuk', 'lng_masuk',
  ],
  jurnal_mengajar: [
    'id', 'jadwal_id', 'guru_id', 'kelas_id', 'mapel_id', 'tanggal', 'status_mengajar', 'materi', 'catatan',
  ],
  absensi_siswa: ['id', 'jurnal_id', 'siswa_id', 'status'],
  penilaian_siswa: [
    'id', 'guru_id', 'kelas_id', 'mapel_id', 'siswa_id', 'kategori',
    'jenis_penilaian', 'judul_penilaian', 'tanggal', 'nilai_angka', 'predikat_sikap', 'catatan',
  ],
  kategori_penilaian: ['kode', 'nama', 'persentase', 'keterangan'],
  active_sessions: ['user_id', 'session_token', 'device_info', 'login_at', 'last_seen_at'],
};

const TEXT_COLUMNS_BY_SHEET = {
  pengaturan_sekolah: [6, 7], // jam_masuk_sekolah, jam_pulang_sekolah
  users: [2, 4, 5, 10], // nip, no_hp, password, hari_kerja
  siswa: [1], // nis
  jadwal_mengajar: [5, 6], // jam_mulai, jam_selesai
  absensi_guru: [2, 3, 4], // tanggal, jam_masuk, jam_pulang
  jurnal_mengajar: [5], // tanggal
  penilaian_siswa: [8], // tanggal
};

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function getTargetSpreadsheet() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;

  const props = PropertiesService.getScriptProperties();
  let ssId = props.getProperty('DB_SPREADSHEET_ID');
  if (ssId) {
    try {
      return SpreadsheetApp.openById(ssId);
    } catch (err) {
      ssId = null;
    }
  }
  const created = SpreadsheetApp.create('DB_Absensi_Guru_Jurnal_Mengajar');
  props.setProperty('DB_SPREADSHEET_ID', created.getId());
  return created;
}

function validateSyncKey(providedKey) {
  const expected = SYNC_SECRET || PropertiesService.getScriptProperties().getProperty('SYNC_SECRET') || '';
  if (!expected) return true;
  return String(providedKey || '') === String(expected);
}

function todayJakartaIso() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
}

function formatDateCell(val) {
  if (val === null || val === undefined || val === '') return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  return String(val).trim();
}

function formatTimeCell(val) {
  if (val === null || val === undefined || val === '') return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Asia/Jakarta', 'HH:mm');
  }
  const str = String(val).trim();
  const match = str.match(/^(\d{1,2}):(\d{2})/);
  if (match) {
    return ('0' + match[1]).slice(-2) + ':' + match[2];
  }
  return str;
}

function toBoolValue(val) {
  if (val === true || val === 1) return true;
  const s = String(val || '').trim().toLowerCase();
  return s === '1' || s === 'true' || s === 'ya' || s === 'aktif';
}

function parseHariKerja(raw) {
  const allowed = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
  const arr = Array.isArray(raw) ? raw : String(raw || '').split(',');
  const cleaned = arr
    .map((x) => String(x || '').trim())
    .filter((x, idx, self) => allowed.indexOf(x) !== -1 && self.indexOf(x) === idx);
  return cleaned.length ? cleaned : ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
}

function ensureSheetsReady() {
  const ss = getTargetSpreadsheet();
  const existing = ss.getSheets().map((sh) => sh.getName());

  Object.keys(SYNC_HEADERS).forEach((name) => {
    const headers = SYNC_HEADERS[name];
    let sh = existing.indexOf(name) !== -1 ? ss.getSheetByName(name) : ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(headers);
      sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });

  const shSekolah = ss.getSheetByName(SYNC_SHEETS.SEKOLAH);
  const shUsers = ss.getSheetByName(SYNC_SHEETS.USERS);
  if (shSekolah.getLastRow() <= 1 && shUsers.getLastRow() <= 1) {
    seedDefaultSheets(ss);
  }
  return ss;
}

function writeSheetMatrix(ss, sheetName, rows) {
  const headers = SYNC_HEADERS[sheetName];
  let sh = ss.getSheetByName(sheetName);
  if (!sh) {
    sh = ss.insertSheet(sheetName);
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else {
    sh.clearContents();
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }

  if (!rows || !rows.length) return;

  const textCols = TEXT_COLUMNS_BY_SHEET[sheetName] || [];
  textCols.forEach((colZeroIdx) => {
    sh.getRange(2, colZeroIdx + 1, rows.length, 1).setNumberFormat('@');
  });

  sh.getRange(2, 1, rows.length, headers.length).setValues(rows);
}

function seedDefaultSheets(ss) {
  const today = todayJakartaIso();

  writeSheetMatrix(ss, SYNC_SHEETS.SEKOLAH, [
    [1, 'SMP Negeri 1 Nusantara', 'Jl. Pendidikan No. 45, Kec. Menteng, Jakarta Pusat', -6.193125, 106.833611, 150, '07:00', '15:00'],
  ]);

  writeSheetMatrix(ss, SYNC_SHEETS.USERS, [
    [1, 'admin', '197804122005011001', 'Drs. Hendra Wijaya, M.Pd', '081110001001', '123456', 'L', 'Administrator / Wakasek Kurikulum', 'Jl. Cempaka Putih Tengah No. 12, Jakarta Pusat', 1, 'Senin,Selasa,Rabu,Kamis,Jumat'],
    [2, 'guru', '198506152010012002', 'Siti Aminah, S.Pd', '081234567890', '123456', 'P', 'Guru Matematika', 'Jl. Rawamangun Muka Timur No. 8, Jakarta Timur', 1, 'Senin,Selasa,Rabu,Kamis,Jumat'],
    [3, 'guru', '198809202012121003', 'Budi Santoso, S.Si, M.Pd', '081234567891', '123456', 'L', 'Guru IPA Terpadu', 'Jl. Tebet Barat Dalam IV No. 21, Jakarta Selatan', 1, 'Senin,Selasa,Rabu,Kamis,Jumat'],
    [4, 'guru', '199103102015032004', 'Dewi Kartika, S.Pd', '081234567892', '123456', 'P', 'Guru Bahasa Indonesia', 'Jl. Kemanggisan Ilir No. 19, Jakarta Barat', 1, 'Senin,Selasa,Rabu,Kamis,Jumat'],
  ]);

  writeSheetMatrix(ss, SYNC_SHEETS.KELAS, [
    [1, 'VII-A', 2],
    [2, 'VII-B', 3],
    [3, 'VIII-A', 4],
  ]);

  writeSheetMatrix(ss, SYNC_SHEETS.MAPEL, [
    [1, 'MTK', 'Matematika'],
    [2, 'IPA', 'Ilmu Pengetahuan Alam'],
    [3, 'BIN', 'Bahasa Indonesia'],
    [4, 'BIG', 'Bahasa Inggris'],
  ]);

  writeSheetMatrix(ss, SYNC_SHEETS.SISWA, [
    [1, '2025001', 'Ahmad Fauzan', 1, 'L', 1],
    [2, '2025002', 'Aulia Rahmawati', 1, 'P', 1],
    [3, '2025003', 'Bagas Dwi Saputra', 1, 'L', 1],
    [4, '2025004', 'Eka Putri Maharani', 2, 'P', 1],
    [5, '2025005', 'Fajar Ramadhan', 2, 'L', 1],
    [6, '2025006', 'Jihan Nabila', 3, 'P', 1],
  ]);

  writeSheetMatrix(ss, SYNC_SHEETS.JADWAL, [
    [1, 2, 1, 1, 'Senin', '07:30', '09:00', 2],
    [2, 3, 2, 2, 'Senin', '07:30', '09:00', 2],
    [3, 4, 3, 3, 'Selasa', '09:15', '10:45', 2],
  ]);

  writeSheetMatrix(ss, SYNC_SHEETS.ABSENSI_GURU, [
    [1, 2, today, '06:52', '', 'Hadir', '', -6.1931, 106.8336],
  ]);

  writeSheetMatrix(ss, SYNC_SHEETS.KATEGORI_NILAI, [
    ['Formatif', 'Penilaian Formatif', 25, 'Kuis, tugas harian, dan observasi proses belajar'],
    ['Sumatif', 'Penilaian Sumatif', 25, 'Ulangan harian / asesmen lingkup materi'],
    ['PTS', 'Penilaian Tengah Semester', 25, 'Evaluasi pencapaian tengah semester'],
    ['SAS', 'Sumatif Akhir Semester', 25, 'Evaluasi akhir semester pembelajaran'],
  ]);
}

function readSheetObjects(ss, sheetName) {
  const sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() <= 1) return [];
  const values = sh.getDataRange().getValues();
  const headers = values[0].map((h) => String(h || '').trim());
  const rows = [];

  for (let r = 1; r < values.length; r++) {
    const rowArr = values[r];
    const hasContent = rowArr.some((cell) => cell !== '' && cell !== null && cell !== undefined);
    if (!hasContent) continue;

    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = rowArr[c];
    }
    rows.push(obj);
  }
  return rows;
}

function exportAppDatabase(ss) {
  const sekolahRaw = readSheetObjects(ss, SYNC_SHEETS.SEKOLAH)[0] || {};
  const sekolah = {
    id: Number(sekolahRaw.id || 1),
    nama_sekolah: String(sekolahRaw.nama_sekolah || 'SMP Negeri 1 Nusantara'),
    alamat: String(sekolahRaw.alamat || ''),
    latitude: Number(sekolahRaw.latitude || -6.193125),
    longitude: Number(sekolahRaw.longitude || 106.833611),
    radius_meter: Number(sekolahRaw.radius_meter || 150),
    jam_masuk_sekolah: formatTimeCell(sekolahRaw.jam_masuk_sekolah) || '07:00',
    jam_pulang_sekolah: formatTimeCell(sekolahRaw.jam_pulang_sekolah) || '15:00',
  };

  const users = readSheetObjects(ss, SYNC_SHEETS.USERS).map((u) => ({
    id: Number(u.id),
    role: String(u.role || 'guru').trim() === 'admin' ? 'admin' : 'guru',
    nip: String(u.nip || '').trim(),
    nama_lengkap: String(u.nama_lengkap || '').trim(),
    no_hp: String(u.no_hp || '').trim(),
    password: String(u.password !== undefined ? u.password : (u.password_hash || '123456')),
    jenis_kelamin: String(u.jenis_kelamin || 'L').trim() === 'P' ? 'P' : 'L',
    jabatan: String(u.jabatan || 'Guru').trim(),
    alamat: String(u.alamat || '').trim(),
    status_aktif: u.status_aktif === '' ? true : toBoolValue(u.status_aktif),
    hari_kerja: parseHariKerja(u.hari_kerja),
  }));

  const kelas = readSheetObjects(ss, SYNC_SHEETS.KELAS).map((k) => ({
    id: Number(k.id),
    nama_kelas: String(k.nama_kelas || '').trim(),
    wali_kelas_id: k.wali_kelas_id !== '' && k.wali_kelas_id !== null ? Number(k.wali_kelas_id) : null,
  }));

  const mapel = readSheetObjects(ss, SYNC_SHEETS.MAPEL).map((m) => ({
    id: Number(m.id),
    kode_mapel: String(m.kode_mapel || '').trim(),
    nama_mapel: String(m.nama_mapel || '').trim(),
  }));

  const siswa = readSheetObjects(ss, SYNC_SHEETS.SISWA).map((s) => ({
    id: Number(s.id),
    nis: String(s.nis || '').trim(),
    nama_siswa: String(s.nama_siswa || '').trim(),
    kelas_id: Number(s.kelas_id),
    jenis_kelamin: String(s.jenis_kelamin || 'L').trim() === 'P' ? 'P' : 'L',
    status_aktif: s.status_aktif === '' ? true : toBoolValue(s.status_aktif),
  }));

  const jadwal = readSheetObjects(ss, SYNC_SHEETS.JADWAL).map((j) => ({
    id: Number(j.id),
    guru_id: Number(j.guru_id),
    kelas_id: Number(j.kelas_id),
    mapel_id: Number(j.mapel_id),
    hari: String(j.hari || 'Senin').trim(),
    jam_mulai: formatTimeCell(j.jam_mulai) || '07:00',
    jam_selesai: formatTimeCell(j.jam_selesai) || '08:30',
    jumlah_jp: Number(j.jumlah_jp || 2),
  }));

  const absensiGuru = readSheetObjects(ss, SYNC_SHEETS.ABSENSI_GURU).map((a) => ({
    id: Number(a.id),
    guru_id: Number(a.guru_id),
    tanggal: formatDateCell(a.tanggal),
    jam_masuk: formatTimeCell(a.jam_masuk) || null,
    jam_pulang: formatTimeCell(a.jam_pulang) || null,
    status: String(a.status || 'Hadir').trim(),
    keterangan: a.keterangan ? String(a.keterangan) : null,
    lat_masuk: a.lat_masuk !== '' && a.lat_masuk !== null ? Number(a.lat_masuk) : null,
    lng_masuk: a.lng_masuk !== '' && a.lng_masuk !== null ? Number(a.lng_masuk) : null,
  }));

  const jurnal = readSheetObjects(ss, SYNC_SHEETS.JURNAL).map((jr) => ({
    id: Number(jr.id),
    jadwal_id: Number(jr.jadwal_id),
    guru_id: Number(jr.guru_id),
    kelas_id: Number(jr.kelas_id),
    mapel_id: Number(jr.mapel_id),
    tanggal: formatDateCell(jr.tanggal),
    status_mengajar: String(jr.status_mengajar || 'Masuk').trim(),
    materi: String(jr.materi || ''),
    catatan: String(jr.catatan || ''),
  }));

  const absensiSiswa = readSheetObjects(ss, SYNC_SHEETS.ABSENSI_SISWA).map((ab) => ({
    id: Number(ab.id),
    jurnal_id: Number(ab.jurnal_id),
    siswa_id: Number(ab.siswa_id),
    status: String(ab.status || 'H').trim(),
  }));

  const penilaian = readSheetObjects(ss, SYNC_SHEETS.PENILAIAN).map((p) => ({
    id: Number(p.id),
    guru_id: Number(p.guru_id),
    kelas_id: Number(p.kelas_id),
    mapel_id: Number(p.mapel_id),
    siswa_id: Number(p.siswa_id),
    kategori: String(p.kategori || 'Akademik').trim(),
    jenis_penilaian: String(p.jenis_penilaian || 'Formatif').trim(),
    judul_penilaian: String(p.judul_penilaian || ''),
    tanggal: formatDateCell(p.tanggal),
    nilai_angka: p.nilai_angka !== '' && p.nilai_angka !== null ? Number(p.nilai_angka) : null,
    predikat_sikap: p.predikat_sikap ? String(p.predikat_sikap) : null,
    catatan: String(p.catatan || ''),
  }));

  const katRows = readSheetObjects(ss, SYNC_SHEETS.KATEGORI_NILAI);
  const kategoriPenilaian = katRows.length
    ? katRows.map((k) => ({
        kode: String(k.kode || k.kode_kategori || 'Formatif').trim(),
        nama: String(k.nama || k.nama_kategori || '').trim(),
        persentase: Number(k.persentase || 25),
        keterangan: String(k.keterangan || ''),
      }))
    : [
        { kode: 'Formatif', nama: 'Penilaian Formatif', persentase: 25, keterangan: 'Kuis dan tugas harian' },
        { kode: 'Sumatif', nama: 'Penilaian Sumatif', persentase: 25, keterangan: 'Ulangan harian' },
        { kode: 'PTS', nama: 'Penilaian Tengah Semester', persentase: 25, keterangan: 'Evaluasi tengah semester' },
        { kode: 'SAS', nama: 'Sumatif Akhir Semester', persentase: 25, keterangan: 'Evaluasi akhir semester' },
      ];

  return {
    sekolah,
    users,
    kelas,
    mapel,
    jadwal,
    absensiGuru,
    jurnal,
    siswa,
    absensiSiswa,
    penilaian,
    kategoriPenilaian,
  };
}

function importAppDatabase(ss, db) {
  if (!db || !db.sekolah || !Array.isArray(db.users)) {
    throw new Error('Struktur JSON database tidak valid.');
  }

  const sk = db.sekolah;
  writeSheetMatrix(ss, SYNC_SHEETS.SEKOLAH, [[
    Number(sk.id || 1),
    String(sk.nama_sekolah || ''),
    String(sk.alamat || ''),
    Number(sk.latitude || 0),
    Number(sk.longitude || 0),
    Number(sk.radius_meter || 150),
    String(sk.jam_masuk_sekolah || '07:00'),
    String(sk.jam_pulang_sekolah || '15:00'),
  ]]);

  writeSheetMatrix(
    ss,
    SYNC_SHEETS.USERS,
    (db.users || []).map((u) => [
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
      parseHariKerja(u.hari_kerja).join(','),
    ])
  );

  writeSheetMatrix(
    ss,
    SYNC_SHEETS.KELAS,
    (db.kelas || []).map((k) => [
      Number(k.id),
      String(k.nama_kelas || ''),
      k.wali_kelas_id !== null && k.wali_kelas_id !== undefined ? Number(k.wali_kelas_id) : '',
    ])
  );

  writeSheetMatrix(
    ss,
    SYNC_SHEETS.MAPEL,
    (db.mapel || []).map((m) => [
      Number(m.id),
      String(m.kode_mapel || ''),
      String(m.nama_mapel || ''),
    ])
  );

  writeSheetMatrix(
    ss,
    SYNC_SHEETS.SISWA,
    (db.siswa || []).map((s) => [
      Number(s.id),
      String(s.nis || ''),
      String(s.nama_siswa || ''),
      Number(s.kelas_id),
      String(s.jenis_kelamin || 'L'),
      s.status_aktif ? 1 : 0,
    ])
  );

  writeSheetMatrix(
    ss,
    SYNC_SHEETS.JADWAL,
    (db.jadwal || []).map((j) => [
      Number(j.id),
      Number(j.guru_id),
      Number(j.kelas_id),
      Number(j.mapel_id),
      String(j.hari || 'Senin'),
      String(j.jam_mulai || '07:00'),
      String(j.jam_selesai || '08:30'),
      Number(j.jumlah_jp || 2),
    ])
  );

  writeSheetMatrix(
    ss,
    SYNC_SHEETS.ABSENSI_GURU,
    (db.absensiGuru || []).map((a) => [
      Number(a.id),
      Number(a.guru_id),
      String(a.tanggal || ''),
      String(a.jam_masuk || ''),
      String(a.jam_pulang || ''),
      String(a.status || 'Hadir'),
      String(a.keterangan || ''),
      a.lat_masuk !== null && a.lat_masuk !== undefined ? Number(a.lat_masuk) : '',
      a.lng_masuk !== null && a.lng_masuk !== undefined ? Number(a.lng_masuk) : '',
    ])
  );

  writeSheetMatrix(
    ss,
    SYNC_SHEETS.JURNAL,
    (db.jurnal || []).map((jr) => [
      Number(jr.id),
      Number(jr.jadwal_id),
      Number(jr.guru_id),
      Number(jr.kelas_id),
      Number(jr.mapel_id),
      String(jr.tanggal || ''),
      String(jr.status_mengajar || 'Masuk'),
      String(jr.materi || ''),
      String(jr.catatan || ''),
    ])
  );

  writeSheetMatrix(
    ss,
    SYNC_SHEETS.ABSENSI_SISWA,
    (db.absensiSiswa || []).map((ab) => [
      Number(ab.id),
      Number(ab.jurnal_id),
      Number(ab.siswa_id),
      String(ab.status || 'H'),
    ])
  );

  writeSheetMatrix(
    ss,
    SYNC_SHEETS.PENILAIAN,
    (db.penilaian || []).map((p) => [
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
    ])
  );

  writeSheetMatrix(
    ss,
    SYNC_SHEETS.KATEGORI_NILAI,
    (db.kategoriPenilaian || []).map((k) => [
      String(k.kode || ''),
      String(k.nama || ''),
      Number(k.persentase || 0),
      String(k.keterangan || ''),
    ])
  );
}

function upsertActiveSession(ss, userId, token, deviceInfo) {
  const uid = Number(userId);
  const tok = String(token || '').trim();
  if (!uid || !tok) {
    throw new Error('Parameter userId atau token sesi tidak valid.');
  }
  const nowIso = new Date().toISOString();
  const existing = readSheetObjects(ss, SYNC_SHEETS.ACTIVE_SESSIONS)
    .filter((row) => Number(row.user_id) !== uid);
  existing.push({
    user_id: uid,
    session_token: tok,
    device_info: String(deviceInfo || ''),
    login_at: nowIso,
    last_seen_at: nowIso,
  });
  writeSheetMatrix(
    ss,
    SYNC_SHEETS.ACTIVE_SESSIONS,
    existing.map((r) => [
      Number(r.user_id),
      String(r.session_token || ''),
      String(r.device_info || ''),
      String(r.login_at || nowIso),
      String(r.last_seen_at || nowIso),
    ])
  );
  return {
    ok: true,
    action: 'claim_session',
    userId: uid,
    sessionToken: tok,
    syncedAt: nowIso,
  };
}

function verifyActiveSession(ss, userId, token) {
  const uid = Number(userId);
  const tok = String(token || '').trim();
  const nowIso = new Date().toISOString();
  if (!uid || !tok) {
    return { ok: true, action: 'check_session', valid: true, reason: 'none', syncedAt: nowIso };
  }
  const rows = readSheetObjects(ss, SYNC_SHEETS.ACTIVE_SESSIONS);
  const found = rows.find((r) => Number(r.user_id) === uid);
  if (!found || !String(found.session_token || '').trim()) {
    return { ok: true, action: 'check_session', valid: true, reason: 'none', syncedAt: nowIso };
  }
  if (String(found.session_token).trim() !== tok) {
    return {
      ok: true,
      action: 'check_session',
      valid: false,
      reason: 'duplicate_login',
      activeDevice: String(found.device_info || ''),
      loginAt: String(found.login_at || ''),
      syncedAt: nowIso,
    };
  }
  return { ok: true, action: 'check_session', valid: true, syncedAt: nowIso };
}

function removeActiveSession(ss, userId, token) {
  const uid = Number(userId);
  const tok = String(token || '').trim();
  const nowIso = new Date().toISOString();
  const rows = readSheetObjects(ss, SYNC_SHEETS.ACTIVE_SESSIONS);
  const remaining = rows.filter((r) => {
    if (Number(r.user_id) !== uid) return true;
    if (tok && String(r.session_token || '').trim() !== tok) return true;
    return false;
  });
  writeSheetMatrix(
    ss,
    SYNC_SHEETS.ACTIVE_SESSIONS,
    remaining.map((r) => [
      Number(r.user_id),
      String(r.session_token || ''),
      String(r.device_info || ''),
      String(r.login_at || nowIso),
      String(r.last_seen_at || nowIso),
    ])
  );
  return { ok: true, action: 'release_session', syncedAt: nowIso };
}

/**
 * ENDPOINT HTTP GET (doGet)
 * Mendukung ?action=ping, ?action=check_session, dan ?action=pull (default: mengembalikan seluruh data JSON)
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    if (!validateSyncKey(params.key)) {
      return jsonResponse({ ok: false, message: 'Kunci sinkronisasi (SYNC_SECRET) tidak cocok.' });
    }

    const ss = ensureSheetsReady();
    const action = String(params.action || 'pull').toLowerCase();

    if (action === 'check_session') {
      return jsonResponse(verifyActiveSession(ss, params.userId, params.token));
    }

    if (action === 'ping') {
      const data = exportAppDatabase(ss);
      return jsonResponse({
        ok: true,
        action: 'ping',
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        syncedAt: new Date().toISOString(),
        counts: {
          users: data.users.length,
          siswa: data.siswa.length,
          kelas: data.kelas.length,
          mapel: data.mapel.length,
          jadwal: data.jadwal.length,
          absensiGuru: data.absensiGuru.length,
          jurnal: data.jurnal.length,
          penilaian: data.penilaian.length,
        },
      });
    }

    const data = exportAppDatabase(ss);
    return jsonResponse({
      ok: true,
      action: 'pull',
      spreadsheetName: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      syncedAt: new Date().toISOString(),
      data: data,
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      message: err && err.message ? err.message : String(err),
    });
  }
}

/**
 * ENDPOINT HTTP POST (doPost)
 * Menerima JSON (dikirim dengan Content-Type: text/plain agar bebas CORS preflight)
 * Body: { action: "push" | "claim_session" | "release_session", key: "...", ... }
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(rawBody);

    if (!validateSyncKey(payload.key)) {
      return jsonResponse({ ok: false, message: 'Kunci sinkronisasi (SYNC_SECRET) tidak cocok.' });
    }

    const ss = ensureSheetsReady();
    const action = String(payload.action || 'push').toLowerCase();

    if (action === 'claim_session') {
      return jsonResponse(upsertActiveSession(ss, payload.userId, payload.token, payload.deviceInfo));
    }

    if (action === 'release_session') {
      return jsonResponse(removeActiveSession(ss, payload.userId, payload.token));
    }

    if (action === 'pull') {
      const data = exportAppDatabase(ss);
      return jsonResponse({
        ok: true,
        action: 'pull',
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        syncedAt: new Date().toISOString(),
        data: data,
      });
    }

    if (action === 'push') {
      if (!payload.data) {
        return jsonResponse({ ok: false, message: 'Payload data kosong.' });
      }
      importAppDatabase(ss, payload.data);
      const updated = exportAppDatabase(ss);
      return jsonResponse({
        ok: true,
        action: 'push',
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        syncedAt: new Date().toISOString(),
        message: 'Sinkronisasi data ke Google Sheets berhasil.',
        counts: {
          users: updated.users.length,
          siswa: updated.siswa.length,
          absensiGuru: updated.absensiGuru.length,
          jurnal: updated.jurnal.length,
          penilaian: updated.penilaian.length,
        },
      });
    }

    return jsonResponse({ ok: false, message: 'Action POST tidak dikenali: ' + action });
  } catch (err) {
    return jsonResponse({
      ok: false,
      message: err && err.message ? err.message : String(err),
    });
  } finally {
    lock.releaseLock();
  }
}
