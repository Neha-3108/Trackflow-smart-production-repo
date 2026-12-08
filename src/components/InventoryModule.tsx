import { useEffect, useState } from 'react';
import { Check, Edit3, Search, Warehouse, X } from 'lucide-react';
import { apiFetch } from '../api.ts';
import type { InventoryItem, StorageSummary } from '../types.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';

export function InventoryModule() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [storageSummary, setStorageSummary] = useState<StorageSummary[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Low Stock' | 'Excess Stock' | 'Healthy'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [editId, setEditId] = useState<number | null>(null);
  const [editStock, setEditStock] = useState('0');
  const [editSafety, setEditSafety] = useState('0');
  const [editPending, setEditPending] = useState('0');
  const [saving, setSaving] = useState(false);

  async function loadInventory() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ items: InventoryItem[]; storageSummary: StorageSummary[] }>('/api/inventory');
      setItems(res.items);
      setStorageSummary(res.storageSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInventory();
  }, []);

  function startEdit(row: InventoryItem) {
    setEditId(row.id);
    setEditStock(String(row.currentStock));
    setEditSafety(String(row.safetyStock));
    setEditPending(String(row.pendingOrders));
    setFeedback(null);
    setError(null);
  }

  async function saveEdit(id: number) {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/api/inventory/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          currentStock: Number(editStock),
          safetyStock: Number(editSafety),
          pendingOrders: Number(editPending),
        }),
      });
      setEditId(null);
      setFeedback('Inventory levels updated successfully.');
      await loadInventory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update inventory.');
    } finally {
      setSaving(false);
    }
  }

  const filtered = items.filter((item) => {
    const matchStatus = statusFilter === 'all' || item.stockStatus === statusFilter;
    const q = search.trim().toLowerCase();
    const matchQuery =
      !q ||
      item.productName.toLowerCase().includes(q) ||
      item.branchName.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });

  return (
    <div className="space-y-6">
      <div data-tour="inventory-storage">
        <h3 className="text-base font-semibold text-[#34483F] mb-3 flex items-center gap-2">
          <Warehouse className="w-4 h-4 text-[#34483F]" />
          <span>Branch Storage Capacity &amp; Utilization</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {storageSummary.map((b) => {
            const barColor =
              b.utilizationPct > 90
                ? 'from-rose-500 to-rose-600'
                : b.utilizationPct > 75
                  ? 'from-amber-500 to-amber-600'
                  : 'from-[#34483F] via-[#4E7D96] to-[#6D9478]';
            return (
              <div key={b.branchId} className="tf-card tf-glass border border-[#B8CDBB]/70 rounded-2xl p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#34483F]">{b.branchName}</div>
                    <div className="text-xs text-[#556B60]">{b.location}</div>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      b.status === 'Near Capacity'
                        ? 'text-rose-700'
                        : b.status === 'High'
                          ? 'text-amber-700'
                          : 'text-[#34483F]'
                    }`}
                  >
                    {b.status}
                  </span>
                </div>

                <div className="mt-4">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[#556B60]">
                      Used: <strong className="font-mono tabular-nums text-[#34483F]">{b.usedCapacity.toLocaleString()}</strong>
                    </span>
                    <span className="font-mono tabular-nums text-[#34483F] font-semibold">
                      <AnimatedNumber value={b.utilizationPct} decimals={1} suffix="%" />
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-[#E8F0E8] rounded-full overflow-hidden">
                    <div
                      className={`relative overflow-hidden h-full bg-gradient-to-r ${barColor} rounded-full transition-all duration-500`}
                      style={{ width: `${Math.min(100, b.utilizationPct)}%` }}
                    >
                      <span className="tf-progress-sheen absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                    </div>
                  </div>
                  <div className="mt-2 flex justify-between text-xs text-[#556B60] font-mono tabular-nums">
                    <span>Total: {b.totalCapacity.toLocaleString()}</span>
                    <span>Remaining: {b.remainingCapacity.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            );
          })}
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

      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-[#B8CDBB]/50 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#E8F0E8]/60 via-[#F7F5EF] to-[#DFECF3]/60">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#556B60] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search branch, SKU, or product..."
              className="w-full pl-9 pr-3 py-2 text-sm text-[#34483F] bg-white border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E8F0E8] rounded-xl border border-[#B8CDBB]/50">
            {(['all', 'Low Stock', 'Excess Stock', 'Healthy'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[#34483F] text-white shadow-xs'
                    : 'text-[#34483F] hover:bg-white/70'
                }`}
              >
                {st === 'all' ? 'All Items' : st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#B8CDBB]/60 bg-[#F7F5EF] text-xs font-medium text-[#556B60]">
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4 text-right">Current Stock</th>
                <th className="py-3 px-4 text-right">Safety Stock</th>
                <th className="py-3 px-4 text-right">Pending Orders</th>
                <th className="py-3 px-4">Alert State</th>
                <th className="py-3 px-4 text-right">Update</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8F0E8] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#556B60]">
                    Loading branch inventory...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#556B60]">
                    No matching inventory entries found.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const isEditing = editId === row.id;
                  return (
                    <tr key={row.id} className="hover:bg-[#DFECF3]/30 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap font-medium text-[#34483F]">{row.branchName}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="text-[#34483F]">{row.productName}</span>
                        <span className="ml-2 text-xs text-[#556B60] font-mono">{row.sku}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">
                        {isEditing ? (
                          <input
                            type="number"
                            min={0}
                            value={editStock}
                            onChange={(e) => setEditStock(e.target.value)}
                            className="w-24 px-2 py-1 text-right border border-[#34483F] rounded-lg text-xs"
                          />
                        ) : (
                          row.currentStock.toLocaleString()
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">
                        {isEditing ? (
                          <input
                            type="number"
                            min={0}
                            value={editSafety}
                            onChange={(e) => setEditSafety(e.target.value)}
                            className="w-24 px-2 py-1 text-right border border-[#34483F] rounded-lg text-xs"
                          />
                        ) : (
                          row.safetyStock.toLocaleString()
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">
                        {isEditing ? (
                          <input
                            type="number"
                            min={0}
                            value={editPending}
                            onChange={(e) => setEditPending(e.target.value)}
                            className="w-24 px-2 py-1 text-right border border-[#34483F] rounded-lg text-xs"
                          />
                        ) : (
                          row.pendingOrders.toLocaleString()
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs font-semibold">
                        <span
                          className={
                            row.stockStatus === 'Low Stock'
                              ? 'text-rose-700'
                              : row.stockStatus === 'Excess Stock'
                                ? 'text-amber-700'
                                : 'text-[#34483F]'
                          }
                        >
                          {row.stockStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              disabled={saving}
                              onClick={() => saveEdit(row.id)}
                              className="p-1.5 text-[#34483F] hover:bg-[#E8F0E8] rounded-lg cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setEditId(null)}
                              className="p-1.5 text-[#556B60] hover:bg-[#F7F5EF] rounded-lg cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => startEdit(row)}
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
    </div>
  );
}
