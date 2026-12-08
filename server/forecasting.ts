import { db } from './db.ts';

export type ForecastModelType = 'auto' | 'linear_seasonal' | 'holt_smoothing' | 'weighted_ma';

export interface HistoricalPoint {
  date: string;
  demand: number;
  sales: number;
  production: number;
}

export interface ForecastPoint {
  date: string;
  predicted: number;
  lower: number;
  upper: number;
}

export interface ModelMetrics {
  mae: number | null;
  rmse: number | null;
  mape: number | null;
  r2: number | null;
  testPoints: number;
}

export interface ForecastResult {
  productId: number;
  productName: string;
  branchId: number | null;
  branchName: string;
  horizonDays: number;
  selectedModel: string;
  modelLabel: string;
  dataStatus: 'sufficient' | 'limited' | 'insufficient';
  warning: string | null;
  metrics: ModelMetrics;
  history: HistoricalPoint[];
  forecast: ForecastPoint[];
  totalPredictedDemand: number;
  avgDailyPredicted: number;
}

function addDays(dateStr: string, days: number): string {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function dayOfWeek(dateStr: string): number {
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay();
}

function computeMetrics(actuals: number[], preds: number[]): ModelMetrics {
  const n = actuals.length;
  if (n === 0) {
    return { mae: null, rmse: null, mape: null, r2: null, testPoints: 0 };
  }
  let absErr = 0;
  let sqErr = 0;
  let ape = 0;
  let apeCount = 0;
  const meanActual = actuals.reduce((a, b) => a + b, 0) / n;
  let ssTot = 0;

  for (let i = 0; i < n; i++) {
    const err = actuals[i] - preds[i];
    absErr += Math.abs(err);
    sqErr += err * err;
    ssTot += (actuals[i] - meanActual) ** 2;
    if (actuals[i] > 0) {
      ape += Math.abs(err) / actuals[i];
      apeCount++;
    }
  }

  const mae = Math.round((absErr / n) * 100) / 100;
  const rmse = Math.round(Math.sqrt(sqErr / n) * 100) / 100;
  const mape = apeCount > 0 ? Math.round((ape / apeCount) * 10000) / 100 : null;
  const r2 = ssTot > 0 ? Math.round((1 - sqErr / ssTot) * 1000) / 1000 : null;

  return { mae, rmse, mape, r2, testPoints: n };
}

function predictLinearSeasonal(
  series: { date: string; demand: number }[],
  horizon: number
): { preds: number[]; residualStd: number } {
  const n = series.length;
  if (n === 1) {
    const val = Math.max(0, Math.round(series[0].demand));
    return { preds: Array(horizon).fill(val), residualStd: Math.max(2, val * 0.25) };
  }

  // Ordinary Least Squares linear trend
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += series[i].demand;
    sumXY += i * series[i].demand;
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  // Day-of-week multiplicative seasonality factors
  const dowSums = Array(7).fill(0);
  const dowCounts = Array(7).fill(0);
  for (let i = 0; i < n; i++) {
    const trendVal = Math.max(1, intercept + slope * i);
    const dow = dayOfWeek(series[i].date);
    dowSums[dow] += series[i].demand / trendVal;
    dowCounts[dow]++;
  }
  const dowFactors = dowSums.map((s, idx) =>
    dowCounts[idx] > 0 ? Math.max(0.5, Math.min(1.5, s / dowCounts[idx])) : 1
  );

  // Residual std dev
  let sqRes = 0;
  for (let i = 0; i < n; i++) {
    const dow = dayOfWeek(series[i].date);
    const fit = Math.max(0, (intercept + slope * i) * dowFactors[dow]);
    sqRes += (series[i].demand - fit) ** 2;
  }
  const residualStd = Math.sqrt(sqRes / Math.max(1, n - 2));

  const lastDate = series[n - 1].date;
  const preds: number[] = [];
  for (let h = 1; h <= horizon; h++) {
    const futureDate = addDays(lastDate, h);
    const dow = dayOfWeek(futureDate);
    const raw = (intercept + slope * (n - 1 + h)) * dowFactors[dow];
    preds.push(Math.max(0, Math.round(raw)));
  }

  return { preds, residualStd: Math.max(residualStd, 1.5) };
}

function predictHolt(
  series: { date: string; demand: number }[],
  horizon: number
): { preds: number[]; residualStd: number } {
  const n = series.length;
  if (n < 3) return predictLinearSeasonal(series, horizon);

  let bestAlpha = 0.35;
  let bestBeta = 0.1;
  let bestSse = Infinity;

  for (const alpha of [0.2, 0.35, 0.5, 0.7]) {
    for (const beta of [0.05, 0.15, 0.3]) {
      let level = series[0].demand;
      let trend = series[1].demand - series[0].demand;
      let sse = 0;
      for (let i = 1; i < n; i++) {
        const forecastOne = level + trend;
        sse += (series[i].demand - forecastOne) ** 2;
        const prevLevel = level;
        level = alpha * series[i].demand + (1 - alpha) * (level + trend);
        trend = beta * (level - prevLevel) + (1 - beta) * trend;
      }
      if (sse < bestSse) {
        bestSse = sse;
        bestAlpha = alpha;
        bestBeta = beta;
      }
    }
  }

  let level = series[0].demand;
  let trend = series[1].demand - series[0].demand;
  for (let i = 1; i < n; i++) {
    const prevLevel = level;
    level = bestAlpha * series[i].demand + (1 - bestAlpha) * (level + trend);
    trend = bestBeta * (level - prevLevel) + (1 - bestBeta) * trend;
  }

  const residualStd = Math.sqrt(bestSse / Math.max(1, n - 2));
  const preds: number[] = [];
  for (let h = 1; h <= horizon; h++) {
    preds.push(Math.max(0, Math.round(level + h * trend)));
  }
  return { preds, residualStd: Math.max(residualStd, 1.5) };
}

function predictWeightedMA(
  series: { date: string; demand: number }[],
  horizon: number
): { preds: number[]; residualStd: number } {
  const n = series.length;
  const windowSize = Math.min(14, n);
  const recent = series.slice(n - windowSize);

  let weightSum = 0;
  let weightedTotal = 0;
  for (let i = 0; i < recent.length; i++) {
    const w = i + 1;
    weightedTotal += recent[i].demand * w;
    weightSum += w;
  }
  const avg = weightSum > 0 ? weightedTotal / weightSum : 0;

  let sqRes = 0;
  for (const pt of recent) {
    sqRes += (pt.demand - avg) ** 2;
  }
  const residualStd = Math.sqrt(sqRes / Math.max(1, recent.length - 1));
  const rounded = Math.max(0, Math.round(avg));
  return { preds: Array(horizon).fill(rounded), residualStd: Math.max(residualStd, 1.5) };
}

function runModel(
  model: Exclude<ForecastModelType, 'auto'>,
  series: { date: string; demand: number }[],
  horizon: number
): { preds: number[]; residualStd: number } {
  if (model === 'linear_seasonal') return predictLinearSeasonal(series, horizon);
  if (model === 'holt_smoothing') return predictHolt(series, horizon);
  return predictWeightedMA(series, horizon);
}

const MODEL_LABELS: Record<Exclude<ForecastModelType, 'auto'>, string> = {
  linear_seasonal: 'Linear Regression + Day-of-Week Seasonality',
  holt_smoothing: "Holt's Double Exponential Smoothing",
  weighted_ma: '14-Day Weighted Moving Average',
};

export function generateForecast(
  productId: number,
  branchId: number | null,
  horizonDays = 30,
  requestedModel: ForecastModelType = 'auto'
): ForecastResult {
  const clampedHorizon = Math.max(1, Math.min(90, Math.round(horizonDays)));

  const product = db.prepare('SELECT id, name FROM products WHERE id = ?').get(productId) as
    | { id: number; name: string }
    | undefined;
  if (!product) {
    throw new Error('Selected product was not found.');
  }

  let branchName = 'All Branches (Aggregated)';
  if (branchId !== null) {
    const branch = db.prepare('SELECT id, name FROM branches WHERE id = ?').get(branchId) as
      | { id: number; name: string }
      | undefined;
    if (!branch) {
      throw new Error('Selected branch was not found.');
    }
    branchName = branch.name;
  }

  const rows = (
    branchId !== null
      ? db
          .prepare(
            `SELECT record_date as date,
                    SUM(demand_qty) as demand,
                    SUM(sales_qty) as sales,
                    SUM(production_qty) as production
             FROM operations_records
             WHERE product_id = ? AND branch_id = ?
             GROUP BY record_date
             ORDER BY record_date ASC`
          )
          .all(productId, branchId)
      : db
          .prepare(
            `SELECT record_date as date,
                    SUM(demand_qty) as demand,
                    SUM(sales_qty) as sales,
                    SUM(production_qty) as production
             FROM operations_records
             WHERE product_id = ?
             GROUP BY record_date
             ORDER BY record_date ASC`
          )
          .all(productId)
  ) as HistoricalPoint[];

  if (rows.length === 0) {
    return {
      productId,
      productName: product.name,
      branchId,
      branchName,
      horizonDays: clampedHorizon,
      selectedModel: 'none',
      modelLabel: 'No Historical Data Available',
      dataStatus: 'insufficient',
      warning:
        'No historical operations data found for this selection. Upload sales/demand history to enable forecasting.',
      metrics: { mae: null, rmse: null, mape: null, r2: null, testPoints: 0 },
      history: [],
      forecast: [],
      totalPredictedDemand: 0,
      avgDailyPredicted: 0,
    };
  }

  if (rows.length < 5) {
    const avg = Math.max(0, Math.round(rows.reduce((s, r) => s + r.demand, 0) / rows.length));
    const lastDate = rows[rows.length - 1].date;
    const forecast: ForecastPoint[] = Array.from({ length: clampedHorizon }, (_, idx) => ({
      date: addDays(lastDate, idx + 1),
      predicted: avg,
      lower: Math.max(0, Math.round(avg * 0.6)),
      upper: Math.round(avg * 1.4),
    }));
    return {
      productId,
      productName: product.name,
      branchId,
      branchName,
      horizonDays: clampedHorizon,
      selectedModel: 'baseline_mean',
      modelLabel: 'Baseline Average (Low Data Mode)',
      dataStatus: 'insufficient',
      warning: `Only ${rows.length} historical data point(s) available. At least 10 days of history are required for trend/seasonality modeling and holdout accuracy testing.`,
      metrics: { mae: null, rmse: null, mape: null, r2: null, testPoints: 0 },
      history: rows,
      forecast,
      totalPredictedDemand: forecast.reduce((s, p) => s + p.predicted, 0),
      avgDailyPredicted: avg,
    };
  }

  const candidates: Exclude<ForecastModelType, 'auto'>[] =
    requestedModel === 'auto'
      ? ['linear_seasonal', 'holt_smoothing', 'weighted_ma']
      : [requestedModel];

  let chosenModel: Exclude<ForecastModelType, 'auto'> = candidates[0];
  let bestMetrics: ModelMetrics = { mae: null, rmse: null, mape: null, r2: null, testPoints: 0 };
  let dataStatus: 'sufficient' | 'limited' = 'sufficient';
  let warning: string | null = null;

  if (rows.length >= 10) {
    const splitIdx = Math.max(6, Math.floor(rows.length * 0.8));
    const train = rows.slice(0, splitIdx);
    const test = rows.slice(splitIdx);
    const actuals = test.map((t) => t.demand);

    let bestRmse = Infinity;
    for (const candidate of candidates) {
      const { preds } = runModel(candidate, train, test.length);
      const metrics = computeMetrics(actuals, preds);
      if (metrics.rmse !== null && metrics.rmse < bestRmse) {
        bestRmse = metrics.rmse;
        chosenModel = candidate;
        bestMetrics = metrics;
      }
    }
  } else {
    dataStatus = 'limited';
    warning = `Only ${rows.length} days of history available. Predictions are generated, but holdout accuracy testing requires at least 10 days of data.`;
  }

  const finalFit = runModel(chosenModel, rows, clampedHorizon);
  const lastDate = rows[rows.length - 1].date;
  const forecast: ForecastPoint[] = finalFit.preds.map((val, idx) => {
    const margin = Math.round(1.96 * finalFit.residualStd * Math.sqrt(1 + idx * 0.04));
    return {
      date: addDays(lastDate, idx + 1),
      predicted: val,
      lower: Math.max(0, val - margin),
      upper: val + margin,
    };
  });

  const totalPredictedDemand = forecast.reduce((sum, p) => sum + p.predicted, 0);
  const avgDailyPredicted = Math.round((totalPredictedDemand / clampedHorizon) * 10) / 10;

  return {
    productId,
    productName: product.name,
    branchId,
    branchName,
    horizonDays: clampedHorizon,
    selectedModel: chosenModel,
    modelLabel: MODEL_LABELS[chosenModel],
    dataStatus,
    warning,
    metrics: bestMetrics,
    history: rows,
    forecast,
    totalPredictedDemand,
    avgDailyPredicted,
  };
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
  model: Exclude<ForecastModelType, 'auto'>;
  modelLabel: string;
  isBest: boolean;
  metrics: ModelMetrics;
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
  bestModel: Exclude<ForecastModelType, 'auto'> | 'none';
  bestModelLabel: string;
  dataStatus: 'sufficient' | 'insufficient';
  warning: string | null;
  models: ModelAccuracySummary[];
}

export function evaluateForecastAccuracy(
  productId: number,
  branchId: number | null
): ForecastAccuracyResult {
  const product = db.prepare('SELECT id, name FROM products WHERE id = ?').get(productId) as
    | { id: number; name: string }
    | undefined;
  if (!product) {
    throw new Error('Selected product was not found.');
  }

  let branchName = 'All Branches (Aggregated)';
  if (branchId !== null) {
    const branch = db.prepare('SELECT id, name FROM branches WHERE id = ?').get(branchId) as
      | { id: number; name: string }
      | undefined;
    if (!branch) {
      throw new Error('Selected branch was not found.');
    }
    branchName = branch.name;
  }

  const rows = (
    branchId !== null
      ? db
          .prepare(
            `SELECT record_date as date,
                    SUM(demand_qty) as demand,
                    SUM(sales_qty) as sales,
                    SUM(production_qty) as production
             FROM operations_records
             WHERE product_id = ? AND branch_id = ?
             GROUP BY record_date
             ORDER BY record_date ASC`
          )
          .all(productId, branchId)
      : db
          .prepare(
            `SELECT record_date as date,
                    SUM(demand_qty) as demand,
                    SUM(sales_qty) as sales,
                    SUM(production_qty) as production
             FROM operations_records
             WHERE product_id = ?
             GROUP BY record_date
             ORDER BY record_date ASC`
          )
          .all(productId)
  ) as HistoricalPoint[];

  if (rows.length < 10) {
    return {
      productId,
      productName: product.name,
      branchId,
      branchName,
      totalHistoricalDays: rows.length,
      trainDays: rows.length,
      testDays: 0,
      bestModel: 'none',
      bestModelLabel: 'Insufficient Holdout Data',
      dataStatus: 'insufficient',
      warning: `At least 10 historical days are needed to run out-of-sample forecast accuracy evaluation (currently ${rows.length} day(s)).`,
      models: [],
    };
  }

  const splitIdx = Math.max(6, Math.floor(rows.length * 0.8));
  const train = rows.slice(0, splitIdx);
  const test = rows.slice(splitIdx);
  const actuals = test.map((t) => t.demand);

  const candidateModels: Exclude<ForecastModelType, 'auto'>[] = [
    'linear_seasonal',
    'holt_smoothing',
    'weighted_ma',
  ];

  let bestModel: Exclude<ForecastModelType, 'auto'> = candidateModels[0];
  let bestRmse = Infinity;

  const evaluated = candidateModels.map((model) => {
    const { preds } = runModel(model, train, test.length);
    const metrics = computeMetrics(actuals, preds);
    if (metrics.rmse !== null && metrics.rmse < bestRmse) {
      bestRmse = metrics.rmse;
      bestModel = model;
    }

    const points: AccuracyComparisonPoint[] = test.map((row, idx) => {
      const forecastedDemand = preds[idx] ?? 0;
      const error = row.demand - forecastedDemand;
      const absError = Math.abs(error);
      const pctError =
        row.demand > 0 ? Math.round((absError / row.demand) * 1000) / 10 : null;
      return {
        date: row.date,
        actualDemand: row.demand,
        forecastedDemand,
        error,
        absError,
        pctError,
      };
    });

    const accuracyPct =
      metrics.mape !== null ? Math.max(0, Math.round((100 - metrics.mape) * 100) / 100) : null;

    return {
      model,
      modelLabel: MODEL_LABELS[model],
      isBest: false,
      metrics,
      accuracyPct,
      points,
    };
  });

  const models: ModelAccuracySummary[] = evaluated.map((m) => ({
    ...m,
    isBest: m.model === bestModel,
  }));

  return {
    productId,
    productName: product.name,
    branchId,
    branchName,
    totalHistoricalDays: rows.length,
    trainDays: train.length,
    testDays: test.length,
    bestModel,
    bestModelLabel: MODEL_LABELS[bestModel],
    dataStatus: 'sufficient',
    warning: null,
    models,
  };
}
