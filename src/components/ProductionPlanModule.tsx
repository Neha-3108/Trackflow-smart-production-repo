import { useEffect, useState } from 'react';
import { Boxes, Check, ClipboardList, Edit3, Info, PackageCheck, TrendingUp, X } from 'lucide-react';
import { apiFetch } from '../api.ts';
import type { AuthUser, Branch, ProductionPlanItem } from '../types.ts';

interface ProductionPlanModuleProps {
  branches: Branch[];
  user: AuthUser;
}

export function ProductionPlanModule({ branches, user }: ProductionPlanModuleProps) {
  const [horizon, setHorizon] = useState(30);
  const [branchFilter, setBranchFilter] = useState(
    user.role === 'branch_manager' && user.branch_id ? String(user.branch_id) : 'all'
  );
  const [statusFilter, setStatusFilter] = useState<'all' | 'Shortage Risk' | 'Overproduction' | 'Optimal'>('all');
  const [items, setItems] = useState<ProductionPlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editPending, setEditPending] = useState('0');
  const [editSafety, setEditSafety] = useState('0');
  const [logQty, setLogQty] = useState('0');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function loadPlan() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ horizonDays: number; items: ProductionPlanItem[] }>(
        `/api/production-plan?horizon=${horizon}&branchId=${branchFilter}`
      );
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load production plan.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPlan();
  }, [horizon, branchFilter]);

  function startEdit(item: ProductionPlanItem) {
    setEditingId(item.inventoryId);
    setEditPending(String(item.pendingOrders));
    setEditSafety(String(item.safetyStock));
    setLogQty('0');
    setFeedback(null);
  }

  async function saveEdit(inventoryId: number) {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/api/production-plan/update', {
        method: 'POST',
        body: JSON.stringify({
          inventoryId,
          pendingOrders: Number(editPending),
          safetyStock: Number(editSafety),
          logProductionQty: Number(logQty),
        }),
      });
      setEditingId(null);
      setFeedback('Production parameters updated and recalculated.');
      await loadPlan();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  }

  const filtered = items.filter((i) => (statusFilter === 'all' ? true : i.status === statusFilter));

  const totals = filtered.reduce(
    (acc, i) => ({
      demand: acc.demand + i.predictedDemand,
      stock: acc.stock + i.availableStock,
      recommended: acc.recommended + i.recommendedProduction,
      actual: acc.actual + i.recentActualProduction,
    }),
    { demand: 0, stock: 0, recommended: 0, actual: 0 }
  );

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-5 flex flex-wrap items-end justify-between gap-4 shadow-xs">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs font-medium text-[#556B60] mb-1.5">Planning Horizon</label>
            <select
              value={horizon}
              onChange={(e) => setHorizon(Number(e.target.value))}
              className="px-3 py-2 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F]"
            >
              <option value={14}>14 Days</option>
              <option value={30}>30 Days</option>
              <option value={60}>60 Days</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#556B60] mb-1.5">Branch</label>
            <select
              value={branchFilter}
              disabled={user.role === 'branch_manager'}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-3 py-2 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl disabled:bg-[#E8F0E8]/60 focus:outline-none focus:ring-2 focus:ring-[#34483F]"
            >
              {user.role !== 'branch_manager' && <option value="all">All Branches</option>}
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E8F0E8] rounded-xl border border-[#B8CDBB]/50">
          {(['all', 'Shortage Risk', 'Overproduction', 'Optimal'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-[#34483F] text-white shadow-xs'
                  : 'text-[#34483F] hover:bg-white/70'
              }`}
            >
              {st === 'all' ? 'All Statuses' : st}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-[#E8F0E8] border border-[#B8CDBB] text-sm text-[#25352E]">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">{error}</div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="tf-card relative overflow-hidden bg-white border border-[#B8CDBB]/65 rounded-2xl p-5">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#34483F]" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#556B60]">Total Predicted Demand</span>
            <TrendingUp className="w-4 h-4 text-[#34483F]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#34483F]">
            {totals.demand.toLocaleString()}
          </div>
        </div>
        <div className="tf-card relative overflow-hidden bg-[#E8F0E8]/60 border border-[#B8CDBB]/70 rounded-2xl p-5">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#6D9478]" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#556B60]">Available Stock</span>
            <PackageCheck className="w-4 h-4 text-[#34483F]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#25352E]">
            {totals.stock.toLocaleString()}
          </div>
        </div>
        <div className="tf-card relative overflow-hidden bg-[#DFECF3]/60 border border-[#B8CDBB]/70 rounded-2xl p-5">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#4E7D96]" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#556B60]">Recommended Production</span>
            <ClipboardList className="w-4 h-4 text-[#4E7D96]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#34483F]">
            {totals.recommended.toLocaleString()}
          </div>
        </div>
        <div className="tf-card relative overflow-hidden bg-white border border-[#B8CDBB]/65 rounded-2xl p-5">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#B8CDBB]" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#556B60]">Recent Actual Production</span>
            <Boxes className="w-4 h-4 text-[#556B60]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#34483F]">
            {totals.actual.toLocaleString()}
          </div>
        </div>
      </div>

      <div data-tour="planning-table" className="bg-white border border-[#B8CDBB]/65 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-[#B8CDBB]/50 bg-gradient-to-r from-[#E8F0E8]/60 via-[#F7F5EF] to-[#DFECF3]/60">
          <h3 className="text-base font-semibold text-[#34483F]">Branch &amp; Product Production Recommendations</h3>
          <p className="text-xs text-[#556B60]">
            Formula: Recommended = max(0, Predicted Demand + Pending Orders + Safety Stock − Available Stock), bounded by storage capacity.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#B8CDBB]/60 bg-[#F7F5EF] text-xs font-medium text-[#556B60]">
                <th className="py-3 px-4">Branch / Product</th>
                <th className="py-3 px-4 text-right">Predicted</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4 text-right">Pending</th>
                <th className="py-3 px-4 text-right">Safety</th>
                <th className="py-3 px-4 text-right">Recommended</th>
                <th className="py-3 px-4 text-right">Actual ({horizon}d)</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Planning Rationale</th>
                <th className="py-3 px-4 text-right">Adjust</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8F0E8] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-[#556B60]">
                    Computing demand-driven production schedule...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-[#556B60]">
                    No records match the current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isEditing = editingId === item.inventoryId;
                  return (
                    <tr key={item.inventoryId} className="hover:bg-[#DFECF3]/30 transition-colors align-top">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-[#34483F]">{item.productName}</div>
                        <div className="text-xs text-[#556B60]">
                          {item.branchName} · {item.sku}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">
                        {item.predictedDemand.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">
                        {item.availableStock.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">
                        {isEditing ? (
                          <input
                            type="number"
                            min={0}
                            value={editPending}
                            onChange={(e) => setEditPending(e.target.value)}
                            className="w-20 px-2 py-1 text-right border border-[#34483F] rounded-lg text-xs"
                          />
                        ) : (
                          item.pendingOrders.toLocaleString()
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">
                        {isEditing ? (
                          <input
                            type="number"
                            min={0}
                            value={editSafety}
                            onChange={(e) => setEditSafety(e.target.value)}
                            className="w-20 px-2 py-1 text-right border border-[#34483F] rounded-lg text-xs"
                          />
                        ) : (
                          item.safetyStock.toLocaleString()
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#4E7D96]">
                        {item.recommendedProduction.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#556B60]">
                        {item.recentActualProduction.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-semibold text-xs">
                        <span
                          className={
                            item.status === 'Shortage Risk'
                              ? 'text-rose-700'
                              : item.status === 'Overproduction'
                                ? 'text-amber-700'
                                : 'text-[#34483F]'
                          }
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#556B60] max-w-xs">
                        <div>{item.rationale}</div>
                        {isEditing && (
                          <div className="mt-2 flex items-center gap-2">
                            <span className="text-[#34483F] font-medium">Log New Output:</span>
                            <input
                              type="number"
                              min={0}
                              value={logQty}
                              onChange={(e) => setLogQty(e.target.value)}
                              className="w-20 px-2 py-1 border border-[#34483F] rounded-lg text-xs font-mono"
                            />
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              disabled={saving}
                              onClick={() => saveEdit(item.inventoryId)}
                              title="Save changes"
                              className="p-1.5 text-[#34483F] hover:bg-[#E8F0E8] rounded-lg cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              title="Cancel"
                              className="p-1.5 text-[#556B60] hover:bg-[#F7F5EF] rounded-lg cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => startEdit(item)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#34483F] hover:text-[#25352E] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-[#DFECF3]/75 border border-[#B8CDBB] rounded-2xl p-4 flex items-start gap-2.5 text-xs text-[#34483F]">
        <Info className="w-4 h-4 text-[#34483F] shrink-0 mt-0.5" />
        <span>
          Edit Pending Orders, Safety Stock, or log completed Production Runs directly inline to recalculate factory targets in real time.
        </span>
      </div>
    </div>
  );
}
