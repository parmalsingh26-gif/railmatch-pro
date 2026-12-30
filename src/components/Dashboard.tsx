import React, { useEffect, useState } from 'react';
import {
  Users,
  Activity,
  ShieldCheck,
  Map,
  ArrowRight,
  FileText,
  Sparkles,
  TrendingUp,
  Search,
  Settings,
  MessageCircle,
  Copy,
  Send,
  Share2,
  Radar,
  RefreshCw,
  Bell,
} from 'lucide-react';
import { toast } from 'sonner';
import { useUser } from '../context/UserContext';
import { apiFetch, buildWhatsAppTransferMessage, escapeHtml, openPrintableDocument } from '../lib/api';
import { getPayLevelLabel } from '../data/railwayMasterData';

export default function Dashboard({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { user, transferRequest } = useUser();
  const [stats, setStats] = useState({
    activeRequests: 0,
    communityPosts: 0,
    verifiedUsers: 0,
    connectionsAccepted: 0,
    zonesCovered: 18,
    source: 'loading',
  });
  const [insights, setInsights] = useState<any>(null);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [recentMatches, setRecentMatches] = useState<any[]>([]);
  const [autoMatchEnabled, setAutoMatchEnabled] = useState<boolean>(true);
  const [scanningMatches, setScanningMatches] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  useEffect(() => {
    apiFetch('/api/stats').then(({ ok, data }) => {
      if (ok && data) setStats(data);
    });
    apiFetch('/api/analytics/insights').then(({ ok, data }) => {
      if (ok && data) setInsights(data);
    });
    apiFetch('/api/alerts').then(({ ok, data }) => {
      if (ok && Array.isArray(data?.alerts)) setAlerts(data.alerts);
    });
    if (user?.hrmsId) {
      apiFetch(`/api/notifications/${user.hrmsId}`).then(({ ok, data }) => {
        if (ok && Array.isArray(data?.notifications)) {
          setRecentMatches(data.notifications.filter((n: any) => n.type === 'match_found').slice(0, 3));
        }
      });
    }
  }, [user?.hrmsId]);

  useEffect(() => {
    if (typeof (transferRequest as any)?.autoMatchEnabled === 'boolean') {
      setAutoMatchEnabled((transferRequest as any).autoMatchEnabled);
    }
  }, [transferRequest]);

  const handleToggleAutoMatch = async () => {
    const nextVal = !autoMatchEnabled;
    setAutoMatchEnabled(nextVal);
    const { ok, data } = await apiFetch('/api/notifications/auto-match-preference', {
      method: 'PATCH',
      body: JSON.stringify({ enabled: nextVal }),
    });
    if (ok) {
      toast.success(nextVal ? 'Auto-Match Radar ON — you will get NEW match alerts automatically!' : 'Auto-Match Radar paused.');
    } else {
      setAutoMatchEnabled(!nextVal);
      toast.error(data?.message || 'Could not update Auto-Match setting.');
    }
  };

  const handleScanForMatches = async () => {
    if (scanningMatches) return;
    setScanningMatches(true);
    try {
      const { ok, data } = await apiFetch('/api/notifications/scan-now', { method: 'POST' });
      if (ok && data) {
        if (Array.isArray(data.notifications)) {
          setRecentMatches(data.notifications.filter((n: any) => n.type === 'match_found').slice(0, 3));
        }
        if (data.newCount > 0) {
          toast.success(`${data.newCount} NEW match notification(s) sent to your bell inbox!`);
        } else {
          toast.info(`Scanned ${data.directFound || 0} direct & ${data.chainsFound || 0} chain matches — no new duplicates.`);
        }
      } else {
        toast.error(data?.message || 'Scan failed — please try again.');
      }
    } finally {
      setScanningMatches(false);
    }
  };

  const handleDeleteAlert = async (id: string) => {
    const { ok } = await apiFetch(`/api/alerts/${id}`, { method: 'DELETE' });
    if (ok) {
      setAlerts((prev) => prev.filter((a) => a._id !== id));
    }
  };

  const shareText = buildWhatsAppTransferMessage(user, transferRequest);
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const handleCopyShare = () => {
    navigator.clipboard.writeText(shareText);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  };

  const handlePrintNOC = () => {
    if (!user) return;
    const html = `
      <h1>Application for Mutual Transfer (IREM Vol-I Para 226)</h1>
      <div class="row"><span class="label">1. Name of Employee:</span> ${escapeHtml(user.name)}</div>
      <div class="row"><span class="label">2. HRMS ID:</span> ${escapeHtml(user.hrmsId)}</div>
      <div class="row"><span class="label">3. Category / Medical:</span> ${escapeHtml(transferRequest?.category || 'UR')} / ${escapeHtml(user.medicalCategory || 'B1')}</div>
      <div class="row"><span class="label">4. Present Posting:</span> ${escapeHtml(transferRequest?.station || '-')}, ${escapeHtml(transferRequest?.division || '-')} Division, ${escapeHtml(transferRequest?.zone || '-')}</div>
      <div class="row"><span class="label">5. Department & Post:</span> ${escapeHtml(transferRequest?.department || '-')} — ${escapeHtml(transferRequest?.post || '-')} (${escapeHtml(getPayLevelLabel(transferRequest?.gradePay || ''))})</div>
      <div class="row"><span class="label">6. Wanted Zones:</span> ${escapeHtml((transferRequest?.wantedZones || []).join(', ') || '-')}</div>
      <div class="box">
        <strong>Declaration (RBE 131/2017 & 08/2019):</strong><br/>
        I hereby declare that I am willing to go on mutual transfer with __________________________ (HRMS ID: ______________) on my own request. I unconditionally accept bottom seniority in the receiving unit and acknowledge that withdrawal after issue of transfer orders is strictly prohibited.
      </div>
      <div class="footer">
        <div>Date: ${escapeHtml(new Date().toLocaleDateString('en-IN'))}</div>
        <div>Signature of Employee</div>
      </div>
    `;
    openPrintableDocument(`Mutual Transfer Application - ${user.hrmsId}`, html);
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="rail-dot-grid rounded-3xl p-6 sm:p-8 text-white shadow-xl border border-slate-800/80 relative overflow-hidden">
        <div className="relative z-10">
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-300 mb-2">
            Employee Workspace
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-2">
            Welcome back, {(user?.name || 'Employee').split(' ')[0]}
          </h2>
          <p className="text-slate-300 max-w-xl text-sm sm:text-base">
            {user?.isVerified
              ? 'Your profile is verified. Explore direct (2-way) and chain (3-way / 4-way) mutual transfer matches validated under IREM Vol-I Para 226.'
              : 'Your transfer request is live across the national directory. Browse exact and adjacent divisions anytime.'}
          </p>
          <div className="flex flex-wrap gap-3 mt-6">
            <button
              onClick={() => onNavigate('matchmaker')}
              className="bg-[#FAF6EF] text-[#0F4C4C] px-5 py-2.5 rounded-xl font-bold shadow-sm hover:bg-white transition-colors flex items-center gap-2 text-sm cursor-pointer"
            >
              View Matches <ArrowRight size={16} />
            </button>
            <button
              onClick={() => onNavigate('explore')}
              className="bg-[#C05A2B] text-white px-5 py-2.5 rounded-xl font-semibold hover:bg-[#A64B22] transition-colors flex items-center gap-2 text-sm shadow-sm cursor-pointer"
            >
              <Sparkles size={15} /> Explore Directory
            </button>
            <button
              onClick={() => onNavigate('search')}
              className="bg-white/10 border border-white/20 text-white px-5 py-2.5 rounded-xl font-semibold hover:bg-white/15 transition-colors flex items-center gap-2 text-sm cursor-pointer"
            >
              <Search size={15} /> Advanced Filters
            </button>
          </div>
        </div>
      </div>

      {/* Live Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          icon={Users}
          title="Registered Requests"
          value={stats.activeRequests.toLocaleString()}
          color="text-[#0A1628] dark:text-sky-300"
          bg="bg-slate-100 dark:bg-slate-800"
        />
        <StatCard
          icon={MessageCircle}
          title="Active Directory"
          value={(stats.communityPosts || 0).toLocaleString()}
          color="text-blue-600 dark:text-blue-400"
          bg="bg-blue-50 dark:bg-blue-950/60"
        />
        <StatCard
          icon={Activity}
          title="Connected Pairs"
          value={stats.connectionsAccepted.toLocaleString()}
          color="text-emerald-600 dark:text-emerald-400"
          bg="bg-emerald-50 dark:bg-emerald-950/60"
        />
        <StatCard
          icon={Map}
          title="Zones Covered"
          value={String(stats.zonesCovered || 18)}
          color="text-amber-700 dark:text-amber-400"
          bg="bg-amber-50 dark:bg-amber-950/60"
        />
      </div>

      {stats.source === 'offline' && (
        <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-xs text-slate-600 dark:text-slate-300 font-medium">
          Directory metrics are syncing. Please check back in a few moments.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Autonomous Auto-Match Radar Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Radar size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                      Auto-Match Radar
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        autoMatchEnabled
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {autoMatchEnabled ? 'ON • Auto-Watching' : 'Paused'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {transferRequest
                      ? `Watching ${transferRequest.division} → ${(transferRequest.wantedDivisions?.[0] || transferRequest.wantedZones?.[0] || 'Open')} • ${transferRequest.post} (GP ₹${transferRequest.gradePay}). New data triggers instant NEW match alerts.`
                      : 'Save your transfer requirement in My Profile to enable automatic match notifications.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleAutoMatch}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                    autoMatchEnabled
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-slate-200 bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {autoMatchEnabled ? 'Pause' : 'Turn ON'}
                </button>
                <button
                  type="button"
                  onClick={handleScanForMatches}
                  disabled={scanningMatches || !transferRequest}
                  className="px-3.5 py-1.5 rounded-xl bg-[#0A2E2E] hover:bg-[#072222] dark:bg-teal-500 text-white dark:text-[#061D1D] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={12} className={scanningMatches ? 'animate-spin' : ''} />
                  {scanningMatches ? 'Scanning…' : 'Scan for New Matches Now'}
                </button>
              </div>
            </div>

            {recentMatches.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <span className="flex items-center gap-1">
                    <Bell size={11} className="text-emerald-600" /> Latest Auto-Matched Alerts
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('matchmaker')}
                    className="text-emerald-700 dark:text-teal-300 hover:underline cursor-pointer normal-case"
                  >
                    View in Matches →
                  </button>
                </div>
                <div className="grid gap-2">
                  {recentMatches.map((m: any) => (
                    <div
                      key={m._id}
                      onClick={() => onNavigate(m.actionTab === 'explore' ? 'explore' : 'matchmaker')}
                      className="p-3 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/50 flex items-center justify-between gap-3 cursor-pointer hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {!m.isRead && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black">
                              NEW
                            </span>
                          )}
                          <span className="text-xs font-bold text-slate-800 dark:text-white truncate">
                            {m.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {m.message}
                        </p>
                      </div>
                      <ArrowRight size={14} className="text-emerald-600 shrink-0" />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Active Transfer Profile */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
              <h3 className="font-bold text-slate-800 dark:text-white">Your Active Transfer Profile</h3>
              <button onClick={() => onNavigate('profile')} className="text-xs font-bold text-blue-600 hover:underline">
                Edit Profile
              </button>
            </div>
            <div className="p-6">
              {transferRequest ? (
                <div className="flex flex-col md:flex-row gap-4">
                  <div className="flex-1 bg-slate-50 dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700">
                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Current Posting</div>
                    <div className="font-bold text-slate-800 dark:text-white">{transferRequest.zone}</div>
                    <div className="text-slate-600 dark:text-slate-300 text-sm mt-0.5">
                      {transferRequest.division} Division • {transferRequest.station}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 text-xs mt-2">
                      {transferRequest.department} — {transferRequest.post} • {getPayLevelLabel(transferRequest.gradePay)}
                    </div>
                  </div>
                  <div className="flex-1 bg-blue-50 dark:bg-blue-950/40 p-4 rounded-xl border border-blue-100 dark:border-blue-900/50">
                    <div className="text-[11px] font-bold text-blue-500 uppercase tracking-wider mb-2">Wanted Zones</div>
                    <div className="flex flex-wrap gap-1.5">
                      {(transferRequest.wantedZones || []).map((z) => (
                        <span key={z} className="bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-200 text-xs px-2.5 py-1 rounded-lg font-semibold">
                          {z}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-slate-500 text-sm">
                  No active transfer request yet. Update your posting and preferences in My Profile.
                </div>
              )}
            </div>
          </div>

          {/* Shareable Transfer Summary Card */}
          <div className="bg-white dark:bg-[#111722] rounded-2xl border border-slate-200 dark:border-slate-800 rail-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 bg-[#0A1628]/5 dark:bg-white/10 text-[#0A1628] dark:text-sky-300 rounded-xl flex items-center justify-center">
                  <Share2 size={17} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm">Shareable Transfer Card</h3>
                  <p className="text-xs text-slate-500">Ready-to-share summary of your current posting and desired zones</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleCopyShare}
                  className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded-xl font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy size={13} /> {copiedShare ? 'Copied' : 'Copy Text'}
                </button>
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 bg-[#0A1628] hover:bg-[#162B4D] dark:bg-blue-600 text-white rounded-xl font-semibold text-xs flex items-center gap-1.5"
                >
                  <Send size={13} /> Share Link
                </a>
              </div>
            </div>
            <pre className="bg-slate-50 dark:bg-slate-800/70 p-3.5 rounded-xl text-[11px] font-mono text-slate-700 dark:text-slate-200 whitespace-pre-wrap border border-slate-200/70 dark:border-slate-700 max-h-40 overflow-y-auto">
              {shareText}
            </pre>
          </div>

          {/* Live Insights Panel */}
          <div className="bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-950/40 dark:to-purple-950/40 rounded-2xl border border-indigo-100 dark:border-indigo-900/50 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="text-indigo-600" size={20} />
                <h3 className="font-bold text-indigo-900 dark:text-indigo-200">Live Match Insights</h3>
              </div>
              <button onClick={() => onNavigate('suggestions')} className="text-xs font-bold text-indigo-600 hover:underline">
                View Full Report
              </button>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl shadow-xs border border-indigo-100/70 dark:border-slate-800 flex gap-3 items-start">
              <TrendingUp className="text-emerald-500 shrink-0 mt-0.5" size={18} />
              <div>
                <div className="font-bold text-slate-800 dark:text-white text-sm">
                  {insights?.directMutualCount > 0
                    ? `${insights.directMutualCount} Potential Direct Mutual Match(es) Found`
                    : `${insights?.demandForMyZone ?? 0} Employee(s) Seeking Your Zone`}
                </div>
                <p className="text-slate-600 dark:text-slate-300 text-xs mt-1 leading-relaxed">
                  {insights?.recommendations?.[0] ||
                    'Select multiple adjacent zones and import group chats to maximize 2-way & 3-way chain matches.'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 h-fit">
          <h3 className="font-bold text-slate-800 dark:text-white mb-4">Quick Actions</h3>
          <div className="space-y-2.5">
            <QuickAction icon={Sparkles} title="Smart Search & Nearby" desc="Find exact & nearby divisions" onClick={() => onNavigate('explore')} />
            <QuickAction icon={FileText} title="Print Mutual NOC Form" desc="Official Para 226 draft PDF" onClick={handlePrintNOC} />
            <QuickAction icon={Settings} title="Update Preferences" desc="Change wanted zones & cadre" onClick={() => onNavigate('profile')} />
            <QuickAction icon={ShieldCheck} title="What-If Rule Simulator" desc="Test IREM reversion & roster" onClick={() => onNavigate('rules')} />
            <QuickAction icon={Map} title="All-India Zone Demand" desc="18 zones live supply/demand" onClick={() => onNavigate('heatmap')} />
          </div>
          {alerts.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                Active Match Alerts ({alerts.length})
              </div>
              {alerts.map((a) => (
                <div
                  key={a._id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 dark:text-white truncate">{a.label}</div>
                    <div className="text-[10px] text-emerald-700 dark:text-emerald-300">
                      {a.matchCount ? `${a.matchCount} alert(s) triggered` : 'Watching live listings'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAlert(a._id)}
                    className="text-rose-600 hover:text-rose-800 font-bold text-[11px] px-2 py-0.5 cursor-pointer shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, title, value, color, bg }: any) {
  return (
    <div className="glass-layer-2 p-5 rounded-2xl flex items-center gap-4">
      <div className={`${bg} ${color} w-11 h-11 rounded-xl flex items-center justify-center shrink-0`}>
        <Icon size={22} />
      </div>
      <div className="min-w-0">
        <div className="text-xs font-semibold text-[#6E655E] dark:text-slate-400 truncate">{title}</div>
        <div className="text-xl sm:text-2xl font-extrabold text-[#1F1D1B] dark:text-white tabular-nums">{value}</div>
      </div>
    </div>
  );
}

function QuickAction({ icon: Icon, title, desc, onClick }: any) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors text-left group"
    >
      <div className="bg-slate-100 dark:bg-slate-800 p-2 rounded-lg group-hover:bg-blue-100 group-hover:text-blue-600 transition-colors">
        <Icon size={18} />
      </div>
      <div className="min-w-0">
        <div className="font-semibold text-sm text-slate-800 dark:text-white truncate">{title}</div>
        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{desc}</div>
      </div>
    </button>
  );
}
