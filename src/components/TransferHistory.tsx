import React, { useEffect, useState } from 'react';
import { Clock, CheckCircle2, XCircle, Loader2, FileText } from 'lucide-react';
import { useUser } from '../context/UserContext';
import { apiFetch } from '../lib/api';

const statusStyles: Record<string, string> = {
  completed: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  pending: 'bg-amber-100 text-amber-700 border-amber-200',
  'in-progress': 'bg-blue-100 text-blue-700 border-blue-200',
  failed: 'bg-rose-100 text-rose-700 border-rose-200',
};

export default function TransferHistory() {
  const { transferRequest } = useUser();
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/history').then(({ ok, data }) => {
      if (ok && Array.isArray(data?.events)) setEvents(data.events);
      setLoading(false);
    });
  }, []);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-4 bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="w-12 h-12 bg-slate-100 text-slate-600 rounded-2xl flex items-center justify-center">
          <Clock size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-white">Transfer History</h1>
          <p className="text-slate-500 text-sm">Real activity timeline of your transfer requests & connections</p>
        </div>
      </div>

      {transferRequest && (
        <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-3xl p-6 text-white shadow-lg">
          <div className="text-blue-200 text-[11px] font-black uppercase tracking-wider mb-1">Active Request</div>
          <div className="text-lg font-bold">
            {transferRequest.zone} → {(transferRequest.wantedZones || []).join(', ') || 'Any Zone'}
          </div>
          <div className="text-blue-100 text-xs mt-1">
            {transferRequest.department} • {transferRequest.post} • GP ₹{transferRequest.gradePay}
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8">
        <h2 className="font-bold text-slate-800 dark:text-white text-lg mb-6">Activity Timeline</h2>
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-sm">Loading activity timeline...</div>
        ) : events.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-sm">
            <FileText size={36} className="mx-auto mb-2 opacity-30" />
            No history events recorded yet.
          </div>
        ) : (
          <div className="relative space-y-0">
            <div className="absolute left-5 top-0 bottom-0 w-0.5 bg-slate-100 dark:bg-slate-800" />
            {events.map((item) => {
              const Icon =
                item.status === 'completed' ? CheckCircle2 :
                item.status === 'failed' ? XCircle :
                item.status === 'in-progress' ? Loader2 : Clock;
              return (
                <div key={item.id} className="relative flex gap-4 pb-6 last:pb-0">
                  <div className={`relative z-10 w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${statusStyles[item.status] || statusStyles.pending}`}>
                    <Icon size={17} className={item.status === 'in-progress' ? 'animate-spin' : ''} />
                  </div>
                  <div className="flex-1 pt-1 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-800 dark:text-white">{item.action}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{item.description}</div>
                      </div>
                      <div className="text-xs text-slate-400 font-semibold shrink-0">
                        {new Date(item.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
