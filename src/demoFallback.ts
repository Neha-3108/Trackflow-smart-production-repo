import * as XLSX from 'xlsx';
import type {
  AccuracyComparisonPoint,
  AuthUser,
  Branch,
  DashboardResponse,
  DecisionAssistantResponse,
  DecisionRecommendation,
  DistributionResponse,
  EnrichedBranch,
  ForecastAccuracyResult,
  ForecastResponse,
  InventoryItem,
  MetaResponse,
  ModelAccuracySummary,
  Product,
  ProductionPlanItem,
  SmartNotification,
  SmartNotificationCategory,
  SmartNotificationsResponse,
  SmartReportResponse,
  StorageSummary,
  ValidationPreview,
  WhatIfSimulationResponse,
} from './types.ts';

interface OpRecord {
  date: string;
  branchId: number;
  productId: number;
  salesQty: number;
  demandQty: number;
  productionQty: number;
  availableInventory: number;
  storageCapacity: number;
  isDemo: number;
}

interface InvRecord {
  id: number;
  branchId: number;
  productId: number;
  currentStock: number;
  safetyStock: number;
  pendingOrders: number;
  updatedAt: string;
}

interface TransferLogRecord {
  id: number;
  fromBranchId: number;
  toBranchId: number;
  productId: number;
  quantity: number;
  reason: string;
  executedBy: string;
  createdAt: string;
}

interface DemoState {
  branches: Branch[];
  products: Product[];
  inventory: InvRecord[];
  operations: OpRecord[];
  transferLogs: TransferLogRecord[];
  readNotifications: Record<string, string>;
}

let state: DemoState | null = null;

function deterministicNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function createInitialState(): DemoState {
  const branches: Branch[] = [
    { id: 1, name: 'Pune Plant', location: 'Pune, Maharashtra', storage_capacity: 8200, is_demo: 1 },
    { id: 2, name: 'Chennai Hub', location: 'Chennai, Tamil Nadu', storage_capacity: 6400, is_demo: 1 },
    { id: 3, name: 'Ahmedabad Unit', location: 'Ahmedabad, Gujarat', storage_capacity: 6800, is_demo: 1 },
    { id: 4, name: 'Bengaluru Facility', location: 'Bengaluru, Karnataka', storage_capacity: 6200, is_demo: 1 },
    { id: 5, name: 'Noida Assembly', location: 'Noida, Uttar Pradesh', storage_capacity: 6500, is_demo: 1 },
  ];

  const products: Product[] = [
    { id: 1, sku: 'TF-101', name: 'Industrial Servo Motor', category: 'Motion Control', unit: 'units', unit_cost: 420, is_demo: 1 },
    { id: 2, sku: 'TF-102', name: 'Hydraulic Valve Assembly', category: 'Fluid Power', unit: 'units', unit_cost: 285, is_demo: 1 },
    { id: 3, sku: 'TF-103', name: 'CNC Spindle Bearing', category: 'Precision Mechanics', unit: 'units', unit_cost: 165, is_demo: 1 },
    { id: 4, sku: 'TF-104', name: 'Smart PLC Controller', category: 'Automation', unit: 'units', unit_cost: 610, is_demo: 1 },
    { id: 5, sku: 'TF-105', name: 'Heavy-Duty Gearbox', category: 'Powertrain', unit: 'units', unit_cost: 790, is_demo: 1 },
    { id: 6, sku: 'TF-106', name: 'Thermal Cooling Unit', category: 'Thermal Systems', unit: 'units', unit_cost: 340, is_demo: 1 },
  ];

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

  const inventory: InvRecord[] = [];
  const operations: OpRecord[] = [];
  const today = new Date();
  const days = 90;
  let invId = 1;

  for (let bIdx = 0; bIdx < branches.length; bIdx++) {
    const branch = branches[bIdx];
    for (let pIdx = 0; pIdx < products.length; pIdx++) {
      const product = products[pIdx];
      const prof = profileMatrix[branch.name][product.name];
      inventory.push({
        id: invId++,
        branchId: branch.id,
        productId: product.id,
        currentStock: prof.stock,
        safetyStock: prof.safety,
        pendingOrders: prof.pending,
        updatedAt: today.toISOString(),
      });

      let runningStock = Math.max(80, Math.round(prof.stock * 0.85));
      for (let d = days - 1; d >= 0; d--) {
        const dt = new Date(today);
        dt.setDate(today.getDate() - d);
        const dateStr = dt.toISOString().slice(0, 10);
        const dayIndex = days - 1 - d;
        const dow = dt.getDay();
        const dowFactor = dow === 0 ? 0.72 : dow === 6 ? 0.85 : dow === 2 || dow === 3 ? 1.12 : 1.04;

        const noise = (deterministicNoise(dayIndex * 31 + bIdx * 17 + pIdx * 7) - 0.5) * 0.22;
        const demand = Math.max(4, Math.round((prof.baseDemand + prof.trend * dayIndex) * dowFactor * (1 + noise)));
        const prodNoise = (deterministicNoise(dayIndex * 19 + bIdx * 23 + pIdx * 11) - 0.5) * 0.16;
        const production = Math.max(2, Math.round(demand * prof.prodFactor * (1 + prodNoise)));
        const sales = Math.min(demand, Math.max(2, Math.round(demand * 0.94 + runningStock * 0.01)));
        runningStock = Math.max(20, runningStock + production - sales);

        operations.push({
          date: dateStr,
          branchId: branch.id,
          productId: product.id,
          salesQty: sales,
          demandQty: demand,
          productionQty: production,
          availableInventory: runningStock,
          storageCapacity: branch.storage_capacity,
          isDemo: 1,
        });
      }
    }
  }

  return {
    branches,
    products,
    inventory,
    operations,
    transferLogs: [],
    readNotifications: {},
  };
}

function getState(): DemoState {
  if (!state) {
    state = createInitialState();
  }
  return state;
}

export function getFallbackDemoUser(): AuthUser {
  return {
    id: 0,
    name: 'Guest Judge (Demo Mode)',
    email: 'demo@trackflow.local',
    role: 'admin',
    branch_id: null,
    branch_name: null,
    isDemo: true,
  };
}

function getSeries(productId: number, branchId: number | null) {
  const s = getState();
  const byDate = new Map<string, { demand: number; sales: number; production: number }>();
  for (const op of s.operations) {
    if (op.productId !== productId) continue;
    if (branchId !== null && op.branchId !== branchId) continue;
    const prev = byDate.get(op.date) || { demand: 0, sales: 0, production: 0 };
    prev.demand += op.demandQty;
    prev.sales += op.salesQty;
    prev.production += op.productionQty;
    byDate.set(op.date, prev);
  }
  return Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, v]) => ({ date, ...v }));
}

function linearFit(values: number[]): { slope: number; intercept: number } {
  const n = values.length;
  if (n < 2) return { slope: 0, intercept: values[0] || 0 };
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

function dowMultipliers(series: { date: string; demand: number }[]): number[] {
  const sums = Array(7).fill(0);
  const counts = Array(7).fill(0);
  let total = 0;
  for (const pt of series) {
    const dow = new Date(`${pt.date}T00:00:00Z`).getUTCDay();
    sums[dow] += pt.demand;
    counts[dow] += 1;
    total += pt.demand;
  }
  const avg = series.length ? total / series.length : 1;
  return sums.map((sum, idx) => (counts[idx] && avg ? Math.max(0.6, Math.min(1.4, sum / counts[idx] / avg)) : 1));
}

function predictSeries(
  history: { date: string; demand: number; sales: number; production: number }[],
  horizonDays: number,
  model: 'linear_seasonal' | 'holt_smoothing' | 'weighted_ma'
) {
  const vals = history.map((h) => h.demand);
  const n = vals.length;
  const fit = linearFit(vals);
  const mults = dowMultipliers(history);
  const lastDate = history.length ? new Date(`${history[history.length - 1].date}T00:00:00Z`) : new Date();

  let holtLevel = vals[0] || 0;
  let holtTrend = n > 1 ? vals[1] - vals[0] : 0;
  for (let i = 1; i < n; i++) {
    const prevLevel = holtLevel;
    holtLevel = 0.35 * vals[i] + 0.65 * (holtLevel + holtTrend);
    holtTrend = 0.15 * (holtLevel - prevLevel) + 0.85 * holtTrend;
  }

  const tail = vals.slice(-14);
  const wSum = tail.reduce((acc, v, i) => acc + v * (i + 1), 0);
  const wTotal = (tail.length * (tail.length + 1)) / 2 || 1;
  const wmaBase = wSum / wTotal;

  const out: { date: string; predicted: number; lower: number; upper: number }[] = [];
  for (let step = 1; step <= horizonDays; step++) {
    const dt = new Date(lastDate);
    dt.setUTCDate(lastDate.getUTCDate() + step);
    const dow = dt.getUTCDay();
    const season = mults[dow] || 1;
    let base = 0;
    if (model === 'linear_seasonal') {
      base = (fit.intercept + fit.slope * (n - 1 + step)) * season;
    } else if (model === 'holt_smoothing') {
      base = (holtLevel + step * Math.max(-2, Math.min(4, holtTrend))) * (0.5 + 0.5 * season);
    } else {
      base = (wmaBase + fit.slope * step * 0.4) * season;
    }
    const predicted = Math.max(1, Math.round(base));
    const band = Math.max(2, Math.round(predicted * (0.09 + step * 0.002)));
    out.push({
      date: dt.toISOString().slice(0, 10),
      predicted,
      lower: Math.max(0, predicted - band),
      upper: predicted + band,
    });
  }
  return out;
}

function evalMetrics(actuals: number[], preds: number[]) {
  if (!actuals.length || actuals.length !== preds.length) {
    return { mae: null, rmse: null, mape: null, r2: null, testPoints: 0 };
  }
  let absSum = 0;
  let sqSum = 0;
  let pctSum = 0;
  let pctCount = 0;
  const mean = actuals.reduce((a, b) => a + b, 0) / actuals.length;
  let ssTot = 0;

  for (let i = 0; i < actuals.length; i++) {
    const err = actuals[i] - preds[i];
    absSum += Math.abs(err);
    sqSum += err * err;
    ssTot += (actuals[i] - mean) ** 2;
    if (actuals[i] > 0) {
      pctSum += (Math.abs(err) / actuals[i]) * 100;
      pctCount++;
    }
  }
  const mae = Number((absSum / actuals.length).toFixed(2));
  const rmse = Number(Math.sqrt(sqSum / actuals.length).toFixed(2));
  const mape = pctCount ? Number((pctSum / pctCount).toFixed(2)) : null;
  const r2 = ssTot > 0 ? Number((1 - sqSum / ssTot).toFixed(3)) : null;
  return { mae, rmse, mape, r2, testPoints: actuals.length };
}

function buildForecast(
  productId: number,
  branchId: number | null,
  horizonDays: number,
  selectedModel: 'linear_seasonal' | 'holt_smoothing' | 'weighted_ma'
): ForecastResponse {
  const s = getState();
  const product = s.products.find((p) => p.id === productId) || s.products[0];
  const branch = branchId !== null ? s.branches.find((b) => b.id === branchId) || null : null;
  const history = getSeries(product.id, branch ? branch.id : null);
  const split = Math.max(10, Math.floor(history.length * 0.8));
  const train = history.slice(0, split);
  const test = history.slice(split);
  const testPreds = predictSeries(train, test.length, selectedModel);
  const metrics = evalMetrics(
    test.map((t) => t.demand),
    testPreds.map((p) => p.predicted)
  );
  const forecast = predictSeries(history, horizonDays, selectedModel);
  const totalPredictedDemand = forecast.reduce((acc, f) => acc + f.predicted, 0);
  const labels: Record<string, string> = {
    linear_seasonal: 'Linear + Seasonal Trend',
    holt_smoothing: 'Holt Exponential Smoothing',
    weighted_ma: 'Weighted Moving Average',
  };

  return {
    productId: product.id,
    productName: product.name,
    branchId: branch ? branch.id : null,
    branchName: branch ? branch.name : 'All Branches (Enterprise)',
    horizonDays,
    selectedModel,
    modelLabel: labels[selectedModel] || 'Linear + Seasonal Trend',
    dataStatus: history.length >= 21 ? 'sufficient' : history.length >= 7 ? 'limited' : 'insufficient',
    warning: null,
    metrics,
    history,
    forecast,
    totalPredictedDemand,
    avgDailyPredicted: Math.round(totalPredictedDemand / Math.max(1, forecast.length)),
  };
}

function buildProductionPlan(horizonDays: number, branchIdFilter: number | null): ProductionPlanItem[] {
  const s = getState();
  const items: ProductionPlanItem[] = [];
  const branchUsed = new Map<number, number>();
  for (const inv of s.inventory) {
    branchUsed.set(inv.branchId, (branchUsed.get(inv.branchId) || 0) + inv.currentStock);
  }

  for (const inv of s.inventory) {
    if (branchIdFilter !== null && inv.branchId !== branchIdFilter) continue;
    const branch = s.branches.find((b) => b.id === inv.branchId)!;
    const product = s.products.find((p) => p.id === inv.productId)!;
    const fc = buildForecast(product.id, branch.id, horizonDays, 'linear_seasonal');
    const recentActualProduction = fc.history
      .slice(-horizonDays)
      .reduce((sum, h) => sum + h.production, 0);
    const used = branchUsed.get(branch.id) || 0;
    const remaining = Math.max(0, branch.storage_capacity - used);
    const netNeed = fc.totalPredictedDemand + inv.pendingOrders + inv.safetyStock - inv.currentStock;
    const uncapped = Math.max(0, netNeed);
    const recommendedProduction = Math.min(uncapped, remaining + Math.round(fc.totalPredictedDemand * 0.7));
    const varianceVsActual = recommendedProduction - recentActualProduction;
    const ratio = inv.currentStock / Math.max(1, fc.totalPredictedDemand + inv.safetyStock);
    const status: ProductionPlanItem['status'] =
      inv.currentStock < inv.safetyStock || uncapped > 0 && ratio < 0.75
        ? 'Shortage Risk'
        : ratio > 1.35 || recentActualProduction > fc.totalPredictedDemand * 1.25
        ? 'Overproduction'
        : 'Optimal';

    items.push({
      inventoryId: inv.id,
      branchId: branch.id,
      branchName: branch.name,
      branchLocation: branch.location,
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      unit: product.unit,
      predictedDemand: fc.totalPredictedDemand,
      availableStock: inv.currentStock,
      pendingOrders: inv.pendingOrders,
      safetyStock: inv.safetyStock,
      recentActualProduction,
      recommendedProduction,
      varianceVsActual,
      status,
      branchStorageCapacity: branch.storage_capacity,
      branchUsedStorage: used,
      branchRemainingStorage: remaining,
      capacityWarning:
        uncapped > recommendedProduction
          ? `Capped to prevent exceeding ${branch.name} storage capacity (${remaining.toLocaleString()} units free).`
          : null,
      rationale:
        status === 'Shortage Risk'
          ? `Current stock (${inv.currentStock}) covers less than projected ${horizonDays}-day demand + pending orders.`
          : status === 'Overproduction'
          ? `Stock surplus detected (${inv.currentStock} on hand); scale down output to free warehouse space.`
          : `Production aligned cleanly with ${horizonDays}-day forecast and safety buffer.`,
    });
  }
  return items;
}

function buildDistribution(horizonDays: number): DistributionResponse {
  const s = getState();
  const plan = buildProductionPlan(horizonDays, null);
  const transfers: DistributionResponse['transfers'] = [];
  const positions: DistributionResponse['branchPositions'] = [];
  const directives: DistributionResponse['productionDirectives'] = [];

  for (const p of s.products) {
    const productPlans = plan.filter((item) => item.productId === p.id);
    const surpluses: { item: ProductionPlanItem; avail: number }[] = [];
    const deficits: { item: ProductionPlanItem; need: number }[] = [];

    for (const item of productPlans) {
      const required = item.predictedDemand + item.pendingOrders + item.safetyStock;
      const net = item.availableStock - required;
      positions.push({
        branchId: item.branchId,
        branchName: item.branchName,
        productId: item.productId,
        productName: item.productName,
        availableStock: item.availableStock,
        requiredStock: required,
        netPosition: net,
        classification: net > 120 ? 'Surplus' : net < -60 ? 'Deficit' : 'Balanced',
      });
      if (net > 120) surpluses.push({ item, avail: net });
      else if (net < -60) deficits.push({ item, need: Math.abs(net) });
    }

    surpluses.sort((a, b) => b.avail - a.avail);
    deficits.sort((a, b) => b.need - a.need);

    for (const def of deficits) {
      let remainingNeed = def.need;
      let toSpace = def.item.branchRemainingStorage;
      for (const sup of surpluses) {
        if (remainingNeed <= 0 || sup.avail <= 0 || toSpace <= 0) break;
        const qty = Math.min(remainingNeed, sup.avail, toSpace);
        if (qty >= 25) {
          transfers.push({
            id: `${p.id}-${sup.item.branchId}-${def.item.branchId}`,
            productId: p.id,
            productName: p.name,
            sku: p.sku,
            fromBranchId: sup.item.branchId,
            fromBranchName: sup.item.branchName,
            toBranchId: def.item.branchId,
            toBranchName: def.item.branchName,
            quantity: qty,
            fromSurplusBefore: sup.avail,
            toDeficitBefore: remainingNeed,
            toRemainingStorage: toSpace,
            reason: `Rebalance ${sup.item.branchName} surplus to cover ${def.item.branchName} deficit.`,
          });
          sup.avail -= qty;
          remainingNeed -= qty;
          toSpace -= qty;
        }
      }
      if (remainingNeed > 20) {
        directives.push({
          branchId: def.item.branchId,
          branchName: def.item.branchName,
          productId: p.id,
          productName: p.name,
          sku: p.sku,
          postTransferDeficit: remainingNeed,
          recommendedProduction: Math.min(remainingNeed, Math.max(0, toSpace + Math.round(def.item.predictedDemand * 0.5))),
          branchRemainingStorage: toSpace,
          reason: 'Residual deficit remaining after cross-branch surplus allocation.',
        });
      }
    }
  }

  const totalUnitsTransferred = transfers.reduce((a, t) => a + t.quantity, 0);
  const totalNewProductionRecommended = directives.reduce((a, d) => a + d.recommendedProduction, 0);

  return {
    horizonDays,
    summary: {
      totalTransfers: transfers.length,
      totalUnitsTransferred,
      productionAvoided: totalUnitsTransferred,
      totalNewProductionRecommended,
      surplusBranchesCount: new Set(transfers.map((t) => t.fromBranchId)).size,
      deficitBranchesCount: new Set(transfers.map((t) => t.toBranchId)).size,
    },
    transfers,
    productionDirectives: directives,
    branchPositions: positions,
    recentLogs: s.transferLogs.map((l) => ({
      id: l.id,
      quantity: l.quantity,
      reason: l.reason,
      executedBy: l.executedBy,
      createdAt: l.createdAt,
      fromBranchName: s.branches.find((b) => b.id === l.fromBranchId)?.name || 'Source',
      toBranchName: s.branches.find((b) => b.id === l.toBranchId)?.name || 'Target',
      productName: s.products.find((p) => p.id === l.productId)?.name || 'Product',
      sku: s.products.find((p) => p.id === l.productId)?.sku || 'SKU',
    })),
  };
}

function buildNotifications(): SmartNotificationsResponse {
  const s = getState();
  const plan = buildProductionPlan(30, null);
  const list: SmartNotification[] = [];
  const evalDate = s.operations[s.operations.length - 1]?.date || new Date().toISOString().slice(0, 10);

  for (const item of plan) {
    const readAt = s.readNotifications[`shortage-${item.branchId}-${item.productId}`] || null;
    if (item.availableStock <= item.safetyStock) {
      const id = `shortage-${item.branchId}-${item.productId}`;
      list.push({
        id,
        category: 'Potential Stock Shortage',
        severity: 'critical',
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        branchId: item.branchId,
        branchName: item.branchName,
        issue: `Stock (${item.availableStock}) is at or below safety reserve (${item.safetyStock}).`,
        relevantValues: `${item.availableStock} on hand vs ${item.safetyStock} safety floor`,
        metrics: { stock: item.availableStock, safety: item.safetyStock, demand30d: item.predictedDemand },
        detectedAt: evalDate,
        recommendedAction: `Schedule inbound transfer or add ${item.recommendedProduction} units to ${item.branchName}.`,
        isRead: Boolean(s.readNotifications[id]),
        readAt: s.readNotifications[id] || null,
      });
    } else if (item.availableStock > item.predictedDemand * 1.45) {
      const id = `excess-${item.branchId}-${item.productId}`;
      list.push({
        id,
        category: 'Excess Inventory',
        severity: 'warning',
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        branchId: item.branchId,
        branchName: item.branchName,
        issue: `Inventory (${item.availableStock}) exceeds 1.45x 30-day projected demand (${item.predictedDemand}).`,
        relevantValues: `${item.availableStock} stock vs ${item.predictedDemand} 30d demand`,
        metrics: { stock: item.availableStock, demand30d: item.predictedDemand },
        detectedAt: evalDate,
        recommendedAction: 'Transfer surplus stock to high-demand branches and pause batch runs.',
        isRead: Boolean(s.readNotifications[id]),
        readAt: s.readNotifications[id] || null,
      });
    }
    if (item.status === 'Overproduction') {
      const id = `overprod-${item.branchId}-${item.productId}`;
      list.push({
        id,
        category: 'Overproduction',
        severity: 'warning',
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        branchId: item.branchId,
        branchName: item.branchName,
        issue: `Recent 30-day production (${item.recentActualProduction}) outpaced forecast demand (${item.predictedDemand}).`,
        relevantValues: `${item.recentActualProduction} produced vs ${item.predictedDemand} demand`,
        metrics: { actualProd: item.recentActualProduction, demand30d: item.predictedDemand },
        detectedAt: evalDate,
        recommendedAction: `Reduce ${item.branchName} run rate to ${item.recommendedProduction} units.`,
        isRead: Boolean(s.readNotifications[id]),
        readAt: s.readNotifications[id] || null,
      });
    } else if (item.status === 'Shortage Risk') {
      const id = `underprod-${item.branchId}-${item.productId}`;
      list.push({
        id,
        category: 'Underproduction',
        severity: 'critical',
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        branchId: item.branchId,
        branchName: item.branchName,
        issue: `Projected demand + orders (${item.predictedDemand + item.pendingOrders}) exceeds available coverage.`,
        relevantValues: `Recommended +${item.recommendedProduction} units`,
        metrics: { recommended: item.recommendedProduction, demand30d: item.predictedDemand },
        detectedAt: evalDate,
        recommendedAction: `Increase ${item.branchName} output or dispatch stock transfers immediately.`,
        isRead: Boolean(s.readNotifications[id]),
        readAt: s.readNotifications[id] || null,
      });
    }
    void readAt;
  }

  for (const p of s.products) {
    const fc = buildForecast(p.id, null, 30, 'linear_seasonal');
    const recentAvg =
      fc.history.slice(-14).reduce((sum, h) => sum + h.demand, 0) / Math.max(1, fc.history.slice(-14).length);
    const pctDelta = ((fc.avgDailyPredicted - recentAvg) / Math.max(1, recentAvg)) * 100;
    if (pctDelta >= 4) {
      const id = `surge-${p.id}`;
      list.push({
        id,
        category: 'Expected Demand Increase',
        severity: 'info',
        productId: p.id,
        productName: p.name,
        sku: p.sku,
        branchId: null,
        branchName: 'Enterprise Network',
        issue: `Projected demand rising +${pctDelta.toFixed(1)}% over recent 14-day daily average.`,
        relevantValues: `${Math.round(recentAvg)}/day -> ${fc.avgDailyPredicted}/day`,
        metrics: { deltaPct: Number(pctDelta.toFixed(1)), predictedDaily: fc.avgDailyPredicted },
        detectedAt: evalDate,
        recommendedAction: 'Pre-stage raw materials and review branch capacity allocations.',
        isRead: Boolean(s.readNotifications[id]),
        readAt: s.readNotifications[id] || null,
      });
    } else if (pctDelta <= -4) {
      const id = `cool-${p.id}`;
      list.push({
        id,
        category: 'Expected Demand Decrease',
        severity: 'info',
        productId: p.id,
        productName: p.name,
        sku: p.sku,
        branchId: null,
        branchName: 'Enterprise Network',
        issue: `Projected demand softening by ${pctDelta.toFixed(1)}% relative to recent 14-day average.`,
        relevantValues: `${Math.round(recentAvg)}/day -> ${fc.avgDailyPredicted}/day`,
        metrics: { deltaPct: Number(pctDelta.toFixed(1)), predictedDaily: fc.avgDailyPredicted },
        detectedAt: evalDate,
        recommendedAction: 'Trim replenishment targets to prevent excess finished inventory.',
        isRead: Boolean(s.readNotifications[id]),
        readAt: s.readNotifications[id] || null,
      });
    }
  }

  const categoryCounts: Record<SmartNotificationCategory, number> = {
    Overproduction: 0,
    Underproduction: 0,
    'Expected Demand Increase': 0,
    'Expected Demand Decrease': 0,
    'Excess Inventory': 0,
    'Potential Stock Shortage': 0,
  };
  for (const n of list) categoryCounts[n.category]++;
  const unreadCount = list.filter((n) => !n.isRead).length;

  return {
    unreadCount,
    totalCount: list.length,
    lastEvaluatedDate: evalDate,
    categoryCounts,
    notifications: list.slice(0, 40),
  };
}

function buildDashboard(): DashboardResponse {
  const s = getState();
  const plan = buildProductionPlan(30, null);
  const byDate = new Map<string, { demand: number; sales: number; production: number }>();
  for (const op of s.operations) {
    const prev = byDate.get(op.date) || { demand: 0, sales: 0, production: 0 };
    prev.demand += op.demandQty;
    prev.sales += op.salesQty;
    prev.production += op.productionQty;
    byDate.set(op.date, prev);
  }
  const timeSeries = Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-45)
    .map(([date, v]) => ({ date, ...v }));

  const totalStorageCapacity = s.branches.reduce((a, b) => a + b.storage_capacity, 0);
  const availableInventory = s.inventory.reduce((a, i) => a + i.currentStock, 0);
  const totalPredictedDemand = plan.reduce((a, p) => a + p.predictedDemand, 0);
  const totalActualProduction = plan.reduce((a, p) => a + p.recentActualProduction, 0);

  const branchComparison = s.branches.map((b) => {
    const bPlans = plan.filter((p) => p.branchId === b.id);
    const currentStock = bPlans.reduce((a, p) => a + p.availableStock, 0);
    return {
      branchId: b.id,
      branchName: b.name,
      location: b.location,
      storageCapacity: b.storage_capacity,
      currentStock,
      predictedDemand: bPlans.reduce((a, p) => a + p.predictedDemand, 0),
      actualProduction: bPlans.reduce((a, p) => a + p.recentActualProduction, 0),
      utilizationPct: Math.round((currentStock / Math.max(1, b.storage_capacity)) * 100),
    };
  });

  const productComparison = s.products.map((p) => {
    const pPlans = plan.filter((item) => item.productId === p.id);
    return {
      productName: p.name,
      predictedDemand: pPlans.reduce((a, item) => a + item.predictedDemand, 0),
      actualProduction: pPlans.reduce((a, item) => a + item.recentActualProduction, 0),
      availableStock: pPlans.reduce((a, item) => a + item.availableStock, 0),
    };
  });

  const alerts = plan
    .filter((p) => p.status !== 'Optimal')
    .slice(0, 12)
    .map((p) => ({
      severity: (p.status === 'Shortage Risk' ? 'critical' : 'warning') as 'critical' | 'warning',
      type: p.status,
      branchName: p.branchName,
      productName: p.productName,
      detail: p.rationale,
    }));

  return {
    kpis: {
      totalProducts: s.products.length,
      totalBranches: s.branches.length,
      totalPredictedDemand,
      totalActualProduction,
      availableInventory,
      totalStorageCapacity,
      storageUtilizationPct: Math.round((availableInventory / Math.max(1, totalStorageCapacity)) * 100),
      overproductionAlertsCount: plan.filter((p) => p.status === 'Overproduction').length,
      underproductionAlertsCount: plan.filter((p) => p.status === 'Shortage Risk').length,
    },
    timeSeries,
    branchComparison,
    productComparison,
    alerts,
  };
}

function buildAccuracy(productId: number, branchId: number | null): ForecastAccuracyResult {
  const s = getState();
  const product = s.products.find((p) => p.id === productId) || s.products[0];
  const branch = branchId !== null ? s.branches.find((b) => b.id === branchId) || null : null;
  const history = getSeries(product.id, branch ? branch.id : null);
  const split = Math.max(14, Math.floor(history.length * 0.8));
  const train = history.slice(0, split);
  const test = history.slice(split);

  const specs: { model: 'linear_seasonal' | 'holt_smoothing' | 'weighted_ma'; label: string }[] = [
    { model: 'linear_seasonal', label: 'Linear + Seasonal Trend' },
    { model: 'holt_smoothing', label: 'Holt Exponential Smoothing' },
    { model: 'weighted_ma', label: 'Weighted Moving Average' },
  ];

  const models: ModelAccuracySummary[] = specs.map((spec) => {
    const preds = predictSeries(train, test.length, spec.model);
    const metrics = evalMetrics(
      test.map((t) => t.demand),
      preds.map((p) => p.predicted)
    );
    const points: AccuracyComparisonPoint[] = test.map((t, idx) => {
      const forecastedDemand = preds[idx]?.predicted ?? t.demand;
      const error = t.demand - forecastedDemand;
      const absError = Math.abs(error);
      return {
        date: t.date,
        actualDemand: t.demand,
        forecastedDemand,
        error,
        absError,
        pctError: t.demand > 0 ? Number(((absError / t.demand) * 100).toFixed(1)) : null,
      };
    });
    return {
      model: spec.model,
      modelLabel: spec.label,
      isBest: false,
      metrics,
      accuracyPct: metrics.mape !== null ? Number(Math.max(0, 100 - metrics.mape).toFixed(1)) : null,
      points,
    };
  });

  models.sort((a, b) => (a.metrics.mape ?? 999) - (b.metrics.mape ?? 999));
  if (models[0]) models[0].isBest = true;

  return {
    productId: product.id,
    productName: product.name,
    branchId: branch ? branch.id : null,
    branchName: branch ? branch.name : 'All Branches (Enterprise)',
    totalHistoricalDays: history.length,
    trainDays: train.length,
    testDays: test.length,
    bestModel: models[0]?.model || 'linear_seasonal',
    bestModelLabel: models[0]?.modelLabel || 'Linear + Seasonal Trend',
    dataStatus: history.length >= 21 ? 'sufficient' : 'insufficient',
    warning: null,
    models,
  };
}

function buildWhatIf(
  productId: number,
  branchId: number | null,
  horizonDays: number,
  demandChangePct: number,
  safetyStockPct: number
): WhatIfSimulationResponse {
  const s = getState();
  const product = s.products.find((p) => p.id === productId) || s.products[0];
  const branch = branchId !== null ? s.branches.find((b) => b.id === branchId) || null : null;
  const fc = buildForecast(product.id, branch ? branch.id : null, horizonDays, 'linear_seasonal');
  const invRows = s.inventory.filter((i) => i.productId === product.id && (!branch || i.branchId === branch.id));

  const availableStock = invRows.reduce((a, i) => a + i.currentStock, 0);
  const pendingOrders = invRows.reduce((a, i) => a + i.pendingOrders, 0);
  const baseSafety = invRows.reduce((a, i) => a + i.safetyStock, 0);
  const simSafety = Math.max(0, Math.round(baseSafety * (1 + safetyStockPct / 100)));
  const storageCapacity = branch
    ? branch.storage_capacity
    : s.branches.reduce((a, b) => a + b.storage_capacity, 0);

  const baseDemand = fc.totalPredictedDemand;
  const simDemand = Math.max(1, Math.round(baseDemand * (1 + demandChangePct / 100)));
  const baseRecProd = Math.max(0, baseDemand + pendingOrders + baseSafety - availableStock);
  const uncappedSimProd = Math.max(0, simDemand + pendingOrders + simSafety - availableStock);
  const maxHeadroom = Math.max(0, storageCapacity - availableStock + simDemand);
  const simRecProd = Math.min(uncappedSimProd, maxHeadroom);
  const baseEnd = Math.max(0, availableStock + baseRecProd - baseDemand - pendingOrders);
  const simEnd = Math.max(0, availableStock + simRecProd - simDemand - pendingOrders);
  const baseUtil = Math.round((baseEnd / Math.max(1, storageCapacity)) * 100);
  const simUtil = Math.round((simEnd / Math.max(1, storageCapacity)) * 100);

  let runBaseStock = availableStock;
  let runSimStock = availableStock;
  const baseDailyProd = baseRecProd / Math.max(1, fc.forecast.length);
  const simDailyProd = simRecProd / Math.max(1, fc.forecast.length);

  const timeSeries = fc.forecast.map((pt) => {
    const simD = Math.max(1, Math.round(pt.predicted * (1 + demandChangePct / 100)));
    runBaseStock = Math.max(0, Math.round(runBaseStock + baseDailyProd - pt.predicted));
    runSimStock = Math.max(0, Math.round(runSimStock + simDailyProd - simD));
    return {
      date: pt.date,
      baselineDemand: pt.predicted,
      simulatedDemand: simD,
      baselineProjectedStock: runBaseStock,
      simulatedProjectedStock: runSimStock,
    };
  });

  const branchImpacts = (branch ? [branch] : s.branches).map((b) => {
    const bInv = s.inventory.find((i) => i.branchId === b.id && i.productId === product.id)!;
    const bFc = buildForecast(product.id, b.id, horizonDays, 'linear_seasonal');
    const bSimDemand = Math.max(1, Math.round(bFc.totalPredictedDemand * (1 + demandChangePct / 100)));
    const bBaseProd = Math.max(0, bFc.totalPredictedDemand + bInv.pendingOrders + bInv.safetyStock - bInv.currentStock);
    const bSimProd = Math.max(
      0,
      bSimDemand + bInv.pendingOrders + Math.round(bInv.safetyStock * (1 + safetyStockPct / 100)) - bInv.currentStock
    );
    const util = Math.round(((bInv.currentStock + bSimProd - bSimDemand) / Math.max(1, b.storage_capacity)) * 100);
    return {
      branchId: b.id,
      branchName: b.name,
      availableStock: bInv.currentStock,
      baselineDemand: bFc.totalPredictedDemand,
      simulatedDemand: bSimDemand,
      baselineProduction: bBaseProd,
      simulatedProduction: bSimProd,
      projectedUtilizationPct: Math.max(0, util),
      status: (bInv.currentStock < bInv.safetyStock ? 'Shortage Risk' : bSimProd === 0 ? 'Overproduction' : 'Optimal') as
        | 'Shortage Risk'
        | 'Overproduction'
        | 'Optimal',
    };
  });

  return {
    isSimulated: true,
    simulationLabel: 'Simulated Results',
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    branchId: branch ? branch.id : null,
    branchName: branch ? branch.name : 'All Branches (Enterprise)',
    horizonDays,
    demandChangePct,
    safetyStockPct,
    modelUsed: fc.modelLabel,
    baseline: {
      predictedDemand: baseDemand,
      avgDailyDemand: Math.round(baseDemand / Math.max(1, horizonDays)),
      availableStock,
      pendingOrders,
      safetyStock: baseSafety,
      recommendedProduction: baseRecProd,
      projectedEndingStock: baseEnd,
      storageCapacity,
      storageUtilizationPct: baseUtil,
      status: availableStock < baseSafety ? 'Shortage Risk' : baseRecProd === 0 ? 'Overproduction' : 'Optimal',
    },
    simulated: {
      predictedDemand: simDemand,
      avgDailyDemand: Math.round(simDemand / Math.max(1, horizonDays)),
      availableStock,
      pendingOrders,
      safetyStock: simSafety,
      recommendedProduction: simRecProd,
      uncappedRecommendedProduction: uncappedSimProd,
      projectedEndingStock: simEnd,
      storageCapacity,
      storageUtilizationPct: simUtil,
      capacityConstrained: uncappedSimProd > simRecProd,
      unmetCapacityGap: Math.max(0, uncappedSimProd - simRecProd),
      status: availableStock < simSafety ? 'Shortage Risk' : simRecProd === 0 ? 'Overproduction' : 'Optimal',
    },
    deltas: {
      demandUnits: simDemand - baseDemand,
      productionUnits: simRecProd - baseRecProd,
      endingStockUnits: simEnd - baseEnd,
      utilizationPctPoints: simUtil - baseUtil,
    },
    timeSeries,
    branchImpacts,
  };
}

function buildDecisionAssistant(): DecisionAssistantResponse {
  const s = getState();
  const dist = buildDistribution(30);
  const plan = buildProductionPlan(30, null);
  const recs: DecisionRecommendation[] = [];

  for (const t of dist.transfers.slice(0, 4)) {
    recs.push({
      id: `rec-transfer-${t.id}`,
      title: `Rebalance ${t.quantity.toLocaleString()} ${t.productName} to ${t.toBranchName}`,
      category: 'Rebalance & Transfer',
      severity: 'critical',
      productName: t.productName,
      sku: t.sku,
      branchName: `${t.fromBranchName} -> ${t.toBranchName}`,
      problem: `${t.toBranchName} faces a projected deficit of ${t.toDeficitBefore.toLocaleString()} units while ${t.fromBranchName} holds ${t.fromSurplusBefore.toLocaleString()} excess units.`,
      whyItHappened: 'Uneven regional demand growth and historical batch allocation created surplus inventory at one facility and stock pressure at another.',
      recommendedAction: `Dispatch ${t.quantity.toLocaleString()} units from ${t.fromBranchName} to ${t.toBranchName} via Smart Distribution.`,
      expectedBenefit: `Eliminates ${t.quantity.toLocaleString()} units of unnecessary new manufacturing and prevents immediate stockouts.`,
      targetTab: 'distribution',
      impactMetrics: [
        { label: 'Transfer Qty', value: `${t.quantity.toLocaleString()} units` },
        { label: 'New Production Saved', value: `${t.quantity.toLocaleString()} units` },
      ],
    });
  }

  for (const item of plan.filter((p) => p.status === 'Overproduction').slice(0, 3)) {
    recs.push({
      id: `rec-over-${item.branchId}-${item.productId}`,
      title: `Throttle ${item.productName} output at ${item.branchName}`,
      category: 'Throttle Overproduction',
      severity: 'warning',
      productName: item.productName,
      sku: item.sku,
      branchName: item.branchName,
      problem: `Recent production (${item.recentActualProduction}) exceeded 30-day projected demand (${item.predictedDemand}), pushing stock to ${item.availableStock}.`,
      whyItHappened: 'Production schedules remained fixed above seasonal demand velocity.',
      recommendedAction: `Cap 30-day manufacturing at ${item.recommendedProduction} units until stock normalizes.`,
      expectedBenefit: `Frees warehouse space (${item.branchRemainingStorage.toLocaleString()} units remaining) and reduces holding costs.`,
      targetTab: 'planning',
      impactMetrics: [
        { label: 'Current Stock', value: `${item.availableStock.toLocaleString()}` },
        { label: 'Recommended Output', value: `${item.recommendedProduction.toLocaleString()}` },
      ],
    });
  }

  for (const item of plan.filter((p) => p.status === 'Shortage Risk').slice(0, 3)) {
    recs.push({
      id: `rec-short-${item.branchId}-${item.productId}`,
      title: `Scale up ${item.productName} buffer at ${item.branchName}`,
      category: 'Scale Up Production',
      severity: 'critical',
      productName: item.productName,
      sku: item.sku,
      branchName: item.branchName,
      problem: `Available stock (${item.availableStock}) is tight relative to 30-day demand (${item.predictedDemand}) plus pending orders (${item.pendingOrders}).`,
      whyItHappened: 'Inbound order velocity accelerated faster than recent shift output.',
      recommendedAction: `Approve ${item.recommendedProduction.toLocaleString()} units in Production Planning.`,
      expectedBenefit: 'Protects service level above safety floor and prevents order backlogs.',
      targetTab: 'planning',
      impactMetrics: [
        { label: 'Safety Floor', value: `${item.safetyStock}` },
        { label: 'Target Run', value: `${item.recommendedProduction}` },
      ],
    });
  }

  return {
    generatedFromDate: s.operations[s.operations.length - 1]?.date || new Date().toISOString().slice(0, 10),
    totalRecommendations: recs.length,
    criticalCount: recs.filter((r) => r.severity === 'critical').length,
    recommendations: recs,
  };
}

function buildSmartReport(): SmartReportResponse {
  const s = getState();
  const plan = buildProductionPlan(30, null);
  const notifs = buildNotifications();
  const assistant = buildDecisionAssistant();

  const forecastResults = s.products.map((p) => {
    const fc = buildForecast(p.id, null, 30, 'linear_seasonal');
    const mape = fc.metrics.mape;
    return {
      productId: p.id,
      sku: p.sku,
      productName: p.name,
      modelUsed: fc.modelLabel,
      predictedDemand30d: fc.totalPredictedDemand,
      avgDailyDemand: fc.avgDailyPredicted,
      mapePct: mape,
      accuracyPct: mape !== null ? Number(Math.max(0, 100 - mape).toFixed(1)) : null,
    };
  });

  const productionGaps = plan.map((item) => ({
    branchName: item.branchName,
    sku: item.sku,
    productName: item.productName,
    predictedDemand: item.predictedDemand,
    recentActualProduction: item.recentActualProduction,
    recommendedProduction: item.recommendedProduction,
    productionGap: item.recommendedProduction - item.recentActualProduction,
    availableStock: item.availableStock,
    safetyStock: item.safetyStock,
    status: item.status,
    capacityWarning: item.capacityWarning,
  }));

  return {
    generatedAtDate: notifs.lastEvaluatedDate,
    scopeLabel: 'Enterprise Multi-Branch Summary (Demo Mode)',
    summary: {
      totalBranches: s.branches.length,
      totalProducts: s.products.length,
      totalPredictedDemand30d: plan.reduce((a, p) => a + p.predictedDemand, 0),
      totalRecommendedProduction30d: plan.reduce((a, p) => a + p.recommendedProduction, 0),
      totalRecentActualProduction30d: plan.reduce((a, p) => a + p.recentActualProduction, 0),
      activeNotifications: notifs.totalCount,
      unreadNotifications: notifs.unreadCount,
      recommendationsCount: assistant.totalRecommendations,
    },
    forecastResults,
    productionGaps,
    notifications: notifs.notifications,
    recommendations: assistant.recommendations,
  };
}

function buildReport(type: string, granularity: string) {
  const s = getState();
  if (type === 'branch_performance') {
    const dash = buildDashboard();
    return {
      title: 'Branch-Wise Performance Summary',
      columns: ['Branch', 'Location', 'Predicted Demand', 'Actual Production', 'Current Stock', 'Storage Capacity', 'Utilization %'],
      rows: dash.branchComparison.map((b) => ({
        Branch: b.branchName,
        Location: b.location,
        'Predicted Demand': b.predictedDemand,
        'Actual Production': b.actualProduction,
        'Current Stock': b.currentStock,
        'Storage Capacity': b.storageCapacity,
        'Utilization %': `${b.utilizationPct}%`,
      })),
    };
  }
  if (type === 'inventory_status') {
    const plan = buildProductionPlan(30, null);
    return {
      title: 'Inventory & Storage Status Report',
      columns: ['Branch', 'SKU', 'Product', 'Current Stock', 'Safety Stock', 'Pending Orders', 'Status'],
      rows: plan.map((p) => ({
        Branch: p.branchName,
        SKU: p.sku,
        Product: p.productName,
        'Current Stock': p.availableStock,
        'Safety Stock': p.safetyStock,
        'Pending Orders': p.pendingOrders,
        Status: p.status,
      })),
    };
  }
  if (type === 'forecasting_summary') {
    const sr = buildSmartReport();
    return {
      title: 'Forecasting & Production Plan Summary',
      columns: ['SKU', 'Product', 'Model Used', '30-Day Demand', 'Avg Daily', 'Accuracy %'],
      rows: sr.forecastResults.map((r) => ({
        SKU: r.sku,
        Product: r.productName,
        'Model Used': r.modelUsed,
        '30-Day Demand': r.predictedDemand30d,
        'Avg Daily': r.avgDailyDemand,
        'Accuracy %': r.accuracyPct !== null ? `${r.accuracyPct}%` : 'N/A',
      })),
    };
  }

  const byBucket = new Map<string, { demand: number; sales: number; production: number }>();
  for (const op of s.operations) {
    const key =
      granularity === 'monthly'
        ? op.date.slice(0, 7)
        : granularity === 'weekly'
        ? `${op.date.slice(0, 7)} W${Math.ceil(Number(op.date.slice(8, 10)) / 7)}`
        : op.date;
    const cur = byBucket.get(key) || { demand: 0, sales: 0, production: 0 };
    cur.demand += op.demandQty;
    cur.sales += op.salesQty;
    cur.production += op.productionQty;
    byBucket.set(key, cur);
  }
  return {
    title: `Demand vs Production (${granularity})`,
    columns: ['Period', 'Total Demand', 'Total Sales', 'Actual Production', 'Variance'],
    rows: Array.from(byBucket.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 45)
      .map(([period, v]) => ({
        Period: period,
        'Total Demand': v.demand,
        'Total Sales': v.sales,
        'Actual Production': v.production,
        Variance: v.production - v.demand,
      })),
  };
}

export async function handleDemoApiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const s = getState();
  const parsed = new URL(url, window.location.origin);
  const path = parsed.pathname;
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body && typeof options.body === 'string' ? JSON.parse(options.body) : {};

  if (path === '/api/auth/status') {
    return { needsSetup: false, envAdminConfigured: false, hasUsers: false } as T;
  }
  if (path === '/api/auth/demo') {
    return { token: 'demo-local-fallback-token', user: getFallbackDemoUser() } as T;
  }
  if (path === '/api/meta') {
    const res: MetaResponse = {
      products: s.products,
      branches: s.branches,
      datasetInfo: {
        demoRecords: s.operations.filter((o) => o.isDemo === 1).length,
        uploadedRecords: s.operations.filter((o) => o.isDemo === 0).length,
        hasDemoData: true,
      },
    };
    return res as T;
  }
  if (path === '/api/dashboard') {
    return buildDashboard() as T;
  }
  if (path === '/api/forecast') {
    const productId = Number(parsed.searchParams.get('productId')) || s.products[0].id;
    const branchRaw = parsed.searchParams.get('branchId');
    const branchId = branchRaw && branchRaw !== 'all' ? Number(branchRaw) : null;
    const horizon = Number(parsed.searchParams.get('horizon')) || 30;
    const model = (parsed.searchParams.get('model') || 'linear_seasonal') as
      | 'linear_seasonal'
      | 'holt_smoothing'
      | 'weighted_ma';
    return buildForecast(productId, branchId, horizon, model) as T;
  }
  if (path === '/api/production-plan') {
    const horizon = Number(parsed.searchParams.get('horizon')) || 30;
    const branchRaw = parsed.searchParams.get('branchId');
    const branchId = branchRaw && branchRaw !== 'all' ? Number(branchRaw) : null;
    return { items: buildProductionPlan(horizon, branchId) } as T;
  }
  if (path === '/api/production-plan/update' && method === 'POST') {
    const inv = s.inventory.find((i) => i.id === Number(body.inventoryId));
    if (inv) {
      if (typeof body.currentStock === 'number') inv.currentStock = Math.max(0, Math.round(body.currentStock));
      if (typeof body.safetyStock === 'number') inv.safetyStock = Math.max(0, Math.round(body.safetyStock));
      if (typeof body.pendingOrders === 'number') inv.pendingOrders = Math.max(0, Math.round(body.pendingOrders));
      inv.updatedAt = new Date().toISOString();
    }
    return { success: true } as T;
  }
  if (path === '/api/inventory') {
    const items: InventoryItem[] = s.inventory.map((inv) => {
      const b = s.branches.find((br) => br.id === inv.branchId)!;
      const p = s.products.find((pr) => pr.id === inv.productId)!;
      return {
        id: inv.id,
        branchId: b.id,
        branchName: b.name,
        branchCapacity: b.storage_capacity,
        productId: p.id,
        sku: p.sku,
        productName: p.name,
        category: p.category,
        unit: p.unit,
        currentStock: inv.currentStock,
        safetyStock: inv.safetyStock,
        pendingOrders: inv.pendingOrders,
        updatedAt: inv.updatedAt,
        stockStatus:
          inv.currentStock <= inv.safetyStock
            ? 'Low Stock'
            : inv.currentStock > inv.safetyStock * 6
            ? 'Excess Stock'
            : 'Healthy',
      };
    });
    const storageSummary: StorageSummary[] = s.branches.map((b) => {
      const used = s.inventory.filter((i) => i.branchId === b.id).reduce((a, i) => a + i.currentStock, 0);
      const util = Math.round((used / Math.max(1, b.storage_capacity)) * 100);
      return {
        branchId: b.id,
        branchName: b.name,
        location: b.location,
        totalCapacity: b.storage_capacity,
        usedCapacity: used,
        remainingCapacity: Math.max(0, b.storage_capacity - used),
        utilizationPct: util,
        status: util >= 85 ? 'Near Capacity' : util >= 70 ? 'High' : 'Healthy',
      };
    });
    return { items, storageSummary } as T;
  }
  if (path.startsWith('/api/inventory/') && method === 'PUT') {
    const id = Number(path.split('/').pop());
    const inv = s.inventory.find((i) => i.id === id);
    if (inv) {
      if (typeof body.currentStock === 'number') inv.currentStock = Math.max(0, Math.round(body.currentStock));
      if (typeof body.safetyStock === 'number') inv.safetyStock = Math.max(0, Math.round(body.safetyStock));
      if (typeof body.pendingOrders === 'number') inv.pendingOrders = Math.max(0, Math.round(body.pendingOrders));
      inv.updatedAt = new Date().toISOString();
    }
    return { success: true } as T;
  }
  if (path === '/api/branches') {
    if (method === 'POST') {
      const newId = Math.max(0, ...s.branches.map((b) => b.id)) + 1;
      const newBranch: Branch = {
        id: newId,
        name: String(body.name || `Branch ${newId}`),
        location: String(body.location || 'India'),
        storage_capacity: Math.max(100, Number(body.storage_capacity) || 5000),
        is_demo: 0,
      };
      s.branches.push(newBranch);
      for (const p of s.products) {
        s.inventory.push({
          id: Math.max(0, ...s.inventory.map((i) => i.id)) + 1,
          branchId: newId,
          productId: p.id,
          currentStock: 200,
          safetyStock: 150,
          pendingOrders: 30,
          updatedAt: new Date().toISOString(),
        });
      }
      return { branch: newBranch } as T;
    }
    const enriched: EnrichedBranch[] = s.branches.map((b) => {
      const bInv = s.inventory.filter((i) => i.branchId === b.id);
      const bOps = s.operations.filter((o) => o.branchId === b.id);
      const currentStock = bInv.reduce((a, i) => a + i.currentStock, 0);
      return {
        ...b,
        productsManufactured: s.products.map((p) => p.name),
        productCount: s.products.length,
        currentStock,
        pendingOrders: bInv.reduce((a, i) => a + i.pendingOrders, 0),
        historicalDemand: bOps.reduce((a, o) => a + o.demandQty, 0),
        totalProduction: bOps.reduce((a, o) => a + o.productionQty, 0),
        totalSales: bOps.reduce((a, o) => a + o.salesQty, 0),
        utilizationPct: Math.round((currentStock / Math.max(1, b.storage_capacity)) * 100),
        remainingStorage: Math.max(0, b.storage_capacity - currentStock),
      };
    });
    return { branches: enriched } as T;
  }
  if (path === '/api/distribution') {
    const horizon = Number(parsed.searchParams.get('horizon')) || 30;
    return buildDistribution(horizon) as T;
  }
  if (path === '/api/distribution/execute' && method === 'POST') {
    const fromInv = s.inventory.find(
      (i) => i.branchId === Number(body.fromBranchId) && i.productId === Number(body.productId)
    );
    const toInv = s.inventory.find(
      (i) => i.branchId === Number(body.toBranchId) && i.productId === Number(body.productId)
    );
    const qty = Math.max(1, Math.round(Number(body.quantity) || 0));
    if (fromInv && toInv && fromInv.currentStock >= qty) {
      fromInv.currentStock -= qty;
      toInv.currentStock += qty;
      s.transferLogs.unshift({
        id: s.transferLogs.length + 1,
        fromBranchId: fromInv.branchId,
        toBranchId: toInv.branchId,
        productId: fromInv.productId,
        quantity: qty,
        reason: String(body.reason || 'Demo transfer executed'),
        executedBy: 'Guest Judge (Demo Mode)',
        createdAt: new Date().toISOString(),
      });
    }
    return { success: true } as T;
  }
  if (path === '/api/reports') {
    const type = parsed.searchParams.get('type') || 'demand_vs_production';
    const granularity = parsed.searchParams.get('granularity') || 'weekly';
    return buildReport(type, granularity) as T;
  }
  if (path === '/api/intelligence/notifications') {
    return buildNotifications() as T;
  }
  if (path === '/api/intelligence/notifications/read' && method === 'POST') {
    const now = new Date().toISOString();
    if (body.markAll) {
      for (const n of buildNotifications().notifications) {
        s.readNotifications[n.id] = now;
      }
    } else if (body.notificationId) {
      s.readNotifications[String(body.notificationId)] = now;
    }
    return { success: true } as T;
  }
  if (path === '/api/intelligence/assistant') {
    return buildDecisionAssistant() as T;
  }
  if (path === '/api/intelligence/accuracy') {
    const productId = Number(parsed.searchParams.get('productId')) || s.products[0].id;
    const branchRaw = parsed.searchParams.get('branchId');
    const branchId = branchRaw && branchRaw !== 'all' ? Number(branchRaw) : null;
    return buildAccuracy(productId, branchId) as T;
  }
  if (path === '/api/intelligence/what-if' && method === 'POST') {
    const productId = Number(body.productId) || s.products[0].id;
    const branchId = body.branchId && body.branchId !== 'all' ? Number(body.branchId) : null;
    const horizonDays = Number(body.horizonDays) || 30;
    const demandChangePct = Number(body.demandChangePct) || 0;
    const safetyStockPct = Number(body.safetyStockPct) || 0;
    return buildWhatIf(productId, branchId, horizonDays, demandChangePct, safetyStockPct) as T;
  }
  if (path === '/api/intelligence/smart-report') {
    return buildSmartReport() as T;
  }
  if (path === '/api/data/validate' && method === 'POST') {
    const wb = XLSX.read(String(body.contentBase64 || ''), { type: 'base64' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
    const preview: ValidationPreview = {
      fileName: String(body.fileName || 'upload.csv'),
      totalRows: rows.length,
      validRowsCount: rows.length,
      invalidRowsCount: 0,
      missingNumericRowsCount: 0,
      duplicateInFileCount: 0,
      duplicateInDbCount: 0,
      previewRows: rows.slice(0, 15).map((r, idx) => ({
        rowNumber: idx + 1,
        date: String(r.date || r.Date || new Date().toISOString().slice(0, 10)),
        branchName: String(r.branch || r.Branch || s.branches[0].name),
        productName: String(r.product || r.Product || s.products[0].name),
        salesQty: Number(r.sales || r.Sales || 20),
        demandQty: Number(r.demand || r.Demand || 22),
        productionQty: Number(r.production || r.Production || 24),
        availableInventory: Number(r.available_inventory || r.inventory || 500),
        storageCapacity: Number(r.storage_capacity || 6500),
        issues: [],
        isDuplicateInFile: false,
        isDuplicateInDb: false,
      })),
      errorsSample: [],
    };
    return preview as T;
  }
  if (path === '/api/data/commit' && method === 'POST') {
    return { success: true, inserted: 0, updated: 0, skipped: 0 } as T;
  }
  if (path === '/api/data/reset-demo' && method === 'POST') {
    state = createInitialState();
    return { success: true } as T;
  }
  if (path === '/api/users') {
    throw new Error('User management is disabled in Guest Demo Mode for privacy.');
  }

  throw new Error(`Endpoint ${path} is unavailable in Demo Mode.`);
}

export function handleDemoDownload(url: string, fallbackFileName: string): void {
  const s = getState();
  const parsed = new URL(url, window.location.origin);
  const path = parsed.pathname;
  const format = parsed.searchParams.get('format') === 'xlsx' ? 'xlsx' : 'csv';

  let rows: Record<string, string | number>[] = [];
  if (path === '/api/data/sample') {
    rows = s.operations.slice(-120).map((op) => ({
      date: op.date,
      branch: s.branches.find((b) => b.id === op.branchId)?.name || '',
      product: s.products.find((p) => p.id === op.productId)?.name || '',
      sales: op.salesQty,
      demand: op.demandQty,
      production: op.productionQty,
      available_inventory: op.availableInventory,
      storage_capacity: op.storageCapacity,
    }));
  } else if (path === '/api/intelligence/smart-report/export') {
    const sr = buildSmartReport();
    rows = sr.productionGaps.map((g) => ({
      Branch: g.branchName,
      SKU: g.sku,
      Product: g.productName,
      'Predicted Demand (30d)': g.predictedDemand,
      'Recent Production': g.recentActualProduction,
      'Recommended Production': g.recommendedProduction,
      'Available Stock': g.availableStock,
      Status: g.status,
    }));
  } else {
    const type = parsed.searchParams.get('type') || 'demand_vs_production';
    const granularity = parsed.searchParams.get('granularity') || 'weekly';
    rows = buildReport(type, granularity).rows;
  }

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'TrackFlow');
  if (format === 'xlsx') {
    XLSX.writeFile(wb, fallbackFileName.endsWith('.xlsx') ? fallbackFileName : `${fallbackFileName}.xlsx`);
  } else {
    XLSX.writeFile(wb, fallbackFileName.endsWith('.csv') ? fallbackFileName : `${fallbackFileName}.csv`, {
      bookType: 'csv',
    });
  }
}
