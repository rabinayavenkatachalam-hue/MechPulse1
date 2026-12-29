import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  AreaChart,
  Area,
  ReferenceLine,
  Cell,
} from 'recharts';
import {
  Award,
  CheckCircle2,
  Cpu,
  ShieldCheck,
  Target,
  TrendingUp,
} from 'lucide-react';
import type { ModelMetrics, ModelRunHistory } from '../types';
import { COLORS, KpiCard, Panel, formatDateTime, formatPct } from './shared';

interface ModelPerformanceViewProps {
  model: ModelMetrics | null;
  modelRuns: ModelRunHistory[];
  busyAction: string | null;
  onTrainModel: () => Promise<void>;
}

export function ModelPerformanceView({
  model,
  modelRuns,
  busyAction,
  onTrainModel,
}: ModelPerformanceViewProps) {
  if (!model) {
    return (
      <Panel title="Model Performance">
        <p className="text-sm text-slate-500">No trained model found. Train the Random Forest classifier in Dataset Management.</p>
      </Panel>
    );
  }

  const cm = model.confusion_matrix;
  const totalTest = cm.tn + cm.fp + cm.fn + cm.tp || 1;
  const barColors = [COLORS.blue, COLORS.purple, COLORS.teal, COLORS.cyan, '#3B82F6', '#6366F1', '#0EA5E9'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172554] tracking-tight">Model Performance & Audit</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {model.model_algorithm} · {model.hyperparameters.n_estimators} trees · max depth {model.hyperparameters.max_depth} · stratified {Math.round((1 - model.hyperparameters.test_size) * 100)}/{Math.round(model.hyperparameters.test_size * 100)} split · trained {formatDateTime(model.trained_at)}
          </p>
        </div>
        <button
          onClick={onTrainModel}
          disabled={Boolean(busyAction)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1d4ed8] disabled:opacity-60 whitespace-nowrap shadow-sm"
        >
          <Cpu className={`w-4 h-4 ${busyAction === 'train' ? 'animate-spin' : ''}`} />
          {busyAction === 'train' ? 'Retraining...' : 'Retrain Random Forest'}
        </button>
      </div>

      {/* Real Held-Out Test Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Test Accuracy"
          value={formatPct(model.accuracy)}
          subtext={`${cm.tn + cm.tp}/${totalTest} correct on held-out test set`}
          icon={Target}
          accent="blue"
        />
        <KpiCard
          label="Precision"
          value={formatPct(model.precision)}
          subtext="True failures among predicted failures"
          icon={CheckCircle2}
          accent="teal"
        />
        <KpiCard
          label="Recall (Sensitivity)"
          value={formatPct(model.recall)}
          subtext="Actual failures successfully caught"
          icon={ShieldCheck}
          accent="purple"
        />
        <KpiCard
          label="F1 Score · ROC AUC"
          value={formatPct(model.f1_score)}
          subtext={`ROC AUC: ${model.roc_auc.toFixed(3)} · OOB: ${formatPct(model.oob_accuracy)}`}
          icon={Award}
          accent="cyan"
        />
      </div>

      {/* Confusion Matrix + ROC Curve */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Panel
          title="Confusion Matrix (Held-Out Test Set)"
          subtitle={`Evaluated on ${model.test_records} unseen machines excluded from training`}
        >
          <div className="grid grid-cols-3 gap-2.5 text-center text-xs max-w-md mx-auto py-3">
            <div />
            <div className="font-semibold text-slate-500 pb-1">Predicted Normal (0)</div>
            <div className="font-semibold text-slate-500 pb-1">Predicted Failure (1)</div>

            <div className="flex items-center justify-end pr-2 font-semibold text-slate-500">Actual Normal (0)</div>
            <div className="rounded-2xl bg-teal-50 border border-teal-200/70 p-5">
              <p className="text-2xl font-bold text-teal-800 tabular-nums">{cm.tn}</p>
              <p className="mt-1 text-[11px] font-medium text-teal-700">True Negative</p>
              <p className="text-[10px] text-teal-600 tabular-nums">{((cm.tn / totalTest) * 100).toFixed(1)}%</p>
            </div>
            <div className="rounded-2xl bg-amber-50 border border-amber-200/70 p-5">
              <p className="text-2xl font-bold text-amber-800 tabular-nums">{cm.fp}</p>
              <p className="mt-1 text-[11px] font-medium text-amber-700">False Positive</p>
              <p className="text-[10px] text-amber-600 tabular-nums">{((cm.fp / totalTest) * 100).toFixed(1)}%</p>
            </div>

            <div className="flex items-center justify-end pr-2 font-semibold text-slate-500">Actual Failure (1)</div>
            <div className="rounded-2xl bg-red-50 border border-red-200/70 p-5">
              <p className="text-2xl font-bold text-red-800 tabular-nums">{cm.fn}</p>
              <p className="mt-1 text-[11px] font-medium text-red-700">False Negative</p>
              <p className="text-[10px] text-red-600 tabular-nums">{((cm.fn / totalTest) * 100).toFixed(1)}%</p>
            </div>
            <div className="rounded-2xl bg-blue-50 border border-blue-200/70 p-5">
              <p className="text-2xl font-bold text-[#172554] tabular-nums">{cm.tp}</p>
              <p className="mt-1 text-[11px] font-medium text-[#2563EB]">True Positive</p>
              <p className="text-[10px] text-blue-600 tabular-nums">{((cm.tp / totalTest) * 100).toFixed(1)}%</p>
            </div>
          </div>
        </Panel>

        <Panel
          title="ROC Curve"
          subtitle={`Area Under Curve (AUC) = ${model.roc_auc.toFixed(4)}`}
        >
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={model.roc_curve} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                <defs>
                  <linearGradient id="rocFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={COLORS.blue} stopOpacity={0.25} />
                    <stop offset="95%" stopColor={COLORS.blue} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="fpr" type="number" domain={[0, 1]} tick={{ fontSize: 11, fill: '#64748B' }} label={{ value: 'False Positive Rate', position: 'insideBottom', offset: -2, fontSize: 11, fill: '#64748B' }} />
                <YAxis dataKey="tpr" type="number" domain={[0, 1]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="#94A3B8" strokeDasharray="4 4" />
                <Tooltip
                  formatter={(v: unknown) => [Number(v).toFixed(3), 'TPR']}
                  labelFormatter={(l) => `FPR: ${Number(l).toFixed(3)}`}
                  contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Area type="monotone" dataKey="tpr" stroke={COLORS.blue} strokeWidth={2.5} fill="url(#rocFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Feature Importance + Leakage Prevention */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Panel
          title="Feature Importances (Gini Reduction)"
          subtitle="Relative weight of each input feature across all decision trees"
          className="xl:col-span-2"
        >
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={model.feature_importances} layout="vertical" margin={{ top: 4, right: 24, left: 20, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" unit="%" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis type="category" dataKey="label" width={130} tick={{ fontSize: 12, fill: '#334155' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v: unknown) => [`${v}%`, 'Importance']} contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Bar dataKey="importance_pct" radius={[0, 8, 8, 0]}>
                  {model.feature_importances.map((f, idx) => (
                    <Cell key={f.feature} fill={barColors[idx % barColors.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Data Leakage Audit" subtitle="Verified preprocessing boundaries">
          <div className="space-y-4 text-xs">
            <div>
              <p className="font-semibold text-teal-700 mb-2">Included Predictive Features ({model.selected_features.length})</p>
              <ul className="space-y-1.5 font-mono text-[#172554]">
                {model.selected_features.map((f) => (
                  <li key={f} className="flex items-center gap-2 rounded-lg bg-teal-50/60 px-2.5 py-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="font-semibold text-slate-600 mb-2">Excluded Non-Predictive Columns</p>
              <ul className="space-y-1.5 font-mono text-slate-600">
                {model.excluded_features.map((f) => (
                  <li key={f} className="rounded-lg bg-slate-100 px-2.5 py-1.5">
                    {f} {f === 'Failure_Status' ? '(target label)' : '(excluded)'}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Panel>
      </div>

      {/* Run History */}
      <Panel
        title="Training Run History"
        subtitle="Persisted in SQLite each time the Random Forest model is trained"
        action={<TrendingUp className="w-4 h-4 text-[#2563EB]" />}
      >
        <div className="overflow-x-auto -mx-6 px-6">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 font-semibold text-slate-500">
                <th className="py-2.5 pr-4">Run</th>
                <th className="py-2.5 pr-4">Trained At</th>
                <th className="py-2.5 pr-4 text-right">Records</th>
                <th className="py-2.5 pr-4 text-right">Trees / Depth</th>
                <th className="py-2.5 pr-4 text-right">Accuracy</th>
                <th className="py-2.5 pr-4 text-right">Precision</th>
                <th className="py-2.5 pr-4 text-right">Recall</th>
                <th className="py-2.5 pr-4 text-right">F1</th>
                <th className="py-2.5 text-right">ROC AUC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {modelRuns.map((run) => (
                <tr key={run.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-4 font-semibold text-[#2563EB]">#{run.id}</td>
                  <td className="py-2.5 pr-4 font-sans text-slate-600">{formatDateTime(run.trained_at)}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-700">{run.total_records}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-700">{run.n_estimators} / d{run.max_depth}</td>
                  <td className="py-2.5 pr-4 text-right font-semibold text-[#172554]">{formatPct(run.accuracy)}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-700">{formatPct(run.precision)}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-700">{formatPct(run.recall)}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-700">{formatPct(run.f1_score)}</td>
                  <td className="py-2.5 text-right font-semibold text-[#8B5CF6]">{run.roc_auc.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
