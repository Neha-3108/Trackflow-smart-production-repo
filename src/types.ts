export type UserRole = 'admin' | 'production_manager' | 'branch_manager';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  branch_id: number | null;
  branch_name?: string | null;
  isDemo?: boolean;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  category: string;
  unit: string;
  unit_cost: number;
  is_demo: number;
}

export interface Branch {
  id: number;
  name: string;
  location: string;
  storage_capacity: number;
  is_demo: number;
}

export interface MetaResponse {
  products: Product[];
  branches: Branch[];
  datasetInfo: {
    demoRecords: number;
    uploadedRecords: number;
    hasDemoData: boolean;
  };
}

export interface DashboardResponse {
  kpis: {
    totalProducts: number;
    totalBranches: number;
    totalPredictedDemand: number;
    totalActualProduction: number;
    availableInventory: number;
    totalStorageCapacity: number;
    storageUtilizationPct: number;
    overproductionAlertsCount: number;
    underproductionAlertsCount: number;
  };
  timeSeries: {
    date: string;
    demand: number;
    sales: number;
    production: number;
  }[];
  branchComparison: {
    branchId: number;
    branchName: string;
    location: string;
    storageCapacity: number;
    currentStock: number;
    predictedDemand: number;
    actualProduction: number;
    utilizationPct: number;
  }[];
  productComparison: {
    productName: string;
    predictedDemand: number;
    actualProduction: number;
    availableStock: number;
  }[];
  alerts: {
    severity: 'critical' | 'warning';
    type: string;
    branchName: string;
    productName: string;
    detail: string;
  }[];
}

export interface ForecastResponse {
  productId: number;
  productName: string;
  branchId: number | null;
  branchName: string;
  horizonDays: number;
  selectedModel: string;
  modelLabel: string;
  dataStatus: 'sufficient' | 'limited' | 'insufficient';
  warning: string | null;
  metrics: {
    mae: number | null;
    rmse: number | null;
    mape: number | null;
    r2: number | null;
    testPoints: number;
  };
  history: {
    date: string;
    demand: number;
    sales: number;
    production: number;
  }[];
  forecast: {
    date: string;
    predicted: number;
    lower: number;
    upper: number;
  }[];
  totalPredictedDemand: number;
  avgDailyPredicted: number;
}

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

export interface InventoryItem {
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
  stockStatus: 'Low Stock' | 'Excess Stock' | 'Healthy';
}

export interface StorageSummary {
  branchId: number;
  branchName: string;
  location: string;
  totalCapacity: number;
  usedCapacity: number;
  remainingCapacity: number;
  utilizationPct: number;
  status: 'Near Capacity' | 'High' | 'Healthy';
}

export interface EnrichedBranch extends Branch {
  productsManufactured: string[];
  productCount: number;
  currentStock: number;
  pendingOrders: number;
  historicalDemand: number;
  totalProduction: number;
  totalSales: number;
  utilizationPct: number;
  remainingStorage: number;
}

export interface DistributionResponse {
  horizonDays: number;
  summary: {
    totalTransfers: number;
    totalUnitsTransferred: number;
    productionAvoided: number;
    totalNewProductionRecommended: number;
    surplusBranchesCount: number;
    deficitBranchesCount: number;
  };
  transfers: {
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
  }[];
  productionDirectives: {
    branchId: number;
    branchName: string;
    productId: number;
    productName: string;
    sku: string;
    postTransferDeficit: number;
    recommendedProduction: number;
    branchRemainingStorage: number;
    reason: string;
  }[];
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
  recentLogs: {
    id: number;
    quantity: number;
    reason: string;
    executedBy: string;
    createdAt: string;
    fromBranchName: string;
    toBranchName: string;
    productName: string;
    sku: string;
  }[];
}

export interface ValidationPreview {
  fileName: string;
  totalRows: number;
  validRowsCount: number;
  invalidRowsCount: number;
  missingNumericRowsCount: number;
  duplicateInFileCount: number;
  duplicateInDbCount: number;
  previewRows: {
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
  }[];
  errorsSample: { rowNumber: number; issues: string[] }[];
}

export interface ManagedUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  branch_id: number | null;
  branch_name: string | null;
  is_active: number;
  created_at: string;
}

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
  impactMetrics: { label: string; value: string }[];
}

export interface DecisionAssistantResponse {
  generatedFromDate: string;
  totalRecommendations: number;
  criticalCount: number;
  recommendations: DecisionRecommendation[];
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

export interface AccuracyComparisonPoint {
  date: string;
  actualDemand: number;
  forecastedDemand: number;
  error: number;
  absError: number;
  pctError: number | null;
}

export interface ModelAccuracySummary {
  model: 'linear_seasonal' | 'holt_smoothing' | 'weighted_ma';
  modelLabel: string;
  isBest: boolean;
  metrics: {
    mae: number | null;
    rmse: number | null;
    mape: number | null;
    r2: number | null;
    testPoints: number;
  };
  accuracyPct: number | null;
  points: AccuracyComparisonPoint[];
}

export interface ForecastAccuracyResult {
  productId: number;
  productName: string;
  branchId: number | null;
  branchName: string;
  totalHistoricalDays: number;
  trainDays: number;
  testDays: number;
  bestModel: 'linear_seasonal' | 'holt_smoothing' | 'weighted_ma' | 'none';
  bestModelLabel: string;
  dataStatus: 'sufficient' | 'insufficient';
  warning: string | null;
  models: ModelAccuracySummary[];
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
