import React, { useState } from 'react';
import { ShieldCheck, CheckCircle2, AlertTriangle, AlertCircle, RefreshCw, ExternalLink } from 'lucide-react';
import {
  RAILWAY_DEPARTMENTS,
  PAY_LEVELS,
  MEDICAL_CATEGORIES,
  RECRUITMENT_TYPES,
  SOCIAL_CATEGORIES,
} from '../data/railwayMasterData';
import { RailwayRuleEngine, type EvaluationResult, type MasterProfile } from '../railwayRuleEngine';

export default function AdvancedRuleChecker() {
  const [result, setResult] = useState<EvaluationResult | null>(null);

  const [userA, setUserA] = useState({
    name: 'Employee A (Promotee)',
    category: 'UR',
    appointedAgainstCategory: 'UR',
    medicalCategory: 'B1',
    department: 'Engineering (Civil)',
    post: 'Tech III',
    gradePay: '1900',
    initialGradePay: '1800',
    recruitmentType: 'Promotee',
    qualifications: '10th',
    isPromoted: true,
    probationCompleted: true,
    isPwBD: false,
    hasQuarters: false,
    hasPendingVigilanceOrDAR: false,
  });

  const [userB, setUserB] = useState({
    name: 'Employee B (Direct)',
    category: 'UR',
    appointedAgainstCategory: 'UR',
    medicalCategory: 'B1',
    department: 'Engineering (Civil)',
    post: 'Tech III',
    gradePay: '1900',
    initialGradePay: '1900',
    recruitmentType: 'Direct Recruitment (RRB/RRC)',
    qualifications: '10th, ITI',
    isPromoted: false,
    probationCompleted: true,
    isPwBD: false,
    hasQuarters: false,
    hasPendingVigilanceOrDAR: false,
  });

  const toProfile = (u: typeof userA): MasterProfile => ({
    name: u.name,
    category: u.category as any,
    appointedAgainstCategory: u.appointedAgainstCategory as any,
    medicalCategory: u.medicalCategory as any,
    isPwBD: u.isPwBD,
    hasQuarters: u.hasQuarters,
    hasPendingVigilanceOrDAR: u.hasPendingVigilanceOrDAR,
    probationCompleted: u.probationCompleted,
    educationalQualifications: u.qualifications.split(',').map((s) => s.trim()).filter(Boolean),
    initialAppointment: {
      gradePay: u.initialGradePay,
      post: u.post,
      department: u.department,
      recruitmentType: u.recruitmentType as any,
    },
    currentStatus: {
      gradePay: u.gradePay,
      post: u.post,
      isPromoted: u.isPromoted,
    },
  });

  const handleSimulate = () => {
    setResult(RailwayRuleEngine.evaluateMatch(toProfile(userA), toProfile(userB)));
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white flex items-center gap-2.5">
            <ShieldCheck className="text-blue-500" size={28} /> IREM What-If Rule Simulator
          </h2>
          <p className="text-slate-500 text-sm mt-1">
            Test any two employee profiles against Para 226, RBE 131/2017, 22/2018, 134/2007, 10/2018 & IRMM medical rules.
          </p>
        </div>
        <button
          onClick={handleSimulate}
          className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-xl font-bold shadow-lg hover:bg-blue-700 transition-colors text-sm"
        >
          <RefreshCw size={16} /> Run Evaluation
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setUserA((p) => ({ ...p, recruitmentType: 'Promotee', isPromoted: true, qualifications: '10th', initialGradePay: '1800', gradePay: '1900', department: 'Engineering (Civil)', post: 'Tech III', category: 'UR', appointedAgainstCategory: 'UR' }));
                setUserB((p) => ({ ...p, recruitmentType: 'Direct Recruitment (RRB/RRC)', isPromoted: false, qualifications: '10th, ITI', initialGradePay: '1900', gradePay: '1900', department: 'Engineering (Civil)', post: 'Tech III', category: 'UR', appointedAgainstCategory: 'UR' }));
              }}
              className="px-3 py-1.5 bg-indigo-50 text-indigo-700 text-xs font-bold rounded-lg border border-indigo-200"
            >
              Preset: Reversion Case
            </button>
            <button
              type="button"
              onClick={() => {
                setUserA((p) => ({ ...p, category: 'SC', appointedAgainstCategory: 'SC', medicalCategory: 'A2' }));
                setUserB((p) => ({ ...p, category: 'UR', appointedAgainstCategory: 'UR', medicalCategory: 'B1' }));
              }}
              className="px-3 py-1.5 bg-rose-50 text-rose-700 text-xs font-bold rounded-lg border border-rose-200"
            >
              Preset: SC ↔ UR Roster Block
            </button>
            <button
              type="button"
              onClick={() => {
                setUserA((p) => ({ ...p, category: 'SC', appointedAgainstCategory: 'UR', medicalCategory: 'A1' }));
                setUserB((p) => ({ ...p, category: 'UR', appointedAgainstCategory: 'UR', medicalCategory: 'B1' }));
              }}
              className="px-3 py-1.5 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-lg border border-emerald-200"
            >
              Preset: SC (UR Merit) Allowed
            </button>
          </div>

          <ProfileEditor title="Employee A" accent="blue" value={userA} onChange={setUserA} />
          <ProfileEditor title="Employee B" accent="teal" value={userB} onChange={setUserB} />
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm h-fit">
          <h3 className="font-bold text-lg text-slate-800 dark:text-white mb-5">Evaluation Results</h3>
          {!result ? (
            <div className="py-20 text-center text-slate-400">
              <ShieldCheck size={48} className="mx-auto mb-3 opacity-30" />
              <p className="font-semibold text-sm">Click "Run Evaluation" to see detailed IREM rule checks.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className={`p-4 rounded-2xl border flex items-center gap-3 ${
                  result.isEligible
                    ? result.requiresReversion
                      ? 'bg-amber-50 border-amber-200'
                      : 'bg-emerald-50 border-emerald-200'
                    : 'bg-rose-50 border-rose-200'
                }`}
              >
                {result.isEligible ? (
                  result.requiresReversion ? <AlertTriangle className="text-amber-600" size={28} /> : <CheckCircle2 className="text-emerald-600" size={28} />
                ) : (
                  <AlertCircle className="text-rose-600" size={28} />
                )}
                <div>
                  <div className="font-black text-slate-900">
                    {result.isEligible
                      ? result.requiresReversion
                        ? 'Eligible (With Reversion Consent)'
                        : 'Mutual Transfer Eligible'
                      : 'Match Blocked'}
                  </div>
                  <div className="text-xs font-semibold text-slate-700">
                    Score: {result.compatibilityScore}% • {result.summary}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1 custom-scrollbar">
                {result.results.map((r, idx) => (
                  <div
                    key={`${r.ruleId}-${idx}`}
                    className={`p-3.5 rounded-xl border ${
                      r.severity === 'block'
                        ? 'bg-rose-50 border-rose-200'
                        : r.severity === 'reversion' || r.severity === 'warning'
                          ? 'bg-amber-50 border-amber-200'
                          : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                          {r.severity === 'block' ? (
                            <AlertCircle size={14} className="text-rose-500" />
                          ) : r.severity === 'warning' || r.severity === 'reversion' ? (
                            <AlertTriangle size={14} className="text-amber-500" />
                          ) : (
                            <CheckCircle2 size={14} className="text-emerald-500" />
                          )}
                          {r.ruleName}
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{r.message}</p>
                      </div>
                      <span className="shrink-0 bg-white px-2 py-0.5 rounded text-[10px] font-bold text-slate-500 border border-slate-200 flex items-center gap-1 self-start">
                        <ExternalLink size={9} /> {r.rbe_reference}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ProfileEditor({ title, accent, value, onChange }: any) {
  const bg = accent === 'blue' ? 'bg-blue-50/60 border-blue-100' : 'bg-teal-50/60 border-teal-100';
  const heading = accent === 'blue' ? 'text-blue-800' : 'text-teal-800';
  const set = (patch: any) => onChange({ ...value, ...patch });

  return (
    <div className={`p-5 rounded-2xl border ${bg} space-y-3`}>
      <h4 className={`font-black text-sm ${heading}`}>{title}</h4>
      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <label className="font-bold text-slate-500 uppercase text-[10px]">Department</label>
          <select value={value.department} onChange={(e) => set({ department: e.target.value })} className="w-full p-2 mt-0.5 rounded-lg border border-slate-200 bg-white">
            {RAILWAY_DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div>
          <label className="font-bold text-slate-500 uppercase text-[10px]">Post</label>
          <input value={value.post} onChange={(e) => set({ post: e.target.value })} className="w-full p-2 mt-0.5 rounded-lg border border-slate-200 bg-white" />
        </div>
        <div>
          <label className="font-bold text-slate-500 uppercase text-[10px]">Category</label>
          <select value={value.category} onChange={(e) => set({ category: e.target.value, appointedAgainstCategory: e.target.value })} className="w-full p-2 mt-0.5 rounded-lg border border-slate-200 bg-white">
            {SOCIAL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="font-bold text-slate-500 uppercase text-[10px]">Appointed Against</label>
          <select value={value.appointedAgainstCategory} onChange={(e) => set({ appointedAgainstCategory: e.target.value })} className="w-full p-2 mt-0.5 rounded-lg border border-slate-200 bg-white">
            {SOCIAL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="font-bold text-slate-500 uppercase text-[10px]">Current GP</label>
          <select value={value.gradePay} onChange={(e) => set({ gradePay: e.target.value })} className="w-full p-2 mt-0.5 rounded-lg border border-slate-200 bg-white">
            {PAY_LEVELS.map((p) => <option key={p.gradePay} value={p.gradePay}>{p.label}</option>)}
          </select>
        </div>
        <div>
          <label className="font-bold text-slate-500 uppercase text-[10px]">Initial GP</label>
          <select value={value.initialGradePay} onChange={(e) => set({ initialGradePay: e.target.value })} className="w-full p-2 mt-0.5 rounded-lg border border-slate-200 bg-white">
            {PAY_LEVELS.map((p) => <option key={p.gradePay} value={p.gradePay}>{p.label}</option>)}
          </select>
        </div>
        <div>
          <label className="font-bold text-slate-500 uppercase text-[10px]">Medical Class</label>
          <select value={value.medicalCategory} onChange={(e) => set({ medicalCategory: e.target.value })} className="w-full p-2 mt-0.5 rounded-lg border border-slate-200 bg-white">
            {MEDICAL_CATEGORIES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div>
          <label className="font-bold text-slate-500 uppercase text-[10px]">Recruitment</label>
          <select value={value.recruitmentType} onChange={(e) => set({ recruitmentType: e.target.value })} className="w-full p-2 mt-0.5 rounded-lg border border-slate-200 bg-white">
            {RECRUITMENT_TYPES.map((rt) => <option key={rt} value={rt}>{rt}</option>)}
          </select>
        </div>
        <div className="col-span-2">
          <label className="font-bold text-slate-500 uppercase text-[10px]">Qualifications (comma separated)</label>
          <input value={value.qualifications} onChange={(e) => set({ qualifications: e.target.value })} placeholder="10th, ITI, Diploma, B.Tech" className="w-full p-2 mt-0.5 rounded-lg border border-slate-200 bg-white" />
        </div>
        <div className="col-span-2 flex flex-wrap gap-3 pt-1">
          <label className="flex items-center gap-1.5 font-semibold text-slate-700">
            <input type="checkbox" checked={value.probationCompleted} onChange={(e) => set({ probationCompleted: e.target.checked })} /> Probation Done
          </label>
          <label className="flex items-center gap-1.5 font-semibold text-slate-700">
            <input type="checkbox" checked={value.isPromoted} onChange={(e) => set({ isPromoted: e.target.checked })} /> Promotee
          </label>
          <label className="flex items-center gap-1.5 font-semibold text-slate-700">
            <input type="checkbox" checked={value.hasPendingVigilanceOrDAR} onChange={(e) => set({ hasPendingVigilanceOrDAR: e.target.checked })} /> Vigilance/D&AR
          </label>
          <label className="flex items-center gap-1.5 font-semibold text-slate-700">
            <input type="checkbox" checked={value.hasQuarters} onChange={(e) => set({ hasQuarters: e.target.checked })} /> Quarters
          </label>
        </div>
      </div>
    </div>
  );
}
