import React, { useState, useEffect } from 'react';
import { Bookmark, BookmarkX, CheckCircle2, ArrowRight, Trash2, StickyNote } from 'lucide-react';
import { useUser } from '../context/UserContext';
import { apiFetch } from '../lib/api';

export default function SavedMatches() {
  const { user } = useUser();
  const [saved, setSaved] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    apiFetch(`/api/saved-matches/${user.hrmsId}`).then(({ ok, data }) => {
      if (ok && Array.isArray(data)) setSaved(data);
      setLoading(false);
    });
  }, [user]);

  const removeMatch = async (id: string) => {
    const { ok } = await apiFetch(`/api/saved-matches/${id}`, { method: 'DELETE' });
    if (ok) setSaved((prev) => prev.filter((s) => s._id !== id));
  };

  if (loading) return <div className="p-12 text-center text-slate-500">Loading saved matches...</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-4 bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center">
          <Bookmark size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-white">Saved Matches</h1>
          <p className="text-slate-500 text-sm">Matches bookmarked for review</p>
        </div>
        <div className="ml-auto bg-amber-100 text-amber-700 font-black text-xs px-3 py-1.5 rounded-full">{saved.length} saved</div>
      </div>

      {saved.length === 0 ? (
        <div className="text-center py-20 text-slate-400 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
          <BookmarkX size={52} className="mx-auto mb-3 opacity-30" />
          <p className="font-bold text-slate-600 dark:text-slate-300">No saved matches yet</p>
          <p className="text-xs mt-1">Bookmark matches in AI Matchmaker to track them here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {saved.map((item: any) => (
            <div key={item._id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className={`px-3 py-1 rounded-full text-xs font-black ${item.matchData?.type === '4-way' ? 'bg-orange-100 text-orange-700' :
                      item.matchData?.type === '3-way' ? 'bg-purple-100 text-purple-700' :
                        'bg-blue-100 text-blue-700'
                    }`}>
                    {String(item.matchData?.type || 'match').toUpperCase()}
                  </span>
                  <span className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-xs font-black flex items-center gap-1">
                    <CheckCircle2 size={12} /> {item.matchData?.matchScore}% Score
                  </span>
                </div>
                <button onClick={() => removeMatch(item._id)} className="text-slate-400 hover:text-rose-500 p-1">
                  <Trash2 size={17} />
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {(item.matchData?.cycle || []).map((emp: any, idx: number) => (
                  <React.Fragment key={emp.id || idx}>
                    <div className="bg-slate-50 dark:bg-slate-800 rounded-xl px-3.5 py-2 border border-slate-100 dark:border-slate-700">
                      <div className="font-bold text-slate-800 dark:text-white text-sm">{emp.name}</div>
                      <div className="text-xs text-slate-500">{emp.zone} • GP ₹{emp.gradePay}</div>
                    </div>
                    {idx < item.matchData.cycle.length - 1 && <ArrowRight className="text-slate-300" size={14} />}
                  </React.Fragment>
                ))}
              </div>

              {item.note && (
                <div className="mt-3 flex items-start gap-2 text-xs text-slate-600 bg-amber-50 p-3 rounded-xl border border-amber-100">
                  <StickyNote size={13} className="text-amber-500 shrink-0 mt-0.5" />
                  {item.note}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
