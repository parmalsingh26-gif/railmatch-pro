import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Bell,
  X,
  CheckCircle2,
  Eye,
  Activity,
  Settings,
  CheckCheck,
  MessageSquare,
  RefreshCw,
  ArrowRight,
  GitBranch,
  Radar,
} from 'lucide-react';
import { toast } from 'sonner';
import { useUser } from '../context/UserContext';
import { apiFetch } from '../lib/api';

const iconMap: Record<string, any> = {
  match_found: { icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50 dark:bg-emerald-950/50' },
  match_request: { icon: Activity, color: 'text-blue-500', bg: 'bg-blue-50 dark:bg-blue-950/50' },
  connection_accepted: { icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50 dark:bg-emerald-950/50' },
  message: { icon: MessageSquare, color: 'text-indigo-500', bg: 'bg-indigo-50 dark:bg-indigo-950/50' },
  profile_view: { icon: Eye, color: 'text-purple-500', bg: 'bg-purple-50 dark:bg-purple-950/50' },
  status_update: { icon: Settings, color: 'text-amber-500', bg: 'bg-amber-50 dark:bg-amber-950/50' },
  system: { icon: Bell, color: 'text-slate-500', bg: 'bg-slate-100 dark:bg-slate-800' },
};

const MATCH_BADGE: Record<string, { label: string; cls: string }> = {
  direct: {
    label: 'Direct Swap',
    cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
  },
  nearby: {
    label: 'Nearby Swap',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300',
  },
  '3-way': {
    label: '3-Way Chain',
    cls: 'bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300',
  },
  '4-way': {
    label: '4-Way Chain',
    cls: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/50 dark:text-cyan-300',
  },
  alert: {
    label: 'Alert Match',
    cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
  },
};

function timeAgo(date: any) {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export default function NotificationsCenter({
  onNavigate,
  onOpenSearch,
  onOpenListing,
}: {
  onNavigate?: (tab: string) => void;
  onOpenSearch?: (query: string) => void;
  onOpenListing?: (listingId: string) => void;
}) {
  const { user } = useUser();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [scanning, setScanning] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    const { ok, data } = await apiFetch(`/api/notifications/${user.hrmsId}`);
    if (ok && data) {
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
      setUnreadCount(Number(data.unreadCount) || 0);
    }
  }, [user]);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(() => {
      if (!document.hidden) fetchNotifications();
    }, 30000);
    const onVis = () => {
      if (!document.hidden) fetchNotifications();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [fetchNotifications]);

  // Live SSE push stream for instant NEW match notifications
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = async () => {
      if (cancelled) return;
      try {
        const { ok, data } = await apiFetch('/api/connections/stream-token', {
          method: 'POST',
        });
        if (!ok || !data?.ticket || cancelled) return;

        es = new EventSource(`/api/connections/events?ticket=${encodeURIComponent(data.ticket)}`);
        es.addEventListener('new_notification', (evt: MessageEvent) => {
          try {
            const payload = JSON.parse(evt.data);
            setNotifications((prev) => {
              if (prev.some((x) => x._id === payload._id)) return prev;
              return [payload, ...prev].slice(0, 50);
            });
            setUnreadCount((c) => c + 1);
            toast.success(payload.title || 'New Match Found!', {
              description: payload.message,
              duration: 5000,
            });
          } catch {
            // ignore malformed frame
          }
        });
        es.onerror = () => {
          es?.close();
          es = null;
          if (!cancelled) {
            retryTimer = setTimeout(connect, 15000);
          }
        };
      } catch {
        if (!cancelled) retryTimer = setTimeout(connect, 20000);
      }
    };

    connect();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      es?.close();
    };
  }, [user?.hrmsId]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const markAllRead = async () => {
    if (!user) return;
    await apiFetch(`/api/notifications/read-all/${user.hrmsId}`, { method: 'PATCH' });
    setNotifications((n) => n.map((x) => ({ ...x, isRead: true })));
    setUnreadCount(0);
  };

  const handleScanNow = async () => {
    if (!user || scanning) return;
    setScanning(true);
    try {
      const { ok, data } = await apiFetch('/api/notifications/scan-now', {
        method: 'POST',
      });
      if (ok && data) {
        setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
        setUnreadCount(Number(data.unreadCount) || 0);
        if (data.newCount > 0) {
          toast.success(`${data.newCount} NEW match notification(s) found!`);
        } else {
          toast.info(`Scanned live directory (${data.directFound || 0} direct, ${data.chainsFound || 0} chains) — all caught up.`);
        }
      }
    } finally {
      setScanning(false);
    }
  };

  const handleOpenNotif = async (n: any) => {
    if (!n.isRead && n._id) {
      apiFetch(`/api/notifications/${n._id}/read`, { method: 'PATCH' }).catch(() => {});
      setNotifications((prev) => prev.map((x) => (x._id === n._id ? { ...x, isRead: true } : x)));
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    setIsOpen(false);

    if (n.meta?.listingId && onOpenListing) {
      const cleanId = String(n.meta.listingId).replace(/^(pool|hrms)-/, '');
      if (/^[a-f0-9]{24}$/i.test(cleanId)) {
        onOpenListing(cleanId);
        return;
      }
    }
    if (n.actionQuery && onOpenSearch && (n.actionTab === 'explore' || n.meta?.matchKind === '3-way' || n.meta?.matchKind === '4-way')) {
      onOpenSearch(n.actionQuery);
      return;
    }
    if (n.actionTab && onNavigate) {
      onNavigate(n.actionTab === 'listing' ? 'matchmaker' : n.actionTab);
      return;
    }
    if (n.type === 'match_found' && onNavigate) {
      onNavigate('matchmaker');
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => {
          setIsOpen((o) => !o);
          if (!isOpen) fetchNotifications();
        }}
        className="relative w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition-colors cursor-pointer"
        aria-label="Notifications"
      >
        <Bell size={17} className="text-slate-600 dark:text-slate-300" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white text-[10px] font-black rounded-full flex items-center justify-center shadow">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-12 w-80 sm:w-[400px] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 gap-2">
            <span className="font-bold text-sm text-slate-800 dark:text-white flex items-center gap-1.5">
              <Radar size={15} className="text-emerald-600 dark:text-teal-400" />
              Match Alerts &amp; Updates
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleScanNow}
                disabled={scanning}
                className="text-[11px] font-bold text-[#0A2E2E] dark:text-teal-300 bg-[#E4F2ED] dark:bg-teal-950/70 hover:bg-[#D4EAE2] px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer disabled:opacity-60"
                title="Scan live directory & chains now"
              >
                <RefreshCw size={11} className={scanning ? 'animate-spin' : ''} />
                {scanning ? 'Scanning' : 'Scan Now'}
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <CheckCheck size={13} /> Read
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {notifications.length === 0 ? (
              <div className="py-12 px-6 text-center text-slate-400 text-xs space-y-2">
                <Bell size={26} className="mx-auto opacity-40" />
                <p>No notifications yet. Click <strong>Scan Now</strong> to check live matches &amp; chains for your profile!</p>
              </div>
            ) : (
              notifications.map((n: any) => {
                const meta = iconMap[n.type] || iconMap.system;
                const Icon =
                  n.meta?.matchKind === '3-way' || n.meta?.matchKind === '4-way'
                    ? GitBranch
                    : meta.icon;
                const badge = n.meta?.matchKind ? MATCH_BADGE[n.meta.matchKind] : null;
                const isClickable =
                  n.type === 'match_found' ||
                  Boolean(n.actionTab) ||
                  Boolean(n.meta?.listingId);

                return (
                  <div
                    key={n._id}
                    onClick={() => isClickable && handleOpenNotif(n)}
                    className={`flex gap-3 p-3.5 transition-colors ${
                      !n.isRead ? 'bg-emerald-50/45 dark:bg-emerald-950/20' : ''
                    } ${isClickable ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60' : ''}`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg ${meta.bg} ${meta.color} flex items-center justify-center shrink-0 mt-0.5`}
                    >
                      <Icon size={15} />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          {!n.isRead && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black uppercase tracking-wider shrink-0">
                              NEW
                            </span>
                          )}
                          {badge && (
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${badge.cls}`}>
                              {badge.label}
                              {typeof n.meta?.matchScore === 'number' ? ` ${n.meta.matchScore}%` : ''}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">{timeAgo(n.createdAt)}</span>
                      </div>
                      <div className="text-xs font-bold text-slate-800 dark:text-white leading-snug">
                        {n.title}
                      </div>
                      {n.meta?.partnerDivision && n.meta?.partnerWanted && (
                        <div className="text-[11px] font-semibold text-[#0D6B5E] dark:text-teal-300">
                          Posted: {n.meta.partnerDivision} → Wants: {n.meta.partnerWanted}
                          {n.meta.partnerGradePay ? ` • GP ₹${n.meta.partnerGradePay}` : ''}
                        </div>
                      )}
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        {n.message}
                      </p>
                      {isClickable && (
                        <div className="pt-0.5 inline-flex items-center gap-1 text-[10.5px] font-bold text-[#C85A26] dark:text-amber-400">
                          View Match <ArrowRight size={11} />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
