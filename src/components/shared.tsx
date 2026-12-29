import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type { MachineRecord, RiskLevel } from '../types';

export const MACHINE_TYPES = [
  'CNC Mill',
  'Lathe',
  'Hydraulic Press',
  'Air Compressor',
  'Industrial Drill',
  'Conveyor Motor',
];

export const COLORS = {
  blue: '#2563EB',
  navy: '#172554',
  purple: '#8B5CF6',
  teal: '#14B8A6',
  cyan: '#06B6D4',
  emerald: '#10B981',
  amber: '#D97706',
  red: '#DC2626',
  slate: '#64748B',
};

export function formatPct(val: number, decimals = 1): string {
  return `${(val * 100).toFixed(decimals)}%`;
}

export function formatDateTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function pearsonCorr(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  return den === 0 ? 0 : Number((num / den).toFixed(3));
}

export function RiskIndicator({ level }: { level: RiskLevel }) {
  if (level === 'High') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        High Risk
      </span>
    );
  }
  if (level === 'Medium') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        Medium Risk
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 whitespace-nowrap">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
      Low Risk
    </span>
  );
}

export function RiskSurfaceTag({ level }: { level: RiskLevel }) {
  const cls =
    level === 'High'
      ? 'bg-red-50 text-red-700'
      : level === 'Medium'
        ? 'bg-amber-50 text-amber-700'
        : 'bg-teal-50 text-teal-700';
  const Icon = level === 'High' ? ShieldAlert : level === 'Medium' ? AlertTriangle : CheckCircle2;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap ${cls}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {level} Risk
    </span>
  );
}

export function StatusTag({ status }: { status: string }) {
  const styles: Record<string, string> = {
    Open: 'bg-red-50 text-red-700',
    Acknowledged: 'bg-amber-50 text-amber-700',
    Resolved: 'bg-teal-50 text-teal-700',
    Scheduled: 'bg-blue-50 text-blue-700',
    'In Progress': 'bg-purple-50 text-purple-700',
    Completed: 'bg-teal-50 text-teal-700',
    Urgent: 'bg-red-50 text-red-700',
    High: 'bg-amber-50 text-amber-700',
    Routine: 'bg-slate-100 text-slate-700',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium whitespace-nowrap ${styles[status] || 'bg-slate-100 text-slate-700'}`}>
      {status}
    </span>
  );
}

interface KpiCardProps {
  label: string;
  value: string | number;
  subtext: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: 'blue' | 'teal' | 'purple' | 'navy' | 'amber' | 'red' | 'cyan';
}

const ACCENT_MAP: Record<KpiCardProps['accent'], { bg: string; icon: string }> = {
  blue: { bg: 'bg-blue-50', icon: 'text-[#2563EB]' },
  teal: { bg: 'bg-teal-50', icon: 'text-[#14B8A6]' },
  purple: { bg: 'bg-purple-50', icon: 'text-[#8B5CF6]' },
  navy: { bg: 'bg-slate-100', icon: 'text-[#172554]' },
  amber: { bg: 'bg-amber-50', icon: 'text-amber-600' },
  red: { bg: 'bg-red-50', icon: 'text-red-600' },
  cyan: { bg: 'bg-cyan-50', icon: 'text-cyan-600' },
};

export function KpiCard({ label, value, subtext, icon: Icon, accent }: KpiCardProps) {
  const styles = ACCENT_MAP[accent];
  return (
    <div className="bg-white rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,37,84,0.06),0_1px_2px_rgba(23,37,84,0.04)] border border-slate-200/70 transition-all duration-200 hover:shadow-[0_8px_24px_rgba(37,99,235,0.08)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-[#172554] tabular-nums">
            {value}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 leading-snug">{subtext}</p>
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${styles.bg}`}>
          <Icon className={`w-5 h-5 ${styles.icon}`} />
        </div>
      </div>
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`bg-white rounded-2xl shadow-[0_1px_3px_rgba(23,37,84,0.06),0_1px_2px_rgba(23,37,84,0.04)] border border-slate-200/70 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-100">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[#172554]">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="p-6">{children}</div>
    </section>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
      <div className="w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center mb-3">
        <TrendingUp className="w-5 h-5 text-[#2563EB]" />
      </div>
      <p className="text-sm font-semibold text-[#172554]">{title}</p>
      <p className="mt-1 text-xs text-slate-500 max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function computeMachineTypeStats(machines: MachineRecord[]) {
  const map = new Map<string, MachineRecord[]>();
  for (const m of machines) {
    const arr = map.get(m.Machine_Type) || [];
    arr.push(m);
    map.set(m.Machine_Type, arr);
  }
  return Array.from(map.entries()).map(([type, list]) => {
    const total = list.length;
    const low = list.filter((x) => x.risk_level === 'Low').length;
    const medium = list.filter((x) => x.risk_level === 'Medium').length;
    const high = list.filter((x) => x.risk_level === 'High').length;
    const actualFailures = list.filter((x) => x.Failure_Status === 1).length;
    const avgTemp = list.reduce((a, b) => a + b.Temperature, 0) / total;
    const avgVib = list.reduce((a, b) => a + b.Vibration, 0) / total;
    const avgProb = list.reduce((a, b) => a + b.predicted_probability, 0) / total;
    const avgLoad = list.reduce((a, b) => a + b.Load_Percentage, 0) / total;
    return {
      type,
      shortType: type.replace('Hydraulic ', 'Hyd. ').replace('Industrial ', 'Ind. ').replace('Conveyor ', 'Conv. ').replace('Air ', ''),
      total,
      low,
      medium,
      high,
      actualFailures,
      failureRate: Number(((actualFailures / total) * 100).toFixed(1)),
      avgTemp: Number(avgTemp.toFixed(1)),
      avgVib: Number(avgVib.toFixed(2)),
      avgProb: Number((avgProb * 100).toFixed(1)),
      avgLoad: Number(avgLoad.toFixed(1)),
    };
  });
}
