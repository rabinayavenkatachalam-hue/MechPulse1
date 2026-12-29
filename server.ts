import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { DatabaseSync } from 'node:sqlite';

const execFileAsync = promisify(execFile);

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, 'data');
const CSV_PATH = path.join(DATA_DIR, 'mechpulse_machine_dataset.csv');
const MODEL_PATH = path.join(DATA_DIR, 'mechpulse_rf_model.pkl');
const META_PATH = path.join(DATA_DIR, 'mechpulse_model_meta.json');
const DB_PATH = path.join(DATA_DIR, 'mechpulse.db');
const GEN_SCRIPT = path.join(ROOT, 'python', 'generate_dataset.py');
const ML_SCRIPT = path.join(ROOT, 'python', 'ml_engine.py');

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS machines (
    machine_id TEXT PRIMARY KEY,
    machine_name TEXT NOT NULL,
    machine_type TEXT NOT NULL,
    temperature REAL NOT NULL,
    vibration REAL NOT NULL,
    operating_hours INTEGER NOT NULL,
    load_percentage REAL NOT NULL,
    pressure REAL NOT NULL,
    maintenance_history INTEGER NOT NULL,
    last_maintenance_date TEXT NOT NULL,
    failure_status INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS predictions (
    machine_id TEXT PRIMARY KEY,
    predicted_probability REAL NOT NULL,
    predicted_label INTEGER NOT NULL,
    risk_level TEXT NOT NULL,
    summary TEXT NOT NULL,
    recommended_action TEXT NOT NULL,
    factors_json TEXT NOT NULL,
    checklist_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    machine_id TEXT NOT NULL,
    machine_name TEXT NOT NULL,
    machine_type TEXT NOT NULL,
    severity TEXT NOT NULL,
    probability REAL NOT NULL,
    trigger_metric TEXT NOT NULL,
    message TEXT NOT NULL,
    recommended_action TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Open',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS inspections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    machine_id TEXT NOT NULL,
    machine_name TEXT NOT NULL,
    machine_type TEXT NOT NULL,
    priority TEXT NOT NULL,
    scheduled_date TEXT NOT NULL,
    technician TEXT NOT NULL,
    task_summary TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Scheduled',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS model_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trained_at TEXT NOT NULL,
    total_records INTEGER NOT NULL,
    n_estimators INTEGER NOT NULL,
    max_depth INTEGER NOT NULL,
    test_size REAL NOT NULL,
    accuracy REAL NOT NULL,
    precision REAL NOT NULL,
    recall REAL NOT NULL,
    f1_score REAL NOT NULL,
    roc_auc REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

interface AppSettings {
  workshop_name: string;
  dataset_seed: number;
  dataset_count: number;
  low_risk_threshold: number;
  high_risk_threshold: number;
  n_estimators: number;
  max_depth: number;
  test_size: number;
  temp_warning_c: number;
  vibration_warning_mms: number;
  auto_generate_alerts: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
  workshop_name: 'MechPulse Precision Workshop',
  dataset_seed: 42,
  dataset_count: 300,
  low_risk_threshold: 0.35,
  high_risk_threshold: 0.65,
  n_estimators: 60,
  max_depth: 7,
  test_size: 0.2,
  temp_warning_c: 75,
  vibration_warning_mms: 4.5,
  auto_generate_alerts: true,
};

function getSettings(): AppSettings {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    try {
      out[r.key] = JSON.parse(r.value);
    } catch {
      out[r.key] = r.value;
    }
  }
  return out as unknown as AppSettings;
}

function saveSettings(partial: Partial<AppSettings>): AppSettings {
  const current = getSettings();
  const next: AppSettings = {
    workshop_name: typeof partial.workshop_name === 'string' && partial.workshop_name.trim()
      ? partial.workshop_name.trim().slice(0, 80)
      : current.workshop_name,
    dataset_seed: Number.isFinite(Number(partial.dataset_seed))
      ? Math.max(1, Math.min(999999, Math.round(Number(partial.dataset_seed))))
      : current.dataset_seed,
    dataset_count: Number.isFinite(Number(partial.dataset_count))
      ? Math.max(50, Math.min(1000, Math.round(Number(partial.dataset_count))))
      : current.dataset_count,
    low_risk_threshold: Number.isFinite(Number(partial.low_risk_threshold))
      ? Math.max(0.1, Math.min(0.6, Number(partial.low_risk_threshold)))
      : current.low_risk_threshold,
    high_risk_threshold: Number.isFinite(Number(partial.high_risk_threshold))
      ? Math.max(0.4, Math.min(0.95, Number(partial.high_risk_threshold)))
      : current.high_risk_threshold,
    n_estimators: Number.isFinite(Number(partial.n_estimators))
      ? Math.max(10, Math.min(200, Math.round(Number(partial.n_estimators))))
      : current.n_estimators,
    max_depth: Number.isFinite(Number(partial.max_depth))
      ? Math.max(3, Math.min(14, Math.round(Number(partial.max_depth))))
      : current.max_depth,
    test_size: Number.isFinite(Number(partial.test_size))
      ? Math.max(0.1, Math.min(0.4, Number(partial.test_size)))
      : current.test_size,
    temp_warning_c: Number.isFinite(Number(partial.temp_warning_c))
      ? Math.max(40, Math.min(115, Number(partial.temp_warning_c)))
      : current.temp_warning_c,
    vibration_warning_mms: Number.isFinite(Number(partial.vibration_warning_mms))
      ? Math.max(1.5, Math.min(12, Number(partial.vibration_warning_mms)))
      : current.vibration_warning_mms,
    auto_generate_alerts: typeof partial.auto_generate_alerts === 'boolean'
      ? partial.auto_generate_alerts
      : current.auto_generate_alerts,
  };

  if (next.low_risk_threshold >= next.high_risk_threshold) {
    next.low_risk_threshold = Math.max(0.1, Number((next.high_risk_threshold - 0.15).toFixed(2)));
  }

  const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const [k, v] of Object.entries(next)) {
    upsert.run(k, JSON.stringify(v));
  }

  // Reclassify risk levels in predictions table to match new thresholds
  if (next.low_risk_threshold !== current.low_risk_threshold || next.high_risk_threshold !== current.high_risk_threshold) {
    const preds = db.prepare('SELECT machine_id, predicted_probability FROM predictions').all() as { machine_id: string; predicted_probability: number }[];
    const upd = db.prepare('UPDATE predictions SET risk_level = ? WHERE machine_id = ?');
    for (const p of preds) {
      const rl = p.predicted_probability >= next.high_risk_threshold ? 'High' : p.predicted_probability >= next.low_risk_threshold ? 'Medium' : 'Low';
      upd.run(rl, p.machine_id);
    }
  }

  return next;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur);
  return result;
}

function readCsvRecords(): Record<string, string>[] {
  if (!fs.existsSync(CSV_PATH)) return [];
  const raw = fs.readFileSync(CSV_PATH, 'utf-8').trim();
  if (!raw) return [];
  const lines = raw.split(/\r?\n/);
  const headers = parseCsvLine(lines[0]);
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const vals = parseCsvLine(lines[i]);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    rows.push(obj);
  }
  return rows;
}

function syncMachinesFromCsv() {
  const rows = readCsvRecords();
  db.exec('DELETE FROM machines');
  const insert = db.prepare(`
    INSERT INTO machines (
      machine_id, machine_name, machine_type, temperature, vibration,
      operating_hours, load_percentage, pressure, maintenance_history,
      last_maintenance_date, failure_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const r of rows) {
    insert.run(
      r.Machine_ID,
      r.Machine_Name,
      r.Machine_Type,
      Number(r.Temperature),
      Number(r.Vibration),
      Math.round(Number(r.Operating_Hours)),
      Number(r.Load_Percentage),
      Number(r.Pressure),
      Math.round(Number(r.Maintenance_History)),
      r.Last_Maintenance_Date,
      Math.round(Number(r.Failure_Status)),
    );
  }
}

function setMetaKey(key: string, value: string) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(`__meta_${key}`, JSON.stringify(value));
}

function getMetaKey(key: string, fallback: string): string {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(`__meta_${key}`) as { value: string } | undefined;
  if (!row) return fallback;
  try {
    return String(JSON.parse(row.value));
  } catch {
    return row.value;
  }
}

function syncAlertsFromPredictions(replaceExisting: boolean) {
  const now = new Date().toISOString();
  const rows = db.prepare(`
    SELECT m.machine_id, m.machine_name, m.machine_type, m.temperature, m.vibration, m.pressure,
           p.predicted_probability, p.risk_level, p.summary, p.recommended_action, p.factors_json
    FROM machines m
    JOIN predictions p ON m.machine_id = p.machine_id
    WHERE p.risk_level IN ('High', 'Medium')
    ORDER BY p.predicted_probability DESC
    LIMIT 60
  `).all() as Array<{
    machine_id: string;
    machine_name: string;
    machine_type: string;
    temperature: number;
    vibration: number;
    pressure: number;
    predicted_probability: number;
    risk_level: string;
    summary: string;
    recommended_action: string;
    factors_json: string;
  }>;

  if (replaceExisting) {
    db.exec('DELETE FROM alerts');
  }

  const existingIds = new Set(
    (db.prepare('SELECT machine_id FROM alerts').all() as { machine_id: string }[]).map((r) => r.machine_id),
  );

  const insert = db.prepare(`
    INSERT INTO alerts (
      machine_id, machine_name, machine_type, severity, probability,
      trigger_metric, message, recommended_action, status, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const row of rows) {
    if (!replaceExisting && existingIds.has(row.machine_id)) continue;
    let trigger = `Temperature ${row.temperature}°C`;
    try {
      const factors = JSON.parse(row.factors_json) as Array<{ feature: string; value: number; unit: string }>;
      if (factors.length > 0) {
        trigger = `${factors[0].feature.replace('_', ' ')}: ${factors[0].value} ${factors[0].unit}`;
      }
    } catch {
      // keep default trigger
    }
    insert.run(
      row.machine_id,
      row.machine_name,
      row.machine_type,
      row.risk_level === 'High' ? 'High' : 'Medium',
      Number(row.predicted_probability.toFixed(4)),
      trigger,
      row.summary,
      row.recommended_action,
      'Open',
      '',
      now,
      now,
    );
  }
}

function seedInspectionsIfEmpty() {
  const cnt = (db.prepare('SELECT COUNT(*) AS c FROM inspections').get() as { c: number }).c;
  if (cnt > 0) return;

  const topRisk = db.prepare(`
    SELECT m.machine_id, m.machine_name, m.machine_type, p.risk_level, p.predicted_probability
    FROM machines m
    JOIN predictions p ON m.machine_id = p.machine_id
    WHERE p.risk_level = 'High'
    ORDER BY p.predicted_probability DESC
    LIMIT 6
  `).all() as Array<{
    machine_id: string;
    machine_name: string;
    machine_type: string;
    risk_level: string;
    predicted_probability: number;
  }>;

  const technicians = ['R. Nair', 'K. Patel', 'M. Chen', 'S. Morales', 'D. Okafor', 'A. Novak'];
  const tasks = [
    'Full bearing & thermal dissipation inspection',
    'Vibration spectrum check and coupling alignment',
    'Pressure relief valve and hydraulic seal audit',
    'Load balancing calibration & lubrication service',
    'Electrical drive thermal imaging & mount torque',
    'Scheduled preventive overhaul and sensor verification',
  ];
  const statuses = ['Scheduled', 'Scheduled', 'In Progress', 'Scheduled', 'Completed', 'Scheduled'];
  const now = new Date();

  const insert = db.prepare(`
    INSERT INTO inspections (
      machine_id, machine_name, machine_type, priority, scheduled_date,
      technician, task_summary, status, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  topRisk.forEach((m, i) => {
    const d = new Date(now.getTime() + (i + 1) * 24 * 60 * 60 * 1000);
    const dateStr = d.toISOString().slice(0, 10);
    insert.run(
      m.machine_id,
      m.machine_name,
      m.machine_type,
      i < 2 ? 'Urgent' : i < 4 ? 'High' : 'Routine',
      dateStr,
      technicians[i % technicians.length],
      tasks[i % tasks.length],
      statuses[i % statuses.length],
      `Auto-flagged from Random Forest risk forecast (${(m.predicted_probability * 100).toFixed(1)}% probability).`,
      now.toISOString(),
    );
  });
}

async function runGenerateDataset(count: number, seed: number) {
  const { stdout } = await execFileAsync('python3', [
    GEN_SCRIPT,
    '--output', CSV_PATH,
    '--count', String(count),
    '--seed', String(seed),
  ], { maxBuffer: 10 * 1024 * 1024 });
  const parsed = JSON.parse(stdout);
  setMetaKey('dataset_seed', String(seed));
  setMetaKey('dataset_generated_at', parsed.generated_at || new Date().toISOString());
  syncMachinesFromCsv();
  return parsed;
}

async function runTrainModel(opts?: {
  n_estimators?: number;
  max_depth?: number;
  test_size?: number;
  seed?: number;
  low_thr?: number;
  high_thr?: number;
  replace_alerts?: boolean;
}) {
  const settings = getSettings();
  const nEstimators = opts?.n_estimators ?? settings.n_estimators;
  const maxDepth = opts?.max_depth ?? settings.max_depth;
  const testSize = opts?.test_size ?? settings.test_size;
  const seed = opts?.seed ?? settings.dataset_seed;
  const lowThr = opts?.low_thr ?? settings.low_risk_threshold;
  const highThr = opts?.high_thr ?? settings.high_risk_threshold;

  const { stdout } = await execFileAsync('python3', [
    ML_SCRIPT,
    'train',
    '--csv', CSV_PATH,
    '--model', MODEL_PATH,
    '--meta', META_PATH,
    '--estimators', String(nEstimators),
    '--max-depth', String(maxDepth),
    '--test-size', String(testSize),
    '--seed', String(seed),
    '--low-thr', String(lowThr),
    '--high-thr', String(highThr),
  ], { maxBuffer: 25 * 1024 * 1024 });

  const result = JSON.parse(stdout);
  if (!result.ok) {
    throw new Error(result.error || 'Model training failed');
  }

  const now = new Date().toISOString();
  db.exec('DELETE FROM predictions');
  const insertPred = db.prepare(`
    INSERT INTO predictions (
      machine_id, predicted_probability, predicted_label, risk_level,
      summary, recommended_action, factors_json, checklist_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const p of result.predictions) {
    insertPred.run(
      p.machine_id,
      Number(p.predicted_probability),
      Number(p.predicted_label),
      p.risk_level,
      p.summary,
      p.recommended_action,
      JSON.stringify(p.factors || []),
      JSON.stringify(p.checklist || []),
      now,
    );
  }

  const m = result.metrics;
  db.prepare(`
    INSERT INTO model_runs (
      trained_at, total_records, n_estimators, max_depth, test_size,
      accuracy, precision, recall, f1_score, roc_auc
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    m.trained_at,
    m.total_records,
    m.hyperparameters.n_estimators,
    m.hyperparameters.max_depth,
    m.hyperparameters.test_size,
    m.accuracy,
    m.precision,
    m.recall,
    m.f1_score,
    m.roc_auc,
  );

  if (settings.auto_generate_alerts || opts?.replace_alerts) {
    syncAlertsFromPredictions(Boolean(opts?.replace_alerts));
  }

  return result.metrics;
}

function computeDatasetInfo() {
  const rows = readCsvRecords();
  const colNames = rows.length > 0 ? Object.keys(rows[0]) : [
    'Machine_ID',
    'Machine_Name',
    'Machine_Type',
    'Temperature',
    'Vibration',
    'Operating_Hours',
    'Load_Percentage',
    'Pressure',
    'Maintenance_History',
    'Last_Maintenance_Date',
    'Failure_Status',
  ];

  const numericCols = new Set([
    'Temperature',
    'Vibration',
    'Operating_Hours',
    'Load_Percentage',
    'Pressure',
    'Maintenance_History',
    'Failure_Status',
  ]);
  const excludedCols = new Set(['Machine_ID', 'Machine_Name', 'Last_Maintenance_Date']);

  let totalMissing = 0;
  const seenSignatures = new Set<string>();
  let duplicates = 0;

  for (const r of rows) {
    const sig = colNames.map((c) => r[c] ?? '').join('|');
    if (seenSignatures.has(sig)) duplicates++;
    else seenSignatures.add(sig);
    for (const c of colNames) {
      if (r[c] === undefined || r[c] === null || String(r[c]).trim() === '') {
        totalMissing++;
      }
    }
  }

  const columns = colNames.map((name) => {
    const vals = rows.map((r) => String(r[name] ?? '').trim());
    const missing = vals.filter((v) => v === '').length;
    const nonEmpty = vals.filter((v) => v !== '');
    const unique = new Set(nonEmpty).size;
    const role = name === 'Failure_Status'
      ? 'Target Variable'
      : excludedCols.has(name)
        ? 'Identifier (Excluded)'
        : 'Predictive Feature';

    if (numericCols.has(name) && nonEmpty.length > 0) {
      const nums = nonEmpty.map((v) => Number(v)).filter((n) => Number.isFinite(n));
      const min = Math.min(...nums);
      const max = Math.max(...nums);
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      return {
        name,
        dtype: name === 'Operating_Hours' || name === 'Maintenance_History' || name === 'Failure_Status' ? 'int64' : 'float64',
        missing,
        unique,
        min: Number(min.toFixed(2)),
        max: Number(max.toFixed(2)),
        mean: Number(mean.toFixed(2)),
        role,
      };
    }

    return {
      name,
      dtype: name === 'Last_Maintenance_Date' ? 'date' : 'string',
      missing,
      unique,
      role,
    };
  });

  const failureCount = rows.filter((r) => Number(r.Failure_Status) === 1).length;
  const normalCount = rows.length - failureCount;

  return {
    file_name: 'mechpulse_machine_dataset.csv',
    label: 'MechPulse Synthetic Demo Dataset',
    total_records: rows.length,
    total_columns: colNames.length,
    missing_values: totalMissing,
    duplicate_records: duplicates,
    failure_count: failureCount,
    normal_count: normalCount,
    failure_rate: rows.length ? Number(((failureCount / rows.length) * 100).toFixed(1)) : 0,
    seed: Number(getMetaKey('dataset_seed', String(DEFAULT_SETTINGS.dataset_seed))),
    generated_at: getMetaKey('dataset_generated_at', new Date().toISOString()),
    columns,
  };
}

function getMachinesWithPredictions() {
  const rows = db.prepare(`
    SELECT m.*, p.predicted_probability, p.predicted_label, p.risk_level,
           p.summary, p.recommended_action, p.factors_json, p.checklist_json
    FROM machines m
    LEFT JOIN predictions p ON m.machine_id = p.machine_id
    ORDER BY m.machine_id ASC
  `).all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    Machine_ID: String(r.machine_id),
    Machine_Name: String(r.machine_name),
    Machine_Type: String(r.machine_type),
    Temperature: Number(r.temperature),
    Vibration: Number(r.vibration),
    Operating_Hours: Number(r.operating_hours),
    Load_Percentage: Number(r.load_percentage),
    Pressure: Number(r.pressure),
    Maintenance_History: Number(r.maintenance_history),
    Last_Maintenance_Date: String(r.last_maintenance_date),
    Failure_Status: Number(r.failure_status),
    predicted_probability: Number(r.predicted_probability ?? 0),
    predicted_label: Number(r.predicted_label ?? 0),
    risk_level: String(r.risk_level ?? 'Low'),
    summary: String(r.summary ?? ''),
    recommended_action: String(r.recommended_action ?? ''),
    factors: (() => {
      try {
        return JSON.parse(String(r.factors_json ?? '[]'));
      } catch {
        return [];
      }
    })(),
    checklist: (() => {
      try {
        return JSON.parse(String(r.checklist_json ?? '[]'));
      } catch {
        return [];
      }
    })(),
  }));
}

function getModelMeta() {
  if (!fs.existsSync(META_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(META_PATH, 'utf-8'));
  } catch {
    return null;
  }
}

async function ensureInitialized() {
  const machineCount = (db.prepare('SELECT COUNT(*) AS c FROM machines').get() as { c: number }).c;
  const predCount = (db.prepare('SELECT COUNT(*) AS c FROM predictions').get() as { c: number }).c;
  const settings = getSettings();

  if (!fs.existsSync(CSV_PATH)) {
    await runGenerateDataset(settings.dataset_count, settings.dataset_seed);
  } else if (machineCount === 0) {
    syncMachinesFromCsv();
  }

  if (!fs.existsSync(MODEL_PATH) || !fs.existsSync(META_PATH) || predCount === 0) {
    await runTrainModel({ replace_alerts: true });
  }

  const alertCount = (db.prepare('SELECT COUNT(*) AS c FROM alerts').get() as { c: number }).c;
  if (alertCount === 0) {
    syncAlertsFromPredictions(false);
  }

  seedInspectionsIfEmpty();
}

function getBootstrapPayload() {
  const machines = getMachinesWithPredictions();
  const dataset = computeDatasetInfo();
  const model = getModelMeta();
  const model_runs = db.prepare('SELECT * FROM model_runs ORDER BY id DESC LIMIT 12').all();
  const alerts = db.prepare('SELECT * FROM alerts ORDER BY probability DESC, id DESC').all();
  const inspections = db.prepare('SELECT * FROM inspections ORDER BY scheduled_date ASC, id DESC').all();
  const settings = getSettings();
  return { machines, dataset, model, model_runs, alerts, inspections, settings };
}

function csvEscape(v: unknown): string {
  const s = String(v ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Lightweight health check responds immediately for Cloud Run readiness probes
  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });
  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  // Start dataset/ML initialization in the background so port binding is never delayed
  const initPromise = ensureInitialized().catch((err) => {
    console.error('Background initialization warning:', err);
  });

  app.use('/api', async (req: Request, _res: Response, next) => {
    if (req.path === '/health') {
      next();
      return;
    }
    await initPromise;
    next();
  });

  app.get('/api/bootstrap', (_req: Request, res: Response) => {
    try {
      res.json(getBootstrapPayload());
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/dataset/generate', async (req: Request, res: Response) => {
    try {
      const settings = getSettings();
      const count = Number.isFinite(Number(req.body?.count))
        ? Math.max(50, Math.min(1000, Math.round(Number(req.body.count))))
        : settings.dataset_count;
      const seed = Number.isFinite(Number(req.body?.seed))
        ? Math.max(1, Math.min(999999, Math.round(Number(req.body.seed))))
        : settings.dataset_seed;

      saveSettings({ dataset_count: count, dataset_seed: seed });
      await runGenerateDataset(count, seed);
      await runTrainModel({ seed, replace_alerts: true });

      res.json({
        ok: true,
        message: `Generated ${count} synthetic workshop machine records (seed ${seed}) and retrained Random Forest model.`,
        ...getBootstrapPayload(),
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/dataset/download', (_req: Request, res: Response) => {
    if (!fs.existsSync(CSV_PATH)) {
      res.status(404).json({ error: 'Dataset file not found. Generate the dataset first.' });
      return;
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mechpulse_machine_dataset.csv"');
    res.sendFile(CSV_PATH);
  });

  app.post('/api/model/train', async (req: Request, res: Response) => {
    try {
      const settings = getSettings();
      const n_estimators = Number.isFinite(Number(req.body?.n_estimators))
        ? Math.max(10, Math.min(200, Math.round(Number(req.body.n_estimators))))
        : settings.n_estimators;
      const max_depth = Number.isFinite(Number(req.body?.max_depth))
        ? Math.max(3, Math.min(14, Math.round(Number(req.body.max_depth))))
        : settings.max_depth;
      const test_size = Number.isFinite(Number(req.body?.test_size))
        ? Math.max(0.1, Math.min(0.4, Number(req.body.test_size)))
        : settings.test_size;

      saveSettings({ n_estimators, max_depth, test_size });
      const metrics = await runTrainModel({ n_estimators, max_depth, test_size, replace_alerts: true });

      res.json({
        ok: true,
        message: `Random Forest model trained (${n_estimators} trees, max depth ${max_depth}). Held-out accuracy: ${(metrics.accuracy * 100).toFixed(1)}%.`,
        ...getBootstrapPayload(),
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/predict', async (req: Request, res: Response) => {
    try {
      const settings = getSettings();
      const body = req.body ?? {};
      const payload = {
        Machine_Type: String(body.Machine_Type ?? 'CNC Mill'),
        Temperature: Number(body.Temperature),
        Vibration: Number(body.Vibration),
        Operating_Hours: Number(body.Operating_Hours),
        Load_Percentage: Number(body.Load_Percentage),
        Pressure: Number(body.Pressure),
        Maintenance_History: Number(body.Maintenance_History),
      };

      const requiredNums = ['Temperature', 'Vibration', 'Operating_Hours', 'Load_Percentage', 'Pressure', 'Maintenance_History'] as const;
      for (const field of requiredNums) {
        if (!Number.isFinite(payload[field])) {
          res.status(400).json({ error: `Invalid numeric value for ${field}` });
          return;
        }
      }

      const { stdout } = await execFileAsync('python3', [
        ML_SCRIPT,
        'predict',
        '--model', MODEL_PATH,
        '--input-json', JSON.stringify(payload),
        '--low-thr', String(settings.low_risk_threshold),
        '--high-thr', String(settings.high_risk_threshold),
      ]);

      const result = JSON.parse(stdout);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/alerts/:id', (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const existing = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Alert not found' });
        return;
      }

      const validStatuses = ['Open', 'Acknowledged', 'Resolved'];
      const status = validStatuses.includes(String(req.body?.status))
        ? String(req.body.status)
        : String(existing.status);
      const notes = typeof req.body?.notes === 'string'
        ? req.body.notes.slice(0, 500)
        : String(existing.notes ?? '');

      db.prepare('UPDATE alerts SET status = ?, notes = ?, updated_at = ? WHERE id = ?')
        .run(status, notes, new Date().toISOString(), id);

      const alerts = db.prepare('SELECT * FROM alerts ORDER BY probability DESC, id DESC').all();
      res.json({ ok: true, alerts });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/alerts/sync', (_req: Request, res: Response) => {
    try {
      syncAlertsFromPredictions(false);
      const alerts = db.prepare('SELECT * FROM alerts ORDER BY probability DESC, id DESC').all();
      res.json({ ok: true, alerts });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/inspections', (req: Request, res: Response) => {
    try {
      const machineId = String(req.body?.machine_id ?? '').trim();
      const machine = db.prepare('SELECT machine_id, machine_name, machine_type FROM machines WHERE machine_id = ?').get(machineId) as {
        machine_id: string;
        machine_name: string;
        machine_type: string;
      } | undefined;

      if (!machine) {
        res.status(400).json({ error: 'Selected machine was not found in the active dataset.' });
        return;
      }

      const priority = ['Urgent', 'High', 'Routine'].includes(String(req.body?.priority))
        ? String(req.body.priority)
        : 'High';
      const scheduledDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.scheduled_date ?? ''))
        ? String(req.body.scheduled_date)
        : new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
      const technician = String(req.body?.technician ?? 'R. Nair').trim().slice(0, 60) || 'R. Nair';
      const taskSummary = String(req.body?.task_summary ?? 'Preventive diagnostic inspection').trim().slice(0, 200);
      const notes = String(req.body?.notes ?? '').trim().slice(0, 500);

      db.prepare(`
        INSERT INTO inspections (
          machine_id, machine_name, machine_type, priority, scheduled_date,
          technician, task_summary, status, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Scheduled', ?, ?)
      `).run(
        machine.machine_id,
        machine.machine_name,
        machine.machine_type,
        priority,
        scheduledDate,
        technician,
        taskSummary,
        notes,
        new Date().toISOString(),
      );

      const inspections = db.prepare('SELECT * FROM inspections ORDER BY scheduled_date ASC, id DESC').all();
      res.status(201).json({ ok: true, inspections });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/inspections/:id', (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const existing = db.prepare('SELECT * FROM inspections WHERE id = ?').get(id) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Inspection schedule not found.' });
        return;
      }
      const status = ['Scheduled', 'In Progress', 'Completed'].includes(String(req.body?.status))
        ? String(req.body.status)
        : String(existing.status);
      const priority = ['Urgent', 'High', 'Routine'].includes(String(req.body?.priority))
        ? String(req.body.priority)
        : String(existing.priority);
      const scheduled_date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.scheduled_date ?? ''))
        ? String(req.body.scheduled_date)
        : String(existing.scheduled_date);
      const technician = typeof req.body?.technician === 'string' && req.body.technician.trim()
        ? req.body.technician.trim().slice(0, 60)
        : String(existing.technician);
      const notes = typeof req.body?.notes === 'string'
        ? req.body.notes.slice(0, 500)
        : String(existing.notes ?? '');

      db.prepare('UPDATE inspections SET status = ?, priority = ?, scheduled_date = ?, technician = ?, notes = ? WHERE id = ?')
        .run(status, priority, scheduled_date, technician, notes, id);

      const inspections = db.prepare('SELECT * FROM inspections ORDER BY scheduled_date ASC, id DESC').all();
      res.json({ ok: true, inspections });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/inspections/:id', (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      db.prepare('DELETE FROM inspections WHERE id = ?').run(id);
      const inspections = db.prepare('SELECT * FROM inspections ORDER BY scheduled_date ASC, id DESC').all();
      res.json({ ok: true, inspections });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.put('/api/settings', (req: Request, res: Response) => {
    try {
      const settings = saveSettings(req.body ?? {});
      const machines = getMachinesWithPredictions();
      res.json({ ok: true, settings, machines });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/report/export', (req: Request, res: Response) => {
    try {
      const typeFilter = String(req.query.machine_type ?? 'All');
      const riskFilter = String(req.query.risk_level ?? 'All');
      let machines = getMachinesWithPredictions();
      if (typeFilter !== 'All') machines = machines.filter((m) => m.Machine_Type === typeFilter);
      if (riskFilter !== 'All') machines = machines.filter((m) => m.risk_level === riskFilter);

      const header = [
        'Machine_ID',
        'Machine_Name',
        'Machine_Type',
        'Temperature_C',
        'Vibration_mm_s',
        'Operating_Hours',
        'Load_Percentage',
        'Pressure_bar',
        'Maintenance_History',
        'Last_Maintenance_Date',
        'Actual_Failure_Status',
        'Predicted_Failure_Probability_Pct',
        'Predicted_Risk_Level',
        'Recommended_Action',
      ];

      const lines = [header.join(',')];
      for (const m of machines) {
        lines.push([
          m.Machine_ID,
          m.Machine_Name,
          m.Machine_Type,
          m.Temperature,
          m.Vibration,
          m.Operating_Hours,
          m.Load_Percentage,
          m.Pressure,
          m.Maintenance_History,
          m.Last_Maintenance_Date,
          m.Failure_Status,
          (m.predicted_probability * 100).toFixed(1),
          m.risk_level,
          m.recommended_action,
        ].map(csvEscape).join(','));
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="mechpulse_diagnostic_report.csv"');
      res.send(lines.join('\n'));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production' || process.env.K_SERVICE !== undefined;
  const distDir = path.join(ROOT, 'dist');
  const useStaticDist = isProd && fs.existsSync(path.join(distDir, 'index.html'));

  if (!useStaticDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`MechPulse server listening on 0.0.0.0:${port} (mode: ${useStaticDist ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MechPulse server:', err);
  process.exit(1);
});
