import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, TrendingUp } from 'lucide-react';
import { TeacherAttendance, UserAccount } from '../types/app';

interface AdminAttendanceTrendChartProps {
  absensiGuru: TeacherAttendance[];
  users: UserAccount[];
}

interface MonthlyPoint {
  monthKey: string;
  label: string;
  fullLabel: string;
  hadir: number;
  ijin: number;
  sakit: number;
  dinasLuar: number;
  alfa: number;
  total: number;
  persenHadir: number;
  persenTidakHadir: number;
}

const BULAN_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const BULAN_FULL = [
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

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  payload?: MonthlyPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
}

const AttendanceTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const d = payload[0].payload;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg p-3 text-xs min-w-[190px]">
      <div className="font-bold text-slate-900 dark:text-white mb-1.5">
        {d.fullLabel}
      </div>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
            Hadir
          </span>
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            {d.hadir} ({d.persenHadir}%)
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-blue-600 dark:text-blue-400 font-medium">
            Dinas Luar
          </span>
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            {d.dinasLuar}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-amber-600 dark:text-amber-400 font-medium">
            Ijin
          </span>
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            {d.ijin}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-orange-600 dark:text-orange-400 font-medium">
            Sakit
          </span>
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            {d.sakit}
          </span>
        </div>
        {d.alfa > 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-red-600 dark:text-red-400 font-medium">
              Alfa
            </span>
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              {d.alfa}
            </span>
          </div>
        )}
        <div className="pt-1.5 mt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 text-slate-500 dark:text-slate-400">
          <span>Total Catatan</span>
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {d.total}
          </span>
        </div>
      </div>
    </div>
  );
};

export const AdminAttendanceTrendChart: React.FC<
  AdminAttendanceTrendChartProps
> = ({ absensiGuru, users }) => {
  const [monthsRange, setMonthsRange] = useState<6 | 12>(6);
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const [selectedGuruId, setSelectedGuruId] = useState<number>(0);

  const activeTeachers = useMemo(
    () =>
      users
        .filter((u) => u.status_aktif)
        .sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap)),
    [users]
  );

  const monthlyData = useMemo<MonthlyPoint[]>(() => {
    const now = new Date();
    const buckets: MonthlyPoint[] = [];
    const bucketMap = new Map<string, MonthlyPoint>();

    for (let offset = monthsRange - 1; offset >= 0; offset--) {
      const ref = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const y = ref.getFullYear();
      const mIdx = ref.getMonth();
      const key = `${y}-${String(mIdx + 1).padStart(2, '0')}`;
      const shortYear = String(y).slice(-2);
      const point: MonthlyPoint = {
        monthKey: key,
        label:
          monthsRange > 6
            ? `${BULAN_SHORT[mIdx]} '${shortYear}`
            : `${BULAN_SHORT[mIdx]} ${y}`,
        fullLabel: `${BULAN_FULL[mIdx]} ${y}`,
        hadir: 0,
        ijin: 0,
        sakit: 0,
        dinasLuar: 0,
        alfa: 0,
        total: 0,
        persenHadir: 0,
        persenTidakHadir: 0,
      };
      buckets.push(point);
      bucketMap.set(key, point);
    }

    absensiGuru.forEach((rec) => {
      if (selectedGuruId > 0 && rec.guru_id !== selectedGuruId) return;
      const monthKey = rec.tanggal.slice(0, 7);
      const target = bucketMap.get(monthKey);
      if (!target) return;

      target.total += 1;
      if (rec.status === 'Hadir') target.hadir += 1;
      else if (rec.status === 'Ijin') target.ijin += 1;
      else if (rec.status === 'Sakit') target.sakit += 1;
      else if (rec.status === 'Dinas Luar') target.dinasLuar += 1;
      else if (rec.status === 'Alfa') target.alfa += 1;
    });

    buckets.forEach((b) => {
      if (b.total > 0) {
        b.persenHadir = Math.round((b.hadir / b.total) * 1000) / 10;
        b.persenTidakHadir =
          Math.round(((b.total - b.hadir) / b.total) * 1000) / 10;
      }
    });

    return buckets;
  }, [absensiGuru, monthsRange, selectedGuruId]);

  const summary = useMemo(() => {
    const totals = monthlyData.reduce(
      (acc, m) => {
        acc.hadir += m.hadir;
        acc.ijinSakit += m.ijin + m.sakit;
        acc.dinas += m.dinasLuar;
        acc.total += m.total;
        return acc;
      },
      { hadir: 0, ijinSakit: 0, dinas: 0, total: 0 }
    );
    const avgRate =
      totals.total > 0
        ? Math.round((totals.hadir / totals.total) * 1000) / 10
        : 0;
    return { ...totals, avgRate };
  }, [monthlyData]);

  const selectedGuruName =
    selectedGuruId === 0
      ? 'Semua Guru & Staf Aktif'
      : activeTeachers.find((t) => t.id === selectedGuruId)?.nama_lengkap ??
        'Guru';

  return (
    <section className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-5 md:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base md:text-lg font-bold text-slate-900 dark:text-white">
            Tren Kehadiran Guru Bulanan
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-1.5">
            <span>Dashboard Administrator</span>
            <span aria-hidden="true">&middot;</span>
            <span>{monthsRange} bulan terakhir</span>
            <span aria-hidden="true">&middot;</span>
            <span className="truncate max-w-[240px]">{selectedGuruName}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter Guru"
            value={selectedGuruId}
            onChange={(e) => setSelectedGuruId(Number(e.target.value))}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/60 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value={0}>Semua Guru ({activeTeachers.length})</option>
            {activeTeachers.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nama_lengkap}
              </option>
            ))}
          </select>

          <div
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-700/70"
            role="group"
            aria-label="Rentang bulan"
          >
            <button
              type="button"
              onClick={() => setMonthsRange(6)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                monthsRange === 6
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              6 Bulan
            </button>
            <button
              type="button"
              onClick={() => setMonthsRange(12)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                monthsRange === 12
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              12 Bulan
            </button>
          </div>

          <div
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-700/70"
            role="group"
            aria-label="Jenis grafik"
          >
            <button
              type="button"
              onClick={() => setChartType('area')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                chartType === 'area'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Tren %</span>
            </button>
            <button
              type="button"
              onClick={() => setChartType('bar')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                chartType === 'bar'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Status</span>
            </button>
          </div>
        </div>
      </div>

      {/* Ringkasan Statistik Periode */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 my-4 py-3.5 border-y border-slate-100 dark:border-slate-700 tabular-nums">
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Rata-rata Kehadiran
          </div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
            {summary.avgRate}%
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Total Kehadiran
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
            {summary.hadir}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Ijin &amp; Sakit
          </div>
          <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-0.5">
            {summary.ijinSakit}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Dinas Luar
          </div>
          <div className="text-xl font-bold text-blue-600 dark:text-blue-400 mt-0.5">
            {summary.dinas}
          </div>
        </div>
      </div>

      {/* Grafik Recharts */}
      {summary.total === 0 ? (
        <div className="h-[260px] flex flex-col items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400">
          <p className="font-medium">
            Belum ada catatan absensi guru pada periode ini.
          </p>
          <p className="mt-1">
            Grafik tren bulanan akan terisi otomatis saat guru melakukan absensi.
          </p>
        </div>
      ) : (
        <div className="w-full h-[290px]">
          <ResponsiveContainer width="100%" height="100%">
            {chartType === 'area' ? (
              <AreaChart
                data={monthlyData}
                margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="gradHadir" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient
                    id="gradNonHadir"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#94A3B8"
                  strokeOpacity={0.2}
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<AttendanceTooltip />} />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                />
                <Area
                  type="monotone"
                  dataKey="persenHadir"
                  name="Hadir (%)"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  fill="url(#gradHadir)"
                  activeDot={{ r: 5 }}
                />
                <Area
                  type="monotone"
                  dataKey="persenTidakHadir"
                  name="Ijin / Sakit / Dinas (%)"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  fill="url(#gradNonHadir)"
                  activeDot={{ r: 4 }}
                />
              </AreaChart>
            ) : (
              <BarChart
                data={monthlyData}
                margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#94A3B8"
                  strokeOpacity={0.2}
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<AttendanceTooltip />} />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                />
                <Bar
                  dataKey="hadir"
                  name="Hadir"
                  stackId="abs"
                  fill="#10B981"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="dinasLuar"
                  name="Dinas Luar"
                  stackId="abs"
                  fill="#3B82F6"
                />
                <Bar
                  dataKey="ijin"
                  name="Ijin"
                  stackId="abs"
                  fill="#F59E0B"
                />
                <Bar
                  dataKey="sakit"
                  name="Sakit"
                  stackId="abs"
                  fill="#F97316"
                />
                <Bar
                  dataKey="alfa"
                  name="Alfa"
                  stackId="abs"
                  fill="#EF4444"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
};
