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
      text: `Namaste! I'm **RailBot**, your guide for Indian Railways mutual transfer rules (IREM Para 226, RBE 131/2017, reversion, medical standards & HRMS NOC). Aap Hindi/Hinglish ya English mein pooch sakte hain!`,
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
        className={`fixed bottom-5 right-5 w-14 h-14 rounded-2xl shadow-2xl flex items-center justify-center z-50 transition-all ${
          isOpen ? 'bg-slate-800' : 'bg-gradient-to-br from-indigo-600 to-purple-600 hover:scale-105'
        }`}
        aria-label="Open RailBot assistant"
      >
        {isOpen ? <X size={22} className="text-white" /> : <Bot size={26} className="text-white" />}
      </button>

      {isOpen && (
        <div
          className="fixed bottom-22 right-4 sm:right-6 w-[calc(100vw-2rem)] sm:w-96 bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 z-50 flex flex-col overflow-hidden"
          style={{ height: 'min(520px, calc(100vh - 120px))' }}
        >
          <div className="bg-gradient-to-r from-indigo-600 to-purple-600 px-5 py-4 flex items-center gap-3">
            <div className="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center">
              <Bot size={20} className="text-white" />
            </div>
            <div>
              <div className="font-bold text-white flex items-center gap-1.5 text-sm">
                RailBot <Sparkles size={12} className="text-yellow-300" />
              </div>
              <div className="text-indigo-100 text-[11px]">Secure Server-Side Railway Rule Assistant</div>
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
                className="w-10 h-10 bg-indigo-600 text-white rounded-xl flex items-center justify-center hover:bg-indigo-700 disabled:opacity-40"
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
