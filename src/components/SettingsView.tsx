import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Save } from 'lucide-react';
import type { AppSettings } from '../types';
import { Panel } from './shared';

interface SettingsViewProps {
  settings: AppSettings;
  busyAction: string | null;
  onSaveSettings: (updates: Partial<AppSettings>) => Promise<void>;
  onTrainWithParams: (params: { n_estimators: number; max_depth: number; test_size: number }) => Promise<void>;
}

export function SettingsView({
  settings,
  busyAction,
  onSaveSettings,
  onTrainWithParams,
}: SettingsViewProps) {
  const [form, setForm] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings(form);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold text-[#172554] tracking-tight">Settings & Model Configuration</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          All preferences, risk thresholds, and Random Forest parameters are persisted in SQLite
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <Panel title="Workshop Profile" subtitle="General display settings used in reports and headers">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-600 mb-1">Workshop Name</label>
              <input
                type="text"
                value={form.workshop_name}
                onChange={(e) => setForm({ ...form, workshop_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-[#172554] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Default Dataset Records</label>
              <input
                type="number"
                min={50}
                max={1000}
                step={50}
                value={form.dataset_count}
                onChange={(e) => setForm({ ...form, dataset_count: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono text-[#172554]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Default Random Seed</label>
              <input
                type="number"
                min={1}
                max={999999}
                value={form.dataset_seed}
                onChange={(e) => setForm({ ...form, dataset_seed: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono text-[#172554]"
              />
            </div>
          </div>
        </Panel>

        <Panel title="Risk Classification & Alert Thresholds" subtitle="Adjusting these thresholds immediately reclassifies fleet risk tiers">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <label className="font-semibold text-slate-600">Medium Risk Threshold</label>
                <span className="font-mono font-semibold text-[#172554]">{Math.round(form.low_risk_threshold * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.15}
                max={0.55}
                step={0.05}
                value={form.low_risk_threshold}
                onChange={(e) => setForm({ ...form, low_risk_threshold: Number(e.target.value) })}
                className="w-full accent-amber-500"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <label className="font-semibold text-slate-600">High Risk Threshold</label>
                <span className="font-mono font-semibold text-[#172554]">{Math.round(form.high_risk_threshold * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={0.9}
                step={0.05}
                value={form.high_risk_threshold}
                onChange={(e) => setForm({ ...form, high_risk_threshold: Number(e.target.value) })}
                className="w-full accent-red-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Temperature Warning (°C)</label>
              <input
                type="number"
                min={40}
                max={115}
                value={form.temp_warning_c}
                onChange={(e) => setForm({ ...form, temp_warning_c: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono text-[#172554]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Vibration Warning (mm/s)</label>
              <input
                type="number"
                min={1.5}
                max={12}
                step={0.1}
                value={form.vibration_warning_mms}
                onChange={(e) => setForm({ ...form, vibration_warning_mms: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono text-[#172554]"
              />
            </div>
            <label className="sm:col-span-2 flex items-center gap-2.5 cursor-pointer text-slate-700 pt-1">
              <input
                type="checkbox"
                checked={form.auto_generate_alerts}
                onChange={(e) => setForm({ ...form, auto_generate_alerts: e.target.checked })}
                className="rounded accent-[#2563EB] w-4 h-4"
              />
              <span>Automatically sync maintenance alerts into SQLite whenever the model is retrained</span>
            </label>
          </div>
        </Panel>

        <Panel title="Random Forest Hyperparameters" subtitle="Applied during model training in Python">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Number of Trees</label>
              <input
                type="number"
                min={10}
                max={200}
                step={10}
                value={form.n_estimators}
                onChange={(e) => setForm({ ...form, n_estimators: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono text-[#172554]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Max Tree Depth</label>
              <input
                type="number"
                min={3}
                max={14}
                value={form.max_depth}
                onChange={(e) => setForm({ ...form, max_depth: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono text-[#172554]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Test Split Ratio</label>
              <select
                value={form.test_size}
                onChange={(e) => setForm({ ...form, test_size: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono text-[#172554]"
              >
                <option value={0.15}>15% test / 85% train</option>
                <option value={0.2}>20% test / 80% train</option>
                <option value={0.25}>25% test / 75% train</option>
                <option value={0.3}>30% test / 70% train</option>
              </select>
            </div>
          </div>
        </Panel>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={Boolean(busyAction)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1d4ed8] disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            Save Settings
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              onTrainWithParams({
                n_estimators: form.n_estimators,
                max_depth: form.max_depth,
                test_size: form.test_size,
              })
            }
            className="inline-flex items-center gap-2 rounded-xl bg-[#14B8A6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0d9488] disabled:opacity-60"
          >
            <Cpu className={`w-4 h-4 ${busyAction === 'train' ? 'animate-spin' : ''}`} />
            {busyAction === 'train' ? 'Training...' : 'Save & Retrain Model'}
          </button>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
              <CheckCircle2 className="w-4 h-4" />
              Settings saved
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
