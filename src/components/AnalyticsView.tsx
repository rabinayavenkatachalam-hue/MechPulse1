import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ScatterChart,
  Scatter,
  Legend,
  Cell,
} from 'recharts';
import { Activity, Flame, Gauge, Layers } from 'lucide-react';
import type { MachineRecord } from '../types';
import {
  COLORS,
  KpiCard,
  MACHINE_TYPES,
  Panel,
  computeMachineTypeStats,
  pearsonCorr,
} from './shared';

interface AnalyticsViewProps {
  machines: MachineRecord[];
}

export function AnalyticsView({ machines }: AnalyticsViewProps) {
  const [selectedType, setSelectedType] = useState<string>('All');

  const scoped = useMemo(
    () => (selectedType === 'All' ? machines : machines.filter((m) => m.Machine_Type === selectedType)),
    [machines, selectedType],
  );

  const typeStats = useMemo(() => computeMachineTypeStats(machines), [machines]);

  const summary = useMemo(() => {
    const n = scoped.length || 1;
    const avgTemp = scoped.reduce((a, b) => a + b.Temperature, 0) / n;
    const avgVib = scoped.reduce((a, b) => a + b.Vibration, 0) / n;
    const avgHours = scoped.reduce((a, b) => a + b.Operating_Hours, 0) / n;
    const avgLoad = scoped.reduce((a, b) => a + b.Load_Percentage, 0) / n;
    return { avgTemp, avgVib, avgHours, avgLoad };
  }, [scoped]);

  // Failure rate by Maintenance History count
  const maintBuckets = useMemo(() => {
    const map = new Map<number, { count: number; fails: number }>();
    for (const m of scoped) {
      const k = Math.min(6, Math.max(0, m.Maintenance_History));
      const cur = map.get(k) || { count: 0, fails: 0 };
      cur.count += 1;
      cur.fails += m.Failure_Status;
      map.set(k, cur);
    }
    return Array.from({ length: 7 }, (_, k) => {
      const d = map.get(k) || { count: 0, fails: 0 };
      return {
        label: `${k} prior`,
        failureRate: d.count ? Number(((d.fails / d.count) * 100).toFixed(1)) : 0,
        machines: d.count,
      };
    });
  }, [scoped]);

  // Failure rate by Operating Hours buckets
  const hoursBuckets = useMemo(() => {
    const ranges = [
      { label: '<2k hrs', min: 0, max: 2000 },
      { label: '2k–4k', min: 2000, max: 4000 },
      { label: '4k–6k', min: 4000, max: 6000 },
      { label: '6k+ hrs', min: 6000, max: 99999 },
    ];
    return ranges.map((r) => {
      const sub = scoped.filter((m) => m.Operating_Hours >= r.min && m.Operating_Hours < r.max);
      const fails = sub.filter((m) => m.Failure_Status === 1).length;
      return {
        label: r.label,
        failureRate: sub.length ? Number(((fails / sub.length) * 100).toFixed(1)) : 0,
        count: sub.length,
      };
    });
  }, [scoped]);

  // Scatter data for Load vs Temperature colored by actual Failure_Status
  const normalScatter = useMemo(
    () => scoped.filter((m) => m.Failure_Status === 0).map((m) => ({ x: m.Load_Percentage, y: m.Temperature, id: m.Machine_ID, vib: m.Vibration })),
    [scoped],
  );
  const failScatter = useMemo(
    () => scoped.filter((m) => m.Failure_Status === 1).map((m) => ({ x: m.Load_Percentage, y: m.Temperature, id: m.Machine_ID, vib: m.Vibration })),
    [scoped],
  );

  // Live Pearson correlation matrix computed directly from dataset
  const corrFeatures = useMemo(() => [
    { key: 'Temperature', label: 'Temp', values: scoped.map((m) => m.Temperature) },
    { key: 'Vibration', label: 'Vib', values: scoped.map((m) => m.Vibration) },
    { key: 'Operating_Hours', label: 'Hours', values: scoped.map((m) => m.Operating_Hours) },
    { key: 'Load_Percentage', label: 'Load', values: scoped.map((m) => m.Load_Percentage) },
    { key: 'Pressure', label: 'Press', values: scoped.map((m) => m.Pressure) },
    { key: 'Maintenance_History', label: 'Maint', values: scoped.map((m) => m.Maintenance_History) },
    { key: 'Failure_Status', label: 'Fail', values: scoped.map((m) => m.Failure_Status) },
  ], [scoped]);

  const cellBg = (r: number) => {
    const abs = Math.abs(r);
    if (r >= 0) {
      if (abs > 0.75) return 'bg-[#2563EB] text-white';
      if (abs > 0.45) return 'bg-blue-200 text-[#172554]';
      if (abs > 0.2) return 'bg-blue-50 text-[#172554]';
      return 'bg-slate-50 text-slate-600';
    }
    if (abs > 0.45) return 'bg-teal-200 text-[#172554]';
    if (abs > 0.2) return 'bg-teal-50 text-[#172554]';
    return 'bg-slate-50 text-slate-600';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172554] tracking-tight">Exploratory Data Analytics</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live statistical analysis across {scoped.length} records from mechpulse_machine_dataset.csv
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200/80 rounded-xl shadow-xs">
          {['All', ...MACHINE_TYPES].map((t) => (
            <button
              key={t}
              onClick={() => setSelectedType(t)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                selectedType === t
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#172554]'
              }`}
            >
              {t === 'All' ? 'All Types' : t.replace('Hydraulic ', 'Hyd. ').replace('Industrial ', 'Ind. ').replace('Conveyor ', 'Conv. ').replace('Air ', '')}
            </button>
          ))}
        </div>
      </div>

      {/* Averages Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Mean Temperature"
          value={`${summary.avgTemp.toFixed(1)} °C`}
          subtext={`Across ${scoped.length} machines`}
          icon={Flame}
          accent="purple"
        />
        <KpiCard
          label="Mean Vibration"
          value={`${summary.avgVib.toFixed(2)} mm/s`}
          subtext="RMS velocity baseline"
          icon={Activity}
          accent="blue"
        />
        <KpiCard
          label="Mean Load"
          value={`${summary.avgLoad.toFixed(1)}%`}
          subtext="Average rated utilization"
          icon={Gauge}
          accent="cyan"
        />
        <KpiCard
          label="Mean Operating Hours"
          value={Math.round(summary.avgHours).toLocaleString()}
          subtext="Cumulative run time"
          icon={Layers}
          accent="teal"
        />
      </div>

      {/* Row 1 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Panel title="Failure Rate by Machine Type" subtitle="Actual Failure_Status percentage per equipment class">
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={typeStats} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="shortType" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} unit="%" />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Bar dataKey="failureRate" name="Failure Rate (%)" radius={[8, 8, 0, 0]}>
                  {typeStats.map((entry, idx) => (
                    <Cell
                      key={entry.type}
                      fill={
                        selectedType === entry.type
                          ? COLORS.purple
                          : idx % 3 === 0
                            ? COLORS.blue
                            : idx % 3 === 1
                              ? COLORS.cyan
                              : COLORS.teal
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Load Percentage vs. Temperature" subtitle="Actual failure labels (1 = Failed, 0 = Normal)">
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" dataKey="x" name="Load" unit="%" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis type="number" dataKey="y" name="Temperature" unit="°C" tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload as { id: string; x: number; y: number; vib: number };
                    return (
                      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
                        <p className="font-mono font-semibold text-[#172554]">{p.id}</p>
                        <p className="text-slate-600 tabular-nums">Load: {p.x}% · Temp: {p.y}°C · Vib: {p.vib} mm/s</p>
                      </div>
                    );
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Scatter name="Normal (0)" data={normalScatter} fill={COLORS.teal} fillOpacity={0.72} />
                <Scatter name="Failure (1)" data={failScatter} fill={COLORS.red} fillOpacity={0.76} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Row 2 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Panel title="Failure Rate by Prior Maintenance Events" subtitle="How recurring maintenance history correlates with breakdowns">
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={maintBuckets} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} unit="%" />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Bar dataKey="failureRate" name="Failure Rate (%)" fill={COLORS.purple} radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Failure Rate by Operating Hours" subtitle="Cumulative runtime fatigue buckets">
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hoursBuckets} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} unit="%" />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Bar dataKey="failureRate" name="Failure Rate (%)" fill={COLORS.cyan} radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Live Pearson Correlation Matrix */}
      <Panel
        title="Sensor Correlation Matrix (Pearson r)"
        subtitle="Computed dynamically from the currently filtered synthetic dataset records"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-center text-xs border-separate border-spacing-1">
            <thead>
              <tr>
                <th className="w-16" />
                {corrFeatures.map((col) => (
                  <th key={col.key} className="py-1.5 font-semibold text-slate-600">{col.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {corrFeatures.map((row) => (
                <tr key={row.key}>
                  <td className="py-2 pr-2 text-right font-semibold text-slate-600">{row.label}</td>
                  {corrFeatures.map((col) => {
                    const r = pearsonCorr(row.values, col.values);
                    return (
                      <td
                        key={col.key}
                        className={`rounded-lg py-2.5 px-2 font-mono font-semibold tabular-nums transition-transform hover:scale-[1.03] ${cellBg(r)}`}
                        title={`${row.key} vs ${col.key}: r = ${r}`}
                      >
                        {r.toFixed(2)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
