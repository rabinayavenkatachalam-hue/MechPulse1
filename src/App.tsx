import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Calendar,
  Cpu,
  Database,
  FileText,
  LayoutDashboard,
  Menu,
  Settings,
  Sparkles,
  Wrench,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type {
  AppSettings,
  BootstrapPayload,
  InspectionSchedule,
  MachineRecord,
  MaintenanceAlert,
  NavPage,
} from './types';
import { DashboardView } from './components/DashboardView';
import { DatasetView } from './components/DatasetView';
import { AnalyticsView } from './components/AnalyticsView';
import { MonitoringView } from './components/MonitoringView';
import { PredictionView } from './components/PredictionView';
import { AlertsView } from './components/AlertsView';
import { SchedulingView } from './components/SchedulingView';
import { ModelPerformanceView } from './components/ModelPerformanceView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';

const NAV_ITEMS: { id: NavPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'dataset', label: 'Dataset Management', icon: Database },
  { id: 'analytics', label: 'Data Analytics', icon: BarChart3 },
  { id: 'monitoring', label: 'Machine Monitoring', icon: Activity },
  { id: 'prediction', label: 'Failure Prediction', icon: Sparkles },
  { id: 'alerts', label: 'Maintenance Alerts', icon: Bell },
  { id: 'scheduling', label: 'Inspection Scheduling', icon: Calendar },
  { id: 'performance', label: 'Model Performance', icon: Cpu },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [predictTarget, setPredictTarget] = useState<MachineRecord | null>(null);
  const [scheduleTarget, setScheduleTarget] = useState<MachineRecord | null>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((cur) => (cur?.text === text ? null : cur));
    }, 4500);
  }, []);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/bootstrap');
      if (!resp.ok) throw new Error(`Server responded with ${resp.status}`);
      const json = (await resp.json()) as BootstrapPayload;
      setData(json);
    } catch (err) {
      setError((err as Error).message || 'Unable to load MechPulse workspace data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const handleGenerateDataset = async (count: number, seed: number) => {
    setBusyAction('generate');
    try {
      const resp = await fetch('/api/dataset/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count, seed }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.error || 'Dataset generation failed');
      setData(json as BootstrapPayload);
      showToast('success', json.message);
    } catch (err) {
      showToast('error', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleTrainModel = async (params?: { n_estimators?: number; max_depth?: number; test_size?: number }) => {
    setBusyAction('train');
    try {
      const resp = await fetch('/api/model/train', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params || {}),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.error || 'Model training failed');
      setData(json as BootstrapPayload);
      showToast('success', json.message);
    } catch (err) {
      showToast('error', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateAlert = async (id: number, status: MaintenanceAlert['status'], notes?: string) => {
    try {
      const resp = await fetch(`/api/alerts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, notes }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.error || 'Failed to update alert');
      setData((prev) => (prev ? { ...prev, alerts: json.alerts } : prev));
      showToast('success', `Alert marked as ${status}.`);
    } catch (err) {
      showToast('error', (err as Error).message);
    }
  };

  const handleSyncAlerts = async () => {
    try {
      const resp = await fetch('/api/alerts/sync', { method: 'POST' });
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.error || 'Failed to sync alerts');
      setData((prev) => (prev ? { ...prev, alerts: json.alerts } : prev));
      showToast('success', 'Alert queue synced from latest model predictions.');
    } catch (err) {
      showToast('error', (err as Error).message);
    }
  };

  const handleCreateInspection = async (payload: {
    machine_id: string;
    priority: 'Urgent' | 'High' | 'Routine';
    scheduled_date: string;
    technician: string;
    task_summary: string;
    notes: string;
  }) => {
    try {
      const resp = await fetch('/api/inspections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.error || 'Failed to schedule inspection');
      setData((prev) => (prev ? { ...prev, inspections: json.inspections } : prev));
      showToast('success', `Inspection scheduled for ${payload.machine_id}.`);
    } catch (err) {
      showToast('error', (err as Error).message);
    }
  };

  const handleUpdateInspection = async (id: number, updates: Partial<InspectionSchedule>) => {
    try {
      const resp = await fetch(`/api/inspections/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.error || 'Failed to update inspection');
      setData((prev) => (prev ? { ...prev, inspections: json.inspections } : prev));
      showToast('success', 'Inspection updated.');
    } catch (err) {
      showToast('error', (err as Error).message);
    }
  };

  const handleDeleteInspection = async (id: number) => {
    try {
      const resp = await fetch(`/api/inspections/${id}`, { method: 'DELETE' });
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.error || 'Failed to delete inspection');
      setData((prev) => (prev ? { ...prev, inspections: json.inspections } : prev));
      showToast('success', 'Inspection removed.');
    } catch (err) {
      showToast('error', (err as Error).message);
    }
  };

  const handleSaveSettings = async (updates: Partial<AppSettings>) => {
    try {
      const resp = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.error || 'Failed to save settings');
      setData((prev) => (prev ? { ...prev, settings: json.settings, machines: json.machines } : prev));
      showToast('success', 'Settings saved and risk tiers updated.');
    } catch (err) {
      showToast('error', (err as Error).message);
    }
  };

  const handlePredictMachine = (machine: MachineRecord) => {
    setPredictTarget(machine);
    setActivePage('prediction');
  };

  const handleScheduleMachine = (machine: MachineRecord) => {
    setScheduleTarget(machine);
    setActivePage('scheduling');
  };

  const openAlertsCount = data ? data.alerts.filter((a) => a.status === 'Open').length : 0;
  const activeNav = NAV_ITEMS.find((i) => i.id === activePage) || NAV_ITEMS[0];

  const SidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200/80">
      {/* Brand Header */}
      <div className="flex items-center gap-3 px-5 h-16 border-b border-slate-100 shrink-0">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#8B5CF6] flex items-center justify-center shadow-sm shrink-0">
          <Wrench className="w-4 h-4 text-white" />
        </div>
        <div className="min-w-0">
          <p className="text-base font-bold tracking-tight text-[#172554] leading-none">MechPulse</p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">Failure Forecaster</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActivePage(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-[#2563EB]/10 to-[#8B5CF6]/10 text-[#2563EB]'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-[#172554]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#2563EB]' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'alerts' && openAlertsCount > 0 && (
                <span className="text-[11px] font-semibold tabular-nums text-red-700 bg-red-50 px-1.5 py-0.5 rounded-md">
                  {openAlertsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Synthetic Dataset Footer Note */}
      <div className="p-4 border-t border-slate-100 shrink-0">
        <div className="rounded-xl bg-[#F7F9FC] p-3">
          <p className="text-[11px] font-semibold text-[#172554]">Synthetic Demo Dataset</p>
          <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
            {data ? `${data.dataset.total_records} records · Seed ${data.dataset.seed}` : 'Loading CSV...'}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#172554] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#172554]/35 backdrop-blur-[2px]" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 max-w-[82vw] h-full shadow-2xl">
            {SidebarContent}
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-4 right-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#172554] truncate">{activeNav.label}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline text-xs text-slate-500 whitespace-nowrap">
              {data?.dataset.label || 'MechPulse Synthetic Demo Dataset'}
            </span>
            <button
              onClick={() => setActivePage('prediction')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1d4ed8] transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Predict Failure
            </button>
          </div>
        </header>

        {/* Viewport Body */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {loading ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-40 rounded-2xl bg-slate-200/70" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 rounded-2xl bg-white border border-slate-200/60" />
                ))}
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                <div className="xl:col-span-2 h-80 rounded-2xl bg-white border border-slate-200/60" />
                <div className="h-80 rounded-2xl bg-white border border-slate-200/60" />
              </div>
            </div>
          ) : error || !data ? (
            <div className="rounded-2xl bg-white border border-red-200 p-8 text-center max-w-lg mx-auto mt-12">
              <AlertCircle className="w-8 h-8 text-red-600 mx-auto mb-3" />
              <h2 className="text-base font-bold text-[#172554]">Could not load MechPulse data</h2>
              <p className="mt-1 text-xs text-slate-500">{error || 'No dataset payload returned from server.'}</p>
              <button
                onClick={loadBootstrap}
                className="mt-4 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1d4ed8]"
              >
                Retry Connection
              </button>
            </div>
          ) : (
            <>
              {activePage === 'dashboard' && (
                <DashboardView
                  machines={data.machines}
                  dataset={data.dataset}
                  model={data.model}
                  alerts={data.alerts}
                  onNavigate={setActivePage}
                  onPredictMachine={handlePredictMachine}
                />
              )}
              {activePage === 'dataset' && (
                <DatasetView
                  machines={data.machines}
                  dataset={data.dataset}
                  model={data.model}
                  busyAction={busyAction}
                  onGenerateDataset={handleGenerateDataset}
                  onTrainModel={() => handleTrainModel()}
                />
              )}
              {activePage === 'analytics' && <AnalyticsView machines={data.machines} />}
              {activePage === 'monitoring' && (
                <MonitoringView
                  machines={data.machines}
                  settings={data.settings}
                  onPredictMachine={handlePredictMachine}
                  onScheduleMachine={handleScheduleMachine}
                />
              )}
              {activePage === 'prediction' && (
                <PredictionView
                  machines={data.machines}
                  settings={data.settings}
                  preselectedMachine={predictTarget}
                  onScheduleMachine={handleScheduleMachine}
                />
              )}
              {activePage === 'alerts' && (
                <AlertsView
                  alerts={data.alerts}
                  machines={data.machines}
                  onUpdateAlert={handleUpdateAlert}
                  onSyncAlerts={handleSyncAlerts}
                  onScheduleMachine={handleScheduleMachine}
                />
              )}
              {activePage === 'scheduling' && (
                <SchedulingView
                  inspections={data.inspections}
                  machines={data.machines}
                  preselectedMachine={scheduleTarget}
                  onClearPreselected={() => setScheduleTarget(null)}
                  onCreateInspection={handleCreateInspection}
                  onUpdateInspection={handleUpdateInspection}
                  onDeleteInspection={handleDeleteInspection}
                />
              )}
              {activePage === 'performance' && (
                <ModelPerformanceView
                  model={data.model}
                  modelRuns={data.model_runs}
                  busyAction={busyAction}
                  onTrainModel={() => handleTrainModel()}
                />
              )}
              {activePage === 'reports' && (
                <ReportsView
                  machines={data.machines}
                  dataset={data.dataset}
                  model={data.model}
                  alerts={data.alerts}
                  inspections={data.inspections}
                  settings={data.settings}
                />
              )}
              {activePage === 'settings' && (
                <SettingsView
                  settings={data.settings}
                  busyAction={busyAction}
                  onSaveSettings={handleSaveSettings}
                  onTrainWithParams={async (params) => {
                    await handleSaveSettings(params);
                    await handleTrainModel(params);
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl px-4 py-3 text-xs font-semibold shadow-xl border transition-all ${
            toast.type === 'success'
              ? 'bg-white text-[#172554] border-teal-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#14B8A6] shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
