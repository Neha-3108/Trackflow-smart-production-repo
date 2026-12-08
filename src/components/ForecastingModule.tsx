import { useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, Cpu, Info, Target, TrendingUp } from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../api.ts';
import type { AuthUser, Branch, ForecastResponse, Product } from '../types.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { IndustrialLoader } from './IndustrialLoader.tsx';
import { InfoTooltip } from './InfoTooltip.tsx';

interface ForecastingModuleProps {
  products: Product[];
  branches: Branch[];
  user: AuthUser;
}

export function ForecastingModule({ products, branches, user }: ForecastingModuleProps) {
  const [productId, setProductId] = useState<number>(products[0]?.id ?? 0);
  const [branchId, setBranchId] = useState<string>(
    user.role === 'branch_manager' && user.branch_id ? String(user.branch_id) : 'all'
  );
  const [horizon, setHorizon] = useState<number>(30);
  const [model, setModel] = useState<string>('auto');
  const [result, setResult] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!productId && products.length > 0) {
      setProductId(products[0].id);
    }
  }, [products, productId]);

  useEffect(() => {
    if (!productId) return;
    let active = true;
    setLoading(true);
    setError(null);
    apiFetch<ForecastResponse>(
      `/api/forecast?productId=${productId}&branchId=${branchId}&horizon=${horizon}&model=${model}`
    )
      .then((res) => {
        if (active) setResult(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Forecast request failed.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId, branchId, horizon, model]);

  const chartData = useMemo(() => {
    if (!result) return [];
    const histTail = result.history.slice(-60);
    const merged: {
      date: string;
      actualDemand?: number;
      actualSales?: number;
      predictedDemand?: number;
      confidenceRange?: [number, number];
    }[] = histTail.map((h) => ({
      date: h.date,
      actualDemand: h.demand,
      actualSales: h.sales,
    }));

    if (histTail.length > 0 && result.forecast.length > 0) {
      const bridge = histTail[histTail.length - 1];
      merged[merged.length - 1] = {
        ...merged[merged.length - 1],
        predictedDemand: bridge.demand,
      };
    }

    for (const f of result.forecast) {
      merged.push({
        date: f.date,
        predictedDemand: f.predicted,
        confidenceRange: [f.lower, f.upper],
      });
    }
    return merged;
  }, [result]);

  if (products.length === 0) {
    return (
      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-8 text-center text-sm text-[#556B60]">
        No products available yet. Upload an operations dataset to begin demand forecasting.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div data-tour="forecasting-controls" className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-5 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#556B60] mb-1.5">Product</label>
            <select
              value={productId}
              onChange={(e) => setProductId(Number(e.target.value))}
              className="w-full px-3 py-2.5 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F]"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} · {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#556B60] mb-1.5">Branch Scope</label>
            <select
              value={branchId}
              disabled={user.role === 'branch_manager'}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl disabled:bg-[#E8F0E8]/60 focus:outline-none focus:ring-2 focus:ring-[#34483F]"
            >
              {user.role !== 'branch_manager' && <option value="all">All Branches (Combined)</option>}
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#556B60] mb-1.5">Forecast Horizon</label>
            <select
              value={horizon}
              onChange={(e) => setHorizon(Number(e.target.value))}
              className="w-full px-3 py-2.5 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F]"
            >
              <option value={7}>Next 7 Days</option>
              <option value={14}>Next 14 Days</option>
              <option value={30}>Next 30 Days</option>
              <option value={60}>Next 60 Days</option>
              <option value={90}>Next 90 Days</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#556B60] mb-1.5">Forecasting Algorithm</label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full px-3 py-2.5 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F]"
            >
              <option value="auto">Auto-Select Best (Lowest RMSE)</option>
              <option value="linear_seasonal">Linear Regression + Seasonality</option>
              <option value="holt_smoothing">Holt Double Exponential Smoothing</option>
              <option value="weighted_ma">14-Day Weighted Moving Average</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-sm text-rose-800">{error}</div>
      )}

      {result && (
        <>
          {result.warning && (
            <div className="flex items-start gap-2.5 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <span>{result.warning}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="tf-card tf-glass relative overflow-hidden border border-[#B8CDBB]/65 rounded-2xl p-5">
              <div className="absolute inset-x-0 top-0 h-1 bg-[#34483F]" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <span className="text-xs font-medium text-[#556B60]">Total Predicted Demand</span>
                  <InfoTooltip text="Sum of projected daily demand over the selected forecast horizon." />
                </div>
                <div className="w-8 h-8 rounded-xl bg-[#E8F0E8] text-[#34483F] flex items-center justify-center">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-[#34483F]">
                <AnimatedNumber value={result.totalPredictedDemand} />
              </div>
              <div className="mt-1 text-xs text-[#556B60]">
                Avg {result.avgDailyPredicted.toLocaleString()} units/day · {result.horizonDays}d horizon
              </div>
            </div>

            <div className="tf-card relative overflow-hidden bg-white border border-[#B8CDBB]/65 rounded-2xl p-5">
              <div className="absolute inset-x-0 top-0 h-1 bg-[#B8CDBB]" />
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#556B60]">Active Model</span>
                <div className="w-8 h-8 rounded-xl bg-[#DFECF3] text-[#34483F] flex items-center justify-center">
                  <Cpu className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2.5 text-sm font-semibold text-[#34483F] leading-snug">{result.modelLabel}</div>
              <div className="mt-1 text-xs text-[#556B60]">
                {result.history.length} historical data days analyzed
              </div>
            </div>

            <div className="tf-card relative overflow-hidden bg-[#E8F0E8]/55 border border-[#B8CDBB]/70 rounded-2xl p-5">
              <div className="absolute inset-x-0 top-0 h-1 bg-[#6D9478]" />
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#556B60]">Backtest Error (MAE / RMSE)</span>
                <div className="w-8 h-8 rounded-xl bg-white text-[#34483F] border border-[#B8CDBB]/50 flex items-center justify-center">
                  <Activity className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-[#34483F]">
                {result.metrics.mae !== null ? `${result.metrics.mae} / ${result.metrics.rmse}` : 'N/A'}
              </div>
              <div className="mt-1 text-xs text-[#556B60]">
                {result.metrics.testPoints > 0
                  ? `Evaluated on ${result.metrics.testPoints}-day holdout split`
                  : 'Requires >= 10 historical days'}
              </div>
            </div>

            <div className="tf-card relative overflow-hidden bg-[#DFECF3]/60 border border-[#B8CDBB]/70 rounded-2xl p-5">
              <div className="absolute inset-x-0 top-0 h-1 bg-[#4E7D96]" />
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#556B60]">Holdout Accuracy (MAPE / R²)</span>
                <div className="w-8 h-8 rounded-xl bg-white text-[#34483F] border border-[#B8CDBB]/50 flex items-center justify-center">
                  <Target className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-[#25352E]">
                {result.metrics.mape !== null ? `${result.metrics.mape}%` : 'N/A'}
                <span className="text-sm font-normal text-[#556B60] ml-2">
                  {result.metrics.r2 !== null ? `R² ${result.metrics.r2}` : ''}
                </span>
              </div>
              <div className="mt-1 text-xs text-[#556B60]">Lower MAPE indicates tighter forecast fit</div>
            </div>
          </div>

          <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-semibold text-[#34483F] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#34483F]" />
                  <span>
                    {result.productName} — {result.branchName}
                  </span>
                </h3>
                <p className="text-xs text-[#556B60]">
                  Solid Deep Forest line shows historical demand; dashed Mist-Steel line and shaded band show predicted demand (95% interval).
                </p>
              </div>
            </div>

            <div className="h-80">
              {loading ? (
                <IndustrialLoader
                  title="Computing Time-Series Demand Forecast"
                  subtitle="Testing Linear Regression, Holt Smoothing, and Weighted Moving Average on historical data..."
                />
              ) : chartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-[#556B60]">
                  No historical demand points available for this selection.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2EAE2" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: '#556B60' }}
                      tickFormatter={(v) => String(v).slice(5)}
                    />
                    <YAxis tick={{ fontSize: 11, fill: '#556B60' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#25352E',
                        color: '#F7F5EF',
                        border: '1px solid #486256',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Area
                      type="monotone"
                      dataKey="confidenceRange"
                      name="95% Prediction Band"
                      stroke="none"
                      fill="#4E7D96"
                      fillOpacity={0.18}
                    />
                    <Line
                      type="monotone"
                      dataKey="actualDemand"
                      name="Actual Demand (Historical)"
                      stroke="#34483F"
                      strokeWidth={2.5}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="actualSales"
                      name="Actual Sales (Historical)"
                      stroke="#6D9478"
                      strokeWidth={1.7}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="predictedDemand"
                      name="Predicted Demand (Future)"
                      stroke="#4E7D96"
                      strokeWidth={2.8}
                      strokeDasharray="6 4"
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="bg-[#DFECF3]/75 border border-[#B8CDBB] rounded-2xl p-4 flex items-start gap-2.5 text-xs text-[#34483F]">
            <Info className="w-4 h-4 text-[#34483F] shrink-0 mt-0.5" />
            <span>
              Validation Methodology: TrackFlow splits the available historical series into an 80% training window and a 20% out-of-sample holdout test window to measure real MAE, RMSE, and MAPE before projecting forward.
            </span>
          </div>
        </>
      )}
    </div>
  );
}
