import { useEffect, useState, type FormEvent } from 'react';
import { Building2, Plus } from 'lucide-react';
import {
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
import type { AuthUser, EnrichedBranch } from '../types.ts';

interface BranchesModuleProps {
  user: AuthUser;
  onBranchesChanged: () => void;
}

export function BranchesModule({ user, onBranchesChanged }: BranchesModuleProps) {
  const [branches, setBranches] = useState<EnrichedBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [capacity, setCapacity] = useState('4000');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function loadBranches() {
    setLoading(true);
    try {
      const res = await apiFetch<{ branches: EnrichedBranch[] }>('/api/branches');
      setBranches(res.branches);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load branches.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBranches();
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/api/branches', {
        method: 'POST',
        body: JSON.stringify({
          name,
          location,
          storageCapacity: Number(capacity),
        }),
      });
      setName('');
      setLocation('');
      setCapacity('4000');
      setShowAdd(false);
      setFeedback('New factory branch created and linked to active SKU catalog.');
      await loadBranches();
      onBranchesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create branch.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#34483F]">Factory Branches Overview</h3>
          <p className="text-xs text-[#556B60]">
            Compare historical demand, output, inventory, and warehouse headroom across plants
          </p>
        </div>
        {user.role === 'admin' && (
          <button
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#34483F] hover:bg-[#25352E] text-white rounded-xl cursor-pointer whitespace-nowrap shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Branch</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-[#E8F0E8] border border-[#B8CDBB] text-sm text-[#25352E]">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">{error}</div>
      )}

      {showAdd && user.role === 'admin' && (
        <form onSubmit={handleCreate} className="bg-white border border-[#B8CDBB]/70 rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="text-sm font-semibold text-[#34483F]">Register New Factory Branch</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#556B60] mb-1">Branch Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Hyderabad Works"
                className="w-full px-3 py-2 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#556B60] mb-1">Location</label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Hyderabad, Telangana"
                className="w-full px-3 py-2 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#556B60] mb-1">Storage Capacity (units)</label>
              <input
                type="number"
                required
                min={100}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="w-full px-3 py-2 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-[#34483F]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 text-xs font-medium text-[#34483F] bg-[#E8F0E8] hover:bg-[#B8CDBB]/55 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#34483F] hover:bg-[#25352E] rounded-xl cursor-pointer"
            >
              {submitting ? 'Creating...' : 'Create Branch'}
            </button>
          </div>
        </form>
      )}

      <div className="tf-card bg-white border border-[#B8CDBB]/65 rounded-2xl p-5">
        <h4 className="text-sm font-semibold text-[#34483F] mb-4">Multi-Branch Demand vs Production Comparison</h4>
        <div className="h-72">
          {loading ? (
            <div className="h-full bg-[#E8F0E8]/55 rounded-xl animate-pulse" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branches} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2EAE2" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#556B60' }} />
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
                <Bar dataKey="historicalDemand" name="Historical Demand" fill="#34483F" radius={[6, 6, 0, 0]} />
                <Bar dataKey="totalProduction" name="Total Production" fill="#6D9478" radius={[6, 6, 0, 0]} />
                <Bar dataKey="currentStock" name="Current Stock" fill="#4E7D96" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#B8CDBB]/60 bg-[#F7F5EF] text-xs font-medium text-[#556B60]">
                <th className="py-3 px-4">Branch &amp; Location</th>
                <th className="py-3 px-4">Products Manufactured</th>
                <th className="py-3 px-4 text-right">Historical Demand</th>
                <th className="py-3 px-4 text-right">Total Production</th>
                <th className="py-3 px-4 text-right">Current Stock</th>
                <th className="py-3 px-4 text-right">Storage Capacity</th>
                <th className="py-3 px-4 text-right">Utilization</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8F0E8] text-sm">
              {branches.map((b) => (
                <tr key={b.id} className="hover:bg-[#DFECF3]/30 transition-colors align-top">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-medium text-[#34483F] flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#34483F]" />
                      <span>{b.name}</span>
                    </div>
                    <div className="text-xs text-[#556B60]">{b.location}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#556B60] max-w-xs">
                    {b.productsManufactured.length > 0 ? b.productsManufactured.join(', ') : 'No products linked'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">
                    {b.historicalDemand.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#34483F]">
                    {b.totalProduction.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#34483F]">
                    {b.currentStock.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#556B60]">
                    {b.storage_capacity.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    <span className={b.utilizationPct > 85 ? 'text-rose-700 font-semibold' : 'text-[#34483F] font-semibold'}>
                      {b.utilizationPct}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
