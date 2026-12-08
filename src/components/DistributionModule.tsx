import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Factory, GitCompare, RefreshCw, ShieldCheck, Truck } from 'lucide-react';
import { apiFetch } from '../api.ts';
import type { DistributionResponse } from '../types.ts';

export function DistributionModule() {
  const [horizon, setHorizon] = useState(30);
  const [data, setData] = useState<DistributionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [executingId, setExecutingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function loadDistribution() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<DistributionResponse>(`/api/distribution?horizon=${horizon}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to compute distribution plan.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDistribution();
  }, [horizon]);

  async function executeTransfer(t: DistributionResponse['transfers'][number]) {
    setExecutingId(t.id);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/api/distribution/execute', {
        method: 'POST',
        body: JSON.stringify({
          fromBranchId: t.fromBranchId,
          toBranchId: t.toBranchId,
          productId: t.productId,
          quantity: t.quantity,
          reason: t.reason,
        }),
      });
      setFeedback(
        `Transferred ${t.quantity.toLocaleString()} units of ${t.productName} from ${t.fromBranchName} to ${t.toBranchName}.`
      );
      await loadDistribution();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer execution failed.');
    } finally {
      setExecutingId(null);
    }
  }

  if (loading && !data) {
    return <div className="h-64 bg-white border border-[#B8CDBB]/65 rounded-2xl animate-pulse" />;
  }

  if (error && !data) {
    return <div className="p-5 bg-rose-50 border border-rose-200 rounded-2xl text-sm text-rose-800">{error}</div>;
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div>
          <h3 className="text-base font-semibold text-[#34483F]">
            Smart Production &amp; Inter-Branch Stock Distribution
          </h3>
          <p className="text-xs text-[#556B60]">
            Balances surplus inventory across factories before recommending new production, respecting warehouse limits.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={horizon}
            onChange={(e) => setHorizon(Number(e.target.value))}
            className="px-3 py-2 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F]"
          >
            <option value={14}>14-Day Window</option>
            <option value={30}>30-Day Window</option>
            <option value={60}>60-Day Window</option>
          </select>
          <button
            onClick={loadDistribution}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#34483F] hover:bg-[#25352E] rounded-xl cursor-pointer shadow-xs transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Recalculate</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 p-3.5 rounded-2xl bg-[#E8F0E8] border border-[#B8CDBB] text-sm text-[#25352E]">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#34483F]" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">{error}</div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="tf-card relative overflow-hidden bg-white border border-[#B8CDBB]/65 rounded-2xl p-5">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#34483F]" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#556B60]">Recommended Transfers</span>
            <Truck className="w-4 h-4 text-[#34483F]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#34483F]">
            {data.summary.totalTransfers}
          </div>
          <div className="mt-1 text-xs text-[#556B60]">
            {data.summary.totalUnitsTransferred.toLocaleString()} units rebalanced
          </div>
        </div>

        <div className="tf-card relative overflow-hidden bg-[#E8F0E8]/60 border border-[#B8CDBB]/70 rounded-2xl p-5">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#6D9478]" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#556B60]">Unnecessary Production Avoided</span>
            <ShieldCheck className="w-4 h-4 text-[#34483F]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#25352E]">
            {data.summary.productionAvoided.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-[#556B60]">Units fulfilled from existing surplus</div>
        </div>

        <div className="tf-card relative overflow-hidden bg-[#DFECF3]/60 border border-[#B8CDBB]/70 rounded-2xl p-5">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#4E7D96]" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#556B60]">Net New Production Needed</span>
            <Factory className="w-4 h-4 text-[#4E7D96]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#34483F]">
            {data.summary.totalNewProductionRecommended.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-[#556B60]">After inter-branch transfers</div>
        </div>

        <div className="tf-card relative overflow-hidden bg-white border border-[#B8CDBB]/65 rounded-2xl p-5">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#B8CDBB]" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#556B60]">Branch Imbalance</span>
            <GitCompare className="w-4 h-4 text-[#556B60]" />
          </div>
          <div className="mt-2 text-lg font-bold font-mono tabular-nums text-[#34483F]">
            {data.summary.surplusBranchesCount} Surplus · {data.summary.deficitBranchesCount} Deficit
          </div>
          <div className="mt-1 text-xs text-[#556B60]">Branches with stock mismatch</div>
        </div>
      </div>

      <div data-tour="distribution-transfers" className="bg-white border border-[#B8CDBB]/65 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-[#B8CDBB]/50 flex items-center gap-2 bg-gradient-to-r from-[#E8F0E8]/60 via-[#F7F5EF] to-[#DFECF3]/60">
          <Truck className="w-4 h-4 text-[#34483F]" />
          <h4 className="text-base font-semibold text-[#34483F]">Recommended Inter-Branch Stock Transfers</h4>
        </div>
        {data.transfers.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#556B60]">
            No beneficial stock transfers identified right now. Branch surpluses and deficits are already balanced.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#B8CDBB]/60 bg-[#F7F5EF] text-xs font-medium text-[#556B60]">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Transfer Route</th>
                  <th className="py-3 px-4 text-right">Transfer Qty</th>
                  <th className="py-3 px-4 text-right">Dest Free Storage</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8F0E8] text-sm">
                {data.transfers.map((t) => (
                  <tr key={t.id} className="hover:bg-[#DFECF3]/30 transition-colors align-top">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-[#34483F]">{t.productName}</div>
                      <div className="text-xs text-[#556B60] font-mono">{t.sku}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2 font-medium text-[#34483F]">
                        <span>{t.fromBranchName}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#4E7D96]" />
                        <span>{t.toBranchName}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#34483F]">
                      {t.quantity.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#556B60]">
                      {t.toRemainingStorage.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#556B60] max-w-md">{t.reason}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        disabled={executingId === t.id}
                        onClick={() => executeTransfer(t)}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-[#34483F] hover:bg-[#25352E] disabled:opacity-60 text-white rounded-xl cursor-pointer shadow-xs transition-colors"
                      >
                        {executingId === t.id ? 'Transferring...' : 'Execute Transfer'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-[#B8CDBB]/50 bg-[#F7F5EF]">
          <h4 className="text-base font-semibold text-[#34483F]">Post-Transfer Branch Production Directives</h4>
          <p className="text-xs text-[#556B60]">
            Remaining shortages after stock rebalancing, allocated strictly within each plant&apos;s available storage capacity.
          </p>
        </div>
        {data.productionDirectives.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#556B60]">
            All branch shortages can be satisfied via existing stock and transfers. No urgent new runs required.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#B8CDBB]/60 bg-[#F7F5EF] text-xs font-medium text-[#556B60]">
                  <th className="py-3 px-4">Target Branch</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4 text-right">Post-Transfer Deficit</th>
                  <th className="py-3 px-4 text-right">Recommended Output</th>
                  <th className="py-3 px-4">Allocation Rationale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8F0E8] text-sm">
                {data.productionDirectives.map((d, idx) => (
                  <tr key={idx} className="hover:bg-[#DFECF3]/30 transition-colors align-top">
                    <td className="py-3 px-4 whitespace-nowrap font-medium text-[#34483F]">{d.branchName}</td>
                    <td className="py-3 px-4 whitespace-nowrap text-[#34483F]">
                      <span>{d.productName}</span>
                      <span className="ml-2 text-xs text-[#556B60] font-mono">{d.sku}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700">
                      {d.postTransferDeficit.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#4E7D96]">
                      {d.recommendedProduction.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#556B60]">{d.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data.recentLogs.length > 0 && (
        <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-[#B8CDBB]/50 bg-[#E8F0E8]/55">
            <h4 className="text-base font-semibold text-[#34483F]">Executed Transfer Audit Log</h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#B8CDBB]/60 bg-[#F7F5EF] text-xs font-medium text-[#556B60]">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-4">Route</th>
                  <th className="py-2.5 px-4 text-right">Qty</th>
                  <th className="py-2.5 px-4">Authorized By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8F0E8] text-xs">
                {data.recentLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#DFECF3]/30">
                    <td className="py-2.5 px-4 font-mono text-[#556B60] whitespace-nowrap">{log.createdAt}</td>
                    <td className="py-2.5 px-4 font-medium text-[#34483F]">{log.productName}</td>
                    <td className="py-2.5 px-4 text-[#556B60]">
                      {log.fromBranchName} → {log.toBranchName}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#34483F]">
                      {log.quantity.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-[#556B60]">{log.executedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
