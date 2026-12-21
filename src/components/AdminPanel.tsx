import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  FileText,
  ShieldCheck,
  AlertTriangle,
  Lock,
  CheckCircle2,
  Ban,
  RotateCcw,
  Download,
  Search,
} from 'lucide-react';
import { useUser } from '../context/UserContext';
import BulkChatImporter from './BulkChatImporter';
import { apiFetch, getAuthToken } from '../lib/api';

export default function AdminPanel() {
  const { user } = useUser();
  const [stats, setStats] = useState<any>({
    totalUsers: 0,
    verifiedUsers: 0,
    suspendedUsers: 0,
    activeRequests: 0,
    activeMatches: 0,
    recentUsers: [],
    auditLogs: [],
  });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    if (user?.role !== 'admin') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    const { ok, data } = await apiFetch(`/api/admin/dashboard${qs}`);
    if (ok && data) {
      setStats(data);
    } else {
      setError(data?.message || 'Failed to load admin console.');
    }
    setLoading(false);
  }, [user, search]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleUserAction = async (userId: string, action: 'verify' | 'unverify' | 'suspend' | 'restore') => {
    const { ok, data } = await apiFetch(`/api/admin/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    });
    if (ok) {
      loadDashboard();
    } else {
      setError(data?.message || 'Action failed.');
    }
  };

  const handleCsvExport = async () => {
    const token = getAuthToken();
    const res = await fetch('/api/admin/export/csv', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      setError('Failed to export CSV.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `railmatch_export_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (user?.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto mt-16 bg-rose-50 border border-rose-200 rounded-3xl p-10 text-center">
        <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <Lock size={32} />
        </div>
        <h2 className="text-2xl font-black text-slate-800 mb-2">Administrator Access Only</h2>
        <p className="text-sm text-slate-600">
          This area is protected server-side by JWT role verification. Current role: <strong>{user?.role || 'user'}</strong>.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white flex items-center gap-2.5">
            <ShieldCheck className="text-emerald-500" size={30} /> Admin Console
          </h1>
          <p className="text-slate-500 text-sm">Verified role-based administration, user moderation & audit logs</p>
        </div>
        <button
          onClick={handleCsvExport}
          className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm self-start"
        >
          <Download size={16} /> Export CSV (Sanitized)
        </button>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-sm font-semibold">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Employees" value={stats.totalUsers} icon={Users} color="text-blue-600" bg="bg-blue-50" />
        <StatCard title="Verified" value={stats.verifiedUsers} icon={CheckCircle2} color="text-emerald-600" bg="bg-emerald-50" />
        <StatCard title="Active Requests" value={stats.activeRequests} icon={FileText} color="text-indigo-600" bg="bg-indigo-50" />
        <StatCard title="Suspended" value={stats.suspendedUsers} icon={AlertTriangle} color="text-rose-600" bg="bg-rose-50" />
      </div>

      <BulkChatImporter onImported={loadDashboard} />

      {/* Users Table */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-bold text-slate-800 dark:text-white">Employee Moderation</h3>
          <div className="relative w-full sm:w-64">
            <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or HRMS ID..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-[11px] uppercase font-black text-slate-500">
              <tr>
                <th className="px-5 py-3">Employee</th>
                <th className="px-5 py-3">HRMS ID</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={4} className="px-5 py-8 text-center text-slate-400">Loading...</td></tr>
              ) : (stats.recentUsers || []).length === 0 ? (
                <tr><td colSpan={4} className="px-5 py-8 text-center text-slate-400">No employees found.</td></tr>
              ) : (
                stats.recentUsers.map((u: any) => (
                  <tr key={u._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-slate-800 dark:text-white">{u.name}</div>
                      <div className="text-xs text-slate-500">{u.role}</div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs font-bold">{u.hrmsId}</td>
                    <td className="px-5 py-3.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${u.status === 'Verified' ? 'bg-emerald-100 text-emerald-700' :
                          u.status === 'Suspended' ? 'bg-rose-100 text-rose-700' :
                            'bg-amber-100 text-amber-700'
                        }`}>
                        {u.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                      {!u.isVerified && u.status !== 'Suspended' && (
                        <button onClick={() => handleUserAction(u._id, 'verify')} className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold">
                          Verify
                        </button>
                      )}
                      {u.status !== 'Suspended' && u.role !== 'admin' && (
                        <button onClick={() => handleUserAction(u._id, 'suspend')} className="px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold inline-flex items-center gap-1">
                          <Ban size={11} /> Suspend
                        </button>
                      )}
                      {u.status === 'Suspended' && (
                        <button onClick={() => handleUserAction(u._id, 'restore')} className="px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold inline-flex items-center gap-1">
                          <RotateCcw size={11} /> Restore
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Log */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
        <h3 className="font-bold text-slate-800 dark:text-white mb-3 text-sm">Recent Security Audit Logs</h3>
        <div className="space-y-1.5 max-h-60 overflow-y-auto text-xs">
          {(stats.auditLogs || []).length === 0 ? (
            <div className="text-slate-400">No audit entries yet.</div>
          ) : (
            stats.auditLogs.map((log: any) => (
              <div key={log._id} className="flex justify-between gap-4 py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span><strong>{log.actorHrmsId}</strong> — {log.action} {log.target ? `(${log.target})` : ''}</span>
                <span className="text-slate-400 shrink-0">{new Date(log.createdAt).toLocaleString('en-IN')}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, color, bg }: any) {
  return (
    <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center gap-3">
      <div className={`w-11 h-11 ${bg} ${color} rounded-xl flex items-center justify-center shrink-0`}>
        <Icon size={20} />
      </div>
      <div>
        <div className="text-[11px] font-bold text-slate-400 uppercase">{title}</div>
        <div className="text-2xl font-black text-slate-800 dark:text-white">{Number(value || 0).toLocaleString()}</div>
      </div>
    </div>
  );
}
