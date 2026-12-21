import React, { useState } from 'react';
import { Sparkles, Copy, Download, Loader2 } from 'lucide-react';
import { apiFetch, escapeHtml, openPrintableDocument } from '../lib/api';

export default function CoverLetterGenerator() {
  const [loading, setLoading] = useState(false);
  const [letter, setLetter] = useState('');
  const [provider, setProvider] = useState('');
  const [copied, setCopied] = useState(false);
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [partnerName, setPartnerName] = useState('');
  const [partnerHrmsId, setPartnerHrmsId] = useState('');
  const [partnerZone, setPartnerZone] = useState('');
  const [partnerDivision, setPartnerDivision] = useState('');

  const generate = async () => {
    setLoading(true);
    try {
      const { ok, data } = await apiFetch('/api/ai/cover-letter', {
        method: 'POST',
        body: JSON.stringify({
          partnerName,
          partnerHrmsId,
          partnerZone,
          partnerDivision,
          language,
        }),
      });
      if (ok && data?.letter) {
        setLetter(data.letter);
        setProvider(data.provider || '');
      } else {
        setLetter(data?.message || 'Could not generate application letter.');
      }
    } finally {
      setLoading(false);
    }
  };

  const copyLetter = () => {
    navigator.clipboard.writeText(letter);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const printLetter = () => {
    openPrintableDocument('Mutual Transfer Application', `<pre>${escapeHtml(letter)}</pre>`);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-purple-100 text-purple-600 rounded-xl flex items-center justify-center">
            <Sparkles size={22} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-white">Mutual Transfer Application Generator</h3>
            <p className="text-slate-500 text-xs">Formal Para 226 letter in English or Hindi (works even without API key)</p>
          </div>
        </div>
        <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-start">
          <button onClick={() => setLanguage('en')} className={`px-3 py-1 rounded-lg text-xs font-bold ${language === 'en' ? 'bg-white dark:bg-slate-700 shadow-xs' : 'text-slate-500'}`}>English</button>
          <button onClick={() => setLanguage('hi')} className={`px-3 py-1 rounded-lg text-xs font-bold ${language === 'hi' ? 'bg-white dark:bg-slate-700 shadow-xs' : 'text-slate-500'}`}>हिंदी</button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <input value={partnerName} onChange={(e) => setPartnerName(e.target.value)} placeholder="Partner Name" className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none" />
        <input value={partnerHrmsId} onChange={(e) => setPartnerHrmsId(e.target.value.toUpperCase())} placeholder="Partner HRMS ID" className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none uppercase" />
        <input value={partnerZone} onChange={(e) => setPartnerZone(e.target.value)} placeholder="Partner Zone" className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none" />
        <input value={partnerDivision} onChange={(e) => setPartnerDivision(e.target.value)} placeholder="Partner Division" className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none" />
      </div>

      <button
        onClick={generate}
        disabled={loading}
        className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl font-bold text-sm shadow-md hover:opacity-95 disabled:opacity-50"
      >
        {loading ? <><Loader2 size={16} className="animate-spin" /> Generating...</> : <><Sparkles size={16} /> Generate Application Letter</>}
      </button>

      {letter && (
        <div className="mt-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase">{provider ? `Source: ${provider}` : ''}</span>
            <div className="flex gap-2">
              <button onClick={copyLetter} className="flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg">
                <Copy size={13} /> {copied ? 'Copied!' : 'Copy'}
              </button>
              <button onClick={printLetter} className="flex items-center gap-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 px-3 py-1.5 rounded-lg">
                <Download size={13} /> Print / PDF
              </button>
            </div>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 font-mono text-xs sm:text-sm text-slate-700 dark:text-slate-100 whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto">
            {letter}
          </div>
        </div>
      )}
    </div>
  );
}
