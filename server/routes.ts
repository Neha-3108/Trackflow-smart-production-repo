import { Router } from 'express';
import * as XLSX from 'xlsx';
import {
  type AuthenticatedRequest,
  getAuthStatus,
  getDemoUser,
  hashPassword,
  loadUserById,
  requireAuth,
  requireRole,
  signToken,
  type UserRole,
  verifyPassword,
} from './auth.ts';
import { db, seedDemoData } from './db.ts';
import {
  evaluateForecastAccuracy,
  type ForecastModelType,
  generateForecast,
} from './forecasting.ts';
import {
  buildSmartReport,
  exportSmartReportFile,
  getDecisionRecommendations,
  getSmartNotifications,
  markNotificationsRead,
  runWhatIfSimulation,
} from './intelligence.ts';
import { computeDistributionPlan, computeProductionPlan } from './planning.ts';

export const apiRouter = Router();

function safeCell(val: unknown): string | number {
  if (typeof val === 'number') return val;
  const s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

function parsePositiveInt(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) return Math.round(raw);
  if (typeof raw === 'string' && raw.trim() !== '') {
    const n = Number(raw.trim());
    if (Number.isFinite(n) && n >= 0) return Math.round(n);
  }
  return null;
}

function normalizeDate(raw: unknown): string | null {
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  if (typeof raw === 'number' && raw > 20000 && raw < 80000) {
    // Excel serial date
    const utcDays = Math.floor(raw - 25569);
    const dt = new Date(utcDays * 86400 * 1000);
    if (!isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const dt = new Date(`${s}T00:00:00Z`);
    return isNaN(dt.getTime()) ? null : s;
  }
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

// ---------- AUTH & SETUP ----------

apiRouter.get('/auth/status', (_req, res) => {
  res.json(getAuthStatus());
});

apiRouter.post('/auth/setup', (req, res) => {
  const status = getAuthStatus();
  if (!status.needsSetup) {
    res.status(409).json({ error: 'Workspace administrator has already been initialized.' });
    return;
  }

  const { name, email, password, includeDemoData, createDemoManagers } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Please provide your full name (at least 2 characters).' });
    return;
  }
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const pwHash = hashPassword(password);

  if (includeDemoData !== false) {
    seedDemoData(false);
  }

  const createAccounts = db.transaction(() => {
    const resAdmin = db
      .prepare(
        `INSERT INTO users (name, email, password_hash, role, branch_id)
         VALUES (?, ?, ?, 'admin', NULL)`
      )
      .run(name.trim(), normalizedEmail, pwHash);

    const adminId = Number(resAdmin.lastInsertRowid);

    if (createDemoManagers) {
      const firstBranch = db.prepare('SELECT id FROM branches ORDER BY id ASC LIMIT 1').get() as
        | { id: number }
        | undefined;
      db.prepare(
        `INSERT OR IGNORE INTO users (name, email, password_hash, role, branch_id)
         VALUES (?, ?, ?, 'production_manager', NULL)`
      ).run('Operations Lead (Demo)', 'prod.manager@trackflow.demo', pwHash);

      if (firstBranch) {
        db.prepare(
          `INSERT OR IGNORE INTO users (name, email, password_hash, role, branch_id)
           VALUES (?, ?, ?, 'branch_manager', ?)`
        ).run('Branch Lead (Demo)', 'branch.manager@trackflow.demo', pwHash, firstBranch.id);
      }
    }

    return adminId;
  });

  const adminId = createAccounts();
  const user = loadUserById(adminId);
  if (!user) {
    res.status(500).json({ error: 'Failed to create administrator account.' });
    return;
  }

  const token = signToken(user);
  res.json({ token, user });
});

apiRouter.post('/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();

  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.password_hash, u.role, u.branch_id, u.is_active, b.name as branch_name
       FROM users u
       LEFT JOIN branches b ON b.id = u.branch_id
       WHERE u.email = ?`
    )
    .get(normalizedEmail) as
    | {
        id: number;
        name: string;
        email: string;
        password_hash: string;
        role: UserRole;
        branch_id: number | null;
        is_active: number;
        branch_name: string | null;
      }
    | undefined;

  if (!row) {
    // Allow env ADMIN_PASSCODE bootstrap login if no admin user exists yet
    if (envPass && password === envPass) {
      seedDemoData(false);
      const pwHash = hashPassword(envPass);
      const inserted = db
        .prepare(
          "INSERT INTO users (name, email, password_hash, role, branch_id) VALUES (?, ?, ?, 'admin', NULL)"
        )
        .run('System Administrator', normalizedEmail, pwHash);
      const created = loadUserById(Number(inserted.lastInsertRowid))!;
      const token = signToken(created);
      res.json({ token, user: created });
      return;
    }
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (!row.is_active) {
    res.status(403).json({ error: 'This user account has been deactivated by an administrator.' });
    return;
  }

  const envOverrideOk = row.role === 'admin' && envPass.length > 0 && password === envPass;
  if (!envOverrideOk && !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    branch_id: row.branch_id,
    branch_name: row.branch_name,
  };
  const token = signToken(user);
  res.json({ token, user });
});

apiRouter.post('/auth/demo', (_req, res) => {
  seedDemoData(false);
  const user = getDemoUser();
  const token = signToken(user);
  res.json({ token, user });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

// ---------- USER & ACCESS CONTROL (ADMIN ONLY) ----------

apiRouter.get('/users', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  if (req.user?.isDemo) {
    res.status(403).json({
      error: 'Private user accounts are hidden in Demo Mode. Sign in as a registered Administrator to manage users.',
    });
    return;
  }
  const users = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.branch_id, u.is_active, u.created_at, b.name as branch_name
       FROM users u
       LEFT JOIN branches b ON b.id = u.branch_id
       ORDER BY u.id ASC`
    )
    .all();
  res.json({ users });
});

apiRouter.post('/users', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  if (req.user?.isDemo) {
    res.status(403).json({
      error: 'User management is disabled in Demo Mode to protect private account information.',
    });
    return;
  }
  const { name, email, password, role, branchId } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Name must be at least 2 characters.' });
    return;
  }
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ error: 'Valid email is required.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  if (!['admin', 'production_manager', 'branch_manager'].includes(role)) {
    res.status(400).json({ error: 'Invalid role selected.' });
    return;
  }

  let resolvedBranchId: number | null = null;
  if (role === 'branch_manager') {
    const bId = Number(branchId);
    const branch = db.prepare('SELECT id FROM branches WHERE id = ?').get(bId);
    if (!branch) {
      res.status(400).json({ error: 'Branch Manager accounts must be assigned to a valid branch.' });
      return;
    }
    resolvedBranchId = bId;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (exists) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const pwHash = hashPassword(password);
  const result = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, branch_id)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(name.trim(), normalizedEmail, pwHash, role, resolvedBranchId);

  const created = loadUserById(Number(result.lastInsertRowid));
  res.status(201).json({ user: created });
});

apiRouter.patch('/users/:id', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  if (req.user?.isDemo) {
    res.status(403).json({
      error: 'User management is disabled in Demo Mode to protect private account information.',
    });
    return;
  }
  const userId = Number(req.params.id);
  const { role, branchId, isActive, newPassword } = req.body || {};

  const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(userId) as
    | { id: number; role: UserRole }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (req.user!.id === userId && isActive === false) {
    res.status(400).json({ error: 'You cannot deactivate your own signed-in administrator account.' });
    return;
  }

  const nextRole: UserRole = ['admin', 'production_manager', 'branch_manager'].includes(role)
    ? role
    : target.role;
  const nextBranch = nextRole === 'branch_manager' && branchId ? Number(branchId) : null;
  if (nextRole === 'branch_manager' && !nextBranch) {
    res.status(400).json({ error: 'Branch Manager requires an assigned branch.' });
    return;
  }

  if (typeof newPassword === 'string' && newPassword.length > 0) {
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), userId);
  }

  db.prepare('UPDATE users SET role = ?, branch_id = ?, is_active = ? WHERE id = ?').run(
    nextRole,
    nextBranch,
    isActive === false ? 0 : 1,
    userId
  );

  const updated = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.branch_id, u.is_active, u.created_at, b.name as branch_name
       FROM users u LEFT JOIN branches b ON b.id = u.branch_id WHERE u.id = ?`
    )
    .get(userId);
  res.json({ user: updated });
});

// ---------- REFERENCE DATA (PRODUCTS & BRANCHES) ----------

apiRouter.get('/meta', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const products = db.prepare('SELECT * FROM products ORDER BY name ASC').all();
  const branches =
    user.role === 'branch_manager' && user.branch_id
      ? db.prepare('SELECT * FROM branches WHERE id = ?').all(user.branch_id)
      : db.prepare('SELECT * FROM branches ORDER BY name ASC').all();

  const demoCount = db
    .prepare('SELECT COUNT(*) as cnt FROM operations_records WHERE is_demo = 1')
    .get() as { cnt: number };
  const uploadedCount = db
    .prepare('SELECT COUNT(*) as cnt FROM operations_records WHERE is_demo = 0')
    .get() as { cnt: number };

  res.json({
    products,
    branches,
    datasetInfo: {
      demoRecords: demoCount.cnt,
      uploadedRecords: uploadedCount.cnt,
      hasDemoData: demoCount.cnt > 0,
    },
  });
});

// ---------- MODULE 1: EXECUTIVE DASHBOARD ----------

apiRouter.get('/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const scopedBranchId = user.role === 'branch_manager' ? user.branch_id : null;

  const productsCount = (db.prepare('SELECT COUNT(*) as cnt FROM products').get() as { cnt: number }).cnt;
  const branches = (
    scopedBranchId
      ? db.prepare('SELECT * FROM branches WHERE id = ?').all(scopedBranchId)
      : db.prepare('SELECT * FROM branches ORDER BY name ASC').all()
  ) as { id: number; name: string; location: string; storage_capacity: number }[];

  const planItems = computeProductionPlan(30, scopedBranchId);

  const totalPredictedDemand = planItems.reduce((s, i) => s + i.predictedDemand, 0);
  const totalActualProduction = planItems.reduce((s, i) => s + i.recentActualProduction, 0);
  const totalAvailableInventory = planItems.reduce((s, i) => s + i.availableStock, 0);
  const totalStorageCapacity = branches.reduce((s, b) => s + b.storage_capacity, 0);
  const storageUtilizationPct =
    totalStorageCapacity > 0
      ? Math.round((totalAvailableInventory / totalStorageCapacity) * 1000) / 10
      : 0;

  const overproductionAlerts = planItems.filter((i) => i.status === 'Overproduction');
  const underproductionAlerts = planItems.filter((i) => i.status === 'Shortage Risk');

  // Time series (last 30 days aggregated)
  const timeSeries = (
    scopedBranchId
      ? db
          .prepare(
            `SELECT record_date as date,
                    SUM(demand_qty) as demand,
                    SUM(sales_qty) as sales,
                    SUM(production_qty) as production
             FROM operations_records
             WHERE branch_id = ?
             GROUP BY record_date
             ORDER BY record_date DESC
             LIMIT 30`
          )
          .all(scopedBranchId)
      : db
          .prepare(
            `SELECT record_date as date,
                    SUM(demand_qty) as demand,
                    SUM(sales_qty) as sales,
                    SUM(production_qty) as production
             FROM operations_records
             GROUP BY record_date
             ORDER BY record_date DESC
             LIMIT 30`
          )
          .all()
  ) as { date: string; demand: number; sales: number; production: number }[];
  timeSeries.reverse();

  // Branch utilization summary
  const branchComparison = branches.map((b) => {
    const bItems = planItems.filter((i) => i.branchId === b.id);
    const stock = bItems.reduce((s, i) => s + i.availableStock, 0);
    const demand = bItems.reduce((s, i) => s + i.predictedDemand, 0);
    const production = bItems.reduce((s, i) => s + i.recentActualProduction, 0);
    const util = b.storage_capacity > 0 ? Math.round((stock / b.storage_capacity) * 1000) / 10 : 0;
    return {
      branchId: b.id,
      branchName: b.name,
      location: b.location,
      storageCapacity: b.storage_capacity,
      currentStock: stock,
      predictedDemand: demand,
      actualProduction: production,
      utilizationPct: util,
    };
  });

  // Product summary
  const productMap = new Map<
    string,
    { productName: string; predictedDemand: number; actualProduction: number; availableStock: number }
  >();
  for (const item of planItems) {
    const existing = productMap.get(item.productName) || {
      productName: item.productName,
      predictedDemand: 0,
      actualProduction: 0,
      availableStock: 0,
    };
    existing.predictedDemand += item.predictedDemand;
    existing.actualProduction += item.recentActualProduction;
    existing.availableStock += item.availableStock;
    productMap.set(item.productName, existing);
  }

  const alerts = [
    ...underproductionAlerts.map((i) => ({
      severity: 'critical' as const,
      type: 'Underproduction / Shortage Risk',
      branchName: i.branchName,
      productName: i.productName,
      detail: `Stock (${i.availableStock}) + recent output (${i.recentActualProduction}) trails 30-day requirement (${i.predictedDemand + i.pendingOrders + i.safetyStock}). Recommended production: ${i.recommendedProduction}.`,
    })),
    ...overproductionAlerts.map((i) => ({
      severity: 'warning' as const,
      type: 'Overproduction Alert',
      branchName: i.branchName,
      productName: i.productName,
      detail: `Recent 30-day output (${i.recentActualProduction}) exceeded needed production (${i.recommendedProduction}); holding ${i.availableStock} units in stock.`,
    })),
  ].slice(0, 12);

  res.json({
    kpis: {
      totalProducts: productsCount,
      totalBranches: branches.length,
      totalPredictedDemand,
      totalActualProduction,
      availableInventory: totalAvailableInventory,
      totalStorageCapacity,
      storageUtilizationPct,
      overproductionAlertsCount: overproductionAlerts.length,
      underproductionAlertsCount: underproductionAlerts.length,
    },
    timeSeries,
    branchComparison,
    productComparison: Array.from(productMap.values()),
    alerts,
  });
});

// ---------- MODULE 2: DEMAND FORECASTING ----------

apiRouter.get('/forecast', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const productId = Number(req.query.productId);
  if (!Number.isFinite(productId) || productId <= 0) {
    res.status(400).json({ error: 'Please select a valid product.' });
    return;
  }

  let branchId: number | null = null;
  if (user.role === 'branch_manager') {
    branchId = user.branch_id;
  } else if (req.query.branchId && req.query.branchId !== 'all') {
    const parsed = Number(req.query.branchId);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      res.status(400).json({ error: 'Invalid branch selection.' });
      return;
    }
    branchId = parsed;
  }

  const horizon = req.query.horizon ? Number(req.query.horizon) : 30;
  const modelParam = String(req.query.model || 'auto');
  const validModels: ForecastModelType[] = ['auto', 'linear_seasonal', 'holt_smoothing', 'weighted_ma'];
  const model: ForecastModelType = validModels.includes(modelParam as ForecastModelType)
    ? (modelParam as ForecastModelType)
    : 'auto';

  try {
    const result = generateForecast(productId, branchId, horizon, model);
    res.json(result);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Forecast failed.' });
  }
});

// ---------- MODULE 3: SMART PRODUCTION PLANNING ----------

apiRouter.get('/production-plan', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const horizon = req.query.horizon ? Number(req.query.horizon) : 30;
  let branchId: number | null = null;
  if (user.role === 'branch_manager') {
    branchId = user.branch_id;
  } else if (req.query.branchId && req.query.branchId !== 'all') {
    branchId = Number(req.query.branchId) || null;
  }

  const items = computeProductionPlan(horizon, branchId);
  res.json({ horizonDays: Math.max(7, Math.min(90, Math.round(horizon))), items });
});

apiRouter.post('/production-plan/update', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { inventoryId, pendingOrders, safetyStock, logProductionQty } = req.body || {};
  const id = Number(inventoryId);
  if (!Number.isFinite(id) || id <= 0) {
    res.status(400).json({ error: 'Valid inventory record ID is required.' });
    return;
  }

  const record = db.prepare('SELECT * FROM inventory WHERE id = ?').get(id) as
    | { id: number; branch_id: number; product_id: number; current_stock: number }
    | undefined;
  if (!record) {
    res.status(404).json({ error: 'Inventory planning record not found.' });
    return;
  }

  if (user.role === 'branch_manager' && user.branch_id !== record.branch_id) {
    res.status(403).json({ error: 'Branch Managers can only update plans for their assigned branch.' });
    return;
  }

  const nextPending = parsePositiveInt(pendingOrders);
  const nextSafety = parsePositiveInt(safetyStock);
  if (nextPending === null || nextSafety === null) {
    res.status(400).json({ error: 'Pending orders and safety stock must be non-negative integers.' });
    return;
  }

  const addProd = logProductionQty !== undefined ? parsePositiveInt(logProductionQty) : 0;
  if (addProd === null) {
    res.status(400).json({ error: 'Production quantity must be a non-negative integer.' });
    return;
  }

  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE inventory
       SET pending_orders = ?, safety_stock = ?, current_stock = current_stock + ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(nextPending, nextSafety, addProd, id);

    if (addProd > 0) {
      const today = new Date().toISOString().slice(0, 10);
      const branch = db.prepare('SELECT storage_capacity FROM branches WHERE id = ?').get(record.branch_id) as {
        storage_capacity: number;
      };
      const existingOp = db
        .prepare('SELECT id FROM operations_records WHERE record_date = ? AND branch_id = ? AND product_id = ?')
        .get(today, record.branch_id, record.product_id) as { id: number } | undefined;

      if (existingOp) {
        db.prepare(
          'UPDATE operations_records SET production_qty = production_qty + ?, available_inventory = available_inventory + ? WHERE id = ?'
        ).run(addProd, addProd, existingOp.id);
      } else {
        db.prepare(
          `INSERT INTO operations_records
           (record_date, branch_id, product_id, sales_qty, demand_qty, production_qty, available_inventory, storage_capacity, is_demo)
           VALUES (?, ?, ?, 0, 0, ?, ?, ?, 0)`
        ).run(
          today,
          record.branch_id,
          record.product_id,
          addProd,
          record.current_stock + addProd,
          branch.storage_capacity
        );
      }
    }
  });

  tx();
  res.json({ success: true });
});

// ---------- MODULE 4: INVENTORY & STORAGE MANAGEMENT ----------

apiRouter.get('/inventory', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const scopedBranchId = user.role === 'branch_manager' ? user.branch_id : null;

  const branches = (
    scopedBranchId
      ? db.prepare('SELECT * FROM branches WHERE id = ?').all(scopedBranchId)
      : db.prepare('SELECT * FROM branches ORDER BY name ASC').all()
  ) as { id: number; name: string; location: string; storage_capacity: number }[];

  const rows = (
    scopedBranchId
      ? db
          .prepare(
            `SELECT i.id, i.branch_id as branchId, b.name as branchName, b.storage_capacity as branchCapacity,
                    i.product_id as productId, p.sku, p.name as productName, p.category, p.unit,
                    i.current_stock as currentStock, i.safety_stock as safetyStock, i.pending_orders as pendingOrders,
                    i.updated_at as updatedAt
             FROM inventory i
             JOIN branches b ON b.id = i.branch_id
             JOIN products p ON p.id = i.product_id
             WHERE i.branch_id = ?
             ORDER BY b.name, p.name`
          )
          .all(scopedBranchId)
      : db
          .prepare(
            `SELECT i.id, i.branch_id as branchId, b.name as branchName, b.storage_capacity as branchCapacity,
                    i.product_id as productId, p.sku, p.name as productName, p.category, p.unit,
                    i.current_stock as currentStock, i.safety_stock as safetyStock, i.pending_orders as pendingOrders,
                    i.updated_at as updatedAt
             FROM inventory i
             JOIN branches b ON b.id = i.branch_id
             JOIN products p ON p.id = i.product_id
             ORDER BY b.name, p.name`
          )
          .all()
  ) as {
    id: number;
    branchId: number;
    branchName: string;
    branchCapacity: number;
    productId: number;
    sku: string;
    productName: string;
    category: string;
    unit: string;
    currentStock: number;
    safetyStock: number;
    pendingOrders: number;
    updatedAt: string;
  }[];

  const storageSummary = branches.map((b) => {
    const used = rows.filter((r) => r.branchId === b.id).reduce((s, r) => s + r.currentStock, 0);
    const remaining = Math.max(0, b.storage_capacity - used);
    const utilizationPct = b.storage_capacity > 0 ? Math.round((used / b.storage_capacity) * 1000) / 10 : 0;
    return {
      branchId: b.id,
      branchName: b.name,
      location: b.location,
      totalCapacity: b.storage_capacity,
      usedCapacity: used,
      remainingCapacity: remaining,
      utilizationPct,
      status: utilizationPct > 90 ? 'Near Capacity' : utilizationPct > 75 ? 'High' : 'Healthy',
    };
  });

  const enrichedItems = rows.map((r) => {
    let stockStatus: 'Low Stock' | 'Excess Stock' | 'Healthy' = 'Healthy';
    if (r.currentStock < r.safetyStock) {
      stockStatus = 'Low Stock';
    } else if (r.currentStock > r.safetyStock * 3.5) {
      stockStatus = 'Excess Stock';
    }
    return { ...r, stockStatus };
  });

  res.json({ items: enrichedItems, storageSummary });
});

apiRouter.patch('/inventory/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const id = Number(req.params.id);
  const { currentStock, safetyStock, pendingOrders } = req.body || {};

  const existing = db.prepare('SELECT * FROM inventory WHERE id = ?').get(id) as
    | { id: number; branch_id: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Inventory record not found.' });
    return;
  }

  if (user.role === 'branch_manager' && user.branch_id !== existing.branch_id) {
    res.status(403).json({ error: 'You are only authorized to update inventory for your assigned branch.' });
    return;
  }

  const nextStock = parsePositiveInt(currentStock);
  const nextSafety = parsePositiveInt(safetyStock);
  const nextPending = parsePositiveInt(pendingOrders);
  if (nextStock === null || nextSafety === null || nextPending === null) {
    res.status(400).json({ error: 'Stock, safety stock, and pending orders must be valid non-negative numbers.' });
    return;
  }

  const branch = db.prepare('SELECT storage_capacity FROM branches WHERE id = ?').get(existing.branch_id) as {
    storage_capacity: number;
  };
  const otherStockRow = db
    .prepare('SELECT COALESCE(SUM(current_stock), 0) as total FROM inventory WHERE branch_id = ? AND id != ?')
    .get(existing.branch_id, id) as { total: number };

  if (otherStockRow.total + nextStock > branch.storage_capacity) {
    res.status(400).json({
      error: `Cannot save ${nextStock.toLocaleString()} units: branch total (${(otherStockRow.total + nextStock).toLocaleString()}) would exceed storage capacity (${branch.storage_capacity.toLocaleString()}).`,
    });
    return;
  }

  db.prepare(
    `UPDATE inventory
     SET current_stock = ?, safety_stock = ?, pending_orders = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(nextStock, nextSafety, nextPending, id);

  res.json({ success: true });
});

// ---------- MODULE 5: MULTIPLE BRANCH MANAGEMENT ----------

apiRouter.get('/branches', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const scopedBranchId = user.role === 'branch_manager' ? user.branch_id : null;

  const branches = (
    scopedBranchId
      ? db.prepare('SELECT * FROM branches WHERE id = ?').all(scopedBranchId)
      : db.prepare('SELECT * FROM branches ORDER BY name ASC').all()
  ) as { id: number; name: string; location: string; storage_capacity: number }[];

  const enriched = branches.map((b) => {
    const invAgg = db
      .prepare(
        `SELECT COUNT(DISTINCT product_id) as productCount,
                COALESCE(SUM(current_stock), 0) as currentStock,
                COALESCE(SUM(pending_orders), 0) as pendingOrders
         FROM inventory WHERE branch_id = ?`
      )
      .get(b.id) as { productCount: number; currentStock: number; pendingOrders: number };

    const opsAgg = db
      .prepare(
        `SELECT COALESCE(SUM(demand_qty), 0) as historicalDemand,
                COALESCE(SUM(production_qty), 0) as totalProduction,
                COALESCE(SUM(sales_qty), 0) as totalSales
         FROM operations_records WHERE branch_id = ?`
      )
      .get(b.id) as { historicalDemand: number; totalProduction: number; totalSales: number };

    const prodNames = db
      .prepare(
        `SELECT p.name FROM inventory i JOIN products p ON p.id = i.product_id WHERE i.branch_id = ? ORDER BY p.name`
      )
      .all(b.id) as { name: string }[];

    const utilizationPct =
      b.storage_capacity > 0 ? Math.round((invAgg.currentStock / b.storage_capacity) * 1000) / 10 : 0;

    return {
      ...b,
      productsManufactured: prodNames.map((p) => p.name),
      productCount: invAgg.productCount,
      currentStock: invAgg.currentStock,
      pendingOrders: invAgg.pendingOrders,
      historicalDemand: opsAgg.historicalDemand,
      totalProduction: opsAgg.totalProduction,
      totalSales: opsAgg.totalSales,
      utilizationPct,
      remainingStorage: Math.max(0, b.storage_capacity - invAgg.currentStock),
    };
  });

  res.json({ branches: enriched });
});

apiRouter.post('/branches', requireAuth, requireRole('admin'), (req, res) => {
  const { name, location, storageCapacity } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Branch name must be at least 2 characters.' });
    return;
  }
  if (typeof location !== 'string' || location.trim().length < 2) {
    res.status(400).json({ error: 'Branch location is required.' });
    return;
  }
  const cap = parsePositiveInt(storageCapacity);
  if (cap === null || cap < 100) {
    res.status(400).json({ error: 'Storage capacity must be at least 100 units.' });
    return;
  }

  const exists = db.prepare('SELECT id FROM branches WHERE LOWER(name) = LOWER(?)').get(name.trim());
  if (exists) {
    res.status(409).json({ error: 'A branch with this name already exists.' });
    return;
  }

  const createTx = db.transaction(() => {
    const info = db
      .prepare('INSERT INTO branches (name, location, storage_capacity, is_demo) VALUES (?, ?, ?, 0)')
      .run(name.trim(), location.trim(), cap);
    const branchId = Number(info.lastInsertRowid);
    const products = db.prepare('SELECT id FROM products').all() as { id: number }[];
    const insInv = db.prepare(
      'INSERT INTO inventory (branch_id, product_id, current_stock, safety_stock, pending_orders) VALUES (?, ?, 0, 100, 0)'
    );
    for (const p of products) {
      insInv.run(branchId, p.id);
    }
    return branchId;
  });

  const newId = createTx();
  res.status(201).json({ id: newId });
});

apiRouter.patch('/branches/:id', requireAuth, requireRole('admin', 'production_manager'), (req, res) => {
  const id = Number(req.params.id);
  const { name, location, storageCapacity } = req.body || {};
  const existing = db.prepare('SELECT * FROM branches WHERE id = ?').get(id) as
    | { id: number; name: string; location: string; storage_capacity: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Branch not found.' });
    return;
  }

  const cap = parsePositiveInt(storageCapacity);
  if (cap === null || cap < 100) {
    res.status(400).json({ error: 'Storage capacity must be at least 100 units.' });
    return;
  }

  const used = (
    db.prepare('SELECT COALESCE(SUM(current_stock), 0) as used FROM inventory WHERE branch_id = ?').get(id) as {
      used: number;
    }
  ).used;
  if (cap < used) {
    res.status(400).json({
      error: `Storage capacity cannot be set below current stored stock (${used.toLocaleString()} units).`,
    });
    return;
  }

  db.prepare('UPDATE branches SET name = ?, location = ?, storage_capacity = ? WHERE id = ?').run(
    typeof name === 'string' && name.trim() ? name.trim() : existing.name,
    typeof location === 'string' && location.trim() ? location.trim() : existing.location,
    cap,
    id
  );
  res.json({ success: true });
});

// ---------- MODULE 6: SMART PRODUCTION & STOCK DISTRIBUTION ----------

apiRouter.get('/distribution', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  if (user.role === 'branch_manager') {
    res.status(403).json({
      error: 'Inter-branch distribution optimization is restricted to Admin and Production Manager roles.',
    });
    return;
  }
  const horizon = req.query.horizon ? Number(req.query.horizon) : 30;
  const plan = computeDistributionPlan(Math.max(7, Math.min(90, Math.round(horizon))));
  const recentLogs = db
    .prepare(
      `SELECT t.id, t.quantity, t.reason, t.executed_by as executedBy, t.created_at as createdAt,
              fb.name as fromBranchName, tb.name as toBranchName, p.name as productName, p.sku
       FROM transfer_logs t
       JOIN branches fb ON fb.id = t.from_branch_id
       JOIN branches tb ON tb.id = t.to_branch_id
       JOIN products p ON p.id = t.product_id
       ORDER BY t.id DESC
       LIMIT 20`
    )
    .all();

  res.json({ ...plan, recentLogs });
});

apiRouter.post(
  '/distribution/execute',
  requireAuth,
  requireRole('admin', 'production_manager'),
  (req: AuthenticatedRequest, res) => {
    const { fromBranchId, toBranchId, productId, quantity, reason } = req.body || {};
    const fromId = Number(fromBranchId);
    const toId = Number(toBranchId);
    const prodId = Number(productId);
    const qty = parsePositiveInt(quantity);

    if (!fromId || !toId || !prodId || fromId === toId || qty === null || qty <= 0) {
      res.status(400).json({ error: 'Valid source branch, destination branch, product, and positive quantity are required.' });
      return;
    }

    const executeTx = db.transaction(() => {
      const srcInv = db
        .prepare('SELECT id, current_stock FROM inventory WHERE branch_id = ? AND product_id = ?')
        .get(fromId, prodId) as { id: number; current_stock: number } | undefined;
      const dstInv = db
        .prepare('SELECT id, current_stock FROM inventory WHERE branch_id = ? AND product_id = ?')
        .get(toId, prodId) as { id: number; current_stock: number } | undefined;

      if (!srcInv || !dstInv) {
        throw new Error('Inventory link missing for selected branches and product.');
      }
      if (srcInv.current_stock < qty) {
        throw new Error(
          `Insufficient stock at source branch (available: ${srcInv.current_stock.toLocaleString()}, requested: ${qty.toLocaleString()}).`
        );
      }

      const dstBranch = db
        .prepare('SELECT storage_capacity, name FROM branches WHERE id = ?')
        .get(toId) as { storage_capacity: number; name: string };
      const dstUsed = (
        db.prepare('SELECT COALESCE(SUM(current_stock), 0) as used FROM inventory WHERE branch_id = ?').get(toId) as {
          used: number;
        }
      ).used;
      const dstFree = dstBranch.storage_capacity - dstUsed;
      if (qty > dstFree) {
        throw new Error(
          `Transfer exceeds ${dstBranch.name} remaining storage capacity (${dstFree.toLocaleString()} units free).`
        );
      }

      db.prepare("UPDATE inventory SET current_stock = current_stock - ?, updated_at = datetime('now') WHERE id = ?").run(
        qty,
        srcInv.id
      );
      db.prepare("UPDATE inventory SET current_stock = current_stock + ?, updated_at = datetime('now') WHERE id = ?").run(
        qty,
        dstInv.id
      );

      db.prepare(
        `INSERT INTO transfer_logs (from_branch_id, to_branch_id, product_id, quantity, reason, executed_by)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        fromId,
        toId,
        prodId,
        qty,
        typeof reason === 'string' && reason.trim() ? reason.trim() : 'Inter-branch optimization transfer',
        req.user!.email
      );
    });

    try {
      executeTx();
      res.json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Transfer execution failed.' });
    }
  }
);

// ---------- MODULE 7: DATA UPLOAD & MANAGEMENT ----------

apiRouter.get('/data/sample', requireAuth, (req, res) => {
  const format = String(req.query.format || 'csv').toLowerCase();
  const rows = db
    .prepare(
      `SELECT o.record_date as "Date",
              b.name as "Branch Name",
              p.name as "Product Name",
              o.sales_qty as "Sales Quantity",
              o.demand_qty as "Demand Quantity",
              o.production_qty as "Production Quantity",
              o.available_inventory as "Available Inventory",
              o.storage_capacity as "Storage Capacity"
       FROM operations_records o
       JOIN branches b ON b.id = o.branch_id
       JOIN products p ON p.id = o.product_id
       ORDER BY o.record_date DESC, b.name ASC, p.name ASC
       LIMIT 60`
    )
    .all() as Record<string, unknown>[];

  const sanitized = rows.map((r) => ({
    Date: safeCell(r['Date']),
    'Branch Name': safeCell(r['Branch Name']),
    'Product Name': safeCell(r['Product Name']),
    'Sales Quantity': r['Sales Quantity'],
    'Demand Quantity': r['Demand Quantity'],
    'Production Quantity': r['Production Quantity'],
    'Available Inventory': r['Available Inventory'],
    'Storage Capacity': r['Storage Capacity'],
  }));

  const ws = XLSX.utils.json_to_sheet(sanitized);
  if (format === 'xlsx') {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'TrackFlow_Sample');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="trackflow_sample_dataset.xlsx"');
    res.send(buf);
    return;
  }

  const csv = XLSX.utils.sheet_to_csv(ws);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="trackflow_sample_dataset.csv"');
  res.send(csv);
});

interface ParsedUploadRow {
  rowNumber: number;
  date: string | null;
  branchName: string;
  productName: string;
  salesQty: number | null;
  demandQty: number | null;
  productionQty: number | null;
  availableInventory: number | null;
  storageCapacity: number | null;
  issues: string[];
  isDuplicateInFile: boolean;
  isDuplicateInDb: boolean;
}

const REQUIRED_COLUMNS = [
  'date',
  'branch name',
  'product name',
  'sales quantity',
  'demand quantity',
  'production quantity',
  'available inventory',
  'storage capacity',
];

function mapColumnKey(rawKey: string): string {
  const k = rawKey.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (k === 'date' || k === 'record date') return 'date';
  if (k === 'branch' || k === 'branch name' || k === 'factory') return 'branch name';
  if (k === 'product' || k === 'product name' || k === 'item') return 'product name';
  if (k === 'sales' || k === 'sales quantity' || k === 'sales qty') return 'sales quantity';
  if (k === 'demand' || k === 'demand quantity' || k === 'demand qty') return 'demand quantity';
  if (k === 'production' || k === 'production quantity' || k === 'production qty') return 'production quantity';
  if (k === 'inventory' || k === 'available inventory' || k === 'stock') return 'available inventory';
  if (k === 'capacity' || k === 'storage capacity') return 'storage capacity';
  return k;
}

function parseSpreadsheetBase64(fileName: string, contentBase64: string) {
  if (!/\.(csv|xlsx|xls)$/i.test(fileName)) {
    throw new Error('Unsupported file type. Please upload a .csv, .xlsx, or .xls file.');
  }
  const buffer = Buffer.from(contentBase64, 'base64');
  if (buffer.length === 0) {
    throw new Error('Uploaded file is empty.');
  }
  if (buffer.length > 5 * 1024 * 1024) {
    throw new Error('File exceeds the 5 MB upload limit.');
  }

  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('Spreadsheet contains no worksheets.');
  }
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], {
    defval: null,
  });
  if (rawRows.length === 0) {
    throw new Error('Uploaded file contains no data rows.');
  }
  if (rawRows.length > 10000) {
    throw new Error('Maximum 10,000 rows allowed per upload.');
  }

  const normalizedRows = rawRows.map((row) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      out[mapColumnKey(k)] = v;
    }
    return out;
  });

  const presentCols = new Set(Object.keys(normalizedRows[0]));
  const missingCols = REQUIRED_COLUMNS.filter((c) => !presentCols.has(c));
  if (missingCols.length > 0) {
    throw new Error(
      `Missing required column(s): ${missingCols.join(', ')}. Download the sample template to verify column headers.`
    );
  }

  return normalizedRows;
}

function inspectRows(normalizedRows: Record<string, unknown>[], scopedBranchName: string | null) {
  const existingOps = new Set<string>();
  const dbRows = db
    .prepare(
      `SELECT o.record_date, b.name as branch_name, p.name as product_name
       FROM operations_records o
       JOIN branches b ON b.id = o.branch_id
       JOIN products p ON p.id = o.product_id`
    )
    .all() as { record_date: string; branch_name: string; product_name: string }[];
  for (const r of dbRows) {
    existingOps.add(`${r.record_date}|${r.branch_name.toLowerCase()}|${r.product_name.toLowerCase()}`);
  }

  const seenInFile = new Set<string>();
  const parsed: ParsedUploadRow[] = [];

  for (let idx = 0; idx < normalizedRows.length; idx++) {
    const r = normalizedRows[idx];
    const rowNumber = idx + 2; // 1-indexed + header
    const issues: string[] = [];

    const date = normalizeDate(r['date']);
    if (!date) issues.push('Invalid or missing Date');

    const branchName = String(r['branch name'] ?? '').trim();
    if (!branchName) issues.push('Missing Branch Name');
    if (scopedBranchName && branchName.toLowerCase() !== scopedBranchName.toLowerCase()) {
      issues.push(`Branch Manager restricted to "${scopedBranchName}"`);
    }

    const productName = String(r['product name'] ?? '').trim();
    if (!productName) issues.push('Missing Product Name');

    const salesQty = parsePositiveInt(r['sales quantity']);
    if (salesQty === null) issues.push('Missing/invalid Sales Quantity');

    const demandQty = parsePositiveInt(r['demand quantity']);
    if (demandQty === null) issues.push('Missing/invalid Demand Quantity');

    const productionQty = parsePositiveInt(r['production quantity']);
    if (productionQty === null) issues.push('Missing/invalid Production Quantity');

    const availableInventory = parsePositiveInt(r['available inventory']);
    if (availableInventory === null) issues.push('Missing/invalid Available Inventory');

    const storageCapacity = parsePositiveInt(r['storage capacity']);
    if (storageCapacity === null || storageCapacity === 0) issues.push('Missing/invalid Storage Capacity');

    const key = date && branchName && productName
      ? `${date}|${branchName.toLowerCase()}|${productName.toLowerCase()}`
      : '';
    const isDuplicateInFile = key ? seenInFile.has(key) : false;
    const isDuplicateInDb = key ? existingOps.has(key) : false;
    if (key) seenInFile.add(key);

    parsed.push({
      rowNumber,
      date,
      branchName,
      productName,
      salesQty,
      demandQty,
      productionQty,
      availableInventory,
      storageCapacity,
      issues,
      isDuplicateInFile,
      isDuplicateInDb,
    });
  }

  return parsed;
}

apiRouter.post('/data/validate', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { fileName, contentBase64 } = req.body || {};
  if (typeof fileName !== 'string' || typeof contentBase64 !== 'string') {
    res.status(400).json({ error: 'File name and file payload are required.' });
    return;
  }

  try {
    const normalized = parseSpreadsheetBase64(fileName, contentBase64);
    const scopedBranch = user.role === 'branch_manager' ? user.branch_name || null : null;
    const inspected = inspectRows(normalized, scopedBranch);

    const invalidRows = inspected.filter((r) => r.issues.length > 0);
    const duplicateInFileCount = inspected.filter((r) => r.isDuplicateInFile).length;
    const duplicateInDbCount = inspected.filter((r) => r.isDuplicateInDb).length;
    const missingNumericRows = inspected.filter((r) =>
      r.issues.some((i) => i.startsWith('Missing/invalid'))
    ).length;

    res.json({
      fileName,
      totalRows: inspected.length,
      validRowsCount: inspected.length - invalidRows.length,
      invalidRowsCount: invalidRows.length,
      missingNumericRowsCount: missingNumericRows,
      duplicateInFileCount,
      duplicateInDbCount,
      previewRows: inspected.slice(0, 50),
      errorsSample: invalidRows.slice(0, 20).map((r) => ({
        rowNumber: r.rowNumber,
        issues: r.issues,
      })),
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse uploaded file.' });
  }
});

apiRouter.post('/data/commit', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { fileName, contentBase64, missingStrategy, duplicateStrategy } = req.body || {};
  if (typeof fileName !== 'string' || typeof contentBase64 !== 'string') {
    res.status(400).json({ error: 'File name and file payload are required.' });
    return;
  }

  try {
    const normalized = parseSpreadsheetBase64(fileName, contentBase64);
    const scopedBranch = user.role === 'branch_manager' ? user.branch_name || null : null;
    const inspected = inspectRows(normalized, scopedBranch);

    // Compute averages for imputation only if user explicitly selects 'impute'
    const validSales = inspected.map((r) => r.salesQty).filter((v): v is number => v !== null);
    const validDemand = inspected.map((r) => r.demandQty).filter((v): v is number => v !== null);
    const validProd = inspected.map((r) => r.productionQty).filter((v): v is number => v !== null);
    const validInv = inspected.map((r) => r.availableInventory).filter((v): v is number => v !== null);
    const avg = (arr: number[]) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0);
    const fallbackSales = avg(validSales);
    const fallbackDemand = avg(validDemand);
    const fallbackProd = avg(validProd);
    const fallbackInv = avg(validInv);

    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    const commitTx = db.transaction(() => {
      for (const row of inspected) {
        // Hard errors (missing date, branch, product, storage capacity, or unauthorized branch) cannot be imputed
        const hasStructuralError =
          !row.date ||
          !row.branchName ||
          !row.productName ||
          row.storageCapacity === null ||
          row.issues.some((i) => i.startsWith('Branch Manager restricted'));

        if (hasStructuralError) {
          skipped++;
          continue;
        }

        const hasMissingNumeric =
          row.salesQty === null ||
          row.demandQty === null ||
          row.productionQty === null ||
          row.availableInventory === null;

        if (hasMissingNumeric && missingStrategy !== 'impute') {
          skipped++;
          continue;
        }

        const sales = row.salesQty ?? fallbackSales;
        const demand = row.demandQty ?? fallbackDemand;
        const production = row.productionQty ?? fallbackProd;
        const inv = row.availableInventory ?? fallbackInv;
        const cap = row.storageCapacity!;

        // Ensure branch & product exist
        let branch = db
          .prepare('SELECT id FROM branches WHERE LOWER(name) = LOWER(?)')
          .get(row.branchName) as { id: number } | undefined;
        if (!branch) {
          if (user.role === 'branch_manager') {
            skipped++;
            continue;
          }
          const bRes = db
            .prepare('INSERT INTO branches (name, location, storage_capacity, is_demo) VALUES (?, ?, ?, 0)')
            .run(row.branchName, 'Uploaded Facility', cap);
          branch = { id: Number(bRes.lastInsertRowid) };
        }

        let product = db
          .prepare('SELECT id FROM products WHERE LOWER(name) = LOWER(?)')
          .get(row.productName) as { id: number } | undefined;
        if (!product) {
          const sku = `UPL-${Math.floor(1000 + Math.random() * 9000)}`;
          const pRes = db
            .prepare(
              'INSERT INTO products (sku, name, category, unit, unit_cost, is_demo) VALUES (?, ?, ?, ?, ?, 0)'
            )
            .run(sku, row.productName, 'Uploaded Category', 'units', 250);
          product = { id: Number(pRes.lastInsertRowid) };
        }

        const existingOp = db
          .prepare('SELECT id FROM operations_records WHERE record_date = ? AND branch_id = ? AND product_id = ?')
          .get(row.date, branch.id, product.id) as { id: number } | undefined;

        if (existingOp) {
          if (duplicateStrategy === 'overwrite') {
            db.prepare(
              `UPDATE operations_records
               SET sales_qty = ?, demand_qty = ?, production_qty = ?, available_inventory = ?, storage_capacity = ?, is_demo = 0
               WHERE id = ?`
            ).run(sales, demand, production, inv, cap, existingOp.id);
            updated++;
          } else {
            skipped++;
          }
        } else {
          db.prepare(
            `INSERT INTO operations_records
             (record_date, branch_id, product_id, sales_qty, demand_qty, production_qty, available_inventory, storage_capacity, is_demo)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`
          ).run(row.date, branch.id, product.id, sales, demand, production, inv, cap);
          inserted++;
        }

        // Sync inventory table with latest uploaded stock
        db.prepare(
          `INSERT INTO inventory (branch_id, product_id, current_stock, safety_stock, pending_orders)
           VALUES (?, ?, ?, 100, 0)
           ON CONFLICT(branch_id, product_id) DO UPDATE SET
             current_stock = excluded.current_stock,
             updated_at = datetime('now')`
        ).run(branch.id, product.id, inv);
      }
    });

    commitTx();

    if (inserted === 0 && updated === 0) {
      res.status(400).json({
        error: 'No rows were imported. Check validation errors or duplicate settings.',
        inserted,
        updated,
        skipped,
      });
      return;
    }

    res.json({ success: true, inserted, updated, skipped });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to commit uploaded dataset.' });
  }
});

apiRouter.post('/data/reset-demo', requireAuth, requireRole('admin'), (_req, res) => {
  const result = seedDemoData(true);
  res.json({ success: true, ...result });
});

// ---------- MODULE 8: REPORTS & ANALYTICS ----------

function buildReportData(
  reportType: string,
  granularity: string,
  scopedBranchId: number | null
): { title: string; columns: string[]; rows: Record<string, string | number>[] } {
  const periodExpr =
    granularity === 'monthly'
      ? "strftime('%Y-%m', o.record_date)"
      : granularity === 'weekly'
        ? "strftime('%Y-W%W', o.record_date)"
        : 'o.record_date';

  if (reportType === 'branch_performance') {
    const sql = `
      SELECT ${periodExpr} as period,
             b.name as branchName,
             b.location as location,
             SUM(o.demand_qty) as totalDemand,
             SUM(o.sales_qty) as totalSales,
             SUM(o.production_qty) as totalProduction,
             ROUND(AVG(o.available_inventory), 0) as avgInventory,
             b.storage_capacity as storageCapacity
      FROM operations_records o
      JOIN branches b ON b.id = o.branch_id
      ${scopedBranchId ? 'WHERE o.branch_id = ?' : ''}
      GROUP BY period, b.id
      ORDER BY period DESC, b.name ASC
      LIMIT 300
    `;
    const rows = (scopedBranchId ? db.prepare(sql).all(scopedBranchId) : db.prepare(sql).all()) as Record<
      string,
      string | number
    >[];
    return {
      title: `Branch-Wise Performance (${granularity})`,
      columns: ['Period', 'Branch', 'Location', 'Demand', 'Sales', 'Production', 'Avg Inventory', 'Storage Capacity'],
      rows: rows.map((r) => ({
        Period: r.period,
        Branch: r.branchName,
        Location: r.location,
        Demand: r.totalDemand,
        Sales: r.totalSales,
        Production: r.totalProduction,
        'Avg Inventory': r.avgInventory,
        'Storage Capacity': r.storageCapacity,
      })),
    };
  }

  if (reportType === 'inventory_status') {
    const sql = `
      SELECT b.name as branchName,
             p.sku as sku,
             p.name as productName,
             i.current_stock as currentStock,
             i.safety_stock as safetyStock,
             i.pending_orders as pendingOrders,
             b.storage_capacity as branchCapacity
      FROM inventory i
      JOIN branches b ON b.id = i.branch_id
      JOIN products p ON p.id = i.product_id
      ${scopedBranchId ? 'WHERE i.branch_id = ?' : ''}
      ORDER BY b.name ASC, p.name ASC
    `;
    const rows = (scopedBranchId ? db.prepare(sql).all(scopedBranchId) : db.prepare(sql).all()) as Record<
      string,
      string | number
    >[];
    return {
      title: 'Inventory & Storage Status Report',
      columns: ['Branch', 'SKU', 'Product', 'Current Stock', 'Safety Stock', 'Pending Orders', 'Branch Capacity', 'Status'],
      rows: rows.map((r) => ({
        Branch: r.branchName,
        SKU: r.sku,
        Product: r.productName,
        'Current Stock': r.currentStock,
        'Safety Stock': r.safetyStock,
        'Pending Orders': r.pendingOrders,
        'Branch Capacity': r.branchCapacity,
        Status:
          Number(r.currentStock) < Number(r.safetyStock)
            ? 'Low Stock'
            : Number(r.currentStock) > Number(r.safetyStock) * 3.5
              ? 'Excess Stock'
              : 'Healthy',
      })),
    };
  }

  if (reportType === 'forecasting_summary') {
    const plan = computeProductionPlan(30, scopedBranchId);
    return {
      title: '30-Day Demand Forecasting & Production Plan Report',
      columns: [
        'Branch',
        'SKU',
        'Product',
        '30d Predicted Demand',
        'Available Stock',
        'Pending Orders',
        'Safety Stock',
        'Recommended Production',
        'Recent Actual Production',
        'Status',
      ],
      rows: plan.map((p) => ({
        Branch: p.branchName,
        SKU: p.sku,
        Product: p.productName,
        '30d Predicted Demand': p.predictedDemand,
        'Available Stock': p.availableStock,
        'Pending Orders': p.pendingOrders,
        'Safety Stock': p.safetyStock,
        'Recommended Production': p.recommendedProduction,
        'Recent Actual Production': p.recentActualProduction,
        Status: p.status,
      })),
    };
  }

  // Default: demand_vs_production
  const sql = `
    SELECT ${periodExpr} as period,
           p.name as productName,
           SUM(o.demand_qty) as totalDemand,
           SUM(o.production_qty) as totalProduction,
           SUM(o.sales_qty) as totalSales,
           (SUM(o.production_qty) - SUM(o.demand_qty)) as netGap
    FROM operations_records o
    JOIN products p ON p.id = o.product_id
    ${scopedBranchId ? 'WHERE o.branch_id = ?' : ''}
    GROUP BY period, p.id
    ORDER BY period DESC, p.name ASC
    LIMIT 300
  `;
  const rows = (scopedBranchId ? db.prepare(sql).all(scopedBranchId) : db.prepare(sql).all()) as Record<
    string,
    string | number
  >[];
  return {
    title: `Demand vs Production Comparison (${granularity})`,
    columns: ['Period', 'Product', 'Demand Qty', 'Production Qty', 'Sales Qty', 'Net Gap (Prod - Demand)'],
    rows: rows.map((r) => ({
      Period: r.period,
      Product: r.productName,
      'Demand Qty': r.totalDemand,
      'Production Qty': r.totalProduction,
      'Sales Qty': r.totalSales,
      'Net Gap (Prod - Demand)': r.netGap,
    })),
  };
}

apiRouter.get('/reports', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const reportType = String(req.query.type || 'demand_vs_production');
  const granularity = String(req.query.granularity || 'weekly');
  const scopedBranchId = user.role === 'branch_manager' ? user.branch_id : null;

  const data = buildReportData(reportType, granularity, scopedBranchId);
  res.json(data);
});

apiRouter.get('/reports/export', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const reportType = String(req.query.type || 'demand_vs_production');
  const granularity = String(req.query.granularity || 'weekly');
  const format = String(req.query.format || 'csv').toLowerCase();
  const scopedBranchId = user.role === 'branch_manager' ? user.branch_id : null;

  const data = buildReportData(reportType, granularity, scopedBranchId);
  const sanitizedRows = data.rows.map((row) => {
    const out: Record<string, string | number> = {};
    for (const col of data.columns) {
      out[col] = safeCell(row[col]);
    }
    return out;
  });

  const ws = XLSX.utils.json_to_sheet(sanitizedRows, { header: data.columns });
  const fileBase = `trackflow_${reportType}_${granularity}`;

  if (format === 'xlsx') {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fileBase}.xlsx"`);
    res.send(buf);
    return;
  }

  const csv = XLSX.utils.sheet_to_csv(ws);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${fileBase}.csv"`);
  res.send(csv);
});

// ---------- INTELLIGENT FORECASTING & DECISION MODULES ----------

apiRouter.get('/intelligence/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const scopedBranchId = user.role === 'branch_manager' ? user.branch_id : null;
  res.json(getSmartNotifications(scopedBranchId));
});

apiRouter.post('/intelligence/notifications/read', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const scopedBranchId = user.role === 'branch_manager' ? user.branch_id : null;
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : undefined;
  const all = Boolean(req.body?.all);
  const result = markNotificationsRead(ids, all, scopedBranchId);
  res.json(result);
});

apiRouter.get('/intelligence/assistant', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const scopedBranchId = user.role === 'branch_manager' ? user.branch_id : null;
  res.json(getDecisionRecommendations(scopedBranchId));
});

apiRouter.post('/intelligence/what-if', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const productId = Number(req.body?.productId);
  const branchParam = req.body?.branchId;
  const requestedBranchId =
    branchParam !== undefined && branchParam !== null && branchParam !== '' && branchParam !== 'all'
      ? Number(branchParam)
      : null;
  const scopedBranchId = user.role === 'branch_manager' ? user.branch_id : null;
  const horizonDays = Number(req.body?.horizonDays ?? 30);
  const demandChangePct = Number(req.body?.demandChangePct ?? 0);
  const safetyStockPct = Number(req.body?.safetyStockPct ?? 0);

  if (!Number.isFinite(productId) || productId <= 0) {
    res.status(400).json({ error: 'Valid productId is required.' });
    return;
  }

  try {
    const result = runWhatIfSimulation(
      {
        productId,
        branchId: requestedBranchId,
        horizonDays,
        demandChangePct,
        safetyStockPct,
      },
      scopedBranchId
    );
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Simulation failed.' });
  }
});

apiRouter.get('/intelligence/accuracy', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const productId = Number(req.query.productId);
  const branchParam = req.query.branchId;
  let branchId =
    branchParam && branchParam !== 'all' ? Number(branchParam) : null;

  if (user.role === 'branch_manager') {
    branchId = user.branch_id;
  }

  if (!Number.isFinite(productId) || productId <= 0) {
    res.status(400).json({ error: 'Valid productId query parameter is required.' });
    return;
  }

  try {
    const result = evaluateForecastAccuracy(productId, branchId);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Accuracy check failed.' });
  }
});

apiRouter.get('/intelligence/smart-report', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const scopedBranchId = user.role === 'branch_manager' ? user.branch_id : null;
  res.json(buildSmartReport(scopedBranchId));
});

apiRouter.get('/intelligence/smart-report/export', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const scopedBranchId = user.role === 'branch_manager' ? user.branch_id : null;
  const format = String(req.query.format || 'xlsx').toLowerCase() === 'csv' ? 'csv' : 'xlsx';
  const exported = exportSmartReportFile(scopedBranchId, format);
  res.setHeader('Content-Type', exported.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
  res.send(exported.buffer);
});
