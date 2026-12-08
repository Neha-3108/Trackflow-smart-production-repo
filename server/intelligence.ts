import * as XLSX from 'xlsx';
import { db } from './db.ts';
import { generateForecast } from './forecasting.ts';
import { computeDistributionPlan, computeProductionPlan } from './planning.ts';

export type SmartNotificationCategory =
  | 'Overproduction'
  | 'Underproduction'
  | 'Expected Demand Increase'
  | 'Expected Demand Decrease'
  | 'Excess Inventory'
  | 'Potential Stock Shortage';

export type NotificationSeverity = 'critical' | 'warning' | 'info';

export interface SmartNotification {
  id: string;
  category: SmartNotificationCategory;
  severity: NotificationSeverity;
  productId: number;
  productName: string;
  sku: string;
  branchId: number | null;
  branchName: string;
  issue: string;
  relevantValues: string;
  metrics: Record<string, string | number>;
  detectedAt: string;
  recommendedAction: string;
  isRead: boolean;
  readAt: string | null;
}

export interface SmartNotificationsResponse {
  unreadCount: number;
  totalCount: number;
  lastEvaluatedDate: string;
  categoryCounts: Record<SmartNotificationCategory, number>;
  notifications: SmartNotification[];
}

export interface DecisionRecommendation {
  id: string;
  title: string;
  category:
    | 'Rebalance & Transfer'
    | 'Throttle Overproduction'
    | 'Scale Up Production'
    | 'Demand Surge Readiness'
    | 'Storage & Safety Optimization';
  severity: NotificationSeverity;
  productName: string;
  sku: string;
  branchName: string;
  problem: string;
  whyItHappened: string;
  recommendedAction: string;
  expectedBenefit: string;
  targetTab: 'distribution' | 'planning' | 'inventory' | 'forecasting';
  impactMetrics: {
    label: string;
    value: string;
  }[];
}

export interface DecisionAssistantResponse {
  generatedFromDate: string;
  totalRecommendations: number;
  criticalCount: number;
  recommendations: DecisionRecommendation[];
}

export interface WhatIfInput {
  productId: number;
  branchId: number | null;
  horizonDays: number;
  demandChangePct: number;
  safetyStockPct: number;
}

export interface WhatIfSimulationResponse {
  isSimulated: true;
  simulationLabel: 'Simulated Results';
  productId: number;
  productName: string;
  sku: string;
  branchId: number | null;
  branchName: string;
  horizonDays: number;
  demandChangePct: number;
  safetyStockPct: number;
  modelUsed: string;
  baseline: {
    predictedDemand: number;
    avgDailyDemand: number;
    availableStock: number;
    pendingOrders: number;
    safetyStock: number;
    recommendedProduction: number;
    projectedEndingStock: number;
    storageCapacity: number;
    storageUtilizationPct: number;
    status: 'Shortage Risk' | 'Overproduction' | 'Optimal';
  };
  simulated: {
    predictedDemand: number;
    avgDailyDemand: number;
    availableStock: number;
    pendingOrders: number;
    safetyStock: number;
    recommendedProduction: number;
    uncappedRecommendedProduction: number;
    projectedEndingStock: number;
    storageCapacity: number;
    storageUtilizationPct: number;
    capacityConstrained: boolean;
    unmetCapacityGap: number;
    status: 'Shortage Risk' | 'Overproduction' | 'Optimal';
  };
  deltas: {
    demandUnits: number;
    productionUnits: number;
    endingStockUnits: number;
    utilizationPctPoints: number;
  };
  timeSeries: {
    date: string;
    baselineDemand: number;
    simulatedDemand: number;
    baselineProjectedStock: number;
    simulatedProjectedStock: number;
  }[];
  branchImpacts: {
    branchId: number;
    branchName: string;
    availableStock: number;
    baselineDemand: number;
    simulatedDemand: number;
    baselineProduction: number;
    simulatedProduction: number;
    projectedUtilizationPct: number;
    status: 'Shortage Risk' | 'Overproduction' | 'Optimal';
  }[];
}

export interface SmartReportResponse {
  generatedAtDate: string;
  scopeLabel: string;
  summary: {
    totalBranches: number;
    totalProducts: number;
    totalPredictedDemand30d: number;
    totalRecommendedProduction30d: number;
    totalRecentActualProduction30d: number;
    activeNotifications: number;
    unreadNotifications: number;
    recommendationsCount: number;
  };
  forecastResults: {
    productId: number;
    sku: string;
    productName: string;
    modelUsed: string;
    predictedDemand30d: number;
    avgDailyDemand: number;
    mapePct: number | null;
    accuracyPct: number | null;
  }[];
  productionGaps: {
    branchName: string;
    sku: string;
    productName: string;
    predictedDemand: number;
    recentActualProduction: number;
    recommendedProduction: number;
    productionGap: number;
    availableStock: number;
    safetyStock: number;
    status: string;
    capacityWarning: string | null;
  }[];
  notifications: SmartNotification[];
  recommendations: DecisionRecommendation[];
}

function getLatestDataTimestamp(): string {
  const row = db
    .prepare(
      `SELECT COALESCE(MAX(record_date), date('now')) as maxDate
       FROM operations_records`
    )
    .get() as { maxDate: string } | undefined;
  return row?.maxDate || new Date().toISOString().slice(0, 10);
}

function getReadMap(): Map<string, string> {
  const rows = db
    .prepare('SELECT notification_id, read_at FROM notification_reads')
    .all() as { notification_id: string; read_at: string }[];
  return new Map(rows.map((r) => [r.notification_id, r.read_at]));
}

export function getSmartNotifications(scopedBranchId: number | null = null): SmartNotificationsResponse {
  const latestDate = getLatestDataTimestamp();
  const readMap = getReadMap();
  const plan = computeProductionPlan(30, scopedBranchId);

  const rawNotifications: Omit<SmartNotification, 'isRead' | 'readAt'>[] = [];

  for (const item of plan) {
    // 1. Overproduction
    if (item.status === 'Overproduction') {
      const excessRun = item.recentActualProduction - item.recommendedProduction;
      const severity: NotificationSeverity =
        item.availableStock > item.safetyStock * 4 || excessRun > item.predictedDemand * 0.4
          ? 'critical'
          : 'warning';
      rawNotifications.push({
        id: `overprod_${item.branchId}_${item.productId}`,
        category: 'Overproduction',
        severity,
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        branchId: item.branchId,
        branchName: item.branchName,
        issue: `${item.branchName} produced ${item.recentActualProduction.toLocaleString()} units over the past 30 days while only ${item.recommendedProduction.toLocaleString()} units are needed next period.`,
        relevantValues: `Recent 30d Output: ${item.recentActualProduction.toLocaleString()} · Recommended: ${item.recommendedProduction.toLocaleString()} · Excess Run: +${excessRun.toLocaleString()} units`,
        metrics: {
          recentProduction: item.recentActualProduction,
          recommendedProduction: item.recommendedProduction,
          excessUnits: excessRun,
          availableStock: item.availableStock,
        },
        detectedAt: `${latestDate} · Cycle Check`,
        recommendedAction: `Reduce production shifts at ${item.branchName} for ${item.productName} and redirect surplus stock to deficit plants via Smart Distribution.`,
      });
    }

    // 2. Underproduction
    if (
      item.recommendedProduction > 0 &&
      item.recentActualProduction < Math.round(item.predictedDemand * 0.9)
    ) {
      const outputGap = item.predictedDemand - item.recentActualProduction;
      const severity: NotificationSeverity =
        item.availableStock <= item.safetyStock * 1.1 || outputGap > item.predictedDemand * 0.25
          ? 'critical'
          : 'warning';
      rawNotifications.push({
        id: `underprod_${item.branchId}_${item.productId}`,
        category: 'Underproduction',
        severity,
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        branchId: item.branchId,
        branchName: item.branchName,
        issue: `Recent production (${item.recentActualProduction.toLocaleString()} units) at ${item.branchName} is trailing 30-day forecasted demand (${item.predictedDemand.toLocaleString()} units).`,
        relevantValues: `Recent 30d Output: ${item.recentActualProduction.toLocaleString()} · Predicted 30d Demand: ${item.predictedDemand.toLocaleString()} · Output Gap: -${outputGap.toLocaleString()} units`,
        metrics: {
          recentProduction: item.recentActualProduction,
          predictedDemand: item.predictedDemand,
          outputGap,
          recommendedProduction: item.recommendedProduction,
        },
        detectedAt: `${latestDate} · Cycle Check`,
        recommendedAction: `Increase scheduled production toward ${item.recommendedProduction.toLocaleString()} units at ${item.branchName} or pull inbound stock from surplus branches.`,
      });
    }

    // 3. Potential Stock Shortage
    if (item.availableStock <= item.safetyStock * 1.15 || item.status === 'Shortage Risk') {
      const daysCover =
        item.predictedDemand > 0
          ? Math.max(0, Math.round((item.availableStock / (item.predictedDemand / 30)) * 10) / 10)
          : 0;
      const severity: NotificationSeverity =
        item.availableStock <= item.safetyStock || daysCover < 10 ? 'critical' : 'warning';
      rawNotifications.push({
        id: `shortage_${item.branchId}_${item.productId}`,
        category: 'Potential Stock Shortage',
        severity,
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        branchId: item.branchId,
        branchName: item.branchName,
        issue: `${item.productName} inventory at ${item.branchName} (${item.availableStock.toLocaleString()} units) is near or below safety threshold (${item.safetyStock.toLocaleString()} units) with ${item.pendingOrders.toLocaleString()} pending orders.`,
        relevantValues: `Available: ${item.availableStock.toLocaleString()} · Safety Stock: ${item.safetyStock.toLocaleString()} · Pending Orders: ${item.pendingOrders.toLocaleString()} · Est. Cover: ${daysCover}d`,
        metrics: {
          availableStock: item.availableStock,
          safetyStock: item.safetyStock,
          pendingOrders: item.pendingOrders,
          daysOfCover: daysCover,
        },
        detectedAt: `${latestDate} · Stock Guard`,
        recommendedAction: `Prioritize replenishment of ${item.recommendedProduction.toLocaleString()} units or request an inter-branch transfer immediately to avoid order delays.`,
      });
    }

    // 4. Excess Inventory
    if (
      item.availableStock > item.safetyStock * 3.5 &&
      item.availableStock > item.predictedDemand + item.safetyStock
    ) {
      const excessHeld = item.availableStock - (item.predictedDemand + item.safetyStock);
      const utilPct =
        item.branchStorageCapacity > 0
          ? Math.round((item.branchUsedStorage / item.branchStorageCapacity) * 1000) / 10
          : 0;
      rawNotifications.push({
        id: `excess_inv_${item.branchId}_${item.productId}`,
        category: 'Excess Inventory',
        severity: utilPct >= 82 ? 'critical' : 'warning',
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        branchId: item.branchId,
        branchName: item.branchName,
        issue: `${item.branchName} holds ${item.availableStock.toLocaleString()} units of ${item.productName}, exceeding 30-day demand plus safety stock by ${excessHeld.toLocaleString()} units.`,
        relevantValues: `Current Stock: ${item.availableStock.toLocaleString()} · 30d Need + Safety: ${(item.predictedDemand + item.safetyStock).toLocaleString()} · Branch Storage: ${utilPct}%`,
        metrics: {
          availableStock: item.availableStock,
          excessHeld,
          branchUtilizationPct: utilPct,
        },
        detectedAt: `${latestDate} · Storage Audit`,
        recommendedAction: `Pause new production of ${item.productName} at ${item.branchName} and reallocate up to ${excessHeld.toLocaleString()} excess units to high-demand facilities.`,
      });
    }
  }

  // 5 & 6. Expected Demand Increase / Decrease (per branch-product & product-wide)
  const products = db.prepare('SELECT id, sku, name FROM products ORDER BY name ASC').all() as {
    id: number;
    sku: string;
    name: string;
  }[];

  for (const prod of products) {
    const fc = generateForecast(prod.id, scopedBranchId, 30, 'auto');
    if (fc.history.length >= 14 && fc.forecast.length > 0) {
      const recent30 = fc.history.slice(-30);
      const histAvgDaily =
        recent30.reduce((sum, pt) => sum + pt.demand, 0) / Math.max(1, recent30.length);
      const recent14 = fc.history.slice(-14);
      const hist14AvgDaily =
        recent14.reduce((sum, pt) => sum + pt.demand, 0) / Math.max(1, recent14.length);

      const pctVs30 =
        histAvgDaily > 0 ? ((fc.avgDailyPredicted - histAvgDaily) / histAvgDaily) * 100 : 0;
      const pctVs14 =
        hist14AvgDaily > 0 ? ((fc.avgDailyPredicted - hist14AvgDaily) / hist14AvgDaily) * 100 : 0;

      if (pctVs30 >= 5) {
        const roundedPct = Math.round(pctVs30 * 10) / 10;
        rawNotifications.push({
          id: `demand_up_prod_${prod.id}_${scopedBranchId ?? 'all'}`,
          category: 'Expected Demand Increase',
          severity: roundedPct >= 10 ? 'warning' : 'info',
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          branchId: scopedBranchId,
          branchName: fc.branchName,
          issue: `Forecasted daily demand for ${prod.name} is projected to rise by +${roundedPct}% over the next 30 days compared to the trailing 30-day average.`,
          relevantValues: `Trailing 30d Avg: ${histAvgDaily.toFixed(1)}/day · Forecast Avg: ${fc.avgDailyPredicted.toFixed(1)}/day · 30d Total: ${fc.totalPredictedDemand.toLocaleString()} units`,
          metrics: {
            trailingDailyAvg: Math.round(histAvgDaily * 10) / 10,
            forecastDailyAvg: fc.avgDailyPredicted,
            changePct: roundedPct,
          },
          detectedAt: `${latestDate} · Demand Model`,
          recommendedAction: `Pre-stage raw components and test a +${Math.ceil(roundedPct)}% demand scenario in the What-if Simulator before locking next month's schedule.`,
        });
      } else if (pctVs30 <= -4 || pctVs14 <= -4) {
        const effectivePct = Math.round((pctVs30 <= -4 ? pctVs30 : pctVs14) * 10) / 10;
        const baselineVal = pctVs30 <= -4 ? histAvgDaily : hist14AvgDaily;
        rawNotifications.push({
          id: `demand_down_prod_${prod.id}_${scopedBranchId ?? 'all'}`,
          category: 'Expected Demand Decrease',
          severity: effectivePct <= -10 ? 'warning' : 'info',
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          branchId: scopedBranchId,
          branchName: fc.branchName,
          issue: `Forecasted daily demand for ${prod.name} shows a ${effectivePct}% softening relative to recent order velocity.`,
          relevantValues: `Recent Avg: ${baselineVal.toFixed(1)}/day · Forecast Avg: ${fc.avgDailyPredicted.toFixed(1)}/day · Change: ${effectivePct}%`,
          metrics: {
            recentDailyAvg: Math.round(baselineVal * 10) / 10,
            forecastDailyAvg: fc.avgDailyPredicted,
            changePct: effectivePct,
          },
          detectedAt: `${latestDate} · Demand Model`,
          recommendedAction: `Avoid over-scheduling production for ${prod.name} and monitor weekly actuals to prevent warehouse tie-up.`,
        });
      }
    }
  }

  // Also check branch-level demand decrease/increase if any branch exhibits specific divergence
  if (scopedBranchId === null) {
    const branches = db.prepare('SELECT id, name FROM branches ORDER BY name ASC').all() as {
      id: number;
      name: string;
    }[];
    for (const br of branches) {
      for (const prod of products) {
        const fc = generateForecast(prod.id, br.id, 30, 'auto');
        if (fc.history.length < 14 || fc.forecast.length === 0) continue;
        const recent14 = fc.history.slice(-14);
        const recent30 = fc.history.slice(-30);
        const avg14 = recent14.reduce((s, p) => s + p.demand, 0) / recent14.length;
        const avg30 = recent30.reduce((s, p) => s + p.demand, 0) / recent30.length;
        const pct14 = avg14 > 0 ? ((fc.avgDailyPredicted - avg14) / avg14) * 100 : 0;
        const pct30 = avg30 > 0 ? ((fc.avgDailyPredicted - avg30) / avg30) * 100 : 0;

        if (pct30 <= -4 || pct14 <= -5) {
          const dropPct = Math.round((pct30 <= -4 ? pct30 : pct14) * 10) / 10;
          rawNotifications.push({
            id: `demand_down_bp_${br.id}_${prod.id}`,
            category: 'Expected Demand Decrease',
            severity: dropPct <= -10 ? 'warning' : 'info',
            productId: prod.id,
            productName: prod.name,
            sku: prod.sku,
            branchId: br.id,
            branchName: br.name,
            issue: `Projected demand at ${br.name} for ${prod.name} dips ${dropPct}% below recent trailing velocity.`,
            relevantValues: `Recent Avg: ${(pct30 <= -4 ? avg30 : avg14).toFixed(1)}/day · Forecast Avg: ${fc.avgDailyPredicted.toFixed(1)}/day (${dropPct}%)`,
            metrics: {
              forecastDailyAvg: fc.avgDailyPredicted,
              changePct: dropPct,
            },
            detectedAt: `${latestDate} · Branch Trend`,
            recommendedAction: `Trim replenishment cadence at ${br.name} for ${prod.name} and hold output near net requirement.`,
          });
        }
      }
    }
  }

  const severityWeight: Record<NotificationSeverity, number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };

  // Deduplicate by deterministic condition ID so unresolved alerts are never repeated
  const dedupedMap = new Map<string, Omit<SmartNotification, 'isRead' | 'readAt'>>();
  for (const item of rawNotifications) {
    if (!dedupedMap.has(item.id)) {
      dedupedMap.set(item.id, item);
    }
  }

  const notifications: SmartNotification[] = Array.from(dedupedMap.values())
    .map((n) => {
      const readAt = readMap.get(n.id) ?? null;
      return {
        ...n,
        isRead: readAt !== null,
        readAt,
      };
    })
    .sort((a, b) => {
      if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
      if (severityWeight[a.severity] !== severityWeight[b.severity]) {
        return severityWeight[a.severity] - severityWeight[b.severity];
      }
      return a.productName.localeCompare(b.productName);
    });

  const categoryCounts: Record<SmartNotificationCategory, number> = {
    Overproduction: 0,
    Underproduction: 0,
    'Expected Demand Increase': 0,
    'Expected Demand Decrease': 0,
    'Excess Inventory': 0,
    'Potential Stock Shortage': 0,
  };

  let unreadCount = 0;
  for (const n of notifications) {
    categoryCounts[n.category]++;
    if (!n.isRead) unreadCount++;
  }

  return {
    unreadCount,
    totalCount: notifications.length,
    lastEvaluatedDate: latestDate,
    categoryCounts,
    notifications,
  };
}

export function markNotificationsRead(
  ids: string[] | undefined,
  markAll: boolean,
  scopedBranchId: number | null = null
): { updated: number; unreadCount: number } {
  const current = getSmartNotifications(scopedBranchId);
  const validIds = new Set(current.notifications.map((n) => n.id));
  const targets = markAll
    ? current.notifications.map((n) => n.id)
    : (ids || []).filter((id) => validIds.has(id));

  const stmt = db.prepare(
    `INSERT INTO notification_reads (notification_id, read_at)
     VALUES (?, datetime('now'))
     ON CONFLICT(notification_id) DO NOTHING`
  );

  const tx = db.transaction((list: string[]) => {
    let count = 0;
    for (const id of list) {
      const info = stmt.run(id);
      count += info.changes;
    }
    return count;
  });

  const updated = tx(targets);
  const after = getSmartNotifications(scopedBranchId);
  return { updated, unreadCount: after.unreadCount };
}

export function getDecisionRecommendations(
  scopedBranchId: number | null = null
): DecisionAssistantResponse {
  const latestDate = getLatestDataTimestamp();
  const plan = computeProductionPlan(30, scopedBranchId);
  const distribution = computeDistributionPlan(30);
  const notifs = getSmartNotifications(scopedBranchId);

  const recommendations: DecisionRecommendation[] = [];

  // 1. Inter-branch transfer recommendations (top priority)
  const scopedTransfers = scopedBranchId
    ? distribution.transfers.filter(
        (t) => t.fromBranchId === scopedBranchId || t.toBranchId === scopedBranchId
      )
    : distribution.transfers;

  for (const transfer of scopedTransfers.slice(0, 5)) {
    recommendations.push({
      id: `rec_transfer_${transfer.id}`,
      title: `Rebalance ${transfer.quantity.toLocaleString()} ${transfer.productName} from ${transfer.fromBranchName} to ${transfer.toBranchName}`,
      category: 'Rebalance & Transfer',
      severity: 'critical',
      productName: transfer.productName,
      sku: transfer.sku,
      branchName: `${transfer.fromBranchName} → ${transfer.toBranchName}`,
      problem: `${transfer.toBranchName} faces a projected deficit of ${transfer.toDeficitBefore.toLocaleString()} units while ${transfer.fromBranchName} holds ${transfer.fromSurplusBefore.toLocaleString()} surplus units of ${transfer.productName}.`,
      whyItHappened: `Uncoordinated branch scheduling left ${transfer.fromBranchName} producing above local demand while ${transfer.toBranchName} experienced higher customer order velocity and lower starting inventory.`,
      recommendedAction: `Execute an inter-branch stock transfer of ${transfer.quantity.toLocaleString()} units from ${transfer.fromBranchName} to ${transfer.toBranchName} (${transfer.toRemainingStorage.toLocaleString()} storage slots available at destination).`,
      expectedBenefit: `Eliminates ${transfer.quantity.toLocaleString()} units of unnecessary new manufacturing, frees warehouse space at ${transfer.fromBranchName}, and immediately protects ${transfer.toBranchName} from stockouts.`,
      targetTab: 'distribution',
      impactMetrics: [
        { label: 'Transfer Qty', value: `${transfer.quantity.toLocaleString()} units` },
        { label: 'Production Avoided', value: `${transfer.quantity.toLocaleString()} units` },
        { label: 'Dest. Remaining Storage', value: `${transfer.toRemainingStorage.toLocaleString()} units` },
      ],
    });
  }

  // 2. Throttle Overproduction recommendations
  const overprodItems = plan
    .filter((p) => p.status === 'Overproduction')
    .sort(
      (a, b) =>
        b.recentActualProduction -
        b.recommendedProduction -
        (a.recentActualProduction - a.recommendedProduction)
    );

  for (const item of overprodItems.slice(0, 4)) {
    const excessUnits = Math.max(0, item.recentActualProduction - item.recommendedProduction);
    const utilPct =
      item.branchStorageCapacity > 0
        ? Math.round((item.branchUsedStorage / item.branchStorageCapacity) * 1000) / 10
        : 0;
    recommendations.push({
      id: `rec_overprod_${item.branchId}_${item.productId}`,
      title: `Scale Back ${item.productName} Output at ${item.branchName}`,
      category: 'Throttle Overproduction',
      severity: utilPct >= 82 ? 'critical' : 'warning',
      productName: item.productName,
      sku: item.sku,
      branchName: item.branchName,
      problem: `${item.branchName} produced ${item.recentActualProduction.toLocaleString()} units of ${item.productName} recently, creating ${excessUnits.toLocaleString()} units of excess output and inflating stock to ${item.availableStock.toLocaleString()} units.`,
      whyItHappened: `Historical production output ran substantially above 30-day predicted demand (${item.predictedDemand.toLocaleString()} units) even though existing inventory already covers both demand and safety stock (${item.safetyStock.toLocaleString()} units).`,
      recommendedAction: `Cap the next 30-day production target at ${item.recommendedProduction.toLocaleString()} units and reallocate line hours to shortage-risk SKUs.`,
      expectedBenefit: `Prevents ${excessUnits.toLocaleString()} units of excess inventory buildup, relieves ${item.branchName} warehouse pressure (currently ${utilPct}% utilized), and reduces carrying and obsolescence risk.`,
      targetTab: 'planning',
      impactMetrics: [
        { label: 'Recent Output', value: `${item.recentActualProduction.toLocaleString()} units` },
        { label: 'Recommended Target', value: `${item.recommendedProduction.toLocaleString()} units` },
        { label: 'Excess Avoided', value: `${excessUnits.toLocaleString()} units` },
      ],
    });
  }

  // 3. Scale Up Shortage-Risk production
  const shortageItems = plan
    .filter((p) => p.status === 'Shortage Risk')
    .sort((a, b) => b.recommendedProduction - a.recommendedProduction);

  for (const item of shortageItems.slice(0, 4)) {
    const shortfall = Math.max(
      0,
      item.predictedDemand + item.pendingOrders + item.safetyStock - item.availableStock
    );
    recommendations.push({
      id: `rec_shortage_${item.branchId}_${item.productId}`,
      title: `Accelerate Replenishment for ${item.productName} at ${item.branchName}`,
      category: 'Scale Up Production',
      severity: item.availableStock <= item.safetyStock ? 'critical' : 'warning',
      productName: item.productName,
      sku: item.sku,
      branchName: item.branchName,
      problem: `${item.branchName} only has ${item.availableStock.toLocaleString()} units in stock against ${item.predictedDemand.toLocaleString()} forecasted demand, ${item.pendingOrders.toLocaleString()} pending orders, and a ${item.safetyStock.toLocaleString()}-unit safety floor.`,
      whyItHappened: `Recent production (${item.recentActualProduction.toLocaleString()} units) fell below rising demand velocity, eroding buffer stock below safe operating levels.`,
      recommendedAction: `Schedule ${item.recommendedProduction.toLocaleString()} units of production (after checking Smart Distribution transfers) and verify capacity headroom (${item.branchRemainingStorage.toLocaleString()} units remaining).`,
      expectedBenefit: `Covers ${shortfall.toLocaleString()} units of projected net requirement, prevents lost sales on pending orders, and restores the safety stock buffer.`,
      targetTab: 'planning',
      impactMetrics: [
        { label: 'Net Requirement', value: `${shortfall.toLocaleString()} units` },
        { label: 'Recommended Run', value: `${item.recommendedProduction.toLocaleString()} units` },
        { label: 'Current Stock', value: `${item.availableStock.toLocaleString()} units` },
      ],
    });
  }

  // 4. Demand Surge Readiness from Demand Increase notifications
  const demandUpNotifs = notifs.notifications.filter(
    (n) => n.category === 'Expected Demand Increase'
  );
  for (const dn of demandUpNotifs.slice(0, 2)) {
    recommendations.push({
      id: `rec_surge_${dn.id}`,
      title: `Prepare Capacity for ${dn.productName} Demand Growth`,
      category: 'Demand Surge Readiness',
      severity: dn.severity,
      productName: dn.productName,
      sku: dn.sku,
      branchName: dn.branchName,
      problem: dn.issue,
      whyItHappened: `Time-series regression and smoothing models detected a sustained upward slope in historical daily orders across recent weeks.`,
      recommendedAction: `Run a +15% to +25% stress scenario in the What-if Simulator for ${dn.productName} and lock supplier lead times ahead of peak weeks.`,
      expectedBenefit: `Improves service level readiness during upward demand shifts without triggering last-minute overtime or emergency shipping costs.`,
      targetTab: 'forecasting',
      impactMetrics: [
        { label: 'Forecast Avg/Day', value: `${dn.metrics.forecastDailyAvg ?? '-'}` },
        { label: 'Projected Growth', value: `+${dn.metrics.changePct ?? 0}%` },
      ],
    });
  }

  const criticalCount = recommendations.filter((r) => r.severity === 'critical').length;

  return {
    generatedFromDate: latestDate,
    totalRecommendations: recommendations.length,
    criticalCount,
    recommendations,
  };
}

export function runWhatIfSimulation(
  input: WhatIfInput,
  scopedBranchId: number | null = null
): WhatIfSimulationResponse {
  const effectiveBranchId = scopedBranchId ?? input.branchId;
  const horizonDays = Math.max(7, Math.min(90, Math.round(input.horizonDays || 30)));
  const demandChangePct = Math.max(-60, Math.min(150, Number(input.demandChangePct || 0)));
  const safetyStockPct = Math.max(-50, Math.min(100, Number(input.safetyStockPct || 0)));

  const product = db
    .prepare('SELECT id, sku, name FROM products WHERE id = ?')
    .get(input.productId) as { id: number; sku: string; name: string } | undefined;
  if (!product) {
    throw new Error('Selected product was not found.');
  }

  const fc = generateForecast(input.productId, effectiveBranchId, horizonDays, 'auto');
  const demandMultiplier = 1 + demandChangePct / 100;
  const safetyMultiplier = 1 + safetyStockPct / 100;

  // Query inventory and branch storage capacity for scope
  const branchRows = (
    effectiveBranchId !== null
      ? db
          .prepare(
            `SELECT b.id as branchId, b.name as branchName, b.storage_capacity as storageCapacity,
                    COALESCE(i.current_stock, 0) as currentStock,
                    COALESCE(i.safety_stock, 100) as safetyStock,
                    COALESCE(i.pending_orders, 0) as pendingOrders,
                    COALESCE((SELECT SUM(i2.current_stock) FROM inventory i2 WHERE i2.branch_id = b.id), 0) as branchUsedStorage
             FROM branches b
             LEFT JOIN inventory i ON i.branch_id = b.id AND i.product_id = ?
             WHERE b.id = ?
             ORDER BY b.name ASC`
          )
          .all(input.productId, effectiveBranchId)
      : db
          .prepare(
            `SELECT b.id as branchId, b.name as branchName, b.storage_capacity as storageCapacity,
                    COALESCE(i.current_stock, 0) as currentStock,
                    COALESCE(i.safety_stock, 100) as safetyStock,
                    COALESCE(i.pending_orders, 0) as pendingOrders,
                    COALESCE((SELECT SUM(i2.current_stock) FROM inventory i2 WHERE i2.branch_id = b.id), 0) as branchUsedStorage
             FROM branches b
             LEFT JOIN inventory i ON i.branch_id = b.id AND i.product_id = ?
             ORDER BY b.name ASC`
          )
          .all(input.productId)
  ) as {
    branchId: number;
    branchName: string;
    storageCapacity: number;
    currentStock: number;
    safetyStock: number;
    pendingOrders: number;
    branchUsedStorage: number;
  }[];

  const availableStock = branchRows.reduce((s, b) => s + b.currentStock, 0);
  const baselineSafetyStock = branchRows.reduce((s, b) => s + b.safetyStock, 0);
  const simulatedSafetyStock = Math.max(0, Math.round(baselineSafetyStock * safetyMultiplier));
  const pendingOrders = branchRows.reduce((s, b) => s + b.pendingOrders, 0);
  const totalStorageCapacity = branchRows.reduce((s, b) => s + b.storageCapacity, 0);
  const totalBranchUsedStorage = branchRows.reduce((s, b) => s + b.branchUsedStorage, 0);
  const totalRemainingStorage = Math.max(0, totalStorageCapacity - totalBranchUsedStorage);

  const baselineDemand = fc.totalPredictedDemand;
  const simulatedDemand = Math.max(0, Math.round(baselineDemand * demandMultiplier));

  const baselineUncapped = Math.max(
    0,
    baselineDemand + pendingOrders + baselineSafetyStock - availableStock
  );
  const baselineRecommended = Math.min(baselineUncapped, totalRemainingStorage);

  const simulatedUncapped = Math.max(
    0,
    simulatedDemand + pendingOrders + simulatedSafetyStock - availableStock
  );
  const simulatedRecommended = Math.min(simulatedUncapped, totalRemainingStorage);
  const capacityConstrained = simulatedUncapped > totalRemainingStorage;
  const unmetCapacityGap = Math.max(0, simulatedUncapped - simulatedRecommended);

  const baselineEndingStock = Math.max(
    0,
    availableStock + baselineRecommended - baselineDemand - pendingOrders
  );
  const simulatedEndingStock = availableStock + simulatedRecommended - simulatedDemand - pendingOrders;

  const baselineNewUsedStorage = Math.max(
    0,
    totalBranchUsedStorage - availableStock + Math.max(0, baselineEndingStock)
  );
  const simulatedNewUsedStorage = Math.max(
    0,
    totalBranchUsedStorage - availableStock + Math.max(0, simulatedEndingStock)
  );

  const baselineUtilPct =
    totalStorageCapacity > 0
      ? Math.round((baselineNewUsedStorage / totalStorageCapacity) * 1000) / 10
      : 0;
  const simulatedUtilPct =
    totalStorageCapacity > 0
      ? Math.round((simulatedNewUsedStorage / totalStorageCapacity) * 1000) / 10
      : 0;

  function deriveStatus(
    demand: number,
    safety: number,
    stock: number,
    recProd: number
  ): 'Shortage Risk' | 'Overproduction' | 'Optimal' {
    if (stock + recProd < demand + pendingOrders + safety * 0.9 || stock < safety * 1.1) {
      return 'Shortage Risk';
    }
    if (stock > demand + pendingOrders + safety * 2) {
      return 'Overproduction';
    }
    return 'Optimal';
  }

  const baselineStatus = deriveStatus(
    baselineDemand,
    baselineSafetyStock,
    availableStock,
    baselineRecommended
  );
  const simulatedStatus = deriveStatus(
    simulatedDemand,
    simulatedSafetyStock,
    availableStock,
    simulatedRecommended
  );

  // Build daily simulation time series
  let baseStock = availableStock;
  let simStock = availableStock;
  const baseDailyProd = baselineRecommended / horizonDays;
  const simDailyProd = simulatedRecommended / horizonDays;

  const timeSeries = fc.forecast.map((pt) => {
    const simDailyDemand = Math.max(0, Math.round(pt.predicted * demandMultiplier));
    baseStock = Math.round(baseStock + baseDailyProd - pt.predicted);
    simStock = Math.round(simStock + simDailyProd - simDailyDemand);
    return {
      date: pt.date,
      baselineDemand: pt.predicted,
      simulatedDemand: simDailyDemand,
      baselineProjectedStock: baseStock,
      simulatedProjectedStock: simStock,
    };
  });

  // Per-branch impact breakdown
  const branchImpacts = branchRows.map((br) => {
    const brFc = generateForecast(input.productId, br.branchId, horizonDays, 'auto');
    const brBaseDemand = brFc.totalPredictedDemand;
    const brSimDemand = Math.max(0, Math.round(brBaseDemand * demandMultiplier));
    const brRemaining = Math.max(0, br.storageCapacity - br.branchUsedStorage);
    const brBaseProd = Math.min(
      brRemaining,
      Math.max(0, brBaseDemand + br.pendingOrders + br.safetyStock - br.currentStock)
    );
    const brSimSafety = Math.max(0, Math.round(br.safetyStock * safetyMultiplier));
    const brSimProd = Math.min(
      brRemaining,
      Math.max(0, brSimDemand + br.pendingOrders + brSimSafety - br.currentStock)
    );
    const brEnding = Math.max(0, br.currentStock + brSimProd - brSimDemand - br.pendingOrders);
    const projectedUsed = Math.max(0, br.branchUsedStorage - br.currentStock + brEnding);
    const projectedUtilizationPct =
      br.storageCapacity > 0
        ? Math.round((projectedUsed / br.storageCapacity) * 1000) / 10
        : 0;

    return {
      branchId: br.branchId,
      branchName: br.branchName,
      availableStock: br.currentStock,
      baselineDemand: brBaseDemand,
      simulatedDemand: brSimDemand,
      baselineProduction: brBaseProd,
      simulatedProduction: brSimProd,
      projectedUtilizationPct,
      status: deriveStatus(brSimDemand, brSimSafety, br.currentStock, brSimProd),
    };
  });

  return {
    isSimulated: true,
    simulationLabel: 'Simulated Results',
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    branchId: effectiveBranchId,
    branchName: fc.branchName,
    horizonDays,
    demandChangePct,
    safetyStockPct,
    modelUsed: fc.modelLabel,
    baseline: {
      predictedDemand: baselineDemand,
      avgDailyDemand: fc.avgDailyPredicted,
      availableStock,
      pendingOrders,
      safetyStock: baselineSafetyStock,
      recommendedProduction: baselineRecommended,
      projectedEndingStock: baselineEndingStock,
      storageCapacity: totalStorageCapacity,
      storageUtilizationPct: baselineUtilPct,
      status: baselineStatus,
    },
    simulated: {
      predictedDemand: simulatedDemand,
      avgDailyDemand: Math.round((simulatedDemand / horizonDays) * 10) / 10,
      availableStock,
      pendingOrders,
      safetyStock: simulatedSafetyStock,
      recommendedProduction: simulatedRecommended,
      uncappedRecommendedProduction: simulatedUncapped,
      projectedEndingStock: simulatedEndingStock,
      storageCapacity: totalStorageCapacity,
      storageUtilizationPct: simulatedUtilPct,
      capacityConstrained,
      unmetCapacityGap,
      status: simulatedStatus,
    },
    deltas: {
      demandUnits: simulatedDemand - baselineDemand,
      productionUnits: simulatedRecommended - baselineRecommended,
      endingStockUnits: simulatedEndingStock - baselineEndingStock,
      utilizationPctPoints: Math.round((simulatedUtilPct - baselineUtilPct) * 10) / 10,
    },
    timeSeries,
    branchImpacts,
  };
}

export function buildSmartReport(scopedBranchId: number | null = null): SmartReportResponse {
  const latestDate = getLatestDataTimestamp();
  const plan = computeProductionPlan(30, scopedBranchId);
  const notifs = getSmartNotifications(scopedBranchId);
  const assistant = getDecisionRecommendations(scopedBranchId);

  const products = db
    .prepare('SELECT id, sku, name FROM products ORDER BY name ASC')
    .all() as { id: number; sku: string; name: string }[];

  const branchCount = scopedBranchId
    ? 1
    : (db.prepare('SELECT COUNT(*) as cnt FROM branches').get() as { cnt: number }).cnt;

  let scopeLabel = 'Network-Wide (All Branches)';
  if (scopedBranchId !== null) {
    const b = db
      .prepare('SELECT name FROM branches WHERE id = ?')
      .get(scopedBranchId) as { name: string } | undefined;
    if (b) scopeLabel = b.name;
  }

  const forecastResults = products.map((p) => {
    const fc = generateForecast(p.id, scopedBranchId, 30, 'auto');
    const accuracyPct =
      fc.metrics.mape !== null
        ? Math.max(0, Math.round((100 - fc.metrics.mape) * 100) / 100)
        : null;
    return {
      productId: p.id,
      sku: p.sku,
      productName: p.name,
      modelUsed: fc.modelLabel,
      predictedDemand30d: fc.totalPredictedDemand,
      avgDailyDemand: fc.avgDailyPredicted,
      mapePct: fc.metrics.mape,
      accuracyPct,
    };
  });

  const productionGaps = plan.map((item) => ({
    branchName: item.branchName,
    sku: item.sku,
    productName: item.productName,
    predictedDemand: item.predictedDemand,
    recentActualProduction: item.recentActualProduction,
    recommendedProduction: item.recommendedProduction,
    productionGap: item.recentActualProduction - item.recommendedProduction,
    availableStock: item.availableStock,
    safetyStock: item.safetyStock,
    status: item.status,
    capacityWarning: item.capacityWarning,
  }));

  return {
    generatedAtDate: latestDate,
    scopeLabel,
    summary: {
      totalBranches: branchCount,
      totalProducts: products.length,
      totalPredictedDemand30d: plan.reduce((s, p) => s + p.predictedDemand, 0),
      totalRecommendedProduction30d: plan.reduce((s, p) => s + p.recommendedProduction, 0),
      totalRecentActualProduction30d: plan.reduce((s, p) => s + p.recentActualProduction, 0),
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

function safeReportCell(val: unknown): string | number {
  if (typeof val === 'number') return val;
  const s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) return `'${s}`;
  return s;
}

export function exportSmartReportFile(
  scopedBranchId: number | null,
  format: 'csv' | 'xlsx'
): { buffer: Buffer | string; contentType: string; filename: string } {
  const report = buildSmartReport(scopedBranchId);

  if (format === 'xlsx') {
    const wb = XLSX.utils.book_new();

    const summaryRows = [
      { Metric: 'Report Scope', Value: report.scopeLabel },
      { Metric: 'Data Anchor Date', Value: report.generatedAtDate },
      { Metric: 'Active Branches', Value: report.summary.totalBranches },
      { Metric: 'Catalog Products', Value: report.summary.totalProducts },
      { Metric: '30d Total Predicted Demand', Value: report.summary.totalPredictedDemand30d },
      { Metric: '30d Recommended Production', Value: report.summary.totalRecommendedProduction30d },
      { Metric: 'Recent 30d Actual Production', Value: report.summary.totalRecentActualProduction30d },
      { Metric: 'Active Smart Notifications', Value: report.summary.activeNotifications },
      { Metric: 'AI Decision Recommendations', Value: report.summary.recommendationsCount },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Executive Summary');

    const forecastSheet = report.forecastResults.map((f) => ({
      SKU: safeReportCell(f.sku),
      Product: safeReportCell(f.productName),
      Model: safeReportCell(f.modelUsed),
      '30d Predicted Demand': f.predictedDemand30d,
      'Avg Daily Demand': f.avgDailyDemand,
      'Holdout MAPE %': f.mapePct ?? 'N/A',
      'Forecast Accuracy %': f.accuracyPct ?? 'N/A',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(forecastSheet), 'Forecasting Results');

    const gapSheet = report.productionGaps.map((g) => ({
      Branch: safeReportCell(g.branchName),
      SKU: safeReportCell(g.sku),
      Product: safeReportCell(g.productName),
      '30d Predicted Demand': g.predictedDemand,
      'Recent 30d Actual Production': g.recentActualProduction,
      'Recommended Production': g.recommendedProduction,
      'Production Gap (Actual - Rec)': g.productionGap,
      'Available Stock': g.availableStock,
      'Safety Stock': g.safetyStock,
      Status: safeReportCell(g.status),
      'Capacity Warning': safeReportCell(g.capacityWarning || 'None'),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(gapSheet), 'Production Gaps');

    const notifSheet = report.notifications.map((n) => ({
      Severity: safeReportCell(n.severity.toUpperCase()),
      Category: safeReportCell(n.category),
      Product: safeReportCell(n.productName),
      Branch: safeReportCell(n.branchName),
      Issue: safeReportCell(n.issue),
      'Key Values': safeReportCell(n.relevantValues),
      'Detected Date': safeReportCell(n.detectedAt),
      'Recommended Action': safeReportCell(n.recommendedAction),
      Status: n.isRead ? 'Read' : 'Unread',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(notifSheet), 'Smart Notifications');

    const recSheet = report.recommendations.map((r) => ({
      Priority: safeReportCell(r.severity.toUpperCase()),
      Category: safeReportCell(r.category),
      Title: safeReportCell(r.title),
      Branch: safeReportCell(r.branchName),
      Product: safeReportCell(r.productName),
      'Problem Identified': safeReportCell(r.problem),
      'Why It Happened': safeReportCell(r.whyItHappened),
      'Recommended Action': safeReportCell(r.recommendedAction),
      'Expected Benefit': safeReportCell(r.expectedBenefit),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(recSheet), 'AI Recommendations');

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return {
      buffer: buf,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: `trackflow_smart_report_${report.generatedAtDate}.xlsx`,
    };
  }

  // Unified CSV export combining Production Gaps + Notifications + Recommendations
  const csvRows: Record<string, string | number>[] = [];

  for (const f of report.forecastResults) {
    csvRows.push({
      Section: 'Forecasting Result',
      Branch: report.scopeLabel,
      SKU: safeReportCell(f.sku),
      Product: safeReportCell(f.productName),
      Metric_Or_Issue: safeReportCell(`30d Forecast (${f.modelUsed})`),
      Primary_Value: f.predictedDemand30d,
      Secondary_Value: f.avgDailyDemand,
      Status_Or_Severity: f.accuracyPct !== null ? `${f.accuracyPct}% Accuracy` : 'Pending Holdout',
      Action_Or_Benefit: safeReportCell(`Daily Avg ${f.avgDailyDemand} units/day`),
    });
  }

  for (const g of report.productionGaps) {
    csvRows.push({
      Section: 'Production Gap',
      Branch: safeReportCell(g.branchName),
      SKU: safeReportCell(g.sku),
      Product: safeReportCell(g.productName),
      Metric_Or_Issue: 'Recent Actual vs Recommended Production',
      Primary_Value: g.recentActualProduction,
      Secondary_Value: g.recommendedProduction,
      Status_Or_Severity: safeReportCell(g.status),
      Action_Or_Benefit: safeReportCell(`Gap: ${g.productionGap} units; Stock: ${g.availableStock}`),
    });
  }

  for (const n of report.notifications) {
    csvRows.push({
      Section: 'Smart Notification',
      Branch: safeReportCell(n.branchName),
      SKU: safeReportCell(n.sku),
      Product: safeReportCell(n.productName),
      Metric_Or_Issue: safeReportCell(`${n.category}: ${n.issue}`),
      Primary_Value: safeReportCell(n.relevantValues),
      Secondary_Value: safeReportCell(n.detectedAt),
      Status_Or_Severity: safeReportCell(n.severity.toUpperCase()),
      Action_Or_Benefit: safeReportCell(n.recommendedAction),
    });
  }

  for (const r of report.recommendations) {
    csvRows.push({
      Section: 'AI Decision Recommendation',
      Branch: safeReportCell(r.branchName),
      SKU: safeReportCell(r.sku),
      Product: safeReportCell(r.productName),
      Metric_Or_Issue: safeReportCell(r.problem),
      Primary_Value: safeReportCell(r.whyItHappened),
      Secondary_Value: safeReportCell(r.recommendedAction),
      Status_Or_Severity: safeReportCell(r.severity.toUpperCase()),
      Action_Or_Benefit: safeReportCell(r.expectedBenefit),
    });
  }

  const ws = XLSX.utils.json_to_sheet(csvRows);
  const csv = XLSX.utils.sheet_to_csv(ws);
  return {
    buffer: csv,
    contentType: 'text/csv; charset=utf-8',
    filename: `trackflow_smart_report_${report.generatedAtDate}.csv`,
  };
}
