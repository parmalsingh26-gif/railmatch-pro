import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeftRight,
  FileSpreadsheet,
  FilePenLine,
  ChevronsUpDown,
  Star,
  Check,
  X,
  Sparkles,
} from 'lucide-react';
import { BrandLogo } from './ui/BrandLogo';
import {
  WORKSPACES,
  getWorkspaceDef,
  type WorkspaceId,
} from '../config/workspaces';
import { cn } from '../lib/cn';

const WORKSPACE_ICON_MAP = {
  mutual: ArrowLeftRight,
  ta: FileSpreadsheet,
  office: FilePenLine,
} as const;

interface WorkspaceSwitcherProps {
  activeWorkspace: WorkspaceId;
  defaultWorkspace: WorkspaceId;
  onSwitchWorkspace: (ws: WorkspaceId) => void;
  onPinDefault: (ws: WorkspaceId) => void;
  lang?: 'en' | 'hi';
}

export const WorkspaceSwitcher: React.FC<WorkspaceSwitcherProps> = ({
  activeWorkspace,
  defaultWorkspace,
  onSwitchWorkspace,
  onPinDefault,
  lang = 'en',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const current = getWorkspaceDef(activeWorkspace);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Switch IRMutual workspace"
        className={cn(
          'group flex items-center gap-2 sm:gap-2.5 pl-1 pr-2 sm:pr-2.5 py-1 rounded-2xl transition-all cursor-pointer border',
          open
            ? 'bg-white dark:bg-[#131d1d] border-[#0A2E2E]/25 dark:border-white/25 shadow-md'
            : 'bg-white/65 dark:bg-white/[0.06] border-[#0A2E2E]/12 dark:border-white/12 hover:bg-white dark:hover:bg-white/[0.1] hover:border-[#0A2E2E]/25'
        )}
      >
        <BrandLogo size={32} />
        <span className="hidden sm:flex flex-col text-left leading-tight min-w-0">
          <span className="flex items-center gap-1.5">
            <span className="font-extrabold text-[13.5px] tracking-tight text-[#0A2E2E] dark:text-[#F4F1EA] whitespace-nowrap">
              IR<span className="text-[#0D6B5E] dark:text-teal-400">Mutual</span>
            </span>
            <span className="hidden md:inline-block font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#0A2E2E]/6 dark:bg-white/10 text-[#5C625F] dark:text-[#A5B0AC] whitespace-nowrap">
              3 APPS
            </span>
          </span>
          <span className="flex items-center gap-1.5 mt-0.5">
            <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', current.dotClass)} />
            <span className="text-[10.5px] font-bold text-[#33403E] dark:text-[#CBD5D2] truncate max-w-[116px]">
              {lang === 'hi' ? current.shortNameHi : current.shortName}
            </span>
          </span>
        </span>
        <span className="inline-flex sm:hidden items-center gap-1">
          <span className={cn('w-1.5 h-1.5 rounded-full', current.dotClass)} />
        </span>
        <ChevronsUpDown
          size={14}
          className={cn(
            'text-[#5C625F] dark:text-[#98A29E] group-hover:text-[#0A2E2E] dark:group-hover:text-white transition-transform shrink-0',
            open && 'rotate-180 text-[#0A2E2E] dark:text-white'
          )}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            role="menu"
            className="absolute left-0 top-14 w-[min(92vw,340px)] rounded-2xl bg-white dark:bg-[#0F1717] border border-[#0A2E2E]/15 dark:border-white/15 shadow-2xl p-2 z-50"
          >
            <div className="px-2.5 py-2 flex items-center justify-between border-b border-slate-100 dark:border-white/10 mb-1.5">
              <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#5C625F] dark:text-[#98A29E]">
                IRMutual Suite · 3 Apps
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                <Star size={11} className="fill-amber-400 text-amber-500" />
                {lang === 'hi' ? 'होम पिन करें' : 'Pin Home'}
              </span>
            </div>

            <div className="space-y-1">
              {WORKSPACES.map((ws) => {
                const Icon = WORKSPACE_ICON_MAP[ws.id];
                const isActive = activeWorkspace === ws.id;
                const isPinned = defaultWorkspace === ws.id;
                return (
                  <div
                    key={ws.id}
                    role="menuitem"
                    onClick={() => {
                      onSwitchWorkspace(ws.id);
                      setOpen(false);
                    }}
                    className={cn(
                      'group flex items-start gap-2.5 p-2.5 rounded-xl cursor-pointer transition-all border',
                      isActive
                        ? 'bg-[#F4F8F6] dark:bg-white/[0.08] border-[#0A2E2E]/15 dark:border-white/15'
                        : 'border-transparent hover:bg-[#F7F3EC] dark:hover:bg-white/[0.05]'
                    )}
                  >
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white shadow-sm mt-0.5"
                      style={{ backgroundColor: ws.accentHex }}
                    >
                      <Icon size={17} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[12.5px] font-extrabold text-[#0A2E2E] dark:text-white leading-tight">
                          {lang === 'hi' ? ws.nameHi : ws.name}
                        </span>
                        {isActive && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                            <Check size={9} /> Active
                          </span>
                        )}
                        <span className="hidden sm:inline-block font-mono text-[9px] font-semibold text-[#78807C] dark:text-[#7E8985] ml-auto">
                          {ws.shortcut}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5C625F] dark:text-[#98A29E] mt-0.5 leading-snug">
                        {lang === 'hi' ? ws.taglineHi : ws.tagline}
                      </p>
                      {isPinned && (
                        <span className="inline-flex items-center gap-1 mt-1 text-[9.5px] font-bold text-amber-700 dark:text-amber-300">
                          <Star size={10} className="fill-amber-400 text-amber-500" />
                          {lang === 'hi' ? 'डिफ़ॉल्ट होम (irmutual.in)' : 'Default Home (irmutual.in)'}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPinDefault(ws.id);
                      }}
                      title={
                        isPinned
                          ? lang === 'hi'
                            ? 'यह आपका डिफ़ॉल्ट होम है'
                            : 'Pinned as your default home'
                          : lang === 'hi'
                            ? 'इसे डिफ़ॉल्ट होम सेट करें'
                            : 'Pin as default home workspace'
                      }
                      aria-label={`Pin ${ws.name} as default home`}
                      className={cn(
                        'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer border',
                        isPinned
                          ? 'bg-amber-50 border-amber-300 text-amber-500 dark:bg-amber-950/60 dark:border-amber-700'
                          : 'bg-white/70 border-slate-200 text-slate-400 hover:text-amber-500 hover:border-amber-300 dark:bg-white/5 dark:border-white/10'
                      )}
                    >
                      <Star size={13} className={isPinned ? 'fill-amber-400' : ''} />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="mt-1.5 px-2.5 py-2 rounded-xl bg-[#F7F3EC] dark:bg-white/[0.04] text-[10.5px] text-[#5C625F] dark:text-[#98A29E] leading-snug">
              {lang === 'hi'
                ? 'टिप: किसी भी ऐप का ⭐ दबाएं — अगली बार irmutual.in खोलने पर सीधा वही खुलेगा।'
                : 'Tip: Click ⭐ to pin your primary app — irmutual.in will open directly into it next time.'}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface WorkspaceDiscoveryStripProps {
  activeWorkspace: WorkspaceId;
  defaultWorkspace: WorkspaceId;
  onSwitchWorkspace: (ws: WorkspaceId) => void;
  onPinDefault: (ws: WorkspaceId) => void;
  onDismiss: () => void;
  lang?: 'en' | 'hi';
}

export const WorkspaceDiscoveryStrip: React.FC<WorkspaceDiscoveryStripProps> = ({
  activeWorkspace,
  defaultWorkspace,
  onSwitchWorkspace,
  onPinDefault,
  onDismiss,
  lang = 'en',
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.2 }}
      className="relative z-20 max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 pt-3"
    >
      <div className="glass-chip rounded-2xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5 border border-[#0A2E2E]/12 dark:border-white/12">
        <div className="flex items-center gap-2 text-[11.5px] text-[#33403E] dark:text-[#CBD5D2] min-w-0">
          <Sparkles size={13} className="text-[#C85A26] shrink-0" />
          <span className="font-semibold truncate">
            {lang === 'hi'
              ? '3-इन-1 रेलवे सूट — ऊपर से कभी भी बदलें या ⭐ पिन करें:'
              : '3-in-1 Railway Suite — switch anytime from top-left or pin ⭐ your default:'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {WORKSPACES.map((ws) => {
            const Icon = WORKSPACE_ICON_MAP[ws.id];
            const isActive = activeWorkspace === ws.id;
            const isPinned = defaultWorkspace === ws.id;
            return (
              <div
                key={ws.id}
                className={cn(
                  'inline-flex items-center rounded-full border text-[11px] font-bold transition-all overflow-hidden',
                  isActive
                    ? 'bg-white dark:bg-white/12 border-[#0A2E2E]/25 dark:border-white/25 text-[#0A2E2E] dark:text-white shadow-xs'
                    : 'bg-white/50 dark:bg-white/[0.04] border-[#0A2E2E]/10 dark:border-white/10 text-[#5C625F] dark:text-[#98A29E] hover:bg-white dark:hover:bg-white/10'
                )}
              >
                <button
                  type="button"
                  onClick={() => onSwitchWorkspace(ws.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 cursor-pointer whitespace-nowrap"
                >
                  <span className={cn('w-1.5 h-1.5 rounded-full', ws.dotClass)} />
                  <Icon size={11.5} />
                  <span>{lang === 'hi' ? ws.shortNameHi : ws.shortName}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPinDefault(ws.id)}
                  title={`Pin ${ws.name} as default home`}
                  aria-label={`Pin ${ws.name} as default`}
                  className={cn(
                    'pr-2 pl-1 py-1 cursor-pointer transition-colors',
                    isPinned ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'
                  )}
                >
                  <Star size={11} className={isPinned ? 'fill-amber-400' : ''} />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss workspace bar"
            className="w-6 h-6 rounded-full flex items-center justify-center text-[#5C625F] hover:text-[#0A2E2E] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer ml-0.5"
          >
            <X size={13} />
          </button>
        </div>
      </div>
    </motion.div>
  );
};
