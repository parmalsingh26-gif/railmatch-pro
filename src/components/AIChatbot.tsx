import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Send,
  Loader2,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Radio,
  ArrowRight,
  GitBranch,
  Sparkles,
  BellPlus,
  PlusCircle,
  FileCheck2,
  Search,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { t, type AppLang } from '../lib/i18n';
import { cn } from '../lib/cn';

interface MatchMini {
  id: string;
  name: string;
  zone: string;
  division: string;
  post: string;
  gradePay: string;
  category: string;
  wantedZones: string[];
  wantedDivisions?: string[];
  matchScore?: number;
  isNearby?: boolean;
}

interface ActionBtn {
  label: string;
  action: 'navigate' | 'search' | 'quickpost' | 'alert' | 'auth';
  target?: string;
}

interface Message {
  role: 'user' | 'model';
  text: string;
  speechText?: string;
  matches?: MatchMini[];
  chains?: any[];
  actions?: ActionBtn[];
  responseMs?: number;
}

interface AIChatbotProps {
  onNavigate?: (tab: string) => void;
  onRunSearch?: (query: string) => void;
  onOpenQuickPost?: () => void;
  onSaveAlert?: (query: string) => void;
  onRequireAuth?: (mode: 'login' | 'register', reason?: string) => void;
  lang?: AppLang;
}

export default function AIChatbot({
  onNavigate,
  onRunSearch,
  onOpenQuickPost,
  onSaveAlert,
  onRequireAuth,
  lang = 'en',
}: AIChatbotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'hi-IN' | 'en-IN'>(lang === 'hi' ? 'hi-IN' : 'en-IN');
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'model',
      text:
        lang === 'hi'
          ? 'नमस्ते! मैं **IRMutual लाइव सहायक** हूँ। मुझसे **बोलकर या लिखकर** अपना रूट पूछें — मैं तुरंत लाइव डेटाबेस से मैच और 3-वे चेन निकाल दूँगा!'
          : 'Namaste! I am **IRMutual Live Sahayak**. **Speak or type** your route — I search the live database in milliseconds and show exact matches, 3-way chains & official rules!',
      actions: [
        { label: lang === 'hi' ? 'मेरा ट्रांसफर डालें' : 'Post My Transfer', action: 'quickpost' },
        { label: lang === 'hi' ? 'फॉर्म / PDF' : 'Forms & PDF', action: 'navigate', target: 'forms' },
      ],
    },
  ]);
  const [input, setInput] = useState('');
  const [interimText, setInterimText] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speakerEnabled, setSpeakerEnabled] = useState(true);
  const [liveTalkMode, setLiveTalkMode] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const liveTalkRef = useRef(false);
  const isOpenRef = useRef(false);
  const speakerEnabledRef = useRef(true);

  useEffect(() => {
    setVoiceLang(lang === 'hi' ? 'hi-IN' : 'en-IN');
  }, [lang]);

  useEffect(() => {
    liveTalkRef.current = liveTalkMode;
  }, [liveTalkMode]);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    speakerEnabledRef.current = speakerEnabled;
  }, [speakerEnabled]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, interimText]);

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
    setInterimText('');
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopListening();
      stopSpeech();
      setLiveTalkMode(false);
    }
  }, [isOpen, stopListening, stopSpeech]);

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeech();
    };
  }, [stopListening, stopSpeech]);

  const startListeningRef = useRef<() => void>(() => {});

  const speakReply = useCallback(
    (text: string) => {
      if (
        !speakerEnabledRef.current ||
        typeof window === 'undefined' ||
        !('speechSynthesis' in window) ||
        !text
      ) {
        if (liveTalkRef.current && isOpenRef.current) {
          setTimeout(() => startListeningRef.current(), 350);
        }
        return;
      }

      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const hasDevanagari = /[\u0900-\u097F]/.test(text);
      const targetLang = hasDevanagari ? 'hi-IN' : voiceLang;
      const preferredVoice =
        voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(hasDevanagari ? 'hi' : 'en-in')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));

      if (preferredVoice) utter.voice = preferredVoice;
      utter.lang = preferredVoice?.lang || targetLang;
      utter.rate = 1.02;
      utter.pitch = 1.0;

      utter.onstart = () => setSpeaking(true);
      utter.onend = () => {
        setSpeaking(false);
        if (liveTalkRef.current && isOpenRef.current) {
          setTimeout(() => startListeningRef.current(), 350);
        }
      };
      utter.onerror = () => {
        setSpeaking(false);
      };

      window.speechSynthesis.speak(utter);
    },
    [voiceLang]
  );

  const handleSend = useCallback(
    async (textOverride?: string, fromVoice = false) => {
      const userMsg = (textOverride ?? input).trim();
      if (!userMsg || loading) return;

      stopSpeech();
      setInput('');
      setInterimText('');
      setMessages((prev) => [...prev, { role: 'user', text: userMsg }]);
      setLoading(true);

      try {
        const history = messages.slice(-8).map((m) => ({ role: m.role, text: m.text }));
        const { ok, data } = await apiFetch('/api/ai/chat', {
          method: 'POST',
          body: JSON.stringify({ message: userMsg, history }),
        });

        const botMsg: Message = {
          role: 'model',
          text:
            ok && data?.reply
              ? data.reply
              : data?.message || 'Could not reach server right now. Please try again.',
          speechText: data?.speechText,
          matches: Array.isArray(data?.matches) ? data.matches : undefined,
          chains: Array.isArray(data?.chains) ? data.chains : undefined,
          actions: Array.isArray(data?.actions) ? data.actions : undefined,
          responseMs: typeof data?.responseMs === 'number' ? data.responseMs : undefined,
        };
        setMessages((prev) => [...prev, botMsg]);

        if ((fromVoice || liveTalkRef.current) && botMsg.speechText) {
          speakReply(botMsg.speechText);
        }
      } catch {
        setMessages((prev) => [
          ...prev,
          { role: 'model', text: 'Network issue. Please check connection and retry.' },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [input, loading, messages, speakReply, stopSpeech]
  );

  const startListening = useCallback(() => {
    if (typeof window === 'undefined') return;
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: 'Voice input requires Chrome, Edge, or Safari on mobile/desktop. Please type your query below.',
        },
      ]);
      setLiveTalkMode(false);
      return;
    }

    stopSpeech();
    stopListening();

    const recognition = new SpeechRec();
    recognition.lang = voiceLang;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let finalTranscript = '';

    recognition.onstart = () => {
      setListening(true);
      setInterimText('');
    };

    recognition.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalTranscript += `${piece} `;
        } else {
          interim += piece;
        }
      }
      setInterimText((finalTranscript + interim).trim());
    };

    recognition.onerror = (event: any) => {
      setListening(false);
      setInterimText('');
      if (event?.error === 'not-allowed') {
        setLiveTalkMode(false);
        setMessages((prev) => [
          ...prev,
          {
            role: 'model',
            text: 'Microphone permission was blocked. Please allow mic access in your browser address bar to talk live.',
          },
        ]);
      }
    };

    recognition.onend = () => {
      setListening(false);
      const spoken = finalTranscript.trim();
      setInterimText('');
      if (spoken) {
        handleSend(spoken, true);
      } else if (liveTalkRef.current && isOpenRef.current) {
        // Keep listening gently in Live Talk mode
        setTimeout(() => {
          if (liveTalkRef.current && isOpenRef.current) startListeningRef.current();
        }, 600);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setListening(false);
    }
  }, [handleSend, stopListening, stopSpeech, voiceLang]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  const toggleLiveTalk = () => {
    if (liveTalkMode) {
      setLiveTalkMode(false);
      stopListening();
      stopSpeech();
    } else {
      setLiveTalkMode(true);
      setSpeakerEnabled(true);
      startListening();
    }
  };

  const handleAction = (act: ActionBtn) => {
    if (act.action === 'navigate' && act.target) {
      onNavigate?.(act.target);
      setIsOpen(false);
    } else if (act.action === 'search' && act.target) {
      onRunSearch?.(act.target);
      setIsOpen(false);
    } else if (act.action === 'quickpost') {
      onOpenQuickPost?.();
      setIsOpen(false);
    } else if (act.action === 'alert' && act.target) {
      onSaveAlert?.(act.target);
    } else if (act.action === 'auth') {
      onRequireAuth?.('register', 'Sign in or create a free profile to unlock personalized matches.');
      setIsOpen(false);
    }
  };

  const renderText = (text: string) =>
    text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className="font-bold text-[#0A2E2E] dark:text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return (
          <em key={i} className="italic opacity-90">
            {part.slice(1, -1)}
          </em>
        );
      }
      return part;
    });

  return (
    <>
      <button
        onClick={() => setIsOpen((o) => !o)}
        className={cn(
          'fixed bottom-20 lg:bottom-6 right-5 h-13 rounded-2xl shadow-xl flex items-center justify-center gap-2 z-40 transition-all cursor-pointer border border-white/15',
          isOpen
            ? 'w-13 bg-[#1F1D1B] text-[#FAF6EF]'
            : 'px-4 bg-[#0A2E2E] hover:bg-[#0D6B5E] hover:scale-[1.03] text-[#FAF6EF]'
        )}
        aria-label="Open IRMutual Live Sahayak Voice Assistant"
      >
        {isOpen ? (
          <X size={20} />
        ) : (
          <>
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
            </span>
            <Mic size={18} />
            <span className="hidden sm:inline text-xs font-bold tracking-wide">
              {lang === 'hi' ? 'लाइव सहायक' : 'Live Sahayak'}
            </span>
          </>
        )}
      </button>

      {isOpen && (
        <div
          className="fixed bottom-36 lg:bottom-22 right-3 sm:right-6 w-[calc(100vw-1.5rem)] sm:w-[410px] bg-white dark:bg-[#101818] border border-[#0A2E2E]/15 dark:border-white/10 rounded-3xl shadow-2xl z-50 flex flex-col overflow-hidden"
          style={{ height: 'min(590px, calc(100vh - 150px))' }}
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-[#072222] via-[#0A2E2E] to-[#0D4F47] px-4 py-3.5 text-[#FBF8F3]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 bg-white/12 rounded-xl flex items-center justify-center shrink-0">
                  {listening ? (
                    <Mic size={18} className="text-emerald-300 animate-pulse" />
                  ) : speaking ? (
                    <Volume2 size={18} className="text-amber-300 animate-pulse" />
                  ) : (
                    <Sparkles size={18} className="text-[#F0C29E]" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-sm truncate">{t(lang, 'voiceTitle')}</div>
                  <div className="text-[#CBE0DC] text-[10px] truncate">{t(lang, 'voiceSubtitle')}</div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setVoiceLang((v) => (v === 'hi-IN' ? 'en-IN' : 'hi-IN'))}
                  className="px-2 py-1 rounded-lg bg-white/12 hover:bg-white/20 text-[10px] font-bold cursor-pointer"
                  title="Switch Voice Language"
                >
                  {voiceLang === 'hi-IN' ? 'हिं' : 'EN'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (speakerEnabled) stopSpeech();
                    setSpeakerEnabled((s) => !s);
                  }}
                  className="p-1.5 rounded-lg bg-white/12 hover:bg-white/20 cursor-pointer"
                  title="Mute / Unmute Voice Reply"
                >
                  {speakerEnabled ? <Volume2 size={14} /> : <VolumeX size={14} className="opacity-60" />}
                </button>
                <button
                  type="button"
                  onClick={toggleLiveTalk}
                  className={cn(
                    'flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition-all cursor-pointer',
                    liveTalkMode
                      ? 'bg-emerald-500 text-white shadow-sm animate-pulse'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  )}
                >
                  <Radio size={11} />
                  {liveTalkMode ? t(lang, 'liveTalkOn') : t(lang, 'liveTalkOff')}
                </button>
              </div>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#FBF8F3]/70 dark:bg-[#0B1111]">
            {messages.map((msg, i) => (
              <div key={i} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={cn(
                    'max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap',
                    msg.role === 'user'
                      ? 'bg-[#0A2E2E] text-[#FBF8F3] rounded-br-sm'
                      : 'bg-white dark:bg-[#142020] text-[#1D2B2A] dark:text-slate-100 shadow-xs border border-[#0A2E2E]/10 dark:border-white/10 rounded-bl-sm'
                  )}
                >
                  {renderText(msg.text)}
                  {msg.role === 'model' && typeof msg.responseMs === 'number' && (
                    <div className="mt-1.5 text-[9px] font-mono text-[#0D6B5E] dark:text-teal-400 opacity-80">
                      Live DB • {msg.responseMs}ms
                    </div>
                  )}
                </div>

                {/* Real DB Match Cards inside chat */}
                {msg.matches && msg.matches.length > 0 && (
                  <div className="w-[95%] mt-2 space-y-1.5">
                    {msg.matches.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onRunSearch?.(`${m.division || m.zone} ${m.post || ''}`.trim());
                          setIsOpen(false);
                        }}
                        className="w-full text-left bg-white dark:bg-[#142020] border border-[#0A2E2E]/12 dark:border-white/10 hover:border-[#0D6B5E] rounded-xl p-2.5 transition-all cursor-pointer group"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-xs text-[#0A2E2E] dark:text-white truncate">
                            {m.name}
                          </span>
                          <span
                            className={cn(
                              'text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0',
                              m.isNearby
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            )}
                          >
                            {m.matchScore ? `${m.matchScore}%` : m.isNearby ? 'Nearby' : 'Exact'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-[#0D6B5E] dark:text-teal-300 font-semibold mt-0.5">
                          <span className="truncate">{m.division || m.zone}</span>
                          <ArrowRight size={10} className="shrink-0" />
                          <span className="truncate text-[#C85A26] dark:text-orange-300">
                            {(m.wantedDivisions?.length ? m.wantedDivisions : m.wantedZones)
                              .slice(0, 2)
                              .join(', ') || 'Open'}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#5C625F] dark:text-[#98A29E] mt-0.5 truncate">
                          {m.post} • GP ₹{m.gradePay} • {m.category}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* 3-Way Chain mini cards */}
                {msg.chains && msg.chains.length > 0 && (
                  <div className="w-[95%] mt-2 space-y-1.5">
                    {msg.chains.map((c: any) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onRunSearch?.(msg.query || '');
                          setIsOpen(false);
                        }}
                        className="w-full text-left bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl p-2.5 cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                          <span className="flex items-center gap-1">
                            <GitBranch size={12} /> 3-Way Chain Route
                          </span>
                          <span>{c.matchScore}%</span>
                        </div>
                        <div className="text-[10px] text-emerald-900/80 dark:text-emerald-200/80 mt-0.5">
                          {c.summary}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* Quick Action Buttons */}
                {msg.actions && msg.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {msg.actions.map((act, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleAction(act)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#0A2E2E]/8 dark:bg-teal-900/40 text-[#0A2E2E] dark:text-teal-200 hover:bg-[#0D6B5E] hover:text-white border border-[#0A2E2E]/12 transition-colors cursor-pointer"
                      >
                        {act.action === 'alert' && <BellPlus size={11} />}
                        {act.action === 'quickpost' && <PlusCircle size={11} />}
                        {act.action === 'search' && <Search size={11} />}
                        {act.target === 'forms' && <FileCheck2 size={11} />}
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-[#0D6B5E] bg-white dark:bg-[#142020] rounded-2xl px-3.5 py-2.5 border border-[#0A2E2E]/10 w-fit">
                <Loader2 size={14} className="animate-spin" />
                {lang === 'hi' ? 'लाइव डेटाबेस खोज रहा हूँ…' : 'Searching live database…'}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Starters */}
          {messages.length === 1 && (
            <div className="px-3 py-2 flex flex-wrap gap-1.5 bg-white dark:bg-[#101818] border-t border-[#0A2E2E]/8 dark:border-white/5">
              {(lang === 'hi'
                ? ['जयपुर ALP दिखाओ', 'कोटा से जयपुर', 'मेरे मैच दिखाओ', 'SC/ST नियम क्या है?']
                : ['Jaipur ALP', 'Kota to Jaipur', 'Show my matches', 'Bottom seniority rule?']
              ).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSend(q)}
                  className="text-[11px] bg-[#F3EFE7] dark:bg-white/10 text-[#0A2E2E] dark:text-teal-100 font-semibold px-2.5 py-1 rounded-full hover:bg-[#0D6B5E] hover:text-white transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Live Voice Transcript Bar */}
          {listening && (
            <div className="px-3.5 py-2 bg-emerald-50 dark:bg-emerald-950/60 border-t border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping shrink-0" />
              <span className="truncate font-medium">
                {interimText || t(lang, 'listening')}
              </span>
            </div>
          )}

          {/* Composer */}
          <div className="p-3 border-t border-[#0A2E2E]/10 dark:border-white/10 bg-white dark:bg-[#101818]">
            <div className="flex gap-2 items-center">
              <button
                type="button"
                onClick={() => (listening ? stopListening() : startListening())}
                className={cn(
                  'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer',
                  listening
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'bg-[#F3EFE7] dark:bg-white/10 text-[#0A2E2E] dark:text-teal-200 hover:bg-[#0D6B5E] hover:text-white'
                )}
                aria-label="Speak query"
                title={listening ? 'Stop listening' : 'Speak with Mic'}
              >
                {listening ? <MicOff size={17} /> : <Mic size={17} />}
              </button>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
                placeholder={t(lang, 'voicePlaceholder')}
                className="flex-1 min-w-0 px-3 py-2.5 bg-[#FBF8F3] dark:bg-white/5 border border-[#0A2E2E]/15 dark:border-white/15 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#0D6B5E]"
              />
              <button
                type="button"
                onClick={() => handleSend()}
                disabled={loading || !input.trim()}
                className="w-10 h-10 bg-[#0A2E2E] text-[#FBF8F3] rounded-xl flex items-center justify-center hover:bg-[#0D6B5E] disabled:opacity-40 shrink-0 cursor-pointer"
                aria-label="Send message"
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
