import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  FlaskConical,
  RotateCcw,
  Sliders,
} from 'lucide-react';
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
  Product,
  WhatIfSimulationResponse,
} from '../types.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { IndustrialLoader } from './IndustrialLoader.tsx';
import { InfoTooltip } from './InfoTooltip.tsx';

interface WhatIfSimulatorModuleProps {
  products: Product[];
  branches: Branch[];
  user: AuthUser;
}

const DEMAND_PRESETS = [
  { label: '-20% Slowdown', value: -20 },
  { label: '0% Baseline', value: 0 },
  { label: '+15% Seasonal Rise', value: 15 },
  { label: '+35% Promo Spike', value: 35 },
  { label: '+60% Surge Stress Test', value: 60 },
];

export function WhatIfSimulatorModule({
  products,
  branches,
  user,
}: WhatIfSimulatorModuleProps) {
  const [productId, setProductId] = useState<number>(products[0]?.id ?? 0);
  const [branchId, setBranchId] = useState<string>(
    user.role === 'branch_manager' && user.branch_id ? String(user.branch_id) : 'all'
  );
  const [horizonDays, setHorizonDays] = useState<number>(30);
  const [demandChangePct, setDemandChangePct] = useState<number>(20);
  const [safetyStockPct, setSafetyStockPct] = useState<number>(0);
  const [result, setResult] = useState<WhatIfSimulationResponse | null>(null);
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

    apiFetch<WhatIfSimulationResponse>('/api/intelligence/what-if', {
      method: 'POST',
      body: JSON.stringify({
        productId,
        branchId,
        horizonDays,
        demandChangePct,
        safetyStockPct,
      }),
    })
      .then((res) => {
        if (active) setResult(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Simulation failed.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [productId, branchId, horizonDays, demandChangePct, safetyStockPct]);

  if (products.length === 0) {
    return (
      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-8 text-center text-sm text-[#556B60]">
        No products available yet. Upload operations data or restore Demo Data to run simulations.
      </div>
    );
  }

  function formatDelta(val: number, suffix = '') {
    if (val === 0) return `0${suffix}`;
    return `${val > 0 ? '+' : ''}${val.toLocaleString()}${suffix}`;
  }

  return (
    <div className="space-y-6">
      {/* Banner clearly identifying Simulation Sandbox */}
      <div className="bg-gradient-to-r from-[#24342D] via-[#2E4139] to-[#34483F] text-white rounded-2xl p-6 shadow-md border border-[#34483F] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#E8F0E8]/15 border border-[#B8CDBB]/40 text-[#E8F0E8] text-xs font-semibold">
            <FlaskConical className="w-3.5 h-3.5" />
            <span>Interactive Sandbox · Simulated Results (Does Not Modify Saved Data)</span>
          </div>
          <h2 className="text-xl font-bold mt-2 text-[#F7F5EF]">Demand &amp; Production What-if Simulator</h2>
          <p className="text-xs text-[#DFECF3]/85 mt-1 max-w-2xl">
            Adjust expected demand and safety buffer percentages to preview how production targets,
            projected stock levels, and branch storage capacity respond before changing real factory schedules.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setDemandChangePct(20);
            setSafetyStockPct(0);
            setHorizonDays(30);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#F7F5EF] bg-white/10 hover:bg-white/20 border border-[#B8CDBB]/30 rounded-xl cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Scenario</span>
        </button>
      </div>

      {/* Controls Panel */}
      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-5 shadow-xs space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
              {user.role !== 'branch_manager' && <option value="all">All Branches (Network-Wide)</option>}
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#556B60] mb-1.5">Simulation Horizon</label>
            <div className="flex items-center gap-1 p-1 bg-[#E8F0E8] rounded-xl border border-[#B8CDBB]/50">
              {[14, 30, 60].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setHorizonDays(d)}
                  className={`flex-1 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-all ${
                    horizonDays === d
                      ? 'bg-[#34483F] text-white shadow-xs'
                      : 'text-[#34483F] hover:bg-white/70'
                  }`}
                >
                  {d} Days
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-[#E8F0E8]">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#34483F]">
                <Sliders className="w-3.5 h-3.5 text-[#34483F]" />
                <span>Expected Demand Adjustment</span>
              </label>
              <span
                className={`text-sm font-bold font-mono tabular-nums ${
                  demandChangePct > 0
                    ? 'text-[#34483F]'
                    : demandChangePct < 0
                      ? 'text-[#4E7D96]'
                      : 'text-[#556B60]'
                }`}
              >
                {demandChangePct > 0 ? `+${demandChangePct}%` : `${demandChangePct}%`}
              </span>
            </div>
            <input
              type="range"
              min={-50}
              max={100}
              step={5}
              value={demandChangePct}
              onChange={(e) => setDemandChangePct(Number(e.target.value))}
              className="w-full accent-[#34483F] cursor-pointer"
            />
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              {DEMAND_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setDemandChangePct(preset.value)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer border transition-colors ${
                    demandChangePct === preset.value
                      ? 'bg-[#34483F] text-white border-[#34483F]'
                      : 'bg-[#F7F5EF] text-[#34483F] border-[#B8CDBB] hover:bg-[#E8F0E8]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#34483F]">
                <Sliders className="w-3.5 h-3.5 text-[#4E7D96]" />
                <span>Safety Stock Buffer Adjustment</span>
              </label>
              <span className="text-sm font-bold font-mono tabular-nums text-[#34483F]">
                {safetyStockPct > 0 ? `+${safetyStockPct}%` : `${safetyStockPct}%`}
              </span>
            </div>
            <input
              type="range"
              min={-40}
              max={60}
              step={5}
              value={safetyStockPct}
              onChange={(e) => setSafetyStockPct(Number(e.target.value))}
              className="w-full accent-[#4E7D96] cursor-pointer"
            />
            <p className="text-[11px] text-[#556B60] mt-2">
              Models higher or lower safety buffer policies alongside demand shifts ({result?.modelUsed ?? 'Auto Forecast'}).
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">{error}</div>
      )}

      {loading && !result && (
        <IndustrialLoader
          title="Running Scenario Simulation"
          subtitle="Recomputing production requirements, projected inventory, and warehouse storage load..."
        />
      )}

      {result && (
        <>
          {result.simulated.capacityConstrained && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Simulated Capacity Bottleneck:</span> Uncapped production requirement is{' '}
                <span className="font-mono font-semibold">{result.simulated.uncappedRecommendedProduction.toLocaleString()}</span> units,
                which exceeds remaining storage by{' '}
                <span className="font-mono font-semibold">{result.simulated.unmetCapacityGap.toLocaleString()}</span> units.
                Consider staged batches or inter-branch distribution.
              </div>
            </div>
          )}

          {/* Baseline vs Simulated Comparison Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="tf-card tf-glass border border-[#B8CDBB]/70 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <span className="text-xs font-medium text-[#556B60]">Forecasted Demand ({result.horizonDays}d)</span>
                  <InfoTooltip text="Simulated demand after applying your percentage scenario shift." />
                </div>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-[#DFECF3] text-[#34483F] border border-[#B8CDBB]/60">
                  Simulated Results
                </span>
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#34483F] mt-2">
                <AnimatedNumber value={result.simulated.predictedDemand} />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs text-[#556B60]">
                <span>Baseline: {result.baseline.predictedDemand.toLocaleString()}</span>
                <span className="font-mono font-semibold text-[#34483F]">
                  {formatDelta(result.deltas.demandUnits)}
                </span>
              </div>
            </div>

            <div className="tf-card tf-glass-sage border border-[#B8CDBB]/70 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#556B60]">Production Requirement</span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-white text-[#34483F] border border-[#B8CDBB]/60">
                  Simulated Results
                </span>
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#34483F] mt-2">
                <AnimatedNumber value={result.simulated.recommendedProduction} />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs text-[#556B60]">
                <span>Baseline: {result.baseline.recommendedProduction.toLocaleString()}</span>
                <span className="font-mono font-semibold text-[#34483F]">
                  {formatDelta(result.deltas.productionUnits)}
                </span>
              </div>
            </div>

            <div className="tf-card tf-glass border border-[#B8CDBB]/70 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#556B60]">Projected Inventory Level</span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-[#DFECF3] text-[#34483F] border border-[#B8CDBB]/60">
                  Simulated Results
                </span>
              </div>
              <div
                className={`text-2xl font-bold font-mono tabular-nums mt-2 ${
                  result.simulated.projectedEndingStock < result.simulated.safetyStock
                    ? 'text-rose-700'
                    : 'text-[#34483F]'
                }`}
              >
                <AnimatedNumber value={result.simulated.projectedEndingStock} />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs text-[#556B60]">
                <span>Safety: {result.simulated.safetyStock.toLocaleString()}</span>
                <span className="font-mono font-semibold text-[#4E7D96]">
                  {formatDelta(result.deltas.endingStockUnits)}
                </span>
              </div>
            </div>

            <div className="tf-card bg-[#DFECF3]/60 border border-[#B8CDBB]/70 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#556B60]">Shortage / Excess Impact</span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-white text-[#34483F] border border-[#B8CDBB]/60">
                  Simulated Results
                </span>
              </div>
              {(() => {
                const potentialShortage = Math.max(
                  result.simulated.unmetCapacityGap,
                  result.simulated.safetyStock - result.simulated.projectedEndingStock
                );
                const excessStock = Math.max(
                  0,
                  result.simulated.availableStock -
                    (result.simulated.predictedDemand +
                      result.simulated.pendingOrders +
                      result.simulated.safetyStock)
                );
                return (
                  <>
                    <div className="text-lg font-bold font-mono tabular-nums text-[#34483F] mt-2">
                      {potentialShortage > 0
                        ? `${potentialShortage.toLocaleString()} shortage`
                        : excessStock > 0
                          ? `${excessStock.toLocaleString()} excess`
                          : 'Balanced'}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs">
                      <span className="text-[#556B60]">Storage: {result.simulated.storageUtilizationPct}%</span>
                      <span
                        className={`px-2 py-0.5 rounded-md font-semibold text-[11px] ${
                          result.simulated.status === 'Shortage Risk'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : result.simulated.status === 'Overproduction'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-[#E8F0E8] text-[#34483F] border border-[#B8CDBB]'
                        }`}
                      >
                        {result.simulated.status}
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>

          {/* Comparison Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-[#34483F]">
                    Baseline vs. Simulated Daily Demand
                  </h3>
                  <p className="text-xs text-[#556B60] mt-0.5">
                    {result.productName} · {result.branchName}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#E8F0E8] text-[#34483F] border border-[#B8CDBB]">
                  Simulated Trajectory
                </span>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={result.timeSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2EAE2" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#556B60' }} minTickGap={22} />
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
                      dataKey="baselineDemand"
                      name="Baseline Demand"
                      stroke="#34483F"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="simulatedDemand"
                      name="Simulated Demand"
                      stroke="#4E7D96"
                      strokeWidth={2.5}
                      strokeDasharray="5 4"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-[#34483F]">
                    Branch Production Impact Comparison
                  </h3>
                  <p className="text-xs text-[#556B60] mt-0.5">
                    Baseline vs. Simulated Required Production by Branch
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#DFECF3] text-[#34483F] border border-[#B8CDBB]">
                  Simulated Results
                </span>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={result.branchImpacts}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2EAE2" />
                    <XAxis dataKey="branchName" tick={{ fontSize: 11, fill: '#556B60' }} />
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
                      dataKey="baselineProduction"
                      name="Baseline Production"
                      fill="#6D9478"
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="simulatedProduction"
                      name="Simulated Production"
                      fill="#34483F"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Branch Impact Table */}
          <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-[#B8CDBB]/50 flex items-center justify-between bg-[#E8F0E8]/60">
              <h3 className="text-sm font-bold text-[#34483F]">
                Simulated Branch Impact Breakdown ({loading ? 'Updating...' : `${result.branchImpacts.length} Branches`})
              </h3>
              <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-white text-[#34483F] border border-[#B8CDBB]">
                Simulated Results
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#F7F5EF] border-b border-[#B8CDBB]/60 text-xs font-medium text-[#556B60]">
                  <tr>
                    <th className="py-3 px-4">Branch</th>
                    <th className="py-3 px-4 text-right">Current Stock</th>
                    <th className="py-3 px-4 text-right">Baseline Demand</th>
                    <th className="py-3 px-4 text-right">Simulated Demand</th>
                    <th className="py-3 px-4 text-right">Baseline Prod.</th>
                    <th className="py-3 px-4 text-right">Simulated Prod.</th>
                    <th className="py-3 px-4 text-right">Proj. Storage %</th>
                    <th className="py-3 px-4">Simulated Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8F0E8] text-sm">
                  {result.branchImpacts.map((b) => (
                    <tr key={b.branchId} className="hover:bg-[#DFECF3]/30">
                      <td className="py-3 px-4 font-semibold text-[#34483F]">{b.branchName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">{b.availableStock.toLocaleString()}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#556B60]">{b.baselineDemand.toLocaleString()}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#34483F]">
                        {b.simulatedDemand.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#556B60]">{b.baselineProduction.toLocaleString()}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#4E7D96]">
                        {b.simulatedProduction.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">{b.projectedUtilizationPct}%</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold ${
                            b.status === 'Shortage Risk'
                              ? 'bg-rose-50 text-rose-800 border border-rose-200'
                              : b.status === 'Overproduction'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-[#E8F0E8] text-[#34483F] border border-[#B8CDBB]'
                          }`}
                        >
                          {b.status}
                        </span>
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
