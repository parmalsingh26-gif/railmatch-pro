import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  MessageSquare,
  Phone,
  ShieldCheck,
  Send,
  Lock,
  ArrowLeft,
  Check,
  X,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

export default function ChatList() {
  const [connections, setConnections] = useState<any[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [contactUnlocked, setContactUnlocked] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadConnections = useCallback(async () => {
    const { ok, data } = await apiFetch('/api/connections');
    if (ok && Array.isArray(data?.connections)) {
      setConnections(data.connections);
    }
    setLoading(false);
  }, []);

  const loadMessages = useCallback(async (connId: string) => {
    const { ok, data } = await apiFetch(`/api/connections/${connId}/messages`);
    if (ok && data) {
      setMessages(Array.isArray(data.messages) ? data.messages : []);
      setContactUnlocked(Boolean(data.contactUnlocked));
    }
  }, []);

  useEffect(() => {
    loadConnections();
    const timer = setInterval(loadConnections, 20000);
    return () => clearInterval(timer);
  }, [loadConnections]);

  useEffect(() => {
    if (!activeId) return;
    loadMessages(activeId);
    const timer = setInterval(() => loadMessages(activeId), 10000);
    return () => clearInterval(timer);
  }, [activeId, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const activeConn = connections.find((c) => c._id === activeId);

  const handleAction = async (connId: string, action: 'accept' | 'decline' | 'cancel' | 'share_contact') => {
    setError('');
    const { ok, data } = await apiFetch(`/api/connections/${connId}`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    });
    if (!ok) {
      setError(data?.message || 'Action failed.');
      return;
    }
    await loadConnections();
    if (action === 'share_contact') await loadMessages(connId);
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !activeId || sending) return;
    setSending(true);
    setError('');
    try {
      const { ok, data } = await apiFetch(`/api/connections/${activeId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ text: newMessage.trim() }),
      });
      if (ok && data?.message) {
        setMessages((prev) => [...prev, data.message]);
        setNewMessage('');
        loadConnections();
      } else {
        setError(data?.message || 'Could not send message.');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-170px)] min-h-[480px] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
      {/* Sidebar */}
      <div className={`w-full md:w-80 border-r border-slate-100 dark:border-slate-800 flex flex-col shrink-0 ${activeId ? 'hidden md:flex' : 'flex'}`}>
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-800 dark:text-white">Messages & Requests</h2>
            <p className="text-xs text-slate-500">Privacy-first partner chat</p>
          </div>
          <button onClick={loadConnections} className="p-2 text-slate-400 hover:text-slate-600 rounded-lg" title="Refresh">
            <RefreshCw size={15} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-400">Loading conversations...</div>
          ) : connections.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400 space-y-2">
              <MessageSquare size={36} className="mx-auto opacity-30" />
              <p className="font-semibold text-slate-600 dark:text-slate-300">No connections yet</p>
              <p className="text-xs">Send a connection request from AI Matchmaker or Search & Filter.</p>
            </div>
          ) : (
            connections.map((c) => (
              <button
                key={c._id}
                onClick={() => setActiveId(c._id)}
                className={`w-full p-4 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${activeId === c._id ? 'bg-blue-50 dark:bg-blue-950/40' : ''}`}
              >
                <div className="w-11 h-11 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center text-white font-black text-xs shrink-0">
                  {(c.partner?.name || 'U').substring(0, 2).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-800 dark:text-white truncate">{c.partner?.name}</span>
                    {c.unreadCount > 0 && (
                      <span className="bg-blue-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full">
                        {c.unreadCount}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {c.partner?.zone} • GP ₹{c.partner?.gradePay}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                      c.status === 'accepted' ? 'bg-emerald-100 text-emerald-700' :
                      c.status === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'
                    }`}>
                      {c.status}
                    </span>
                    <span className="text-[11px] text-slate-400 truncate">{c.lastMessage}</span>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Chat Pane */}
      <div className={`flex-1 flex flex-col min-w-0 ${!activeId ? 'hidden md:flex' : 'flex'}`}>
        {!activeConn ? (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400 space-y-2 p-6 text-center">
            <MessageSquare size={48} className="opacity-20" />
            <p className="font-bold text-slate-600 dark:text-slate-300">Select a conversation</p>
            <p className="text-xs max-w-xs">Phone numbers stay masked until both parties click Share Contact.</p>
          </div>
        ) : (
          <>
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3 bg-white dark:bg-slate-900">
              <button onClick={() => setActiveId(null)} className="md:hidden text-slate-500 p-1">
                <ArrowLeft size={20} />
              </button>
              <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center text-white font-black text-xs shrink-0">
                {(activeConn.partner?.name || 'U').substring(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-sm text-slate-800 dark:text-white truncate">{activeConn.partner?.name}</div>
                <div className="text-xs text-slate-500 truncate">
                  {activeConn.partner?.hrmsId} • {activeConn.partner?.zone} • {activeConn.contactUnlocked ? `📱 ${activeConn.partner?.mobile}` : 'Phone Hidden'}
                </div>
              </div>
              <div className="ml-auto flex gap-2 shrink-0">
                {activeConn.status === 'accepted' && !activeConn.contactUnlocked && !activeConn.iSharedContact && (
                  <button
                    onClick={() => handleAction(activeConn._id, 'share_contact')}
                    className="flex items-center gap-1 text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-xl border border-blue-200"
                  >
                    <Phone size={13} /> Share Contact
                  </button>
                )}
                {activeConn.status === 'accepted' && activeConn.iSharedContact && !activeConn.contactUnlocked && (
                  <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200">
                    Waiting for partner
                  </span>
                )}
                {activeConn.contactUnlocked && (
                  <span className="flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
                    <ShieldCheck size={13} /> Unlocked
                  </span>
                )}
              </div>
            </div>

            {error && <div className="px-5 py-2 bg-rose-50 text-rose-700 text-xs font-semibold">{error}</div>}

            {activeConn.status === 'pending' ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4 bg-slate-50/50 dark:bg-slate-950/30">
                <Lock size={40} className="text-amber-500" />
                <h3 className="font-bold text-lg text-slate-800 dark:text-white">
                  {activeConn.direction === 'incoming' ? 'Incoming Transfer Request' : 'Request Pending Approval'}
                </h3>
                <p className="text-sm text-slate-500 max-w-md">
                  {activeConn.lastMessage}
                </p>
                {activeConn.direction === 'incoming' ? (
                  <div className="flex gap-3">
                    <button
                      onClick={() => handleAction(activeConn._id, 'accept')}
                      className="px-6 py-2.5 bg-emerald-600 text-white rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-emerald-700"
                    >
                      <Check size={16} /> Accept & Open Chat
                    </button>
                    <button
                      onClick={() => handleAction(activeConn._id, 'decline')}
                      className="px-5 py-2.5 bg-white border border-slate-300 text-slate-700 rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-slate-50"
                    >
                      <X size={16} /> Decline
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => handleAction(activeConn._id, 'cancel')}
                    className="px-5 py-2 border border-rose-200 text-rose-600 bg-rose-50 rounded-xl text-sm font-bold"
                  >
                    Cancel Request
                  </button>
                )}
              </div>
            ) : activeConn.status !== 'accepted' ? (
              <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">
                This connection is {activeConn.status}.
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50/50 dark:bg-slate-950/30">
                  {!contactUnlocked && (
                    <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800">
                      <Lock size={14} className="shrink-0" />
                      Mobile numbers typed in chat are auto-masked until both parties click <strong>Share Contact</strong>.
                    </div>
                  )}
                  {messages.length === 0 && (
                    <div className="text-center text-xs text-slate-400 py-8">Say hello and discuss your division/NOC readiness!</div>
                  )}
                  {messages.map((m) => (
                    <div key={m._id} className={`flex ${m.from === 'me' ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
                          m.from === 'me'
                            ? 'bg-blue-600 text-white rounded-br-sm'
                            : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-100 dark:border-slate-700 rounded-bl-sm'
                        }`}
                      >
                        <div>{m.text}</div>
                        <div className={`text-[10px] mt-1 ${m.from === 'me' ? 'text-blue-200' : 'text-slate-400'}`}>
                          {new Date(m.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>
                  ))}
                  <div ref={bottomRef} />
                </div>

                <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <div className="flex gap-2">
                    <input
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
                      placeholder="Type a message..."
                      className="flex-1 px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-400"
                    />
                    <button
                      onClick={sendMessage}
                      disabled={sending || !newMessage.trim()}
                      className="w-11 h-10 bg-blue-600 text-white rounded-xl flex items-center justify-center hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Send size={16} />
                    </button>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
