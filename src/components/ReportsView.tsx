import React, { useMemo, useState } from 'react';
import { Download, Printer, FileText } from 'lucide-react';
import type {
  AppSettings,
  DatasetInfo,
  InspectionSchedule,
  MachineRecord,
  MaintenanceAlert,
  ModelMetrics,
  RiskLevel,
} from '../types';
import {
  MACHINE_TYPES,
  Panel,
  RiskIndicator,
  computeMachineTypeStats,
  formatDateTime,
  formatPct,
} from './shared';

interface ReportsViewProps {
  machines: MachineRecord[];
  dataset: DatasetInfo;
  model: ModelMetrics | null;
  alerts: MaintenanceAlert[];
  inspections: InspectionSchedule[];
  settings: AppSettings;
}

export function ReportsView({
  machines,
  dataset,
  model,
  alerts,
  inspections,
  settings,
}: ReportsViewProps) {
  const [typeFilter, setTypeFilter] = useState('All');
  const [riskFilter, setRiskFilter] = useState<'All' | RiskLevel>('All');

  const scoped = useMemo(() => {
    return machines.filter((m) => {
      if (typeFilter !== 'All' && m.Machine_Type !== typeFilter) return false;
      if (riskFilter !== 'All' && m.risk_level !== riskFilter) return false;
      return true;
    });
  }, [machines, typeFilter, riskFilter]);

  const typeStats = useMemo(() => computeMachineTypeStats(scoped), [scoped]);
  const topWatchlist = useMemo(
    () => [...scoped].sort((a, b) => b.predicted_probability - a.predicted_probability).slice(0, 12),
    [scoped],
  );

  const exportUrl = `/api/report/export?machine_type=${encodeURIComponent(typeFilter)}&risk_level=${encodeURIComponent(riskFilter)}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <h2 className="text-xl font-bold text-[#172554] tracking-tight">Diagnostic Reports</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Consolidated executive report generated dynamically from the active dataset and trained model
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#172554]"
          >
            <option value="All">All Machine Types</option>
            {MACHINE_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as 'All' | RiskLevel)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#172554]"
          >
            <option value="All">All Risk Levels</option>
            <option value="High">High Risk</option>
            <option value="Medium">Medium Risk</option>
            <option value="Low">Low Risk</option>
          </select>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#172554] hover:bg-slate-50 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Print / PDF
          </button>
          <a
            href={exportUrl}
            download="mechpulse_diagnostic_report.csv"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1d4ed8] whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </a>
        </div>
      </div>

      {/* Executive Summary Report Card */}
      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_1px_3px_rgba(23,37,84,0.06)] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB]">
              <FileText className="w-3.5 h-3.5" />
              {settings.workshop_name}
            </p>
            <h3 className="mt-1.5 text-2xl font-bold text-[#172554]">Predictive Maintenance Summary Report</h3>
            <p className="mt-1 text-xs text-slate-500">
              Source: {dataset.label} ({dataset.file_name}, seed {dataset.seed}) · Scope: {typeFilter} / {riskFilter} Risk
            </p>
          </div>
          <div className="text-xs text-slate-500 sm:text-right">
            <p>Generated {formatDateTime(new Date().toISOString())}</p>
            <p className="mt-0.5 font-mono">Records in report: {scoped.length}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl bg-[#F7F9FC] p-4">
            <p className="text-xs text-slate-500">Machines Evaluated</p>
            <p className="mt-1 text-2xl font-bold text-[#172554] tabular-nums">{scoped.length}</p>
          </div>
          <div className="rounded-xl bg-red-50/70 p-4">
            <p className="text-xs text-red-700">High Risk Units</p>
            <p className="mt-1 text-2xl font-bold text-red-800 tabular-nums">{scoped.filter((m) => m.risk_level === 'High').length}</p>
          </div>
          <div className="rounded-xl bg-amber-50/70 p-4">
            <p className="text-xs text-amber-700">Open Alerts</p>
            <p className="mt-1 text-2xl font-bold text-amber-800 tabular-nums">{alerts.filter((a) => a.status === 'Open').length}</p>
          </div>
          <div className="rounded-xl bg-teal-50/70 p-4">
            <p className="text-xs text-teal-700">Scheduled Checks</p>
            <p className="mt-1 text-2xl font-bold text-teal-800 tabular-nums">{inspections.filter((i) => i.status !== 'Completed').length}</p>
          </div>
        </div>

        {model && (
          <div className="rounded-xl bg-gradient-to-r from-blue-50 via-indigo-50/60 to-purple-50/70 p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div>
              <p className="font-semibold text-[#172554]">Model Audit Snapshot</p>
              <p className="text-slate-600 mt-0.5">
                {model.model_algorithm} ({model.hyperparameters.n_estimators} trees, max depth {model.hyperparameters.max_depth})
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-5 font-mono tabular-nums">
              <div><span className="text-slate-500 font-sans">Accuracy:</span> <strong className="text-[#172554]">{formatPct(model.accuracy)}</strong></div>
              <div><span className="text-slate-500 font-sans">Precision:</span> <strong className="text-[#172554]">{formatPct(model.precision)}</strong></div>
              <div><span className="text-slate-500 font-sans">Recall:</span> <strong className="text-[#172554]">{formatPct(model.recall)}</strong></div>
              <div><span className="text-slate-500 font-sans">F1:</span> <strong className="text-[#172554]">{formatPct(model.f1_score)}</strong></div>
              <div><span className="text-slate-500 font-sans">AUC:</span> <strong className="text-[#2563EB]">{model.roc_auc.toFixed(3)}</strong></div>
            </div>
          </div>
        )}
      </div>

      {/* Breakdown by Type */}
      <Panel title="Equipment Class Risk Breakdown" subtitle="Aggregated sensor means and model predictions by machine category">
        <div className="overflow-x-auto -mx-6 px-6">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 font-semibold text-slate-500">
                <th className="py-2.5 pr-4">Machine Type</th>
                <th className="py-2.5 pr-4 text-right">Units</th>
                <th className="py-2.5 pr-4 text-right">Avg Temp</th>
                <th className="py-2.5 pr-4 text-right">Avg Vibration</th>
                <th className="py-2.5 pr-4 text-right">Avg Load</th>
                <th className="py-2.5 pr-4 text-right">Avg Fail Prob.</th>
                <th className="py-2.5 pr-4 text-right">High / Med / Low</th>
                <th className="py-2.5 text-right">Actual Fail %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {typeStats.map((row) => (
                <tr key={row.type}>
                  <td className="py-2.5 pr-4 font-sans font-semibold text-[#172554]">{row.type}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-700">{row.total}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-700">{row.avgTemp}°C</td>
                  <td className="py-2.5 pr-4 text-right text-slate-700">{row.avgVib} mm/s</td>
                  <td className="py-2.5 pr-4 text-right text-slate-700">{row.avgLoad}%</td>
                  <td className="py-2.5 pr-4 text-right font-semibold text-[#2563EB]">{row.avgProb}%</td>
                  <td className="py-2.5 pr-4 text-right text-slate-600">{row.high} / {row.medium} / {row.low}</td>
                  <td className="py-2.5 text-right text-slate-700">{row.failureRate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Priority Watchlist */}
      <Panel title="Priority Maintenance Watchlist" subtitle="Top 12 machines ordered by Random Forest failure probability">
        <div className="overflow-x-auto -mx-6 px-6">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 font-semibold text-slate-500">
                <th className="py-2.5 pr-3">Machine</th>
                <th className="py-2.5 pr-3">Type</th>
                <th className="py-2.5 pr-3 text-right">Temp / Vib</th>
                <th className="py-2.5 pr-3 text-right">Fail Prob.</th>
                <th className="py-2.5 pr-3">Risk</th>
                <th className="py-2.5">Recommended Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {topWatchlist.map((m) => (
                <tr key={m.Machine_ID}>
                  <td className="py-2.5 pr-3">
                    <span className="font-mono font-semibold text-[#2563EB]">{m.Machine_ID}</span>
                    <span className="block text-slate-500 truncate max-w-[160px]">{m.Machine_Name}</span>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{m.Machine_Type}</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {m.Temperature.toFixed(1)}°C / {m.Vibration.toFixed(2)}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono font-semibold text-[#172554] tabular-nums">
                    {(m.predicted_probability * 100).toFixed(1)}%
                  </td>
                  <td className="py-2.5 pr-3"><RiskIndicator level={m.risk_level} /></td>
                  <td className="py-2.5 text-slate-600 max-w-md">{m.recommended_action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
