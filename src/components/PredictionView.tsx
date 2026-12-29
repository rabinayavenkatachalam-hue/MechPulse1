import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
} from 'recharts';
import {
  CalendarPlus,
  CheckCircle2,
  Cpu,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type {
  AppSettings,
  MachineRecord,
  PredictionResponse,
} from '../types';
import {
  COLORS,
  MACHINE_TYPES,
  Panel,
  RiskSurfaceTag,
} from './shared';

interface PredictionViewProps {
  machines: MachineRecord[];
  settings: AppSettings;
  preselectedMachine: MachineRecord | null;
  onScheduleMachine: (machine: MachineRecord) => void;
}

const DEFAULT_INPUT = {
  Machine_Type: 'CNC Mill',
  Temperature: 76.5,
  Vibration: 4.8,
  Operating_Hours: 4600,
  Load_Percentage: 78.0,
  Pressure: 7.4,
  Maintenance_History: 3,
};

export function PredictionView({
  machines,
  settings,
  preselectedMachine,
  onScheduleMachine,
}: PredictionViewProps) {
  const [mode, setMode] = useState<'machine' | 'manual'>(preselectedMachine ? 'machine' : 'machine');
  const [selectedId, setSelectedId] = useState<string>(preselectedMachine?.Machine_ID || machines[0]?.Machine_ID || '');
  const [form, setForm] = useState(DEFAULT_INPUT);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictionResponse | null>(null);

  const selectedMachine = machines.find((m) => m.Machine_ID === selectedId) || null;

  useEffect(() => {
    if (preselectedMachine) {
      setMode('machine');
      setSelectedId(preselectedMachine.Machine_ID);
      setForm({
        Machine_Type: preselectedMachine.Machine_Type,
        Temperature: preselectedMachine.Temperature,
        Vibration: preselectedMachine.Vibration,
        Operating_Hours: preselectedMachine.Operating_Hours,
        Load_Percentage: preselectedMachine.Load_Percentage,
        Pressure: preselectedMachine.Pressure,
        Maintenance_History: preselectedMachine.Maintenance_History,
      });
    }
  }, [preselectedMachine]);

  const handleSelectMachine = (id: string) => {
    setSelectedId(id);
    const m = machines.find((x) => x.Machine_ID === id);
    if (m) {
      setForm({
        Machine_Type: m.Machine_Type,
        Temperature: m.Temperature,
        Vibration: m.Vibration,
        Operating_Hours: m.Operating_Hours,
        Load_Percentage: m.Load_Percentage,
        Pressure: m.Pressure,
        Maintenance_History: m.Maintenance_History,
      });
      // Immediately execute real model prediction for selected machine
      void runPrediction({
        Machine_Type: m.Machine_Type,
        Temperature: m.Temperature,
        Vibration: m.Vibration,
        Operating_Hours: m.Operating_Hours,
        Load_Percentage: m.Load_Percentage,
        Pressure: m.Pressure,
        Maintenance_History: m.Maintenance_History,
      });
    }
  };

  const runPrediction = async (payload = form) => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Prediction request failed');
      }
      setResult(data as PredictionResponse);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  // Run initial prediction once on load when a machine is selected
  useEffect(() => {
    if (!result && selectedMachine) {
      const initial = {
        Machine_Type: selectedMachine.Machine_Type,
        Temperature: selectedMachine.Temperature,
        Vibration: selectedMachine.Vibration,
        Operating_Hours: selectedMachine.Operating_Hours,
        Load_Percentage: selectedMachine.Load_Percentage,
        Pressure: selectedMachine.Pressure,
        Maintenance_History: selectedMachine.Maintenance_History,
      };
      setForm(initial);
      void runPrediction(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMachine?.Machine_ID]);

  const pressureRange = form.Machine_Type === 'Hydraulic Press' ? { min: 70, max: 280, step: 1 } : { min: 0.5, max: 20, step: 0.1 };

  const factorChartData = (result?.factors || []).map((f) => ({
    feature: f.feature.replace('_', ' '),
    deviation: f.deviation_sigma,
    value: f.value,
    baseline: f.baseline,
    unit: f.unit,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172554] tracking-tight">Failure Prediction Engine</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live inference against the trained Python Random Forest model (Low &lt; {Math.round(settings.low_risk_threshold * 100)}% · High ≥ {Math.round(settings.high_risk_threshold * 100)}%)
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200/80 rounded-xl shadow-xs">
          <button
            onClick={() => setMode('machine')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'machine' ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Select Machine
          </button>
          <button
            onClick={() => setMode('manual')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'manual' ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Manual Sensor Input
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Input panel */}
        <Panel
          title={mode === 'machine' ? 'Machine & Sensor Readings' : 'Manual Sensor Parameters'}
          subtitle="Adjust readings and click Run Prediction to query the Random Forest model"
          className="xl:col-span-5"
        >
          <div className="space-y-4">
            {mode === 'machine' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Workshop Machine</label>
                <select
                  value={selectedId}
                  onChange={(e) => handleSelectMachine(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-[#172554] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                >
                  {machines.map((m) => (
                    <option key={m.Machine_ID} value={m.Machine_ID}>
                      {m.Machine_ID} — {m.Machine_Name} ({(m.predicted_probability * 100).toFixed(0)}%)
                    </option>
                  ))}
                </select>
                {selectedMachine && (
                  <p className="mt-1.5 text-xs text-slate-500">
                    Type: {selectedMachine.Machine_Type} · Last maintenance: {selectedMachine.Last_Maintenance_Date} · Actual label: {selectedMachine.Failure_Status === 1 ? 'Failure (1)' : 'Normal (0)'}
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Machine Type</label>
              <select
                value={form.Machine_Type}
                onChange={(e) => {
                  const nextType = e.target.value;
                  const nextPressure = nextType === 'Hydraulic Press' ? 175 : nextType === 'Air Compressor' ? 9.2 : 6.0;
                  setForm({ ...form, Machine_Type: nextType, Pressure: nextPressure });
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-[#172554] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              >
                {MACHINE_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div className="space-y-3.5 pt-1">
              {[
                { key: 'Temperature' as const, label: 'Temperature (°C)', min: 30, max: 120, step: 0.5 },
                { key: 'Vibration' as const, label: 'Vibration (mm/s)', min: 0.3, max: 12, step: 0.1 },
                { key: 'Operating_Hours' as const, label: 'Operating Hours', min: 200, max: 9500, step: 50 },
                { key: 'Load_Percentage' as const, label: 'Load Percentage (%)', min: 10, max: 100, step: 0.5 },
                { key: 'Pressure' as const, label: 'Pressure (bar)', min: pressureRange.min, max: pressureRange.max, step: pressureRange.step },
                { key: 'Maintenance_History' as const, label: 'Prior Maintenance Events', min: 0, max: 8, step: 1 },
              ].map((field) => (
                <div key={field.key}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label className="font-medium text-slate-600">{field.label}</label>
                    <input
                      type="number"
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      value={form[field.key]}
                      onChange={(e) => setForm({ ...form, [field.key]: Number(e.target.value) })}
                      className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs font-semibold text-[#172554] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                    />
                  </div>
                  <input
                    type="range"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={Math.min(field.max, Math.max(field.min, form[field.key]))}
                    onChange={(e) => setForm({ ...form, [field.key]: Number(e.target.value) })}
                    className="w-full accent-[#2563EB] cursor-pointer"
                  />
                </div>
              ))}
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-2">
              <button
                onClick={() => runPrediction(form)}
                disabled={loading}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#8B5CF6] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-60 transition-opacity"
              >
                <Sparkles className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                {loading ? 'Predicting...' : 'Run Prediction'}
              </button>
              <button
                onClick={() => setForm(DEFAULT_INPUT)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-600 hover:bg-slate-50"
                title="Reset inputs"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </Panel>

        {/* Right: Forecast Output */}
        <div className="xl:col-span-7 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_1px_3px_rgba(23,37,84,0.06)] p-6">
            {result ? (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-100">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Random Forest Failure Forecast</p>
                    <div className="mt-1.5 flex items-baseline gap-3">
                      <span className="text-4xl font-bold tracking-tight text-[#172554] tabular-nums">
                        {result.predicted_probability_pct.toFixed(1)}%
                      </span>
                      <span className="text-sm font-medium text-slate-500">failure probability</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-start sm:items-end gap-2">
                    <RiskSurfaceTag level={result.risk_level} />
                    <p className="text-xs text-slate-500">
                      Predicted class:{' '}
                      <span className="font-semibold text-[#172554]">
                        {result.predicted_label === 1 ? '1 (Likely Failure)' : '0 (No Failure)'}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Probability Threshold Bar */}
                <div>
                  <div className="flex justify-between text-[11px] font-medium text-slate-500 mb-1.5 tabular-nums">
                    <span>0% · Low Risk</span>
                    <span>{Math.round(settings.low_risk_threshold * 100)}%</span>
                    <span>{Math.round(settings.high_risk_threshold * 100)}%</span>
                    <span>100% · High Risk</span>
                  </div>
                  <div className="relative h-3.5 w-full rounded-full overflow-hidden bg-gradient-to-r from-[#14B8A6] via-amber-400 to-red-500">
                    <div
                      className="absolute top-0 bottom-0 w-1 bg-[#172554] shadow-[0_0_0_2px_#fff]"
                      style={{ left: `calc(${Math.min(99, Math.max(1, result.predicted_probability_pct))}% - 2px)` }}
                    />
                  </div>
                </div>

                {/* Explanation & Recommendation */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-blue-50/70 p-4">
                    <p className="text-xs font-semibold text-[#172554] flex items-center gap-1.5">
                      <Cpu className="w-4 h-4 text-[#2563EB]" />
                      Prediction Explanation
                    </p>
                    <p className="mt-2 text-xs text-slate-700 leading-relaxed">{result.summary}</p>
                  </div>
                  <div className="rounded-xl bg-teal-50/70 p-4">
                    <p className="text-xs font-semibold text-[#172554] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-[#14B8A6]" />
                      Recommended Action
                    </p>
                    <p className="mt-2 text-xs text-slate-700 leading-relaxed">{result.recommended_action}</p>
                  </div>
                </div>

                {/* Checklist */}
                {result.checklist.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-[#172554] mb-2">Technician Diagnostic Checklist</p>
                    <ul className="space-y-1.5">
                      {result.checklist.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-xs text-slate-600">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedMachine && mode === 'machine' && (
                  <div className="pt-2 border-t border-slate-100 flex justify-end">
                    <button
                      onClick={() => onScheduleMachine(selectedMachine)}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#172554] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e2f6b] transition-colors"
                    >
                      <CalendarPlus className="w-4 h-4" />
                      Schedule Inspection for {selectedMachine.Machine_ID}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-16 text-center text-sm text-slate-500">
                Select a machine or enter sensor readings to run the Random Forest model.
              </div>
            )}
          </div>

          {/* Sensor Deviation vs Healthy Baseline Chart */}
          {result && (
            <Panel
              title="Feature Deviation from Healthy Baseline"
              subtitle={`Standard deviations (σ) relative to healthy ${form.Machine_Type} units`}
            >
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={factorChartData} layout="vertical" margin={{ top: 4, right: 20, left: 24, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} unit="σ" />
                    <YAxis type="category" dataKey="feature" tick={{ fontSize: 11, fill: '#334155' }} width={115} axisLine={false} tickLine={false} />
                    <ReferenceLine x={0} stroke="#94A3B8" />
                    <Tooltip
                      formatter={(val: unknown) => [`${Number(val).toFixed(2)} σ`, 'Deviation']}
                      contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }}
                    />
                    <Bar dataKey="deviation" radius={[0, 6, 6, 0]}>
                      {factorChartData.map((entry) => (
                        <Cell
                          key={entry.feature}
                          fill={entry.deviation > 0.8 ? COLORS.red : entry.deviation > 0.2 ? COLORS.amber : COLORS.teal}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
