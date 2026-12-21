import React, { useState } from 'react';
import { ShieldCheck, ShieldAlert, CheckCircle, Info } from 'lucide-react';

export default function RuleChecker() {
  const [formData, setFormData] = useState({
    gradePay: '4200',
    category: 'UR',
    probation: 'Completed'
  });
  
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const handleCheck = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/rules/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      setResult(await res.json());
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200">
        <div className="flex items-center gap-4 mb-6 pb-6 border-b border-slate-100">
          <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center">
            <ShieldCheck size={28} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-800">Eligibility Checker Engine</h2>
            <p className="text-slate-500 mt-1">Pre-validate your transfer request against Railway Board Rules.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-6">
            <h3 className="font-semibold text-lg text-slate-800">Your Transfer Profile</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Current Grade Pay (Level)</label>
                <select value={formData.gradePay} onChange={e => setFormData({ ...formData, gradePay: e.target.value })} className="w-full border border-slate-300 rounded-lg p-2.5 bg-slate-50 focus:ring-2 focus:ring-blue-500 outline-none">
                  <option value="4200">Level 6 (4200 GP)</option>
                  <option value="2800">Level 5 (2800 GP)</option>
                  <option value="1900">Level 2 (1900 GP)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Community / Category</label>
                <select value={formData.category} onChange={e => setFormData({ ...formData, category: e.target.value })} className="w-full border border-slate-300 rounded-lg p-2.5 bg-slate-50 focus:ring-2 focus:ring-blue-500 outline-none">
                  <option value="UR">UR (Unreserved)</option>
                  <option value="OBC">OBC</option>
                  <option value="SC">SC</option>
                  <option value="ST">ST</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Probation Status</label>
                <select value={formData.probation} onChange={e => setFormData({ ...formData, probation: e.target.value })} className="w-full border border-slate-300 rounded-lg p-2.5 bg-slate-50 focus:ring-2 focus:ring-blue-500 outline-none">
                  <option value="Completed">Completed</option>
                  <option value="In Progress">In Progress</option>
                </select>
              </div>
            </div>

            <button onClick={handleCheck} disabled={loading} className="w-full bg-slate-900 text-white font-semibold py-3 rounded-lg hover:bg-slate-800 transition-colors shadow-sm disabled:opacity-70">
              {loading ? 'Analyzing...' : 'Run Validation Analysis'}
            </button>
          </div>

          <div className="bg-slate-50 rounded-xl p-6 border border-slate-200">
            <h3 className="font-semibold text-lg text-slate-800 mb-4">Rule Analysis Results</h3>
            
            {result ? (
              <div className="space-y-4">
                {result.issues.map((iss: string, i: number) => (
                  <RuleItem key={i} status="fail" title="Rule Violation" desc={iss} />
                ))}
                
                {result.warnings.map((warn: string, i: number) => (
                  <RuleItem key={`w-${i}`} status="warning" title="Warning" desc={warn} />
                ))}

                {result.eligible && result.issues.length === 0 && (
                   <RuleItem status="pass" title="No violations found" desc="Your parameters align with current mutual transfer guidelines." />
                )}
                
                <div className="mt-6 pt-6 border-t border-slate-200">
                  <div className={`${result.eligible ? 'bg-green-100 text-green-800 border-green-200' : 'bg-red-100 text-red-800 border-red-200'} p-4 rounded-lg flex items-start gap-3 border`}>
                    {result.eligible ? <CheckCircle className="shrink-0 mt-0.5" size={20} /> : <ShieldAlert className="shrink-0 mt-0.5" size={20} />}
                    <div>
                      <div className="font-bold">{result.eligible ? 'You are eligible to apply' : 'Not Eligible'}</div>
                      <div className="text-sm mt-1 opacity-90">
                        {result.eligible ? 'You can proceed with finding matches.' : 'Please resolve the violations above.'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-slate-500 text-center py-12 flex flex-col items-center">
                 <ShieldCheck size={32} className="text-slate-300 mb-3" />
                 Run analysis to see eligibility results.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function RuleItem({ status, title, desc }: any) {
  return (
    <div className="flex gap-3">
      <div className="shrink-0 mt-1">
        {status === 'pass' && <CheckCircle size={18} className="text-green-500" />}
        {status === 'warning' && <ShieldAlert size={18} className="text-amber-500" />}
        {status === 'fail' && <ShieldAlert size={18} className="text-red-500" />}
      </div>
      <div>
        <div className={`font-semibold ${status === 'warning' ? 'text-amber-700' : 'text-slate-800'}`}>
          {title}
        </div>
        <div className="text-sm text-slate-600 mt-1">{desc}</div>
      </div>
    </div>
  );
}
