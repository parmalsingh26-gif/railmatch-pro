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
  Maximize2,
  Minimize2,
  RotateCcw,
  Copy,
  Phone,
  MessageCircle,
  Lock,
  ShieldCheck,
  ShieldAlert,
  ListChecks,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useUser } from '../context/UserContext';
import { buildWhatsAppTransferUrl, cleanIndianMobile, copyTextWithToast } from '../lib/contactActions';
import type { TransferCardData } from './TransferCard';
import { t, type AppLang } from '../lib/i18n';
import { cn } from '../lib/cn';

interface MatchMini {
  id: string;
  name: string;
  hrmsId?: string;
  listingType?: 'hrms' | 'pool';
  zone: string;
  division: string;
  station?: string;
  department?: string;
  post: string;
  gradePay: string;
  category: string;
  wantedZones: string[];
  wantedDivisions?: string[];
  contactMobile?: string;
  phoneLocked?: boolean;
  matchScore?: number;
  isNearby?: boolean;
}

interface ActionBtn {
  label: string;
  action: 'navigate' | 'search' | 'quickpost' | 'alert' | 'auth';
  target?: string;
}

interface PlanStep {
  step: number;
  title: string;
  detail: string;
  ctaLabel?: string;
  ctaAction?: ActionBtn['action'];
  ctaTarget?: string;
}

interface CadreCheck {
  allowed: boolean;
  title: string;
  detail: string;
  ruleRef: string;
}

interface Message {
  role: 'user' | 'model';
  text: string;
  speechText?: string;
  query?: string;
  cadreCheck?: CadreCheck;
  actionPlan?: PlanStep[];
  matches?: MatchMini[];
  chains?: any[];
  actions?: ActionBtn[];
  followUps?: string[];
  responseMs?: number;
}

interface AIChatbotProps {
  onNavigate?: (tab: string) => void;
  onRunSearch?: (query: string) => void;
  onOpenQuickPost?: () => void;
  onSaveAlert?: (query: string) => void;
  onDraftAnnexure?: (item: TransferCardData) => void;
  onRequireAuth?: (mode: 'login' | 'register', reason?: string) => void;
  lang?: AppLang;
}

function buildWelcomeMessage(lang: AppLang): Message {
  return {
    role: 'model',
    text:
      lang === 'hi'
        ? 'नमस्ते! मैं **IRMutual लाइव सहायक** हूँ। मुझसे **बोलकर या लिखकर** अपना रूट, कैडर नियम, सीनियरिटी/पे या PDF फॉर्म पूछें — मैं तुरंत लाइव डेटाबेस और **आगे का पूरा स्टेप-बाय-स्टेप प्लान** दूँगा!'
        : 'Namaste! I am **IRMutual Live Sahayak**. **Speak or type** your route, cadre question, seniority/pay doubt, or PDF needs — I return live matches, 3-way chains, official rules, and your **complete step-by-step action plan**!',
    actions: [
      { label: lang === 'hi' ? 'मेरा ट्रांसफर डालें' : 'Post My Transfer', action: 'quickpost' },
      { label: lang === 'hi' ? '12 फॉर्म व PDF' : '12 Forms & PDF', action: 'navigate', target: 'forms' },
      { label: lang === 'hi' ? 'Pay Calculator' : 'Pay Calculator', action: 'navigate', target: 'calculator' },
    ],
  };
}

export default function AIChatbot({
  onNavigate,
  onRunSearch,
  onOpenQuickPost,
  onSaveAlert,
  onDraftAnnexure,
  onRequireAuth,
  lang = 'en',
}: AIChatbotProps) {
  const { user, transferRequest } = useUser();
  const [isOpen, setIsOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'hi-IN' | 'en-IN'>(lang === 'hi' ? 'hi-IN' : 'en-IN');
  const [messages, setMessages] = useState<Message[]>([buildWelcomeMessage(lang)]);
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
          timeoutMs: 18_000,
          body: JSON.stringify({ message: userMsg, history }),
        });

        const botMsg: Message = {
          role: 'model',
          text:
            ok && data?.reply
              ? data.reply
              : data?.message || 'Could not reach server right now. Please try again.',
          speechText: data?.speechText,
          query: typeof data?.query === 'string' ? data.query : undefined,
          cadreCheck: data?.cadreCheck,
          actionPlan: Array.isArray(data?.actionPlan) ? data.actionPlan : undefined,
          matches: Array.isArray(data?.matches) ? data.matches : undefined,
          chains: Array.isArray(data?.chains) ? data.chains : undefined,
          actions: Array.isArray(data?.actions) ? data.actions : undefined,
          followUps: Array.isArray(data?.followUps) ? data.followUps : undefined,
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

  const renderInline = (text: string) =>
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

  const renderText = (text: string) => {
    const lines = text.split('\n');
    return (
      <div className="space-y-1">
        {lines.map((line, idx) => {
          const trimmed = line.trim();
          if (!trimmed) return <div key={idx} className="h-1" />;
          if (trimmed.startsWith('### ')) {
            return (
              <div
                key={idx}
                className="font-extrabold text-[12px] text-[#0A2E2E] dark:text-teal-200 pt-1 tracking-tight"
              >
                {renderInline(trimmed.slice(4))}
              </div>
            );
          }
          if (/^([•\-*]|\d+\.)\s+/.test(trimmed)) {
            const m = trimmed.match(/^([•\-*]|\d+\.)\s+(.*)$/);
            return (
              <div key={idx} className="flex items-start gap-1.5 pl-0.5">
                <span className="font-bold text-[#0D6B5E] dark:text-teal-400 shrink-0 text-[11px] leading-[1.45]">
                  {m?.[1] === '-' || m?.[1] === '*' ? '•' : m?.[1]}
                </span>
                <span className="flex-1">{renderInline(m?.[2] || trimmed)}</span>
              </div>
            );
          }
          return <div key={idx}>{renderInline(line)}</div>;
        })}
      </div>
    );
  };

  const resetChat = () => {
    stopSpeech();
    stopListening();
    setLiveTalkMode(false);
    setInput('');
    setMessages([buildWelcomeMessage(lang)]);
  };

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
          className={cn(
            'fixed bottom-36 lg:bottom-22 right-3 sm:right-6 bg-white dark:bg-[#101818] border border-[#0A2E2E]/15 dark:border-white/10 rounded-3xl shadow-2xl z-50 flex flex-col overflow-hidden transition-all duration-200',
            expanded
              ? 'w-[calc(100vw-1.5rem)] sm:w-[560px]'
              : 'w-[calc(100vw-1.5rem)] sm:w-[430px]'
          )}
          style={{
            height: expanded
              ? 'min(720px, calc(100vh - 110px))'
              : 'min(610px, calc(100vh - 145px))',
          }}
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

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={resetChat}
                  className="p-1.5 rounded-lg bg-white/12 hover:bg-white/20 cursor-pointer"
                  title="New Chat"
                  aria-label="Reset conversation"
                >
                  <RotateCcw size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => setExpanded((e) => !e)}
                  className="hidden sm:inline-flex p-1.5 rounded-lg bg-white/12 hover:bg-white/20 cursor-pointer"
                  title={expanded ? 'Compact view' : 'Expand Advisor'}
                  aria-label="Toggle advisor size"
                >
                  {expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                </button>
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
                  {msg.role === 'model' && (
                    <div className="mt-2 pt-1.5 border-t border-[#0A2E2E]/6 dark:border-white/5 flex items-center justify-between gap-2 text-[9px] font-mono text-[#0D6B5E] dark:text-teal-400 opacity-85">
                      <span>{typeof msg.responseMs === 'number' ? `Verified Advisor • ${msg.responseMs}ms` : 'IRMutual Live Sahayak'}</span>
                      <button
                        type="button"
                        onClick={() => copyTextWithToast(msg.text, 'Answer')}
                        className="inline-flex items-center gap-1 hover:opacity-100 opacity-75 cursor-pointer"
                        title="Copy answer"
                      >
                        <Copy size={10} /> Copy
                      </button>
                    </div>
                  )}
                </div>

                {/* Official Post-to-Post Cadre Check Verdict */}
                {msg.cadreCheck && (
                  <div
                    className={cn(
                      'w-[96%] mt-2 rounded-2xl p-3 border text-xs',
                      msg.cadreCheck.allowed
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                        : 'bg-rose-50/90 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-100'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 font-extrabold text-[11px]">
                      <span className="flex items-center gap-1.5">
                        {msg.cadreCheck.allowed ? <ShieldCheck size={14} /> : <ShieldAlert size={14} />}
                        {msg.cadreCheck.title}
                      </span>
                      <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-white/70 dark:bg-black/30 shrink-0">
                        {msg.cadreCheck.ruleRef}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-90 mt-1 leading-relaxed">
                      {msg.cadreCheck.detail}
                    </p>
                  </div>
                )}

                {/* Real DB Match Cards with Direct Call / WhatsApp / Copy / PDF */}
                {msg.matches && msg.matches.length > 0 && (
                  <div className="w-[96%] mt-2 space-y-1.5">
                    {msg.matches.map((m) => {
                      const mob = user && !m.phoneLocked ? cleanIndianMobile(m.contactMobile) : null;
                      const waUrl = mob
                        ? buildWhatsAppTransferUrl(
                            { ...m, contactMobile: mob },
                            user
                              ? {
                                  name: user.name,
                                  division: transferRequest?.division,
                                  zone: transferRequest?.zone,
                                  post: transferRequest?.post,
                                  gradePay: transferRequest?.gradePay,
                                }
                              : null
                          )
                        : null;
                      const cardData: TransferCardData = {
                        id: String(m.id || '').replace(/^(pool|reg)-/, ''),
                        listingType: m.listingType === 'hrms' ? 'hrms' : 'pool',
                        badgeLabel: m.listingType === 'hrms' ? 'Verified' : 'Active',
                        name: m.name,
                        hrmsId: m.hrmsId,
                        zone: m.zone,
                        division: m.division,
                        station: m.station || 'Unspecified',
                        department: m.department || 'Operating (Traffic)',
                        post: m.post,
                        gradePay: String(m.gradePay),
                        category: m.category,
                        wantedZones: m.wantedZones || [],
                        wantedDivisions: m.wantedDivisions || [],
                        contactMobile: mob || undefined,
                      };
                      return (
                        <div
                          key={m.id}
                          className="w-full bg-white dark:bg-[#142020] border border-[#0A2E2E]/12 dark:border-white/10 rounded-xl p-2.5 space-y-1.5"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onRunSearch?.(`${m.division || m.zone} ${m.post || ''}`.trim());
                              setIsOpen(false);
                            }}
                            className="w-full text-left cursor-pointer"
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
                          <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-[#0A2E2E]/6 dark:border-white/5">
                            {!user ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onRequireAuth?.('register', 'Sign in free to unlock contact number.');
                                  setIsOpen(false);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0A2E2E] text-white text-[10px] font-bold cursor-pointer"
                              >
                                <Lock size={10} /> Unlock Contact
                              </button>
                            ) : mob ? (
                              <>
                                <a
                                  href={`tel:+91${mob}`}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0D6B5E] text-white text-[10px] font-bold font-mono"
                                >
                                  <Phone size={10} /> Call
                                </a>
                                {waUrl && (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold"
                                  >
                                    <MessageCircle size={10} /> WhatsApp
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => copyTextWithToast(mob, 'Mobile number')}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3EFE7] dark:bg-white/10 text-[#0A2E2E] dark:text-teal-200 text-[10px] font-bold cursor-pointer"
                                >
                                  <Copy size={10} />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  onRunSearch?.(`${m.division || m.zone} ${m.post || ''}`.trim());
                                  setIsOpen(false);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0A2E2E] text-white text-[10px] font-bold cursor-pointer"
                              >
                                View &amp; Connect <ArrowRight size={10} />
                              </button>
                            )}
                            {onDraftAnnexure && (
                              <button
                                type="button"
                                onClick={() => {
                                  onDraftAnnexure(cardData);
                                  setIsOpen(false);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-orange-200 dark:border-orange-800 text-[#C85A26] text-[10px] font-bold cursor-pointer ml-auto"
                              >
                                <FileCheck2 size={10} /> PDF
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 3-Way Chain mini cards */}
                {msg.chains && msg.chains.length > 0 && (
                  <div className="w-[96%] mt-2 space-y-1.5">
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

                {/* Structured Step-by-Step "Aage Ka Plan" Roadmap */}
                {msg.actionPlan && msg.actionPlan.length > 0 && (
                  <div className="w-[96%] mt-2 rounded-2xl bg-white dark:bg-[#142020] border border-[#0D6B5E]/20 dark:border-teal-800/50 p-3 space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#0D6B5E] dark:text-teal-300">
                      <ListChecks size={13} />
                      {lang === 'hi' ? 'आगे का पूरा प्लान (Step-by-Step)' : 'Recommended Action Plan'}
                    </div>
                    <div className="space-y-2">
                      {msg.actionPlan.map((ps) => (
                        <div key={ps.step} className="flex items-start gap-2">
                          <span className="w-5 h-5 rounded-full bg-[#0A2E2E] dark:bg-teal-600 text-white text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                            {ps.step}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-bold text-[#0A2E2E] dark:text-white leading-tight">
                              {ps.title}
                            </div>
                            <div className="text-[10.5px] text-[#5C625F] dark:text-[#98A29E] leading-snug mt-0.5">
                              {ps.detail}
                            </div>
                            {ps.ctaLabel && ps.ctaAction && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAction({
                                    label: ps.ctaLabel!,
                                    action: ps.ctaAction!,
                                    target: ps.ctaTarget,
                                  })
                                }
                                className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-[#C85A26] hover:underline cursor-pointer"
                              >
                                {ps.ctaLabel} <ArrowRight size={10} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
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

                {/* Smart One-Tap Follow-Up Suggestions (latest model message) */}
                {msg.role === 'model' &&
                  i === messages.length - 1 &&
                  !loading &&
                  msg.followUps &&
                  msg.followUps.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2 w-[96%]">
                      {msg.followUps.map((fq) => (
                        <button
                          key={fq}
                          type="button"
                          onClick={() => handleSend(fq)}
                          className="text-[10.5px] bg-[#F3EFE7] dark:bg-white/10 text-[#0A2E2E] dark:text-teal-100 font-semibold px-2.5 py-1 rounded-full border border-[#0A2E2E]/10 hover:bg-[#0D6B5E] hover:text-white transition-colors cursor-pointer text-left"
                        >
                          {fq}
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
                ? ['जयपुर ALP मैच और पूरा प्लान', 'कोटा से जयपुर 3-वे चेन', 'ALP से Technician mutual हो सकता है?', 'HRMS से apply करने का पूरा प्रोसेस']
                : ['Jaipur ALP matches & full plan', 'Kota to Jaipur 3-way chain', 'Can ALP mutual with Technician?', 'Full HRMS apply process & PDFs']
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
