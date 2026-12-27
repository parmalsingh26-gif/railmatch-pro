import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Bell, X, CheckCircle2, Eye, Activity, Settings, CheckCheck, MessageSquare } from 'lucide-react';
import { useUser } from '../context/UserContext';
import { apiFetch } from '../lib/api';

const iconMap: Record<string, any> = {
  match_found: { icon: CheckCircle2, color: 'text-emerald-500', bg: 'bg-emerald-50' },
  match_request: { icon: Activity, color: 'text-blue-500', bg: 'bg-blue-50' },
  connection_accepted: { icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50' },
  message: { icon: MessageSquare, color: 'text-indigo-500', bg: 'bg-indigo-50' },
  profile_view: { icon: Eye, color: 'text-purple-500', bg: 'bg-purple-50' },
  status_update: { icon: Settings, color: 'text-amber-500', bg: 'bg-amber-50' },
  system: { icon: Bell, color: 'text-slate-500', bg: 'bg-slate-100' },
};

function timeAgo(date: any) {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export default function NotificationsCenter() {
  const { user } = useUser();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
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

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => { setIsOpen((o) => !o); if (!isOpen) fetchNotifications(); }}
        className="relative w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition-colors"
        aria-label="Notifications"
      >
        <Bell size={17} className="text-slate-600 dark:text-slate-300" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 w-4.5 h-4.5 bg-rose-500 text-white text-[10px] font-black rounded-full flex items-center justify-center shadow">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
            <span className="font-bold text-sm text-slate-800 dark:text-white">Notifications</span>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button onClick={markAllRead} className="text-xs font-bold text-blue-600 flex items-center gap-1">
                  <CheckCheck size={13} /> Mark read
                </button>
              )}
              <button onClick={() => setIsOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={16} />
              </button>
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {notifications.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">No notifications yet</div>
            ) : (
              notifications.map((n: any) => {
                const meta = iconMap[n.type] || iconMap.system;
                const Icon = meta.icon;
                return (
                  <div key={n._id} className={`flex gap-3 p-3.5 ${!n.isRead ? 'bg-blue-50/40 dark:bg-blue-950/30' : ''}`}>
                    <div className={`w-8 h-8 rounded-lg ${meta.bg} ${meta.color} flex items-center justify-center shrink-0`}>
                      <Icon size={15} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between gap-2">
                        <span className="text-xs font-bold text-slate-800 dark:text-white truncate">{n.title}</span>
                        <span className="text-[10px] text-slate-400 shrink-0">{timeAgo(n.createdAt)}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{n.message}</p>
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
