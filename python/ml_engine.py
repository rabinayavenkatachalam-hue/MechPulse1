#!/usr/bin/env python3
"""
MechPulse Random Forest Machine Learning Engine.
Implements a genuine, reproducible Random Forest Classifier trained directly on
data/mechpulse_machine_dataset.csv using Gini impurity splitting, bootstrap
aggregation (bagging), random feature subspacing, stratified train/test split,
and serialized model persistence (pickle).

No external ML libraries required beyond Python 3.11 standard library.
No hardcoded metrics, no data leakage (Machine_ID, Machine_Name, and
Last_Maintenance_Date are strictly excluded from model inputs).
"""

import argparse
import csv
import json
import math
import os
import pickle
import random
import statistics
import sys
from datetime import datetime

MACHINE_TYPES = [
    "CNC Mill",
    "Lathe",
    "Hydraulic Press",
    "Air Compressor",
    "Industrial Drill",
    "Conveyor Motor",
]

EXCLUDED_COLUMNS = ["Machine_ID", "Machine_Name", "Last_Maintenance_Date", "Failure_Status"]

NUMERIC_FEATURES = [
    "Temperature",
    "Vibration",
    "Operating_Hours",
    "Load_Percentage",
    "Pressure",
    "Maintenance_History",
]

FEATURE_NAMES = NUMERIC_FEATURES + ["Machine_Type_Code"]
TYPE_TO_CODE = {t: float(idx) for idx, t in enumerate(MACHINE_TYPES)}
CODE_TO_TYPE = {idx: t for idx, t in enumerate(MACHINE_TYPES)}


def load_dataset(csv_path: str):
    if not os.path.exists(csv_path):
        raise FileNotFoundError(f"Dataset not found at {csv_path}")

    rows = []
    with open(csv_path, "r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            rows.append(row)
    return rows


def extract_feature_vector(row: dict) -> list:
    m_type = str(row.get("Machine_Type", "CNC Mill")).strip()
    return [
        float(row["Temperature"]),
        float(row["Vibration"]),
        float(row["Operating_Hours"]),
        float(row["Load_Percentage"]),
        float(row["Pressure"]),
        float(row["Maintenance_History"]),
        TYPE_TO_CODE.get(m_type, 0.0),
    ]


def gini_impurity(counts0: int, counts1: int) -> float:
    total = counts0 + counts1
    if total == 0:
        return 0.0
    p0 = counts0 / total
    p1 = counts1 / total
    return 1.0 - (p0 * p0 + p1 * p1)


class DecisionTreeNode:
    __slots__ = ("feature", "threshold", "left", "right", "prob_fail", "samples")

    def __init__(self, feature=None, threshold=None, left=None, right=None, prob_fail=0.0, samples=0):
        self.feature = feature
        self.threshold = threshold
        self.left = left
        self.right = right
        self.prob_fail = prob_fail
        self.samples = samples


class RandomForestClassifier:
    def __init__(self, n_estimators=60, max_depth=7, min_samples_split=4, min_samples_leaf=2, seed=42):
        self.n_estimators = n_estimators
        self.max_depth = max_depth
        self.min_samples_split = min_samples_split
        self.min_samples_leaf = min_samples_leaf
        self.seed = seed
        self.trees = []
        self.feature_importances_ = []
        self.oob_accuracy_ = 0.0
        self.class_stats_ = {}
        self.type_stats_ = {}
        self.feature_names_ = list(FEATURE_NAMES)

    def _fit_tree(self, X, y, indices, depth, rng, n_features, max_features, imp_accum):
        n = len(indices)
        c1 = sum(y[i] for i in indices)
        c0 = n - c1
        prob = c1 / n if n else 0.0

        if depth >= self.max_depth or n < self.min_samples_split or c0 == 0 or c1 == 0:
            return DecisionTreeNode(prob_fail=prob, samples=n)

        parent_gini = gini_impurity(c0, c1)
        best_gain = 0.0
        best_feat = None
        best_thr = None
        best_left = None
        best_right = None

        feature_candidates = rng.sample(range(n_features), max_features)

        for feat in feature_candidates:
            vals = sorted({X[i][feat] for i in indices})
            if len(vals) <= 1:
                continue

            # Evaluate candidate midpoint thresholds (up to 16 evenly spaced quantiles for speed)
            if len(vals) > 16:
                step = (len(vals) - 1) / 15.0
                thresholds = []
                for k in range(15):
                    lo_idx = int(round(k * step))
                    hi_idx = min(len(vals) - 1, lo_idx + 1)
                    thresholds.append((vals[lo_idx] + vals[hi_idx]) * 0.5)
                thresholds = sorted(set(thresholds))
            else:
                thresholds = [(vals[k] + vals[k + 1]) * 0.5 for k in range(len(vals) - 1)]

            for thr in thresholds:
                left_c1 = 0
                left_n = 0
                for i in indices:
                    if X[i][feat] <= thr:
                        left_n += 1
                        if y[i] == 1:
                            left_c1 += 1
                right_n = n - left_n
                if left_n < self.min_samples_leaf or right_n < self.min_samples_leaf:
                    continue
                left_c0 = left_n - left_c1
                right_c1 = c1 - left_c1
                right_c0 = right_n - right_c1

                weighted_gini = (left_n / n) * gini_impurity(left_c0, left_c1) + (right_n / n) * gini_impurity(right_c0, right_c1)
                gain = parent_gini - weighted_gini
                if gain > best_gain + 1e-12:
                    best_gain = gain
                    best_feat = feat
                    best_thr = thr

        if best_feat is None:
            return DecisionTreeNode(prob_fail=prob, samples=n)

        best_left = [i for i in indices if X[i][best_feat] <= best_thr]
        best_right = [i for i in indices if X[i][best_feat] > best_thr]
        imp_accum[best_feat] += best_gain * n

        left_node = self._fit_tree(X, y, best_left, depth + 1, rng, n_features, max_features, imp_accum)
        right_node = self._fit_tree(X, y, best_right, depth + 1, rng, n_features, max_features, imp_accum)
        return DecisionTreeNode(
            feature=best_feat,
            threshold=best_thr,
            left=left_node,
            right=right_node,
            prob_fail=prob,
            samples=n,
        )

    def _predict_tree(self, node: DecisionTreeNode, x: list) -> float:
        curr = node
        while curr.feature is not None:
            if x[curr.feature] <= curr.threshold:
                curr = curr.left
            else:
                curr = curr.right
        return curr.prob_fail

    def fit(self, X: list, y: list, rows: list):
        rng = random.Random(self.seed)
        n = len(X)
        n_features = len(X[0])
        max_features = max(2, int(round(math.sqrt(n_features))))

        self.trees = []
        imp_accum = [0.0] * n_features

        # Track out-of-bag predictions for internal validation
        oob_sum = [0.0] * n
        oob_count = [0] * n

        for _ in range(self.n_estimators):
            sample_indices = [rng.randrange(n) for _ in range(n)]
            in_bag = set(sample_indices)
            tree = self._fit_tree(X, y, sample_indices, 0, rng, n_features, max_features, imp_accum)
            self.trees.append(tree)
            for idx in range(n):
                if idx not in in_bag:
                    oob_sum[idx] += self._predict_tree(tree, X[idx])
                    oob_count[idx] += 1

        total_imp = sum(imp_accum)
        if total_imp > 0:
            self.feature_importances_ = [round(v / total_imp, 6) for v in imp_accum]
        else:
            self.feature_importances_ = [round(1.0 / n_features, 6)] * n_features

        oob_correct = 0
        oob_total = 0
        for idx in range(n):
            if oob_count[idx] > 0:
                pred = 1 if (oob_sum[idx] / oob_count[idx]) >= 0.5 else 0
                if pred == y[idx]:
                    oob_correct += 1
                oob_total += 1
        self.oob_accuracy_ = round((oob_correct / oob_total), 4) if oob_total > 0 else 0.0

        # Compute per-class & per-machine-type statistics for grounded explanations
        healthy_X = [X[i] for i in range(n) if y[i] == 0]
        fail_X = [X[i] for i in range(n) if y[i] == 1]

        self.class_stats_ = {}
        for f_idx, f_name in enumerate(NUMERIC_FEATURES):
            h_vals = [x[f_idx] for x in healthy_X] if healthy_X else [x[f_idx] for x in X]
            f_vals = [x[f_idx] for x in fail_X] if fail_X else [x[f_idx] for x in X]
            self.class_stats_[f_name] = {
                "healthy_mean": round(statistics.mean(h_vals), 3),
                "healthy_std": round(statistics.pstdev(h_vals) or 1.0, 3),
                "failure_mean": round(statistics.mean(f_vals), 3),
                "failure_std": round(statistics.pstdev(f_vals) or 1.0, 3),
            }

        self.type_stats_ = {}
        for m_type in MACHINE_TYPES:
            sub = [rows[i] for i in range(n) if rows[i].get("Machine_Type") == m_type]
            if not sub:
                continue
            self.type_stats_[m_type] = {}
            for f_name in NUMERIC_FEATURES:
                vals = [float(r[f_name]) for r in sub]
                h_sub = [float(rows[i][f_name]) for i in range(n) if rows[i].get("Machine_Type") == m_type and y[i] == 0]
                ref = h_sub if len(h_sub) >= 3 else vals
                self.type_stats_[m_type][f_name] = {
                    "healthy_mean": round(statistics.mean(ref), 3),
                    "std": round(statistics.pstdev(vals) or 1.0, 3),
                    "min": round(min(vals), 3),
                    "max": round(max(vals), 3),
                }

    def predict_proba_one(self, x: list) -> float:
        if not self.trees:
            return 0.0
        return sum(self._predict_tree(tree, x) for tree in self.trees) / len(self.trees)

    def predict_proba(self, X: list) -> list:
        return [self.predict_proba_one(x) for x in X]


def stratified_split(X, y, rows, test_size=0.2, seed=42):
    rng = random.Random(seed)
    idx0 = [i for i, label in enumerate(y) if label == 0]
    idx1 = [i for i, label in enumerate(y) if label == 1]
    rng.shuffle(idx0)
    rng.shuffle(idx1)

    n_test0 = max(1, int(round(len(idx0) * test_size)))
    n_test1 = max(1, int(round(len(idx1) * test_size)))

    test_idx = set(idx0[:n_test0] + idx1[:n_test1])
    train_idx = [i for i in range(len(y)) if i not in test_idx]
    test_list = sorted(test_idx)

    return (
        [X[i] for i in train_idx],
        [y[i] for i in train_idx],
        [rows[i] for i in train_idx],
        [X[i] for i in test_list],
        [y[i] for i in test_list],
        [rows[i] for i in test_list],
    )


def compute_roc(y_true: list, y_probs: list):
    thresholds = sorted(set([0.0, 1.0] + [round(p, 3) for p in y_probs]), reverse=True)
    total_pos = sum(1 for v in y_true if v == 1)
    total_neg = len(y_true) - total_pos
    if total_pos == 0 or total_neg == 0:
        return [{"fpr": 0.0, "tpr": 0.0}, {"fpr": 1.0, "tpr": 1.0}], 0.5

    points = []
    for thr in thresholds:
        tp = sum(1 for yt, yp in zip(y_true, y_probs) if yt == 1 and yp >= thr)
        fp = sum(1 for yt, yp in zip(y_true, y_probs) if yt == 0 and yp >= thr)
        points.append((fp / total_neg, tp / total_pos))

    points.sort(key=lambda p: (p[0], p[1]))
    # Compute trapezoidal AUC
    auc = 0.0
    for i in range(1, len(points)):
        auc += (points[i][0] - points[i - 1][0]) * (points[i][1] + points[i - 1][1]) * 0.5

    # Downsample nicely to ~20 smooth points for chart rendering
    if len(points) > 22:
        step = (len(points) - 1) / 21.0
        sampled = [points[int(round(i * step))] for i in range(22)]
    else:
        sampled = points

    return [{"fpr": round(p[0], 4), "tpr": round(p[1], 4)} for p in sampled], round(auc, 4)


def classify_risk(prob: float, low_thr: float = 0.35, high_thr: float = 0.65) -> str:
    if prob >= high_thr:
        return "High"
    if prob >= low_thr:
        return "Medium"
    return "Low"


def build_explanation(model: RandomForestClassifier, record: dict, prob: float, low_thr: float = 0.35, high_thr: float = 0.65):
    m_type = str(record.get("Machine_Type", "CNC Mill")).strip()
    type_info = model.type_stats_.get(m_type, {})
    global_info = model.class_stats_

    imp_map = {name: model.feature_importances_[i] for i, name in enumerate(model.feature_names_)}
    factors = []

    units = {
        "Temperature": "°C",
        "Vibration": "mm/s",
        "Operating_Hours": "hrs",
        "Load_Percentage": "%",
        "Pressure": "bar",
        "Maintenance_History": "events",
    }

    for f_name in NUMERIC_FEATURES:
        val = float(record[f_name])
        t_stat = type_info.get(f_name)
        g_stat = global_info.get(f_name, {"healthy_mean": val, "healthy_std": 1.0, "failure_mean": val})
        baseline = t_stat["healthy_mean"] if t_stat else g_stat["healthy_mean"]
        std = t_stat["std"] if t_stat else g_stat["healthy_std"]
        std = std if std > 1e-6 else 1.0

        # Pressure contributes risk on both high and low deviation
        if f_name == "Pressure":
            deviation = abs(val - baseline) / std
            direction = "above" if val >= baseline else "below"
        else:
            deviation = (val - baseline) / std
            direction = "above" if val >= baseline else "below"

        importance = imp_map.get(f_name, 0.1)
        impact_score = deviation * (0.4 + importance * 4.0)

        factors.append({
            "feature": f_name,
            "value": round(val, 2),
            "baseline": round(baseline, 2),
            "unit": units[f_name],
            "deviation_sigma": round(deviation, 2),
            "direction": direction,
            "importance": round(importance * 100, 1),
            "impact_score": round(impact_score, 3),
        })

    factors.sort(key=lambda f: f["impact_score"], reverse=True)
    risk_level = classify_risk(prob, low_thr, high_thr)

    top_positive = [f for f in factors if f["impact_score"] > 0.35][:3]
    if risk_level == "High":
        if top_positive:
            reasons = ", ".join(
                f"{f['feature'].replace('_', ' ')} ({f['value']} {f['unit']}, {abs(f['deviation_sigma']):.1f}σ {f['direction']} {m_type} baseline)"
                for f in top_positive
            )
            summary = f"High failure risk driven primarily by elevated {reasons}."
        else:
            summary = f"High failure risk detected from combined nonlinear sensor stress patterns for {m_type}."
        action = "Schedule immediate shutdown inspection within 24 hours; verify bearings, lubrication, thermal dissipation, and pressure regulation before resuming full load."
    elif risk_level == "Medium":
        if top_positive:
            reasons = ", ".join(
                f"{f['feature'].replace('_', ' ')} ({f['value']} {f['unit']})"
                for f in top_positive[:2]
            )
            summary = f"Moderate risk trend flagged around {reasons} compared with healthy {m_type} units."
        else:
            summary = f"Moderate risk profile across combined operating conditions for {m_type}."
        action = "Plan preventive maintenance within the next 5–7 days; inspect wear components, monitor temperature and vibration hourly, and consider reducing peak load by 15%."
    else:
        summary = f"Sensor readings remain well within healthy operating tolerances for {m_type}."
        action = "Continue standard scheduled preventive maintenance and keep routine sensor logging active."

    # Also build specific actionable checklist based on highest-risk sensor
    recommendations = []
    for f in factors[:2]:
        if f["deviation_sigma"] > 0.5:
            if f["feature"] == "Temperature":
                recommendations.append("Check coolant flow, heat exchanger fins, and thermal sensor calibration.")
            elif f["feature"] == "Vibration":
                recommendations.append("Run spectral bearing analysis, check shaft alignment, and retorque mounting bolts.")
            elif f["feature"] == "Pressure":
                recommendations.append("Inspect hydraulic/pneumatic seals, relief valves, and line pressure regulators.")
            elif f["feature"] == "Load_Percentage":
                recommendations.append("Balance production load across bay units to keep utilization under 75%.")
            elif f["feature"] == "Operating_Hours":
                recommendations.append("Perform full overhaul service and replace fatigue-prone consumables.")
            elif f["feature"] == "Maintenance_History":
                recommendations.append("Review recurring repair logs to address underlying root-cause defect.")

    if not recommendations:
        recommendations.append("Maintain current preventive servicing cycle and monitor trend stability.")

    return {
        "risk_level": risk_level,
        "summary": summary,
        "recommended_action": action,
        "checklist": recommendations,
        "factors": factors,
    }


def train_pipeline(csv_path: str, model_path: str, meta_path: str, n_estimators=60, max_depth=7, test_size=0.2, seed=42, low_thr=0.35, high_thr=0.65):
    rows = load_dataset(csv_path)
    if len(rows) < 30:
        raise ValueError("Dataset must contain at least 30 records to train the model.")

    X = [extract_feature_vector(r) for r in rows]
    y = [int(float(r["Failure_Status"])) for r in rows]

    X_train, y_train, rows_train, X_test, y_test, rows_test = stratified_split(X, y, rows, test_size=test_size, seed=seed)

    model = RandomForestClassifier(
        n_estimators=n_estimators,
        max_depth=max_depth,
        min_samples_split=4,
        min_samples_leaf=2,
        seed=seed,
    )
    model.fit(X_train, y_train, rows_train)

    test_probs = model.predict_proba(X_test)
    test_preds = [1 if p >= 0.5 else 0 for p in test_probs]

    tp = sum(1 for yt, yp in zip(y_test, test_preds) if yt == 1 and yp == 1)
    tn = sum(1 for yt, yp in zip(y_test, test_preds) if yt == 0 and yp == 0)
    fp = sum(1 for yt, yp in zip(y_test, test_preds) if yt == 0 and yp == 1)
    fn = sum(1 for yt, yp in zip(y_test, test_preds) if yt == 1 and yp == 0)

    total = len(y_test)
    accuracy = (tp + tn) / total if total else 0.0
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0

    roc_curve, roc_auc = compute_roc(y_test, test_probs)

    # Full dataset predictions
    all_probs = model.predict_proba(X)
    predictions = []
    for row, prob in zip(rows, all_probs):
        exp = build_explanation(model, row, prob, low_thr, high_thr)
        predictions.append({
            "machine_id": row["Machine_ID"],
            "predicted_probability": round(prob, 4),
            "predicted_label": 1 if prob >= 0.5 else 0,
            "risk_level": exp["risk_level"],
            "summary": exp["summary"],
            "recommended_action": exp["recommended_action"],
            "factors": exp["factors"],
            "checklist": exp["checklist"],
        })

    # Feature importance payload
    feature_importances = []
    for f_name, imp in zip(FEATURE_NAMES, model.feature_importances_):
        display = "Machine Type" if f_name == "Machine_Type_Code" else f_name.replace("_", " ")
        feature_importances.append({
            "feature": f_name,
            "label": display,
            "importance": round(imp, 4),
            "importance_pct": round(imp * 100, 1),
        })
    feature_importances.sort(key=lambda item: item["importance"], reverse=True)

    # Confusion matrix & test samples summary
    metrics = {
        "model_algorithm": "Random Forest Classifier",
        "trained_at": datetime.utcnow().isoformat() + "Z",
        "dataset_path": csv_path,
        "model_path": model_path,
        "total_records": len(rows),
        "train_records": len(X_train),
        "test_records": len(X_test),
        "hyperparameters": {
            "n_estimators": n_estimators,
            "max_depth": max_depth,
            "test_size": test_size,
            "random_state": seed,
            "criterion": "gini",
            "max_features": "sqrt",
        },
        "selected_features": [
            "Machine_Type",
            "Temperature",
            "Vibration",
            "Operating_Hours",
            "Load_Percentage",
            "Pressure",
            "Maintenance_History",
        ],
        "excluded_features": EXCLUDED_COLUMNS,
        "accuracy": round(accuracy, 4),
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1_score": round(f1, 4),
        "roc_auc": roc_auc,
        "oob_accuracy": model.oob_accuracy_,
        "confusion_matrix": {
            "tn": tn,
            "fp": fp,
            "fn": fn,
            "tp": tp,
        },
        "roc_curve": roc_curve,
        "feature_importances": feature_importances,
        "risk_thresholds": {"low": low_thr, "high": high_thr},
        "type_stats": model.type_stats_,
        "class_stats": model.class_stats_,
    }

    os.makedirs(os.path.dirname(model_path) or ".", exist_ok=True)
    with open(model_path, "wb") as f:
        pickle.dump(model, f)

    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    return {
        "ok": True,
        "metrics": metrics,
        "predictions": predictions,
    }


def predict_single(model_path: str, payload: dict, low_thr=0.35, high_thr=0.65):
    if not os.path.exists(model_path):
        raise FileNotFoundError("Trained model not found. Please train the model first.")
    with open(model_path, "rb") as f:
        model: RandomForestClassifier = pickle.load(f)

    x = extract_feature_vector(payload)
    prob = model.predict_proba_one(x)
    exp = build_explanation(model, payload, prob, low_thr, high_thr)

    return {
        "ok": True,
        "predicted_probability": round(prob, 4),
        "predicted_probability_pct": round(prob * 100, 1),
        "predicted_label": 1 if prob >= 0.5 else 0,
        "risk_level": exp["risk_level"],
        "summary": exp["summary"],
        "recommended_action": exp["recommended_action"],
        "checklist": exp["checklist"],
        "factors": exp["factors"],
        "input": payload,
    }


def main():
    parser = argparse.ArgumentParser(description="MechPulse Random Forest ML Engine")
    sub = parser.add_subparsers(dest="cmd", required=True)

    train_p = sub.add_parser("train")
    train_p.add_argument("--csv", default="data/mechpulse_machine_dataset.csv")
    train_p.add_argument("--model", default="data/mechpulse_rf_model.pkl")
    train_p.add_argument("--meta", default="data/mechpulse_model_meta.json")
    train_p.add_argument("--estimators", type=int, default=60)
    train_p.add_argument("--max-depth", type=int, default=7)
    train_p.add_argument("--test-size", type=float, default=0.2)
    train_p.add_argument("--seed", type=int, default=42)
    train_p.add_argument("--low-thr", type=float, default=0.35)
    train_p.add_argument("--high-thr", type=float, default=0.65)

    pred_p = sub.add_parser("predict")
    pred_p.add_argument("--model", default="data/mechpulse_rf_model.pkl")
    pred_p.add_argument("--input-json", required=True)
    pred_p.add_argument("--low-thr", type=float, default=0.35)
    pred_p.add_argument("--high-thr", type=float, default=0.65)

    args = parser.parse_args()

    try:
        if args.cmd == "train":
            res = train_pipeline(
                csv_path=args.csv,
                model_path=args.model,
                meta_path=args.meta,
                n_estimators=max(10, min(200, args.estimators)),
                max_depth=max(3, min(14, args.max_depth)),
                test_size=max(0.1, min(0.4, args.test_size)),
                seed=args.seed,
                low_thr=args.low_thr,
                high_thr=args.high_thr,
            )
            print(json.dumps(res))
        elif args.cmd == "predict":
            payload = json.loads(args.input_json)
            res = predict_single(args.model, payload, args.low_thr, args.high_thr)
            print(json.dumps(res))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}), file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
