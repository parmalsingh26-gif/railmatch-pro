import React from 'react';
import { Target, CheckCircle2, AlertTriangle, Sparkles } from 'lucide-react';

export default function MatchProbabilityScore({
  match,
  ruleEngineScore = 80,
}: {
  match: any;
  ruleEngineScore?: number;
}) {
  const score = Math.max(0, Math.min(100, Math.round(ruleEngineScore)));
  const isVerified = Boolean(match?.userId?.isVerified || match?.isVerified);
  const label = score >= 80 ? 'High Compatibility' : score >= 55 ? 'Moderate Compatibility' : 'Low / Blocked';
  const strokeColor = score >= 80 ? 'text-emerald-400' : score >= 55 ? 'text-amber-400' : 'text-rose-400';

  return (
    <div className="bg-gradient-to-br from-slate-900 to-indigo-950 rounded-2xl p-6 text-white border border-indigo-900/50 shadow-lg">
      <div className="flex items-center justify-between mb-5">
        <h3 className="font-bold text-base flex items-center gap-2 text-indigo-100">
          <Sparkles className="text-indigo-400" size={18} /> Deterministic Rule Score
        </h3>
        <span
          className={`px-3 py-1 rounded-full text-xs font-bold border ${
            score >= 80
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
              : score >= 55
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
          }`}
        >
          {label}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="relative w-28 h-28 flex items-center justify-center shrink-0">
          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
            <path
              strokeDasharray="100, 100"
              className="text-slate-800"
              strokeWidth="3.2"
              stroke="currentColor"
              fill="none"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            />
            <path
              strokeDasharray={`${score}, 100`}
              className={`${strokeColor} transition-all duration-700 ease-out`}
              strokeWidth="3.2"
              stroke="currentColor"
              fill="none"
              strokeLinecap="round"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            />
          </svg>
          <div className="absolute text-2xl font-black">{score}%</div>
        </div>

        <div className="flex-1 w-full space-y-2.5 text-sm">
          <div className="bg-white/5 p-3 rounded-xl border border-white/10 flex items-center justify-between">
            <span className="flex items-center gap-2 text-indigo-200"><Target size={15} className="text-blue-400" /> IREM Rule Adherence</span>
            <span className="font-bold">{score}%</span>
          </div>
          <div className="bg-white/5 p-3 rounded-xl border border-white/10 flex items-center justify-between">
            <span className="flex items-center gap-2 text-indigo-200">
              {isVerified ? <CheckCircle2 size={15} className="text-emerald-400" /> : <AlertTriangle size={15} className="text-amber-400" />}
              Partner Verification
            </span>
            <span className={`font-bold ${isVerified ? 'text-emerald-400' : 'text-amber-300'}`}>
              {isVerified ? 'HRMS Verified' : 'Pending'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
