import datetime
import math
import os
import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / "trackflow_py.db"

def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.execute("PRAGMA foreign_keys = ON")
    return conn

def init_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS branches (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            location TEXT NOT NULL,
            storage_capacity INTEGER NOT NULL CHECK(storage_capacity >= 0),
            is_demo INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sku TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL UNIQUE,
            category TEXT NOT NULL,
            unit TEXT NOT NULL DEFAULT 'units',
            is_demo INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('admin', 'production_manager', 'branch_manager')),
            branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE TABLE IF NOT EXISTS inventory (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
            product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
            current_stock INTEGER NOT NULL DEFAULT 0 CHECK(current_stock >= 0),
            safety_stock INTEGER NOT NULL DEFAULT 100 CHECK(safety_stock >= 0),
            pending_orders INTEGER NOT NULL DEFAULT 0 CHECK(pending_orders >= 0),
            UNIQUE(branch_id, product_id)
        );
        CREATE TABLE IF NOT EXISTS operations_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            record_date TEXT NOT NULL,
            branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
            product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
            sales_qty INTEGER NOT NULL CHECK(sales_qty >= 0),
            demand_qty INTEGER NOT NULL CHECK(demand_qty >= 0),
            production_qty INTEGER NOT NULL CHECK(production_qty >= 0),
            available_inventory INTEGER NOT NULL CHECK(available_inventory >= 0),
            storage_capacity INTEGER NOT NULL CHECK(storage_capacity >= 0),
            is_demo INTEGER NOT NULL DEFAULT 0,
            UNIQUE(record_date, branch_id, product_id)
        );
        CREATE TABLE IF NOT EXISTS transfer_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            from_branch_id INTEGER NOT NULL REFERENCES branches(id),
            to_branch_id INTEGER NOT NULL REFERENCES branches(id),
            product_id INTEGER NOT NULL REFERENCES products(id),
            quantity INTEGER NOT NULL CHECK(quantity > 0),
            reason TEXT NOT NULL,
            executed_by TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        """
    )
    conn.commit()

def _noise(seed: int) -> float:
    x = math.sin(seed * 12.9898 + 78.233) * 43758.5453
    return x - math.floor(x)

def seed_demo_data(conn: sqlite3.Connection, force: bool = False) -> None:
    count = conn.execute("SELECT COUNT(*) FROM branches").fetchone()[0]
    if count > 0 and not force:
        return

    if force:
        conn.execute("DELETE FROM transfer_logs")
        conn.execute("DELETE FROM operations_records")
        conn.execute("DELETE FROM inventory")
        conn.execute("UPDATE users SET branch_id = NULL")
        conn.execute("DELETE FROM branches")
        conn.execute("DELETE FROM products")

    branches = [
        ("Pune Plant", "Pune, Maharashtra", 8200),
        ("Chennai Hub", "Chennai, Tamil Nadu", 6400),
        ("Ahmedabad Unit", "Ahmedabad, Gujarat", 6800),
        ("Bengaluru Facility", "Bengaluru, Karnataka", 6200),
        ("Noida Assembly", "Noida, Uttar Pradesh", 6500),
    ]
    branch_ids = {}
    for name, loc, cap in branches:
        cur = conn.execute(
            "INSERT INTO branches (name, location, storage_capacity, is_demo) VALUES (?, ?, ?, 1)",
            (name, loc, cap),
        )
        branch_ids[name] = cur.lastrowid

    products = [
        ("TF-101", "Industrial Servo Motor", "Motion Control", "units"),
        ("TF-102", "Hydraulic Valve Assembly", "Fluid Power", "units"),
        ("TF-103", "CNC Spindle Bearing", "Precision Mechanics", "units"),
        ("TF-104", "Smart PLC Controller", "Automation", "units"),
        ("TF-105", "Heavy-Duty Gearbox", "Powertrain", "units"),
        ("TF-106", "Thermal Cooling Unit", "Thermal Systems", "units"),
    ]
    product_ids = {}
    for sku, name, cat, unit in products:
        cur = conn.execute(
            "INSERT INTO products (sku, name, category, unit, is_demo) VALUES (?, ?, ?, ?, 1)",
            (sku, name, cat, unit),
        )
        product_ids[name] = cur.lastrowid

    profiles = {
        "Pune Plant": {
            "Industrial Servo Motor": (24, 0.08, 1.42, 2150, 240, 60),
            "Hydraulic Valve Assembly": (30, 0.05, 1.05, 1280, 260, 70),
            "CNC Spindle Bearing": (36, 0.08, 1.02, 1450, 280, 90),
            "Smart PLC Controller": (18, 0.10, 1.38, 1820, 180, 45),
            "Heavy-Duty Gearbox": (14, 0.04, 1.48, 1320, 150, 30),
            "Thermal Cooling Unit": (20, 0.06, 0.96, 180, 180, 70),
        },
        "Chennai Hub": {
            "Industrial Servo Motor": (34, 0.12, 0.68, 180, 260, 190),
            "Hydraulic Valve Assembly": (28, 0.08, 0.96, 1120, 220, 75),
            "CNC Spindle Bearing": (42, 0.10, 0.74, 240, 320, 170),
            "Smart PLC Controller": (25, 0.12, 0.72, 190, 200, 140),
            "Heavy-Duty Gearbox": (18, 0.06, 0.80, 160, 160, 85),
            "Thermal Cooling Unit": (22, 0.07, 1.24, 1480, 200, 40),
        },
        "Ahmedabad Unit": {
            "Industrial Servo Motor": (20, 0.06, 1.04, 980, 200, 50),
            "Hydraulic Valve Assembly": (32, 0.06, 1.40, 2380, 260, 55),
            "CNC Spindle Bearing": (28, 0.05, 1.12, 1220, 240, 40),
            "Smart PLC Controller": (15, 0.07, 1.02, 790, 150, 50),
            "Heavy-Duty Gearbox": (12, 0.03, 1.08, 590, 120, 25),
            "Thermal Cooling Unit": (21, 0.05, 1.36, 1680, 180, 35),
        },
        "Bengaluru Facility": {
            "Industrial Servo Motor": (28, 0.10, 0.84, 260, 240, 120),
            "Hydraulic Valve Assembly": (26, 0.07, 0.75, 210, 210, 115),
            "CNC Spindle Bearing": (34, 0.08, 1.04, 1380, 280, 70),
            "Smart PLC Controller": (27, 0.12, 0.78, 220, 220, 145),
            "Heavy-Duty Gearbox": (16, 0.05, 0.98, 760, 150, 55),
            "Thermal Cooling Unit": (26, 0.09, 0.76, 195, 220, 120),
        },
        "Noida Assembly": {
            "Industrial Servo Motor": (22, 0.06, 1.02, 990, 200, 60),
            "Hydraulic Valve Assembly": (24, 0.06, 1.04, 1080, 210, 60),
            "CNC Spindle Bearing": (32, 0.07, 1.38, 2420, 260, 45),
            "Smart PLC Controller": (21, 0.09, 1.06, 1090, 190, 55),
            "Heavy-Duty Gearbox": (15, 0.05, 0.84, 185, 140, 75),
            "Thermal Cooling Unit": (24, 0.08, 1.06, 1140, 210, 50),
        },
    }

    today = datetime.date.today()
    days = 90
    for b_idx, (b_name, _, cap) in enumerate(branches):
        b_id = branch_ids[b_name]
        for p_idx, (_, p_name, _, _) in enumerate(products):
            p_id = product_ids[p_name]
            base_d, trend, prod_factor, stock, safety, pending = profiles[b_name][p_name]
            conn.execute(
                "INSERT INTO inventory (branch_id, product_id, current_stock, safety_stock, pending_orders) VALUES (?, ?, ?, ?, ?)",
                (b_id, p_id, stock, safety, pending),
            )
            running_stock = max(80, round(stock * 0.85))
            for d in range(days - 1, -1, -1):
                dt = today - datetime.timedelta(days=d)
                day_idx = days - 1 - d
                dow = dt.weekday()
                dow_factor = 0.72 if dow == 6 else (0.85 if dow == 5 else (1.12 if dow in (1, 2) else 1.04))
                noise = (_noise(day_idx * 31 + b_idx * 17 + p_idx * 7) - 0.5) * 0.22
                demand = max(4, round((base_d + trend * day_idx) * dow_factor * (1 + noise)))
                p_noise = (_noise(day_idx * 19 + b_idx * 23 + p_idx * 11) - 0.5) * 0.16
                prod = max(2, round(demand * prod_factor * (1 + p_noise)))
                sales = min(demand, max(2, round(demand * 0.94 + running_stock * 0.01)))
                running_stock = stock if d == 0 else max(30, running_stock + prod - sales)
                conn.execute(
                    """INSERT INTO operations_records
                       (record_date, branch_id, product_id, sales_qty, demand_qty, production_qty, available_inventory, storage_capacity, is_demo)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)""",
                    (dt.isoformat(), b_id, p_id, sales, demand, prod, running_stock, cap),
                )
    conn.commit()
