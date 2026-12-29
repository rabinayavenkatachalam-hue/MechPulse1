import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { InspectionSchedule, MachineRecord } from '../types';
import { EmptyState, KpiCard, Panel, StatusTag } from './shared';

interface SchedulingViewProps {
  inspections: InspectionSchedule[];
  machines: MachineRecord[];
  preselectedMachine: MachineRecord | null;
  onClearPreselected: () => void;
  onCreateInspection: (payload: {
    machine_id: string;
    priority: 'Urgent' | 'High' | 'Routine';
    scheduled_date: string;
    technician: string;
    task_summary: string;
    notes: string;
  }) => Promise<void>;
  onUpdateInspection: (id: number, updates: Partial<InspectionSchedule>) => Promise<void>;
  onDeleteInspection: (id: number) => Promise<void>;
}

const TECHNICIANS = ['R. Nair', 'K. Patel', 'M. Chen', 'S. Morales', 'D. Okafor', 'A. Novak'];

export function SchedulingView({
  inspections,
  machines,
  preselectedMachine,
  onClearPreselected,
  onCreateInspection,
  onUpdateInspection,
  onDeleteInspection,
}: SchedulingViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'All' | 'Scheduled' | 'In Progress' | 'Completed'>('All');
  const [form, setForm] = useState({
    machine_id: machines[0]?.Machine_ID || '',
    priority: 'High' as 'Urgent' | 'High' | 'Routine',
    scheduled_date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    technician: TECHNICIANS[0],
    task_summary: 'Preventive bearing, temperature & vibration inspection',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (preselectedMachine) {
      setForm({
        machine_id: preselectedMachine.Machine_ID,
        priority: preselectedMachine.risk_level === 'High' ? 'Urgent' : 'High',
        scheduled_date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        technician: TECHNICIANS[0],
        task_summary: preselectedMachine.recommended_action.slice(0, 120) || 'Diagnostic check and calibration',
        notes: `Risk forecast: ${(preselectedMachine.predicted_probability * 100).toFixed(1)}% (${preselectedMachine.risk_level} Risk)`,
      });
      setModalOpen(true);
      onClearPreselected();
    }
  }, [preselectedMachine, onClearPreselected]);

  const counts = useMemo(() => ({
    total: inspections.length,
    scheduled: inspections.filter((i) => i.status === 'Scheduled').length,
    inProgress: inspections.filter((i) => i.status === 'In Progress').length,
    completed: inspections.filter((i) => i.status === 'Completed').length,
  }), [inspections]);

  const filtered = useMemo(
    () => (statusFilter === 'All' ? inspections : inspections.filter((i) => i.status === statusFilter)),
    [inspections, statusFilter],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onCreateInspection(form);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172554] tracking-tight">Inspection Scheduling</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            SQLite-persisted preventive maintenance work orders tied directly to workshop machines
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1d4ed8] shadow-sm whitespace-nowrap"
        >
          <CalendarPlus className="w-4 h-4" />
          New Inspection
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Total Work Orders" value={counts.total} subtext="Stored in SQLite database" icon={Calendar} accent="blue" />
        <KpiCard label="Scheduled" value={counts.scheduled} subtext="Upcoming technician visits" icon={Clock} accent="purple" />
        <KpiCard label="In Progress" value={counts.inProgress} subtext="Active workshop service" icon={Wrench} accent="cyan" />
        <KpiCard label="Completed" value={counts.completed} subtext="Finished inspections" icon={CheckCircle2} accent="teal" />
      </div>

      <Panel
        title="Scheduled Inspections"
        subtitle={`${filtered.length} work orders shown`}
        action={
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['All', 'Scheduled', 'In Progress', 'Completed'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === st ? 'bg-white text-[#172554] shadow-xs' : 'text-slate-600 hover:text-[#172554]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        }
      >
        {filtered.length === 0 ? (
          <EmptyState
            title="No inspections scheduled"
            description="Create a preventive inspection for any machine flagged by the Random Forest model."
            action={
              <button
                onClick={() => setModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1d4ed8]"
              >
                <CalendarPlus className="w-4 h-4" />
                Schedule First Inspection
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto -mx-6 px-6">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">Date</th>
                  <th className="py-2.5 pr-3">Machine</th>
                  <th className="py-2.5 pr-3">Task Summary</th>
                  <th className="py-2.5 pr-3">Technician</th>
                  <th className="py-2.5 pr-3">Priority</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 pr-3 font-mono font-semibold text-[#172554] whitespace-nowrap tabular-nums">
                      {item.scheduled_date}
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-mono font-semibold text-[#2563EB]">{item.machine_id}</p>
                      <p className="text-slate-500 truncate max-w-[160px]">{item.machine_name}</p>
                    </td>
                    <td className="py-3 pr-3 max-w-[260px]">
                      <p className="text-[#172554] font-medium truncate">{item.task_summary}</p>
                      {item.notes && <p className="text-slate-400 truncate mt-0.5">{item.notes}</p>}
                    </td>
                    <td className="py-3 pr-3 text-slate-700 whitespace-nowrap">{item.technician}</td>
                    <td className="py-3 pr-3"><StatusTag status={item.priority} /></td>
                    <td className="py-3 pr-3">
                      <select
                        value={item.status}
                        onChange={(e) => onUpdateInspection(item.id, { status: e.target.value as InspectionSchedule['status'] })}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-[#172554] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                      >
                        <option value="Scheduled">Scheduled</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => onDeleteInspection(item.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        title="Delete inspection"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Create Inspection Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#172554]/35 backdrop-blur-[2px] p-4" onClick={() => setModalOpen(false)}>
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-[#172554]">Schedule Machine Inspection</h3>
              <button onClick={() => setModalOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Machine</label>
                <select
                  value={form.machine_id}
                  onChange={(e) => setForm({ ...form, machine_id: e.target.value })}
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-[#172554]"
                >
                  {machines.map((m) => (
                    <option key={m.Machine_ID} value={m.Machine_ID}>
                      {m.Machine_ID} — {m.Machine_Name} ({m.risk_level} Risk)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Date</label>
                  <input
                    type="date"
                    value={form.scheduled_date}
                    onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })}
                    required
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-[#172554]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value as 'Urgent' | 'High' | 'Routine' })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-[#172554]"
                  >
                    <option value="Urgent">Urgent</option>
                    <option value="High">High</option>
                    <option value="Routine">Routine</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Technician</label>
                  <select
                    value={form.technician}
                    onChange={(e) => setForm({ ...form, technician: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-[#172554]"
                  >
                    {TECHNICIANS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">Task Summary</label>
                <input
                  type="text"
                  value={form.task_summary}
                  onChange={(e) => setForm({ ...form, task_summary: e.target.value })}
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-[#172554]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">Notes (optional)</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-[#172554]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#2563EB] px-4 py-2 font-semibold text-white hover:bg-[#1d4ed8] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Inspection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
