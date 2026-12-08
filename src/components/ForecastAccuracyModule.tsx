import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Gauge } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../api.ts';
import type {
  AuthUser,
  Branch,
  ForecastAccuracyResult,
  ModelAccuracySummary,
  Product,
} from '../types.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { IndustrialLoader } from './IndustrialLoader.tsx';

interface ForecastAccuracyModuleProps {
  products: Product[];
  branches: Branch[];
  user: AuthUser;
}

export function ForecastAccuracyModule({
  products,
  branches,
  user,
}: ForecastAccuracyModuleProps) {
  const [productId, setProductId] = useState<number>(products[0]?.id ?? 0);
  const [branchId, setBranchId] = useState<string>(
    user.role === 'branch_manager' && user.branch_id ? String(user.branch_id) : 'all'
  );
  const [selectedModel, setSelectedModel] = useState<string>('best');
  const [data, setData] = useState<ForecastAccuracyResult | null>(null);
  const [loading, setLoading] = useState(false);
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
    apiFetch<ForecastAccuracyResult>(
      `/api/intelligence/accuracy?productId=${productId}&branchId=${branchId}`
    )
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Accuracy check failed.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId, branchId]);

  if (products.length === 0) {
    return (
      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-8 text-center text-sm text-[#556B60]">
        Upload historical operations records to evaluate forecast accuracy.
      </div>
    );
  }

  const activeModelSummary: ModelAccuracySummary | null =
    data?.models.find((m) =>
      selectedModel === 'best' ? m.isBest : m.model === selectedModel
    ) ??
    data?.models[0] ??
    null;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#24342D] via-[#2E4139] to-[#34483F] text-white rounded-2xl p-6 shadow-md border border-[#34483F] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#B8CDBB] uppercase tracking-wider">
            <Gauge className="w-4 h-4" />
            <span>Forecast Accuracy Monitor</span>
          </div>
          <h2 className="text-xl font-bold mt-1 text-[#F7F5EF]">
            Historical Forecasted vs. Actual Demand Verification
          </h2>
          <p className="text-xs text-[#DFECF3]/85 mt-1 max-w-2xl">
            Tests every forecasting algorithm against the out-of-sample 20% historical holdout window
            and reports real MAE, RMSE, MAPE, R², and point-by-point forecast errors.
          </p>
        </div>

        {data?.dataStatus === 'sufficient' && (
          <div className="bg-white/10 border border-[#B8CDBB]/30 rounded-xl px-4 py-2.5 text-right">
            <div className="text-[11px] text-[#DFECF3]">Holdout Split</div>
            <div className="text-sm font-bold font-mono tabular-nums text-white">
              {data.trainDays}d Train / {data.testDays}d Test
            </div>
          </div>
        )}
      </div>

      {/* Selectors */}
      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-5 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-4">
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
            className="w-full px-3 py-2.5 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F] disabled:bg-[#E8F0E8]/60"
          >
            {user.role !== 'branch_manager' && <option value="all">All Branches (Aggregated)</option>}
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#556B60] mb-1.5">Model Curve Displayed</label>
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="w-full px-3 py-2.5 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F]"
          >
            <option value="best">Best Holdout Model ({data?.bestModelLabel ?? 'Auto'})</option>
            <option value="linear_seasonal">Linear Regression + Seasonality</option>
            <option value="holt_smoothing">Holt&apos;s Double Exponential Smoothing</option>
            <option value="weighted_ma">14-Day Weighted Moving Average</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">{error}</div>
      )}

      {data?.warning && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
          {data.warning}
        </div>
      )}

      {loading && !data ? (
        <IndustrialLoader
          title="Evaluating Historical Holdout Accuracy"
          subtitle="Running 80/20 out-of-sample cross-check across Linear Seasonal, Holt Smoothing, and Weighted MA..."
        />
      ) : activeModelSummary && (
        <>
          {/* Accuracy KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="tf-card bg-gradient-to-br from-[#E8F0E8] to-[#FFFFFF] border border-[#B8CDBB] rounded-2xl p-4">
              <div className="text-xs font-medium text-[#34483F]">Forecast Accuracy</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#25352E] mt-1.5">
                {activeModelSummary.accuracyPct !== null ? (
                  <AnimatedNumber value={activeModelSummary.accuracyPct} decimals={2} suffix="%" />
                ) : (
                  'N/A'
                )}
              </div>
              <div className="text-[11px] text-[#556B60] mt-1">100% − MAPE</div>
            </div>

            <div className="tf-card bg-white border border-[#B8CDBB]/65 rounded-2xl p-4">
              <div className="text-xs font-medium text-[#556B60]">MAE (Units/Day)</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#34483F] mt-1.5">
                {activeModelSummary.metrics.mae ?? '—'}
              </div>
              <div className="text-[11px] text-[#556B60] mt-1">Mean Absolute Error</div>
            </div>

            <div className="tf-card bg-white border border-[#B8CDBB]/65 rounded-2xl p-4">
              <div className="text-xs font-medium text-[#556B60]">RMSE</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#34483F] mt-1.5">
                {activeModelSummary.metrics.rmse ?? '—'}
              </div>
              <div className="text-[11px] text-[#556B60] mt-1">Root Mean Sq. Error</div>
            </div>

            <div className="tf-card bg-[#DFECF3]/55 border border-[#B8CDBB]/70 rounded-2xl p-4">
              <div className="text-xs font-medium text-[#556B60]">MAPE</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#34483F] mt-1.5">
                {activeModelSummary.metrics.mape !== null
                  ? `${activeModelSummary.metrics.mape}%`
                  : '—'}
              </div>
              <div className="text-[11px] text-[#556B60] mt-1">Mean Abs. % Error</div>
            </div>

            <div className="tf-card bg-white border border-[#B8CDBB]/65 rounded-2xl p-4">
              <div className="text-xs font-medium text-[#556B60]">R² Goodness of Fit</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#34483F] mt-1.5">
                {activeModelSummary.metrics.r2 ?? '—'}
              </div>
              <div className="text-[11px] text-[#556B60] mt-1">Holdout Variance Fit</div>
            </div>
          </div>

          {/* Charts: Actual vs Forecasted + Daily Error */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-5 shadow-xs">
              <h3 className="text-sm font-bold text-[#34483F]">
                Actual vs. Forecasted Demand (Holdout Window)
              </h3>
              <p className="text-xs text-[#556B60] mt-0.5 mb-4">
                Model: {activeModelSummary.modelLabel}
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={activeModelSummary.points}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2EAE2" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#556B60' }} minTickGap={18} />
                    <YAxis tick={{ fontSize: 11, fill: '#556B60' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#25352E',
                        color: '#F7F5EF',
                        borderRadius: '12px',
                        borderColor: '#486256',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line
                      type="monotone"
                      dataKey="actualDemand"
                      name="Actual Demand"
                      stroke="#34483F"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="forecastedDemand"
                      name="Forecasted Demand"
                      stroke="#4E7D96"
                      strokeWidth={2.5}
                      strokeDasharray="5 4"
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-5 shadow-xs">
              <h3 className="text-sm font-bold text-[#34483F]">
                Forecast Error Residual (Actual − Forecast)
              </h3>
              <p className="text-xs text-[#556B60] mt-0.5 mb-4">
                Positive values mean actual demand exceeded the forecast; negative means over-forecast
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeModelSummary.points}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2EAE2" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#556B60' }} minTickGap={18} />
                    <YAxis tick={{ fontSize: 11, fill: '#556B60' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#25352E',
                        color: '#F7F5EF',
                        borderRadius: '12px',
                        borderColor: '#486256',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="error"
                      name="Daily Error (Units)"
                      fill="#6D9478"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Model Benchmark Comparison Table */}
          <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-[#B8CDBB]/50 bg-[#E8F0E8]/60">
              <h3 className="text-sm font-bold text-[#34483F]">
                Model Accuracy Benchmark Comparison
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#F7F5EF] border-b border-[#B8CDBB]/60 text-xs font-medium text-[#556B60]">
                  <tr>
                    <th className="py-3 px-4">Algorithm</th>
                    <th className="py-3 px-4 text-right">Accuracy %</th>
                    <th className="py-3 px-4 text-right">MAE</th>
                    <th className="py-3 px-4 text-right">RMSE</th>
                    <th className="py-3 px-4 text-right">MAPE %</th>
                    <th className="py-3 px-4 text-right">R²</th>
                    <th className="py-3 px-4">Selection Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8F0E8] text-sm">
                  {data?.models.map((m) => (
                    <tr
                      key={m.model}
                      className={m.isBest ? 'bg-[#E8F0E8]/55' : 'hover:bg-[#DFECF3]/30'}
                    >
                      <td className="py-3 px-4 font-semibold text-[#34483F]">{m.modelLabel}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#34483F]">
                        {m.accuracyPct !== null ? `${m.accuracyPct}%` : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">{m.metrics.mae ?? '—'}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">{m.metrics.rmse ?? '—'}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">
                        {m.metrics.mape !== null ? `${m.metrics.mape}%` : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">{m.metrics.r2 ?? '—'}</td>
                      <td className="py-3 px-4">
                        {m.isBest ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-[#34483F] text-white">
                            <Award className="w-3.5 h-3.5" />
                            Lowest RMSE (Best)
                          </span>
                        ) : (
                          <span className="text-xs text-[#556B60]">Benchmark Candidate</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Historical Point-by-Point Error Table */}
          <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-[#B8CDBB]/50 flex items-center justify-between bg-[#DFECF3]/55">
              <h3 className="text-sm font-bold text-[#34483F]">
                Holdout Historical Comparison ({activeModelSummary.points.length} Days)
              </h3>
              <span className="inline-flex items-center gap-1 text-xs text-[#34483F] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Out-of-sample verified
              </span>
            </div>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-[#F7F5EF] border-b border-[#B8CDBB]/60 text-xs font-medium text-[#556B60]">
                  <tr>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4 text-right">Actual Demand</th>
                    <th className="py-2.5 px-4 text-right">Forecasted Demand</th>
                    <th className="py-2.5 px-4 text-right">Error (Actual − Forecast)</th>
                    <th className="py-2.5 px-4 text-right">Abs Error</th>
                    <th className="py-2.5 px-4 text-right">Error %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8F0E8] text-sm">
                  {activeModelSummary.points.map((pt) => (
                    <tr key={pt.date} className="hover:bg-[#DFECF3]/30">
                      <td className="py-2.5 px-4 font-mono text-xs text-[#556B60]">{pt.date}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#34483F]">{pt.actualDemand.toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#4E7D96]">
                        {pt.forecastedDemand.toLocaleString()}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                          pt.error >= 0 ? 'text-[#34483F]' : 'text-amber-700'
                        }`}
                      >
                        {pt.error > 0 ? `+${pt.error}` : pt.error}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#34483F]">{pt.absError}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#556B60]">
                        {pt.pctError !== null ? `${pt.pctError}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
