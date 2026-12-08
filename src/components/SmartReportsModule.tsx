import { useEffect, useState } from 'react';
import {
  Bell,
  BrainCircuit,
  Download,
  FileSpreadsheet,
  FileText,
  TrendingUp,
} from 'lucide-react';
import { apiFetch, downloadWithAuth } from '../api.ts';
import type { SmartReportResponse } from '../types.ts';

type PreviewTab = 'forecasts' | 'gaps' | 'notifications' | 'recommendations';

export function SmartReportsModule() {
  const [data, setData] = useState<SmartReportResponse | null>(null);
  const [activeSection, setActiveSection] = useState<PreviewTab>('forecasts');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'csv' | 'xlsx' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<SmartReportResponse>('/api/intelligence/smart-report')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to compile smart report.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleExport(format: 'csv' | 'xlsx') {
    setError(null);
    setExporting(format);
    try {
      const dateStamp = data?.generatedAtDate || 'latest';
      await downloadWithAuth(
        `/api/intelligence/smart-report/export?format=${format}`,
        `trackflow_smart_report_${dateStamp}.${format}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Smart report export failed.');
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="bg-gradient-to-r from-[#24342D] via-[#2E4139] to-[#34483F] text-white rounded-2xl p-6 shadow-md border border-[#34483F] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#B8CDBB] uppercase tracking-wider">
            <FileText className="w-4 h-4" />
            <span>Smart Reports &amp; Executive Briefings</span>
          </div>
          <h2 className="text-xl font-bold mt-1 text-[#F7F5EF]">
            Comprehensive Forecasting, Gap &amp; AI Recommendation Report
          </h2>
          <p className="text-xs text-[#DFECF3]/85 mt-1 max-w-2xl">
            Packages TrackFlow&apos;s demand forecasts, factory production gaps, active alerts, and AI Decision
            Assistant recommendations into a single downloadable multi-sheet Excel workbook or CSV file.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={exporting !== null || loading}
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#34483F] bg-[#F7F5EF] hover:bg-white rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-[#34483F]" />
            <span>{exporting === 'csv' ? 'Exporting...' : 'Download CSV'}</span>
          </button>
          <button
            type="button"
            disabled={exporting !== null || loading}
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#25352E] bg-[#E8F0E8] hover:bg-white rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{exporting === 'xlsx' ? 'Building Workbook...' : 'Download Excel (.xlsx)'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">{error}</div>
      )}

      {loading && !data ? (
        <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-10 text-center text-sm text-[#556B60]">
          Compiling Smart Report across forecasts, production gaps, alerts, and recommendations...
        </div>
      ) : data && (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="tf-card bg-white border border-[#B8CDBB]/65 rounded-2xl p-4">
              <div className="text-xs font-medium text-[#556B60]">30d Predicted Demand</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#34483F] mt-1">
                {data.summary.totalPredictedDemand30d.toLocaleString()}
              </div>
              <div className="text-[11px] text-[#556B60] mt-1">
                {data.summary.totalProducts} products · {data.summary.totalBranches} branch(es)
              </div>
            </div>

            <div className="tf-card bg-[#E8F0E8]/65 border border-[#B8CDBB]/70 rounded-2xl p-4">
              <div className="text-xs font-medium text-[#556B60]">Recommended Production</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#34483F] mt-1">
                {data.summary.totalRecommendedProduction30d.toLocaleString()}
              </div>
              <div className="text-[11px] text-[#556B60] mt-1">
                Recent 30d Actual: {data.summary.totalRecentActualProduction30d.toLocaleString()}
              </div>
            </div>

            <div className="tf-card bg-white border border-[#B8CDBB]/65 rounded-2xl p-4">
              <div className="text-xs font-medium text-[#556B60]">Active Smart Alerts</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                {data.summary.activeNotifications}
              </div>
              <div className="text-[11px] text-[#556B60] mt-1">
                {data.summary.unreadNotifications} unread
              </div>
            </div>

            <div className="tf-card bg-[#DFECF3]/65 border border-[#B8CDBB]/70 rounded-2xl p-4">
              <div className="text-xs font-medium text-[#556B60]">AI Recommendations</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#34483F] mt-1">
                {data.summary.recommendationsCount}
              </div>
              <div className="text-[11px] text-[#556B60] mt-1">
                Anchor Date: {data.generatedAtDate}
              </div>
            </div>
          </div>

          {/* Section Switcher */}
          <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-4 py-3 border-b border-[#B8CDBB]/50 bg-[#E8F0E8]/55 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveSection('forecasts')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl cursor-pointer transition-colors ${
                    activeSection === 'forecasts'
                      ? 'bg-[#34483F] text-white'
                      : 'text-[#34483F] hover:bg-white/70'
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>Forecasting Results ({data.forecastResults.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('gaps')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl cursor-pointer transition-colors ${
                    activeSection === 'gaps'
                      ? 'bg-[#34483F] text-white'
                      : 'text-[#34483F] hover:bg-white/70'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Production Gaps ({data.productionGaps.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('notifications')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl cursor-pointer transition-colors ${
                    activeSection === 'notifications'
                      ? 'bg-[#34483F] text-white'
                      : 'text-[#34483F] hover:bg-white/70'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>Notifications ({data.notifications.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('recommendations')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl cursor-pointer transition-colors ${
                    activeSection === 'recommendations'
                      ? 'bg-[#34483F] text-white'
                      : 'text-[#34483F] hover:bg-white/70'
                  }`}
                >
                  <BrainCircuit className="w-3.5 h-3.5" />
                  <span>AI Recommendations ({data.recommendations.length})</span>
                </button>
              </div>
              <span className="text-xs text-[#556B60]">{data.scopeLabel}</span>
            </div>

            <div className="overflow-x-auto max-h-[520px]">
              {activeSection === 'forecasts' && (
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-[#F7F5EF] border-b border-[#B8CDBB]/60 text-xs font-medium text-[#556B60]">
                    <tr>
                      <th className="py-3 px-4">SKU</th>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4">Selected Model</th>
                      <th className="py-3 px-4 text-right">30d Predicted Demand</th>
                      <th className="py-3 px-4 text-right">Avg Daily Demand</th>
                      <th className="py-3 px-4 text-right">Holdout Accuracy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8F0E8] text-sm">
                    {data.forecastResults.map((f) => (
                      <tr key={f.productId} className="hover:bg-[#DFECF3]/30">
                        <td className="py-2.5 px-4 font-mono text-xs text-[#556B60]">{f.sku}</td>
                        <td className="py-2.5 px-4 font-semibold text-[#34483F]">{f.productName}</td>
                        <td className="py-2.5 px-4 text-xs text-[#556B60]">{f.modelUsed}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#34483F]">
                          {f.predictedDemand30d.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#34483F]">{f.avgDailyDemand}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#34483F] font-semibold">
                          {f.accuracyPct !== null ? `${f.accuracyPct}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeSection === 'gaps' && (
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-[#F7F5EF] border-b border-[#B8CDBB]/60 text-xs font-medium text-[#556B60]">
                    <tr>
                      <th className="py-3 px-4">Branch</th>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4 text-right">30d Demand</th>
                      <th className="py-3 px-4 text-right">Recent Prod.</th>
                      <th className="py-3 px-4 text-right">Recommended</th>
                      <th className="py-3 px-4 text-right">Gap (Act − Rec)</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8F0E8] text-sm">
                    {data.productionGaps.map((g, idx) => (
                      <tr key={`${g.branchName}_${g.sku}_${idx}`} className="hover:bg-[#DFECF3]/30">
                        <td className="py-2.5 px-4 font-semibold text-[#34483F]">{g.branchName}</td>
                        <td className="py-2.5 px-4 text-[#34483F]">{g.productName}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#34483F]">{g.predictedDemand.toLocaleString()}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#556B60]">{g.recentActualProduction.toLocaleString()}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#4E7D96]">
                          {g.recommendedProduction.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#34483F]">
                          {g.productionGap > 0 ? `+${g.productionGap.toLocaleString()}` : g.productionGap.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold ${
                              g.status === 'Shortage Risk'
                                ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                : g.status === 'Overproduction'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-[#E8F0E8] text-[#34483F] border border-[#B8CDBB]'
                            }`}
                          >
                            {g.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeSection === 'notifications' && (
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-[#F7F5EF] border-b border-[#B8CDBB]/60 text-xs font-medium text-[#556B60]">
                    <tr>
                      <th className="py-3 px-4">Severity</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4">Branch</th>
                      <th className="py-3 px-4">Issue Summary</th>
                      <th className="py-3 px-4">Recommended Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8F0E8] text-xs">
                    {data.notifications.map((n) => (
                      <tr key={n.id} className="hover:bg-[#DFECF3]/30">
                        <td className="py-2.5 px-4 font-semibold uppercase text-[#34483F]">{n.severity}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-[#556B60]">{n.category}</td>
                        <td className="py-2.5 px-4 font-semibold text-[#34483F]">{n.productName}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-[#556B60]">{n.branchName}</td>
                        <td className="py-2.5 px-4 max-w-sm text-[#34483F]">{n.issue}</td>
                        <td className="py-2.5 px-4 max-w-sm text-[#4E7D96]">{n.recommendedAction}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeSection === 'recommendations' && (
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-[#F7F5EF] border-b border-[#B8CDBB]/60 text-xs font-medium text-[#556B60]">
                    <tr>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Product / Branch</th>
                      <th className="py-3 px-4">Problem Identified</th>
                      <th className="py-3 px-4">Recommended Action</th>
                      <th className="py-3 px-4">Expected Benefit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8F0E8] text-xs">
                    {data.recommendations.map((r) => (
                      <tr key={r.id} className="hover:bg-[#DFECF3]/30">
                        <td className="py-2.5 px-4 font-semibold text-[#34483F] whitespace-nowrap">{r.category}</td>
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-[#34483F]">{r.productName}</div>
                          <div className="text-[#556B60]">{r.branchName}</div>
                        </td>
                        <td className="py-2.5 px-4 max-w-xs text-[#34483F]">{r.problem}</td>
                        <td className="py-2.5 px-4 max-w-xs text-[#4E7D96]">{r.recommendedAction}</td>
                        <td className="py-2.5 px-4 max-w-xs text-[#34483F] font-medium">{r.expectedBenefit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
