import React, { useEffect, useState } from 'react';
import { Command } from 'cmdk';
import { AnimatePresence, motion } from 'motion/react';
import {
  Search,
  MapPin,
  Briefcase,
  Compass,
  Users,
  BarChart3,
  ShieldCheck,
  BookOpen,
  LayoutDashboard,
  LogIn,
  ArrowRight,
  CornerDownLeft,
  FileSpreadsheet,
  FilePenLine,
  Info,
  Layers,
  ArrowLeftRight,
  Star,
} from 'lucide-react';
import type { WorkspaceId } from '../../config/workspaces';

const CITY_PRESETS = [
  { label: 'Jaipur Division', query: 'Jaipur', sub: 'NWR • + Ajmer, Kota, Bikaner' },
  { label: 'Kota Division', query: 'Kota', sub: 'WCR • + Jaipur, Ratlam, Bhopal' },
  { label: 'Lucknow Division', query: 'Lucknow', sub: 'NR / NER • + Varanasi, Prayagraj' },
  { label: 'Delhi Division', query: 'Delhi Division', sub: 'NR • + Moradabad, Ambala, Agra' },
  { label: 'Mumbai Division', query: 'Mumbai', sub: 'CR / WR • + Pune, Surat, Vadodara' },
  { label: 'Patna (Danapur)', query: 'Patna', sub: 'ECR • + Mughalsarai, Gaya, Dhanbad' },
  { label: 'Ahmedabad Division', query: 'Ahmedabad', sub: 'WR • + Vadodara, Rajkot, Bhavnagar' },
  { label: 'Ajmer Division', query: 'Ajmer', sub: 'NWR • + Jaipur, Jodhpur, Udaipur' },
  { label: 'Bhopal Division', query: 'Bhopal', sub: 'WCR • + Itarsi, Jhansi, Kota' },
  { label: 'Pune Division', query: 'Pune', sub: 'CR • + Mumbai, Solapur, Hubballi' },
  { label: 'Chennai Division', query: 'Chennai', sub: 'SR • + Bengaluru, Madurai, Tiruchirappalli' },
  { label: 'Howrah Division', query: 'Howrah', sub: 'ER / SER • + Sealdah, Asansol, Kharagpur' },
];

const CADRE_PRESETS = [
  { label: 'ALP — Grade Pay ₹1900', query: 'ALP 1900' },
  { label: 'Trackman / Maintainer — ₹1800', query: 'Trackman 1800' },
  { label: 'Station Master — ₹4200', query: 'Station Master 4200' },
  { label: 'Technician — ₹1900', query: 'Technician 1900' },
  { label: 'Pointsman — ₹1800', query: 'Pointsman 1800' },
  { label: 'Senior Clerk — ₹2800', query: 'Senior Clerk 2800' },
];

interface CommandSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRunSearch: (query: string) => void;
  onNavigate: (tab: string) => void;
  onSwitchWorkspace?: (ws: WorkspaceId) => void;
  defaultWorkspace?: WorkspaceId;
  onRequireAuth: (mode: 'login' | 'register') => void;
  isLoggedIn: boolean;
}

export const CommandSearchModal: React.FC<CommandSearchModalProps> = ({
  open,
  onOpenChange,
  onRunSearch,
  onNavigate,
  onSwitchWorkspace,
  defaultWorkspace = 'mutual',
  onRequireAuth,
  isLoggedIn,
}) => {
  const [searchValue, setSearchValue] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === 'Escape' && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) setSearchValue('');
  }, [open]);

  const handleSelectQuery = (query: string) => {
    onOpenChange(false);
    onRunSearch(query);
  };

  const handleSelectTab = (tab: string) => {
    onOpenChange(false);
    onNavigate(tab);
  };

  const trimmed = searchValue.trim();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-[#061D1D]/55 backdrop-blur-sm px-4 pt-[12vh]"
          onClick={(e) => {
            if (e.target === e.currentTarget) onOpenChange(false);
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="w-full max-w-xl glass-island rounded-2xl overflow-hidden shadow-2xl"
            data-lenis-prevent
          >
            <Command
              label="Quick search IRMutual"
              className="flex flex-col"
              loop
            >
              {/* Search Input Row */}
              <div className="flex items-center gap-3 px-4 border-b border-[#0A2E2E]/10 dark:border-white/10">
                <Search size={18} className="text-[#0D6B5E] dark:text-teal-400 shrink-0" />
                <Command.Input
                  autoFocus
                  value={searchValue}
                  onValueChange={setSearchValue}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && trimmed) {
                      const highlighted = document.querySelector('[cmdk-item][data-selected="true"]');
                      if (!highlighted) {
                        e.preventDefault();
                        handleSelectQuery(trimmed);
                      }
                    }
                  }}
                  placeholder="Type a city, division, route or cadre (e.g. Kota to Jaipur ALP)…"
                  className="w-full py-4 bg-transparent text-sm font-medium text-[#141C1B] dark:text-[#F4F1EA] placeholder:text-[#78807C] outline-none"
                />
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="font-mono text-[10px] font-bold px-2 py-1 rounded-md border border-[#0A2E2E]/15 dark:border-white/15 text-[#5C625F] dark:text-[#98A29E] hover:bg-[#0A2E2E]/5 cursor-pointer"
                >
                  ESC
                </button>
              </div>

              <Command.List className="max-h-[380px] overflow-y-auto p-2 custom-scrollbar">
                <Command.Empty className="py-8 text-center text-sm text-[#5C625F] dark:text-[#98A29E] space-y-2">
                  <div>No preset match found.</div>
                  {trimmed && (
                    <button
                      type="button"
                      onClick={() => handleSelectQuery(trimmed)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2E2E] text-[#FBF8F3] px-4 py-2 text-xs font-semibold cursor-pointer"
                    >
                      Search &ldquo;{trimmed}&rdquo; <ArrowRight size={13} />
                    </button>
                  )}
                </Command.Empty>

                {trimmed && (
                  <Command.Group heading="Smart Search">
                    <Command.Item
                      value={`search ${trimmed}`}
                      onSelect={() => handleSelectQuery(trimmed)}
                      className="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#0A2E2E] dark:text-teal-300 data-[selected=true]:bg-[#E4F2ED] dark:data-[selected=true]:bg-teal-500/15 cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Search size={15} className="text-[#C85A26] shrink-0" />
                        Search live directory for &ldquo;{trimmed}&rdquo;
                      </span>
                      <CornerDownLeft size={14} className="opacity-60 shrink-0" />
                    </Command.Item>
                  </Command.Group>
                )}

                <Command.Group heading="Switch Workspace (IRMutual Suite)">
                  {(
                    [
                      { id: 'mutual' as WorkspaceId, label: 'Mutual Transfer Suite', icon: ArrowLeftRight, sub: 'Alt+1' },
                      { id: 'ta' as WorkspaceId, label: 'TA & Contingency Studio', icon: FileSpreadsheet, sub: 'Alt+2' },
                      { id: 'office' as WorkspaceId, label: 'Office Letter & Dak Studio', icon: FilePenLine, sub: 'Alt+3' },
                    ]
                  ).map((ws) => {
                    const Icon = ws.icon;
                    return (
                      <Command.Item
                        key={ws.id}
                        value={`workspace switch ${ws.label}`}
                        onSelect={() => {
                          onOpenChange(false);
                          if (onSwitchWorkspace) onSwitchWorkspace(ws.id);
                          else onNavigate(ws.id === 'ta' ? 'ta-studio' : ws.id === 'office' ? 'office-letters' : 'explore');
                        }}
                        className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[#141C1B] dark:text-[#F4F1EA] data-[selected=true]:bg-[#E4F2ED]/85 dark:data-[selected=true]:bg-teal-500/15 cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon size={15} className="text-[#0D6B5E] dark:text-teal-400 shrink-0" />
                          <span>{ws.label}</span>
                          {defaultWorkspace === ws.id && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9px] font-bold">
                              <Star size={9} className="fill-amber-400 text-amber-500" /> Home
                            </span>
                          )}
                        </span>
                        <span className="font-mono text-[10px] text-[#78807C]">{ws.sub}</span>
                      </Command.Item>
                    );
                  })}
                </Command.Group>

                <Command.Group heading="Quick City & Division Searches">
                  {CITY_PRESETS.map((city) => (
                    <Command.Item
                      key={city.label}
                      value={`${city.label} ${city.sub}`}
                      onSelect={() => handleSelectQuery(city.query)}
                      className="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm text-[#141C1B] dark:text-[#F4F1EA] data-[selected=true]:bg-[#E4F2ED]/85 dark:data-[selected=true]:bg-teal-500/15 cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <MapPin size={15} className="text-[#0D6B5E] dark:text-teal-400 shrink-0" />
                        <span className="font-semibold truncate">{city.label}</span>
                      </span>
                      <span className="font-mono text-[11px] text-[#5C625F] dark:text-[#98A29E] truncate hidden sm:inline">
                        {city.sub}
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>

                <Command.Group heading="Popular Cadre & Grade Pay">
                  {CADRE_PRESETS.map((c) => (
                    <Command.Item
                      key={c.label}
                      value={c.label}
                      onSelect={() => handleSelectQuery(c.query)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[#141C1B] dark:text-[#F4F1EA] data-[selected=true]:bg-[#FAEBE2]/85 dark:data-[selected=true]:bg-amber-500/15 cursor-pointer"
                    >
                      <Briefcase size={15} className="text-[#C85A26] dark:text-amber-400 shrink-0" />
                      <span>{c.label}</span>
                    </Command.Item>
                  ))}
                </Command.Group>

                <Command.Group heading="Navigation">
                  <NavItem icon={Compass} label="Explore Hub" onSelect={() => handleSelectTab('explore')} />
                  <NavItem icon={Search} label="Full Transfer Directory" onSelect={() => handleSelectTab('search')} />
                  <NavItem icon={Users} label="Mutual & Chain Matches" onSelect={() => handleSelectTab('matchmaker')} />
                  <NavItem icon={BarChart3} label="Zone Analytics" onSelect={() => handleSelectTab('heatmap')} />
                  <NavItem icon={ShieldCheck} label="Eligibility Checker" onSelect={() => handleSelectTab('rules')} />
                  <NavItem icon={BookOpen} label="Forms & Proformas (PDF)" onSelect={() => handleSelectTab('forms')} />
                  <NavItem icon={FileSpreadsheet} label="TA & Contingency Bill Studio" onSelect={() => handleSelectTab('ta-studio')} />
                  <NavItem icon={FilePenLine} label="Office Letter & Memo Studio" onSelect={() => handleSelectTab('office-letters')} />
                  <NavItem icon={BookOpen} label="IREM Para 226 Rule Guide" onSelect={() => handleSelectTab('guide')} />
                  <NavItem icon={Info} label="About & Founding Team" onSelect={() => handleSelectTab('about')} />
                  <NavItem icon={Layers} label="Pricing & Business Model" onSelect={() => handleSelectTab('pricing')} />
                  {isLoggedIn ? (
                    <NavItem icon={LayoutDashboard} label="My Dashboard" onSelect={() => handleSelectTab('dashboard')} />
                  ) : (
                    <NavItem
                      icon={LogIn}
                      label="Sign In / Register"
                      onSelect={() => {
                        onOpenChange(false);
                        onRequireAuth('login');
                      }}
                    />
                  )}
                </Command.Group>
              </Command.List>

              <div className="flex items-center justify-between px-4 py-2.5 border-t border-[#0A2E2E]/8 dark:border-white/8 text-[11px] text-[#5C625F] dark:text-[#98A29E] bg-[#FBF8F3]/60 dark:bg-black/20">
                <div className="flex items-center gap-3">
                  <span>↑↓ Navigate</span>
                  <span>↵ Select</span>
                </div>
                <span className="font-mono text-[10px]">IRMutual Quick Command</span>
              </div>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

function NavItem({
  icon: Icon,
  label,
  onSelect,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  onSelect: () => void;
}) {
  return (
    <Command.Item
      value={`nav ${label}`}
      onSelect={onSelect}
      className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium text-[#141C1B] dark:text-[#F4F1EA] data-[selected=true]:bg-[#E4F2ED]/80 dark:data-[selected=true]:bg-teal-500/15 cursor-pointer"
    >
      <span className="flex items-center gap-2.5">
        <Icon size={15} className="text-[#0D6B5E] dark:text-teal-400" />
        {label}
      </span>
      <ArrowRight size={13} className="opacity-40" />
    </Command.Item>
  );
}
