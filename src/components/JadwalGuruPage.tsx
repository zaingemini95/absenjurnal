import React, { useState } from 'react';
import { Calendar, Edit3, Trash2 } from 'lucide-react';
import { AppDatabase, DayName, UserAccount } from '../types/app';

interface JadwalGuruPageProps {
  db: AppDatabase;
  user: UserAccount;
  onSaveJadwal: (
    data: {
      kelas_id: number;
      mapel_id: number;
      hari: DayName;
      jam_mulai: string;
      jam_selesai: string;
      jumlah_jp: number;
    },
    editId?: number
  ) => void;
  onDeleteJadwal: (id: number) => void;
}

const HARI_OPTIONS: DayName[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
];

export const JadwalGuruPage: React.FC<JadwalGuruPageProps> = ({
  db,
  user,
  onSaveJadwal,
  onDeleteJadwal,
}) => {
  const [editId, setEditId] = useState<number | undefined>();
  const [kelasId, setKelasId] = useState<number>(db.kelas[0]?.id ?? 1);
  const [mapelId, setMapelId] = useState<number>(db.mapel[0]?.id ?? 1);
  const [hari, setHari] = useState<DayName>('Senin');
  const [jamMulai, setJamMulai] = useState('07:15');
  const [jamSelesai, setJamSelesai] = useState('08:35');
  const [jumlahJp, setJumlahJp] = useState(2);
  const [filterHari, setFilterHari] = useState<string>('');

  const jadwalSaya = db.jadwal
    .filter((j) => j.guru_id === user.id && (!filterHari || j.hari === filterHari))
    .sort((a, b) => {
      const idxA = HARI_OPTIONS.indexOf(a.hari);
      const idxB = HARI_OPTIONS.indexOf(b.hari);
      if (idxA !== idxB) return idxA - idxB;
      return a.jam_mulai.localeCompare(b.jam_mulai);
    });

  const resetForm = () => {
    setEditId(undefined);
    setKelasId(db.kelas[0]?.id ?? 1);
    setMapelId(db.mapel[0]?.id ?? 1);
    setHari('Senin');
    setJamMulai('07:15');
    setJamSelesai('08:35');
    setJumlahJp(2);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveJadwal(
      {
        kelas_id: kelasId,
        mapel_id: mapelId,
        hari,
        jam_mulai: jamMulai,
        jam_selesai: jamSelesai,
        jumlah_jp: Math.max(1, jumlahJp),
      },
      editId
    );
    resetForm();
  };

  return (
    <div>
      <div className="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
        <h1 className="text-xl md:text-2xl font-bold">Jadwal Mengajar Saya</h1>
        <p className="text-xs md:text-sm text-slate-300 mt-1">
          Entri dan kelola jadwal mengajar Anda secara mandiri (
          {user.nama_lengkap})
        </p>
      </div>

      <div className="px-4 md:px-8 -mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 h-fit">
          <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
            {editId ? 'Edit Jadwal Saya' : 'Tambah Jadwal Mengajar Saya'}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Kelas
              </label>
              <select
                value={kelasId}
                onChange={(e) => setKelasId(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
              >
                {db.kelas.map((k) => (
                  <option key={k.id} value={k.id}>
                    Kelas {k.nama_kelas}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Mata Pelajaran
              </label>
              <select
                value={mapelId}
                onChange={(e) => setMapelId(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
              >
                {db.mapel.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nama_mapel}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Hari
                </label>
                <select
                  value={hari}
                  onChange={(e) => setHari(e.target.value as DayName)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                >
                  {HARI_OPTIONS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Jumlah JP
                </label>
                <input
                  type="number"
                  min={1}
                  max={8}
                  required
                  value={jumlahJp}
                  onChange={(e) => setJumlahJp(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Jam Mulai
                </label>
                <input
                  type="time"
                  required
                  value={jamMulai}
                  onChange={(e) => setJamMulai(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Jam Selesai
                </label>
                <input
                  type="time"
                  required
                  value={jamSelesai}
                  onChange={(e) => setJamSelesai(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              {editId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold"
              >
                {editId ? 'Perbarui Jadwal' : 'Simpan Jadwal Saya'}
              </button>
            </div>
          </form>
        </div>

        <div className="lg:col-span-8 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Daftar Jadwal Mengajar Saya ({jadwalSaya.length})
            </h2>
            <select
              value={filterHari}
              onChange={(e) => setFilterHari(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-xs"
            >
              <option value="">Semua Hari</option>
              {HARI_OPTIONS.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>

          {jadwalSaya.length === 0 ? (
            <div className="py-10 text-center">
              <Calendar className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-xs text-slate-500">
                Belum ada jadwal mengajar untuk filter ini. Tambahkan jadwal
                Anda melalui formulir di samping.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-700">
              {jadwalSaya.map((jm) => {
                const k = db.kelas.find((c) => c.id === jm.kelas_id);
                const m = db.mapel.find((s) => s.id === jm.mapel_id);
                return (
                  <div
                    key={jm.id}
                    className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-[11px] font-semibold">
                          {jm.hari}
                        </span>
                        <span className="font-mono-tabular text-xs text-slate-500">
                          {jm.jam_mulai} - {jm.jam_selesai}
                        </span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          Kelas {k?.nama_kelas}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                        {m?.nama_mapel} &bull; {jm.jumlah_jp} JP
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditId(jm.id);
                          setKelasId(jm.kelas_id);
                          setMapelId(jm.mapel_id);
                          setHari(jm.hari);
                          setJamMulai(jm.jam_mulai);
                          setJamSelesai(jm.jam_selesai);
                          setJumlahJp(jm.jumlah_jp);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteJadwal(jm.id)}
                        className="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
