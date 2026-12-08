import { db } from './db.ts';
import { generateForecast } from './forecasting.ts';

export interface ProductionPlanItem {
  inventoryId: number;
  branchId: number;
  branchName: string;
  branchLocation: string;
  productId: number;
  sku: string;
  productName: string;
  unit: string;
  predictedDemand: number;
  availableStock: number;
  pendingOrders: number;
  safetyStock: number;
  recentActualProduction: number;
  recommendedProduction: number;
  varianceVsActual: number;
  status: 'Shortage Risk' | 'Overproduction' | 'Optimal';
  branchStorageCapacity: number;
  branchUsedStorage: number;
  branchRemainingStorage: number;
  capacityWarning: string | null;
  rationale: string;
}

export interface TransferRecommendation {
  id: string;
  productId: number;
  productName: string;
  sku: string;
  fromBranchId: number;
  fromBranchName: string;
  toBranchId: number;
  toBranchName: string;
  quantity: number;
  fromSurplusBefore: number;
  toDeficitBefore: number;
  toRemainingStorage: number;
  reason: string;
}

export interface BranchProductionDirective {
  branchId: number;
  branchName: string;
  productId: number;
  productName: string;
  sku: string;
  postTransferDeficit: number;
  recommendedProduction: number;
  branchRemainingStorage: number;
  reason: string;
}

export interface DistributionPlan {
  horizonDays: number;
  summary: {
    totalTransfers: number;
    totalUnitsTransferred: number;
    productionAvoided: number;
    totalNewProductionRecommended: number;
    surplusBranchesCount: number;
    deficitBranchesCount: number;
  };
  transfers: TransferRecommendation[];
  productionDirectives: BranchProductionDirective[];
  branchPositions: {
    branchId: number;
    branchName: string;
    productId: number;
    productName: string;
    availableStock: number;
    requiredStock: number;
    netPosition: number;
    classification: 'Surplus' | 'Deficit' | 'Balanced';
  }[];
}

export function computeProductionPlan(horizonDays = 30, filterBranchId: number | null = null): ProductionPlanItem[] {
  const clampedHorizon = Math.max(7, Math.min(90, Math.round(horizonDays)));

  const branchTotals = new Map<number, { capacity: number; used: number }>();
  const branchRows = db
    .prepare(
      `SELECT b.id, b.storage_capacity as capacity, COALESCE(SUM(i.current_stock), 0) as used
       FROM branches b
       LEFT JOIN inventory i ON i.branch_id = b.id
       GROUP BY b.id`
    )
    .all() as { id: number; capacity: number; used: number }[];
  for (const br of branchRows) {
    branchTotals.set(br.id, { capacity: br.capacity, used: br.used });
  }

  const invRows = (
    filterBranchId !== null
      ? db
          .prepare(
            `SELECT i.id as inventoryId, i.branch_id as branchId, b.name as branchName, b.location as branchLocation,
                    i.product_id as productId, p.sku, p.name as productName, p.unit,
                    i.current_stock as availableStock, i.safety_stock as safetyStock, i.pending_orders as pendingOrders
             FROM inventory i
             JOIN branches b ON b.id = i.branch_id
             JOIN products p ON p.id = i.product_id
             WHERE i.branch_id = ?
             ORDER BY b.name, p.name`
          )
          .all(filterBranchId)
      : db
          .prepare(
            `SELECT i.id as inventoryId, i.branch_id as branchId, b.name as branchName, b.location as branchLocation,
                    i.product_id as productId, p.sku, p.name as productName, p.unit,
                    i.current_stock as availableStock, i.safety_stock as safetyStock, i.pending_orders as pendingOrders
             FROM inventory i
             JOIN branches b ON b.id = i.branch_id
             JOIN products p ON p.id = i.product_id
             ORDER BY b.name, p.name`
          )
          .all()
  ) as {
    inventoryId: number;
    branchId: number;
    branchName: string;
    branchLocation: string;
    productId: number;
    sku: string;
    productName: string;
    unit: string;
    availableStock: number;
    safetyStock: number;
    pendingOrders: number;
  }[];

  const recentProdStmt = db.prepare(
    `SELECT COALESCE(SUM(production_qty), 0) as recentProd
     FROM (
       SELECT production_qty
       FROM operations_records
       WHERE branch_id = ? AND product_id = ?
       ORDER BY record_date DESC
       LIMIT ?
     )`
  );

  return invRows.map((row) => {
    const fc = generateForecast(row.productId, row.branchId, clampedHorizon, 'auto');
    const predictedDemand = fc.totalPredictedDemand;
    const totalRequirement = predictedDemand + row.pendingOrders + row.safetyStock;
    const rawRecommended = Math.max(0, totalRequirement - row.availableStock);

    const recentProdRow = recentProdStmt.get(row.branchId, row.productId, clampedHorizon) as {
      recentProd: number;
    };
    const recentActualProduction = recentProdRow.recentProd;

    const storage = branchTotals.get(row.branchId) || { capacity: 0, used: 0 };
    const remainingStorage = Math.max(0, storage.capacity - storage.used);

    let recommendedProduction = rawRecommended;
    let capacityWarning: string | null = null;
    if (rawRecommended > remainingStorage) {
      capacityWarning = `Recommended output (${rawRecommended.toLocaleString()} ${row.unit}) exceeds branch free storage (${remainingStorage.toLocaleString()} ${row.unit}). Consider inter-branch transfer or staggered runs.`;
      recommendedProduction = remainingStorage;
    }

    const varianceVsActual = recentActualProduction - rawRecommended;
    let status: 'Shortage Risk' | 'Overproduction' | 'Optimal' = 'Optimal';
    if (rawRecommended > recentActualProduction * 1.15 && row.availableStock < totalRequirement * 0.65) {
      status = 'Shortage Risk';
    } else if (recentActualProduction > rawRecommended * 1.25 && row.availableStock > totalRequirement) {
      status = 'Overproduction';
    }

    let rationale = '';
    if (rawRecommended === 0) {
      const surplus = row.availableStock - totalRequirement;
      rationale = `Hold production at 0 ${row.unit}: Current stock (${row.availableStock.toLocaleString()}) already covers ${clampedHorizon}-day predicted demand (${predictedDemand.toLocaleString()}) + pending orders (${row.pendingOrders.toLocaleString()}) + safety stock (${row.safetyStock.toLocaleString()}) with ${surplus.toLocaleString()} ${row.unit} surplus.`;
    } else {
      rationale = `Produce ${recommendedProduction.toLocaleString()} ${row.unit}: ${clampedHorizon}-day demand (${predictedDemand.toLocaleString()}) + pending orders (${row.pendingOrders.toLocaleString()}) + safety stock (${row.safetyStock.toLocaleString()}) = ${totalRequirement.toLocaleString()} total need, minus ${row.availableStock.toLocaleString()} available stock.`;
      if (capacityWarning) {
        rationale += ` Capped from ${rawRecommended.toLocaleString()} to ${recommendedProduction.toLocaleString()} due to branch storage capacity.`;
      }
    }

    return {
      ...row,
      predictedDemand,
      recentActualProduction,
      recommendedProduction,
      varianceVsActual,
      status,
      branchStorageCapacity: storage.capacity,
      branchUsedStorage: storage.used,
      branchRemainingStorage: remainingStorage,
      capacityWarning,
      rationale,
    };
  });
}

export function computeDistributionPlan(horizonDays = 30): DistributionPlan {
  const planItems = computeProductionPlan(horizonDays, null);

  // Track mutable remaining storage per branch during transfer & production allocation
  const branchFreeStorage = new Map<number, number>();
  for (const item of planItems) {
    branchFreeStorage.set(item.branchId, item.branchRemainingStorage);
  }

  // Group by productId
  const byProduct = new Map<number, ProductionPlanItem[]>();
  for (const item of planItems) {
    const list = byProduct.get(item.productId) || [];
    list.push(item);
    byProduct.set(item.productId, list);
  }

  const transfers: TransferRecommendation[] = [];
  const productionDirectives: BranchProductionDirective[] = [];
  const branchPositions: DistributionPlan['branchPositions'] = [];
  const surplusSet = new Set<number>();
  const deficitSet = new Set<number>();

  const remainingDeficits: {
    productId: number;
    items: ProductionPlanItem[];
    defItem: ProductionPlanItem;
    remainingNeed: number;
  }[] = [];

  for (const [productId, items] of byProduct.entries()) {
    const surpluses: { item: ProductionPlanItem; excess: number }[] = [];
    const deficits: { item: ProductionPlanItem; shortage: number }[] = [];

    for (const item of items) {
      const requiredStock = item.predictedDemand + item.pendingOrders + item.safetyStock;
      const netPosition = item.availableStock - requiredStock;

      let classification: 'Surplus' | 'Deficit' | 'Balanced' = 'Balanced';
      if (netPosition > 25) {
        classification = 'Surplus';
        surpluses.push({ item, excess: netPosition });
        surplusSet.add(item.branchId);
      } else if (netPosition < 0) {
        classification = 'Deficit';
        deficits.push({ item, shortage: Math.abs(netPosition) });
        deficitSet.add(item.branchId);
      }

      branchPositions.push({
        branchId: item.branchId,
        branchName: item.branchName,
        productId,
        productName: item.productName,
        availableStock: item.availableStock,
        requiredStock,
        netPosition,
        classification,
      });
    }

    // Sort largest surplus and largest deficit first
    surpluses.sort((a, b) => b.excess - a.excess);
    deficits.sort((a, b) => b.shortage - a.shortage);

    for (const def of deficits) {
      let remainingNeed = def.shortage;
      for (const sup of surpluses) {
        if (remainingNeed <= 0 || sup.excess <= 0) continue;
        const destFree = branchFreeStorage.get(def.item.branchId) ?? 0;
        if (destFree <= 0) continue;

        const transferQty = Math.min(remainingNeed, sup.excess, destFree);
        if (transferQty < 10) continue;

        transfers.push({
          id: `${productId}-${sup.item.branchId}-${def.item.branchId}`,
          productId,
          productName: def.item.productName,
          sku: def.item.sku,
          fromBranchId: sup.item.branchId,
          fromBranchName: sup.item.branchName,
          toBranchId: def.item.branchId,
          toBranchName: def.item.branchName,
          quantity: transferQty,
          fromSurplusBefore: sup.excess,
          toDeficitBefore: remainingNeed,
          toRemainingStorage: destFree,
          reason: `${sup.item.branchName} holds ${sup.excess.toLocaleString()} surplus units above its ${horizonDays}-day requirement; transferring ${transferQty.toLocaleString()} units to ${def.item.branchName} covers shortage without extra manufacturing (destination has ${destFree.toLocaleString()} free storage).`,
        });

        sup.excess -= transferQty;
        remainingNeed -= transferQty;
        branchFreeStorage.set(def.item.branchId, destFree - transferQty);
        branchFreeStorage.set(
          sup.item.branchId,
          (branchFreeStorage.get(sup.item.branchId) ?? 0) + transferQty
        );
      }

      if (remainingNeed > 0) {
        remainingDeficits.push({ productId, items, defItem: def.item, remainingNeed });
      }
    }
  }

  // Pass 2: Allocate net new production strictly within post-transfer remaining storage capacity
  for (const { items, defItem, remainingNeed } of remainingDeficits) {
    const destFree = branchFreeStorage.get(defItem.branchId) ?? 0;
    const allocProd = Math.min(remainingNeed, destFree);
    if (allocProd > 0) {
      productionDirectives.push({
        branchId: defItem.branchId,
        branchName: defItem.branchName,
        productId: defItem.productId,
        productName: defItem.productName,
        sku: defItem.sku,
        postTransferDeficit: remainingNeed,
        recommendedProduction: allocProd,
        branchRemainingStorage: destFree,
        reason: `After inter-branch transfers, ${defItem.branchName} still needs ${remainingNeed.toLocaleString()} units. Produce ${allocProd.toLocaleString()} units locally within available storage capacity (${destFree.toLocaleString()} units free).`,
      });
      branchFreeStorage.set(defItem.branchId, destFree - allocProd);
    } else {
      const candidate = [...items].sort(
        (a, b) => (branchFreeStorage.get(b.branchId) ?? 0) - (branchFreeStorage.get(a.branchId) ?? 0)
      )[0];
      const altFree = candidate ? branchFreeStorage.get(candidate.branchId) ?? 0 : 0;
      if (candidate && altFree > 0) {
        const altProd = Math.min(remainingNeed, altFree);
        productionDirectives.push({
          branchId: candidate.branchId,
          branchName: candidate.branchName,
          productId: defItem.productId,
          productName: defItem.productName,
          sku: defItem.sku,
          postTransferDeficit: remainingNeed,
          recommendedProduction: altProd,
          branchRemainingStorage: altFree,
          reason: `${defItem.branchName} is at storage capacity; allocate ${altProd.toLocaleString()} units of production to ${candidate.branchName} (${altFree.toLocaleString()} units storage headroom) for staged dispatch.`,
        });
        branchFreeStorage.set(candidate.branchId, altFree - altProd);
      }
    }
  }

  const totalUnitsTransferred = transfers.reduce((s, t) => s + t.quantity, 0);
  const totalNewProductionRecommended = productionDirectives.reduce(
    (s, d) => s + d.recommendedProduction,
    0
  );

  return {
    horizonDays,
    summary: {
      totalTransfers: transfers.length,
      totalUnitsTransferred,
      productionAvoided: totalUnitsTransferred,
      totalNewProductionRecommended,
      surplusBranchesCount: surplusSet.size,
      deficitBranchesCount: deficitSet.size,
    },
    transfers,
    productionDirectives,
    branchPositions,
  };
}
