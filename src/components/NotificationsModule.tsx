import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  CheckCheck,
  Filter,
  Info,
  Search,
} from 'lucide-react';
import { apiFetch } from '../api.ts';
import type {
  NotificationSeverity,
  SmartNotificationCategory,
  SmartNotificationsResponse,
} from '../types.ts';

interface NotificationsModuleProps {
  refreshSignal: number;
  onNotificationUpdated: () => void;
}

const CATEGORIES: SmartNotificationCategory[] = [
  'Overproduction',
  'Underproduction',
  'Potential Stock Shortage',
  'Excess Inventory',
  'Expected Demand Increase',
  'Expected Demand Decrease',
];

export function NotificationsModule({
  refreshSignal,
  onNotificationUpdated,
}: NotificationsModuleProps) {
  const [data, setData] = useState<SmartNotificationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [search, setSearch] = useState('');

  async function fetchNotifications() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<SmartNotificationsResponse>('/api/intelligence/notifications');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load smart notifications.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchNotifications();
  }, [refreshSignal]);

  async function markSingleRead(id: string) {
    await apiFetch('/api/intelligence/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ ids: [id] }),
    });
    await fetchNotifications();
    onNotificationUpdated();
  }

  async function markAllRead() {
    await apiFetch('/api/intelligence/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ all: true }),
    });
    await fetchNotifications();
    onNotificationUpdated();
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.notifications ?? []).filter((n) => {
      if (categoryFilter !== 'ALL' && n.category !== categoryFilter) return false;
      if (severityFilter !== 'ALL' && n.severity !== (severityFilter as NotificationSeverity))
        return false;
      if (readFilter === 'unread' && n.isRead) return false;
      if (readFilter === 'read' && !n.isRead) return false;
      if (q) {
        const hay = `${n.productName} ${n.sku} ${n.branchName} ${n.issue} ${n.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, categoryFilter, severityFilter, readFilter, search]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#24342D] via-[#2E4139] to-[#34483F] text-white rounded-2xl p-6 shadow-md border border-[#34483F] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#B8CDBB] uppercase tracking-wider">
            <BellRing className="w-4 h-4" />
            <span>Smart Alert &amp; Notification Engine</span>
          </div>
          <h2 className="text-xl font-bold mt-1 text-[#F7F5EF]">Operational Alerts &amp; Notification History</h2>
          <p className="text-xs text-[#DFECF3]/85 mt-1 max-w-2xl">
            Automatically detects overproduction, underproduction, expected demand shifts, excess inventory,
            and stock shortage risks directly from database forecasts and branch inventory records.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-white/10 border border-[#B8CDBB]/30 rounded-xl px-4 py-2 text-right">
            <div className="text-[11px] text-[#DFECF3]">Unread Alerts</div>
            <div className="text-xl font-bold font-mono tabular-nums text-white">
              {data?.unreadCount ?? 0} <span className="text-xs font-normal text-[#DFECF3]/80">/ {data?.totalCount ?? 0}</span>
            </div>
          </div>
          {(data?.unreadCount ?? 0) > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#25352E] bg-[#E8F0E8] hover:bg-white rounded-xl shadow-xs cursor-pointer whitespace-nowrap transition-colors"
            >
              <CheckCheck className="w-4 h-4" />
              <span>Mark All as Read</span>
            </button>
          )}
        </div>
      </div>

      {/* Category Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {CATEGORIES.map((cat) => {
          const count = data?.categoryCounts[cat] ?? 0;
          const active = categoryFilter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(active ? 'ALL' : cat)}
              className={`tf-card text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                active
                  ? 'bg-[#34483F] text-white border-[#34483F] shadow-md'
                  : 'bg-white border-[#B8CDBB]/65 hover:border-[#34483F]/50 hover:bg-[#E8F0E8]/35'
              }`}
            >
              <div className={`text-[11px] font-medium leading-tight ${active ? 'text-[#DFECF3]' : 'text-[#556B60]'}`}>
                {cat}
              </div>
              <div className={`text-2xl font-bold font-mono tabular-nums mt-1.5 ${active ? 'text-white' : 'text-[#34483F]'}`}>
                {count}
              </div>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#556B60] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product, SKU, branch..."
              className="pl-9 pr-3 py-2 text-xs text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F] w-56"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-[#556B60]" />
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="px-3 py-2 text-xs text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F]"
            >
              <option value="ALL">All Severities</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info / Advisory</option>
            </select>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#E8F0E8] rounded-xl border border-[#B8CDBB]/50">
            {(['all', 'unread', 'read'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setReadFilter(mode)}
                className={`px-3 py-1 text-xs font-medium rounded-lg capitalize cursor-pointer transition-colors ${
                  readFilter === mode
                    ? 'bg-[#34483F] text-white'
                    : 'text-[#34483F] hover:bg-white/60'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="text-xs text-[#556B60]">
          Showing <span className="font-semibold text-[#34483F] font-mono">{filtered.length}</span> alerts · Evaluated {data?.lastEvaluatedDate ?? '—'}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">{error}</div>
      )}

      {/* Notification Cards List */}
      <div className="space-y-3">
        {loading && !data ? (
          <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-10 text-center text-sm text-[#556B60]">
            Analyzing historical sales, forecasts, and inventory thresholds...
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-10 text-center text-sm text-[#556B60]">
            No notifications match your current filter selection.
          </div>
        ) : (
          filtered.map((n) => (
            <div
              key={n.id}
              className={`tf-card rounded-2xl border p-4 sm:p-5 transition-all ${
                n.isRead
                  ? 'bg-white border-[#B8CDBB]/55 opacity-90'
                  : 'bg-gradient-to-r from-white via-[#F7F5EF] to-[#DFECF3]/60 border-[#B8CDBB] shadow-xs'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold uppercase tracking-wide ${
                      n.severity === 'critical'
                        ? 'bg-rose-50 text-rose-800 border border-rose-200'
                        : n.severity === 'warning'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-[#DFECF3] text-[#34483F] border border-[#B8CDBB]'
                    }`}
                  >
                    {n.severity === 'info' ? (
                      <Info className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {n.severity}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-[#E8F0E8] text-[#34483F]">
                    {n.category}
                  </span>
                  <span className="text-sm font-bold text-[#34483F]">
                    {n.productName} <span className="text-xs font-mono text-[#556B60]">({n.sku})</span>
                  </span>
                  <span className="text-xs text-[#556B60]">· {n.branchName}</span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#556B60] font-mono">{n.detectedAt}</span>
                  {n.isRead ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#E8F0E8] text-[#34483F]">
                      <Check className="w-3 h-3 text-[#34483F]" />
                      Read
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => markSingleRead(n.id)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold text-[#34483F] bg-[#E8F0E8] hover:bg-[#B8CDBB]/55 border border-[#B8CDBB] cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Mark as Read
                    </button>
                  )}
                </div>
              </div>

              <p className="text-sm text-[#34483F] mt-2.5 leading-relaxed">{n.issue}</p>

              <div className="mt-2 text-xs font-mono text-[#556B60] bg-[#F7F5EF] border border-[#B8CDBB]/50 rounded-xl px-3 py-2">
                {n.relevantValues}
              </div>

              <div className="mt-2.5 flex items-start gap-2 text-xs text-[#25352E] bg-[#E8F0E8]/85 border border-[#B8CDBB] rounded-xl px-3 py-2">
                <span className="font-semibold shrink-0">Recommended Action:</span>
                <span>{n.recommendedAction}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
