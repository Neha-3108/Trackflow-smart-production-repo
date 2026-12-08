import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  Info,
  X,
} from 'lucide-react';
import { apiFetch } from '../api.ts';
import type { SmartNotification, SmartNotificationsResponse } from '../types.ts';

interface NotificationBellProps {
  refreshSignal: number;
  onOpenCenter: () => void;
  onNotificationUpdated: () => void;
}

export function NotificationBell({
  refreshSignal,
  onOpenCenter,
  onNotificationUpdated,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'unread' | 'all'>('unread');
  const [data, setData] = useState<SmartNotificationsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  async function loadNotifications() {
    setLoading(true);
    try {
      const res = await apiFetch<SmartNotificationsResponse>('/api/intelligence/notifications');
      setData(res);
    } catch {
      // keep existing state cleanly
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotifications();
  }, [refreshSignal]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  async function handleMarkRead(id: string) {
    await apiFetch('/api/intelligence/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ ids: [id] }),
    });
    await loadNotifications();
    onNotificationUpdated();
  }

  async function handleMarkAllRead() {
    await apiFetch('/api/intelligence/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ all: true }),
    });
    await loadNotifications();
    onNotificationUpdated();
  }

  const unreadCount = data?.unreadCount ?? 0;
  const visibleItems: SmartNotification[] = (data?.notifications ?? [])
    .filter((n) => (tab === 'unread' ? !n.isRead : true))
    .slice(0, 12);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          if (!open) loadNotifications();
        }}
        aria-label="Smart Notifications"
        className="tf-btn relative inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#B8CDBB] bg-[#F7F5EF] hover:bg-[#E8F0E8] text-[#34483F] cursor-pointer"
      >
        <Bell className={`w-4 h-4 ${unreadCount > 0 ? 'tf-bell-alert text-[#34483F]' : ''}`} />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#34483F] text-[#F7F5EF] border border-[#E8F0E8] text-[10px] font-bold flex items-center justify-center shadow-xs font-mono tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-2 sm:right-0 top-16 sm:top-11 w-[calc(100vw-1rem)] sm:w-[420px] max-h-[80vh] bg-white border border-[#B8CDBB] rounded-2xl shadow-2xl z-50 flex flex-col overflow-hidden">
          <div className="px-4 py-3 bg-gradient-to-r from-[#24342D] via-[#2E4139] to-[#34483F] text-white flex items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold flex items-center gap-2 text-[#F7F5EF]">
                <Bell className="w-4 h-4 text-[#B8CDBB]" />
                <span>Smart Alert Notifications</span>
              </div>
              <div className="text-[11px] text-[#DFECF3]/85 mt-0.5">
                {unreadCount} unread · {data?.totalCount ?? 0} total detected
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 text-[#DFECF3] hover:text-white rounded-lg cursor-pointer"
              aria-label="Close notification panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-4 py-2.5 border-b border-[#B8CDBB]/60 bg-[#F7F5EF] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 bg-[#E8F0E8] rounded-lg border border-[#B8CDBB]/50">
              <button
                type="button"
                onClick={() => setTab('unread')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  tab === 'unread' ? 'bg-white text-[#34483F] shadow-xs' : 'text-[#556B60]'
                }`}
              >
                Unread ({unreadCount})
              </button>
              <button
                type="button"
                onClick={() => setTab('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  tab === 'all' ? 'bg-white text-[#34483F] shadow-xs' : 'text-[#556B60]'
                }`}
              >
                History ({data?.totalCount ?? 0})
              </button>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#34483F] hover:text-[#25352E] cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#E8F0E8]">
            {loading && !data ? (
              <div className="p-6 text-center text-xs text-[#556B60]">
                Scanning production &amp; demand records...
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#556B60]">
                {tab === 'unread'
                  ? 'All caught up — no unread operational alerts.'
                  : 'No notifications generated for the active dataset.'}
              </div>
            ) : (
              visibleItems.map((n) => (
                <div
                  key={n.id}
                  className={`p-3.5 transition-colors ${
                    n.isRead ? 'bg-white' : 'bg-[#DFECF3]/35'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide ${
                          n.severity === 'critical'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : n.severity === 'warning'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-[#DFECF3] text-[#34483F] border border-[#B8CDBB]'
                        }`}
                      >
                        {n.severity === 'info' ? (
                          <Info className="w-3 h-3" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {n.category}
                      </span>
                      <span className="text-[11px] font-semibold text-[#34483F]">
                        {n.productName}
                      </span>
                    </div>

                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(n.id)}
                        title="Mark as read"
                        className="p-1 text-[#34483F] hover:bg-[#E8F0E8] rounded-md cursor-pointer shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-[#34483F] mt-1.5 leading-relaxed">{n.issue}</p>
                  <div className="text-[11px] font-mono text-[#556B60] mt-1">{n.relevantValues}</div>
                  <div className="mt-1.5 text-[11px] text-[#34483F] bg-[#E8F0E8]/80 border border-[#B8CDBB]/70 rounded-lg px-2 py-1">
                    <span className="font-semibold">Action:</span> {n.recommendedAction}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#556B60]">
                    <span>{n.branchName}</span>
                    <span>{n.detectedAt}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-[#B8CDBB]/60 bg-[#F7F5EF] flex items-center justify-between">
            <span className="text-[11px] text-[#556B60]">
              Anchor date: {data?.lastEvaluatedDate || '—'}
            </span>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenCenter();
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#34483F] hover:text-[#25352E] cursor-pointer"
            >
              <span>View Full History</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
