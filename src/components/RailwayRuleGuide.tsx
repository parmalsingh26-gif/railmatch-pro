import React, { useState } from 'react';
import { BookOpen, FileText, AlertTriangle, Scale, CheckCircle2, ChevronRight, ChevronDown, HeartPulse, ShieldAlert } from 'lucide-react';

const rules = [
  {
    id: 'seniority',
    title: 'Bottom Seniority & No-Backtracking Rule',
    rbe: 'IREM Vol-I Para 226 • RBE 131/2017 & 08/2019',
    icon: Scale,
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    en: 'Both employees take the bottom seniority of the receiving unit (specifically, the seniority of the junior-most among the two). Once mutual consent is accepted and transfer orders are issued, neither employee can backtrack or withdraw.',
    hi: 'म्यूचुअल ट्रांसफर पर दोनों कर्मचारी नए यूनिट में सबसे निचली (Bottom) वरिष्ठता लेंगे। एक बार दोनों की सहमति से ट्रांसफर ऑर्डर जारी होने के बाद आवेदन वापस (withdraw) लेना सख्त मना है।',
  },
  {
    id: 'roster',
    title: 'Community / Reservation Roster Protection',
    rbe: 'RBE 131/2017 & 22/2018',
    icon: FileText,
    color: 'text-purple-600',
    bg: 'bg-purple-50',
    en: 'To protect reservation roster points, mutual transfer is normally permitted only within the same category (UR↔UR, OBC↔OBC, SC↔SC, ST↔ST). Exception: An SC/ST/OBC employee appointed on own merit against an Unreserved (UR) vacancy may exchange with a UR employee.',
    hi: 'आरक्षण रोस्टर बचाने के लिए म्यूचुअल ट्रांसफर सामान्यतः समान कैटेगरी में होता है (SC↔SC, ST↔ST, UR↔UR)। अपवाद: अगर SC/ST कर्मचारी अपनी मेरिट से UR सीट पर भर्ती हुआ था, तो वह UR के साथ बदल सकता है।',
  },
  {
    id: 'reversion',
    title: 'Promotee Reversion & Direct Recruit Qualification',
    rbe: 'RBE 134/2007 & 21/2014',
    icon: AlertTriangle,
    color: 'text-amber-600',
    bg: 'bg-amber-50',
    en: 'When a Promotee seeks mutual transfer with a Direct Recruit in a technical post (GP ₹1900+), if the Promotee does not hold the Direct Recruitment qualification (ITI / Act Apprentice / Diploma / B.Tech), they must submit written consent to revert to their initial recruitment Grade Pay.',
    hi: 'यदि प्रमोटेड कर्मचारी बिना डायरेक्ट भर्ती योग्यता (ITI/डिप्लोमा) के किसी डायरेक्ट रिक्रूट से ट्रांसफर चाहता है, तो उसे अपने शुरुआती ग्रेड पे में रिवर्ट होने की लिखित सहमति देनी पड़ती है।',
  },
  {
    id: 'medical',
    title: 'Medical Standard Hierarchy (IRMM Vol-I)',
    rbe: 'IRMM Vol-I (A1 > A2 > A3 > B1 > B2 > C1 > C2)',
    icon: HeartPulse,
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    en: 'A higher medical category employee IS eligible for a lower medical standard post (e.g., A1 → B1/C1), subject to Personnel Branch clearance/PME. However, a lower medical class employee CANNOT move into a stricter medical post (e.g., B1 → A1 is blocked).',
    hi: 'उच्च मेडिकल क्लास वाला कर्मचारी कम मानक वाले पद पर जा सकता है (जैसे A1 → B1), लेकिन कम मेडिकल क्लास वाला कर्मचारी सख्त मानक वाले पद (जैसे B1 → A1) पर नहीं जा सकता।',
  },
  {
    id: 'probation_quota',
    title: 'Probation, Sports/Cultural Quota & Vigilance',
    rbe: 'RBE 10/2018 & 203/2019',
    icon: ShieldAlert,
    color: 'text-rose-600',
    bg: 'bg-rose-50',
    en: 'Mandatory probation (usually 2 years) must be completed. Sports/Cultural Quota recruits normally require 5 years minimum service and GM special approval. Pending Vigilance/SPE or major-penalty D&AR proceedings block relieving until cleared.',
    hi: 'सामान्यतः 2 साल की प्रोबेशन अवधि पूरी होनी चाहिए। स्पोर्ट्स/कल्चरल कोटा में 5 वर्ष सेवा व GM मंजूरी आवश्यक है। पेंडिंग विजिलेंस/D&AR केस होने पर रिलीविंग नहीं होती।',
  },
  {
    id: 'grade',
    title: 'Same Department, Cadre & Pay Level',
    rbe: 'IREM Vol-I Para 226',
    icon: CheckCircle2,
    color: 'text-indigo-600',
    bg: 'bg-indigo-50',
    en: 'Both employees must belong to the same department/seniority unit, analogous post, and identical Pay Level / Grade Pay (unless reversion is explicitly accepted).',
    hi: 'दोनों कर्मचारियों का विभाग, कैडर और पे-लेवल/ग्रेड पे समान होना चाहिए।',
  },
];

export default function RailwayRuleGuide() {
  const [expandedId, setExpandedId] = useState<string | null>('seniority');
  const [lang, setLang] = useState<'both' | 'en' | 'hi'>('both');

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center shrink-0">
            <BookOpen size={28} />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white">Mutual Transfer Rule Guide</h1>
            <p className="text-slate-500 text-sm mt-0.5">Official IREM Vol-I Para 226 & RBE Circulars (English / हिंदी)</p>
          </div>
        </div>
        <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-start">
          {([['both', 'Both'], ['en', 'English'], ['hi', 'हिंदी']] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setLang(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${lang === key ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {rules.map((rule) => (
          <div
            key={rule.id}
            className={`border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-all ${expandedId === rule.id ? 'bg-white dark:bg-slate-900 shadow-md' : 'bg-slate-50 dark:bg-slate-900/50'}`}
          >
            <button
              onClick={() => setExpandedId(expandedId === rule.id ? null : rule.id)}
              className="w-full flex items-center justify-between p-5 text-left gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-10 h-10 ${rule.bg} ${rule.color} rounded-xl flex items-center justify-center shrink-0`}>
                  <rule.icon size={20} />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 dark:text-white text-sm sm:text-base">{rule.title}</div>
                  <div className="text-[11px] font-semibold text-slate-400">{rule.rbe}</div>
                </div>
              </div>
              {expandedId === rule.id ? <ChevronDown className="text-slate-400 shrink-0" /> : <ChevronRight className="text-slate-400 shrink-0" />}
            </button>
            {expandedId === rule.id && (
              <div className="px-5 pb-5 pl-5 sm:pl-[72px] space-y-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {(lang === 'both' || lang === 'en') && <p>{rule.en}</p>}
                {(lang === 'both' || lang === 'hi') && (
                  <p className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 rounded-xl p-3 text-slate-700 dark:text-blue-100">
                    {rule.hi}
                  </p>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl text-white">
        <h2 className="text-xl font-black mb-5">Official HRMS Mutual Transfer Workflow</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { step: 1, title: 'Find & Verify Match', desc: 'Match via RailMatch Pro & verify IREM eligibility.' },
            { step: 2, title: 'Submit on HRMS', desc: 'Both employees submit mutual request + declarations.' },
            { step: 3, title: 'Division NOC', desc: 'DRM / Personnel Branch checks roster, vigilance & quarters.' },
            { step: 4, title: 'Transfer Order', desc: 'Accepting unit approves; relieving order issued.' },
          ].map((s) => (
            <div key={s.step} className="bg-white/10 border border-white/10 rounded-2xl p-4">
              <div className="w-8 h-8 rounded-full bg-blue-500 text-white font-black text-sm flex items-center justify-center mb-3">{s.step}</div>
              <div className="font-bold text-sm mb-1">{s.title}</div>
              <p className="text-xs text-slate-300">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
