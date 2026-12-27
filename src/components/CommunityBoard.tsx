import React, { useState, useEffect, useCallback } from 'react';
import {
  MessageCircle,
  UploadCloud,
  BookOpen,
  Search,
  MapPin,
  Phone,
  Copy,
  Flag,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Send,
  Smartphone,
  Monitor,
  Bot,
  Trash2,
} from 'lucide-react';
import BulkChatImporter from './BulkChatImporter';
import { useUser } from '../context/UserContext';
import { apiFetch } from '../lib/api';
import {
  PAY_LEVELS,
  RAILWAY_DEPARTMENTS,
  RAILWAY_ZONES,
  normalizeDepartment,
} from '../data/railwayMasterData';
import { RailwayRuleEngine, type MasterProfile } from '../railwayRuleEngine';

const SOURCE_BADGES: Record<string, { label: string; cls: string }> = {
  whatsapp: { label: 'WhatsApp', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  telegram: { label: 'Telegram', cls: 'bg-sky-100 text-sky-700 border-sky-200' },
  facebook: { label: 'Facebook', cls: 'bg-blue-100 text-blue-700 border-blue-200' },
  manual: { label: 'Manual', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export default function CommunityBoard({ initialSubTab = 'feed' }: { initialSubTab?: 'feed' | 'import' | 'guide' }) {
  const { user, transferRequest } = useUser();
  const [subTab, setSubTab] = useState<'feed' | 'import' | 'guide'>(initialSubTab);
  const [posts, setPosts] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [matchMyRoute, setMatchMyRoute] = useState(false);

  const [filters, setFilters] = useState({
    q: '',
    zone: '',
    wantedZone: '',
    department: '',
    gradePay: '',
    source: '',
  });

  const loadPosts = useCallback(
    async (pageNum: number = 1) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (matchMyRoute) {
          qs.set('matchMyProfile', 'true');
        } else {
          if (filters.zone) qs.set('zone', filters.zone);
          if (filters.wantedZone) qs.set('wantedZone', filters.wantedZone);
          if (filters.department) qs.set('department', filters.department);
          if (filters.gradePay) qs.set('gradePay', filters.gradePay);
        }
        if (filters.source) qs.set('source', filters.source);
        if (filters.q.trim()) qs.set('q', filters.q.trim());
        qs.set('page', String(pageNum));
        qs.set('limit', '15');

        const { ok, data } = await apiFetch(`/api/community/posts?${qs.toString()}`);
        if (ok && data) {
          setPosts(Array.isArray(data.items) ? data.items : []);
          setTotal(Number(data.total) || 0);
          setPage(Number(data.page) || pageNum);
          setHasMore(Boolean(data.hasMore));
        }
      } finally {
        setLoading(false);
      }
    },
    [filters, matchMyRoute]
  );

  // Debounce text search + instant reload for dropdowns
  useEffect(() => {
    if (subTab !== 'feed') return;
    const t = setTimeout(() => loadPosts(1), filters.q ? 300 : 0);
    return () => clearTimeout(t);
  }, [subTab, filters.q, filters.zone, filters.wantedZone, filters.department, filters.gradePay, filters.source, matchMyRoute, loadPosts]);

  const evaluateCompatibility = (post: any) => {
    if (!user || !transferRequest) return null;
    const uA: MasterProfile = {
      id: user._id,
      hrmsId: user.hrmsId,
      name: user.name,
      category: (transferRequest.category || 'UR') as any,
      appointedAgainstCategory: user.appointedAgainstCategory || (transferRequest.category as any),
      isPwBD: Boolean(user.isPwBD),
      spouseGround: Boolean(user.spouseGround),
      medicalCategory: (user.medicalCategory || 'B1') as any,
      educationalQualifications: user.educationalQualifications || [],
      initialAppointment: {
        gradePay: user.initialAppointment?.gradePay || transferRequest.gradePay,
        post: user.initialAppointment?.post || transferRequest.post,
        department: normalizeDepartment(transferRequest.department),
        recruitmentType: (user.recruitmentType || 'Direct Recruitment (RRB/RRC)') as any,
      },
      currentStatus: {
        gradePay: transferRequest.gradePay,
        post: transferRequest.post,
        isPromoted: Boolean(transferRequest.currentStatus?.isPromoted),
      },
      probationCompleted: transferRequest.probationCompleted ?? true,
      hasQuarters: Boolean(user.hasQuarters),
      hasPendingVigilanceOrDAR: Boolean(user.hasPendingVigilanceOrDAR),
    };

    const uB: MasterProfile = {
      id: post._id,
      name: post.senderName,
      category: (post.category || 'UR') as any,
      isPwBD: false,
      medicalCategory: (user.medicalCategory || 'B1') as any,
      educationalQualifications: [],
      initialAppointment: {
        gradePay: post.gradePay,
        post: post.post || 'Unspecified',
        department: normalizeDepartment(post.department),
        recruitmentType: 'Direct Recruitment (RRB/RRC)',
      },
      currentStatus: {
        gradePay: post.gradePay,
        post: post.post || 'Unspecified',
        isPromoted: false,
      },
      probationCompleted: true,
    };

    return RailwayRuleEngine.evaluateMatch(uA, uB);
  };

  const handleReport = async (id: string) => {
    const { ok, data } = await apiFetch(`/api/community/posts/${id}/report`, { method: 'POST' });
    setFeedback(data?.message || (ok ? 'Reported.' : 'Could not report post.'));
    if (ok && data?.hidden) {
      setPosts((prev) => prev.filter((p) => p._id !== id));
    }
    setTimeout(() => setFeedback(''), 3500);
  };

  const handleDelete = async (id: string) => {
    const { ok, data } = await apiFetch(`/api/community/posts/${id}`, { method: 'DELETE' });
    if (ok) {
      setPosts((prev) => prev.filter((p) => p._id !== id));
      setTotal((t) => Math.max(0, t - 1));
      setFeedback('Post deleted.');
    } else {
      setFeedback(data?.message || 'Could not delete post.');
    }
    setTimeout(() => setFeedback(''), 3000);
  };

  const copyPostText = (text: string) => {
    navigator.clipboard.writeText(text);
    setFeedback('Original post copied to clipboard!');
    setTimeout(() => setFeedback(''), 2500);
  };

  const buildWhatsAppLink = (post: any) => {
    const mobile = String(post.contactMobile || '').replace(/\D/g, '');
    if (mobile.length !== 10) return null;
    const intro = `Namaste ${post.senderName || ''}, maine aapka mutual transfer post (${post.zone} → ${(post.wantedZones || []).join('/')}) IRMutual (irmutual.in) par dekha. Mera posting ${transferRequest?.zone || ''} (${transferRequest?.division || ''}, ${transferRequest?.post || ''}, GP ${transferRequest?.gradePay || ''}) hai. Kya aap interested hain?`;
    return `https://wa.me/91${mobile}?text=${encodeURIComponent(intro)}`;
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-700 rounded-3xl p-6 sm:p-7 text-white shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black flex items-center gap-2.5">
            <MessageCircle size={28} /> WhatsApp / Telegram Group Hub
          </h1>
          <p className="text-emerald-50 text-sm mt-1 max-w-2xl">
            Search transfer posts collected from WhatsApp, Telegram &amp; Facebook groups in one place — or upload group exports to make them searchable for every railway employee.
          </p>
        </div>
        <div className="bg-white/15 backdrop-blur-xs rounded-2xl px-4 py-2.5 text-center shrink-0">
          <div className="text-2xl font-black">{total.toLocaleString()}</div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-100">Group Posts</div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <button
          onClick={() => setSubTab('feed')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
            subTab === 'feed' ? 'bg-slate-900 dark:bg-emerald-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Search size={15} /> Search Group Posts
        </button>
        <button
          onClick={() => setSubTab('import')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
            subTab === 'import' ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <UploadCloud size={15} /> Bulk Import (.txt / .json)
        </button>
        <button
          onClick={() => setSubTab('guide')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
            subTab === 'guide' ? 'bg-slate-900 dark:bg-sky-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <BookOpen size={15} /> Data Collection Guide
        </button>
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-sm font-semibold">
          {feedback}
        </div>
      )}

      {/* SUB-TAB 1: Feed & Search */}
      {subTab === 'feed' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 relative">
                <Search className="absolute left-3.5 top-2.5 text-slate-400" size={17} />
                <input
                  value={filters.q}
                  onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
                  placeholder="Search station, division, post, name, group..."
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <button
                onClick={() => setMatchMyRoute((m) => !m)}
                disabled={!transferRequest}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all border ${
                  matchMyRoute
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                } disabled:opacity-50`}
              >
                <Sparkles size={15} /> {matchMyRoute ? 'Showing My Route Matches' : 'Match My Route'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              <select
                disabled={matchMyRoute}
                value={filters.zone}
                onChange={(e) => setFilters((f) => ({ ...f, zone: e.target.value }))}
                className="border border-slate-200 dark:border-slate-700 rounded-xl p-2 bg-white dark:bg-slate-800 text-xs font-medium disabled:opacity-50"
              >
                <option value="">Any Current Zone</option>
                {RAILWAY_ZONES.map((z) => (
                  <option key={z.code} value={z.name}>
                    {z.name} ({z.code})
                  </option>
                ))}
              </select>
              <select
                disabled={matchMyRoute}
                value={filters.wantedZone}
                onChange={(e) => setFilters((f) => ({ ...f, wantedZone: e.target.value }))}
                className="border border-slate-200 dark:border-slate-700 rounded-xl p-2 bg-white dark:bg-slate-800 text-xs font-medium disabled:opacity-50"
              >
                <option value="">Any Wanted Zone</option>
                {RAILWAY_ZONES.map((z) => (
                  <option key={z.code} value={z.name}>
                    {z.name} ({z.code})
                  </option>
                ))}
              </select>
              <select
                disabled={matchMyRoute}
                value={filters.department}
                onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value }))}
                className="border border-slate-200 dark:border-slate-700 rounded-xl p-2 bg-white dark:bg-slate-800 text-xs font-medium disabled:opacity-50"
              >
                <option value="">All Departments</option>
                {RAILWAY_DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                disabled={matchMyRoute}
                value={filters.gradePay}
                onChange={(e) => setFilters((f) => ({ ...f, gradePay: e.target.value }))}
                className="border border-slate-200 dark:border-slate-700 rounded-xl p-2 bg-white dark:bg-slate-800 text-xs font-medium disabled:opacity-50"
              >
                <option value="">All Pay Levels</option>
                {PAY_LEVELS.map((p) => (
                  <option key={p.gradePay} value={p.gradePay}>
                    {p.label}
                  </option>
                ))}
              </select>
              <select
                value={filters.source}
                onChange={(e) => setFilters((f) => ({ ...f, source: e.target.value }))}
                className="border border-slate-200 dark:border-slate-700 rounded-xl p-2 bg-white dark:bg-slate-800 text-xs font-medium"
              >
                <option value="">All Sources</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="telegram">Telegram</option>
                <option value="facebook">Facebook</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="p-14 text-center text-slate-500">
              <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              Loading group transfer posts...
            </div>
          ) : posts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 py-16 px-6 text-center space-y-3">
              <MessageCircle size={48} className="mx-auto text-slate-300" />
              <h3 className="font-bold text-slate-700 dark:text-slate-200">No group posts found</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {matchMyRoute
                  ? 'Abhi aapke exact route par koi WhatsApp/Telegram post import nahi hua hai. Bulk Import tab se group export upload karein!'
                  : 'Upload a WhatsApp (.txt) or Telegram (result.json) group export to populate searchable mutual transfer posts.'}
              </p>
              <button
                onClick={() => setSubTab('import')}
                className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl font-bold text-xs hover:bg-indigo-700"
              >
                <UploadCloud size={15} /> Import Group Chat Export
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {posts.map((post) => {
                const badge = SOURCE_BADGES[post.source] || SOURCE_BADGES.whatsapp;
                const ev = evaluateCompatibility(post);
                const waUrl = !post.phoneLocked ? buildWhatsAppLink(post) : null;
                const expanded = expandedId === post._id;
                const canDelete = user?.role === 'admin' || (post.importedBy && String(post.importedBy) === user?._id);

                return (
                  <div
                    key={post._id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 space-y-3 hover:shadow-md transition-all"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                          {post.sourceGroup}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          • {new Date(post.postedAt || post.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {ev && (
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                              !ev.isEligible
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : ev.requiresReversion
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {!ev.isEligible ? <ShieldAlert size={11} /> : ev.requiresReversion ? <AlertTriangle size={11} /> : <CheckCircle2 size={11} />}
                            {ev.compatibilityScore}% Match
                          </span>
                        )}
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                          {post.confidence}% parsed
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                      <div className="min-w-0 lg:w-60">
                        <div className="font-bold text-slate-800 dark:text-white text-sm truncate">{post.senderName}</div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {post.department} • {post.post}
                        </div>
                        <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mt-1">
                          GP ₹{post.gradePay} • {post.category} {post.hrmsId ? `• ${post.hrmsId}` : ''}
                        </div>
                      </div>

                      <div className="flex-1 bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 border border-slate-200/70 dark:border-slate-700 grid sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <div className="text-[10px] font-black text-slate-400 uppercase flex items-center gap-1">
                            <MapPin size={10} /> Current Posting
                          </div>
                          <div className="font-bold text-slate-800 dark:text-white">{post.zone}</div>
                          <div className="text-slate-500">
                            {post.division} {post.station && post.station !== 'Unspecified' ? `• ${post.station}` : ''}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-black text-blue-500 uppercase flex items-center gap-1">
                            <Sparkles size={10} /> Wanted Zones
                          </div>
                          <div className="font-bold text-blue-700 dark:text-blue-400">
                            {(post.wantedZones || []).join(', ') || 'Not specified'}
                          </div>
                          {(post.wantedDivisions || []).length > 0 && (
                            <div className="text-slate-500 text-[11px] truncate">{post.wantedDivisions.join(', ')}</div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap lg:flex-col gap-2 shrink-0">
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-xs"
                          >
                            <Send size={13} /> WhatsApp
                          </a>
                        )}
                        {!post.phoneLocked && post.contactMobile && (
                          <a
                            href={`tel:+91${post.contactMobile}`}
                            className="flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 dark:bg-blue-600 text-white rounded-xl font-bold text-xs"
                          >
                            <Phone size={13} /> {post.contactMobile}
                          </a>
                        )}
                        {post.phoneLocked && (
                          <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200">
                            Sign in to view number
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <button
                        onClick={() => setExpandedId(expanded ? null : post._id)}
                        className="text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-1 hover:underline"
                      >
                        {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        {expanded ? 'Hide Original Message' : 'View Original Message'}
                      </button>
                      <div className="flex items-center gap-3 text-slate-400">
                        <button onClick={() => copyPostText(post.rawMessage)} className="hover:text-slate-700 dark:hover:text-slate-200 flex items-center gap-1 font-semibold">
                          <Copy size={12} /> Copy
                        </button>
                        <button onClick={() => handleReport(post._id)} className="hover:text-amber-600 flex items-center gap-1 font-semibold">
                          <Flag size={12} /> Outdated
                        </button>
                        {canDelete && (
                          <button onClick={() => handleDelete(post._id)} className="hover:text-rose-600 flex items-center gap-1 font-semibold">
                            <Trash2 size={12} /> Delete
                          </button>
                        )}
                      </div>
                    </div>

                    {expanded && (
                      <div className="bg-slate-50 dark:bg-slate-800 p-3.5 rounded-xl font-mono text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap border border-slate-200 dark:border-slate-700">
                        {post.rawMessage}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {(page > 1 || hasMore) && (
            <div className="flex items-center justify-center gap-4 pt-2">
              <button
                disabled={page <= 1}
                onClick={() => loadPosts(page - 1)}
                className="flex items-center gap-1 px-4 py-2 rounded-xl border border-slate-200 bg-white dark:bg-slate-900 text-sm font-bold disabled:opacity-40"
              >
                <ChevronLeft size={16} /> Prev
              </button>
              <span className="text-xs font-bold text-slate-500">Page {page}</span>
              <button
                disabled={!hasMore}
                onClick={() => loadPosts(page + 1)}
                className="flex items-center gap-1 px-4 py-2 rounded-xl border border-slate-200 bg-white dark:bg-slate-900 text-sm font-bold disabled:opacity-40"
              >
                Next <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: Importer */}
      {subTab === 'import' && (
        <BulkChatImporter
          onImported={() => {
            setSubTab('feed');
            loadPosts(1);
          }}
        />
      )}

      {/* SUB-TAB 3: Data Collection Guide (Hinglish + English) */}
      {subTab === 'guide' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-3 shadow-xs">
            <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <Smartphone size={22} />
            </div>
            <h3 className="text-lg font-black text-slate-800 dark:text-white">1. WhatsApp Group Export (Sabse Aasan)</h3>
            <p className="text-xs text-slate-500">Bina kisi ban/risk ke poori chat history 1 file mein nikalein:</p>
            <ol className="list-decimal list-inside text-xs sm:text-sm text-slate-700 dark:text-slate-200 space-y-1.5 leading-relaxed">
              <li>Apna Railway Mutual Transfer WhatsApp Group open karein.</li>
              <li>Top-right <strong>3 dots (⋮) → More → Export Chat</strong> par tap karein.</li>
              <li><strong>&quot;Without Media&quot;</strong> select karein (chhoti <code>.txt</code> file banegi).</li>
              <li><strong>Bulk Import</strong> tab mein jaakar woh <code>.txt</code> file upload kar dein!</li>
            </ol>
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl text-[11px] text-emerald-800 dark:text-emerald-200 font-semibold">
              Good morning / photo / duplicate messages apne-aap filter ho jaate hain!
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-3 shadow-xs">
            <div className="w-11 h-11 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center">
              <Monitor size={22} />
            </div>
            <h3 className="text-lg font-black text-slate-800 dark:text-white">2. Telegram Group Export (JSON)</h3>
            <p className="text-xs text-slate-500">Badi files (40 MB – 250 MB+) bhi auto-chunking se smoothly import hoti hain:</p>
            <ol className="list-decimal list-inside text-xs sm:text-sm text-slate-700 dark:text-slate-200 space-y-1.5 leading-relaxed">
              <li><strong>Telegram Desktop</strong> (<code>desktop.telegram.org</code> — Mac App Store app nahi) open karein aur Mutual Group kholein.</li>
              <li>Top-right <strong>3 dots (⋮) → Export chat history</strong> click karein.</li>
              <li>Photos/Videos/Stickers/Files sab uncheck rakhein aur Format <strong>&quot;JSON&quot;</strong> chunein.</li>
              <li>Download hui <code>result.json</code> file ko <strong>Bulk Import</strong> tab mein upload karein (Date Filter se last 3–6 mahine bhi chhun sakte hain).</li>
            </ol>
            <div className="p-3 bg-sky-50 dark:bg-sky-950/40 rounded-xl text-[11px] text-sky-800 dark:text-sky-200 font-semibold">
              40 MB–250 MB exports automatic browser chunking se bina crash/freeze ke scan aur import ho jaate hain!
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-3 shadow-xs">
            <div className="w-11 h-11 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center">
              <Bot size={22} />
            </div>
            <h3 className="text-lg font-black text-slate-800 dark:text-white">3. Live Telegram Auto-Sync Bot (Pro)</h3>
            <p className="text-xs text-slate-500">Naye group messages bina upload kiye live search mein aayenge:</p>
            <ol className="list-decimal list-inside text-xs sm:text-sm text-slate-700 dark:text-slate-200 space-y-1.5 leading-relaxed">
              <li>Telegram par <code>@BotFather</code> se apna Bot banayein aur Bot Token lein.</li>
              <li>Apne Mutual Group mein us Bot ko <strong>Admin</strong> add karein.</li>
              <li>Server <code>.env</code> mein <code>TELEGRAM_WEBHOOK_SECRET</code> set karein.</li>
              <li>Telegram webhook set karein: <code className="break-all">/api/community/telegram-webhook</code></li>
            </ol>
            <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-xl text-[11px] text-indigo-800 dark:text-indigo-200 font-semibold">
              Webhook secret header verified hai — koi unauthorized spam insert nahi ho sakta.
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-3 shadow-xs">
            <div className="w-11 h-11 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
              <MessageCircle size={22} />
            </div>
            <h3 className="text-lg font-black text-slate-800 dark:text-white">4. Facebook Group / Direct Copy-Paste</h3>
            <p className="text-xs text-slate-500">Official safe method (no account ban risk):</p>
            <ol className="list-decimal list-inside text-xs sm:text-sm text-slate-700 dark:text-slate-200 space-y-1.5 leading-relaxed">
              <li>Facebook ya WhatsApp ke 10–100 posts ek saath select karke copy karein.</li>
              <li><strong>Bulk Import</strong> tab mein source <strong>Facebook Group</strong> choose karein aur paste kar dein.</li>
              <li><strong>Extract Transfer Posts</strong> click karke preview check karein aur import dabayein.</li>
            </ol>
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl text-[11px] text-amber-800 dark:text-amber-200 font-semibold">
              Note: WhatsApp/Facebook par unofficial auto-scraping se account ban ho sakta hai — isliye export/copy-paste aur official Telegram Bot sabse safe tareeka hai!
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
