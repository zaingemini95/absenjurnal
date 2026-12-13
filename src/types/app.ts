export type UserRole = 'admin' | 'guru';
export type Gender = 'L' | 'P';
export type AttendanceStatus = 'Hadir' | 'Ijin' | 'Sakit' | 'Dinas Luar' | 'Alfa';
export type TeachingStatus = 'Masuk' | 'Ijin' | 'Tidak Masuk';
export type StudentAttendanceCode = 'H' | 'I' | 'S' | 'T' | 'A';
export type DayName = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu';

export interface SchoolSettings {
  id: number;
  nama_sekolah: string;
  alamat: string;
  latitude: number;
  longitude: number;
  radius_meter: number;
  jam_masuk_sekolah: string;
  jam_pulang_sekolah: string;
}

export interface UserAccount {
  id: number;
  role: UserRole;
  nip: string;
  nama_lengkap: string;
  no_hp: string;
  password: string;
  jenis_kelamin: Gender;
  jabatan: string;
  alamat: string;
  status_aktif: boolean;
  hari_kerja?: DayName[];
}

export interface SchoolClass {
  id: number;
  nama_kelas: string;
  wali_kelas_id: number | null;
}

export interface Subject {
  id: number;
  kode_mapel: string;
  nama_mapel: string;
}

export interface TeachingSchedule {
  id: number;
  guru_id: number;
  kelas_id: number;
  mapel_id: number;
  hari: DayName;
  jam_mulai: string;
  jam_selesai: string;
  jumlah_jp: number;
}

export interface TeacherAttendance {
  id: number;
  guru_id: number;
  tanggal: string;
  jam_masuk: string | null;
  jam_pulang: string | null;
  status: AttendanceStatus;
  keterangan: string | null;
  lat_masuk: number | null;
  lng_masuk: number | null;
}

export interface TeachingJournal {
  id: number;
  jadwal_id: number;
  guru_id: number;
  kelas_id: number;
  mapel_id: number;
  tanggal: string;
  status_mengajar: TeachingStatus;
  materi: string;
  catatan: string;
}

export interface Student {
  id: number;
  nis: string;
  nama_siswa: string;
  kelas_id: number;
  jenis_kelamin: Gender;
  status_aktif: boolean;
}

export interface StudentAttendance {
  id: number;
  jurnal_id: number;
  siswa_id: number;
  status: StudentAttendanceCode;
}

export type AssessmentCategory = 'Akademik' | 'Sikap';
export type AcademicAssessmentType = 'Formatif' | 'Sumatif' | 'PTS' | 'SAS';
export type AssessmentType = AcademicAssessmentType | 'Sikap';
export type AttitudePredicate =
  | 'Sangat Baik'
  | 'Baik'
  | 'Cukup'
  | 'Perlu Bimbingan';

export interface AssessmentWeightConfig {
  kode: AcademicAssessmentType;
  nama: string;
  persentase: number;
  keterangan: string;
}

export interface StudentAssessment {
  id: number;
  guru_id: number;
  kelas_id: number;
  mapel_id: number;
  siswa_id: number;
  kategori: AssessmentCategory;
  jenis_penilaian: AssessmentType;
  judul_penilaian: string;
  tanggal: string;
  nilai_angka: number | null;
  predikat_sikap: AttitudePredicate | null;
  catatan: string;
}

export interface AppDatabase {
  sekolah: SchoolSettings;
  users: UserAccount[];
  kelas: SchoolClass[];
  mapel: Subject[];
  jadwal: TeachingSchedule[];
  absensiGuru: TeacherAttendance[];
  jurnal: TeachingJournal[];
  siswa: Student[];
  absensiSiswa: StudentAttendance[];
  penilaian: StudentAssessment[];
  kategoriPenilaian: AssessmentWeightConfig[];
}

export type PageRoute =
  | 'home'
  | 'absen'
  | 'mengajar'
  | 'penilaian_akademik'
  | 'penilaian_sikap'
  | 'kategori_penilaian'
  | 'leger_penilaian'
  | 'jadwal_guru'
  | 'laporan'
  | 'monitor_kelas'
  | 'laporan_kehadiran'
  | 'laporan_mengajar'
  | 'laporan_siswa'
  | 'profil'
  | 'admin_master';

export type AdminTab =
  | 'lokasi'
  | 'siswa'
  | 'guru'
  | 'kehadiran_mingguan'
  | 'kelas_mapel'
  | 'sheets_sync'
  | 'backup'
  | 'hapus_data';

export interface GoogleSheetsConfig {
  webAppUrl: string;
  syncKey: string;
  autoSyncOnChange: boolean;
  autoPullOnOpen: boolean;
  lastSyncAt: string | null;
  lastSyncDirection: 'pull' | 'push' | 'ping' | null;
  lastSyncError: string | null;
  spreadsheetName: string;
  spreadsheetUrl: string;
}

export type ThemeId =
  | 'navy'
  | 'ocean'
  | 'emerald'
  | 'teal'
  | 'indigo'
  | 'violet'
  | 'amber'
  | 'rose'
  | 'forest'
  | 'graphite';

export interface ThemePreset {
  id: ThemeId;
  name: string;
  description: string;
  chrome: string;
  accent: string;
  canvasLight: string;
  canvasDark: string;
  surfaceDark: string;
}
