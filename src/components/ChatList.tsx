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
  Wifi,
  Shield,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function maskPhoneLocal(text: string, unlocked: boolean): string {
  if (unlocked) return text;
  return text.replace(/(?<!\d)[6-9]\d{9}(?!\d)/g, '[Number hidden — share contact]');
}

export default function ChatList() {
  const [connections, setConnections] = useState<any[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [contactUnlocked, setContactUnlocked] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [streamConnected, setStreamConnected] = useState(false);
  const [p2pState, setP2pState] = useState<'idle' | 'connecting' | 'open'>('idle');
  const [partnerTyping, setPartnerTyping] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const seenClientIdsRef = useRef<Set<string>>(new Set());
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const contactUnlockedRef = useRef(false);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    contactUnlockedRef.current = contactUnlocked;
  }, [contactUnlocked]);

  const closePeer = useCallback(() => {
    try {
      dcRef.current?.close();
    } catch {
      // ignore
    }
    try {
      pcRef.current?.close();
    } catch {
      // ignore
    }
    dcRef.current = null;
    pcRef.current = null;
    setP2pState('idle');
  }, []);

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

  const sendSignal = useCallback(async (connId: string, type: string, data?: unknown) => {
    await apiFetch(`/api/connections/${connId}/signal`, {
      method: 'POST',
      body: JSON.stringify({ type, data }),
    });
  }, []);

  const attachDataChannel = useCallback((dc: RTCDataChannel) => {
    dcRef.current = dc;
    dc.onopen = () => setP2pState('open');
    dc.onclose = () => setP2pState('idle');
    dc.onerror = () => setP2pState('idle');
    dc.onmessage = (ev) => {
      try {
        const frame = JSON.parse(String(ev.data || '{}'));
        if (frame?.type === 'chat' && typeof frame.text === 'string') {
          if (frame.clientMsgId && seenClientIdsRef.current.has(frame.clientMsgId)) return;
          if (frame.clientMsgId) seenClientIdsRef.current.add(frame.clientMsgId);
          setMessages((prev) => [
            ...prev,
            {
              _id: frame.clientMsgId || `p2p-${Date.now()}`,
              clientMsgId: frame.clientMsgId,
              from: 'them',
              text: maskPhoneLocal(frame.text, contactUnlockedRef.current),
              createdAt: frame.createdAt || new Date().toISOString(),
              viaP2p: true,
            },
          ]);
        } else if (frame?.type === 'typing') {
          setPartnerTyping(true);
          if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
          typingTimerRef.current = setTimeout(() => setPartnerTyping(false), 2600);
        }
      } catch {
        // ignore malformed data channel payload
      }
    };
  }, []);

  const ensurePeerConnection = useCallback(
    (connId: string, createOffer: boolean) => {
      if (typeof RTCPeerConnection === 'undefined') return null;
      if (pcRef.current) return pcRef.current;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;
      setP2pState('connecting');

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendSignal(connId, 'ice', e.candidate.toJSON());
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') setP2pState('open');
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
          setP2pState('idle');
        }
      };

      pc.ondatachannel = (e) => {
        attachDataChannel(e.channel);
      };

      if (createOffer) {
        const dc = pc.createDataChannel('railmatch-chat', { ordered: true });
        attachDataChannel(dc);
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer).then(() => sendSignal(connId, 'offer', offer)))
          .catch(() => setP2pState('idle'));
      }

      return pc;
    },
    [attachDataChannel, sendSignal]
  );

  // Authenticated SSE stream with short-lived ticket + automatic reconnect
  useEffect(() => {
    let es: EventSource | null = null;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const connectStream = async () => {
      if (cancelled) return;
      const { ok, data } = await apiFetch('/api/connections/stream-token', { method: 'POST' });
      if (!ok || !data?.ticket || cancelled) {
        const delay = Math.min(15_000, 3000 * Math.pow(1.4, attempt++));
        retryTimer = setTimeout(connectStream, delay);
        return;
      }

      es = new EventSource(`/api/connections/events?ticket=${encodeURIComponent(data.ticket)}`);

      es.addEventListener('connected', () => {
        attempt = 0;
        setStreamConnected(true);
      });

      es.addEventListener('connection_update', () => {
        loadConnections();
      });

      es.addEventListener('new_message', (ev: MessageEvent) => {
        try {
          const payload = JSON.parse(ev.data);
          const msg = payload?.message;
          if (!msg) return;
          if (payload.connectionId === activeIdRef.current) {
            if (msg.clientMsgId && seenClientIdsRef.current.has(msg.clientMsgId)) return;
            if (msg.clientMsgId) seenClientIdsRef.current.add(msg.clientMsgId);
            setMessages((prev) => {
              if (prev.some((m) => m._id === msg._id || (msg.clientMsgId && m.clientMsgId === msg.clientMsgId))) {
                return prev;
              }
              return [...prev, msg];
            });
          }
          loadConnections();
        } catch {
          // ignore
        }
      });

      es.addEventListener('webrtc_signal', async (ev: MessageEvent) => {
        try {
          const sig = JSON.parse(ev.data);
          const connId = sig?.connectionId;
          if (!connId || connId !== activeIdRef.current) return;

          if (sig.type === 'typing') {
            setPartnerTyping(true);
            if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
            typingTimerRef.current = setTimeout(() => setPartnerTyping(false), 2600);
            return;
          }

          if (sig.type === 'peer_ready') {
            // Peer joined chat; initiate offer if we haven't connected yet
            if (!pcRef.current) ensurePeerConnection(connId, true);
            return;
          }

          if (sig.type === 'offer' && sig.data) {
            const pc = ensurePeerConnection(connId, false);
            if (!pc) return;
            await pc.setRemoteDescription(new RTCSessionDescription(sig.data));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await sendSignal(connId, 'answer', answer);
            return;
          }

          if (sig.type === 'answer' && sig.data && pcRef.current) {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(sig.data));
            return;
          }

          if (sig.type === 'ice' && sig.data && pcRef.current) {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(sig.data));
          }
        } catch {
          // Graceful fallback to SSE relay
        }
      });

      es.onerror = () => {
        setStreamConnected(false);
        es?.close();
        if (!cancelled) {
          const delay = Math.min(15_000, 3000 * Math.pow(1.4, attempt++));
          retryTimer = setTimeout(connectStream, delay);
        }
      };
    };

    connectStream();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      es?.close();
    };
  }, [loadConnections, ensurePeerConnection, sendSignal]);

  // Initial load & light background refresh for presence
  useEffect(() => {
    loadConnections();
    const timer = setInterval(() => {
      if (!document.hidden) loadConnections();
    }, 30_000);
    return () => clearInterval(timer);
  }, [loadConnections]);

  const activeConn = connections.find((c) => c._id === activeId);

  // When switching conversations, reset P2P, load history & announce readiness
  useEffect(() => {
    closePeer();
    setPartnerTyping(false);
    if (!activeId) return;
    loadMessages(activeId);
    const conn = connections.find((c) => c._id === activeId);
    if (conn?.status === 'accepted') {
      sendSignal(activeId, 'peer_ready', { ts: Date.now() }).catch(() => {});
    }
    return () => {
      closePeer();
    };
  }, [activeId, loadMessages, closePeer, sendSignal]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, partnerTyping]);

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
    if (action === 'share_contact' || action === 'accept') await loadMessages(connId);
  };

  const handleTyping = (val: string) => {
    setNewMessage(val);
    if (!activeId || activeConn?.status !== 'accepted') return;
    const now = Date.now();
    if (now - lastTypingSentRef.current < 1500) return;
    lastTypingSentRef.current = now;
    if (dcRef.current && dcRef.current.readyState === 'open') {
      try {
        dcRef.current.send(JSON.stringify({ type: 'typing' }));
      } catch {
        // ignore
      }
    } else {
      sendSignal(activeId, 'typing', {}).catch(() => {});
    }
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !activeId || sending) return;
    const textToSend = newMessage.trim();
    const clientMsgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    seenClientIdsRef.current.add(clientMsgId);

    setSending(true);
    setError('');

    // 1. Instant P2P delivery over DTLS-encrypted WebRTC DataChannel if open
    const sentViaP2p = (() => {
      if (dcRef.current && dcRef.current.readyState === 'open') {
        try {
          dcRef.current.send(
            JSON.stringify({
              type: 'chat',
              clientMsgId,
              text: maskPhoneLocal(textToSend, contactUnlocked),
              createdAt: new Date().toISOString(),
            })
          );
          return true;
        } catch {
          return false;
        }
      }
      return false;
    })();

    // Optimistic immediate render
    const safeLocal = maskPhoneLocal(textToSend, contactUnlocked);
    setMessages((prev) => [
      ...prev,
      {
        _id: clientMsgId,
        clientMsgId,
        from: 'me',
        text: safeLocal,
        createdAt: new Date().toISOString(),
        viaP2p: sentViaP2p,
      },
    ]);
    setNewMessage('');

    // 2. Persist durably in database & push SSE fallback
    try {
      const { ok, data } = await apiFetch(`/api/connections/${activeId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ text: textToSend, clientMsgId }),
      });
      if (ok && data?.message) {
        setMessages((prev) =>
          prev.map((m) => (m.clientMsgId === clientMsgId ? { ...data.message, viaP2p: sentViaP2p } : m))
        );
        loadConnections();
      } else {
        setError(data?.message || 'Could not save message.');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-170px)] min-h-[480px] glass-porcelain rounded-3xl overflow-hidden">
      {/* Sidebar */}
      <div className={`w-full md:w-80 border-r border-[#0A2E2E]/10 dark:border-white/10 flex flex-col shrink-0 ${activeId ? 'hidden md:flex' : 'flex'}`}>
        <div className="p-5 border-b border-[#0A2E2E]/10 dark:border-white/10 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-[#0A2E2E] dark:text-white">Messages &amp; Requests</h2>
            <p className="text-[11px] text-[#5C625F] flex items-center gap-1.5 mt-0.5">
              <span className={`w-1.5 h-1.5 rounded-full ${streamConnected ? 'bg-emerald-500' : 'bg-amber-400'}`} />
              {streamConnected ? 'Live WebRTC / Encrypted Stream' : 'Connecting live chat…'}
            </p>
          </div>
          <button onClick={loadConnections} className="p-2 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer" title="Refresh">
            <RefreshCw size={15} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#0A2E2E]/6 dark:divide-white/8">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-400">Loading conversations...</div>
          ) : connections.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400 space-y-2">
              <MessageSquare size={36} className="mx-auto opacity-30" />
              <p className="font-semibold text-slate-600 dark:text-slate-300">No connections yet</p>
              <p className="text-xs">Send a connection request from Mutual Matches or Directory.</p>
            </div>
          ) : (
            connections.map((c) => (
              <button
                key={c._id}
                onClick={() => setActiveId(c._id)}
                className={`w-full p-4 flex items-center gap-3 text-left hover:bg-[#F7F2EA]/70 dark:hover:bg-white/5 transition-colors cursor-pointer ${
                  activeId === c._id ? 'bg-[#E4F2ED]/80 dark:bg-teal-950/40' : ''
                }`}
              >
                <div className="relative w-11 h-11 bg-[#0A2E2E] dark:bg-teal-600 rounded-xl flex items-center justify-center text-[#FBF8F3] font-black text-xs shrink-0">
                  {(c.partner?.name || 'U').substring(0, 2).toUpperCase()}
                  {c.partnerOnline && (
                    <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-[#121716]" title="Online now" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[#0A2E2E] dark:text-white truncate">{c.partner?.name}</span>
                    {c.unreadCount > 0 && (
                      <span className="bg-[#C85A26] text-white text-[10px] font-black px-1.5 py-0.5 rounded-full">
                        {c.unreadCount}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#5C625F] truncate">
                    {c.partner?.zone} • GP ₹{c.partner?.gradePay}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span
                      className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                        c.status === 'accepted'
                          ? 'bg-emerald-100 text-emerald-700'
                          : c.status === 'pending'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-slate-100 text-slate-500'
                      }`}
                    >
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
            <p className="text-xs max-w-xs">
              Real-time DTLS-encrypted WebRTC P2P chat with automatic live fallback. Phone numbers stay masked until both parties click Share Contact.
            </p>
          </div>
        ) : (
          <>
            <div className="px-5 py-3.5 border-b border-[#0A2E2E]/10 dark:border-white/10 flex flex-wrap items-center gap-3">
              <button onClick={() => setActiveId(null)} className="md:hidden text-slate-500 p-1 cursor-pointer">
                <ArrowLeft size={20} />
              </button>
              <div className="relative w-10 h-10 bg-[#0A2E2E] dark:bg-teal-600 rounded-xl flex items-center justify-center text-white font-black text-xs shrink-0">
                {(activeConn.partner?.name || 'U').substring(0, 2).toUpperCase()}
                {activeConn.partnerOnline && (
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white" />
                )}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-sm text-[#0A2E2E] dark:text-white truncate flex items-center gap-2">
                  <span>{activeConn.partner?.name}</span>
                  {activeConn.status === 'accepted' && (
                    <span
                      className={`inline-flex items-center gap-1 text-[9.5px] font-mono font-bold px-2 py-0.5 rounded-full ${
                        p2pState === 'open'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/50 dark:text-sky-300'
                      }`}
                    >
                      {p2pState === 'open' ? (
                        <>
                          <Wifi size={10} /> WebRTC P2P Live (DTLS)
                        </>
                      ) : (
                        <>
                          <Shield size={10} /> Live Encrypted Stream
                        </>
                      )}
                    </span>
                  )}
                </div>
                <div className="text-xs text-[#5C625F] truncate">
                  {activeConn.partner?.hrmsId} • {activeConn.partner?.zone} •{' '}
                  {activeConn.contactUnlocked ? `📱 ${activeConn.partner?.mobile}` : 'Phone Hidden'}
                </div>
              </div>
              <div className="ml-auto flex gap-2 shrink-0">
                {activeConn.status === 'accepted' && !activeConn.contactUnlocked && !activeConn.iSharedContact && (
                  <button
                    onClick={() => handleAction(activeConn._id, 'share_contact')}
                    className="flex items-center gap-1 text-xs font-bold text-[#0A2E2E] bg-[#E4F2ED] hover:bg-[#D5ECE4] px-3 py-1.5 rounded-xl border border-[#0D6B5E]/20 cursor-pointer"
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
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4 bg-[#F7F2EA]/40 dark:bg-black/20">
                <Lock size={40} className="text-amber-500" />
                <h3 className="font-bold text-lg text-[#0A2E2E] dark:text-white">
                  {activeConn.direction === 'incoming' ? 'Incoming Transfer Request' : 'Request Pending Approval'}
                </h3>
                <p className="text-sm text-[#5C625F] max-w-md">{activeConn.lastMessage}</p>
                {activeConn.direction === 'incoming' ? (
                  <div className="flex gap-3">
                    <button
                      onClick={() => handleAction(activeConn._id, 'accept')}
                      className="px-6 py-2.5 bg-emerald-600 text-white rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-emerald-700 cursor-pointer"
                    >
                      <Check size={16} /> Accept &amp; Open Live Chat
                    </button>
                    <button
                      onClick={() => handleAction(activeConn._id, 'decline')}
                      className="px-5 py-2.5 bg-white border border-slate-300 text-slate-700 rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-slate-50 cursor-pointer"
                    >
                      <X size={16} /> Decline
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => handleAction(activeConn._id, 'cancel')}
                    className="px-5 py-2 border border-rose-200 text-rose-600 bg-rose-50 rounded-xl text-sm font-bold cursor-pointer"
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
                <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#F7F2EA]/35 dark:bg-black/20">
                  {!contactUnlocked && (
                    <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl p-3 text-xs text-amber-800 dark:text-amber-300">
                      <Lock size={14} className="shrink-0" />
                      Mobile numbers typed in chat are auto-masked until both parties click <strong>Share Contact</strong>.
                    </div>
                  )}
                  {messages.length === 0 && (
                    <div className="text-center text-xs text-slate-400 py-8">
                      Say hello and discuss your division, reversion consent &amp; NOC readiness!
                    </div>
                  )}
                  {messages.map((m) => (
                    <div key={m._id} className={`flex ${m.from === 'me' ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
                          m.from === 'me'
                            ? 'bg-[#0A2E2E] dark:bg-teal-600 text-[#FBF8F3] rounded-br-sm'
                            : 'bg-white dark:bg-slate-800 text-[#141C1B] dark:text-slate-100 border border-[#0A2E2E]/10 dark:border-slate-700 rounded-bl-sm'
                        }`}
                      >
                        <div>{m.text}</div>
                        <div className={`text-[10px] mt-1 flex items-center justify-end gap-1.5 ${m.from === 'me' ? 'text-teal-200/80' : 'text-slate-400'}`}>
                          {m.viaP2p && <span className="font-mono text-[9px] opacity-80">P2P</span>}
                          {new Date(m.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>
                  ))}
                  {partnerTyping && (
                    <div className="text-[11px] font-semibold text-[#0D6B5E] dark:text-teal-300 italic px-1">
                      {activeConn.partner?.name} is typing…
                    </div>
                  )}
                  <div ref={bottomRef} />
                </div>

                <div className="p-3 border-t border-[#0A2E2E]/10 dark:border-white/10">
                  <div className="flex gap-2">
                    <input
                      value={newMessage}
                      onChange={(e) => handleTyping(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
                      placeholder="Type a message…"
                      className="flex-1 px-4 py-2.5 bg-[#F7F2EA]/70 dark:bg-slate-800 border border-[#0A2E2E]/12 dark:border-slate-700 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#0D6B5E]/30"
                    />
                    <button
                      onClick={sendMessage}
                      disabled={sending || !newMessage.trim()}
                      className="w-11 h-10 bg-[#0A2E2E] dark:bg-teal-500 text-white dark:text-[#061D1D] rounded-xl flex items-center justify-center hover:opacity-90 disabled:opacity-50 cursor-pointer"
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
