import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';

function resolveDataDir(): string {
  const isServerless = Boolean(
    process.env.VERCEL || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME
  );
  if (isServerless) {
    const tmpDir = path.join(os.tmpdir(), 'trackflow-data');
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }
    return tmpDir;
  }

  const localDir = path.resolve(process.cwd(), 'data');
  try {
    if (!fs.existsSync(localDir)) {
      fs.mkdirSync(localDir, { recursive: true });
    }
    return localDir;
  } catch {
    const fallbackDir = path.join(os.tmpdir(), 'trackflow-data');
    if (!fs.existsSync(fallbackDir)) {
      fs.mkdirSync(fallbackDir, { recursive: true });
    }
    return fallbackDir;
  }
}

const dataDir = resolveDataDir();
const dbPath = path.join(dataDir, 'trackflow.db');
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS branches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      location TEXT NOT NULL,
      storage_capacity INTEGER NOT NULL CHECK(storage_capacity >= 0),
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT 'units',
      unit_cost REAL NOT NULL DEFAULT 0,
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
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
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
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(record_date, branch_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS transfer_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      to_branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      reason TEXT NOT NULL,
      executed_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_reads (
      notification_id TEXT PRIMARY KEY,
      read_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_ops_date ON operations_records(record_date);
    CREATE INDEX IF NOT EXISTS idx_ops_branch_product ON operations_records(branch_id, product_id);
  `);
}

function deterministicNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function seedDemoData(force = false): { seeded: boolean; recordsCreated: number } {
  initSchema();

  const existingBranches = db.prepare('SELECT COUNT(*) as cnt FROM branches').get() as { cnt: number };
  if (existingBranches.cnt > 0 && !force) {
    return { seeded: false, recordsCreated: 0 };
  }

  const runSeed = db.transaction(() => {
    if (force) {
      db.prepare('DELETE FROM transfer_logs').run();
      db.prepare('DELETE FROM operations_records').run();
      db.prepare('DELETE FROM inventory').run();
      db.prepare('UPDATE users SET branch_id = NULL').run();
      db.prepare('DELETE FROM branches').run();
      db.prepare('DELETE FROM products').run();
    }

    const branchesSeed = [
      { name: 'Pune Plant', location: 'Pune, Maharashtra', storage_capacity: 8200 },
      { name: 'Chennai Hub', location: 'Chennai, Tamil Nadu', storage_capacity: 6400 },
      { name: 'Ahmedabad Unit', location: 'Ahmedabad, Gujarat', storage_capacity: 6800 },
      { name: 'Bengaluru Facility', location: 'Bengaluru, Karnataka', storage_capacity: 6200 },
      { name: 'Noida Assembly', location: 'Noida, Uttar Pradesh', storage_capacity: 6500 },
    ];

    const insertBranch = db.prepare(
      'INSERT INTO branches (name, location, storage_capacity, is_demo) VALUES (?, ?, ?, 1)'
    );
    const branchIds: Record<string, number> = {};
    for (const b of branchesSeed) {
      const res = insertBranch.run(b.name, b.location, b.storage_capacity);
      branchIds[b.name] = Number(res.lastInsertRowid);
    }

    const productsSeed = [
      { sku: 'TF-101', name: 'Industrial Servo Motor', category: 'Motion Control', unit: 'units', unit_cost: 420 },
      { sku: 'TF-102', name: 'Hydraulic Valve Assembly', category: 'Fluid Power', unit: 'units', unit_cost: 285 },
      { sku: 'TF-103', name: 'CNC Spindle Bearing', category: 'Precision Mechanics', unit: 'units', unit_cost: 165 },
      { sku: 'TF-104', name: 'Smart PLC Controller', category: 'Automation', unit: 'units', unit_cost: 610 },
      { sku: 'TF-105', name: 'Heavy-Duty Gearbox', category: 'Powertrain', unit: 'units', unit_cost: 790 },
      { sku: 'TF-106', name: 'Thermal Cooling Unit', category: 'Thermal Systems', unit: 'units', unit_cost: 340 },
    ];

    const insertProduct = db.prepare(
      'INSERT INTO products (sku, name, category, unit, unit_cost, is_demo) VALUES (?, ?, ?, ?, ?, 1)'
    );
    const productIds: Record<string, number> = {};
    for (const p of productsSeed) {
      const res = insertProduct.run(p.sku, p.name, p.category, p.unit, p.unit_cost);
      productIds[p.name] = Number(res.lastInsertRowid);
    }

    // Branch-Product operating profiles crafted to showcase real surplus, shortages, and capacity limits
    const profileMatrix: Record<
      string,
      Record<
        string,
        { baseDemand: number; trend: number; prodFactor: number; stock: number; safety: number; pending: number }
      >
    > = {
      'Pune Plant': {
        'Industrial Servo Motor': { baseDemand: 24, trend: 0.08, prodFactor: 1.42, stock: 2150, safety: 240, pending: 60 },
        'Hydraulic Valve Assembly': { baseDemand: 30, trend: 0.05, prodFactor: 1.05, stock: 1280, safety: 260, pending: 70 },
        'CNC Spindle Bearing': { baseDemand: 36, trend: 0.08, prodFactor: 1.02, stock: 1450, safety: 280, pending: 90 },
        'Smart PLC Controller': { baseDemand: 18, trend: 0.1, prodFactor: 1.38, stock: 1820, safety: 180, pending: 45 },
        'Heavy-Duty Gearbox': { baseDemand: 14, trend: 0.04, prodFactor: 1.48, stock: 1320, safety: 150, pending: 30 },
        'Thermal Cooling Unit': { baseDemand: 20, trend: 0.06, prodFactor: 0.96, stock: 180, safety: 180, pending: 70 },
      },
      'Chennai Hub': {
        'Industrial Servo Motor': { baseDemand: 34, trend: 0.12, prodFactor: 0.68, stock: 180, safety: 260, pending: 190 },
        'Hydraulic Valve Assembly': { baseDemand: 28, trend: 0.08, prodFactor: 0.96, stock: 1120, safety: 220, pending: 75 },
        'CNC Spindle Bearing': { baseDemand: 42, trend: 0.1, prodFactor: 0.74, stock: 240, safety: 320, pending: 170 },
        'Smart PLC Controller': { baseDemand: 25, trend: 0.12, prodFactor: 0.72, stock: 190, safety: 200, pending: 140 },
        'Heavy-Duty Gearbox': { baseDemand: 18, trend: 0.06, prodFactor: 0.8, stock: 160, safety: 160, pending: 85 },
        'Thermal Cooling Unit': { baseDemand: 22, trend: 0.07, prodFactor: 1.24, stock: 1480, safety: 200, pending: 40 },
      },
      'Ahmedabad Unit': {
        'Industrial Servo Motor': { baseDemand: 20, trend: 0.06, prodFactor: 1.04, stock: 980, safety: 200, pending: 50 },
        'Hydraulic Valve Assembly': { baseDemand: 32, trend: 0.06, prodFactor: 1.4, stock: 2380, safety: 260, pending: 55 },
        'CNC Spindle Bearing': { baseDemand: 28, trend: 0.05, prodFactor: 1.12, stock: 1220, safety: 240, pending: 40 },
        'Smart PLC Controller': { baseDemand: 15, trend: 0.07, prodFactor: 1.02, stock: 790, safety: 150, pending: 50 },
        'Heavy-Duty Gearbox': { baseDemand: 12, trend: 0.03, prodFactor: 1.08, stock: 590, safety: 120, pending: 25 },
        'Thermal Cooling Unit': { baseDemand: 21, trend: 0.05, prodFactor: 1.36, stock: 1680, safety: 180, pending: 35 },
      },
      'Bengaluru Facility': {
        'Industrial Servo Motor': { baseDemand: 28, trend: 0.1, prodFactor: 0.84, stock: 260, safety: 240, pending: 120 },
        'Hydraulic Valve Assembly': { baseDemand: 26, trend: 0.07, prodFactor: 0.75, stock: 210, safety: 210, pending: 115 },
        'CNC Spindle Bearing': { baseDemand: 34, trend: 0.08, prodFactor: 1.04, stock: 1380, safety: 280, pending: 70 },
        'Smart PLC Controller': { baseDemand: 27, trend: 0.12, prodFactor: 0.78, stock: 220, safety: 220, pending: 145 },
        'Heavy-Duty Gearbox': { baseDemand: 16, trend: 0.05, prodFactor: 0.98, stock: 760, safety: 150, pending: 55 },
        'Thermal Cooling Unit': { baseDemand: 26, trend: 0.09, prodFactor: 0.76, stock: 195, safety: 220, pending: 120 },
      },
      'Noida Assembly': {
        'Industrial Servo Motor': { baseDemand: 22, trend: 0.06, prodFactor: 1.02, stock: 990, safety: 200, pending: 60 },
        'Hydraulic Valve Assembly': { baseDemand: 24, trend: 0.06, prodFactor: 1.04, stock: 1080, safety: 210, pending: 60 },
        'CNC Spindle Bearing': { baseDemand: 32, trend: 0.07, prodFactor: 1.38, stock: 2420, safety: 260, pending: 45 },
        'Smart PLC Controller': { baseDemand: 21, trend: 0.09, prodFactor: 1.06, stock: 1090, safety: 190, pending: 55 },
        'Heavy-Duty Gearbox': { baseDemand: 15, trend: 0.05, prodFactor: 0.84, stock: 185, safety: 140, pending: 75 },
        'Thermal Cooling Unit': { baseDemand: 24, trend: 0.08, prodFactor: 1.06, stock: 1140, safety: 210, pending: 50 },
      },
    };

    const insertInv = db.prepare(
      'INSERT INTO inventory (branch_id, product_id, current_stock, safety_stock, pending_orders) VALUES (?, ?, ?, ?, ?)'
    );
    const insertOp = db.prepare(`
      INSERT INTO operations_records
      (record_date, branch_id, product_id, sales_qty, demand_qty, production_qty, available_inventory, storage_capacity, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const today = new Date();
    const days = 90;
    let totalInserted = 0;

    for (let bIdx = 0; bIdx < branchesSeed.length; bIdx++) {
      const branch = branchesSeed[bIdx];
      const bId = branchIds[branch.name];

      for (let pIdx = 0; pIdx < productsSeed.length; pIdx++) {
        const product = productsSeed[pIdx];
        const pId = productIds[product.name];
        const prof = profileMatrix[branch.name][product.name];

        insertInv.run(bId, pId, prof.stock, prof.safety, prof.pending);

        let runningStock = Math.max(80, Math.round(prof.stock * 0.85));

        for (let d = days - 1; d >= 0; d--) {
          const dt = new Date(today);
          dt.setDate(today.getDate() - d);
          const dateStr = dt.toISOString().slice(0, 10);
          const dayIndex = days - 1 - d;
          const dow = dt.getDay(); // 0=Sun, 6=Sat
          const dowFactor = dow === 0 ? 0.72 : dow === 6 ? 0.85 : dow === 2 || dow === 3 ? 1.12 : 1.04;

          const noise = (deterministicNoise(dayIndex * 31 + bIdx * 17 + pIdx * 7) - 0.5) * 0.22;
          const demand = Math.max(
            4,
            Math.round((prof.baseDemand + prof.trend * dayIndex) * dowFactor * (1 + noise))
          );

          const prodNoise = (deterministicNoise(dayIndex * 19 + bIdx * 23 + pIdx * 11) - 0.5) * 0.16;
          const production = Math.max(
            2,
            Math.round(demand * prof.prodFactor * (1 + prodNoise))
          );

          const sales = Math.min(demand, Math.max(2, Math.round(demand * 0.94 + runningStock * 0.01)));
          runningStock = d === 0 ? prof.stock : Math.max(30, runningStock + production - sales);

          insertOp.run(
            dateStr,
            bId,
            pId,
            sales,
            demand,
            production,
            runningStock,
            branch.storage_capacity
          );
          totalInserted++;
        }
      }
    }

    return totalInserted;
  });

  const recordsCreated = runSeed();
  return { seeded: true, recordsCreated };
}
