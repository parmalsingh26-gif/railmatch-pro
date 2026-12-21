import React from 'react';
import { ShieldCheck, CheckCircle2, AlertTriangle, AlertCircle, ExternalLink, X } from 'lucide-react';
import MatchProbabilityScore from './MatchProbabilityScore';
import type { EvaluationResult } from '../railwayRuleEngine';

export default function EligibilityBreakdownModal({
  match,
  evaluation,
  onClose,
  onConnect,
}: {
  match: any;
  evaluation: EvaluationResult | null;
  onClose: () => void;
  onConnect?: (acceptReversion: boolean) => void;
}) {
  if (!match) return null;

  const score = evaluation?.compatibilityScore ?? 0;
  const results = evaluation?.results ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <ShieldCheck className="text-blue-500" size={26} />
            <div>
              <h3 className="font-bold text-lg text-slate-800 dark:text-white">
                Eligibility vs {match.userId?.name || 'Candidate'}
              </h3>
              <p className="text-xs font-medium text-slate-500">Live IREM Vol-I Para 226 & RBE Circular Evaluation</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 bg-white dark:bg-slate-800 rounded-full text-slate-400 hover:text-slate-600 border border-slate-200 dark:border-slate-700"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          <MatchProbabilityScore match={match} ruleEngineScore={score} />

          <div className="space-y-3">
            <h4 className="font-bold text-slate-700 dark:text-slate-300 text-xs uppercase tracking-wider">
              Detailed Rule Evaluation
            </h4>
            {results.length === 0 ? (
              <div className="text-sm text-slate-500 p-4 bg-slate-50 rounded-xl">
                Complete your profile first to run live eligibility comparison.
              </div>
            ) : (
              results.map((r, idx) => (
                <div
                  key={`${r.ruleId}-${idx}`}
                  className={`p-4 rounded-xl border ${
                    r.severity === 'block'
                      ? 'bg-rose-50 border-rose-200'
                      : r.severity === 'reversion' || r.severity === 'warning'
                        ? 'bg-amber-50 border-amber-200'
                        : 'bg-emerald-50/50 border-emerald-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        {r.severity === 'block' ? (
                          <AlertCircle size={16} className="text-rose-500 shrink-0" />
                        ) : r.severity === 'warning' || r.severity === 'reversion' ? (
                          <AlertTriangle size={16} className="text-amber-500 shrink-0" />
                        ) : (
                          <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />
                        )}
                        <span className="font-bold text-slate-800 text-sm">{r.ruleName}</span>
                      </div>
                      <p className="text-xs font-medium text-slate-700 leading-relaxed">{r.message}</p>
                    </div>
                    <div className="shrink-0 bg-white px-2 py-1 rounded-md text-[10px] font-black text-slate-600 border border-slate-200 flex items-center gap-1 self-start">
                      <ExternalLink size={10} /> {r.rbe_reference}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="p-5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row justify-between items-center gap-3">
          <div className="text-xs font-bold flex items-center gap-2">
            {evaluation?.isEligible ? (
              evaluation.requiresReversion ? (
                <span className="text-amber-600 flex items-center gap-1.5">
                  <AlertTriangle size={16} /> Written reversion consent required
                </span>
              ) : (
                <span className="text-emerald-600 flex items-center gap-1.5">
                  <CheckCircle2 size={16} /> Eligible for mutual transfer
                </span>
              )
            ) : (
              <span className="text-rose-600 flex items-center gap-1.5">
                <AlertCircle size={16} /> Blocked by mandatory rule(s)
              </span>
            )}
          </div>
          {onConnect && (
            <button
              onClick={() => onConnect(Boolean(evaluation?.requiresReversion))}
              className={`w-full sm:w-auto px-5 py-2.5 text-white rounded-xl font-bold text-sm shadow-sm transition-colors ${
                evaluation?.requiresReversion
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : evaluation?.isEligible
                    ? 'bg-slate-900 hover:bg-slate-800'
                    : 'bg-slate-500 hover:bg-slate-600'
              }`}
            >
              {evaluation?.requiresReversion
                ? 'Accept Reversion & Connect'
                : 'Send Connection Request'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
