export type RiskLevel = 'Low' | 'Medium' | 'High';

export type NavPage =
  | 'dashboard'
  | 'dataset'
  | 'analytics'
  | 'monitoring'
  | 'prediction'
  | 'alerts'
  | 'scheduling'
  | 'performance'
  | 'reports'
  | 'settings';

export interface PredictionFactor {
  feature: string;
  value: number;
  baseline: number;
  unit: string;
  deviation_sigma: number;
  direction: string;
  importance: number;
  impact_score: number;
}

export interface MachineRecord {
  Machine_ID: string;
  Machine_Name: string;
  Machine_Type: string;
  Temperature: number;
  Vibration: number;
  Operating_Hours: number;
  Load_Percentage: number;
  Pressure: number;
  Maintenance_History: number;
  Last_Maintenance_Date: string;
  Failure_Status: number;
  // Attached model prediction
  predicted_probability: number;
  predicted_label: number;
  risk_level: RiskLevel;
  summary: string;
  recommended_action: string;
  factors: PredictionFactor[];
  checklist: string[];
}

export interface ColumnInfo {
  name: string;
  dtype: string;
  missing: number;
  unique: number;
  min?: number | string;
  max?: number | string;
  mean?: number;
  role: 'Identifier (Excluded)' | 'Predictive Feature' | 'Target Variable';
}

export interface DatasetInfo {
  file_name: string;
  label: string;
  total_records: number;
  total_columns: number;
  missing_values: number;
  duplicate_records: number;
  failure_count: number;
  normal_count: number;
  failure_rate: number;
  seed: number;
  generated_at: string;
  columns: ColumnInfo[];
}

export interface ModelMetrics {
  model_algorithm: string;
  trained_at: string;
  total_records: number;
  train_records: number;
  test_records: number;
  hyperparameters: {
    n_estimators: number;
    max_depth: number;
    test_size: number;
    random_state: number;
    criterion: string;
    max_features: string;
  };
  selected_features: string[];
  excluded_features: string[];
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  roc_auc: number;
  oob_accuracy: number;
  confusion_matrix: {
    tn: number;
    fp: number;
    fn: number;
    tp: number;
  };
  roc_curve: { fpr: number; tpr: number }[];
  feature_importances: {
    feature: string;
    label: string;
    importance: number;
    importance_pct: number;
  }[];
  risk_thresholds: {
    low: number;
    high: number;
  };
}

export interface MaintenanceAlert {
  id: number;
  machine_id: string;
  machine_name: string;
  machine_type: string;
  severity: 'High' | 'Medium';
  probability: number;
  trigger_metric: string;
  message: string;
  recommended_action: string;
  status: 'Open' | 'Acknowledged' | 'Resolved';
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface InspectionSchedule {
  id: number;
  machine_id: string;
  machine_name: string;
  machine_type: string;
  priority: 'Urgent' | 'High' | 'Routine';
  scheduled_date: string;
  technician: string;
  task_summary: string;
  status: 'Scheduled' | 'In Progress' | 'Completed';
  notes: string;
  created_at: string;
}

export interface AppSettings {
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

export interface ModelRunHistory {
  id: number;
  trained_at: string;
  total_records: number;
  n_estimators: number;
  max_depth: number;
  test_size: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  roc_auc: number;
}

export interface BootstrapPayload {
  machines: MachineRecord[];
  dataset: DatasetInfo;
  model: ModelMetrics;
  model_runs: ModelRunHistory[];
  alerts: MaintenanceAlert[];
  inspections: InspectionSchedule[];
  settings: AppSettings;
}

export interface PredictionResponse {
  ok: boolean;
  predicted_probability: number;
  predicted_probability_pct: number;
  predicted_label: number;
  risk_level: RiskLevel;
  summary: string;
  recommended_action: string;
  checklist: string[];
  factors: PredictionFactor[];
}
