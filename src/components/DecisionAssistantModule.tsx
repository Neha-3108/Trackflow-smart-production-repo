import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  HelpCircle,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../api.ts';
import type { DecisionAssistantResponse } from '../types.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { IndustrialLoader } from './IndustrialLoader.tsx';

interface DecisionAssistantModuleProps {
  onNavigate: (tab: string) => void;
}

export function DecisionAssistantModule({ onNavigate }: DecisionAssistantModuleProps) {
  const [data, setData] = useState<DecisionAssistantResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<DecisionAssistantResponse>('/api/intelligence/assistant')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load AI Decision Assistant.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set((data?.recommendations ?? []).map((r) => r.category));
    return ['ALL', ...Array.from(set)];
  }, [data]);

  const visible = useMemo(() => {
    return (data?.recommendations ?? []).filter(
      (r) => categoryFilter === 'ALL' || r.category === categoryFilter
    );
  }, [data, categoryFilter]);

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-gradient-to-r from-[#24342D] via-[#2E4139] to-[#34483F] text-white rounded-2xl p-6 shadow-md border border-[#34483F] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#B8CDBB] uppercase tracking-wider">
            <BrainCircuit className="w-4 h-4" />
            <span>AI Decision Assistant</span>
          </div>
          <h2 className="text-xl font-bold mt-1 text-[#F7F5EF]">
            Actionable Production &amp; Rebalancing Recommendations
          </h2>
          <p className="text-xs text-[#DFECF3]/85 mt-1 max-w-2xl">
            Synthesizes demand forecasts, factory production gaps, and inter-branch distribution imbalances
            to explain what went wrong, why it happened, what to do next, and the measurable benefit.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-white/10 backdrop-blur-md border border-[#B8CDBB]/30 rounded-xl px-4 py-2.5 text-center">
            <div className="text-[11px] text-[#DFECF3]">Recommendations</div>
            <div className="text-xl font-bold font-mono tabular-nums text-white">
              <AnimatedNumber value={data?.totalRecommendations ?? 0} />
            </div>
          </div>
          <div className="bg-rose-500/20 backdrop-blur-md border border-rose-300/35 rounded-xl px-4 py-2.5 text-center">
            <div className="text-[11px] text-rose-100">High Priority</div>
            <div className="text-xl font-bold font-mono tabular-nums text-rose-50">
              <AnimatedNumber value={data?.criticalCount ?? 0} />
            </div>
          </div>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-xl transition-all cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#34483F] text-white shadow-xs'
                  : 'bg-[#E8F0E8]/70 text-[#34483F] hover:bg-[#B8CDBB]/45'
              }`}
            >
              {cat === 'ALL' ? 'All Recommendations' : cat}
            </button>
          ))}
        </div>
        <div className="text-xs text-[#556B60]">
          Analyzed from data through <span className="font-mono font-semibold text-[#34483F]">{data?.generatedFromDate ?? '—'}</span>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">{error}</div>
      )}

      {loading && !data ? (
        <IndustrialLoader
          title="Analyzing Forecasting & Production Imbalances"
          subtitle="Synthesizing plant demand curves, warehouse capacity, and inter-branch stock transfers..."
        />
      ) : visible.length === 0 ? (
        <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-10 text-center text-sm text-[#556B60]">
          No active production issues detected for this category.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {visible.map((rec) => (
            <div
              key={rec.id}
              className="tf-card bg-white border border-[#B8CDBB]/65 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4"
            >
              {/* Card Header */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-semibold uppercase tracking-wide ${
                        rec.severity === 'critical'
                          ? 'bg-rose-50 text-rose-800 border border-rose-200'
                          : rec.severity === 'warning'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-[#DFECF3] text-[#34483F] border border-[#B8CDBB]'
                      }`}
                    >
                      {rec.severity === 'critical' ? 'High Priority' : rec.severity}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-[#E8F0E8] text-[#34483F] border border-[#B8CDBB]/70">
                      {rec.category}
                    </span>
                    <span className="text-xs font-mono text-[#556B60]">
                      {rec.sku} · {rec.branchName}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-[#34483F] mt-1.5">
                    {rec.title}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(rec.targetTab)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#34483F] hover:bg-[#25352E] rounded-xl shadow-xs cursor-pointer shrink-0 transition-colors"
                >
                  <span>Take Action</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Impact Metrics Strip */}
              <div className="flex flex-wrap gap-2.5">
                {rec.impactMetrics.map((m) => (
                  <div
                    key={m.label}
                    className="px-3 py-1.5 rounded-xl bg-[#F7F5EF] border border-[#B8CDBB]/60 text-xs"
                  >
                    <span className="text-[#556B60]">{m.label}: </span>
                    <span className="font-semibold font-mono tabular-nums text-[#34483F]">
                      {m.value}
                    </span>
                  </div>
                ))}
              </div>

              {/* 4 Structured Analysis Blocks */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="rounded-xl p-3.5 bg-[#DFECF3]/60 border border-[#B8CDBB]/65">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#34483F] uppercase tracking-wide">
                    <Sparkles className="w-3.5 h-3.5 text-[#4E7D96]" />
                    <span>1. What Is Happening</span>
                  </div>
                  <p className="text-xs text-[#34483F]/90 mt-1.5 leading-relaxed">{rec.problem}</p>
                </div>

                <div className="rounded-xl p-3.5 bg-rose-50/75 border border-rose-200/80">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-900 uppercase tracking-wide">
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                    <span>2. Issue Identified</span>
                  </div>
                  <p className="text-xs text-[#34483F]/90 mt-1.5 leading-relaxed">
                    <strong className="text-rose-900">{rec.category}:</strong> {rec.title} ({rec.branchName}).
                  </p>
                </div>

                <div className="rounded-xl p-3.5 bg-[#F7F5EF] border border-[#B8CDBB]/70">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#34483F] uppercase tracking-wide">
                    <HelpCircle className="w-3.5 h-3.5 text-[#556B60]" />
                    <span>3. Why Attention Is Needed</span>
                  </div>
                  <p className="text-xs text-[#34483F]/90 mt-1.5 leading-relaxed">{rec.whyItHappened}</p>
                </div>

                <div className="rounded-xl p-3.5 bg-[#E8F0E8]/85 border border-[#B8CDBB]">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#25352E] uppercase tracking-wide">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#34483F]" />
                    <span>4. Action &amp; Expected Benefit</span>
                  </div>
                  <p className="text-xs text-[#34483F] mt-1.5 leading-relaxed">
                    {rec.recommendedAction} <span className="font-semibold text-[#25352E]">Outcome:</span> {rec.expectedBenefit}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl bg-[#E8F0E8]/70 border border-[#B8CDBB] p-4 flex items-center gap-2.5 text-xs text-[#34483F]">
        <Sparkles className="w-4 h-4 text-[#34483F] shrink-0" />
        <span>
          Every recommendation is computed directly from TrackFlow&apos;s live SQLite forecasts, safety stock
          thresholds, and inter-branch storage capacities.
        </span>
      </div>
    </div>
  );
}
