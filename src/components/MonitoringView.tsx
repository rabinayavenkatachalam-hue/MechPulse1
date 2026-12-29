import React, { useMemo, useState } from 'react';
import {
  Activity,
  CalendarPlus,
  CheckCircle2,
  Search,
  ShieldAlert,
  Sparkles,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { AppSettings, MachineRecord, RiskLevel } from '../types';
import {
  MACHINE_TYPES,
  Panel,
  RiskIndicator,
  RiskSurfaceTag,
} from './shared';

interface MonitoringViewProps {
  machines: MachineRecord[];
  settings: AppSettings;
  onPredictMachine: (machine: MachineRecord) => void;
  onScheduleMachine: (machine: MachineRecord) => void;
}

type SortKey = 'id' | 'probability' | 'probability_asc' | 'temp' | 'vib' | 'hours';

export function MonitoringView({
  machines,
  settings,
  onPredictMachine,
  onScheduleMachine,
}: MonitoringViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [riskFilter, setRiskFilter] = useState<'All' | RiskLevel>('All');
  const [sortKey, setSortKey] = useState<SortKey>('id');
  const [selected, setSelected] = useState<MachineRecord | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = machines.filter((m) => {
      if (typeFilter !== 'All' && m.Machine_Type !== typeFilter) return false;
      if (riskFilter !== 'All' && m.risk_level !== riskFilter) return false;
      if (!q) return true;
      return (
        m.Machine_ID.toLowerCase().includes(q) ||
        m.Machine_Name.toLowerCase().includes(q) ||
        m.Machine_Type.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortKey === 'probability') return b.predicted_probability - a.predicted_probability;
      if (sortKey === 'probability_asc') return a.predicted_probability - b.predicted_probability;
      if (sortKey === 'temp') return b.Temperature - a.Temperature;
      if (sortKey === 'vib') return b.Vibration - a.Vibration;
      if (sortKey === 'hours') return b.Operating_Hours - a.Operating_Hours;
      return a.Machine_ID.localeCompare(b.Machine_ID);
    });
    return list;
  }, [machines, search, typeFilter, riskFilter, sortKey]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const countByRisk = useMemo(() => ({
    all: machines.length,
    High: machines.filter((m) => m.risk_level === 'High').length,
    Medium: machines.filter((m) => m.risk_level === 'Medium').length,
    Low: machines.filter((m) => m.risk_level === 'Low').length,
  }), [machines]);

  const lowPct = Math.round(settings.low_risk_threshold * 100);
  const highPct = Math.round(settings.high_risk_threshold * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172554] tracking-tight">Machine Monitoring</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Risk tiers: Low &lt; {lowPct}% · Medium {lowPct}%–{highPct - 1}% · High ≥ {highPct}% · Warnings: Temp ≥ {settings.temp_warning_c}°C, Vib ≥ {settings.vibration_warning_mms} mm/s
          </p>
        </div>

        {/* Segmented Risk Filter */}
        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200/80 rounded-xl shadow-xs">
          {(['All', 'Low', 'Medium', 'High'] as const).map((tier) => {
            const count = tier === 'All' ? countByRisk.all : countByRisk[tier];
            return (
              <button
                key={tier}
                onClick={() => {
                  setRiskFilter(tier);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                  riskFilter === tier
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-[#172554]'
                }`}
              >
                {tier === 'All' ? `All (${count})` : `${tier} (${count})`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Clickable Low / Medium / High Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {([
          {
            tier: 'Low' as const,
            title: 'Low Risk Machines',
            range: `Failure probability < ${lowPct}%`,
            count: countByRisk.Low,
            pct: countByRisk.all ? ((countByRisk.Low / countByRisk.all) * 100).toFixed(1) : '0.0',
            icon: CheckCircle2,
            bg: 'bg-teal-50',
            iconCls: 'text-[#14B8A6]',
            activeRing: 'ring-2 ring-[#14B8A6] border-teal-200',
            barCls: 'bg-[#14B8A6]',
          },
          {
            tier: 'Medium' as const,
            title: 'Medium Risk Machines',
            range: `Failure probability ${lowPct}%–${highPct - 1}%`,
            count: countByRisk.Medium,
            pct: countByRisk.all ? ((countByRisk.Medium / countByRisk.all) * 100).toFixed(1) : '0.0',
            icon: AlertTriangle,
            bg: 'bg-amber-50',
            iconCls: 'text-amber-600',
            activeRing: 'ring-2 ring-amber-500 border-amber-200',
            barCls: 'bg-amber-500',
          },
          {
            tier: 'High' as const,
            title: 'High Risk Machines',
            range: `Failure probability ≥ ${highPct}%`,
            count: countByRisk.High,
            pct: countByRisk.all ? ((countByRisk.High / countByRisk.all) * 100).toFixed(1) : '0.0',
            icon: ShieldAlert,
            bg: 'bg-red-50',
            iconCls: 'text-red-600',
            activeRing: 'ring-2 ring-red-500 border-red-200',
            barCls: 'bg-red-500',
          },
        ]).map((card) => {
          const Icon = card.icon;
          const isActive = riskFilter === card.tier;
          return (
            <button
              key={card.tier}
              type="button"
              onClick={() => {
                setRiskFilter(isActive ? 'All' : card.tier);
                setPage(1);
              }}
              className={`text-left bg-white rounded-2xl p-4 border shadow-[0_1px_3px_rgba(23,37,84,0.06)] transition-all hover:shadow-[0_8px_20px_rgba(23,37,84,0.08)] ${
                isActive ? card.activeRing : 'border-slate-200/70'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-slate-500">{card.title}</p>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-[#172554] tabular-nums">{card.count}</span>
                    <span className="text-xs font-medium text-slate-500 tabular-nums">({card.pct}%)</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">{card.range}</p>
                </div>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${card.bg}`}>
                  <Icon className={`w-4 h-4 ${card.iconCls}`} />
                </div>
              </div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div className={`h-full rounded-full ${card.barCls}`} style={{ width: `${card.pct}%` }} />
              </div>
            </button>
          );
        })}
      </div>

      <Panel
        title="Workshop Equipment Directory"
        subtitle={`Showing ${slice.length} of ${filtered.length} monitored machines · Click any row for full diagnostics`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search machine..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 w-44"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            >
              <option value="All">All Types</option>
              {MACHINE_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <select
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            >
              <option value="id">Sort: Machine ID (Mixed Risk)</option>
              <option value="probability">Sort: Highest Risk First</option>
              <option value="probability_asc">Sort: Lowest Risk First</option>
              <option value="temp">Sort: Temperature</option>
              <option value="vib">Sort: Vibration</option>
              <option value="hours">Sort: Operating Hours</option>
            </select>
          </div>
        }
      >
        <div className="overflow-x-auto -mx-6 px-6">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 font-semibold text-slate-500">
                <th className="py-2.5 pr-3">Machine</th>
                <th className="py-2.5 pr-3">Type</th>
                <th className="py-2.5 pr-3 text-right">Temp (°C)</th>
                <th className="py-2.5 pr-3 text-right">Vib (mm/s)</th>
                <th className="py-2.5 pr-3 text-right">Load %</th>
                <th className="py-2.5 pr-3 text-right">Pressure</th>
                <th className="py-2.5 pr-3 text-right">Hours</th>
                <th className="py-2.5 pr-3 text-right">Fail Prob.</th>
                <th className="py-2.5 pr-3">Risk Level</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {slice.map((m) => {
                const tempWarn = m.Temperature >= settings.temp_warning_c;
                const vibWarn = m.Vibration >= settings.vibration_warning_mms;
                return (
                  <tr
                    key={m.Machine_ID}
                    onClick={() => setSelected(m)}
                    className="cursor-pointer hover:bg-blue-50/40 transition-colors"
                  >
                    <td className="py-3 pr-3">
                      <p className="font-mono font-semibold text-[#2563EB]">{m.Machine_ID}</p>
                      <p className="text-slate-600 truncate max-w-[190px]">{m.Machine_Name}</p>
                    </td>
                    <td className="py-3 pr-3 text-slate-600 whitespace-nowrap">{m.Machine_Type}</td>
                    <td className={`py-3 pr-3 text-right font-mono tabular-nums ${tempWarn ? 'text-red-600 font-semibold' : 'text-slate-700'}`}>
                      {m.Temperature.toFixed(1)}
                    </td>
                    <td className={`py-3 pr-3 text-right font-mono tabular-nums ${vibWarn ? 'text-red-600 font-semibold' : 'text-slate-700'}`}>
                      {m.Vibration.toFixed(2)}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-700">{m.Load_Percentage.toFixed(1)}</td>
                    <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-700">{m.Pressure.toFixed(2)}</td>
                    <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-700">{m.Operating_Hours.toLocaleString()}</td>
                    <td className="py-3 pr-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <div className="hidden sm:block w-14 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              m.risk_level === 'High'
                                ? 'bg-red-500'
                                : m.risk_level === 'Medium'
                                  ? 'bg-amber-500'
                                  : 'bg-[#14B8A6]'
                            }`}
                            style={{ width: `${Math.round(m.predicted_probability * 100)}%` }}
                          />
                        </div>
                        <span className="font-mono font-semibold text-[#172554] tabular-nums w-10 text-right">
                          {(m.predicted_probability * 100).toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      <RiskIndicator level={m.risk_level} />
                    </td>
                    <td className="py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => onPredictMachine(m)}
                        className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-blue-100 transition-colors whitespace-nowrap"
                      >
                        Predict
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">
            Page {safePage} of {totalPages}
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

      {/* Slide-over Machine Detail Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#172554]/30 backdrop-blur-[2px]" onClick={() => setSelected(null)}>
          <div
            className="w-full max-w-lg bg-white h-full shadow-2xl overflow-y-auto p-6 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <p className="font-mono text-xs font-semibold text-[#2563EB]">{selected.Machine_ID} · {selected.Machine_Type}</p>
                <h3 className="mt-1 text-lg font-bold text-[#172554]">{selected.Machine_Name}</h3>
                <div className="mt-2 flex items-center gap-3">
                  <RiskSurfaceTag level={selected.risk_level} />
                  <span className="text-xs text-slate-500">Last serviced {selected.Last_Maintenance_Date}</span>
                </div>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 rounded-xl bg-gradient-to-r from-blue-50 to-purple-50 p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-600">Predicted Failure Probability</p>
                <p className="mt-1 text-3xl font-bold text-[#172554] tabular-nums">
                  {(selected.predicted_probability * 100).toFixed(1)}%
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Historical Label</p>
                <p className={`mt-1 text-sm font-semibold ${selected.Failure_Status === 1 ? 'text-red-700' : 'text-teal-700'}`}>
                  {selected.Failure_Status === 1 ? 'Failure (1)' : 'Normal (0)'}
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
              {[
                { label: 'Temperature', val: `${selected.Temperature.toFixed(1)} °C`, warn: selected.Temperature >= settings.temp_warning_c },
                { label: 'Vibration', val: `${selected.Vibration.toFixed(2)} mm/s`, warn: selected.Vibration >= settings.vibration_warning_mms },
                { label: 'Operating Hours', val: `${selected.Operating_Hours.toLocaleString()} hrs`, warn: false },
                { label: 'Load Percentage', val: `${selected.Load_Percentage.toFixed(1)}%`, warn: selected.Load_Percentage >= 85 },
                { label: 'Pressure', val: `${selected.Pressure.toFixed(2)} bar`, warn: false },
                { label: 'Maintenance History', val: `${selected.Maintenance_History} prior events`, warn: selected.Maintenance_History >= 4 },
              ].map((item) => (
                <div key={item.label} className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-500 flex items-center justify-between">
                    <span>{item.label}</span>
                    {item.warn && <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />}
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold text-[#172554] tabular-nums">{item.val}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 space-y-3">
              <div>
                <p className="text-xs font-semibold text-[#172554] flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#2563EB]" />
                  Prediction Explanation
                </p>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{selected.summary}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#172554]">Recommended Maintenance Action</p>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{selected.recommended_action}</p>
              </div>
              {selected.checklist && selected.checklist.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-[#172554]">Action Checklist</p>
                  <ul className="mt-1.5 space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                    {selected.checklist.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="mt-auto pt-6 flex items-center gap-3">
              <button
                onClick={() => {
                  const m = selected;
                  setSelected(null);
                  onPredictMachine(m);
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1d4ed8] transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                Open in Predictor
              </button>
              <button
                onClick={() => {
                  const m = selected;
                  setSelected(null);
                  onScheduleMachine(m);
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-semibold text-[#172554] hover:bg-slate-200 transition-colors"
              >
                <CalendarPlus className="w-4 h-4" />
                Schedule Check
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
