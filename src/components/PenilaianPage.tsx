import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ClipboardCheck,
  Download,
  FileText,
  PieChart,
  RotateCcw,
  Smile,
  Trash2,
} from 'lucide-react';
import {
  AcademicAssessmentType,
  AppDatabase,
  AssessmentCategory,
  AssessmentType,
  AssessmentWeightConfig,
  AttitudePredicate,
  UserAccount,
} from '../types/app';
import {
  calculateWeightedFinalScore,
  createDefaultKategoriPenilaian,
  formatIndonesianDate,
  getWeightMap,
  todayIso,
} from '../data/seedData';

export interface SavePenilaianBulkPayload {
  kelas_id: number;
  mapel_id: number;
  kategori: AssessmentCategory;
  jenis_penilaian: AssessmentType;
  judul_penilaian: string;
  tanggal: string;
  entries: Array<{
    siswa_id: number;
    nilai_angka: number | null;
    predikat_sikap: AttitudePredicate | null;
    catatan: string;
  }>;
}

const AKADEMIK_CONFIG: Record<
  AcademicAssessmentType,
  {
    label: string;
    title: string;
    desc: string;
    judulLabel: string;
    judulPh: string;
    defaultJudul: string;
    nilaiLabel: string;
    btnLabel: string;
    badgeCls: string;
  }
> = {
  Formatif: {
    label: 'Formatif',
    title: 'Form Penilaian Formatif (Kuis / Tugas Harian)',
    desc: 'Pengisian nilai formatif harian siswa (tanpa catatan akademik).',
    judulLabel: 'Judul Penilaian Formatif',
    judulPh: 'Misal: Kuis 1 Bilangan Bulat',
    defaultJudul: '',
    nilaiLabel: 'Nilai Formatif (0-100)',
    btnLabel: 'Simpan Nilai Formatif',
    badgeCls:
      'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  },
  Sumatif: {
    label: 'Sumatif',
    title: 'Form Penilaian Sumatif (Ulangan Harian / Lingkup Materi)',
    desc: 'Pengisian nilai sumatif lingkup materi siswa (tanpa catatan akademik).',
    judulLabel: 'Judul Penilaian Sumatif',
    judulPh: 'Misal: UH 1 Aljabar',
    defaultJudul: '',
    nilaiLabel: 'Nilai Sumatif (0-100)',
    btnLabel: 'Simpan Nilai Sumatif',
    badgeCls:
      'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  },
  PTS: {
    label: 'PTS',
    title: 'Form Penilaian Tengah Semester (PTS)',
    desc: 'Isian tersendiri khusus nilai PTS siswa (tanpa catatan akademik).',
    judulLabel: 'Keterangan / Periode PTS',
    judulPh: 'Misal: PTS Semester Ganjil',
    defaultJudul: 'PTS Semester Ganjil',
    nilaiLabel: 'Nilai PTS (0-100)',
    btnLabel: 'Simpan Nilai PTS',
    badgeCls:
      'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  },
  SAS: {
    label: 'SAS',
    title: 'Form Sumatif Akhir Semester (SAS)',
    desc: 'Isian tersendiri khusus nilai SAS siswa (tanpa catatan akademik).',
    judulLabel: 'Keterangan / Periode SAS',
    judulPh: 'Misal: SAS Semester Ganjil',
    defaultJudul: 'SAS Semester Ganjil',
    nilaiLabel: 'Nilai SAS (0-100)',
    btnLabel: 'Simpan Nilai SAS',
    badgeCls:
      'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  },
};

const AKADEMIK_TABS: AcademicAssessmentType[] = [
  'Formatif',
  'Sumatif',
  'PTS',
  'SAS',
];

/* -------------------------------------------------------------------------- */
/* 1. MENU TERPISAH: PENILAIAN AKADEMIK (FORMATIF, SUMATIF, PTS, SAS)         */
/* -------------------------------------------------------------------------- */
interface PenilaianAkademikPageProps {
  db: AppDatabase;
  user: UserAccount;
  onSaveBulk: (payload: SavePenilaianBulkPayload) => void;
  onDeletePenilaian: (id: number) => void;
  onOpenKategori: () => void;
  onOpenSikap: () => void;
}

export const PenilaianAkademikPage: React.FC<PenilaianAkademikPageProps> = ({
  db,
  user,
  onSaveBulk,
  onDeletePenilaian,
  onOpenKategori,
  onOpenSikap,
}) => {
  const isAdmin = user.role === 'admin';
  const allowedKelas = isAdmin
    ? db.kelas
    : db.kelas.filter((k) =>
        db.jadwal.some((j) => j.guru_id === user.id && j.kelas_id === k.id)
      );

  const [activeType, setActiveType] =
    useState<AcademicAssessmentType>('Formatif');
  const [kelasId, setKelasId] = useState<number>(allowedKelas[0]?.id ?? 0);

  const allowedMapel = isAdmin
    ? db.mapel
    : db.mapel.filter((m) =>
        db.jadwal.some(
          (j) =>
            j.guru_id === user.id &&
            j.kelas_id === kelasId &&
            j.mapel_id === m.id
        )
      );

  const [mapelId, setMapelId] = useState<number>(allowedMapel[0]?.id ?? 0);
  const [judul, setJudul] = useState('');
  const [tanggal, setTanggal] = useState(todayIso());
  const [nilaiMap, setNilaiMap] = useState<Record<number, string>>({});

  useEffect(() => {
    if (allowedKelas.length === 0) {
      if (kelasId !== 0) setKelasId(0);
      return;
    }
    if (!allowedKelas.some((k) => k.id === kelasId)) {
      setKelasId(allowedKelas[0].id);
    }
  }, [allowedKelas.map((k) => k.id).join(','), kelasId]);

  useEffect(() => {
    if (allowedMapel.length === 0) {
      if (mapelId !== 0) setMapelId(0);
      return;
    }
    if (!allowedMapel.some((m) => m.id === mapelId)) {
      setMapelId(allowedMapel[0].id);
    }
  }, [allowedMapel.map((m) => m.id).join(','), mapelId]);

  const hasValidSchedule =
    isAdmin ||
    db.jadwal.some(
      (j) =>
        j.guru_id === user.id &&
        j.kelas_id === kelasId &&
        j.mapel_id === mapelId
    );

  const weights = getWeightMap(db.kategoriPenilaian);

  const siswaKelas = db.siswa
    .filter((s) => s.kelas_id === kelasId && s.status_aktif)
    .sort((a, b) => a.nama_siswa.localeCompare(b.nama_siswa));

  useEffect(() => {
    setJudul(AKADEMIK_CONFIG[activeType].defaultJudul);
  }, [activeType]);

  useEffect(() => {
    const nextNilai: Record<number, string> = {};
    siswaKelas.forEach((s) => {
      nextNilai[s.id] = '';
    });
    setNilaiMap(nextNilai);
  }, [kelasId, mapelId, activeType, db.siswa.length]);

  const riwayat = (db.penilaian ?? [])
    .filter(
      (p) =>
        p.kategori === 'Akademik' &&
        p.kelas_id === kelasId &&
        p.mapel_id === mapelId &&
        (isAdmin || p.guru_id === user.id)
    )
    .sort((a, b) =>
      b.tanggal === a.tanggal
        ? b.id - a.id
        : b.tanggal.localeCompare(a.tanggal)
    );

  const avgList = (vals: number[]): number | null =>
    vals.length > 0
      ? Math.round((vals.reduce((acc, v) => acc + v, 0) / vals.length) * 10) /
        10
      : null;

  const rekapSiswa = siswaKelas.map((s) => {
    const rows = riwayat.filter((r) => r.siswa_id === s.id);
    const avgF = avgList(
      rows
        .filter((r) => r.jenis_penilaian === 'Formatif' && r.nilai_angka !== null)
        .map((r) => Number(r.nilai_angka))
    );
    const avgS = avgList(
      rows
        .filter((r) => r.jenis_penilaian === 'Sumatif' && r.nilai_angka !== null)
        .map((r) => Number(r.nilai_angka))
    );
    const avgPts = avgList(
      rows
        .filter((r) => r.jenis_penilaian === 'PTS' && r.nilai_angka !== null)
        .map((r) => Number(r.nilai_angka))
    );
    const avgSas = avgList(
      rows
        .filter((r) => r.jenis_penilaian === 'SAS' && r.nilai_angka !== null)
        .map((r) => Number(r.nilai_angka))
    );
    const akhir = calculateWeightedFinalScore(
      avgF,
      avgS,
      avgPts,
      avgSas,
      weights
    );
    const predikat =
      akhir === null
        ? '-'
        : akhir >= 90
        ? 'A (Sangat Baik)'
        : akhir >= 80
        ? 'B (Baik)'
        : akhir >= 70
        ? 'C (Cukup)'
        : 'D (Perlu Bimbingan)';

    return {
      nis: s.nis,
      nama: s.nama_siswa,
      avgF,
      avgS,
      avgPts,
      avgSas,
      akhir,
      predikat,
    };
  });

  const cfg = AKADEMIK_CONFIG[activeType];
  const klsName = db.kelas.find((k) => k.id === kelasId)?.nama_kelas ?? 'Kelas';
  const mplName = db.mapel.find((m) => m.id === mapelId)?.nama_mapel ?? 'Mapel';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasValidSchedule || !judul.trim()) return;

    const entries = siswaKelas
      .map((s) => {
        const raw = (nilaiMap[s.id] ?? '').trim();
        if (raw === '' || Number.isNaN(Number(raw))) return null;
        return {
          siswa_id: s.id,
          nilai_angka: Math.max(0, Math.min(100, Number(raw))),
          predikat_sikap: null,
          catatan: '',
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (entries.length === 0) return;

    onSaveBulk({
      kelas_id: kelasId,
      mapel_id: mapelId,
      kategori: 'Akademik',
      jenis_penilaian: activeType,
      judul_penilaian: judul.trim(),
      tanggal,
      entries,
    });

    setJudul(cfg.defaultJudul);
    const cleared: Record<number, string> = {};
    siswaKelas.forEach((s) => {
      cleared[s.id] = '';
    });
    setNilaiMap(cleared);
  };

  const handleExportExcel = () => {
    const rows = rekapSiswa.map((rk, idx) => ({
      No: idx + 1,
      NIS: rk.nis,
      'Nama Siswa': rk.nama,
      Kelas: klsName,
      'Mata Pelajaran': mplName,
      [`Formatif (${weights.Formatif}%)`]: rk.avgF ?? '-',
      [`Sumatif (${weights.Sumatif}%)`]: rk.avgS ?? '-',
      [`PTS (${weights.PTS}%)`]: rk.avgPts ?? '-',
      [`SAS (${weights.SAS}%)`]: rk.avgSas ?? '-',
      'Nilai Akhir': rk.akhir ?? '-',
      Predikat: rk.predikat,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 12 },
      { wch: 26 },
      { wch: 10 },
      { wch: 22 },
      { wch: 15 },
      { wch: 15 },
      { wch: 12 },
      { wch: 12 },
      { wch: 14 },
      { wch: 20 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Nilai Akademik');
    XLSX.writeFile(wb, `rekap_akademik_${klsName}_${mplName}.xlsx`);
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(db.sekolah.nama_sekolah, 105, 16, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(db.sekolah.alamat, 105, 21, { align: 'center' });
    doc.line(14, 24, 196, 24);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('LAPORAN REKAPITULASI PENILAIAN AKADEMIK SISWA', 105, 31, {
      align: 'center',
    });

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Kelas: ${klsName}   |   Mata Pelajaran: ${mplName}`, 14, 38);
    doc.text(
      `Bobot: Formatif ${weights.Formatif}% | Sumatif ${weights.Sumatif}% | PTS ${weights.PTS}% | SAS ${weights.SAS}%`,
      14,
      43
    );

    const body = rekapSiswa.map((rk, i) => [
      String(i + 1),
      rk.nis,
      rk.nama,
      rk.avgF !== null ? String(rk.avgF) : '-',
      rk.avgS !== null ? String(rk.avgS) : '-',
      rk.avgPts !== null ? String(rk.avgPts) : '-',
      rk.avgSas !== null ? String(rk.avgSas) : '-',
      rk.akhir !== null ? String(rk.akhir) : '-',
      rk.predikat,
    ]);

    autoTable(doc, {
      startY: 47,
      head: [
        [
          'No',
          'NIS',
          'Nama Siswa',
          `Fmt (${weights.Formatif}%)`,
          `Smt (${weights.Sumatif}%)`,
          `PTS (${weights.PTS}%)`,
          `SAS (${weights.SAS}%)`,
          'Akhir',
          'Predikat',
        ],
      ],
      body,
      styles: { fontSize: 8, cellPadding: 2.2 },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: 255,
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        1: { cellWidth: 20 },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right', fontStyle: 'bold' },
      },
    });

    const finalY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? 120) + 12;
    doc.setFontSize(9);
    doc.text(`Dicetak tanggal: ${formatIndonesianDate(todayIso())}`, 14, finalY);
    doc.text('Guru Mata Pelajaran,', 140, finalY);
    doc.setFont('helvetica', 'bold');
    doc.text(user.nama_lengkap, 140, finalY + 18);

    doc.save(`nilai_akademik_${klsName}_${mplName}.pdf`);
  };

  return (
    <div>
      <div className="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold">
              Penilaian Akademik Siswa
            </h1>
            <p className="text-xs md:text-sm text-slate-300 mt-1">
              Menu khusus Penilaian Akademik (Formatif, Sumatif, PTS, dan SAS)
              dengan bobot persentase otomatis
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenKategori}
              className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <PieChart className="w-4 h-4" />
              <span>Atur Bobot (%)</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <FileText className="w-4 h-4" />
              <span>Cetak PDF (.pdf)</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Export Excel (.xlsx)</span>
            </button>
          </div>
        </div>
      </div>

      <div className="px-4 md:px-8 -mt-4 space-y-5">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-700">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isAdmin
                ? 'Mode Administrator: Dapat mengentri nilai untuk semua kelas & mata pelajaran.'
                : 'Dibatasi sesuai kelas & mata pelajaran pada Jadwal Mengajar Anda.'}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                isAdmin
                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                  : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
              }`}
            >
              {isAdmin ? 'Akses Penuh Admin' : 'Sesuai Jadwal Mengajar'}
            </span>
          </div>

          {!isAdmin && allowedKelas.length === 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-900/25 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
              Anda belum memiliki jadwal mengajar. Silakan entri jadwal Anda di menu{' '}
              <strong>Jadwal Mengajar Saya</strong> terlebih dahulu agar dapat menginput penilaian.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Kelas
              </label>
              <select
                value={kelasId}
                onChange={(e) => setKelasId(Number(e.target.value))}
                disabled={allowedKelas.length === 0}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm disabled:opacity-50"
              >
                {allowedKelas.length === 0 ? (
                  <option value={0}>Tidak ada kelas terjadwal</option>
                ) : (
                  allowedKelas.map((k) => (
                    <option key={k.id} value={k.id}>
                      Kelas {k.nama_kelas}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Mata Pelajaran
              </label>
              <select
                value={mapelId}
                onChange={(e) => setMapelId(Number(e.target.value))}
                disabled={allowedMapel.length === 0}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm disabled:opacity-50"
              >
                {allowedMapel.length === 0 ? (
                  <option value={0}>Tidak ada mapel terjadwal</option>
                ) : (
                  allowedMapel.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nama_mapel}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex overflow-x-auto gap-1.5 bg-slate-100 dark:bg-slate-700 p-1.5 rounded-xl">
              {AKADEMIK_TABS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setActiveType(t)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    activeType === t
                      ? 'bg-[#1E293B] dark:bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-600/50'
                  }`}
                >
                  {t} ({weights[t]}%)
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onOpenSikap}
              className="text-xs font-semibold text-fuchsia-600 dark:text-fuchsia-400 hover:underline"
            >
              Buka Penilaian Sikap &rarr;
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6">
            <div className="mb-4">
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${cfg.badgeCls}`}
              >
                {activeType} &bull; Bobot {weights[activeType]}%
              </span>
              <div className="flex items-center gap-2 mt-1.5">
                <ClipboardCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {cfg.title}
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {cfg.desc}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {cfg.judulLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={judul}
                    onChange={(e) => setJudul(e.target.value)}
                    placeholder={cfg.judulPh}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                  />
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
                {siswaKelas.map((s, idx) => (
                  <div
                    key={s.id}
                    className="p-3.5 bg-white dark:bg-slate-800 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {idx + 1}. {s.nama_siswa}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-slate-400">
                        NIS {s.nis}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-slate-500">
                        {cfg.nilaiLabel}:
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        value={nilaiMap[s.id] ?? ''}
                        onChange={(e) =>
                          setNilaiMap((prev) => ({
                            ...prev,
                            [s.id]: e.target.value,
                          }))
                        }
                        placeholder="0-100"
                        className="w-24 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono-tabular text-center"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={!hasValidSchedule || siswaKelas.length === 0}
                className="w-full py-3.5 px-5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors"
              >
                {cfg.btnLabel}
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 space-y-5">
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Rekap Nilai Akademik Terbobot
                </h2>
                <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                  F {weights.Formatif}% &bull; S {weights.Sumatif}% &bull; PTS{' '}
                  {weights.PTS}% &bull; SAS {weights.SAS}%
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                    <tr>
                      <th className="py-2 pr-2">NIS</th>
                      <th className="py-2 pr-2">Nama Siswa</th>
                      <th className="py-2 px-1.5 text-right">Fmt</th>
                      <th className="py-2 px-1.5 text-right">Smt</th>
                      <th className="py-2 px-1.5 text-right">PTS</th>
                      <th className="py-2 px-1.5 text-right">SAS</th>
                      <th className="py-2 pl-1.5 text-right">Akhir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700 tabular-nums">
                    {rekapSiswa.map((rk) => (
                      <tr key={rk.nis}>
                        <td className="py-2.5 pr-2 font-mono-tabular text-slate-500">
                          {rk.nis}
                        </td>
                        <td className="py-2.5 pr-2 font-semibold text-slate-800 dark:text-slate-100">
                          {rk.nama}
                        </td>
                        <td className="py-2.5 px-1.5 text-right font-mono-tabular">
                          {rk.avgF !== null ? rk.avgF : '-'}
                        </td>
                        <td className="py-2.5 px-1.5 text-right font-mono-tabular">
                          {rk.avgS !== null ? rk.avgS : '-'}
                        </td>
                        <td className="py-2.5 px-1.5 text-right font-mono-tabular">
                          {rk.avgPts !== null ? rk.avgPts : '-'}
                        </td>
                        <td className="py-2.5 px-1.5 text-right font-mono-tabular">
                          {rk.avgSas !== null ? rk.avgSas : '-'}
                        </td>
                        <td className="py-2.5 pl-1.5 text-right font-mono-tabular font-bold text-blue-600 dark:text-blue-400">
                          {rk.akhir !== null ? rk.akhir : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                Riwayat Nilai Akademik ({riwayat.length})
              </h2>
              {riwayat.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">
                  Belum ada nilai akademik pada kelas dan mata pelajaran ini.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {riwayat.slice(0, 25).map((rn) => {
                    const sis = db.siswa.find((x) => x.id === rn.siswa_id);
                    const badgeCls =
                      AKADEMIK_CONFIG[
                        rn.jenis_penilaian as AcademicAssessmentType
                      ]?.badgeCls ??
                      'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300';
                    return (
                      <div
                        key={rn.id}
                        className="p-3 rounded-xl border border-slate-100 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-700/30 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${badgeCls}`}
                            >
                              {rn.jenis_penilaian}
                            </span>
                            <span className="text-[11px] text-slate-400 font-mono-tabular">
                              {formatIndonesianDate(rn.tanggal)}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white mt-1">
                            {sis?.nama_siswa} &mdash; {rn.judul_penilaian}
                          </div>
                        </div>
                        <div className="text-right shrink-0 flex items-center gap-2">
                          <span className="text-sm font-bold font-mono-tabular text-slate-900 dark:text-white">
                            {rn.nilai_angka}
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeletePenilaian(rn.id)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30"
                            title="Hapus nilai"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. MENU TERPISAH: PENILAIAN SIKAP SISWA                                    */
/* -------------------------------------------------------------------------- */
interface PenilaianSikapPageProps {
  db: AppDatabase;
  user: UserAccount;
  onSaveBulk: (payload: SavePenilaianBulkPayload) => void;
  onDeletePenilaian: (id: number) => void;
  onOpenAkademik: () => void;
}

export const PenilaianSikapPage: React.FC<PenilaianSikapPageProps> = ({
  db,
  user,
  onSaveBulk,
  onDeletePenilaian,
  onOpenAkademik,
}) => {
  const isAdmin = user.role === 'admin';
  const allowedKelas = isAdmin
    ? db.kelas
    : db.kelas.filter((k) =>
        db.jadwal.some((j) => j.guru_id === user.id && j.kelas_id === k.id)
      );

  const [kelasId, setKelasId] = useState<number>(allowedKelas[0]?.id ?? 0);

  const allowedMapel = isAdmin
    ? db.mapel
    : db.mapel.filter((m) =>
        db.jadwal.some(
          (j) =>
            j.guru_id === user.id &&
            j.kelas_id === kelasId &&
            j.mapel_id === m.id
        )
      );

  const [mapelId, setMapelId] = useState<number>(allowedMapel[0]?.id ?? 0);
  const [judul, setJudul] = useState('');
  const [tanggal, setTanggal] = useState(todayIso());
  const [sikapMap, setSikapMap] = useState<Record<number, AttitudePredicate>>(
    {}
  );
  const [catatanMap, setCatatanMap] = useState<Record<number, string>>({});

  useEffect(() => {
    if (allowedKelas.length === 0) {
      if (kelasId !== 0) setKelasId(0);
      return;
    }
    if (!allowedKelas.some((k) => k.id === kelasId)) {
      setKelasId(allowedKelas[0].id);
    }
  }, [allowedKelas.map((k) => k.id).join(','), kelasId]);

  useEffect(() => {
    if (allowedMapel.length === 0) {
      if (mapelId !== 0) setMapelId(0);
      return;
    }
    if (!allowedMapel.some((m) => m.id === mapelId)) {
      setMapelId(allowedMapel[0].id);
    }
  }, [allowedMapel.map((m) => m.id).join(','), mapelId]);

  const hasValidSchedule =
    isAdmin ||
    db.jadwal.some(
      (j) =>
        j.guru_id === user.id &&
        j.kelas_id === kelasId &&
        j.mapel_id === mapelId
    );

  const siswaKelas = db.siswa
    .filter((s) => s.kelas_id === kelasId && s.status_aktif)
    .sort((a, b) => a.nama_siswa.localeCompare(b.nama_siswa));

  useEffect(() => {
    const nextSikap: Record<number, AttitudePredicate> = {};
    const nextCatatan: Record<number, string> = {};
    siswaKelas.forEach((s) => {
      nextSikap[s.id] = 'Baik';
      nextCatatan[s.id] = '';
    });
    setSikapMap(nextSikap);
    setCatatanMap(nextCatatan);
  }, [kelasId, mapelId, db.siswa.length]);

  const riwayat = (db.penilaian ?? [])
    .filter(
      (p) =>
        p.kategori === 'Sikap' &&
        p.kelas_id === kelasId &&
        p.mapel_id === mapelId &&
        (isAdmin || p.guru_id === user.id)
    )
    .sort((a, b) =>
      b.tanggal === a.tanggal
        ? b.id - a.id
        : b.tanggal.localeCompare(a.tanggal)
    );

  const rekapSikap = siswaKelas.map((s) => {
    const rows = riwayat.filter((r) => r.siswa_id === s.id);
    const latest = rows[0];
    return {
      nis: s.nis,
      nama: s.nama_siswa,
      predikat: latest?.predikat_sikap ?? '-',
      catatan: latest?.catatan ? latest.catatan : '-',
      total: rows.length,
    };
  });

  const klsName = db.kelas.find((k) => k.id === kelasId)?.nama_kelas ?? 'Kelas';
  const mplName = db.mapel.find((m) => m.id === mapelId)?.nama_mapel ?? 'Mapel';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasValidSchedule || !judul.trim() || siswaKelas.length === 0) return;

    const entries = siswaKelas.map((s) => ({
      siswa_id: s.id,
      nilai_angka: null,
      predikat_sikap: sikapMap[s.id] ?? 'Baik',
      catatan: (catatanMap[s.id] ?? '').trim(),
    }));

    onSaveBulk({
      kelas_id: kelasId,
      mapel_id: mapelId,
      kategori: 'Sikap',
      jenis_penilaian: 'Sikap',
      judul_penilaian: judul.trim(),
      tanggal,
      entries,
    });

    setJudul('');
    const cleared: Record<number, string> = {};
    siswaKelas.forEach((s) => {
      cleared[s.id] = '';
    });
    setCatatanMap(cleared);
  };

  const handleExportExcel = () => {
    const rows = rekapSikap.map((rk, i) => ({
      No: i + 1,
      NIS: rk.nis,
      'Nama Siswa': rk.nama,
      Kelas: klsName,
      'Mata Pelajaran': mplName,
      'Predikat Sikap': rk.predikat,
      'Catatan Observasi': rk.catatan,
      'Jumlah Observasi': rk.total,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 12 },
      { wch: 26 },
      { wch: 10 },
      { wch: 22 },
      { wch: 18 },
      { wch: 36 },
      { wch: 16 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Penilaian Sikap');
    XLSX.writeFile(wb, `rekap_sikap_${klsName}_${mplName}.xlsx`);
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(db.sekolah.nama_sekolah, 105, 16, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(db.sekolah.alamat, 105, 21, { align: 'center' });
    doc.line(14, 24, 196, 24);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('LAPORAN REKAPITULASI PENILAIAN SIKAP SISWA', 105, 31, {
      align: 'center',
    });

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Kelas: ${klsName}   |   Mata Pelajaran: ${mplName}`, 14, 38);

    const body = rekapSikap.map((rk, i) => [
      String(i + 1),
      rk.nis,
      rk.nama,
      rk.predikat,
      rk.catatan,
      String(rk.total),
    ]);

    autoTable(doc, {
      startY: 43,
      head: [['No', 'NIS', 'Nama Siswa', 'Predikat Sikap', 'Catatan Observasi', 'Jml']],
      body,
      styles: { fontSize: 8, cellPadding: 2.4 },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: 255,
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        1: { cellWidth: 20 },
        5: { halign: 'center', cellWidth: 12 },
      },
    });

    const finalY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? 120) + 12;
    doc.setFontSize(9);
    doc.text(`Dicetak tanggal: ${formatIndonesianDate(todayIso())}`, 14, finalY);
    doc.text('Guru Mata Pelajaran,', 140, finalY);
    doc.setFont('helvetica', 'bold');
    doc.text(user.nama_lengkap, 140, finalY + 18);

    doc.save(`penilaian_sikap_${klsName}_${mplName}.pdf`);
  };

  return (
    <div>
      <div className="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold">
              Penilaian Sikap Siswa
            </h1>
            <p className="text-xs md:text-sm text-slate-300 mt-1">
              Menu terpisah untuk observasi karakter, predikat sikap, dan
              catatan pembinaan siswa
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenAkademik}
              className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold transition-colors"
            >
              Buka Nilai Akademik
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <FileText className="w-4 h-4" />
              <span>Cetak PDF (.pdf)</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Export Excel (.xlsx)</span>
            </button>
          </div>
        </div>
      </div>

      <div className="px-4 md:px-8 -mt-4 space-y-5">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-700">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isAdmin
                ? 'Mode Administrator: Dapat mengentri penilaian sikap untuk semua kelas & mata pelajaran.'
                : 'Dibatasi sesuai kelas & mata pelajaran pada Jadwal Mengajar Anda.'}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                isAdmin
                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                  : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
              }`}
            >
              {isAdmin ? 'Akses Penuh Admin' : 'Sesuai Jadwal Mengajar'}
            </span>
          </div>

          {!isAdmin && allowedKelas.length === 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-900/25 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
              Anda belum memiliki jadwal mengajar. Silakan entri jadwal Anda di menu{' '}
              <strong>Jadwal Mengajar Saya</strong> terlebih dahulu agar dapat menginput penilaian sikap.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Kelas
              </label>
              <select
                value={kelasId}
                onChange={(e) => setKelasId(Number(e.target.value))}
                disabled={allowedKelas.length === 0}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm disabled:opacity-50"
              >
                {allowedKelas.length === 0 ? (
                  <option value={0}>Tidak ada kelas terjadwal</option>
                ) : (
                  allowedKelas.map((k) => (
                    <option key={k.id} value={k.id}>
                      Kelas {k.nama_kelas}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Mata Pelajaran
              </label>
              <select
                value={mapelId}
                onChange={(e) => setMapelId(Number(e.target.value))}
                disabled={allowedMapel.length === 0}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm disabled:opacity-50"
              >
                {allowedMapel.length === 0 ? (
                  <option value={0}>Tidak ada mapel terjadwal</option>
                ) : (
                  allowedMapel.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nama_mapel}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6">
            <div className="mb-4">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                Observasi Sikap
              </span>
              <div className="flex items-center gap-2 mt-1.5">
                <Smile className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Form Penilaian Sikap Siswa
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pilih predikat karakter dan tambahkan catatan observasi bila
                diperlukan.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Aspek Sikap yang Dinilai
                  </label>
                  <input
                    type="text"
                    required
                    value={judul}
                    onChange={(e) => setJudul(e.target.value)}
                    placeholder="Misal: Disiplin & Kerja Sama"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                  />
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
                {siswaKelas.map((s, idx) => (
                  <div
                    key={s.id}
                    className="p-3.5 bg-white dark:bg-slate-800 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {idx + 1}. {s.nama_siswa}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-slate-400">
                          NIS {s.nis}
                        </div>
                      </div>
                      <select
                        value={sikapMap[s.id] ?? 'Baik'}
                        onChange={(e) =>
                          setSikapMap((prev) => ({
                            ...prev,
                            [s.id]: e.target.value as AttitudePredicate,
                          }))
                        }
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-xs font-semibold"
                      >
                        <option value="Sangat Baik">Sangat Baik</option>
                        <option value="Baik">Baik</option>
                        <option value="Cukup">Cukup</option>
                        <option value="Perlu Bimbingan">Perlu Bimbingan</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      value={catatanMap[s.id] ?? ''}
                      onChange={(e) =>
                        setCatatanMap((prev) => ({
                          ...prev,
                          [s.id]: e.target.value,
                        }))
                      }
                      placeholder="Catatan observasi sikap siswa (opsional)"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/30 text-xs"
                    />
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={!hasValidSchedule || siswaKelas.length === 0}
                className="w-full py-3.5 px-5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors"
              >
                Simpan Penilaian Sikap
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 space-y-5">
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3">
                Rekap Penilaian Sikap Siswa
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                    <tr>
                      <th className="py-2 pr-2">NIS</th>
                      <th className="py-2 pr-2">Nama Siswa</th>
                      <th className="py-2 pr-2">Predikat Terbaru</th>
                      <th className="py-2">Catatan Observasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {rekapSikap.map((rk) => (
                      <tr key={rk.nis}>
                        <td className="py-2.5 pr-2 font-mono-tabular text-slate-500">
                          {rk.nis}
                        </td>
                        <td className="py-2.5 pr-2 font-semibold text-slate-800 dark:text-slate-100">
                          {rk.nama}
                        </td>
                        <td className="py-2.5 pr-2 font-semibold text-emerald-700 dark:text-emerald-300">
                          {rk.predikat}
                        </td>
                        <td className="py-2.5 text-slate-500 dark:text-slate-400">
                          {rk.catatan}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                Riwayat Observasi Sikap ({riwayat.length})
              </h2>
              {riwayat.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">
                  Belum ada data penilaian sikap pada kelas dan mata pelajaran
                  ini.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {riwayat.slice(0, 25).map((rn) => {
                    const sis = db.siswa.find((x) => x.id === rn.siswa_id);
                    return (
                      <div
                        key={rn.id}
                        className="p-3 rounded-xl border border-slate-100 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-700/30 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                              {rn.predikat_sikap}
                            </span>
                            <span className="text-[11px] text-slate-400 font-mono-tabular">
                              {formatIndonesianDate(rn.tanggal)}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white mt-1">
                            {sis?.nama_siswa} &mdash; {rn.judul_penilaian}
                          </div>
                          {rn.catatan && (
                            <div className="text-[11px] text-slate-500 truncate">
                              {rn.catatan}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeletePenilaian(rn.id)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 shrink-0"
                          title="Hapus penilaian sikap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. MENU KATEGORI PENILAIAN (PROSENTASE PENILAIAN AKADEMIK TOTAL 100%)      */
/* -------------------------------------------------------------------------- */
interface KategoriPenilaianPageProps {
  configs: AssessmentWeightConfig[];
  onSaveConfigs: (next: AssessmentWeightConfig[]) => void;
  onOpenAkademik: () => void;
}

export const KategoriPenilaianPage: React.FC<KategoriPenilaianPageProps> = ({
  configs,
  onSaveConfigs,
  onOpenAkademik,
}) => {
  const [items, setItems] = useState<AssessmentWeightConfig[]>(() =>
    configs.length > 0 ? configs : createDefaultKategoriPenilaian()
  );

  useEffect(() => {
    if (configs.length > 0) setItems(configs);
  }, [configs]);

  const total =
    Math.round(
      items.reduce((acc, x) => acc + (Number(x.persentase) || 0), 0) * 100
    ) / 100;
  const isValidTotal = Math.abs(total - 100) <= 0.01;

  const updateField = (
    kode: AcademicAssessmentType,
    field: keyof AssessmentWeightConfig,
    val: string | number
  ) => {
    setItems((prev) =>
      prev.map((item) =>
        item.kode === kode ? { ...item, [field]: val } : item
      )
    );
  };

  const applyPreset = (f: number, s: number, p: number, a: number) => {
    const map: Record<AcademicAssessmentType, number> = {
      Formatif: f,
      Sumatif: s,
      PTS: p,
      SAS: a,
    };
    setItems((prev) =>
      prev.map((item) => ({ ...item, persentase: map[item.kode] }))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidTotal) return;
    onSaveConfigs(items);
  };

  const wMap = getWeightMap(items);

  return (
    <div>
      <div className="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold">
              Kategori Penilaian Akademik
            </h1>
            <p className="text-xs md:text-sm text-slate-300 mt-1">
              Atur persentase bobot Formatif, Sumatif, PTS, dan SAS agar
              berjumlah tepat 100%
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAkademik}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
          >
            Buka Penilaian Akademik &rarr;
          </button>
        </div>
      </div>

      <div className="px-4 md:px-8 -mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Pengaturan Prosentase Nilai Akademik
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Bobot otomatis dipakai untuk menghitung Nilai Akhir pada menu
                Penilaian Akademik, Export Excel, dan Cetak PDF.
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold tabular-nums ${
                isValidTotal
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                  : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
              }`}
            >
              Total: {total}%
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Preset Cepat:
            </span>
            {[
              [25, 25, 25, 25],
              [30, 20, 25, 25],
              [20, 30, 20, 30],
              [30, 30, 20, 20],
            ].map(([f, s, p, a]) => (
              <button
                key={`${f}-${s}-${p}-${a}`}
                type="button"
                onClick={() => applyPreset(f, s, p, a)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-xs font-mono-tabular hover:border-blue-500"
              >
                {f} / {s} / {p} / {a}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={item.kode}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-700/30 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
                >
                  <div className="sm:col-span-4 space-y-1">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${AKADEMIK_CONFIG[item.kode].badgeCls}`}
                    >
                      {item.kode}
                    </span>
                    <input
                      type="text"
                      required
                      value={item.nama}
                      onChange={(e) =>
                        updateField(item.kode, 'nama', e.target.value)
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-semibold"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Keterangan Komponen
                    </label>
                    <input
                      type="text"
                      value={item.keterangan}
                      onChange={(e) =>
                        updateField(item.kode, 'keterangan', e.target.value)
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Persentase (%)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={100}
                        required
                        value={item.persentase}
                        onChange={(e) =>
                          updateField(
                            item.kode,
                            'persentase',
                            Number(e.target.value)
                          )
                        }
                        className="w-full px-3 py-2 pr-8 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm font-mono-tabular font-bold text-right"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                        %
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {!isValidTotal && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 font-semibold">
                Total persentase wajib tepat 100% sebelum disimpan (saat ini{' '}
                {total}%).
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={!isValidTotal}
                className="flex-1 py-3 px-5 rounded-xl bg-[#1E293B] hover:bg-slate-800 disabled:opacity-40 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-semibold text-sm transition-colors"
              >
                Simpan Prosentase Kategori
              </button>
              <button
                type="button"
                onClick={() => {
                  const def = createDefaultKategoriPenilaian();
                  setItems(def);
                  onSaveConfigs(def);
                }}
                className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Default (25%)</span>
              </button>
            </div>
          </form>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 space-y-3 h-fit">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Rumus Nilai Akhir
          </h2>
          <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/40 text-xs text-blue-900 dark:text-blue-200 leading-relaxed space-y-2">
            <p className="font-semibold">Nilai Akhir Terbobot:</p>
            <p className="font-mono-tabular text-[11px] bg-white/80 dark:bg-slate-800/70 p-2 rounded-lg">
              Akhir = (Formatif &times; {wMap.Formatif}% + Sumatif &times;{' '}
              {wMap.Sumatif}% + PTS &times; {wMap.PTS}% + SAS &times;{' '}
              {wMap.SAS}%) / Total Bobot Terisi
            </p>
            <p>
              Ketika seluruh komponen nilai terisi, pembagi otomatis bernilai{' '}
              <strong>100%</strong>. Jika sebagian ujian belum berlangsung,
              sistem menormalkan sesuai bobot komponen yang sudah dinilai.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
