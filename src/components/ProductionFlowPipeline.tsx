import { useState } from 'react';
import {
  ArrowRight,
  Boxes,
  ClipboardList,
  Layers,
  PackageCheck,
  TrendingUp,
  Warehouse,
} from 'lucide-react';
import type { DashboardResponse } from '../types.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';

interface ProductionFlowPipelineProps {
  kpis: DashboardResponse['kpis'];
  onNavigate: (tab: string) => void;
}

interface StageDefinition {
  id: 'raw' | 'planning' | 'forecasting' | 'inventory' | 'finished';
  stepLabel: string;
  title: string;
  icon: typeof Layers;
  metricValue: number;
  metricSuffix?: string;
  metricLabel: string;
  statusText: string;
  statusTone: 'healthy' | 'warning' | 'critical';
  targetTab: string;
  ctaLabel: string;
  connectionExplanation: string;
  decisionImpact: string;
}

export function ProductionFlowPipeline({ kpis, onNavigate }: ProductionFlowPipelineProps) {
  const [selectedId, setSelectedId] = useState<StageDefinition['id']>('forecasting');

  const demandProdGap = kpis.totalActualProduction - kpis.totalPredictedDemand;
  const hasImbalance =
    kpis.overproductionAlertsCount > 0 || kpis.underproductionAlertsCount > 0;

  const stages: StageDefinition[] = [
    {
      id: 'raw',
      stepLabel: 'Stage 01',
      title: 'Raw Materials',
      icon: Layers,
      metricValue: kpis.totalProducts,
      metricLabel: 'Active SKU Inputs',
      statusText: `${kpis.totalBranches} Plants Fed`,
      statusTone: 'healthy',
      targetTab: 'branches',
      ctaLabel: 'Inspect Branch Inputs',
      connectionExplanation:
        'Upstream material staging supplies component requirements across all manufacturing lines based on active SKU bills and branch schedules.',
      decisionImpact:
        'Forecast accuracy prevents premature raw-material tie-up while ensuring high-velocity plants do not stall mid-run.',
    },
    {
      id: 'planning',
      stepLabel: 'Stage 02',
      title: 'Production Planning',
      icon: ClipboardList,
      metricValue: kpis.totalActualProduction,
      metricLabel: '30d Output (Units)',
      statusText:
        kpis.underproductionAlertsCount > 0
          ? `${kpis.underproductionAlertsCount} Shortage Alert(s)`
          : kpis.overproductionAlertsCount > 0
            ? `${kpis.overproductionAlertsCount} Excess Alert(s)`
            : 'Balanced Output',
      statusTone:
        kpis.underproductionAlertsCount > 0
          ? 'critical'
          : kpis.overproductionAlertsCount > 0
            ? 'warning'
            : 'healthy',
      targetTab: 'planning',
      ctaLabel: 'Open Production Plan',
      connectionExplanation:
        'Converts predicted SKU demand, pending orders, and safety stock into storage-safe factory production targets per branch.',
      decisionImpact: `Current 30-day output vs. predicted demand variance is ${demandProdGap >= 0 ? '+' : ''}${demandProdGap.toLocaleString()} units across the network.`,
    },
    {
      id: 'forecasting',
      stepLabel: 'Stage 03',
      title: 'Demand Forecasting',
      icon: TrendingUp,
      metricValue: kpis.totalPredictedDemand,
      metricLabel: '30d Forecast (Units)',
      statusText: '80/20 Holdout Tested',
      statusTone: 'healthy',
      targetTab: 'forecasting',
      ctaLabel: 'Explore ML Forecasts',
      connectionExplanation:
        'Evaluates Linear Regression + Seasonality, Holt Smoothing, and Weighted Moving Average on historical records to select the lowest-RMSE demand curve.',
      decisionImpact:
        'Forecast curves anchor downstream safety buffers, production batch sizes, and What-if demand stress tests.',
    },
    {
      id: 'inventory',
      stepLabel: 'Stage 04',
      title: 'Inventory Management',
      icon: Warehouse,
      metricValue: kpis.storageUtilizationPct,
      metricSuffix: '%',
      metricLabel: 'Storage Utilization',
      statusText:
        kpis.storageUtilizationPct > 85
          ? 'High Storage Load'
          : `${kpis.availableInventory.toLocaleString()} Units Held`,
      statusTone: kpis.storageUtilizationPct > 85 ? 'warning' : 'healthy',
      targetTab: 'inventory',
      ctaLabel: 'Inspect Inventory & Storage',
      connectionExplanation:
        'Monitors stock balances against safety minimums and warehouse ceilings so production schedules never overflow branch storage.',
      decisionImpact: `Holding ${kpis.availableInventory.toLocaleString()} units out of ${kpis.totalStorageCapacity.toLocaleString()} total capacity across branches.`,
    },
    {
      id: 'finished',
      stepLabel: 'Stage 05',
      title: 'Finished Products',
      icon: PackageCheck,
      metricValue: kpis.overproductionAlertsCount + kpis.underproductionAlertsCount,
      metricLabel: 'Active Imbalances',
      statusText: hasImbalance ? 'Rebalancing Available' : 'Order-Ready Flow',
      statusTone: hasImbalance ? 'warning' : 'healthy',
      targetTab: 'distribution',
      ctaLabel: 'Open Smart Distribution',
      connectionExplanation:
        'Matches finished goods in surplus plants with deficit branches before scheduling new manufacturing runs.',
      decisionImpact:
        'Inter-branch stock transfers resolve regional shortages rapidly while lowering avoidable factory output.',
    },
  ];

  const selectedStage = stages.find((s) => s.id === selectedId) ?? stages[2];

  const toneBadge = {
    healthy: 'bg-[#E8F0E8] text-[#25352E] border-[#B8CDBB]',
    warning: 'bg-amber-50 text-amber-900 border-amber-300',
    critical: 'bg-rose-50 text-rose-900 border-rose-300',
  };

  const connectorColor = (tone: StageDefinition['statusTone']) =>
    tone === 'critical' ? '#e11d48' : tone === 'warning' ? '#d97706' : '#34483F';

  return (
    <section
      aria-label="Interactive Industrial Production Flow"
      className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#E8F0E8] via-[#F7F5EF] to-[#DFECF3] text-[#34483F] p-5 sm:p-6 shadow-[0_8px_28px_-12px_rgba(52,72,63,0.16)] border border-[#B8CDBB]/80"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#34483F]/80">
            <Boxes className="w-4 h-4 text-[#34483F]" />
            <span>Interactive End-to-End Production &amp; Forecasting Pipeline</span>
          </div>
          <h2 className="text-base sm:text-lg font-bold text-[#34483F] mt-0.5">
            How Demand Forecasting Connects to Factory Decisions
          </h2>
        </div>
        <span className="text-xs text-[#34483F]/75">
          Select any stage below to inspect operational linkage
        </span>
      </div>

      {/* 5-Stage Connected Flow */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 lg:gap-2 items-stretch relative">
        {stages.map((stage, idx) => {
          const Icon = stage.icon;
          const isSelected = stage.id === selectedId;
          const isLast = idx === stages.length - 1;

          return (
            <div key={stage.id} className="flex flex-col lg:flex-row items-stretch">
              <button
                type="button"
                onClick={() => setSelectedId(stage.id)}
                className={`tf-card flex-1 text-left rounded-2xl p-4 border transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#34483F] ${
                  isSelected
                    ? 'bg-[#34483F] text-[#F7F5EF] border-[#25352E] shadow-lg shadow-[#34483F]/20'
                    : 'bg-white/90 border-[#B8CDBB]/80 hover:border-[#34483F]/50 text-[#34483F]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[11px] font-medium ${isSelected ? 'text-[#B8CDBB]' : 'text-[#34483F]/65'}`}>
                    {stage.stepLabel}
                  </span>
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                      isSelected
                        ? 'bg-[#E8F0E8] text-[#34483F]'
                        : 'bg-[#DFECF3] text-[#34483F]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                </div>

                <div className={`mt-2.5 text-sm font-bold leading-snug ${isSelected ? 'text-white' : 'text-[#34483F]'}`}>
                  {stage.title}
                </div>

                <div className={`mt-2.5 text-xl font-bold font-mono tabular-nums ${isSelected ? 'text-[#F7F5EF]' : 'text-[#34483F]'}`}>
                  <AnimatedNumber
                    value={stage.metricValue}
                    decimals={stage.metricSuffix === '%' ? 1 : 0}
                    suffix={stage.metricSuffix ?? ''}
                  />
                </div>
                <div className={`text-[11px] mt-0.5 ${isSelected ? 'text-[#DFECF3]' : 'text-[#34483F]/70'}`}>
                  {stage.metricLabel}
                </div>

                <div
                  className={`mt-3 inline-flex items-center px-2 py-0.5 rounded-lg border text-[11px] font-medium ${toneBadge[stage.statusTone]}`}
                >
                  {stage.statusText}
                </div>
              </button>

              {/* Animated SVG Flow Connector */}
              {!isLast && (
                <>
                  <div
                    className="hidden lg:flex items-center justify-center w-7 shrink-0"
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 36 24" className="w-7 h-6 overflow-visible">
                      <line
                        x1="0"
                        y1="12"
                        x2="30"
                        y2="12"
                        stroke={connectorColor(stage.statusTone)}
                        strokeWidth="2"
                        strokeOpacity="0.65"
                        className="tf-flow-line"
                      />
                      <polygon
                        points="28,7 36,12 28,17"
                        fill={connectorColor(stage.statusTone)}
                      />
                    </svg>
                  </div>
                  <div
                    className="flex lg:hidden items-center justify-center h-5"
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24" className="w-5 h-5">
                      <line
                        x1="12"
                        y1="0"
                        x2="12"
                        y2="18"
                        stroke={connectorColor(stage.statusTone)}
                        strokeWidth="2"
                        strokeOpacity="0.65"
                        className="tf-flow-line"
                      />
                      <polygon
                        points="7,16 12,23 17,16"
                        fill={connectorColor(stage.statusTone)}
                      />
                    </svg>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Selected Stage Interactive Insight Panel */}
      <div className="mt-5 rounded-2xl bg-white/90 backdrop-blur-md border border-[#B8CDBB]/70 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-semibold text-[#34483F]/75">
            {selectedStage.stepLabel} · {selectedStage.title}
          </div>
          <p className="text-sm text-[#34483F] leading-relaxed">
            {selectedStage.connectionExplanation}
          </p>
          <p className="text-xs text-[#34483F]/80 leading-relaxed">
            <strong className="text-[#34483F]">Operational Impact:</strong> {selectedStage.decisionImpact}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate(selectedStage.targetTab)}
          className="tf-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#F7F5EF] bg-[#34483F] hover:bg-[#25352E] rounded-xl shadow-sm cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{selectedStage.ctaLabel}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
}
