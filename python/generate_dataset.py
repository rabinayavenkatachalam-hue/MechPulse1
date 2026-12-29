#!/usr/bin/env python3
"""
MechPulse Synthetic Workshop Machine Dataset Generator.
Creates a reproducible ~300-record synthetic dataset from scratch using Python's
standard library with fixed random seed and realistic physical failure dynamics.
No external or public datasets are used.
"""

import argparse
import csv
import json
import math
import os
import random
from datetime import datetime, timedelta

MACHINE_PROFILES = {
    "CNC Mill": {
        "prefix": "CNC",
        "names": ["Precision CNC Mill", "5-Axis CNC Mill", "Vertical CNC Mill", "High-Speed CNC Mill"],
        "temp_mean": 62.0,
        "temp_std": 9.5,
        "vib_mean": 3.4,
        "vib_std": 1.4,
        "pressure_mean": 6.5,
        "pressure_std": 1.1,
        "load_mean": 66.0,
        "load_std": 15.0,
        "hours_range": (650, 6800),
    },
    "Lathe": {
        "prefix": "LTH",
        "names": ["Turret Lathe", "CNC Turning Lathe", "Heavy-Duty Lathe", "Engine Lathe"],
        "temp_mean": 58.0,
        "temp_std": 8.8,
        "vib_mean": 3.1,
        "vib_std": 1.3,
        "pressure_mean": 5.8,
        "pressure_std": 1.0,
        "load_mean": 62.0,
        "load_std": 16.0,
        "hours_range": (500, 7200),
    },
    "Hydraulic Press": {
        "prefix": "HYD",
        "names": ["200T Hydraulic Press", "Servo Hydraulic Press", "Deep-Draw Press", "Stamping Press"],
        "temp_mean": 68.0,
        "temp_std": 10.5,
        "vib_mean": 4.2,
        "vib_std": 1.6,
        "pressure_mean": 175.0,
        "pressure_std": 28.0,
        "load_mean": 71.0,
        "load_std": 14.0,
        "hours_range": (800, 7500),
    },
    "Air Compressor": {
        "prefix": "CMP",
        "names": ["Rotary Screw Compressor", "Twin-Stage Compressor", "Booster Compressor", "Scroll Compressor"],
        "temp_mean": 72.0,
        "temp_std": 11.0,
        "vib_mean": 3.8,
        "vib_std": 1.5,
        "pressure_mean": 9.2,
        "pressure_std": 1.6,
        "load_mean": 74.0,
        "load_std": 13.0,
        "hours_range": (900, 8200),
    },
    "Industrial Drill": {
        "prefix": "DRL",
        "names": ["Radial Drill Press", "Multi-Spindle Drill", "CNC Column Drill", "Boring Drill Unit"],
        "temp_mean": 54.0,
        "temp_std": 8.2,
        "vib_mean": 2.9,
        "vib_std": 1.2,
        "pressure_mean": 4.8,
        "pressure_std": 0.9,
        "load_mean": 58.0,
        "load_std": 16.0,
        "hours_range": (400, 6200),
    },
    "Conveyor Motor": {
        "prefix": "CNV",
        "names": ["Assembly Conveyor Drive", "Belt Feeder Motor", "Heavy Roller Drive", "Sorting Line Motor"],
        "temp_mean": 56.0,
        "temp_std": 9.0,
        "vib_mean": 3.2,
        "vib_std": 1.5,
        "pressure_mean": 2.8,
        "pressure_std": 0.7,
        "load_mean": 68.0,
        "load_std": 15.0,
        "hours_range": (1000, 8800),
    },
}

COLUMNS = [
    "Machine_ID",
    "Machine_Name",
    "Machine_Type",
    "Temperature",
    "Vibration",
    "Operating_Hours",
    "Load_Percentage",
    "Pressure",
    "Maintenance_History",
    "Last_Maintenance_Date",
    "Failure_Status",
]


def clamp(val: float, low: float, high: float) -> float:
    return max(low, min(high, val))


def sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-max(-30.0, min(30.0, x))))


def generate_dataset(output_path: str, count: int = 300, seed: int = 42) -> dict:
    rng = random.Random(seed)
    machine_types = list(MACHINE_PROFILES.keys())
    base_date = datetime(2026, 12, 15)

    os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)

    rows = []
    type_counters = {m_type: 0 for m_type in machine_types}

    # Generate balanced distribution across machine types with realistic
    # healthy vs stressed operating regimes (~30-35% failures).
    for i in range(count):
        m_type = machine_types[i % len(machine_types)]
        profile = MACHINE_PROFILES[m_type]
        type_counters[m_type] += 1

        machine_id = f"MP-{i + 1:03d}"
        base_name = profile["names"][(type_counters[m_type] - 1) % len(profile["names"])]
        bay = ((i // len(machine_types)) % 6) + 1
        machine_name = f"{base_name} #{type_counters[m_type]:02d} (Bay {bay})"

        # Determine latent degradation regime so sensor values exhibit coherent
        # multivariate stress patterns rather than independent noise.
        u = rng.random()
        if u < 0.56:
            regime = "healthy"
            stress = rng.uniform(-0.8, 0.35)
        elif u < 0.78:
            regime = "worn"
            stress = rng.uniform(0.35, 1.05)
        else:
            regime = "critical"
            stress = rng.uniform(1.05, 2.2)

        temp = profile["temp_mean"] + stress * profile["temp_std"] * 1.15 + rng.gauss(0, profile["temp_std"] * 0.45)
        vibration = profile["vib_mean"] + stress * profile["vib_std"] * 1.25 + rng.gauss(0, profile["vib_std"] * 0.45)
        load_pct = profile["load_mean"] + stress * profile["load_std"] * 0.85 + rng.gauss(0, profile["load_std"] * 0.42)

        # Pressure can fail either from over-pressurization or sharp drop
        pressure_dir = 1.0 if rng.random() > 0.32 else -1.0
        pressure = profile["pressure_mean"] + pressure_dir * stress * profile["pressure_std"] * 1.15 + rng.gauss(0, profile["pressure_std"] * 0.4)

        h_low, h_high = profile["hours_range"]
        hour_norm = clamp(0.35 + stress * 0.32 + rng.gauss(0, 0.22), 0.02, 0.99)
        operating_hours = int(round(h_low + hour_norm * (h_high - h_low)))

        # Prior maintenance events: 0 to 6
        maint_history = int(round(clamp(1.2 + stress * 1.6 + rng.gauss(0, 0.95), 0, 6)))

        # Days since last maintenance increases with stress & hours
        days_ago = int(round(clamp(48 + stress * 62 + rng.gauss(0, 32), 7, 360)))
        last_maint_date = (base_date - timedelta(days=days_ago)).strftime("%Y-%m-%d")

        # Clamp to realistic physical ranges
        temp = round(clamp(temp, 34.0, 118.0), 1)
        vibration = round(clamp(vibration, 0.4, 11.8), 2)
        load_pct = round(clamp(load_pct, 18.0, 99.5), 1)
        p_min = 0.8 if profile["pressure_mean"] < 20 else 75.0
        p_max = 18.0 if profile["pressure_mean"] < 20 else 285.0
        pressure = round(clamp(pressure, p_min, p_max), 2)

        # Compute physically grounded failure logit (normalized per machine type)
        z_temp = (temp - profile["temp_mean"]) / profile["temp_std"]
        z_vib = (vibration - profile["vib_mean"]) / profile["vib_std"]
        z_load = (load_pct - profile["load_mean"]) / profile["load_std"]
        z_press = abs(pressure - profile["pressure_mean"]) / profile["pressure_std"]
        z_hours = (operating_hours - (h_low + h_high) / 2.0) / ((h_high - h_low) / 4.0)
        z_maint = (maint_history - 2.0) / 1.5

        # Interaction effects: high temp + high vibration accelerates bearing failure
        interaction = 0.45 * max(0.0, z_temp) * max(0.0, z_vib)
        logit = (
            -2.45
            + 1.25 * z_temp
            + 1.38 * z_vib
            + 0.72 * z_load
            + 0.68 * z_press
            + 0.58 * z_hours
            + 0.46 * z_maint
            + interaction
            + rng.gauss(0, 0.42)
        )
        fail_prob = sigmoid(logit)
        failure_status = 1 if rng.random() < fail_prob else 0

        rows.append({
            "Machine_ID": machine_id,
            "Machine_Name": machine_name,
            "Machine_Type": m_type,
            "Temperature": temp,
            "Vibration": vibration,
            "Operating_Hours": operating_hours,
            "Load_Percentage": load_pct,
            "Pressure": pressure,
            "Maintenance_History": maint_history,
            "Last_Maintenance_Date": last_maint_date,
            "Failure_Status": failure_status,
        })

    # Write CSV deterministically
    with open(output_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=COLUMNS)
        writer.writeheader()
        writer.writerows(rows)

    failures = sum(r["Failure_Status"] for r in rows)
    return {
        "ok": True,
        "file_path": output_path,
        "total_records": len(rows),
        "failure_count": failures,
        "normal_count": len(rows) - failures,
        "failure_rate": round((failures / len(rows)) * 100, 2) if rows else 0.0,
        "seed": seed,
        "columns": COLUMNS,
        "generated_at": datetime.utcnow().isoformat() + "Z",
    }


def main():
    parser = argparse.ArgumentParser(description="Generate MechPulse synthetic dataset")
    parser.add_argument("--output", default="data/mechpulse_machine_dataset.csv")
    parser.add_argument("--count", type=int, default=300)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    result = generate_dataset(args.output, count=max(50, min(2000, args.count)), seed=args.seed)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
