import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Database,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { DatasetInfo, MachineRecord, ModelMetrics } from '../types';
import { KpiCard, Panel, formatDateTime, formatPct } from './shared';

interface DatasetViewProps {
  machines: MachineRecord[];
  dataset: DatasetInfo;
  model: ModelMetrics | null;
  busyAction: string | null;
  onGenerateDataset: (count: number, seed: number) => Promise<void>;
  onTrainModel: () => Promise<void>;
}

export function DatasetView({
  machines,
  dataset,
  model,
  busyAction,
  onGenerateDataset,
  onTrainModel,
}: DatasetViewProps) {
  const [seedInput, setSeedInput] = useState(dataset.seed || 42);
  const [countInput, setCountInput] = useState(dataset.total_records || 300);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return machines;
    return machines.filter(
      (m) =>
        m.Machine_ID.toLowerCase().includes(q) ||
        m.Machine_Name.toLowerCase().includes(q) ||
        m.Machine_Type.toLowerCase().includes(q) ||
        m.Last_Maintenance_Date.includes(q),
    );
  }, [machines, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const isGenerating = busyAction === 'generate';
  const isTraining = busyAction === 'train';

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#172554] via-[#1E3A8A] to-[#0E7490] p-6 text-white shadow-[0_8px_24px_rgba(23,37,84,0.14)]">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <p className="text-xs font-medium text-cyan-200">
              {dataset.label} · Not real industrial data
            </p>
            <h2 className="mt-1.5 text-xl sm:text-2xl font-bold tracking-tight">
              Dataset Management & Pipeline Controls
            </h2>
            <p className="mt-1.5 text-sm text-blue-100/90 max-w-2xl">
              Generated from scratch in Python with a reproducible random seed and saved as{' '}
              <span className="font-mono text-white">{dataset.file_name}</span>. Every page, chart, alert, and model metric in MechPulse reads from this single dataset.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href="/api/dataset/download"
              download="mechpulse_machine_dataset.csv"
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white border border-white/25 hover:bg-white/25 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Download CSV
            </a>
            <button
              onClick={onTrainModel}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#14B8A6] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0d9488] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Cpu className={`w-4 h-4 ${isTraining ? 'animate-spin' : ''}`} />
              {isTraining ? 'Training Model...' : 'Train Model'}
            </button>
          </div>
        </div>

        {/* Inline Generator Controls */}
        <div className="mt-5 pt-5 border-t border-white/15 flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs font-medium text-blue-100 mb-1">Records</label>
            <input
              type="number"
              min={50}
              max={1000}
              step={50}
              value={countInput}
              onChange={(e) => setCountInput(Number(e.target.value))}
              className="w-28 rounded-lg bg-white/10 border border-white/25 px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-white/50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-blue-100 mb-1">Random Seed</label>
            <input
              type="number"
              min={1}
              max={999999}
              value={seedInput}
              onChange={(e) => setSeedInput(Number(e.target.value))}
              className="w-28 rounded-lg bg-white/10 border border-white/25 px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-white/50"
            />
          </div>
          <button
            onClick={() => onGenerateDataset(countInput, seedInput)}
            disabled={Boolean(busyAction)}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#172554] hover:bg-blue-50 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 text-[#2563EB] ${isGenerating ? 'animate-spin' : ''}`} />
            {isGenerating ? 'Generating Dataset...' : 'Generate Own Dataset'}
          </button>
          <p className="text-xs text-blue-100/80 ml-auto">
            Last generated: {formatDateTime(dataset.generated_at)}
          </p>
        </div>
      </div>

      {/* Data Quality KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Total Records"
          value={dataset.total_records}
          subtext={`${dataset.total_columns} structured columns · Seed ${dataset.seed}`}
          icon={Database}
          accent="blue"
        />
        <KpiCard
          label="Missing Values"
          value={dataset.missing_values}
          subtext={dataset.missing_values === 0 ? 'Complete matrix — zero nulls' : 'Requires imputation'}
          icon={ShieldCheck}
          accent="teal"
        />
        <KpiCard
          label="Duplicate Records"
          value={dataset.duplicate_records}
          subtext={dataset.duplicate_records === 0 ? 'All rows uniquely identified' : 'Duplicates detected'}
          icon={CheckCircle2}
          accent="cyan"
        />
        <KpiCard
          label="Class Balance (Failure)"
          value={`${dataset.failure_rate}%`}
          subtext={`${dataset.failure_count} failure · ${dataset.normal_count} normal`}
          icon={FileSpreadsheet}
          accent="purple"
        />
      </div>

      {/* Column Schema & Data Leakage Audit */}
      <Panel
        title="Column Information & Data Leakage Guard"
        subtitle={`Feature roles assigned before training Random Forest${model ? ` (current accuracy: ${formatPct(model.accuracy)})` : ''}`}
      >
        <div className="overflow-x-auto -mx-6 px-6">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 font-semibold text-slate-500">
                <th className="py-2.5 pr-4">Column Name</th>
                <th className="py-2.5 pr-4">Type</th>
                <th className="py-2.5 pr-4 text-right">Missing</th>
                <th className="py-2.5 pr-4 text-right">Unique</th>
                <th className="py-2.5 pr-4 text-right">Min / Max / Mean</th>
                <th className="py-2.5">ML Pipeline Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.columns.map((col) => (
                <tr key={col.name} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 pr-4 font-mono font-semibold text-[#172554]">{col.name}</td>
                  <td className="py-2.5 pr-4 font-mono text-slate-500">{col.dtype}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-slate-700">{col.missing}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-slate-700">{col.unique}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-slate-600 font-mono">
                    {col.mean !== undefined ? `${col.min} / ${col.max} / ${col.mean}` : 'Categorical / Date'}
                  </td>
                  <td className="py-2.5">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ${
                        col.role === 'Predictive Feature'
                          ? 'bg-blue-50 text-[#2563EB]'
                          : col.role === 'Target Variable'
                            ? 'bg-purple-50 text-[#8B5CF6]'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {col.role}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Dataset Preview */}
      <Panel
        title="Dataset Preview"
        subtitle={`Showing ${slice.length} of ${filtered.length} matching records from ${dataset.file_name}`}
        action={
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search ID, name, type..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 w-56"
            />
          </div>
        }
      >
        <div className="overflow-x-auto -mx-6 px-6">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 font-semibold text-slate-500">
                <th className="py-2.5 pr-3 whitespace-nowrap">Machine_ID</th>
                <th className="py-2.5 pr-3 whitespace-nowrap">Machine_Name</th>
                <th className="py-2.5 pr-3 whitespace-nowrap">Machine_Type</th>
                <th className="py-2.5 pr-3 text-right whitespace-nowrap">Temp (°C)</th>
                <th className="py-2.5 pr-3 text-right whitespace-nowrap">Vibration</th>
                <th className="py-2.5 pr-3 text-right whitespace-nowrap">Hours</th>
                <th className="py-2.5 pr-3 text-right whitespace-nowrap">Load %</th>
                <th className="py-2.5 pr-3 text-right whitespace-nowrap">Pressure</th>
                <th className="py-2.5 pr-3 text-right whitespace-nowrap">Maint.</th>
                <th className="py-2.5 pr-3 whitespace-nowrap">Last Service</th>
                <th className="py-2.5 text-right whitespace-nowrap">Failure</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {slice.map((row) => (
                <tr key={row.Machine_ID} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 pr-3 font-semibold text-[#2563EB] whitespace-nowrap">{row.Machine_ID}</td>
                  <td className="py-2.5 pr-3 font-sans text-[#172554] whitespace-nowrap">{row.Machine_Name}</td>
                  <td className="py-2.5 pr-3 font-sans text-slate-600 whitespace-nowrap">{row.Machine_Type}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-slate-700">{row.Temperature.toFixed(1)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-slate-700">{row.Vibration.toFixed(2)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-slate-700">{row.Operating_Hours}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-slate-700">{row.Load_Percentage.toFixed(1)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-slate-700">{row.Pressure.toFixed(2)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-slate-700">{row.Maintenance_History}</td>
                  <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{row.Last_Maintenance_Date}</td>
                  <td className="py-2.5 text-right">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded font-sans text-xs font-semibold ${
                        row.Failure_Status === 1 ? 'bg-red-50 text-red-700' : 'bg-teal-50 text-teal-700'
                      }`}
                    >
                      {row.Failure_Status === 1 ? '1 · Fail' : '0 · OK'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">
            Page {safePage} of {totalPages} ({filtered.length} records)
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage(Math.max(1, safePage - 1))}
              disabled={safePage <= 1}
              className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => setPage(Math.min(totalPages, safePage + 1))}
              disabled={safePage >= totalPages}
              className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
