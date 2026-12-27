import React, { useState, useRef, useEffect } from 'react';
import { Bot, X, Send, Sparkles, Loader2 } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface Message {
  role: 'user' | 'model';
  text: string;
}

export default function AIChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'model',
      text: `Welcome! I am your **Rule Guide Assistant** for Indian Railways mutual transfer procedures — including IREM Vol-I Para 226, RBE 131/2017, reversion rules, medical standards, and HRMS NOC workflow. Ask in English or Hindi.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (textOverride?: string) => {
    const userMsg = (textOverride ?? input).trim();
    if (!userMsg || loading) return;

    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: userMsg }]);
    setLoading(true);

    try {
      const history = messages.slice(-10);
      const { ok, data } = await apiFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: userMsg, history }),
      });
      setMessages((prev) => [
        ...prev,
        { role: 'model', text: ok && data?.reply ? data.reply : data?.message || 'Unable to respond right now.' },
      ]);
    } catch {
      setMessages((prev) => [...prev, { role: 'model', text: 'Network error. Please try again.' }]);
    } finally {
      setLoading(false);
    }
  };

  const renderText = (text: string) =>
    text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
      part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part
    );

  return (
    <>
      <button
        onClick={() => setIsOpen((o) => !o)}
        className={`fixed bottom-20 lg:bottom-6 right-5 w-13 h-13 rounded-2xl shadow-xl flex items-center justify-center z-40 transition-all cursor-pointer border border-white/15 ${
          isOpen ? 'bg-[#1F1D1B]' : 'bg-[#0F4C4C] hover:bg-[#0A3939] hover:scale-105'
        }`}
        aria-label="Open Rule Guide Assistant"
      >
        {isOpen ? <X size={20} className="text-[#FAF6EF]" /> : <Bot size={22} className="text-[#FAF6EF]" />}
      </button>

      {isOpen && (
        <div
          className="fixed bottom-36 lg:bottom-22 right-4 sm:right-6 w-[calc(100vw-2rem)] sm:w-96 glass-layer-1 rounded-2xl shadow-2xl z-50 flex flex-col overflow-hidden"
          style={{ height: 'min(520px, calc(100vh - 160px))' }}
        >
          <div className="forest-panel px-5 py-4 flex items-center gap-3">
            <div className="w-9 h-9 bg-white/12 rounded-xl flex items-center justify-center">
              <Bot size={18} className="text-[#F0C29E]" />
            </div>
            <div>
              <div className="font-bold text-[#FAF6EF] flex items-center gap-1.5 text-sm">
                Rule Guide Assistant
              </div>
              <div className="text-[#CBE0DC] text-[11px]">IREM Vol-I Para 226 &amp; RBE Circular Help</div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/60 dark:bg-slate-950/40">
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white rounded-br-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-100 shadow-xs border border-slate-100 dark:border-slate-700 rounded-bl-sm'
                  }`}
                >
                  {renderText(msg.text)}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-white dark:bg-slate-800 rounded-2xl px-4 py-3 border border-slate-100 dark:border-slate-700">
                  <Loader2 size={16} className="animate-spin text-indigo-500" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {messages.length === 1 && (
            <div className="px-4 pb-2 flex flex-wrap gap-1.5 bg-white dark:bg-slate-900 pt-2">
              {['Bottom seniority rule?', 'SC/ST roster rule?', 'Promotee reversion?', 'Documents needed?'].map((q) => (
                <button
                  key={q}
                  onClick={() => handleSend(q)}
                  className="text-[11px] bg-indigo-50 text-indigo-700 font-bold px-2.5 py-1 rounded-full border border-indigo-100 hover:bg-indigo-100"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
                placeholder="Ask about mutual transfer rules..."
                className="flex-1 px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:ring-2 focus:ring-indigo-400"
              />
              <button
                onClick={() => handleSend()}
                disabled={loading || !input.trim()}
                className="w-10 h-10 bg-[#0F4C4C] text-[#FAF6EF] rounded-xl flex items-center justify-center hover:bg-[#0A3939] disabled:opacity-40 cursor-pointer"
              >
                <Send size={16} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
