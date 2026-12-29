import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type { MachineRecord, MaintenanceAlert } from '../types';
import {
  EmptyState,
  KpiCard,
  Panel,
  RiskIndicator,
  StatusTag,
  formatDateTime,
} from './shared';

interface AlertsViewProps {
  alerts: MaintenanceAlert[];
  machines: MachineRecord[];
  onUpdateAlert: (id: number, status: MaintenanceAlert['status'], notes?: string) => Promise<void>;
  onSyncAlerts: () => Promise<void>;
  onScheduleMachine: (machine: MachineRecord) => void;
}

export function AlertsView({
  alerts,
  machines,
  onUpdateAlert,
  onSyncAlerts,
  onScheduleMachine,
}: AlertsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | 'Open' | 'Acknowledged' | 'Resolved'>('All');
  const [severityFilter, setSeverityFilter] = useState<'All' | 'High' | 'Medium'>('All');
  const [search, setSearch] = useState('');
  const [syncing, setSyncing] = useState(false);

  const counts = useMemo(() => ({
    open: alerts.filter((a) => a.status === 'Open').length,
    acknowledged: alerts.filter((a) => a.status === 'Acknowledged').length,
    resolved: alerts.filter((a) => a.status === 'Resolved').length,
    high: alerts.filter((a) => a.severity === 'High' && a.status !== 'Resolved').length,
  }), [alerts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alerts.filter((a) => {
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      if (severityFilter !== 'All' && a.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        a.machine_id.toLowerCase().includes(q) ||
        a.machine_name.toLowerCase().includes(q) ||
        a.trigger_metric.toLowerCase().includes(q)
      );
    });
  }, [alerts, statusFilter, severityFilter, search]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncAlerts();
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172554] tracking-tight">Maintenance Alerts</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            SQLite-persisted alerts generated directly from Random Forest failure risk classifications
          </p>
        </div>
        <button
          onClick={handleSync}
          disabled={syncing}
          className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-4 py-2 text-xs font-semibold text-[#172554] hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shadow-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#2563EB] ${syncing ? 'animate-spin' : ''}`} />
          Sync from Predictions
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Open Alerts" value={counts.open} subtext="Awaiting triage or action" icon={AlertTriangle} accent="red" />
        <KpiCard label="Active High Severity" value={counts.high} subtext="Immediate attention priority" icon={ShieldAlert} accent="purple" />
        <KpiCard label="Acknowledged" value={counts.acknowledged} subtext="Assigned to workshop crew" icon={RefreshCw} accent="amber" />
        <KpiCard label="Resolved" value={counts.resolved} subtext="Closed maintenance items" icon={CheckCircle2} accent="teal" />
      </div>

      <Panel
        title="Alert Queue"
        subtitle={`${filtered.length} alerts matching active filters`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search alerts..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 w-44"
              />
            </div>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'All' | 'High' | 'Medium')}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="All">All Severities</option>
              <option value="High">High Only</option>
              <option value="Medium">Medium Only</option>
            </select>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              {(['All', 'Open', 'Acknowledged', 'Resolved'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === s ? 'bg-white text-[#172554] shadow-xs' : 'text-slate-600 hover:text-[#172554]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        }
      >
        {filtered.length === 0 ? (
          <EmptyState
            title="No alerts match these filters"
            description="Adjust your severity or status filter, or sync alerts from the latest model predictions."
          />
        ) : (
          <div className="divide-y divide-slate-100 -mx-6 px-6">
            {filtered.map((alert) => {
              const matched = machines.find((m) => m.Machine_ID === alert.machine_id);
              return (
                <div key={alert.id} className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-mono text-xs font-bold text-[#2563EB]">{alert.machine_id}</span>
                      <span className="text-sm font-semibold text-[#172554]">{alert.machine_name}</span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs text-slate-500">{alert.machine_type}</span>
                      <RiskIndicator level={alert.severity === 'High' ? 'High' : 'Medium'} />
                      <StatusTag status={alert.status} />
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{alert.message}</p>
                    <p className="text-[11px] text-slate-500">
                      Driver: <span className="font-medium text-slate-700">{alert.trigger_metric}</span> · Failure probability:{' '}
                      <span className="font-mono font-semibold text-[#172554] tabular-nums">{(alert.probability * 100).toFixed(1)}%</span> · Updated {formatDateTime(alert.updated_at)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {matched && (
                      <button
                        onClick={() => onScheduleMachine(matched)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#172554] hover:bg-slate-50 whitespace-nowrap"
                      >
                        <CalendarPlus className="w-3.5 h-3.5 text-[#2563EB]" />
                        Schedule
                      </button>
                    )}
                    {alert.status === 'Open' && (
                      <button
                        onClick={() => onUpdateAlert(alert.id, 'Acknowledged')}
                        className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 whitespace-nowrap"
                      >
                        Acknowledge
                      </button>
                    )}
                    {alert.status !== 'Resolved' ? (
                      <button
                        onClick={() => onUpdateAlert(alert.id, 'Resolved')}
                        className="rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 whitespace-nowrap"
                      >
                        Mark Resolved
                      </button>
                    ) : (
                      <button
                        onClick={() => onUpdateAlert(alert.id, 'Open')}
                        className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 whitespace-nowrap"
                      >
                        Reopen
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}
