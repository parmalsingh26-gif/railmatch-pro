import React, { useState } from 'react';
import { Bot, FileJson, CheckCircle2, AlertTriangle, UploadCloud } from 'lucide-react';
import { apiFetch } from '../lib/api';

export default function BulkChatImporter({ onImported }: { onImported?: () => void }) {
  const [rawText, setRawText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [parsedData, setParsedData] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleProcess = async () => {
    if (!rawText.trim()) {
      setError('Please paste raw WhatsApp/Telegram chat text first.');
      return;
    }
    setIsProcessing(true);
    setError('');
    setSuccess('');
    setParsedData(null);

    try {
      const { ok, data } = await apiFetch('/api/ai/parse-chats', {
        method: 'POST',
        body: JSON.stringify({ rawText }),
      });
      if (!ok) {
        setError(data?.message || 'Failed to parse chat text.');
        return;
      }
      setParsedData(Array.isArray(data?.requests) ? data.requests : []);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBulkImport = async () => {
    if (!parsedData || parsedData.length === 0) return;
    setIsProcessing(true);
    setError('');
    try {
      const { ok, data } = await apiFetch('/api/admin/bulk-import', {
        method: 'POST',
        body: JSON.stringify({ requests: parsedData }),
      });
      if (!ok) {
        setError(data?.message || 'Bulk import failed.');
        return;
      }
      setSuccess(data?.message || 'Imported successfully.');
      setParsedData(null);
      setRawText('');
      onImported?.();
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center">
          <Bot size={24} />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-800 dark:text-white">Server-Side AI Bulk Chat Importer</h2>
          <p className="text-slate-500 text-xs">Uses backend GEMINI_API_KEY (never exposed to browser) with Zod validation & audit logs.</p>
        </div>
      </div>

      <textarea
        value={rawText}
        onChange={(e) => setRawText(e.target.value)}
        placeholder="Paste exported WhatsApp / Telegram mutual transfer messages..."
        className="w-full h-40 px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl outline-none font-mono text-xs"
      />

      {error && (
        <div className="flex items-center gap-2 p-3 bg-rose-50 text-rose-700 rounded-xl border border-rose-200 text-xs font-semibold">
          <AlertTriangle size={16} /> {error}
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-200 text-xs font-semibold">
          <CheckCircle2 size={16} /> {success}
        </div>
      )}

      <div className="flex justify-end">
        <button
          onClick={handleProcess}
          disabled={isProcessing}
          className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm disabled:opacity-50"
        >
          <FileJson size={16} /> {isProcessing ? 'Processing...' : 'Extract Structured Data'}
        </button>
      </div>

      {parsedData && (
        <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
          <div className="bg-slate-900 text-emerald-400 p-4 rounded-2xl font-mono text-xs overflow-auto max-h-64">
            <pre>{JSON.stringify(parsedData, null, 2)}</pre>
          </div>
          <div className="flex items-center justify-between bg-indigo-50 p-3.5 rounded-xl border border-indigo-100">
            <span className="text-xs font-bold text-indigo-800">Found {parsedData.length} parsed request(s)</span>
            <button
              onClick={handleBulkImport}
              disabled={isProcessing}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold text-xs"
            >
              <UploadCloud size={15} /> Import All to Database
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
