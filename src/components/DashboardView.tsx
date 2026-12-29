import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  ScatterChart,
  Scatter,
  ZAxis,
  Legend,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type {
  DatasetInfo,
  MachineRecord,
  MaintenanceAlert,
  ModelMetrics,
  NavPage,
  RiskLevel,
} from '../types';
import {
  COLORS,
  KpiCard,
  Panel,
  RiskIndicator,
  computeMachineTypeStats,
  formatPct,
} from './shared';

interface DashboardViewProps {
  machines: MachineRecord[];
  dataset: DatasetInfo;
  model: ModelMetrics | null;
  alerts: MaintenanceAlert[];
  onNavigate: (page: NavPage) => void;
  onPredictMachine: (machine: MachineRecord) => void;
}

export function DashboardView({
  machines,
  dataset,
  model,
  alerts,
  onNavigate,
  onPredictMachine,
}: DashboardViewProps) {
  const [snapshotFilter, setSnapshotFilter] = useState<'All' | RiskLevel>('All');

  const stats = useMemo(() => {
    const total = machines.length;
    const healthy = machines.filter((m) => m.risk_level === 'Low').length;
    const atRisk = machines.filter((m) => m.risk_level === 'Medium').length;
    const highRisk = machines.filter((m) => m.risk_level === 'High').length;
    const predictedFailures = machines.filter((m) => m.predicted_label === 1).length;
    const avgTemp = total ? machines.reduce((a, b) => a + b.Temperature, 0) / total : 0;
    const avgVib = total ? machines.reduce((a, b) => a + b.Vibration, 0) / total : 0;
    const openAlerts = alerts.filter((a) => a.status === 'Open').length;
    return { total, healthy, atRisk, highRisk, predictedFailures, avgTemp, avgVib, openAlerts };
  }, [machines, alerts]);

  const typeStats = useMemo(() => computeMachineTypeStats(machines), [machines]);

  const riskDistribution = useMemo(() => [
    { name: 'Low Risk', value: stats.healthy, color: COLORS.teal },
    { name: 'Medium Risk', value: stats.atRisk, color: COLORS.amber },
    { name: 'High Risk', value: stats.highRisk, color: COLORS.red },
  ], [stats]);

  // Temperature trend across machine sequence buckets (15 groups of ~20 machines)
  const tempTrends = useMemo(() => {
    const bucketCount = 15;
    const size = Math.max(1, Math.ceil(machines.length / bucketCount));
    const result = [];
    for (let i = 0; i < machines.length; i += size) {
      const slice = machines.slice(i, i + size);
      if (slice.length === 0) continue;
      const avgTemp = slice.reduce((a, b) => a + b.Temperature, 0) / slice.length;
      const maxTemp = Math.max(...slice.map((s) => s.Temperature));
      const failPct = (slice.filter((s) => s.Failure_Status === 1).length / slice.length) * 100;
      result.push({
        label: `${slice[0].Machine_ID.replace('MP-', '#')}`,
        avgTemp: Number(avgTemp.toFixed(1)),
        maxTemp: Number(maxTemp.toFixed(1)),
        failureRate: Number(failPct.toFixed(0)),
      });
    }
    return result;
  }, [machines]);

  const vibLow = useMemo(
    () => machines.filter((m) => m.risk_level === 'Low').slice(0, 70).map((m) => ({ x: m.Temperature, y: m.Vibration, id: m.Machine_ID, name: m.Machine_Name, prob: Math.round(m.predicted_probability * 100), risk: 'Low Risk' })),
    [machines],
  );
  const vibMedium = useMemo(
    () => machines.filter((m) => m.risk_level === 'Medium').map((m) => ({ x: m.Temperature, y: m.Vibration, id: m.Machine_ID, name: m.Machine_Name, prob: Math.round(m.predicted_probability * 100), risk: 'Medium Risk' })),
    [machines],
  );
  const vibHigh = useMemo(
    () => machines.filter((m) => m.risk_level === 'High').slice(0, 70).map((m) => ({ x: m.Temperature, y: m.Vibration, id: m.Machine_ID, name: m.Machine_Name, prob: Math.round(m.predicted_probability * 100), risk: 'High Risk' })),
    [machines],
  );

  // Balanced snapshot showing Low, Medium, and High Risk machines by default
  const snapshotRows = useMemo(() => {
    const lowList = machines.filter((m) => m.risk_level === 'Low');
    const medList = machines.filter((m) => m.risk_level === 'Medium');
    const highList = machines.filter((m) => m.risk_level === 'High');

    if (snapshotFilter === 'Low') return lowList.slice(0, 6);
    if (snapshotFilter === 'Medium') return medList.slice(0, 6);
    if (snapshotFilter === 'High') return highList.slice(0, 6);

    return [
      ...lowList.slice(0, 2),
      ...medList.slice(0, 2),
      ...highList.slice(0, 2),
    ];
  }, [machines, snapshotFilter]);

  return (
    <div className="space-y-6">
      {/* Executive gradient banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#172554] via-[#2563EB] to-[#8B5CF6] p-6 sm:p-8 text-white shadow-[0_12px_32px_rgba(37,99,235,0.18)]">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-[#06B6D4]/25 blur-2xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-40 w-40 rounded-full bg-[#14B8A6]/20 blur-2xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-blue-100">
              {dataset.label} · {dataset.total_records} records · Seed {dataset.seed}
            </p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              Predict Early. Prevent Downtime. Perform Smarter.
            </h1>
            <p className="mt-2 text-sm text-blue-100/90 leading-relaxed max-w-xl">
              Live Random Forest failure forecasting across {stats.total} workshop machines.
              {model && ` Held-out test accuracy stands at ${formatPct(model.accuracy)} (ROC AUC ${model.roc_auc.toFixed(3)}) with ${stats.openAlerts} open maintenance alerts requiring review.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={() => onNavigate('prediction')}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#172554] shadow-sm transition-colors hover:bg-blue-50 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-[#2563EB]" />
              Run Prediction
            </button>
            <button
              onClick={() => onNavigate('dataset')}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white border border-white/25 transition-colors hover:bg-white/25 whitespace-nowrap"
            >
              Manage Dataset
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Total Machines"
          value={stats.total}
          subtext={`${typeStats.length} machine types · Avg load ${stats.total ? (machines.reduce((a, b) => a + b.Load_Percentage, 0) / stats.total).toFixed(1) : 0}%`}
          icon={Cpu}
          accent="blue"
        />
        <KpiCard
          label="Healthy Machines"
          value={stats.healthy}
          subtext={`${stats.total ? ((stats.healthy / stats.total) * 100).toFixed(1) : 0}% classified Low Risk`}
          icon={CheckCircle2}
          accent="teal"
        />
        <KpiCard
          label="At-Risk Machines"
          value={stats.atRisk + stats.highRisk}
          subtext={`${stats.highRisk} High Risk · ${stats.atRisk} Medium Risk`}
          icon={AlertTriangle}
          accent="purple"
        />
        <KpiCard
          label="Predicted Failures"
          value={stats.predictedFailures}
          subtext={`${dataset.failure_count} actual failures in demo CSV`}
          icon={ShieldAlert}
          accent="red"
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Panel
          title="Machine Health Overview"
          subtitle="Risk classification count by machine category"
          className="xl:col-span-2"
          action={
            <button
              onClick={() => onNavigate('monitoring')}
              className="text-xs font-semibold text-[#2563EB] hover:text-[#1d4ed8] whitespace-nowrap"
            >
              View All Machines
            </button>
          }
        >
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={typeStats} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="shortType" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', boxShadow: '0 8px 24px rgba(23,37,84,0.08)', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="low" name="Low Risk" stackId="a" fill={COLORS.teal} radius={[0, 0, 0, 0]} />
                <Bar dataKey="medium" name="Medium Risk" stackId="a" fill={COLORS.amber} />
                <Bar dataKey="high" name="High Risk" stackId="a" fill={COLORS.red} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="Failure Risk Distribution"
          subtitle="Random Forest probability tiers across fleet"
        >
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={riskDistribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={62}
                  outerRadius={90}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {riskDistribution.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown) => [`${value} machines`, 'Count']}
                  contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-2 border-t border-slate-100 pt-3">
            {riskDistribution.map((item) => (
              <div key={item.name} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-slate-600">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: item.color }} />
                  <span>{item.name}</span>
                </div>
                <span className="font-semibold text-[#172554] tabular-nums">
                  {item.value} ({stats.total ? ((item.value / stats.total) * 100).toFixed(1) : 0}%)
                </span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Panel
          title="Temperature Trends"
          subtitle="Cohort average and peak operating temperatures (°C)"
        >
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={tempTrends} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="tempAvgFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={COLORS.blue} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={COLORS.blue} stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="tempMaxFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={COLORS.purple} stopOpacity={0.18} />
                    <stop offset="95%" stopColor={COLORS.purple} stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} unit="°" />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="maxTemp" name="Peak Temp (°C)" stroke={COLORS.purple} strokeWidth={2} fill="url(#tempMaxFill)" />
                <Area type="monotone" dataKey="avgTemp" name="Avg Temp (°C)" stroke={COLORS.blue} strokeWidth={2} fill="url(#tempAvgFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="Vibration Analysis"
          subtitle="Temperature (°C) vs. Vibration (mm/s) by risk classification"
        >
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" dataKey="x" name="Temperature" unit="°C" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis type="number" dataKey="y" name="Vibration" unit=" mm/s" tick={{ fontSize: 12, fill: '#64748B' }} />
                <ZAxis range={[36, 36]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload as { id: string; name: string; x: number; y: number; prob: number; risk: string };
                    return (
                      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
                        <p className="font-semibold text-[#172554]">{p.id} · {p.name}</p>
                        <p className="mt-1 text-slate-600 tabular-nums">Temp: {p.x}°C · Vib: {p.y} mm/s</p>
                        <p className="text-[#2563EB] font-medium tabular-nums">{p.risk} · {p.prob}% prob</p>
                      </div>
                    );
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Scatter name="Low Risk" data={vibLow} fill={COLORS.teal} fillOpacity={0.72} />
                <Scatter name="Medium Risk" data={vibMedium} fill={COLORS.amber} fillOpacity={0.85} />
                <Scatter name="High Risk" data={vibHigh} fill={COLORS.red} fillOpacity={0.75} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Machine Risk Level Snapshot */}
      <Panel
        title="Machine Risk Level Overview"
        subtitle={`${stats.healthy} Low · ${stats.atRisk} Medium · ${stats.highRisk} High risk machines · ${stats.openAlerts} open alerts`}
        action={
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              {(['All', 'Low', 'Medium', 'High'] as const).map((tier) => (
                <button
                  key={tier}
                  onClick={() => setSnapshotFilter(tier)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    snapshotFilter === tier
                      ? 'bg-white text-[#172554] shadow-xs'
                      : 'text-slate-600 hover:text-[#172554]'
                  }`}
                >
                  {tier === 'All' ? 'All Levels' : tier}
                </button>
              ))}
            </div>
            <button
              onClick={() => onNavigate('alerts')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:text-[#1d4ed8] whitespace-nowrap"
            >
              Open Alert Queue
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        }
      >
        <div className="overflow-x-auto -mx-6 px-6">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500">
                <th className="py-2.5 pr-4">Machine</th>
                <th className="py-2.5 pr-4">Type</th>
                <th className="py-2.5 pr-4">Primary Driver</th>
                <th className="py-2.5 pr-4 text-right">Probability</th>
                <th className="py-2.5 pr-4">Risk Level</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {snapshotRows.map((machine) => {
                const topFactor = machine.factors?.[0];
                const driver = topFactor
                  ? `${topFactor.feature.replace('_', ' ')}: ${topFactor.value} ${topFactor.unit}`
                  : `Temperature: ${machine.Temperature.toFixed(1)} °C`;
                return (
                  <tr key={machine.Machine_ID} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-[#172554] font-mono text-xs">{machine.Machine_ID}</p>
                      <p className="text-xs text-slate-500 truncate max-w-[200px]">{machine.Machine_Name}</p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600 whitespace-nowrap">{machine.Machine_Type}</td>
                    <td className="py-3 pr-4 text-xs text-slate-700 font-medium whitespace-nowrap">{driver}</td>
                    <td className="py-3 pr-4 text-right font-mono text-xs font-semibold text-[#172554] tabular-nums">
                      {(machine.predicted_probability * 100).toFixed(1)}%
                    </td>
                    <td className="py-3 pr-4">
                      <RiskIndicator level={machine.risk_level} />
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => onPredictMachine(machine)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#2563EB] bg-blue-50 hover:bg-blue-100 transition-colors whitespace-nowrap"
                      >
                        <Activity className="w-3.5 h-3.5" />
                        Inspect
                      </button>
                    </td>
                  </tr>
                );
              })}
              {snapshotRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                    <Wrench className="w-5 h-5 mx-auto mb-2 text-slate-400" />
                    No machines found in this risk level.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
