import {
  AcademicAssessmentType,
  AppDatabase,
  AssessmentWeightConfig,
  DayName,
} from '../types/app';

export const ALL_DAYS: DayName[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
];

export const DEFAULT_HARI_KERJA: DayName[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
];

export function createDefaultKategoriPenilaian(): AssessmentWeightConfig[] {
  return [
    {
      kode: 'Formatif',
      nama: 'Penilaian Formatif',
      persentase: 25,
      keterangan: 'Kuis, tugas harian, dan latihan pembelajaran',
    },
    {
      kode: 'Sumatif',
      nama: 'Penilaian Sumatif',
      persentase: 25,
      keterangan: 'Ulangan harian dan evaluasi lingkup materi',
    },
    {
      kode: 'PTS',
      nama: 'Penilaian Tengah Semester (PTS)',
      persentase: 25,
      keterangan: 'Evaluasi capaian tengah semester',
    },
    {
      kode: 'SAS',
      nama: 'Sumatif Akhir Semester (SAS)',
      persentase: 25,
      keterangan: 'Evaluasi capaian akhir semester',
    },
  ];
}

export function getWeightMap(
  configs?: AssessmentWeightConfig[]
): Record<AcademicAssessmentType, number> {
  const map: Record<AcademicAssessmentType, number> = {
    Formatif: 25,
    Sumatif: 25,
    PTS: 25,
    SAS: 25,
  };
  (configs || []).forEach((c) => {
    if (c.kode in map) {
      map[c.kode] = Number(c.persentase) || 0;
    }
  });
  return map;
}

export function calculateWeightedFinalScore(
  avgF: number | null,
  avgS: number | null,
  avgPts: number | null,
  avgSas: number | null,
  weights: Record<AcademicAssessmentType, number>
): number | null {
  let wSum = 0;
  let total = 0;
  if (avgF !== null) {
    wSum += weights.Formatif;
    total += avgF * weights.Formatif;
  }
  if (avgS !== null) {
    wSum += weights.Sumatif;
    total += avgS * weights.Sumatif;
  }
  if (avgPts !== null) {
    wSum += weights.PTS;
    total += avgPts * weights.PTS;
  }
  if (avgSas !== null) {
    wSum += weights.SAS;
    total += avgSas * weights.SAS;
  }
  if (wSum <= 0) return null;
  return Math.round((total / wSum) * 10) / 10;
}

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function monthDayIso(dayNum: number): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(dayNum).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildHistoricalTeacherAttendance(startId: number) {
  const now = new Date();
  const records: AppDatabase['absensiGuru'] = [];
  let nextId = startId;

  // Pola kehadiran realistis 5 bulan sebelumnya untuk 6 guru/admin aktif
  const monthSampleDays = [3, 6, 10, 14, 18, 22];
  const nonHadirMap: Record<string, { status: 'Ijin' | 'Sakit' | 'Dinas Luar'; ket: string }> = {
    '5-3-2': { status: 'Sakit', ket: 'Istirahat sakit flu' },
    '5-6-5': { status: 'Dinas Luar', ket: 'Pelatihan Kurikulum Merdeka' },
    '4-3-4': { status: 'Ijin', ket: 'Keperluan keluarga' },
    '4-10-6': { status: 'Dinas Luar', ket: 'Workshop MGMP Bahasa Inggris' },
    '4-18-3': { status: 'Sakit', ket: 'Kontrol kesehatan rutin' },
    '3-14-2': { status: 'Dinas Luar', ket: 'Olimpiade Matematika tingkat kota' },
    '3-22-4': { status: 'Ijin', ket: 'Urusan administrasi keluarga' },
    '2-6-5': { status: 'Sakit', ket: 'Demam ringan' },
    '1-10-3': { status: 'Dinas Luar', ket: 'Pendampingan lomba sains' },
    '1-18-6': { status: 'Ijin', ket: 'Acara keluarga' },
  };

  for (let monthsAgo = 5; monthsAgo >= 1; monthsAgo--) {
    const ref = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
    const y = ref.getFullYear();
    const m = String(ref.getMonth() + 1).padStart(2, '0');

    monthSampleDays.forEach((dayNum) => {
      const tgl = `${y}-${m}-${String(dayNum).padStart(2, '0')}`;
      for (let guruId = 1; guruId <= 6; guruId++) {
        const special = nonHadirMap[`${monthsAgo}-${dayNum}-${guruId}`];
        if (special) {
          records.push({
            id: nextId++,
            guru_id: guruId,
            tanggal: tgl,
            jam_masuk: null,
            jam_pulang: null,
            status: special.status,
            keterangan: special.ket,
            lat_masuk: null,
            lng_masuk: null,
          });
        } else {
          const minOffset = (guruId * 3 + dayNum) % 15;
          const jamMasuk = `07:${String(minOffset).padStart(2, '0')}`;
          const jamPulang = `14:${String(30 + (guruId % 4) * 5).padStart(2, '0')}`;
          records.push({
            id: nextId++,
            guru_id: guruId,
            tanggal: tgl,
            jam_masuk: jamMasuk,
            jam_pulang: jamPulang,
            status: 'Hadir',
            keterangan: null,
            lat_masuk: -6.193125,
            lng_masuk: 106.833611,
          });
        }
      }
    });
  }

  return records;
}

export function getIndonesianDayName(isoDate?: string): string {
  const d = isoDate ? new Date(`${isoDate}T00:00:00`) : new Date();
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  return days[d.getDay()];
}

export const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatIndonesianDate(isoDate?: string, withDay = false): string {
  const d = isoDate ? new Date(`${isoDate}T00:00:00`) : new Date();
  const day = getIndonesianDayName(isoDate);
  const dateNum = d.getDate();
  const month = BULAN_ID[d.getMonth()];
  const year = d.getFullYear();
  return withDay ? `${day}, ${dateNum} ${month} ${year}` : `${dateNum} ${month} ${year}`;
}

export function getInitials(nama: string): string {
  const cleaned = nama
    .replace(/^(Drs?\.|Prof\.|Ir\.|Hj\.|H\.)\s+/i, '')
    .split(',')[0]
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'U';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function createInitialDatabase(): AppDatabase {
  const today = todayIso();
  const d1 = monthDayIso(1) === today ? monthDayIso(10) : monthDayIso(1);
  const d2 = monthDayIso(2) === today ? monthDayIso(11) : monthDayIso(2);
  const d3 = monthDayIso(3) === today ? monthDayIso(12) : monthDayIso(3);
  const d4 = monthDayIso(4) === today ? monthDayIso(13) : monthDayIso(4);
  const d5 = monthDayIso(5) === today ? monthDayIso(14) : monthDayIso(5);
  const currentDayName = getIndonesianDayName(today);
  const validDay: DayName = (['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'].includes(
    currentDayName
  )
    ? currentDayName
    : 'Senin') as DayName;

  return {
    sekolah: {
      id: 1,
      nama_sekolah: 'SMP Negeri 1 Nusantara',
      alamat: 'Jl. Pendidikan No. 45, Kec. Menteng, Jakarta Pusat',
      latitude: -6.193125,
      longitude: 106.833611,
      radius_meter: 150,
      jam_masuk_sekolah: '07:00',
      jam_pulang_sekolah: '15:00',
    },
    users: [
      {
        id: 1,
        role: 'admin',
        nip: '197804122005011001',
        nama_lengkap: 'Drs. Hendra Wijaya, M.Pd',
        no_hp: '081110001001',
        password: '123456',
        jenis_kelamin: 'L',
        jabatan: 'Administrator / Wakasek Kurikulum',
        alamat: 'Jl. Cempaka Putih Tengah No. 12, Jakarta Pusat',
        status_aktif: true,
        hari_kerja: [...DEFAULT_HARI_KERJA],
      },
      {
        id: 2,
        role: 'guru',
        nip: '198506152010012002',
        nama_lengkap: 'Siti Aminah, S.Pd',
        no_hp: '081234567890',
        password: '123456',
        jenis_kelamin: 'P',
        jabatan: 'Guru Matematika',
        alamat: 'Jl. Rawamangun Muka Timur No. 8, Jakarta Timur',
        status_aktif: true,
        hari_kerja: [...DEFAULT_HARI_KERJA],
      },
      {
        id: 3,
        role: 'guru',
        nip: '198809202012121003',
        nama_lengkap: 'Budi Santoso, S.Si, M.Pd',
        no_hp: '081234567891',
        password: '123456',
        jenis_kelamin: 'L',
        jabatan: 'Guru IPA Terpadu',
        alamat: 'Jl. Tebet Barat Dalam IV No. 21, Jakarta Selatan',
        status_aktif: true,
        hari_kerja: [...DEFAULT_HARI_KERJA],
      },
      {
        id: 4,
        role: 'guru',
        nip: '199103102015032004',
        nama_lengkap: 'Dewi Kartika, S.Pd',
        no_hp: '081234567892',
        password: '123456',
        jenis_kelamin: 'P',
        jabatan: 'Guru Bahasa Indonesia',
        alamat: 'Jl. Kemanggisan Ilir No. 19, Jakarta Barat',
        status_aktif: true,
        hari_kerja: [...DEFAULT_HARI_KERJA],
      },
      {
        id: 5,
        role: 'guru',
        nip: '199311052019021005',
        nama_lengkap: 'Rizky Pratama, S.Kom',
        no_hp: '081234567893',
        password: '123456',
        jenis_kelamin: 'L',
        jabatan: 'Guru Informatika',
        alamat: 'Jl. Sunter Agung Perkasa No. 34, Jakarta Utara',
        status_aktif: true,
        hari_kerja: [...DEFAULT_HARI_KERJA],
      },
      {
        id: 6,
        role: 'guru',
        nip: '198702182011012006',
        nama_lengkap: 'Nurul Hidayah, S.Pd.I',
        no_hp: '081234567894',
        password: '123456',
        jenis_kelamin: 'P',
        jabatan: 'Guru Bahasa Inggris',
        alamat: 'Jl. Salemba Tengah No. 7, Jakarta Pusat',
        status_aktif: true,
        hari_kerja: [...DEFAULT_HARI_KERJA],
      },
    ],
    kelas: [
      { id: 1, nama_kelas: 'VII-A', wali_kelas_id: 2 },
      { id: 2, nama_kelas: 'VII-B', wali_kelas_id: 3 },
      { id: 3, nama_kelas: 'VIII-A', wali_kelas_id: 4 },
    ],
    mapel: [
      { id: 1, kode_mapel: 'MTK', nama_mapel: 'Matematika' },
      { id: 2, kode_mapel: 'IPA', nama_mapel: 'Ilmu Pengetahuan Alam' },
      { id: 3, kode_mapel: 'BIN', nama_mapel: 'Bahasa Indonesia' },
      { id: 4, kode_mapel: 'BIG', nama_mapel: 'Bahasa Inggris' },
      { id: 5, kode_mapel: 'INF', nama_mapel: 'Informatika' },
      { id: 6, kode_mapel: 'IPS', nama_mapel: 'Ilmu Pengetahuan Sosial' },
    ],
    jadwal: [
      { id: 1, guru_id: 2, kelas_id: 1, mapel_id: 1, hari: 'Senin', jam_mulai: '07:15', jam_selesai: '08:35', jumlah_jp: 2 },
      { id: 2, guru_id: 3, kelas_id: 2, mapel_id: 2, hari: 'Senin', jam_mulai: '07:15', jam_selesai: '08:35', jumlah_jp: 2 },
      { id: 3, guru_id: 4, kelas_id: 3, mapel_id: 3, hari: 'Senin', jam_mulai: '07:15', jam_selesai: '08:35', jumlah_jp: 2 },
      { id: 4, guru_id: 5, kelas_id: 1, mapel_id: 5, hari: 'Senin', jam_mulai: '08:35', jam_selesai: '09:55', jumlah_jp: 2 },
      { id: 5, guru_id: 2, kelas_id: 2, mapel_id: 1, hari: 'Senin', jam_mulai: '10:15', jam_selesai: '11:35', jumlah_jp: 2 },
      { id: 6, guru_id: 6, kelas_id: 3, mapel_id: 4, hari: 'Senin', jam_mulai: '10:15', jam_selesai: '11:35', jumlah_jp: 2 },

      { id: 7, guru_id: 4, kelas_id: 1, mapel_id: 3, hari: 'Selasa', jam_mulai: '07:15', jam_selesai: '08:35', jumlah_jp: 2 },
      { id: 8, guru_id: 2, kelas_id: 3, mapel_id: 1, hari: 'Selasa', jam_mulai: '07:15', jam_selesai: '08:35', jumlah_jp: 2 },
      { id: 9, guru_id: 6, kelas_id: 2, mapel_id: 4, hari: 'Selasa', jam_mulai: '08:35', jam_selesai: '09:55', jumlah_jp: 2 },
      { id: 10, guru_id: 3, kelas_id: 1, mapel_id: 2, hari: 'Selasa', jam_mulai: '10:15', jam_selesai: '11:35', jumlah_jp: 2 },
      { id: 11, guru_id: 5, kelas_id: 3, mapel_id: 5, hari: 'Selasa', jam_mulai: '10:15', jam_selesai: '11:35', jumlah_jp: 2 },

      { id: 12, guru_id: 2, kelas_id: 1, mapel_id: 1, hari: 'Rabu', jam_mulai: '07:15', jam_selesai: '08:35', jumlah_jp: 2 },
      { id: 13, guru_id: 6, kelas_id: 1, mapel_id: 4, hari: 'Rabu', jam_mulai: '08:35', jam_selesai: '09:55', jumlah_jp: 2 },
      { id: 14, guru_id: 3, kelas_id: 3, mapel_id: 2, hari: 'Rabu', jam_mulai: '08:35', jam_selesai: '09:55', jumlah_jp: 2 },
      { id: 15, guru_id: 4, kelas_id: 2, mapel_id: 3, hari: 'Rabu', jam_mulai: '10:15', jam_selesai: '11:35', jumlah_jp: 2 },
      { id: 16, guru_id: 5, kelas_id: 2, mapel_id: 5, hari: 'Rabu', jam_mulai: '12:30', jam_selesai: '13:50', jumlah_jp: 2 },

      { id: 17, guru_id: 3, kelas_id: 1, mapel_id: 2, hari: 'Kamis', jam_mulai: '07:15', jam_selesai: '08:35', jumlah_jp: 2 },
      { id: 18, guru_id: 2, kelas_id: 2, mapel_id: 1, hari: 'Kamis', jam_mulai: '07:15', jam_selesai: '08:35', jumlah_jp: 2 },
      { id: 19, guru_id: 4, kelas_id: 3, mapel_id: 3, hari: 'Kamis', jam_mulai: '08:35', jam_selesai: '09:55', jumlah_jp: 2 },
      { id: 20, guru_id: 6, kelas_id: 3, mapel_id: 4, hari: 'Kamis', jam_mulai: '10:15', jam_selesai: '11:35', jumlah_jp: 2 },
      { id: 21, guru_id: 5, kelas_id: 1, mapel_id: 5, hari: 'Kamis', jam_mulai: '12:30', jam_selesai: '13:50', jumlah_jp: 2 },

      { id: 22, guru_id: 2, kelas_id: 3, mapel_id: 1, hari: 'Jumat', jam_mulai: '07:15', jam_selesai: '08:35', jumlah_jp: 2 },
      { id: 23, guru_id: 3, kelas_id: 2, mapel_id: 2, hari: 'Jumat', jam_mulai: '07:15', jam_selesai: '08:35', jumlah_jp: 2 },
      { id: 24, guru_id: 4, kelas_id: 1, mapel_id: 3, hari: 'Jumat', jam_mulai: '08:35', jam_selesai: '09:55', jumlah_jp: 2 },
      { id: 25, guru_id: 2, kelas_id: 1, mapel_id: 1, hari: 'Jumat', jam_mulai: '10:10', jam_selesai: '11:30', jumlah_jp: 2 },
      { id: 26, guru_id: 6, kelas_id: 2, mapel_id: 4, hari: 'Jumat', jam_mulai: '10:10', jam_selesai: '11:30', jumlah_jp: 2 },
      ...(currentDayName === 'Sabtu' || currentDayName === 'Minggu'
        ? [
            { id: 27, guru_id: 2, kelas_id: 1, mapel_id: 1, hari: validDay, jam_mulai: '07:30', jam_selesai: '08:50', jumlah_jp: 2 },
            { id: 28, guru_id: 3, kelas_id: 2, mapel_id: 2, hari: validDay, jam_mulai: '09:00', jam_selesai: '10:20', jumlah_jp: 2 },
          ]
        : []),
    ],
    siswa: [
      { id: 1, nis: '2025001', nama_siswa: 'Ahmad Fauzan', kelas_id: 1, jenis_kelamin: 'L', status_aktif: true },
      { id: 2, nis: '2025002', nama_siswa: 'Aulia Rahmawati', kelas_id: 1, jenis_kelamin: 'P', status_aktif: true },
      { id: 3, nis: '2025003', nama_siswa: 'Bagas Dwi Saputra', kelas_id: 1, jenis_kelamin: 'L', status_aktif: true },
      { id: 4, nis: '2025004', nama_siswa: 'Citra Kirana Dewi', kelas_id: 1, jenis_kelamin: 'P', status_aktif: true },
      { id: 5, nis: '2025005', nama_siswa: 'Dimas Pratama Putra', kelas_id: 1, jenis_kelamin: 'L', status_aktif: true },
      { id: 6, nis: '2025006', nama_siswa: 'Eka Putri Maharani', kelas_id: 2, jenis_kelamin: 'P', status_aktif: true },
      { id: 7, nis: '2025007', nama_siswa: 'Fajar Ramadhan', kelas_id: 2, jenis_kelamin: 'L', status_aktif: true },
      { id: 8, nis: '2025008', nama_siswa: 'Gita Permata Sari', kelas_id: 2, jenis_kelamin: 'P', status_aktif: true },
      { id: 9, nis: '2025009', nama_siswa: 'Hafiz Alfarizi', kelas_id: 2, jenis_kelamin: 'L', status_aktif: true },
      { id: 10, nis: '2025010', nama_siswa: 'Intan Nuraini', kelas_id: 2, jenis_kelamin: 'P', status_aktif: true },
      { id: 11, nis: '2025011', nama_siswa: 'Jihan Nabila', kelas_id: 3, jenis_kelamin: 'P', status_aktif: true },
      { id: 12, nis: '2025012', nama_siswa: 'Kevin Wijaya', kelas_id: 3, jenis_kelamin: 'L', status_aktif: true },
      { id: 13, nis: '2025013', nama_siswa: 'Larasati Kusuma', kelas_id: 3, jenis_kelamin: 'P', status_aktif: true },
      { id: 14, nis: '2025014', nama_siswa: 'Muhammad Ilham', kelas_id: 3, jenis_kelamin: 'L', status_aktif: true },
      { id: 15, nis: '2025015', nama_siswa: 'Nadia Azzahra', kelas_id: 3, jenis_kelamin: 'P', status_aktif: true },
    ],
    absensiGuru: [
      { id: 1, guru_id: 1, tanggal: today, jam_masuk: '06:55', jam_pulang: null, status: 'Hadir', keterangan: null, lat_masuk: -6.19312, lng_masuk: 106.83361 },
      { id: 2, guru_id: 3, tanggal: today, jam_masuk: '07:05', jam_pulang: null, status: 'Hadir', keterangan: null, lat_masuk: -6.19315, lng_masuk: 106.83364 },
      { id: 3, guru_id: 4, tanggal: today, jam_masuk: null, jam_pulang: null, status: 'Ijin', keterangan: 'Mengantar orang tua kontrol kesehatan ke rumah sakit', lat_masuk: null, lng_masuk: null },
      { id: 4, guru_id: 5, tanggal: today, jam_masuk: '07:10', jam_pulang: null, status: 'Hadir', keterangan: null, lat_masuk: -6.19309, lng_masuk: 106.83358 },
      { id: 5, guru_id: 6, tanggal: today, jam_masuk: null, jam_pulang: null, status: 'Dinas Luar', keterangan: 'Mengikuti MGMP Bahasa Inggris Tingkat Kota', lat_masuk: null, lng_masuk: null },
      { id: 6, guru_id: 2, tanggal: d1, jam_masuk: '07:02', jam_pulang: '14:35', status: 'Hadir', keterangan: null, lat_masuk: -6.19311, lng_masuk: 106.8336 },
      { id: 7, guru_id: 2, tanggal: d2, jam_masuk: '07:08', jam_pulang: '14:40', status: 'Hadir', keterangan: null, lat_masuk: -6.19313, lng_masuk: 106.83362 },
      { id: 8, guru_id: 2, tanggal: d3, jam_masuk: null, jam_pulang: null, status: 'Sakit', keterangan: 'Demam dan flu, melampirkan surat keterangan dokter', lat_masuk: null, lng_masuk: null },
      { id: 9, guru_id: 2, tanggal: d4, jam_masuk: '06:58', jam_pulang: '14:30', status: 'Hadir', keterangan: null, lat_masuk: -6.193125, lng_masuk: 106.833611 },
      { id: 10, guru_id: 2, tanggal: d5, jam_masuk: '07:04', jam_pulang: '14:45', status: 'Hadir', keterangan: null, lat_masuk: -6.193118, lng_masuk: 106.833605 },
      { id: 11, guru_id: 1, tanggal: d1, jam_masuk: '06:48', jam_pulang: '15:10', status: 'Hadir', keterangan: null, lat_masuk: -6.193125, lng_masuk: 106.833611 },
      ...buildHistoricalTeacherAttendance(100),
    ],
    jurnal: [
      { id: 1, jadwal_id: 1, guru_id: 2, kelas_id: 1, mapel_id: 1, tanggal: d2, status_mengajar: 'Masuk', materi: 'Bilangan Bulat dan Operasi Campuran', catatan: 'Siswa aktif mengerjakan latihan soal di papan tulis.' },
      { id: 2, jadwal_id: 5, guru_id: 2, kelas_id: 2, mapel_id: 1, tanggal: d2, status_mengajar: 'Masuk', materi: 'Himpunan dan Diagram Venn', catatan: 'Evaluasi kuis singkat berjalan kondusif.' },
      { id: 3, jadwal_id: 8, guru_id: 2, kelas_id: 3, mapel_id: 1, tanggal: d3, status_mengajar: 'Ijin', materi: 'Pola Bilangan dan Barisan Aritmetika', catatan: 'Penugasan mandiri LKS halaman 24-26 didampingi guru piket.' },
      { id: 4, jadwal_id: 12, guru_id: 2, kelas_id: 1, mapel_id: 1, tanggal: d4, status_mengajar: 'Masuk', materi: 'Bentuk Aljabar dan Penyederhanaan Suku Sejenis', catatan: 'Pembagian kelompok diskusi 4 siswa per tim.' },
      { id: 5, jadwal_id: 2, guru_id: 3, kelas_id: 2, mapel_id: 2, tanggal: d2, status_mengajar: 'Masuk', materi: 'Klasifikasi Makhluk Hidup (5 Kingdom)', catatan: 'Praktikum pengamatan preparat mikroskop berjalan baik.' },
      { id: 6, jadwal_id: 7, guru_id: 4, kelas_id: 1, mapel_id: 3, tanggal: d3, status_mengajar: 'Masuk', materi: 'Teks Deskripsi: Struktur dan Kaidah Kebahasaan', catatan: 'Siswa menyusun kerangka karangan lingkungan sekolah.' },
      { id: 7, jadwal_id: 22, guru_id: 2, kelas_id: 3, mapel_id: 1, tanggal: today, status_mengajar: 'Masuk', materi: 'Sistem Persamaan Linear Dua Variabel (SPLDV)', catatan: 'Pembahasan metode substitusi dan eliminasi.' },
    ],
    absensiSiswa: [
      { id: 1, jurnal_id: 1, siswa_id: 1, status: 'H' },
      { id: 2, jurnal_id: 1, siswa_id: 2, status: 'H' },
      { id: 3, jurnal_id: 1, siswa_id: 3, status: 'T' },
      { id: 4, jurnal_id: 1, siswa_id: 4, status: 'H' },
      { id: 5, jurnal_id: 1, siswa_id: 5, status: 'S' },
      { id: 6, jurnal_id: 2, siswa_id: 6, status: 'H' },
      { id: 7, jurnal_id: 2, siswa_id: 7, status: 'H' },
      { id: 8, jurnal_id: 2, siswa_id: 8, status: 'I' },
      { id: 9, jurnal_id: 2, siswa_id: 9, status: 'H' },
      { id: 10, jurnal_id: 2, siswa_id: 10, status: 'H' },
      { id: 11, jurnal_id: 3, siswa_id: 11, status: 'H' },
      { id: 12, jurnal_id: 3, siswa_id: 12, status: 'H' },
      { id: 13, jurnal_id: 3, siswa_id: 13, status: 'H' },
      { id: 14, jurnal_id: 3, siswa_id: 14, status: 'A' },
      { id: 15, jurnal_id: 3, siswa_id: 15, status: 'H' },
      { id: 16, jurnal_id: 4, siswa_id: 1, status: 'H' },
      { id: 17, jurnal_id: 4, siswa_id: 2, status: 'I' },
      { id: 18, jurnal_id: 4, siswa_id: 3, status: 'H' },
      { id: 19, jurnal_id: 4, siswa_id: 4, status: 'H' },
      { id: 20, jurnal_id: 4, siswa_id: 5, status: 'H' },
      { id: 21, jurnal_id: 5, siswa_id: 6, status: 'H' },
      { id: 22, jurnal_id: 5, siswa_id: 7, status: 'S' },
      { id: 23, jurnal_id: 5, siswa_id: 8, status: 'H' },
      { id: 24, jurnal_id: 5, siswa_id: 9, status: 'H' },
      { id: 25, jurnal_id: 5, siswa_id: 10, status: 'H' },
      { id: 26, jurnal_id: 6, siswa_id: 1, status: 'H' },
      { id: 27, jurnal_id: 6, siswa_id: 2, status: 'H' },
      { id: 28, jurnal_id: 6, siswa_id: 3, status: 'H' },
      { id: 29, jurnal_id: 6, siswa_id: 4, status: 'T' },
      { id: 30, jurnal_id: 6, siswa_id: 5, status: 'H' },
      { id: 31, jurnal_id: 7, siswa_id: 11, status: 'H' },
      { id: 32, jurnal_id: 7, siswa_id: 12, status: 'H' },
      { id: 33, jurnal_id: 7, siswa_id: 13, status: 'S' },
      { id: 34, jurnal_id: 7, siswa_id: 14, status: 'H' },
      { id: 35, jurnal_id: 7, siswa_id: 15, status: 'H' },
    ],
    penilaian: [
      { id: 1, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 1, kategori: 'Akademik', jenis_penilaian: 'Formatif', judul_penilaian: 'Kuis Bilangan Bulat', tanggal: d2, nilai_angka: 88, predikat_sikap: null, catatan: '' },
      { id: 2, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 2, kategori: 'Akademik', jenis_penilaian: 'Formatif', judul_penilaian: 'Kuis Bilangan Bulat', tanggal: d2, nilai_angka: 92, predikat_sikap: null, catatan: '' },
      { id: 3, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 3, kategori: 'Akademik', jenis_penilaian: 'Formatif', judul_penilaian: 'Kuis Bilangan Bulat', tanggal: d2, nilai_angka: 78, predikat_sikap: null, catatan: '' },
      { id: 4, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 4, kategori: 'Akademik', jenis_penilaian: 'Formatif', judul_penilaian: 'Kuis Bilangan Bulat', tanggal: d2, nilai_angka: 85, predikat_sikap: null, catatan: '' },
      { id: 5, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 5, kategori: 'Akademik', jenis_penilaian: 'Formatif', judul_penilaian: 'Kuis Bilangan Bulat', tanggal: d2, nilai_angka: 82, predikat_sikap: null, catatan: '' },
      { id: 6, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 1, kategori: 'Akademik', jenis_penilaian: 'Sumatif', judul_penilaian: 'Ulangan Harian 1 Aljabar', tanggal: d4, nilai_angka: 86, predikat_sikap: null, catatan: '' },
      { id: 7, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 2, kategori: 'Akademik', jenis_penilaian: 'Sumatif', judul_penilaian: 'Ulangan Harian 1 Aljabar', tanggal: d4, nilai_angka: 94, predikat_sikap: null, catatan: '' },
      { id: 8, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 3, kategori: 'Akademik', jenis_penilaian: 'Sumatif', judul_penilaian: 'Ulangan Harian 1 Aljabar', tanggal: d4, nilai_angka: 80, predikat_sikap: null, catatan: '' },
      { id: 9, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 1, kategori: 'Akademik', jenis_penilaian: 'PTS', judul_penilaian: 'PTS Semester Ganjil', tanggal: d5, nilai_angka: 85, predikat_sikap: null, catatan: '' },
      { id: 10, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 2, kategori: 'Akademik', jenis_penilaian: 'PTS', judul_penilaian: 'PTS Semester Ganjil', tanggal: d5, nilai_angka: 91, predikat_sikap: null, catatan: '' },
      { id: 11, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 1, kategori: 'Akademik', jenis_penilaian: 'SAS', judul_penilaian: 'SAS Semester Ganjil', tanggal: today, nilai_angka: 87, predikat_sikap: null, catatan: '' },
      { id: 12, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 2, kategori: 'Akademik', jenis_penilaian: 'SAS', judul_penilaian: 'SAS Semester Ganjil', tanggal: today, nilai_angka: 95, predikat_sikap: null, catatan: '' },
      { id: 13, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 1, kategori: 'Sikap', jenis_penilaian: 'Sikap', judul_penilaian: 'Disiplin & Kerja Sama Kelompok', tanggal: d4, nilai_angka: null, predikat_sikap: 'Sangat Baik', catatan: 'Membantu teman kelompok saat diskusi' },
      { id: 14, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 2, kategori: 'Sikap', jenis_penilaian: 'Sikap', judul_penilaian: 'Disiplin & Kerja Sama Kelompok', tanggal: d4, nilai_angka: null, predikat_sikap: 'Sangat Baik', catatan: 'Tertib dan sopan selama pembelajaran' },
      { id: 15, guru_id: 2, kelas_id: 1, mapel_id: 1, siswa_id: 3, kategori: 'Sikap', jenis_penilaian: 'Sikap', judul_penilaian: 'Disiplin & Kerja Sama Kelompok', tanggal: d4, nilai_angka: null, predikat_sikap: 'Baik', catatan: 'Perlu peningkatan ketepatan waktu masuk kelas' },
    ],
    kategoriPenilaian: createDefaultKategoriPenilaian(),
  };
}

