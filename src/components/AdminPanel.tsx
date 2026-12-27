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
  Database,
  UploadCloud,
  Trash2,
  KeyRound,
  Activity,
  Sliders,
  Plus,
  Pencil,
  Sparkles,
  Unlock,
  RefreshCw,
  X,
  Save,
} from 'lucide-react';
import { toast } from 'sonner';
import { useUser } from '../context/UserContext';
import BulkChatImporter from './BulkChatImporter';
import { apiFetch, getAuthToken } from '../lib/api';
import {
  PAY_LEVELS,
  RAILWAY_DEPARTMENTS,
  RAILWAY_ZONES,
  SOCIAL_CATEGORIES,
} from '../data/railwayMasterData';

type AdminTab = 'overview' | 'import' | 'pool' | 'config' | 'audit';

interface ListingFormState {
  id?: string;
  senderName: string;
  contactMobile: string;
  zone: string;
  division: string;
  station: string;
  department: string;
  post: string;
  gradePay: string;
  category: string;
  wantedZones: string;
  wantedDivisions: string;
}

const EMPTY_LISTING: ListingFormState = {
  senderName: '',
  contactMobile: '',
  zone: 'North Western Railway',
  division: 'Jaipur',
  station: '',
  department: 'Mechanical',
  post: 'ALP (Assistant Loco Pilot)',
  gradePay: '1900',
  category: 'UR',
  wantedZones: 'West Central Railway',
  wantedDivisions: 'Kota',
};

export default function AdminPanel() {
  const { user } = useUser();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [stats, setStats] = useState<any>({
    totalUsers: 0,
    verifiedUsers: 0,
    suspendedUsers: 0,
    activeRequests: 0,
    activeMatches: 0,
    communityPostsCount: 0,
    recentUsers: [],
    auditLogs: [],
    securityStatus: null,
    cacheStats: null,
  });
  const [health, setHealth] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [poolSearch, setPoolSearch] = useState('');
  const [reportedOnly, setReportedOnly] = useState(false);
  const [poolItems, setPoolItems] = useState<any[]>([]);
  const [poolTotal, setPoolTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [poolLoading, setPoolLoading] = useState(false);
  const [sanitizing, setSanitizing] = useState(false);
  const [deduping, setDeduping] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Add / Edit Listing modal
  const [listingModalOpen, setListingModalOpen] = useState(false);
  const [listingForm, setListingForm] = useState<ListingFormState>(EMPTY_LISTING);
  const [savingListing, setSavingListing] = useState(false);

  // Live SiteConfig state
  const [siteCfg, setSiteCfg] = useState<any>(null);
  const [savingCfg, setSavingCfg] = useState(false);
  const [newSuggestion, setNewSuggestion] = useState('');
  const [newCorridor, setNewCorridor] = useState({ label: '', query: '', tag: '' });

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

  const loadPool = useCallback(async () => {
    if (user?.role !== 'admin') return;
    setPoolLoading(true);
    const params = new URLSearchParams();
    if (poolSearch.trim()) params.set('q', poolSearch.trim());
    if (reportedOnly) params.set('reportedOnly', 'true');
    const qs = params.toString() ? `?${params.toString()}` : '';
    const { ok, data } = await apiFetch(`/api/admin/community-posts${qs}`);
    if (ok && data) {
      setPoolItems(Array.isArray(data.items) ? data.items : []);
      setPoolTotal(Number(data.total) || 0);
    }
    setPoolLoading(false);
  }, [user, poolSearch, reportedOnly]);

  const loadConfig = useCallback(async () => {
    if (user?.role !== 'admin') return;
    const { ok, data } = await apiFetch('/api/admin/config');
    if (ok && data) setSiteCfg(data);
  }, [user]);

  const loadHealth = useCallback(async () => {
    const { ok, data } = await apiFetch('/api/health');
    if (ok && data) setHealth(data);
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (tab === 'pool') loadPool();
    if (tab === 'config' && !siteCfg) loadConfig();
    if (tab === 'audit') loadHealth();
  }, [tab, loadPool, loadConfig, loadHealth, siteCfg]);

  const handleUserAction = async (userId: string, action: 'verify' | 'unverify' | 'suspend' | 'restore') => {
    const { ok, data } = await apiFetch(`/api/admin/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    });
    if (ok) {
      toast.success(`User status updated (${action}).`);
      loadDashboard();
    } else {
      setError(data?.message || 'Action failed.');
    }
  };

  const handleUnlockUser = async (userId: string) => {
    const { ok, data } = await apiFetch(`/api/admin/users/${userId}/unlock`, { method: 'POST' });
    if (ok) {
      toast.success(data?.message || 'Account unlocked.');
      loadDashboard();
    } else {
      setError(data?.message || 'Unlock failed.');
    }
  };

  const handleClearCache = async () => {
    setClearingCache(true);
    try {
      const { ok, data } = await apiFetch('/api/admin/cache/clear', { method: 'POST' });
      if (ok) {
        toast.success('Server cache cleared.');
        setNotice(data?.message || 'Server cache cleared.');
        loadDashboard();
        loadHealth();
      } else {
        setError(data?.message || 'Failed to clear cache.');
      }
    } finally {
      setClearingCache(false);
    }
  };

  const handleDeletePoolPost = async (id: string) => {
    const { ok, data } = await apiFetch(`/api/admin/community-posts/${id}`, { method: 'DELETE' });
    if (ok) {
      setPoolItems((prev) => prev.filter((x) => x._id !== id));
      setPoolTotal((t) => Math.max(0, t - 1));
      toast.success('Listing deleted.');
      loadDashboard();
    } else {
      setError(data?.message || 'Could not delete listing.');
    }
  };

  const handleSanitizeNames = async () => {
    setSanitizing(true);
    setError('');
    setNotice('');
    try {
      const { ok, data } = await apiFetch('/api/admin/sanitize-pool-names', { method: 'POST' });
      if (!ok) {
        setError(data?.message || 'Cleanup failed.');
        return;
      }
      setNotice(data?.message || 'Channel names cleaned.');
      toast.success(data?.message || 'Channel names cleaned.');
      loadPool();
    } finally {
      setSanitizing(false);
    }
  };

  const handleDeduplicatePool = async () => {
    setDeduping(true);
    setError('');
    setNotice('');
    try {
      const { ok, data } = await apiFetch('/api/admin/deduplicate-pool', { method: 'POST' });
      if (!ok) {
        setError(data?.message || 'Deduplication failed.');
        return;
      }
      setNotice(data?.message || 'Duplicates removed.');
      toast.success(data?.message || 'Duplicates removed.');
      loadPool();
      loadDashboard();
    } finally {
      setDeduping(false);
    }
  };

  const openAddListing = () => {
    setListingForm(EMPTY_LISTING);
    setListingModalOpen(true);
  };

  const openEditListing = (p: any) => {
    setListingForm({
      id: p._id,
      senderName: p.senderName || '',
      contactMobile: p.contactMobile || '',
      zone: p.zone || '',
      division: p.division || '',
      station: p.station || '',
      department: p.department || 'Operating (Traffic)',
      post: p.post || '',
      gradePay: String(p.gradePay || '1800'),
      category: p.category || 'UR',
      wantedZones: (p.wantedZones || []).join(', '),
      wantedDivisions: (p.wantedDivisions || []).join(', '),
    });
    setListingModalOpen(true);
  };

  const handleSaveListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingListing(true);
    setError('');
    try {
      const payload = {
        senderName: listingForm.senderName,
        contactMobile: listingForm.contactMobile,
        zone: listingForm.zone,
        division: listingForm.division,
        station: listingForm.station,
        department: listingForm.department,
        post: listingForm.post,
        gradePay: listingForm.gradePay,
        category: listingForm.category,
        wantedZones: listingForm.wantedZones
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        wantedDivisions: listingForm.wantedDivisions
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };

      const url = listingForm.id
        ? `/api/admin/community-posts/${listingForm.id}`
        : '/api/admin/community-posts';
      const method = listingForm.id ? 'PATCH' : 'POST';

      const { ok, data } = await apiFetch(url, {
        method,
        body: JSON.stringify(payload),
      });
      if (!ok) {
        setError(data?.message || 'Could not save listing.');
        return;
      }
      toast.success(listingForm.id ? 'Listing updated!' : 'New listing added!');
      setListingModalOpen(false);
      loadPool();
      loadDashboard();
    } finally {
      setSavingListing(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!siteCfg) return;
    setSavingCfg(true);
    setError('');
    try {
      const { ok, data } = await apiFetch('/api/admin/config', {
        method: 'PUT',
        body: JSON.stringify(siteCfg),
      });
      if (!ok) {
        setError(data?.message || 'Could not save portal settings.');
        return;
      }
      setSiteCfg(data?.config || siteCfg);
      toast.success('Portal settings published live!');
      setNotice('Portal settings published live! Refresh or check Explore to see updates.');
    } finally {
      setSavingCfg(false);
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
    a.download = `irmutual_export_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (user?.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto mt-16 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-3xl p-10 text-center">
        <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <Lock size={32} />
        </div>
        <h2 className="text-2xl font-black text-slate-800 dark:text-white mb-2">Administrator Access Only</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          This area is restricted to authorized administrators only.
        </p>
      </div>
    );
  }

  const sec = stats.securityStatus;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white flex items-center gap-2.5">
            <ShieldCheck className="text-emerald-500" size={30} /> Admin Control Center
          </h1>
          <p className="text-slate-500 text-sm">
            No-code portal management, incremental smart importer, listings CRUD &amp; live security controls
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-start">
          <button
            onClick={handleClearCache}
            disabled={clearingCache}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={14} className={clearingCache ? 'animate-spin' : ''} /> Clear Cache
          </button>
          <button
            onClick={handleCsvExport}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs cursor-pointer"
          >
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800">
        {([
          ['overview', 'Overview & Users', ShieldCheck],
          ['import', 'Smart Importer', UploadCloud],
          ['pool', `Manage Listings (${stats.communityPostsCount || 0})`, Database],
          ['config', 'Site & Features', Sliders],
          ['audit', 'System & Audit', Activity],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
              tab === key
                ? 'bg-[#0A2E2E] dark:bg-teal-500 text-white dark:text-[#061D1D] shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-sm font-semibold">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-sm font-semibold">
          {notice}
        </div>
      )}

      {/* TAB 1: OVERVIEW & USERS */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <StatCard title="Employees" value={stats.totalUsers} icon={Users} color="text-blue-600" bg="bg-blue-50" />
            <StatCard title="Verified" value={stats.verifiedUsers} icon={CheckCircle2} color="text-emerald-600" bg="bg-emerald-50" />
            <StatCard title="HRMS Reqs" value={stats.activeRequests} icon={FileText} color="text-indigo-600" bg="bg-indigo-50" />
            <StatCard title="Pool Listings" value={stats.communityPostsCount || 0} icon={Database} color="text-purple-600" bg="bg-purple-50" />
            <StatCard title="Suspended" value={stats.suspendedUsers} icon={AlertTriangle} color="text-rose-600" bg="bg-rose-50" />
          </div>

          {/* Admin Security Shield Status */}
          <div className="obsidian-vault text-white rounded-3xl p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2.5">
              <KeyRound className="text-amber-300" size={22} />
              <h3 className="font-bold text-lg">Admin Security Shield Status</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <SecurityBadge
                label=".env Direct Admin Login"
                active={Boolean(sec?.envAdminConfigured)}
                detail={sec?.envAdminConfigured ? `Active (${sec?.envAdminId}) • Zero signup` : 'Set ADMIN_HRMS_ID & ADMIN_PASSWORD in .env'}
              />
              <SecurityBadge label="Live DB Role Check" active={Boolean(sec?.dbRoleCheckEnabled ?? true)} detail="Re-verified per request" />
              <SecurityBadge label="Brute-Force Lockout" active={Boolean(sec?.bruteForceLockoutEnabled ?? true)} detail="5 fails → 15 min lock" />
              <SecurityBadge
                label="2FA Admin PIN"
                active={Boolean(sec?.adminPinEnabled)}
                detail={sec?.adminPinEnabled ? 'Active (timing-safe)' : 'Optional — set ADMIN_SECURITY_PIN in .env'}
              />
            </div>
          </div>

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
                    stats.recentUsers.map((u: any) => {
                      const isLocked = u.lockUntil && new Date(u.lockUntil).getTime() > Date.now();
                      return (
                        <tr key={u._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                          <td className="px-5 py-3.5">
                            <div className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
                              {u.name}
                              {isLocked && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">LOCKED</span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500">{u.role}</div>
                          </td>
                          <td className="px-5 py-3.5 font-mono text-xs font-bold">{u.hrmsId}</td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                u.status === 'Verified'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : u.status === 'Suspended'
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-amber-100 text-amber-700'
                              }`}
                            >
                              {u.status}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                            {isLocked && (
                              <button
                                onClick={() => handleUnlockUser(u._id)}
                                className="px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Unlock size={11} /> Unlock
                              </button>
                            )}
                            {!u.isVerified && u.status !== 'Suspended' && (
                              <button
                                onClick={() => handleUserAction(u._id, 'verify')}
                                className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold cursor-pointer"
                              >
                                Verify
                              </button>
                            )}
                            {u.status !== 'Suspended' && u.role !== 'admin' && (
                              <button
                                onClick={() => handleUserAction(u._id, 'suspend')}
                                className="px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Ban size={11} /> Suspend
                              </button>
                            )}
                            {u.status === 'Suspended' && (
                              <button
                                onClick={() => handleUserAction(u._id, 'restore')}
                                className="px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw size={11} /> Restore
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
      )}

      {/* TAB 2: SMART INCREMENTAL IMPORTER */}
      {tab === 'import' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-800 dark:text-indigo-200 font-medium">
            <strong>Smart Incremental Importer:</strong> Re-uploading the same group export automatically checks existing database fingerprints and selects <strong>only NEW entries</strong> — zero duplicate reposts!
          </div>
          <BulkChatImporter onImported={loadDashboard} />
        </div>
      )}

      {/* TAB 3: MANAGE LISTINGS (CRUD + DEDUPLICATE + CLEAN NAMES) */}
      {tab === 'pool' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-800 dark:text-white">Manage Listings ({poolTotal.toLocaleString()})</h3>
              <p className="text-xs text-slate-500">Add, edit, deduplicate, clean channel names, or remove directory listings without touching code</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={openAddListing}
                className="px-3.5 py-2 bg-[#0A2E2E] hover:bg-[#072222] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} /> Add Listing
              </button>
              <button
                onClick={handleDeduplicatePool}
                disabled={deduping}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Sparkles size={14} /> {deduping ? 'Deduplicating…' : 'Deduplicate DB'}
              </button>
              <button
                onClick={handleSanitizeNames}
                disabled={sanitizing}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {sanitizing ? 'Cleaning…' : 'Clean Names'}
              </button>
              <button
                onClick={() => setReportedOnly((r) => !r)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                  reportedOnly
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                }`}
              >
                {reportedOnly ? 'Showing Reported' : 'Flagged / Reported'}
              </button>
              <div className="relative w-full sm:w-52">
                <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
                <input
                  value={poolSearch}
                  onChange={(e) => setPoolSearch(e.target.value)}
                  placeholder="Search division, zone, post..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                />
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-[10px] uppercase font-black text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Current</th>
                  <th className="px-4 py-3">Wanted</th>
                  <th className="px-4 py-3">Post / GP</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {poolLoading ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading listings...</td></tr>
                ) : poolItems.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No listings found.</td></tr>
                ) : (
                  poolItems.map((p) => (
                    <tr key={p._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold text-slate-800 dark:text-white">
                        <div className="flex items-center gap-1.5">
                          <span>{p.senderName}</span>
                          {Number(p.reportCount) > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-black">
                              ⚑ {p.reportCount}
                            </span>
                          )}
                        </div>
                        {p.contactMobile && <div className="font-mono text-[10px] text-slate-500">{p.contactMobile}</div>}
                      </td>
                      <td className="px-4 py-3">{p.zone} ({p.division})</td>
                      <td className="px-4 py-3 truncate max-w-[160px]">{(p.wantedZones || []).join(', ') || '—'}</td>
                      <td className="px-4 py-3">{p.post} • GP {p.gradePay}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase text-[10px]">
                          {p.source}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                        <button
                          onClick={() => openEditListing(p)}
                          className="text-indigo-600 hover:text-indigo-800 p-1 cursor-pointer"
                          title="Edit listing"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          onClick={() => handleDeletePoolPost(p._id)}
                          className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                          title="Delete listing"
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: NO-CODE SITE & FEATURES CONTROL CENTER */}
      {tab === 'config' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="font-bold text-lg text-slate-800 dark:text-white">No-Code Site &amp; Feature Controls</h3>
              <p className="text-xs text-slate-500">Changes publish immediately to all users — no code edit or redeploy required</p>
            </div>
            <button
              onClick={handleSaveConfig}
              disabled={savingCfg || !siteCfg}
              className="px-5 py-2.5 bg-[#0A2E2E] hover:bg-[#072222] text-white rounded-xl font-bold text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Save size={15} /> {savingCfg ? 'Saving…' : 'Save & Publish Live'}
            </button>
          </div>

          {!siteCfg ? (
            <div className="py-12 text-center text-slate-400 text-sm">Loading portal configuration…</div>
          ) : (
            <div className="space-y-6">
              {/* Brand & Announcement */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Portal Name</label>
                  <input
                    value={siteCfg.siteName || ''}
                    onChange={(e) => setSiteCfg({ ...siteCfg, siteName: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Tagline</label>
                  <input
                    value={siteCfg.siteTagline || ''}
                    onChange={(e) => setSiteCfg({ ...siteCfg, siteTagline: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none"
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-800 dark:text-white">Live Announcement Banner</span>
                  <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(siteCfg.announcement?.enabled)}
                      onChange={(e) =>
                        setSiteCfg({
                          ...siteCfg,
                          announcement: { ...siteCfg.announcement, enabled: e.target.checked },
                        })
                      }
                    />
                    Show to All Users
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    value={siteCfg.announcement?.text || ''}
                    onChange={(e) =>
                      setSiteCfg({
                        ...siteCfg,
                        announcement: { ...siteCfg.announcement, text: e.target.value },
                      })
                    }
                    placeholder="e.g. New NWR & WCR mutual transfer listings updated today!"
                    className="sm:col-span-3 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm outline-none"
                  />
                  <select
                    value={siteCfg.announcement?.tone || 'info'}
                    onChange={(e) =>
                      setSiteCfg({
                        ...siteCfg,
                        announcement: { ...siteCfg.announcement, tone: e.target.value },
                      })
                    }
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-semibold outline-none"
                  >
                    <option value="info">Info (Teal)</option>
                    <option value="success">Success (Emerald)</option>
                    <option value="warning">Alert (Amber)</option>
                  </select>
                </div>
              </div>

              {/* Feature Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <ToggleCard
                  label="Mask Guest Contacts"
                  desc="Hide phone numbers until users sign in"
                  checked={Boolean(siteCfg.maskGuestContacts)}
                  onChange={(v) => setSiteCfg({ ...siteCfg, maskGuestContacts: v })}
                />
                <ToggleCard
                  label="Pool Listings in Chains"
                  desc="Include directory pool in 2/3/4-way loops"
                  checked={Boolean(siteCfg.includePoolInChains)}
                  onChange={(v) => setSiteCfg({ ...siteCfg, includePoolInChains: v })}
                />
                <ToggleCard
                  label="Default Nearby Search"
                  desc="Show adjacent divisions automatically"
                  checked={Boolean(siteCfg.defaultIncludeNearby)}
                  onChange={(v) => setSiteCfg({ ...siteCfg, defaultIncludeNearby: v })}
                />
                <ToggleCard
                  label="Maintenance Notice"
                  desc="Display maintenance alert strip"
                  checked={Boolean(siteCfg.maintenanceMode)}
                  onChange={(v) => setSiteCfg({ ...siteCfg, maintenanceMode: v })}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Listing Auto-Expiry (Days: 15–365)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={365}
                    value={siteCfg.listingExpiryDays || 90}
                    onChange={(e) => setSiteCfg({ ...siteCfg, listingExpiryDays: Number(e.target.value) || 90 })}
                    className="w-40 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Google Search Console Verification Code
                  </label>
                  <input
                    value={siteCfg.googleSiteVerification || ''}
                    onChange={(e) => setSiteCfg({ ...siteCfg, googleSiteVerification: e.target.value })}
                    placeholder="Paste meta tag content value (optional)"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono outline-none"
                  />
                  <div className="text-[10px] text-slate-500 mt-1">
                    Sitemap URL: <code className="font-mono">/sitemap.xml</code> • Robots: <code className="font-mono">/robots.txt</code>
                  </div>
                </div>
              </div>

              {/* Quick Suggestions Editor */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Hero Quick Search Pills</div>
                <div className="flex flex-wrap gap-2">
                  {(siteCfg.quickSuggestions || []).map((pill: string, idx: number) => (
                    <span
                      key={`${pill}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                    >
                      {pill}
                      <button
                        type="button"
                        onClick={() =>
                          setSiteCfg({
                            ...siteCfg,
                            quickSuggestions: siteCfg.quickSuggestions.filter((_: any, i: number) => i !== idx),
                          })
                        }
                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2 max-w-md">
                  <input
                    value={newSuggestion}
                    onChange={(e) => setNewSuggestion(e.target.value)}
                    placeholder="Add chip (e.g. Jaipur ALP 1900)"
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = newSuggestion.trim();
                      if (!val) return;
                      setSiteCfg({
                        ...siteCfg,
                        quickSuggestions: [...(siteCfg.quickSuggestions || []), val],
                      });
                      setNewSuggestion('');
                    }}
                    className="px-3.5 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Featured Corridors Editor */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Scrolling Corridor Marquee</div>
                <div className="flex flex-wrap gap-2">
                  {(siteCfg.featuredCorridors || []).map((c: any, idx: number) => (
                    <span
                      key={`${c.label}-${idx}`}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                    >
                      <span className="font-mono font-bold">{c.label}</span>
                      <span className="text-slate-500 text-[10px]">({c.query})</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSiteCfg({
                            ...siteCfg,
                            featuredCorridors: siteCfg.featuredCorridors.filter((_: any, i: number) => i !== idx),
                          })
                        }
                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 max-w-2xl">
                  <input
                    value={newCorridor.label}
                    onChange={(e) => setNewCorridor({ ...newCorridor, label: e.target.value })}
                    placeholder="Label (e.g. AII ⇄ JP)"
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                  />
                  <input
                    value={newCorridor.query}
                    onChange={(e) => setNewCorridor({ ...newCorridor, query: e.target.value })}
                    placeholder="Query (e.g. Ajmer to Jaipur)"
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                  />
                  <input
                    value={newCorridor.tag}
                    onChange={(e) => setNewCorridor({ ...newCorridor, tag: e.target.value })}
                    placeholder="Tag (e.g. NWR)"
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCorridor.label.trim() || !newCorridor.query.trim()) return;
                      setSiteCfg({
                        ...siteCfg,
                        featuredCorridors: [...(siteCfg.featuredCorridors || []), { ...newCorridor }],
                      });
                      setNewCorridor({ label: '', query: '', tag: '' });
                    }}
                    className="px-3.5 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Add Corridor
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: SYSTEM HEALTH & AUDIT */}
      {tab === 'audit' && (
        <div className="space-y-5">
          {health && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatCard title="Uptime (sec)" value={health.uptimeSeconds || 0} icon={Activity} color="text-emerald-600" bg="bg-emerald-50" />
              <StatCard title="RSS Memory MB" value={health.memoryMb?.rss || 0} icon={Database} color="text-indigo-600" bg="bg-indigo-50" />
              <StatCard title="Heap Used MB" value={health.memoryMb?.heapUsed || 0} icon={Sparkles} color="text-amber-600" bg="bg-amber-50" />
              <StatCard title="Cache Entries" value={health.cache?.size || 0} icon={RefreshCw} color="text-teal-600" bg="bg-teal-50" />
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
            <h3 className="font-bold text-slate-800 dark:text-white mb-4">Recent Security Audit Logs</h3>
            <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
              {(stats.auditLogs || []).length === 0 ? (
                <div className="text-slate-400">No audit entries yet.</div>
              ) : (
                stats.auditLogs.map((log: any) => (
                  <div key={log._id} className="flex flex-col sm:flex-row sm:justify-between gap-1 py-2 border-b border-slate-100 dark:border-slate-800">
                    <span>
                      <strong className="font-mono">{log.actorHrmsId}</strong> —{' '}
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">{log.action}</span>{' '}
                      {log.target ? `(${log.target})` : ''}
                      {log.meta?.ip ? <span className="text-slate-400"> • IP {log.meta.ip}</span> : ''}
                    </span>
                    <span className="text-slate-400 shrink-0">{new Date(log.createdAt).toLocaleString('en-IN')}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT LISTING MODAL */}
      {listingModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setListingModalOpen(false);
          }}
        >
          <form
            onSubmit={handleSaveListing}
            className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-slate-800 dark:text-white">
                {listingForm.id ? 'Edit Listing' : 'Add New Listing'}
              </h3>
              <button type="button" onClick={() => setListingModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X size={20} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                required
                placeholder="Display Name"
                value={listingForm.senderName}
                onChange={(e) => setListingForm({ ...listingForm, senderName: e.target.value })}
                className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
              />
              <input
                placeholder="Mobile (10 digits, optional)"
                value={listingForm.contactMobile}
                onChange={(e) => setListingForm({ ...listingForm, contactMobile: e.target.value })}
                className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
              />
              <select
                value={listingForm.zone}
                onChange={(e) => setListingForm({ ...listingForm, zone: e.target.value })}
                className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
              >
                {RAILWAY_ZONES.map((z) => (
                  <option key={z.code} value={z.name}>{z.name}</option>
                ))}
              </select>
              <input
                placeholder="Division (e.g. Jaipur)"
                value={listingForm.division}
                onChange={(e) => setListingForm({ ...listingForm, division: e.target.value })}
                className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
              />
              <input
                placeholder="Station Code (optional)"
                value={listingForm.station}
                onChange={(e) => setListingForm({ ...listingForm, station: e.target.value })}
                className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
              />
              <select
                value={listingForm.department}
                onChange={(e) => setListingForm({ ...listingForm, department: e.target.value })}
                className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
              >
                {RAILWAY_DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <input
                placeholder="Post (e.g. ALP)"
                value={listingForm.post}
                onChange={(e) => setListingForm({ ...listingForm, post: e.target.value })}
                className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
              />
              <select
                value={listingForm.gradePay}
                onChange={(e) => setListingForm({ ...listingForm, gradePay: e.target.value })}
                className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
              >
                {PAY_LEVELS.map((p) => (
                  <option key={p.gradePay} value={p.gradePay}>{p.label}</option>
                ))}
              </select>
              <select
                value={listingForm.category}
                onChange={(e) => setListingForm({ ...listingForm, category: e.target.value })}
                className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
              >
                {SOCIAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                placeholder="Wanted Zones (comma-separated)"
                value={listingForm.wantedZones}
                onChange={(e) => setListingForm({ ...listingForm, wantedZones: e.target.value })}
                className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
              />
              <input
                placeholder="Wanted Divisions (comma-separated)"
                value={listingForm.wantedDivisions}
                onChange={(e) => setListingForm({ ...listingForm, wantedDivisions: e.target.value })}
                className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setListingModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingListing}
                className="px-5 py-2 bg-[#0A2E2E] text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {savingListing ? 'Saving…' : 'Save Listing'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function ToggleCard({
  label,
  desc,
  checked,
  onChange,
}: {
  label: string;
  desc: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex flex-col gap-1 cursor-pointer">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-800 dark:text-white">{label}</span>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-[#0D6B5E]" />
      </div>
      <span className="text-[11px] text-slate-500">{desc}</span>
    </label>
  );
}

function SecurityBadge({ label, active, detail }: { label: string; active: boolean; detail: string }) {
  return (
    <div className={`p-3.5 rounded-2xl border ${active ? 'bg-emerald-500/15 border-emerald-400/30' : 'bg-amber-500/15 border-amber-400/30'}`}>
      <div className="flex items-center justify-between gap-2 font-bold text-white">
        <span>{label}</span>
        <span className={`w-2 h-2 rounded-full ${active ? 'bg-emerald-400' : 'bg-amber-400'}`} />
      </div>
      <div className={`text-[11px] mt-1 ${active ? 'text-emerald-200' : 'text-amber-200'}`}>{detail}</div>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, color, bg }: any) {
  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center gap-3">
      <div className={`w-10 h-10 ${bg} ${color} rounded-xl flex items-center justify-center shrink-0`}>
        <Icon size={18} />
      </div>
      <div>
        <div className="text-[10px] font-bold text-slate-400 uppercase">{title}</div>
        <div className="text-xl font-black text-slate-800 dark:text-white">{Number(value || 0).toLocaleString()}</div>
      </div>
    </div>
  );
}
