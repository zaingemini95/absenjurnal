import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ArrowLeft,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Search,
  ShieldCheck,
  Smile,
} from 'lucide-react';
import {
  AppDatabase,
  AttitudePredicate,
  Subject,
  UserAccount,
} from '../types/app';
import {
  calculateWeightedFinalScore,
  formatIndonesianDate,
  getWeightMap,
  todayIso,
} from '../data/seedData';

interface LegerPenilaianPageProps {
  db: AppDatabase;
  user: UserAccount;
  onBack: () => void;
  onOpenAkademik: () => void;
  onOpenSikap: () => void;
}

type LegerTab = 'akademik' | 'sikap';

const SIKAP_SCORE: Record<AttitudePredicate, number> = {
  'Sangat Baik': 4,
  Baik: 3,
  Cukup: 2,
  'Perlu Bimbingan': 1,
};

const SIKAP_SHORT: Record<AttitudePredicate, string> = {
  'Sangat Baik': 'SB',
  Baik: 'B',
  Cukup: 'C',
  'Perlu Bimbingan': 'PB',
};

function scoreToPredicate(avg: number | null): AttitudePredicate | '-' {
  if (avg === null) return '-';
  if (avg >= 3.5) return 'Sangat Baik';
  if (avg >= 2.5) return 'Baik';
  if (avg >= 1.5) return 'Cukup';
  return 'Perlu Bimbingan';
}

function getAcademicPredicate(score: number | null): string {
  if (score === null) return '-';
  if (score >= 90) return 'A (Sangat Baik)';
  if (score >= 80) return 'B (Baik)';
  if (score >= 70) return 'C (Cukup)';
  return 'D (Perlu Bimbingan)';
}

function getSikapBadgeCls(pred: AttitudePredicate | '-'): string {
  if (pred === 'Sangat Baik') {
    return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300';
  }
  if (pred === 'Baik') {
    return 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300';
  }
  if (pred === 'Cukup') {
    return 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300';
  }
  if (pred === 'Perlu Bimbingan') {
    return 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300';
  }
  return 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400';
}

export const LegerPenilaianPage: React.FC<LegerPenilaianPageProps> = ({
  db,
  user,
  onBack,
  onOpenAkademik,
  onOpenSikap,
}) => {
  const isAdmin = user.role === 'admin';
  const waliKelasIds = db.kelas
    .filter((k) => k.wali_kelas_id === user.id)
    .map((k) => k.id);
  const jadwalKelasIds = db.jadwal
    .filter((j) => j.guru_id === user.id)
    .map((j) => j.kelas_id);

  const allowedKelas = isAdmin
    ? db.kelas
    : db.kelas.filter(
        (k) => waliKelasIds.includes(k.id) || jadwalKelasIds.includes(k.id)
      );

  const [tab, setTab] = useState<LegerTab>('akademik');
  const [kelasId, setKelasId] = useState<number>(
    () => waliKelasIds[0] ?? allowedKelas[0]?.id ?? 0
  );
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (allowedKelas.length === 0) {
      if (kelasId !== 0) setKelasId(0);
      return;
    }
    if (!allowedKelas.some((k) => k.id === kelasId)) {
      setKelasId(waliKelasIds[0] ?? allowedKelas[0].id);
    }
  }, [allowedKelas.map((k) => k.id).join(','), kelasId]);

  const selectedKelas = allowedKelas.find((k) => k.id === kelasId) ?? null;
  const isWaliKelasOfSelected = Boolean(
    selectedKelas && selectedKelas.wali_kelas_id === user.id
  );
  const isFullClassAccess = isAdmin || isWaliKelasOfSelected;

  const teacherMapelsForClass: Subject[] = selectedKelas
    ? db.mapel.filter((m) =>
        db.jadwal.some(
          (j) =>
            j.guru_id === user.id &&
            j.kelas_id === selectedKelas.id &&
            j.mapel_id === m.id
        )
      )
    : [];

  const [selectedTeacherMapelId, setSelectedTeacherMapelId] = useState<number>(
    teacherMapelsForClass[0]?.id ?? 0
  );

  useEffect(() => {
    if (isFullClassAccess) return;
    if (teacherMapelsForClass.length === 0) {
      if (selectedTeacherMapelId !== 0) setSelectedTeacherMapelId(0);
      return;
    }
    if (!teacherMapelsForClass.some((m) => m.id === selectedTeacherMapelId)) {
      setSelectedTeacherMapelId(teacherMapelsForClass[0].id);
    }
  }, [
    isFullClassAccess,
    teacherMapelsForClass.map((m) => m.id).join(','),
    selectedTeacherMapelId,
  ]);

  const activeTeacherMapel =
    teacherMapelsForClass.find((m) => m.id === selectedTeacherMapelId) ??
    teacherMapelsForClass[0] ??
    null;

  const weights = getWeightMap(db.kategoriPenilaian);
  const waliUser = selectedKelas?.wali_kelas_id
    ? db.users.find((u) => u.id === selectedKelas.wali_kelas_id) ?? null
    : null;

  const qLower = searchQuery.trim().toLowerCase();
  const siswaKelas = selectedKelas
    ? db.siswa
        .filter((s) => s.kelas_id === selectedKelas.id && s.status_aktif)
        .filter((s) =>
          qLower
            ? s.nama_siswa.toLowerCase().includes(qLower) ||
              s.nis.toLowerCase().includes(qLower)
            : true
        )
        .sort((a, b) => a.nama_siswa.localeCompare(b.nama_siswa))
    : [];

  const avgList = (vals: number[]): number | null =>
    vals.length > 0
      ? Math.round((vals.reduce((acc, v) => acc + v, 0) / vals.length) * 10) /
        10
      : null;

  const mapelsInLeger = isFullClassAccess
    ? db.mapel
    : activeTeacherMapel
    ? [activeTeacherMapel]
    : [];

  // Data Leger Akademik (Mode Full Class: Admin & Wali Kelas)
  const fullAcademicRaw = siswaKelas.map((s) => {
    const perMapel: Record<number, number | null> = {};
    const validScores: number[] = [];
    mapelsInLeger.forEach((m) => {
      const rows = (db.penilaian ?? []).filter(
        (p) =>
          p.kategori === 'Akademik' &&
          p.kelas_id === (selectedKelas?.id ?? 0) &&
          p.mapel_id === m.id &&
          p.siswa_id === s.id &&
          p.nilai_angka !== null
      );
      const avgF = avgList(
        rows
          .filter((r) => r.jenis_penilaian === 'Formatif')
          .map((r) => Number(r.nilai_angka))
      );
      const avgS = avgList(
        rows
          .filter((r) => r.jenis_penilaian === 'Sumatif')
          .map((r) => Number(r.nilai_angka))
      );
      const avgPts = avgList(
        rows
          .filter((r) => r.jenis_penilaian === 'PTS')
          .map((r) => Number(r.nilai_angka))
      );
      const avgSas = avgList(
        rows
          .filter((r) => r.jenis_penilaian === 'SAS')
          .map((r) => Number(r.nilai_angka))
      );
      const akhir = calculateWeightedFinalScore(
        avgF,
        avgS,
        avgPts,
        avgSas,
        weights
      );
      perMapel[m.id] = akhir;
      if (akhir !== null) validScores.push(akhir);
    });
    const totalNilai =
      validScores.length > 0
        ? Math.round(validScores.reduce((a, b) => a + b, 0) * 10) / 10
        : null;
    const rataRata =
      validScores.length > 0
        ? Math.round((validScores.reduce((a, b) => a + b, 0) / validScores.length) * 10) /
          10
        : null;
    return {
      siswa: s,
      perMapel,
      totalNilai,
      rataRata,
    };
  });

  const sortedAverages = Array.from(
    new Set(
      fullAcademicRaw
        .map((r) => r.rataRata)
        .filter((v): v is number => v !== null)
    )
  ).sort((a, b) => b - a);

  const fullAcademicRows = fullAcademicRaw.map((r) => ({
    ...r,
    peringkat:
      r.rataRata !== null ? sortedAverages.indexOf(r.rataRata) + 1 : null,
  }));

  const fullClassMapelAvg: Record<number, number | null> = {};
  mapelsInLeger.forEach((m) => {
    const vals = fullAcademicRows
      .map((r) => r.perMapel[m.id])
      .filter((v): v is number => v !== null);
    fullClassMapelAvg[m.id] = avgList(vals);
  });
  const overallClassAvg = avgList(
    fullAcademicRows
      .map((r) => r.rataRata)
      .filter((v): v is number => v !== null)
  );

  // Data Leger Akademik (Mode Guru Mapel: Mapel Sendiri)
  const teacherAcademicRows = siswaKelas.map((s) => {
    const mId = activeTeacherMapel?.id ?? 0;
    const rows = (db.penilaian ?? []).filter(
      (p) =>
        p.kategori === 'Akademik' &&
        p.kelas_id === (selectedKelas?.id ?? 0) &&
        p.mapel_id === mId &&
        p.siswa_id === s.id &&
        p.guru_id === user.id &&
        p.nilai_angka !== null
    );
    const avgF = avgList(
      rows
        .filter((r) => r.jenis_penilaian === 'Formatif')
        .map((r) => Number(r.nilai_angka))
    );
    const avgS = avgList(
      rows
        .filter((r) => r.jenis_penilaian === 'Sumatif')
        .map((r) => Number(r.nilai_angka))
    );
    const avgPts = avgList(
      rows
        .filter((r) => r.jenis_penilaian === 'PTS')
        .map((r) => Number(r.nilai_angka))
    );
    const avgSas = avgList(
      rows
        .filter((r) => r.jenis_penilaian === 'SAS')
        .map((r) => Number(r.nilai_angka))
    );
    const akhir = calculateWeightedFinalScore(
      avgF,
      avgS,
      avgPts,
      avgSas,
      weights
    );
    return {
      siswa: s,
      avgF,
      avgS,
      avgPts,
      avgSas,
      akhir,
      predikat: getAcademicPredicate(akhir),
    };
  });

  const teacherAvgF = avgList(
    teacherAcademicRows
      .map((r) => r.avgF)
      .filter((v): v is number => v !== null)
  );
  const teacherAvgS = avgList(
    teacherAcademicRows
      .map((r) => r.avgS)
      .filter((v): v is number => v !== null)
  );
  const teacherAvgPts = avgList(
    teacherAcademicRows
      .map((r) => r.avgPts)
      .filter((v): v is number => v !== null)
  );
  const teacherAvgSas = avgList(
    teacherAcademicRows
      .map((r) => r.avgSas)
      .filter((v): v is number => v !== null)
  );
  const teacherAvgAkhir = avgList(
    teacherAcademicRows
      .map((r) => r.akhir)
      .filter((v): v is number => v !== null)
  );

  // Data Leger Sikap (Full Class vs Guru Mapel)
  const fullSikapRows = siswaKelas.map((s) => {
    const perMapel: Record<number, AttitudePredicate | '-'> = {};
    const scores: number[] = [];
    mapelsInLeger.forEach((m) => {
      const rows = (db.penilaian ?? [])
        .filter(
          (p) =>
            p.kategori === 'Sikap' &&
            p.kelas_id === (selectedKelas?.id ?? 0) &&
            p.mapel_id === m.id &&
            p.siswa_id === s.id &&
            p.predikat_sikap !== null
        )
        .sort((a, b) =>
          b.tanggal === a.tanggal
            ? b.id - a.id
            : b.tanggal.localeCompare(a.tanggal)
        );
      const latest = rows[0]?.predikat_sikap ?? null;
      perMapel[m.id] = latest ?? '-';
      if (latest) scores.push(SIKAP_SCORE[latest]);
    });
    const allStudentSikap = (db.penilaian ?? [])
      .filter(
        (p) =>
          p.kategori === 'Sikap' &&
          p.kelas_id === (selectedKelas?.id ?? 0) &&
          p.siswa_id === s.id &&
          p.predikat_sikap !== null
      )
      .sort((a, b) =>
        b.tanggal === a.tanggal
          ? b.id - a.id
          : b.tanggal.localeCompare(a.tanggal)
      );
    const avgScore =
      scores.length > 0
        ? scores.reduce((a, b) => a + b, 0) / scores.length
        : null;
    const latestWithNote = allStudentSikap.find((r) => r.catatan.trim() !== '');
    return {
      siswa: s,
      perMapel,
      predikatAkhir: scoreToPredicate(avgScore),
      totalObs: allStudentSikap.length,
      catatanTerbaru: latestWithNote?.catatan || allStudentSikap[0]?.catatan || '-',
    };
  });

  const teacherSikapRows = siswaKelas.map((s) => {
    const mId = activeTeacherMapel?.id ?? 0;
    const rows = (db.penilaian ?? [])
      .filter(
        (p) =>
          p.kategori === 'Sikap' &&
          p.kelas_id === (selectedKelas?.id ?? 0) &&
          p.mapel_id === mId &&
          p.siswa_id === s.id &&
          p.guru_id === user.id
      )
      .sort((a, b) =>
        b.tanggal === a.tanggal
          ? b.id - a.id
          : b.tanggal.localeCompare(a.tanggal)
      );
    const latest = rows[0];
    return {
      siswa: s,
      predikat: (latest?.predikat_sikap ?? '-') as AttitudePredicate | '-',
      aspek: latest?.judul_penilaian || '-',
      tanggal: latest?.tanggal || '-',
      totalObs: rows.length,
      catatan: latest?.catatan || '-',
    };
  });

  const kelasNama = selectedKelas?.nama_kelas ?? 'Kelas';
  const waliNama = waliUser?.nama_lengkap ?? 'Belum ditentukan';
  const scopeTitle = isAdmin
    ? 'Administrator (Akses Leger Penuh)'
    : isWaliKelasOfSelected
    ? `Wali Kelas ${kelasNama} (Akses Leger Penuh)`
    : `Guru Mapel: ${activeTeacherMapel?.nama_mapel ?? '-'}`;

  const handleExportExcel = () => {
    if (!selectedKelas) return;
    const wb = XLSX.utils.book_new();

    if (tab === 'akademik') {
      if (isFullClassAccess) {
        const rows = fullAcademicRows.map((r, i) => {
          const obj: Record<string, string | number> = {
            No: i + 1,
            NIS: r.siswa.nis,
            'Nama Siswa': r.siswa.nama_siswa,
          };
          mapelsInLeger.forEach((m) => {
            obj[`${m.kode_mapel} (${m.nama_mapel})`] = r.perMapel[m.id] ?? '-';
          });
          obj['Jumlah Nilai'] = r.totalNilai ?? '-';
          obj['Rata-Rata'] = r.rataRata ?? '-';
          obj.Peringkat = r.peringkat ?? '-';
          return obj;
        });
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = [
          { wch: 5 },
          { wch: 12 },
          { wch: 26 },
          ...mapelsInLeger.map(() => ({ wch: 16 })),
          { wch: 13 },
          { wch: 12 },
          { wch: 11 },
        ];
        XLSX.utils.book_append_sheet(wb, ws, 'Leger Akademik');
        XLSX.writeFile(wb, `leger_akademik_${kelasNama}.xlsx`);
      } else {
        const mplName = activeTeacherMapel?.nama_mapel ?? 'Mapel';
        const rows = teacherAcademicRows.map((r, i) => ({
          No: i + 1,
          NIS: r.siswa.nis,
          'Nama Siswa': r.siswa.nama_siswa,
          Kelas: kelasNama,
          'Mata Pelajaran': mplName,
          [`Formatif (${weights.Formatif}%)`]: r.avgF ?? '-',
          [`Sumatif (${weights.Sumatif}%)`]: r.avgS ?? '-',
          [`PTS (${weights.PTS}%)`]: r.avgPts ?? '-',
          [`SAS (${weights.SAS}%)`]: r.avgSas ?? '-',
          'Nilai Akhir': r.akhir ?? '-',
          Predikat: r.predikat,
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = [
          { wch: 5 },
          { wch: 12 },
          { wch: 26 },
          { wch: 10 },
          { wch: 22 },
          { wch: 14 },
          { wch: 14 },
          { wch: 12 },
          { wch: 12 },
          { wch: 12 },
          { wch: 20 },
        ];
        XLSX.utils.book_append_sheet(wb, ws, 'Leger Akademik Mapel');
        XLSX.writeFile(wb, `leger_akademik_${kelasNama}_${mplName}.xlsx`);
      }
      return;
    }

    // Export Excel Leger Sikap
    if (isFullClassAccess) {
      const rows = fullSikapRows.map((r, i) => {
        const obj: Record<string, string | number> = {
          No: i + 1,
          NIS: r.siswa.nis,
          'Nama Siswa': r.siswa.nama_siswa,
        };
        mapelsInLeger.forEach((m) => {
          obj[m.kode_mapel] = r.perMapel[m.id];
        });
        obj['Predikat Akhir Sikap'] = r.predikatAkhir;
        obj['Jml Observasi'] = r.totalObs;
        obj['Catatan Terbaru'] = r.catatanTerbaru;
        return obj;
      });
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [
        { wch: 5 },
        { wch: 12 },
        { wch: 26 },
        ...mapelsInLeger.map(() => ({ wch: 16 })),
        { wch: 20 },
        { wch: 13 },
        { wch: 36 },
      ];
      XLSX.utils.book_append_sheet(wb, ws, 'Leger Sikap');
      XLSX.writeFile(wb, `leger_sikap_${kelasNama}.xlsx`);
    } else {
      const mplName = activeTeacherMapel?.nama_mapel ?? 'Mapel';
      const rows = teacherSikapRows.map((r, i) => ({
        No: i + 1,
        NIS: r.siswa.nis,
        'Nama Siswa': r.siswa.nama_siswa,
        Kelas: kelasNama,
        'Mata Pelajaran': mplName,
        'Predikat Sikap': r.predikat,
        'Aspek Sikap': r.aspek,
        Tanggal: r.tanggal,
        'Jml Observasi': r.totalObs,
        'Catatan Observasi': r.catatan,
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [
        { wch: 5 },
        { wch: 12 },
        { wch: 26 },
        { wch: 10 },
        { wch: 22 },
        { wch: 18 },
        { wch: 26 },
        { wch: 13 },
        { wch: 14 },
        { wch: 36 },
      ];
      XLSX.utils.book_append_sheet(wb, ws, 'Leger Sikap Mapel');
      XLSX.writeFile(wb, `leger_sikap_${kelasNama}_${mplName}.xlsx`);
    }
  };

  const handleExportPdf = () => {
    if (!selectedKelas) return;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(db.sekolah.nama_sekolah, 148.5, 14, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(db.sekolah.alamat, 148.5, 19, { align: 'center' });
    doc.line(14, 22, 283, 22);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(
      tab === 'akademik'
        ? 'LEGER PENILAIAN AKADEMIK SISWA'
        : 'LEGER PENILAIAN SIKAP SISWA',
      148.5,
      29,
      { align: 'center' }
    );

    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Kelas: ${kelasNama}   |   Wali Kelas: ${waliNama}   |   Akses: ${scopeTitle}`,
      14,
      35
    );
    if (tab === 'akademik') {
      doc.text(
        `Bobot Penilaian: Formatif ${weights.Formatif}% | Sumatif ${weights.Sumatif}% | PTS ${weights.PTS}% | SAS ${weights.SAS}%`,
        14,
        40
      );
    } else {
      doc.text(
        'Keterangan Predikat: SB = Sangat Baik, B = Baik, C = Cukup, PB = Perlu Bimbingan',
        14,
        40
      );
    }

    if (tab === 'akademik') {
      if (isFullClassAccess) {
        const head = [
          [
            'No',
            'NIS',
            'Nama Siswa',
            ...mapelsInLeger.map((m) => m.kode_mapel),
            'Jumlah',
            'Rata2',
            'Rank',
          ],
        ];
        const body = fullAcademicRows.map((r, i) => [
          String(i + 1),
          r.siswa.nis,
          r.siswa.nama_siswa,
          ...mapelsInLeger.map((m) =>
            r.perMapel[m.id] !== null ? String(r.perMapel[m.id]) : '-'
          ),
          r.totalNilai !== null ? String(r.totalNilai) : '-',
          r.rataRata !== null ? String(r.rataRata) : '-',
          r.peringkat !== null ? String(r.peringkat) : '-',
        ]);
        const foot = [
          [
            '',
            '',
            'Rata-Rata Kelas',
            ...mapelsInLeger.map((m) =>
              fullClassMapelAvg[m.id] !== null
                ? String(fullClassMapelAvg[m.id])
                : '-'
            ),
            '-',
            overallClassAvg !== null ? String(overallClassAvg) : '-',
            '-',
          ],
        ];
        autoTable(doc, {
          startY: 44,
          head,
          body,
          foot,
          styles: { fontSize: 7.5, cellPadding: 2 },
          headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
          footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
        });
      } else {
        autoTable(doc, {
          startY: 44,
          head: [
            [
              'No',
              'NIS',
              'Nama Siswa',
              `Formatif (${weights.Formatif}%)`,
              `Sumatif (${weights.Sumatif}%)`,
              `PTS (${weights.PTS}%)`,
              `SAS (${weights.SAS}%)`,
              'Nilai Akhir',
              'Predikat',
            ],
          ],
          body: teacherAcademicRows.map((r, i) => [
            String(i + 1),
            r.siswa.nis,
            r.siswa.nama_siswa,
            r.avgF !== null ? String(r.avgF) : '-',
            r.avgS !== null ? String(r.avgS) : '-',
            r.avgPts !== null ? String(r.avgPts) : '-',
            r.avgSas !== null ? String(r.avgSas) : '-',
            r.akhir !== null ? String(r.akhir) : '-',
            r.predikat,
          ]),
          foot: [
            [
              '',
              '',
              'Rata-Rata Kelas',
              teacherAvgF !== null ? String(teacherAvgF) : '-',
              teacherAvgS !== null ? String(teacherAvgS) : '-',
              teacherAvgPts !== null ? String(teacherAvgPts) : '-',
              teacherAvgSas !== null ? String(teacherAvgSas) : '-',
              teacherAvgAkhir !== null ? String(teacherAvgAkhir) : '-',
              '-',
            ],
          ],
          styles: { fontSize: 8, cellPadding: 2.2 },
          headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
          footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
        });
      }
    } else if (isFullClassAccess) {
      autoTable(doc, {
        startY: 44,
        head: [
          [
            'No',
            'NIS',
            'Nama Siswa',
            ...mapelsInLeger.map((m) => m.kode_mapel),
            'Predikat Akhir',
            'Obs',
            'Catatan Terbaru',
          ],
        ],
        body: fullSikapRows.map((r, i) => [
          String(i + 1),
          r.siswa.nis,
          r.siswa.nama_siswa,
          ...mapelsInLeger.map((m) =>
            r.perMapel[m.id] === '-'
              ? '-'
              : SIKAP_SHORT[r.perMapel[m.id] as AttitudePredicate]
          ),
          r.predikatAkhir,
          String(r.totalObs),
          r.catatanTerbaru,
        ]),
        styles: { fontSize: 7.5, cellPadding: 2 },
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
      });
    } else {
      autoTable(doc, {
        startY: 44,
        head: [
          [
            'No',
            'NIS',
            'Nama Siswa',
            'Predikat Sikap',
            'Aspek Sikap',
            'Tanggal',
            'Obs',
            'Catatan Observasi',
          ],
        ],
        body: teacherSikapRows.map((r, i) => [
          String(i + 1),
          r.siswa.nis,
          r.siswa.nama_siswa,
          r.predikat,
          r.aspek,
          r.tanggal,
          String(r.totalObs),
          r.catatan,
        ]),
        styles: { fontSize: 8, cellPadding: 2.2 },
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
      });
    }

    const finalY = Math.min(
      178,
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? 120) + 10
    );
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`Dicetak tanggal: ${formatIndonesianDate(todayIso())}`, 14, finalY);
    doc.text(
      isFullClassAccess ? `Wali Kelas ${kelasNama},` : 'Guru Mata Pelajaran,',
      215,
      finalY
    );
    doc.setFont('helvetica', 'bold');
    doc.text(
      isFullClassAccess ? (isAdmin ? waliNama : user.nama_lengkap) : user.nama_lengkap,
      215,
      finalY + 15
    );

    const fileSuffix = isFullClassAccess
      ? kelasNama
      : `${kelasNama}_${activeTeacherMapel?.nama_mapel ?? 'Mapel'}`;
    doc.save(`leger_${tab}_${fileSuffix}.pdf`);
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
          <span>Kembali ke Pusat Laporan</span>
        </button>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold">
              Leger Penilaian Akademik &amp; Sikap
            </h1>
            <p className="text-xs md:text-sm text-slate-300 mt-1">
              Rekap leger nilai kelas untuk Administrator &amp; Wali Kelas, serta leger mapel pribadi untuk Guru
            </p>
          </div>
          {selectedKelas && (isFullClassAccess || activeTeacherMapel) && (
            <div className="flex flex-wrap gap-2">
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
          )}
        </div>
      </div>

      <div className="px-4 md:px-8 -mt-4 space-y-5">
        {/* Info Hak Akses */}
        <div
          className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isFullClassAccess
              ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800/50 text-emerald-900 dark:text-emerald-100'
              : 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800/50 text-blue-900 dark:text-blue-100'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isFullClassAccess
                  ? 'bg-emerald-100 dark:bg-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                  : 'bg-blue-100 dark:bg-blue-800/60 text-blue-700 dark:text-blue-300'
              }`}
            >
              {isFullClassAccess ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>
            <div>
              <p className="text-xs font-bold">
                {isAdmin
                  ? 'Hak Akses Administrator: Leger Penuh Semua Kelas & Semua Mapel'
                  : isWaliKelasOfSelected
                  ? `Hak Akses Wali Kelas ${kelasNama}: Leger Penuh Semua Mapel Kelas Ini`
                  : 'Hak Akses Guru Mata Pelajaran: Hanya Leger Mapel Sendiri'}
              </p>
              <p className="text-[11px] opacity-85 mt-0.5">
                {isFullClassAccess
                  ? 'Anda dapat melihat seluruh mata pelajaran pada kelas terpilih, peringkat kelas, dan mencetak leger PDF/Excel lengkap.'
                  : 'Leger penuh semua mata pelajaran hanya dapat diakses oleh Administrator dan Wali Kelas. Pada kelas ini Anda hanya dapat melihat dan mencetak leger mata pelajaran yang Anda ampu.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAkademik}
              className="px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white"
            >
              Input Nilai Akademik
            </button>
            <button
              type="button"
              onClick={onOpenSikap}
              className="px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white"
            >
              Input Nilai Sikap
            </button>
          </div>
        </div>

        {/* Filter & Tabs */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-4 md:p-5 space-y-4">
          <div className="flex flex-wrap gap-2 border-b border-slate-100 dark:border-slate-700 pb-3">
            <button
              type="button"
              onClick={() => setTab('akademik')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors ${
                tab === 'akademik'
                  ? 'bg-[#1E293B] dark:bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
              }`}
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>Leger Akademik</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('sikap')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors ${
                tab === 'sikap'
                  ? 'bg-[#1E293B] dark:bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
              }`}
            >
              <Smile className="w-4 h-4" />
              <span>Leger Sikap</span>
            </button>
          </div>

          {allowedKelas.length === 0 ? (
            <div className="p-6 text-center rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700">
              <FileSpreadsheet className="w-10 h-10 mx-auto text-slate-400 mb-2" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Belum Ada Kelas yang Dapat Diakses
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Anda belum ditetapkan sebagai Wali Kelas maupun memiliki jadwal mengajar. Silakan lengkapi jadwal mengajar Anda terlebih dahulu.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Pilih Kelas
                </label>
                <select
                  value={kelasId}
                  onChange={(e) => setKelasId(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"
                >
                  {allowedKelas.map((k) => {
                    const isWali = k.wali_kelas_id === user.id;
                    return (
                      <option key={k.id} value={k.id}>
                        {k.nama_kelas}
                        {isWali ? ' (Wali Kelas — Leger Penuh)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {!isFullClassAccess ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Mata Pelajaran Saya
                  </label>
                  <select
                    value={selectedTeacherMapelId}
                    onChange={(e) =>
                      setSelectedTeacherMapelId(Number(e.target.value))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"
                  >
                    {teacherMapelsForClass.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nama_mapel} ({m.kode_mapel})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="flex flex-col justify-end">
                  <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600 text-xs text-slate-600 dark:text-slate-300">
                    Wali Kelas:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {waliNama}
                    </strong>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Cari Siswa (Nama / NIS)
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ketik nama atau NIS..."
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/50 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Tabel Leger */}
        {selectedKelas && (isFullClassAccess || activeTeacherMapel) && (
          <section className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm md:text-base font-bold text-slate-900 dark:text-white">
                  {tab === 'akademik'
                    ? `Leger Penilaian Akademik — ${kelasNama}`
                    : `Leger Penilaian Sikap — ${kelasNama}`}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tab === 'akademik'
                    ? `Bobot Aktif: Formatif ${weights.Formatif}% + Sumatif ${weights.Sumatif}% + PTS ${weights.PTS}% + SAS ${weights.SAS}%`
                    : 'SB = Sangat Baik, B = Baik, C = Cukup, PB = Perlu Bimbingan'}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 tabular-nums">
                {siswaKelas.length} Siswa
              </span>
            </div>

            {siswaKelas.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                Tidak ada data siswa yang sesuai pada kelas ini.
              </p>
            ) : tab === 'akademik' ? (
              isFullClassAccess ? (
                <div className="space-y-4">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                          <th className="py-2.5 px-2 text-center">No</th>
                          <th className="py-2.5 px-2 text-left">NIS</th>
                          <th className="py-2.5 px-2 text-left min-w-[160px]">
                            Nama Siswa
                          </th>
                          {mapelsInLeger.map((m) => (
                            <th
                              key={m.id}
                              title={m.nama_mapel}
                              className="py-2.5 px-2 text-right whitespace-nowrap"
                            >
                              {m.kode_mapel}
                            </th>
                          ))}
                          <th className="py-2.5 px-2 text-right">Jumlah</th>
                          <th className="py-2.5 px-2 text-right">Rata-Rata</th>
                          <th className="py-2.5 px-2 text-center">Peringkat</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
                        {fullAcademicRows.map((r, i) => (
                          <tr
                            key={r.siswa.id}
                            className="hover:bg-slate-50 dark:hover:bg-slate-700/30"
                          >
                            <td className="py-2.5 px-2 text-center text-slate-400 tabular-nums">
                              {i + 1}
                            </td>
                            <td className="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-300">
                              {r.siswa.nis}
                            </td>
                            <td className="py-2.5 px-2 font-semibold text-slate-800 dark:text-slate-100">
                              {r.siswa.nama_siswa}
                            </td>
                            {mapelsInLeger.map((m) => (
                              <td
                                key={m.id}
                                className="py-2.5 px-2 text-right tabular-nums text-slate-700 dark:text-slate-200"
                              >
                                {r.perMapel[m.id] !== null
                                  ? r.perMapel[m.id]
                                  : '-'}
                              </td>
                            ))}
                            <td className="py-2.5 px-2 text-right font-semibold tabular-nums">
                              {r.totalNilai !== null ? r.totalNilai : '-'}
                            </td>
                            <td className="py-2.5 px-2 text-right font-bold text-blue-700 dark:text-blue-300 tabular-nums">
                              {r.rataRata !== null ? r.rataRata : '-'}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {r.peringkat !== null ? (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 font-bold tabular-nums">
                                  #{r.peringkat}
                                </span>
                              ) : (
                                '-'
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/40 font-bold">
                          <td colSpan={3} className="py-2.5 px-2 text-left">
                            Rata-Rata Kelas
                          </td>
                          {mapelsInLeger.map((m) => (
                            <td
                              key={m.id}
                              className="py-2.5 px-2 text-right tabular-nums"
                            >
                              {fullClassMapelAvg[m.id] !== null
                                ? fullClassMapelAvg[m.id]
                                : '-'}
                            </td>
                          ))}
                          <td className="py-2.5 px-2 text-right">-</td>
                          <td className="py-2.5 px-2 text-right text-blue-700 dark:text-blue-300 tabular-nums">
                            {overallClassAvg !== null ? overallClassAvg : '-'}
                          </td>
                          <td className="py-2.5 px-2 text-center">-</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                    {mapelsInLeger.map((m) => (
                      <span key={m.id}>
                        <strong className="text-slate-700 dark:text-slate-200">
                          {m.kode_mapel}
                        </strong>
                        : {m.nama_mapel}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                        <th className="py-2.5 px-2 text-center">No</th>
                        <th className="py-2.5 px-2 text-left">NIS</th>
                        <th className="py-2.5 px-2 text-left">Nama Siswa</th>
                        <th className="py-2.5 px-2 text-right">
                          Formatif ({weights.Formatif}%)
                        </th>
                        <th className="py-2.5 px-2 text-right">
                          Sumatif ({weights.Sumatif}%)
                        </th>
                        <th className="py-2.5 px-2 text-right">
                          PTS ({weights.PTS}%)
                        </th>
                        <th className="py-2.5 px-2 text-right">
                          SAS ({weights.SAS}%)
                        </th>
                        <th className="py-2.5 px-2 text-right">Nilai Akhir</th>
                        <th className="py-2.5 px-2 text-left">Predikat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
                      {teacherAcademicRows.map((r, i) => (
                        <tr
                          key={r.siswa.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-700/30"
                        >
                          <td className="py-2.5 px-2 text-center text-slate-400 tabular-nums">
                            {i + 1}
                          </td>
                          <td className="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-300">
                            {r.siswa.nis}
                          </td>
                          <td className="py-2.5 px-2 font-semibold text-slate-800 dark:text-slate-100">
                            {r.siswa.nama_siswa}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums">
                            {r.avgF ?? '-'}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums">
                            {r.avgS ?? '-'}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums">
                            {r.avgPts ?? '-'}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums">
                            {r.avgSas ?? '-'}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-blue-700 dark:text-blue-300 tabular-nums">
                            {r.akhir ?? '-'}
                          </td>
                          <td className="py-2.5 px-2">{r.predikat}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/40 font-bold">
                        <td colSpan={3} className="py-2.5 px-2 text-left">
                          Rata-Rata Kelas ({activeTeacherMapel?.nama_mapel})
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums">
                          {teacherAvgF ?? '-'}
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums">
                          {teacherAvgS ?? '-'}
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums">
                          {teacherAvgPts ?? '-'}
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums">
                          {teacherAvgSas ?? '-'}
                        </td>
                        <td className="py-2.5 px-2 text-right text-blue-700 dark:text-blue-300 tabular-nums">
                          {teacherAvgAkhir ?? '-'}
                        </td>
                        <td className="py-2.5 px-2">-</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )
            ) : isFullClassAccess ? (
              <div className="space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                        <th className="py-2.5 px-2 text-center">No</th>
                        <th className="py-2.5 px-2 text-left">NIS</th>
                        <th className="py-2.5 px-2 text-left min-w-[160px]">
                          Nama Siswa
                        </th>
                        {mapelsInLeger.map((m) => (
                          <th
                            key={m.id}
                            title={m.nama_mapel}
                            className="py-2.5 px-2 text-center whitespace-nowrap"
                          >
                            {m.kode_mapel}
                          </th>
                        ))}
                        <th className="py-2.5 px-2 text-center">
                          Predikat Akhir
                        </th>
                        <th className="py-2.5 px-2 text-center">Obs</th>
                        <th className="py-2.5 px-2 text-left min-w-[180px]">
                          Catatan Pembinaan Terbaru
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
                      {fullSikapRows.map((r, i) => (
                        <tr
                          key={r.siswa.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-700/30"
                        >
                          <td className="py-2.5 px-2 text-center text-slate-400 tabular-nums">
                            {i + 1}
                          </td>
                          <td className="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-300">
                            {r.siswa.nis}
                          </td>
                          <td className="py-2.5 px-2 font-semibold text-slate-800 dark:text-slate-100">
                            {r.siswa.nama_siswa}
                          </td>
                          {mapelsInLeger.map((m) => {
                            const val = r.perMapel[m.id];
                            return (
                              <td key={m.id} className="py-2.5 px-2 text-center">
                                {val === '-' ? (
                                  <span className="text-slate-400">-</span>
                                ) : (
                                  <span
                                    title={val}
                                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${getSikapBadgeCls(
                                      val
                                    )}`}
                                  >
                                    {SIKAP_SHORT[val]}
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          <td className="py-2.5 px-2 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${getSikapBadgeCls(
                                r.predikatAkhir
                              )}`}
                            >
                              {r.predikatAkhir}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-center tabular-nums">
                            {r.totalObs}
                          </td>
                          <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300">
                            {r.catatanTerbaru}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  {mapelsInLeger.map((m) => (
                    <span key={m.id}>
                      <strong className="text-slate-700 dark:text-slate-200">
                        {m.kode_mapel}
                      </strong>
                      : {m.nama_mapel}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                      <th className="py-2.5 px-2 text-center">No</th>
                      <th className="py-2.5 px-2 text-left">NIS</th>
                      <th className="py-2.5 px-2 text-left">Nama Siswa</th>
                      <th className="py-2.5 px-2 text-center">
                        Predikat Sikap
                      </th>
                      <th className="py-2.5 px-2 text-left">Aspek Sikap</th>
                      <th className="py-2.5 px-2 text-left">Tanggal</th>
                      <th className="py-2.5 px-2 text-center">Obs</th>
                      <th className="py-2.5 px-2 text-left">
                        Catatan Observasi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
                    {teacherSikapRows.map((r, i) => (
                      <tr
                        key={r.siswa.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-700/30"
                      >
                        <td className="py-2.5 px-2 text-center text-slate-400 tabular-nums">
                          {i + 1}
                        </td>
                        <td className="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-300">
                          {r.siswa.nis}
                        </td>
                        <td className="py-2.5 px-2 font-semibold text-slate-800 dark:text-slate-100">
                          {r.siswa.nama_siswa}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${getSikapBadgeCls(
                              r.predikat
                            )}`}
                          >
                            {r.predikat}
                          </span>
                        </td>
                        <td className="py-2.5 px-2">{r.aspek}</td>
                        <td className="py-2.5 px-2 font-mono text-slate-500">
                          {r.tanggal}
                        </td>
                        <td className="py-2.5 px-2 text-center tabular-nums">
                          {r.totalObs}
                        </td>
                        <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300">
                          {r.catatan}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
