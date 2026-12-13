import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Monitor,
  Search,
  Users,
  X,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AppDatabase,
  PageRoute,
  StudentAttendanceCode,
  TeachingJournal,
  TeachingStatus,
  UserAccount,
} from '../types/app';
import {
  BULAN_ID,
  formatIndonesianDate,
  getIndonesianDayName,
  getInitials,
  todayIso,
} from '../data/seedData';

/* -------------------------------------------------------------------------- */
/* 1. PUSAT LAPORAN                                                           */
/* -------------------------------------------------------------------------- */
export const LaporanHubPage: React.FC<{
  onNavigate: (route: PageRoute) => void;
}> = ({ onNavigate }) => {
  const items: Array<{
    route: PageRoute;
    title: string;
    desc: string;
    icon: React.ReactNode;
    iconBg: string;
  }> = [
    {
      route: 'monitor_kelas',
      title: 'Monitor Kelas',
      desc: 'Status mengajar dan absen siswa per kelas',
      icon: <Monitor className="w-6 h-6" />,
      iconBg:
        'bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300',
    },
    {
      route: 'laporan_kehadiran',
      title: 'Kehadiranku',
      desc: 'Rekap absen saya per bulan',
      icon: <Calendar className="w-6 h-6" />,
      iconBg:
        'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-300',
    },
    {
      route: 'laporan_mengajar',
      title: 'Mengajar (Jurnal)',
      desc: 'Riwayat jurnal dan materi mengajar',
      icon: <BookOpen className="w-6 h-6" />,
      iconBg:
        'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300',
    },
    {
      route: 'laporan_siswa',
      title: 'Kehadiran Siswa',
      desc: 'Rekap presensi siswa per hari, per bulan & cetak PDF',
      icon: <Users className="w-6 h-6" />,
      iconBg:
        'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300',
    },
    {
      route: 'leger_penilaian',
      title: 'Leger Penilaian (Akademik & Sikap)',
      desc: 'Leger nilai kelas (Admin/Wali Kelas) & leger mapel guru (PDF/Excel)',
      icon: <FileSpreadsheet className="w-6 h-6" />,
      iconBg:
        'bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-300',
    },
  ];

  return (
    <div>
      <div className="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
        <h1 className="text-xl md:text-2xl font-bold">Laporan</h1>
        <p className="text-xs md:text-sm text-slate-300 mt-1">
          Pilih jenis laporan yang ingin dilihat
        </p>
      </div>

      <div className="px-4 md:px-8 -mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((it) => (
          <button
            key={it.route}
            type="button"
            onClick={() => onNavigate(it.route)}
            className="group text-left bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 p-5 flex items-center gap-4 transition-all"
          >
            <div
              className={`w-12 h-12 rounded-2xl ${it.iconBg} flex items-center justify-center shrink-0`}
            >
              {it.icon}
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-sm md:text-base font-bold text-slate-900 dark:text-white">
                {it.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {it.desc}
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-blue-500 transition-colors shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. MONITOR KELAS                                                           */
/* -------------------------------------------------------------------------- */
export const MonitorKelasPage: React.FC<{
  db: AppDatabase;
  onBack: () => void;
}> = ({ db, onBack }) => {
  const [tanggal, setTanggal] = useState(todayIso());
  const [kelasId, setKelasId] = useState(0);

  const hari = getIndonesianDayName(tanggal);
  const today = todayIso();
  const nowHm = new Date().toTimeString().slice(0, 5);

  const kelasFiltered =
    kelasId > 0 ? db.kelas.filter((k) => k.id === kelasId) : db.kelas;

  const jadwalRows = db.jadwal
    .filter((j) => j.hari === hari && (kelasId === 0 || j.kelas_id === kelasId))
    .sort((a, b) => a.jam_mulai.localeCompare(b.jam_mulai));

  const chips = {
    jadwal: jadwalRows.length,
    sudah: 0,
    belumDicek: 0,
    ijinTidak: 0,
    belumWaktunya: 0,
  };

  const getStatus = (jId: number, jamMulai: string) => {
    const jrn = db.jurnal.find(
      (jr) => jr.jadwal_id === jId && jr.tanggal === tanggal
    );
    if (jrn) {
      if (jrn.status_mengajar === 'Masuk') {
        chips.sudah++;
        return {
          label: 'Sudah mengajar',
          cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
          materi: jrn.materi,
        };
      }
      chips.ijinTidak++;
      return {
        label: jrn.status_mengajar,
        cls:
          jrn.status_mengajar === 'Ijin'
            ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
            : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
        materi: jrn.materi,
      };
    }
    if (tanggal > today || (tanggal === today && jamMulai > nowHm)) {
      chips.belumWaktunya++;
      return {
        label: 'Belum waktunya',
        cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
        materi: '',
      };
    }
    chips.belumDicek++;
    return {
      label: 'Belum dicek',
      cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
      materi: '',
    };
  };

  const enrichedByKelas: Record<
    number,
    Array<{
      id: number;
      jam: string;
      mapel: string;
      guru: string;
      materi: string;
      statusLabel: string;
      statusCls: string;
    }>
  > = {};

  jadwalRows.forEach((j) => {
    const st = getStatus(j.id, j.jam_mulai);
    const mapel = db.mapel.find((m) => m.id === j.mapel_id)?.nama_mapel || '';
    const guru =
      db.users.find((u) => u.id === j.guru_id)?.nama_lengkap || '';
    if (!enrichedByKelas[j.kelas_id]) enrichedByKelas[j.kelas_id] = [];
    enrichedByKelas[j.kelas_id].push({
      id: j.id,
      jam: `${j.jam_mulai} - ${j.jam_selesai}`,
      mapel,
      guru,
      materi: st.materi,
      statusLabel: st.label,
      statusCls: st.cls,
    });
  });

  return (
    <div>
      <div className="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Laporan</span>
        </button>
        <h1 className="text-xl md:text-2xl font-bold">Monitor Kelas</h1>
        <p className="text-xs md:text-sm text-slate-300 mt-1">
          {formatIndonesianDate(tanggal, true)}
        </p>
      </div>

      <div className="px-4 md:px-8 -mt-4 space-y-5">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Tanggal
            </label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Filter Kelas
            </label>
            <select
              value={kelasId}
              onChange={(e) => setKelasId(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"
            >
              <option value={0}>Semua kelas</option>
              {db.kelas.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama_kelas}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 p-3">
            <div className="text-lg font-bold tabular-nums">{chips.jadwal}</div>
            <div className="text-[11px] text-slate-500">Jadwal</div>
          </div>
          <div className="bg-emerald-50 dark:bg-emerald-900/25 rounded-2xl border border-emerald-100 dark:border-emerald-800/40 p-3">
            <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {chips.sudah}
            </div>
            <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
              Sudah
            </div>
          </div>
          <div className="bg-rose-50 dark:bg-rose-900/25 rounded-2xl border border-rose-100 dark:border-rose-800/40 p-3">
            <div className="text-lg font-bold text-rose-700 dark:text-rose-300 tabular-nums">
              {chips.belumDicek}
            </div>
            <div className="text-[11px] text-rose-700 dark:text-rose-300">
              Belum dicek
            </div>
          </div>
          <div className="bg-blue-50 dark:bg-blue-900/25 rounded-2xl border border-blue-100 dark:border-blue-800/40 p-3">
            <div className="text-lg font-bold text-blue-700 dark:text-blue-300 tabular-nums">
              {chips.ijinTidak}
            </div>
            <div className="text-[11px] text-blue-700 dark:text-blue-300">
              Ijin/Tidak masuk
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1 bg-amber-50 dark:bg-amber-900/25 rounded-2xl border border-amber-100 dark:border-amber-800/40 p-3">
            <div className="text-lg font-bold text-amber-700 dark:text-amber-300 tabular-nums">
              {chips.belumWaktunya}
            </div>
            <div className="text-[11px] text-amber-700 dark:text-amber-300">
              Belum waktunya
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {kelasFiltered.map((k) => {
            const list = enrichedByKelas[k.id] || [];
            const wali =
              db.users.find((u) => u.id === k.wali_kelas_id)?.nama_lengkap ||
              '-';
            return (
              <div
                key={k.id}
                className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden"
              >
                <div className="p-4 md:p-5 bg-slate-50 dark:bg-slate-700/40 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Kelas {k.nama_kelas}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Wali Kelas: {wali}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-slate-200 dark:bg-slate-600 text-slate-800 dark:text-slate-100 tabular-nums">
                    {list.length} Jadwal
                  </span>
                </div>

                {list.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Tidak ada jadwal pelajaran untuk kelas ini pada hari {hari}.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-700">
                    {list.map((it) => (
                      <div
                        key={it.id}
                        className="p-4 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                            {it.jam}
                          </div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white">
                            {it.mapel}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300">
                            {it.guru}
                          </div>
                          {it.materi && (
                            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 pt-1">
                              <BookOpen className="w-3.5 h-3.5 shrink-0 text-blue-500" />
                              <span className="truncate">{it.materi}</span>
                            </div>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${it.statusCls} whitespace-nowrap shrink-0`}
                        >
                          {it.statusLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. KEHADIRANKU                                                             */
/* -------------------------------------------------------------------------- */
export const LaporanKehadiranPage: React.FC<{
  db: AppDatabase;
  user: UserAccount;
  onBack: () => void;
}> = ({ db, user, onBack }) => {
  const now = new Date();
  const [bulan, setBulan] = useState(now.getMonth()); // 0-indexed
  const [tahun, setTahun] = useState(now.getFullYear());
  const [guruFilterId, setGuruFilterId] = useState<number>(user.id);

  const shiftMonth = (delta: number) => {
    const d = new Date(tahun, bulan + delta, 1);
    setBulan(d.getMonth());
    setTahun(d.getFullYear());
  };

  const namaBulanTahun = `${BULAN_ID[bulan]} ${tahun}`;
  const prefix = `${tahun}-${String(bulan + 1).padStart(2, '0')}`;
  const activeGuruId = user.role === 'admin' ? guruFilterId : user.id;

  const riwayat = db.absensiGuru
    .filter(
      (a) =>
        (activeGuruId === 0 || a.guru_id === activeGuruId) &&
        a.tanggal.startsWith(prefix)
    )
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const stats = { Masuk: 0, Ijin: 0, Sakit: 0, Alfa: 0, 'Dinas Luar': 0 };
  riwayat.forEach((r) => {
    if (r.status === 'Hadir') stats.Masuk++;
    else if (r.status in stats) stats[r.status as keyof typeof stats]++;
  });

  const handleExportPdf = () => {
    const isAllGuru = user.role === 'admin' && activeGuruId === 0;
    const targetUser = db.users.find((u) => u.id === activeGuruId) ?? user;

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(db.sekolah.nama_sekolah, 105, 16, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(db.sekolah.alamat, 105, 21, { align: 'center' });
    doc.line(14, 24, 196, 24);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('LAPORAN REKAPITULASI KEHADIRAN GURU', 105, 31, {
      align: 'center',
    });

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Periode: ${namaBulanTahun}`, 14, 38);
    doc.text(
      isAllGuru
        ? 'Guru / Pegawai: Semua Guru'
        : `Guru / Pegawai: ${targetUser.nama_lengkap} (${
            targetUser.nip || '-'
          })`,
      14,
      43
    );
    doc.text(
      `Ringkasan: Masuk ${stats.Masuk}  |  Ijin ${stats.Ijin}  |  Sakit ${stats.Sakit}  |  Alfa ${stats.Alfa}  |  Dinas Luar ${stats['Dinas Luar']}`,
      14,
      48
    );

    const head = isAllGuru
      ? [
          [
            'No',
            'Tanggal',
            'Nama Guru',
            'Jam Masuk',
            'Jam Pulang',
            'Status',
            'Keterangan',
          ],
        ]
      : [
          [
            'No',
            'Hari / Tanggal',
            'Jam Masuk',
            'Jam Pulang',
            'Status',
            'Keterangan',
          ],
        ];

    const body =
      riwayat.length === 0
        ? [
            isAllGuru
              ? [
                  '-',
                  '-',
                  `Belum ada data absensi pada ${namaBulanTahun}`,
                  '-',
                  '-',
                  '-',
                  '-',
                ]
              : [
                  '-',
                  `Belum ada data absensi pada ${namaBulanTahun}`,
                  '-',
                  '-',
                  '-',
                  '-',
                ],
          ]
        : riwayat.map((r, idx) => {
            const guruName =
              db.users.find((u) => u.id === r.guru_id)?.nama_lengkap || '-';
            if (isAllGuru) {
              return [
                String(idx + 1),
                formatIndonesianDate(r.tanggal),
                guruName,
                r.jam_masuk || '-',
                r.jam_pulang || '-',
                r.status,
                r.keterangan || '-',
              ];
            }
            return [
              String(idx + 1),
              formatIndonesianDate(r.tanggal, true),
              r.jam_masuk || '-',
              r.jam_pulang || '-',
              r.status,
              r.keterangan || '-',
            ];
          });

    autoTable(doc, {
      startY: 52,
      head,
      body,
      styles: { fontSize: 8.5, cellPadding: 2.3 },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: 255,
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 10 },
      },
    });

    const finalY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? 120) + 12;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Dicetak tanggal: ${formatIndonesianDate(todayIso())}`, 14, finalY);
    doc.text(
      isAllGuru ? 'Administrator,' : 'Guru / Pegawai,',
      140,
      finalY
    );
    doc.setFont('helvetica', 'bold');
    doc.text(isAllGuru ? user.nama_lengkap : targetUser.nama_lengkap, 140, finalY + 18);

    doc.save(`laporan_kehadiran_guru_${prefix}.pdf`);
  };

  const badgeCls = (st: string) =>
    st === 'Hadir'
      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
      : st === 'Sakit'
      ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
      : st === 'Alfa'
      ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
      : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300';

  return (
    <div>
      <div className="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Laporan</span>
        </button>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold">
              {user.role === 'admin' && activeGuruId === 0
                ? 'Kehadiran Guru'
                : 'Kehadiranku'}
            </h1>
            <p className="text-xs md:text-sm text-slate-300 mt-1">
              Rekapitulasi absensi per bulan
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Export PDF (.pdf)</span>
          </button>
        </div>
      </div>

      <div className="px-4 md:px-8 -mt-4 space-y-5">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 space-y-3">
          {user.role === 'admin' && (
            <div className="flex flex-wrap items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-700">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Filter Guru:
              </span>
              <select
                value={guruFilterId}
                onChange={(e) => setGuruFilterId(Number(e.target.value))}
                className="flex-1 min-w-[180px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
              >
                <option value={0}>Semua Guru</option>
                {db.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nama_lengkap} ({u.jabatan})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-semibold"
            >
              &lt; Sebelumnya
            </button>
            <div className="text-sm md:text-base font-bold">
              {namaBulanTahun}
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-semibold"
            >
              Berikutnya &gt;
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5 grid grid-cols-5 gap-2 text-center">
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/25">
            <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {stats.Masuk}
            </div>
            <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              Masuk
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-900/25">
            <div className="text-xl font-bold text-blue-700 dark:text-blue-300 tabular-nums">
              {stats.Ijin}
            </div>
            <div className="text-[11px] font-medium text-blue-700 dark:text-blue-300">
              Ijin
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/25">
            <div className="text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums">
              {stats.Sakit}
            </div>
            <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
              Sakit
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-900/25">
            <div className="text-xl font-bold text-red-700 dark:text-red-300 tabular-nums">
              {stats.Alfa}
            </div>
            <div className="text-[11px] font-medium text-red-700 dark:text-red-300">
              Alfa
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-900/25">
            <div className="text-xl font-bold text-blue-700 dark:text-blue-300 tabular-nums">
              {stats['Dinas Luar']}
            </div>
            <div className="text-[11px] font-medium text-blue-700 dark:text-blue-300 truncate">
              Dinas Luar
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold">Riwayat Absen</h2>
            <span className="text-xs text-slate-500 tabular-nums">
              Total {riwayat.length} data
            </span>
          </div>

          {riwayat.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
              Belum ada data absen pada {namaBulanTahun}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {riwayat.map((row) => {
                const tglNum = row.tanggal.slice(8, 10);
                const hariRow = getIndonesianDayName(row.tanggal).slice(0, 3);
                return (
                  <div
                    key={row.id}
                    className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-700 flex flex-col items-center justify-center shrink-0">
                        <span className="text-base font-bold leading-none tabular-nums">
                          {tglNum}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                          {hariRow}
                        </span>
                      </div>
                      <div className="min-w-0">
                        {activeGuruId === 0 && (
                          <div className="text-xs font-bold text-blue-600 dark:text-blue-400 truncate">
                            {db.users.find((u) => u.id === row.guru_id)
                              ?.nama_lengkap || '-'}
                          </div>
                        )}
                        <div className="text-xs font-semibold">
                          {formatIndonesianDate(row.tanggal)}
                        </div>
                        <div className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                          Masuk: {row.jam_masuk || '-'} &bull; Pulang:{' '}
                          {row.jam_pulang || '-'}
                        </div>
                        {row.keterangan && (
                          <p className="text-[11px] text-slate-500 mt-1 truncate">
                            {row.keterangan}
                          </p>
                        )}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${badgeCls(
                        row.status
                      )} whitespace-nowrap shrink-0`}
                    >
                      {row.status}
                    </span>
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

/* -------------------------------------------------------------------------- */
/* 4. LAPORAN MENGAJAR (JURNAL) + MODAL EDIT TERPADU                          */
/* -------------------------------------------------------------------------- */
export const LaporanMengajarPage: React.FC<{
  db: AppDatabase;
  user: UserAccount;
  onBack: () => void;
  onUpdateJurnalTerpadu: (payload: {
    jurnalId: number;
    statusMengajar: TeachingStatus;
    materi: string;
    catatan: string;
    absensiSiswa: Record<number, StudentAttendanceCode>;
  }) => void;
}> = ({ db, user, onBack, onUpdateJurnalTerpadu }) => {
  const now = new Date();
  const [bulan, setBulan] = useState(now.getMonth());
  const [tahun, setTahun] = useState(now.getFullYear());
  const [kelasId, setKelasId] = useState(0);
  const [editing, setEditing] = useState<TeachingJournal | null>(null);
  const [editStatus, setEditStatus] = useState<TeachingStatus>('Masuk');
  const [editMateri, setEditMateri] = useState('');
  const [editCatatan, setEditCatatan] = useState('');
  const [editAbsen, setEditAbsen] = useState<
    Record<number, StudentAttendanceCode>
  >({});

  const shiftMonth = (delta: number) => {
    const d = new Date(tahun, bulan + delta, 1);
    setBulan(d.getMonth());
    setTahun(d.getFullYear());
  };

  const namaBulanTahun = `${BULAN_ID[bulan]} ${tahun}`;
  const prefix = `${tahun}-${String(bulan + 1).padStart(2, '0')}`;

  const list = db.jurnal
    .filter((j) => {
      if (!j.tanggal.startsWith(prefix)) return false;
      if (user.role !== 'admin' && j.guru_id !== user.id) return false;
      if (kelasId > 0 && j.kelas_id !== kelasId) return false;
      return true;
    })
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const stats = { Masuk: 0, Ijin: 0, 'Tidak Masuk': 0 };
  let totalJp = 0;
  list.forEach((j) => {
    stats[j.status_mengajar]++;
    if (j.status_mengajar === 'Masuk') {
      const jd = db.jadwal.find((x) => x.id === j.jadwal_id);
      totalJp += jd?.jumlah_jp ?? 2;
    }
  });

  const openModal = (j: TeachingJournal) => {
    setEditing(j);
    setEditStatus(j.status_mengajar);
    setEditMateri(j.materi);
    setEditCatatan(j.catatan);
    const map: Record<number, StudentAttendanceCode> = {};
    db.siswa
      .filter((s) => s.kelas_id === j.kelas_id && s.status_aktif)
      .forEach((s) => {
        const rec = db.absensiSiswa.find(
          (ab) => ab.jurnal_id === j.id && ab.siswa_id === s.id
        );
        map[s.id] = rec?.status ?? 'H';
      });
    setEditAbsen(map);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    onUpdateJurnalTerpadu({
      jurnalId: editing.id,
      statusMengajar: editStatus,
      materi: editMateri.trim(),
      catatan: editCatatan.trim(),
      absensiSiswa: editAbsen,
    });
    setEditing(null);
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(db.sekolah.nama_sekolah, 148.5, 16, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(db.sekolah.alamat, 148.5, 21, { align: 'center' });
    doc.line(14, 24, 283, 24);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('LAPORAN JURNAL MENGAJAR GURU', 148.5, 31, {
      align: 'center',
    });

    const kelasLabel =
      kelasId > 0
        ? `Kelas ${db.kelas.find((k) => k.id === kelasId)?.nama_kelas ?? '-'}`
        : 'Semua Kelas';
    const guruLabel =
      user.role === 'admin' ? 'Semua Guru' : user.nama_lengkap;

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Periode: ${namaBulanTahun}   |   Filter Kelas: ${kelasLabel}   |   Guru: ${guruLabel}`,
      14,
      38
    );
    doc.text(
      `Ringkasan: Masuk ${stats.Masuk}  |  Ijin ${stats.Ijin}  |  Tidak Masuk ${stats['Tidak Masuk']}  |  Total Jam Mengajar: ${totalJp} JP`,
      14,
      43
    );

    const body =
      list.length === 0
        ? [
            [
              '-',
              '-',
              '-',
              '-',
              '-',
              `Belum ada riwayat jurnal mengajar pada ${namaBulanTahun}`,
              '-',
              '-',
              '-',
            ],
          ]
        : list.map((j, idx) => {
            const guru =
              db.users.find((u) => u.id === j.guru_id)?.nama_lengkap || '-';
            const kelas =
              db.kelas.find((k) => k.id === j.kelas_id)?.nama_kelas || '-';
            const mapel =
              db.mapel.find((m) => m.id === j.mapel_id)?.nama_mapel || '-';
            const jadwal = db.jadwal.find((x) => x.id === j.jadwal_id);
            const absRows = db.absensiSiswa.filter(
              (a) => a.jurnal_id === j.id
            );
            const cnt = { H: 0, I: 0, S: 0, T: 0, A: 0 };
            absRows.forEach((a) => cnt[a.status]++);
            const materiText = j.catatan
              ? `${j.materi}\n(${j.catatan})`
              : j.materi;

            return [
              String(idx + 1),
              formatIndonesianDate(j.tanggal),
              jadwal ? `${jadwal.jam_mulai}-${jadwal.jam_selesai}` : '-',
              guru,
              kelas,
              mapel,
              j.status_mengajar,
              materiText,
              `H:${cnt.H} I:${cnt.I} S:${cnt.S} T:${cnt.T} A:${cnt.A}`,
            ];
          });

    autoTable(doc, {
      startY: 47,
      head: [
        [
          'No',
          'Tanggal',
          'Jam',
          'Nama Guru',
          'Kelas',
          'Mata Pelajaran',
          'Status',
          'Materi & Catatan',
          'Presensi Siswa',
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
        4: { halign: 'center', cellWidth: 16 },
        8: { cellWidth: 34 },
      },
    });

    const finalY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? 120) + 12;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Dicetak tanggal: ${formatIndonesianDate(todayIso())}`, 14, finalY);
    doc.text(
      user.role === 'admin' ? 'Administrator,' : 'Guru Mata Pelajaran,',
      220,
      finalY
    );
    doc.setFont('helvetica', 'bold');
    doc.text(user.nama_lengkap, 220, finalY + 18);

    doc.save(`laporan_jurnal_mengajar_${prefix}.pdf`);
  };

  return (
    <div>
      <div className="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Laporan</span>
        </button>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold">Mengajar (Jurnal)</h1>
            <p className="text-xs md:text-sm text-slate-300 mt-1">
              Riwayat jurnal, materi mengajar, dan presensi siswa
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Export PDF (.pdf)</span>
          </button>
        </div>
      </div>

      <div className="px-4 md:px-8 -mt-4 space-y-5">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Filter Kelas:
            </span>
            <select
              value={kelasId}
              onChange={(e) => setKelasId(Number(e.target.value))}
              className="flex-1 min-w-[160px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
            >
              <option value={0}>Semua Kelas</option>
              {db.kelas.map((k) => (
                <option key={k.id} value={k.id}>
                  Kelas {k.nama_kelas}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-700">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold"
            >
              &lt; Sebelumnya
            </button>
            <div className="text-sm md:text-base font-bold">
              {namaBulanTahun}
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold"
            >
              Berikutnya &gt;
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5 grid grid-cols-3 gap-3 text-center">
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/25">
            <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {stats.Masuk}
            </div>
            <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
              Masuk
            </div>
          </div>
          <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-900/25">
            <div className="text-xl font-bold text-blue-700 dark:text-blue-300 tabular-nums">
              {stats.Ijin}
            </div>
            <div className="text-xs font-medium text-blue-700 dark:text-blue-300">
              Ijin
            </div>
          </div>
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/25">
            <div className="text-xl font-bold text-red-700 dark:text-red-300 tabular-nums">
              {stats['Tidak Masuk']}
            </div>
            <div className="text-xs font-medium text-red-700 dark:text-red-300">
              Tidak Masuk
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold">Riwayat Jurnal</h2>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              Total {totalJp} Jam Mengajar (JP)
            </span>
          </div>

          {list.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
              Belum ada riwayat jurnal mengajar pada {namaBulanTahun}.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {list.map((j) => {
                const mapel = db.mapel.find((m) => m.id === j.mapel_id);
                const kelas = db.kelas.find((k) => k.id === j.kelas_id);
                const jadwal = db.jadwal.find((x) => x.id === j.jadwal_id);
                const absRows = db.absensiSiswa.filter(
                  (a) => a.jurnal_id === j.id
                );
                const cnt = { H: 0, I: 0, S: 0, T: 0, A: 0 };
                absRows.forEach((a) => cnt[a.status]++);

                return (
                  <div
                    key={j.id}
                    className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold">
                            {mapel?.nama_mapel}
                          </h3>
                          <p className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                            Kelas {kelas?.nama_kelas} &bull;{' '}
                            {formatIndonesianDate(j.tanggal)} &bull;{' '}
                            {jadwal?.jam_mulai} - {jadwal?.jam_selesai}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                            j.status_mengajar === 'Masuk'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : j.status_mengajar === 'Ijin'
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                              : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                          }`}
                        >
                          {j.status_mengajar}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40">
                        <div className="text-xs font-semibold">{j.materi}</div>
                        {j.catatan && (
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {j.catatan}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                        <span className="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                          H - Hadir: {cnt.H}
                        </span>
                        <span className="px-2 py-1 rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                          I - Ijin: {cnt.I}
                        </span>
                        <span className="px-2 py-1 rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                          S - Sakit: {cnt.S}
                        </span>
                        <span className="px-2 py-1 rounded-lg bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                          T - Terlambat: {cnt.T}
                        </span>
                        <span className="px-2 py-1 rounded-lg bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
                          A - Alfa: {cnt.A}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-700 flex justify-end">
                      <button
                        type="button"
                        onClick={() => openModal(j)}
                        className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-xs font-semibold transition-colors"
                      >
                        Edit Jurnal &amp; Absen Siswa
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal Edit Terpadu */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-700 shadow-xl">
            <div className="p-5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">
                  {db.mapel.find((m) => m.id === editing.mapel_id)?.nama_mapel}{' '}
                  — Kelas{' '}
                  {db.kelas.find((k) => k.id === editing.kelas_id)?.nama_kelas}
                </h3>
                <p className="text-xs text-slate-500">
                  {formatIndonesianDate(editing.tanggal)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveEdit}
              className="overflow-y-auto p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Status Mengajar
                </label>
                <select
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(e.target.value as TeachingStatus)
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                >
                  <option value="Masuk">Masuk</option>
                  <option value="Ijin">Ijin</option>
                  <option value="Tidak Masuk">Tidak Masuk</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Materi Pembelajaran
                </label>
                <input
                  type="text"
                  required
                  value={editMateri}
                  onChange={(e) => setEditMateri(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Catatan
                </label>
                <textarea
                  rows={2}
                  value={editCatatan}
                  onChange={(e) => setEditCatatan(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                />
              </div>

              <div>
                <div className="text-xs font-bold mb-2">Absensi Siswa</div>
                <div className="divide-y divide-slate-100 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                  {db.siswa
                    .filter(
                      (s) => s.kelas_id === editing.kelas_id && s.status_aktif
                    )
                    .map((s, idx) => (
                      <div
                        key={s.id}
                        className="p-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-semibold">
                            {idx + 1}. {s.nama_siswa}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-slate-400">
                            NIS {s.nis}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {(['H', 'I', 'S', 'T', 'A'] as const).map((k) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() =>
                                setEditAbsen((p) => ({ ...p, [s.id]: k }))
                              }
                              className={`w-8 h-8 rounded-lg border text-xs font-bold ${
                                editAbsen[s.id] === k
                                  ? 'bg-blue-600 text-white border-blue-600'
                                  : 'border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {k}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#1E293B] dark:bg-blue-600 text-white text-xs font-semibold"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. KEHADIRAN SISWA (PER HARI, PER BULAN & EXPORT PDF)                      */
/* -------------------------------------------------------------------------- */
export const LaporanSiswaPage: React.FC<{
  db: AppDatabase;
  onBack: () => void;
}> = ({ db, onBack }) => {
  const [mode, setMode] = useState<'harian' | 'bulanan'>('harian');
  const [filterTanggal, setFilterTanggal] = useState(todayIso());
  const [filterBulan, setFilterBulan] = useState(todayIso().slice(0, 7));
  const [filterKelas, setFilterKelas] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  const qLower = searchQuery.trim().toLowerCase();

  const statusLabelMap: Record<StudentAttendanceCode, string> = {
    H: 'Hadir',
    I: 'Ijin',
    S: 'Sakit',
    T: 'Terlambat',
    A: 'Alfa',
  };

  const statusBadgeClsMap: Record<StudentAttendanceCode, string> = {
    H: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    I: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
    S: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    T: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
    A: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  };

  // Tanggal yang tersedia di jurnal untuk pintasan cepat mode Per Hari
  const recentDates = Array.from(new Set(db.jurnal.map((j) => j.tanggal)))
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 5);

  // Data Mode Per Hari
  const harianRows = db.absensiSiswa
    .map((a) => {
      const sis = db.siswa.find((s) => s.id === a.siswa_id);
      const jrn = db.jurnal.find((j) => j.id === a.jurnal_id);
      if (!sis || !jrn) return null;
      const kls = db.kelas.find((k) => k.id === sis.kelas_id);
      const mpl = db.mapel.find((m) => m.id === jrn.mapel_id);
      const jdw = db.jadwal.find((x) => x.id === jrn.jadwal_id);
      return {
        id: a.id,
        siswaId: sis.id,
        nis: sis.nis,
        namaSiswa: sis.nama_siswa,
        kelasId: sis.kelas_id,
        namaKelas: kls?.nama_kelas ?? '-',
        mapel: mpl?.nama_mapel ?? '-',
        jam: jdw ? `${jdw.jam_mulai}-${jdw.jam_selesai}` : '-',
        tanggal: jrn.tanggal,
        materi: jrn.materi,
        status: a.status,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .filter((r) => r.tanggal === filterTanggal)
    .filter((r) => (filterKelas > 0 ? r.kelasId === filterKelas : true))
    .filter((r) =>
      qLower
        ? r.namaSiswa.toLowerCase().includes(qLower) ||
          r.nis.toLowerCase().includes(qLower)
        : true
    )
    .sort((a, b) =>
      a.namaKelas === b.namaKelas
        ? a.namaSiswa.localeCompare(b.namaSiswa)
        : a.namaKelas.localeCompare(b.namaKelas)
    );

  const rekapHarian = { H: 0, I: 0, S: 0, T: 0, A: 0 };
  harianRows.forEach((r) => rekapHarian[r.status]++);

  // Data Mode Per Bulan
  const siswaFiltered = db.siswa
    .filter((s) => s.status_aktif)
    .filter((s) => (filterKelas > 0 ? s.kelas_id === filterKelas : true))
    .filter((s) =>
      qLower
        ? s.nama_siswa.toLowerCase().includes(qLower) ||
          s.nis.toLowerCase().includes(qLower)
        : true
    )
    .sort((a, b) => {
      const ka = db.kelas.find((k) => k.id === a.kelas_id)?.nama_kelas ?? '';
      const kb = db.kelas.find((k) => k.id === b.kelas_id)?.nama_kelas ?? '';
      return ka === kb
        ? a.nama_siswa.localeCompare(b.nama_siswa)
        : ka.localeCompare(kb);
    });

  const bulananRows = siswaFiltered.map((s) => {
    const klsName =
      db.kelas.find((k) => k.id === s.kelas_id)?.nama_kelas ?? '-';
    const recs = db.absensiSiswa.filter((a) => {
      if (a.siswa_id !== s.id) return false;
      const jrn = db.jurnal.find((j) => j.id === a.jurnal_id);
      return jrn ? jrn.tanggal.startsWith(filterBulan) : false;
    });
    const counts = { H: 0, I: 0, S: 0, T: 0, A: 0 };
    recs.forEach((r) => counts[r.status]++);
    const total = recs.length;
    const persen =
      total > 0 ? Math.round(((counts.H + counts.T) / total) * 1000) / 10 : 0;
    return {
      siswaId: s.id,
      nis: s.nis,
      namaSiswa: s.nama_siswa,
      namaKelas: klsName,
      ...counts,
      total,
      persen,
    };
  });

  const rekapBulanan = { H: 0, I: 0, S: 0, T: 0, A: 0, total: 0 };
  bulananRows.forEach((r) => {
    rekapBulanan.H += r.H;
    rekapBulanan.I += r.I;
    rekapBulanan.S += r.S;
    rekapBulanan.T += r.T;
    rekapBulanan.A += r.A;
    rekapBulanan.total += r.total;
  });

  const activeRekap = mode === 'harian' ? rekapHarian : rekapBulanan;

  const formatBulanLabel = (ym: string) => {
    const [yr, mo] = ym.split('-');
    const idx = Number(mo) - 1;
    if (!yr || Number.isNaN(idx) || idx < 0 || idx > 11) return ym;
    return `${BULAN_ID[idx]} ${yr}`;
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const klsLabel =
      filterKelas > 0
        ? `Kelas ${
            db.kelas.find((k) => k.id === filterKelas)?.nama_kelas ?? ''
          }`
        : 'Semua Kelas';

    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(db.sekolah.nama_sekolah, 105, 16, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(db.sekolah.alamat, 105, 21, { align: 'center' });
    doc.line(14, 24, 196, 24);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(
      mode === 'harian'
        ? 'LAPORAN KEHADIRAN SISWA HARIAN'
        : 'LAPORAN REKAPITULASI KEHADIRAN SISWA BULANAN',
      105,
      31,
      { align: 'center' }
    );

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(
      mode === 'harian'
        ? `Tanggal: ${formatIndonesianDate(filterTanggal, true)}   |   Filter: ${klsLabel}`
        : `Periode: ${formatBulanLabel(filterBulan)}   |   Filter: ${klsLabel}`,
      14,
      38
    );
    doc.text(
      `Ringkasan -> Hadir: ${activeRekap.H} | Ijin: ${activeRekap.I} | Sakit: ${activeRekap.S} | Terlambat: ${activeRekap.T} | Alfa: ${activeRekap.A}`,
      14,
      43
    );

    if (mode === 'harian') {
      autoTable(doc, {
        startY: 48,
        head: [['No', 'NIS', 'Nama Siswa', 'Kelas', 'Mata Pelajaran', 'Jam', 'Status']],
        body:
          harianRows.length > 0
            ? harianRows.map((r, i) => [
                String(i + 1),
                r.nis,
                r.namaSiswa,
                r.namaKelas,
                r.mapel,
                r.jam,
                statusLabelMap[r.status],
              ])
            : [['-', '-', 'Tidak ada data presensi pada tanggal ini', '-', '-', '-', '-']],
        styles: { fontSize: 8, cellPadding: 2.2 },
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: 255,
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 9 },
          1: { cellWidth: 20 },
          3: { halign: 'center', cellWidth: 16 },
          5: { halign: 'center', cellWidth: 22 },
          6: { halign: 'center', cellWidth: 20 },
        },
      });
    } else {
      autoTable(doc, {
        startY: 48,
        head: [['No', 'NIS', 'Nama Siswa', 'Kelas', 'H', 'I', 'S', 'T', 'A', 'Total', '% Hadir']],
        body:
          bulananRows.length > 0
            ? bulananRows.map((r, i) => [
                String(i + 1),
                r.nis,
                r.namaSiswa,
                r.namaKelas,
                String(r.H),
                String(r.I),
                String(r.S),
                String(r.T),
                String(r.A),
                String(r.total),
                `${r.persen}%`,
              ])
            : [['-', '-', 'Tidak ada data siswa', '-', '0', '0', '0', '0', '0', '0', '0%']],
        styles: { fontSize: 8, cellPadding: 2.2 },
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: 255,
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 9 },
          1: { cellWidth: 20 },
          3: { halign: 'center', cellWidth: 16 },
          4: { halign: 'right' },
          5: { halign: 'right' },
          6: { halign: 'right' },
          7: { halign: 'right' },
          8: { halign: 'right' },
          9: { halign: 'right' },
          10: { halign: 'right', fontStyle: 'bold' },
        },
      });
    }

    const finalY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? 120) + 12;
    doc.setFontSize(9);
    doc.text(`Dicetak pada: ${formatIndonesianDate(todayIso())}`, 14, finalY);
    doc.text('Mengetahui, Kepala Sekolah / Admin', 132, finalY);

    const fileSuffix = mode === 'harian' ? filterTanggal : filterBulan;
    doc.save(`kehadiran_siswa_${mode}_${fileSuffix}.pdf`);
  };

  return (
    <div>
      <div className="bg-[#1E293B] text-white px-4 md:px-8 pt-6 pb-8 md:rounded-b-3xl shadow-sm">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Laporan</span>
        </button>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold">Kehadiran Siswa</h1>
            <p className="text-xs md:text-sm text-slate-300 mt-1">
              Tampilan presensi siswa per hari dan rekap per bulan beserta ekspor PDF
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportPdf}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <FileText className="w-4 h-4" />
            <span>Export PDF (.pdf)</span>
          </button>
        </div>
      </div>

      <div className="px-4 md:px-8 -mt-4 space-y-5">
        {/* Filter & Toggle Mode */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-700">
              <button
                type="button"
                onClick={() => setMode('harian')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'harian'
                    ? 'bg-[#1E293B] dark:bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                Per Hari
              </button>
              <button
                type="button"
                onClick={() => setMode('bulanan')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'bulanan'
                    ? 'bg-[#1E293B] dark:bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                Per Bulan
              </button>
            </div>

            {mode === 'harian' && recentDates.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-slate-400">Tanggal tercatat:</span>
                {recentDates.map((tgl) => (
                  <button
                    key={tgl}
                    type="button"
                    onClick={() => setFilterTanggal(tgl)}
                    className={`px-2.5 py-1 rounded-lg font-mono-tabular font-semibold border transition-colors ${
                      filterTanggal === tgl
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 dark:bg-slate-700/50 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tgl}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            {mode === 'harian' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Pilih Tanggal
                </label>
                <input
                  type="date"
                  value={filterTanggal}
                  onChange={(e) => setFilterTanggal(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono-tabular"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Pilih Bulan &amp; Tahun
                </label>
                <input
                  type="month"
                  value={filterBulan}
                  onChange={(e) => setFilterBulan(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm font-mono-tabular"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Filter Kelas
              </label>
              <select
                value={filterKelas}
                onChange={(e) => setFilterKelas(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
              >
                <option value={0}>Semua Kelas</option>
                {db.kelas.map((k) => (
                  <option key={k.id} value={k.id}>
                    Kelas {k.nama_kelas}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Cari Siswa (Opsional)
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Nama atau NIS..."
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Kartu Ringkasan KPI */}
        <div className="grid grid-cols-5 gap-2.5 text-center tabular-nums">
          <div className="bg-white dark:bg-slate-800 p-3 rounded-2xl border border-emerald-200/70 dark:border-emerald-800/50 shadow-sm">
            <div className="text-lg md:text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {activeRekap.H}
            </div>
            <div className="text-[11px] font-medium text-slate-500">Hadir</div>
          </div>
          <div className="bg-white dark:bg-slate-800 p-3 rounded-2xl border border-blue-200/70 dark:border-blue-800/50 shadow-sm">
            <div className="text-lg md:text-xl font-bold text-blue-600 dark:text-blue-400">
              {activeRekap.I}
            </div>
            <div className="text-[11px] font-medium text-slate-500">Ijin</div>
          </div>
          <div className="bg-white dark:bg-slate-800 p-3 rounded-2xl border border-amber-200/70 dark:border-amber-800/50 shadow-sm">
            <div className="text-lg md:text-xl font-bold text-amber-600 dark:text-amber-400">
              {activeRekap.S}
            </div>
            <div className="text-[11px] font-medium text-slate-500">Sakit</div>
          </div>
          <div className="bg-white dark:bg-slate-800 p-3 rounded-2xl border border-orange-200/70 dark:border-orange-800/50 shadow-sm">
            <div className="text-lg md:text-xl font-bold text-orange-600 dark:text-orange-400">
              {activeRekap.T}
            </div>
            <div className="text-[11px] font-medium text-slate-500">Terlambat</div>
          </div>
          <div className="bg-white dark:bg-slate-800 p-3 rounded-2xl border border-red-200/70 dark:border-red-800/50 shadow-sm">
            <div className="text-lg md:text-xl font-bold text-red-600 dark:text-red-400">
              {activeRekap.A}
            </div>
            <div className="text-[11px] font-medium text-slate-500">Alfa</div>
          </div>
        </div>

        {/* Tabel Data */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-sm md:text-base font-bold text-slate-900 dark:text-white">
              {mode === 'harian'
                ? `Daftar Kehadiran Siswa — ${formatIndonesianDate(filterTanggal, true)}`
                : `Rekapitulasi Kehadiran Siswa — ${formatBulanLabel(filterBulan)}`}
            </h2>
            <span className="text-xs text-slate-500 font-mono-tabular">
              {mode === 'harian'
                ? `${harianRows.length} entri presensi`
                : `${bulananRows.length} siswa`}
            </span>
          </div>

          {mode === 'harian' ? (
            harianRows.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 space-y-2">
                <p>
                  Belum ada catatan absensi siswa pada tanggal{' '}
                  <strong>{formatIndonesianDate(filterTanggal, true)}</strong>.
                </p>
                <p className="text-slate-400">
                  Pilih tanggal tercatat di atas atau beralih ke tab{' '}
                  <strong>Per Bulan</strong>.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                    <tr>
                      <th className="py-2.5 pr-2">No</th>
                      <th className="py-2.5 pr-2">NIS</th>
                      <th className="py-2.5 pr-2">Nama Siswa</th>
                      <th className="py-2.5 px-2">Kelas</th>
                      <th className="py-2.5 px-2">Mata Pelajaran</th>
                      <th className="py-2.5 px-2">Jam</th>
                      <th className="py-2.5 pl-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {harianRows.map((r, idx) => (
                      <tr key={r.id}>
                        <td className="py-2.5 pr-2 font-mono-tabular text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 pr-2 font-mono-tabular text-slate-500">
                          {r.nis}
                        </td>
                        <td className="py-2.5 pr-2 font-semibold text-slate-900 dark:text-white">
                          {r.namaSiswa}
                        </td>
                        <td className="py-2.5 px-2">{r.namaKelas}</td>
                        <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300">
                          {r.mapel}
                        </td>
                        <td className="py-2.5 px-2 font-mono-tabular text-slate-500">
                          {r.jam}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              statusBadgeClsMap[r.status]
                            }`}
                          >
                            {statusLabelMap[r.status]}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : bulananRows.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Tidak ada siswa aktif yang sesuai dengan filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left tabular-nums">
                <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                  <tr>
                    <th className="py-2.5 pr-2">No</th>
                    <th className="py-2.5 pr-2">NIS</th>
                    <th className="py-2.5 pr-2">Nama Siswa</th>
                    <th className="py-2.5 px-2">Kelas</th>
                    <th className="py-2.5 px-2 text-right text-emerald-600">H</th>
                    <th className="py-2.5 px-2 text-right text-blue-600">I</th>
                    <th className="py-2.5 px-2 text-right text-amber-600">S</th>
                    <th className="py-2.5 px-2 text-right text-orange-600">T</th>
                    <th className="py-2.5 px-2 text-right text-red-600">A</th>
                    <th className="py-2.5 px-2 text-right">Total</th>
                    <th className="py-2.5 pl-2 text-right">% Hadir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {bulananRows.map((r, idx) => (
                    <tr key={r.siswaId}>
                      <td className="py-2.5 pr-2 font-mono-tabular text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 pr-2 font-mono-tabular text-slate-500">
                        {r.nis}
                      </td>
                      <td className="py-2.5 pr-2 font-semibold text-slate-900 dark:text-white">
                        {r.namaSiswa}
                      </td>
                      <td className="py-2.5 px-2">{r.namaKelas}</td>
                      <td className="py-2.5 px-2 text-right font-mono-tabular font-semibold text-emerald-600">
                        {r.H}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-tabular text-blue-600">
                        {r.I}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-tabular text-amber-600">
                        {r.S}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-tabular text-orange-600">
                        {r.T}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-tabular text-red-600">
                        {r.A}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-tabular font-semibold">
                        {r.total}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono-tabular font-bold text-blue-600 dark:text-blue-400">
                        {r.persen}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
