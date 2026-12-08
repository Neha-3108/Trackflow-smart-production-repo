import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Building2,
  CheckCircle2,
  Gauge,
  Package,
  TrendingUp,
  Truck,
  Warehouse,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../api.ts';
import type { DashboardResponse, MetaResponse } from '../types.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { IndustrialLoader } from './IndustrialLoader.tsx';
import { InfoTooltip } from './InfoTooltip.tsx';
import { ProductionFlowPipeline } from './ProductionFlowPipeline.tsx';

interface DashboardModuleProps {
  onNavigate: (tab: string) => void;
  datasetInfo?: MetaResponse['datasetInfo'];
  isDemoSession?: boolean;
}

export function DashboardModule({ onNavigate, datasetInfo, isDemoSession }: DashboardModuleProps) {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<DashboardResponse>('/api/dashboard')
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <IndustrialLoader
          title="Synchronizing Multi-Branch Industrial Workspace"
          subtitle="Loading 30-day demand forecasts, plant production outputs, and warehouse utilization..."
        />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-sm text-red-800">
        {error || 'Dashboard metrics unavailable.'}
      </div>
    );
  }

  const { kpis, timeSeries, branchComparison, alerts } = data;

  const statCards = [
    {
      label: 'Total Products',
      numValue: kpis.totalProducts,
      decimals: 0,
      suffix: '',
      sub: 'Active SKU catalog',
      tooltip: 'Distinct manufacturing SKUs tracked across your factory network.',
      icon: Package,
      iconWrap: 'bg-[#E8F0E8] text-[#34483F] border border-[#B8CDBB]',
      topBar: 'from-[#B8CDBB] to-[#34483F]',
      valColor: 'text-[#34483F]',
    },
    {
      label: 'Total Branches',
      numValue: kpis.totalBranches,
      decimals: 0,
      suffix: '',
      sub: 'Connected manufacturing plants',
      tooltip: 'Active factories and assembly hubs reporting inventory and production.',
      icon: Building2,
      iconWrap: 'bg-[#DFECF3] text-[#34483F] border border-[#B8CDBB]',
      topBar: 'from-[#DFECF3] to-[#B8CDBB]',
      valColor: 'text-[#34483F]',
    },
    {
      label: 'Predicted Demand (30d)',
      numValue: kpis.totalPredictedDemand,
      decimals: 0,
      suffix: '',
      sub: 'ML-forecasted unit demand',
      tooltip: 'Projected next 30 days of unit demand computed from historical operations data.',
      icon: TrendingUp,
      iconWrap: 'bg-[#DFECF3] text-[#2B4B5C] border border-[#B8CDBB]',
      topBar: 'from-[#5B8296] to-[#34483F]',
      valColor: 'text-[#2B4B5C]',
    },
    {
      label: 'Actual Production (30d)',
      numValue: kpis.totalActualProduction,
      decimals: 0,
      suffix: '',
      sub: 'Units manufactured',
      tooltip: 'Total units manufactured across all plants during the trailing 30 days.',
      icon: Boxes,
      iconWrap: 'bg-[#E8F0E8] text-[#2F5241] border border-[#B8CDBB]',
      topBar: 'from-[#5F8D77] to-[#34483F]',
      valColor: 'text-[#2F5241]',
    },
    {
      label: 'Available Inventory',
      numValue: kpis.availableInventory,
      decimals: 0,
      suffix: '',
      sub: `of ${kpis.totalStorageCapacity.toLocaleString()} max capacity`,
      tooltip: 'Current on-hand stock across all branches compared to total storage capacity.',
      icon: Warehouse,
      iconWrap: 'bg-[#E8F0E8] text-[#34483F] border border-[#B8CDBB]',
      topBar: 'from-[#B8CDBB] to-[#5F8D77]',
      valColor: 'text-[#34483F]',
    },
    {
      label: 'Storage Utilization',
      numValue: kpis.storageUtilizationPct,
      decimals: 1,
      suffix: '%',
      sub: kpis.storageUtilizationPct > 85 ? 'Near storage threshold' : 'Healthy warehouse headroom',
      tooltip: 'Percentage of combined warehouse storage capacity currently occupied.',
      icon: Gauge,
      iconWrap: 'bg-[#DFECF3] text-[#34483F] border border-[#B8CDBB]',
      topBar: 'from-[#9BBACF] to-[#34483F]',
      valColor: kpis.storageUtilizationPct > 85 ? 'text-amber-800' : 'text-[#34483F]',
    },
    {
      label: 'Overproduction Alerts',
      numValue: kpis.overproductionAlertsCount,
      decimals: 0,
      suffix: '',
      sub: 'Excess output detected',
      tooltip: 'Branch-product pairs where output and stock exceed forecasted requirements.',
      icon: AlertTriangle,
      iconWrap: kpis.overproductionAlertsCount > 0 ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-[#E8F0E8] text-[#34483F] border border-[#B8CDBB]',
      topBar: kpis.overproductionAlertsCount > 0 ? 'from-amber-400 to-amber-600' : 'from-[#B8CDBB] to-[#34483F]',
      valColor: kpis.overproductionAlertsCount > 0 ? 'text-amber-800' : 'text-[#34483F]',
    },
    {
      label: 'Underproduction Alerts',
      numValue: kpis.underproductionAlertsCount,
      decimals: 0,
      suffix: '',
      sub: 'Shortage risk detected',
      tooltip: 'Branch-product pairs risking stockouts relative to forecasted demand and safety buffers.',
      icon: AlertTriangle,
      iconWrap: kpis.underproductionAlertsCount > 0 ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-[#E8F0E8] text-[#34483F] border border-[#B8CDBB]',
      topBar: kpis.underproductionAlertsCount > 0 ? 'from-rose-400 to-rose-600' : 'from-[#B8CDBB] to-[#34483F]',
      valColor: kpis.underproductionAlertsCount > 0 ? 'text-rose-800' : 'text-[#34483F]',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#24342D] via-[#34483F] to-[#3C5449] text-[#F7F5EF] p-6 sm:p-7 shadow-[0_14px_34px_-16px_rgba(37,53,46,0.45)] border border-[#24342D]">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="max-w-2xl">
            <div className="text-xs font-medium text-[#B8CDBB] mb-1.5">
              {isDemoSession ? 'Open Guest Preview · Demo Data Loaded' : 'Production Intelligence'}
              {datasetInfo ? ` · ${datasetInfo.demoRecords.toLocaleString()} Historical Records` : ''}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Multi-Branch Demand Forecasting &amp; Production Command Center
            </h1>
            <p className="text-sm text-[#E8F0E8]/90 mt-1.5 leading-relaxed">
              Monitor plant output, forecast 30-day SKU demand, balance surplus stock between factories, and prevent warehouse bottlenecks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={() => onNavigate('forecasting')}
              className="tf-btn inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#F7F5EF] text-[#34483F] hover:bg-[#E8F0E8] rounded-xl shadow-xs cursor-pointer whitespace-nowrap"
            >
              <TrendingUp className="w-3.5 h-3.5 text-[#34483F]" />
              <span>Run Demand Forecast</span>
            </button>
            <button
              onClick={() => onNavigate('what-if')}
              className="tf-btn inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#DFECF3] text-[#25352E] hover:bg-white rounded-xl shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Gauge className="w-3.5 h-3.5 text-[#34483F]" />
              <span>What-if Simulator</span>
            </button>
            <button
              onClick={() => onNavigate('distribution')}
              className="tf-btn inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#B8CDBB] hover:bg-[#E8F0E8] text-[#25352E] rounded-xl shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Smart Distribution</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Grid */}
      <div data-tour="dashboard-kpis" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="tf-card tf-glass relative overflow-hidden border border-[#B8CDBB]/60 rounded-2xl p-5"
            >
              <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${card.topBar}`} />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 min-w-0">
                  <span className="text-xs font-medium text-[#34483F]/75 truncate">{card.label}</span>
                  <InfoTooltip text={card.tooltip} label={`${card.label} details`} />
                </div>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${card.iconWrap}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className={`mt-3 text-2xl font-bold font-mono tabular-nums ${card.valColor}`}>
                <AnimatedNumber value={card.numValue} decimals={card.decimals} suffix={card.suffix} />
              </div>
              <div className="mt-1 text-xs text-[#34483F]/65">{card.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Interactive Industrial Production Flow Visualization */}
      <ProductionFlowPipeline kpis={kpis} onNavigate={onNavigate} />

      {/* Interactive Analytics Charts */}
      <div data-tour="dashboard-charts" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="tf-card tf-glass border border-[#B8CDBB]/60 rounded-2xl p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-semibold text-[#34483F]">30-Day Demand vs Actual Production</h3>
              <p className="text-xs text-[#34483F]/70">Aggregated daily units across active branches</p>
            </div>
            <button
              onClick={() => onNavigate('forecasting')}
              className="text-xs font-semibold text-[#34483F] hover:text-[#25352E] bg-[#E8F0E8] hover:bg-[#DFECF3] px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
            >
              <span>Open Forecast</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="tfDemandGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#34483F" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#34483F" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="tfProdGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#5B8296" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#5B8296" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8F0E8" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#34483F' }} tickFormatter={(v) => String(v).slice(5)} />
                <YAxis tick={{ fontSize: 11, fill: '#34483F' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#25352E',
                    color: '#F7F5EF',
                    border: '1px solid #B8CDBB',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#34483F' }} />
                <Area
                  type="monotone"
                  dataKey="demand"
                  name="Demand"
                  stroke="#34483F"
                  strokeWidth={2.5}
                  fill="url(#tfDemandGrad)"
                  animationDuration={650}
                />
                <Area
                  type="monotone"
                  dataKey="production"
                  name="Production"
                  stroke="#4E7D96"
                  strokeWidth={2.2}
                  fill="url(#tfProdGrad)"
                  animationDuration={750}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  name="Sales"
                  stroke="#6D9478"
                  strokeWidth={1.8}
                  fillOpacity={0}
                  animationDuration={850}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="tf-card tf-glass border border-[#B8CDBB]/60 rounded-2xl p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-semibold text-[#34483F]">Branch Stock vs Storage Capacity</h3>
              <p className="text-xs text-[#34483F]/70">Current inventory load compared against branch storage ceiling</p>
            </div>
            <button
              onClick={() => onNavigate('inventory')}
              className="text-xs font-semibold text-[#34483F] hover:text-[#25352E] bg-[#DFECF3] hover:bg-[#E8F0E8] px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
            >
              <span>Manage Storage</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchComparison} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="tfStockBar" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#34483F" />
                    <stop offset="100%" stopColor="#5F8D77" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8F0E8" />
                <XAxis dataKey="branchName" tick={{ fontSize: 11, fill: '#34483F' }} />
                <YAxis tick={{ fontSize: 11, fill: '#34483F' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#25352E',
                    color: '#F7F5EF',
                    border: '1px solid #B8CDBB',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#34483F' }} />
                <Bar dataKey="currentStock" name="Current Stock" fill="url(#tfStockBar)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="storageCapacity" name="Storage Capacity" fill="#B8CDBB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Active Alerts Table */}
      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl overflow-hidden shadow-[0_4px_20px_-8px_rgba(52,72,63,0.1)]">
        <div className="px-5 py-4 border-b border-[#B8CDBB]/45 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#E8F0E8]/75 via-[#F7F5EF] to-[#DFECF3]/75">
          <div>
            <h3 className="text-base font-semibold text-[#34483F]">Active Production &amp; Stock Alerts</h3>
            <p className="text-xs text-[#34483F]/75">Imbalances detected from 30-day forecasted demand and inventory</p>
          </div>
          <button
            onClick={() => onNavigate('planning')}
            className="tf-btn px-4 py-2 text-xs font-semibold bg-[#34483F] hover:bg-[#25352E] text-[#F7F5EF] rounded-xl cursor-pointer whitespace-nowrap shadow-xs"
          >
            Review Production Plan
          </button>
        </div>
        {alerts.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#34483F]/75 flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#34483F]" />
            <span>All branches are operating within optimal demand and production thresholds.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#B8CDBB]/45 bg-[#F7F5EF] text-xs font-medium text-[#34483F]/80">
                  <th className="py-3 px-4">Alert Type</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Operational Diagnosis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8F0E8] text-sm">
                {alerts.map((alert, idx) => (
                  <tr key={idx} className="hover:bg-[#E8F0E8]/35 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap font-semibold">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs ${
                          alert.severity === 'critical'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{alert.type}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-medium text-[#34483F]">{alert.branchName}</td>
                    <td className="py-3 px-4 whitespace-nowrap text-[#34483F]/90">{alert.productName}</td>
                    <td className="py-3 px-4 text-[#34483F]/80">{alert.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
